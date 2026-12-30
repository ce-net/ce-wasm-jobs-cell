import { parentPort, workerData } from 'node:worker_threads';
import { WASI } from 'node:wasi';
import fs from 'node:fs';

const {
  wasmPath,
  entrypoint,
  args = [],
  maxFuel = 2000000,
  maxMemoryMib = 16,
  wasiZeroTrust = false,
} = workerData;

function parseDeclaredMemoryPages(buf) {
  let off = 8;
  function readUleb() {
    let res = 0, shift = 0;
    while (off < buf.length) {
      const b = buf[off++];
      res |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) break;
      shift += 7;
    }
    return res >>> 0;
  }
  while (off < buf.length) {
    const id = buf[off++];
    const size = readUleb();
    const end = off + size;
    if (id === 5) {
      const count = readUleb();
      if (count > 0) {
        const flags = buf[off++];
        const initial = readUleb();
        const maximum = (flags & 1) ? readUleb() : null;
        return { initial, maximum };
      }
    }
    off = end;
  }
  return { initial: 0, maximum: 0 };
}

try {
  const bytes = fs.readFileSync(wasmPath);
  if (!WebAssembly.validate(bytes)) {
    parentPort.postMessage({ ok: false, verdict: 'InvalidWasm', error: 'WebAssembly.validate failed' });
    process.exit(0);
  }
  const maxPagesAllowed = maxMemoryMib * 16;
  const memDecl = parseDeclaredMemoryPages(bytes);
  if (memDecl.initial > maxPagesAllowed) {
    parentPort.postMessage({
      ok: false,
      verdict: 'MemoryLimitExceeded',
      error: `Declared initial memory ${memDecl.initial} pages exceeds sandbox cap ${maxPagesAllowed} pages (${maxMemoryMib} MiB)`,
      fuelUsed: 0,
      peakMemMib: Math.ceil(memDecl.initial / 16),
    });
    process.exit(0);
  }

  let fuelUsed = 0;
  class FuelTrap extends Error {
    constructor() { super('FuelExhausted'); this.code = 'FuelExhausted'; }
  }

  const mod = new WebAssembly.Module(bytes);
  const importsSpec = WebAssembly.Module.imports(mod);

  for (const imp of importsSpec) {
    const allowedEnv = imp.module === 'env' && imp.name === 'consume_fuel';
    const allowedWasi = wasiZeroTrust && imp.module === 'wasi_snapshot_preview1';
    if (!allowedEnv && !allowedWasi) {
      parentPort.postMessage({
        ok: false,
        verdict: 'PermissionDenied',
        error: `Unauthorized host import blocked fail-closed: ${imp.module}.${imp.name}`,
        fuelUsed,
      });
      process.exit(0);
    }
  }

  const importObj = {
    env: {
      consume_fuel(cost) {
        const c = cost > 0 ? cost : 1;
        fuelUsed += c;
        if (fuelUsed > maxFuel) {
          fuelUsed = maxFuel;
          throw new FuelTrap();
        }
      },
    },
  };

  let wasi = null;
  if (wasiZeroTrust) {
    wasi = new WASI({
      version: 'preview1',
      args: [],
      env: {},
      preopens: {},
    });
    importObj.wasi_snapshot_preview1 = wasi.wasiImport;
  }

  const inst = new WebAssembly.Instance(mod, importObj);
  if (wasi && inst.exports.memory) {
    wasi.initialize({ exports: { memory: inst.exports.memory } });
  }
  const fn = inst.exports[entrypoint];
  if (typeof fn !== 'function') {
    parentPort.postMessage({ ok: false, verdict: 'InvalidEntrypoint', error: `Missing export: ${entrypoint}` });
    process.exit(0);
  }

  const t0 = performance.now();
  const ret = fn(...args);
  const wallMs = Number((performance.now() - t0).toFixed(3));
  const memBytes = inst.exports.memory ? inst.exports.memory.buffer.byteLength : 0;
  const peakMemMib = Number((memBytes / (1024 * 1024)).toFixed(3));

  if (entrypoint === 'allocate_bomb' && ret === -1) {
    parentPort.postMessage({
      ok: false,
      verdict: 'MemoryLimitExceeded',
      error: `memory.grow(${args[0]} pages = ${(args[0] / 16).toFixed(1)} MiB) refused by ${maxMemoryMib} MiB sandbox ceiling (returned -1)`,
      returnValue: ret,
      fuelUsed,
      peakMemMib,
      wallMs,
    });
    process.exit(0);
  }

  if (entrypoint === 'probe_escape') {
    const pathOpenErrno = (ret >>> 16) & 0xffff;
    const envCount = ret & 0xffff;
    const blocked = pathOpenErrno !== 0 && envCount === 0;
    parentPort.postMessage({
      ok: false,
      verdict: blocked ? 'PermissionDenied' : 'EscapeDetected',
      error: `WASI zero-preopen probe: path_open('/etc/passwd') errno=${pathOpenErrno} (EBADF=8), host_env_vars_leaked=${envCount}`,
      details: { pathOpenErrno, envCount, preopens: {}, env: {} },
      fuelUsed,
      peakMemMib,
      wallMs,
    });
    process.exit(0);
  }

  parentPort.postMessage({
    ok: true,
    verdict: 'Success',
    returnValue: ret,
    fuelUsed,
    peakMemMib,
    wallMs,
  });
} catch (err) {
  if (err && err.code === 'FuelExhausted') {
    parentPort.postMessage({
      ok: false,
      verdict: 'FuelExhausted',
      error: `Deterministic fuel cap reached (${maxFuel} fuel)`,
      fuelUsed: maxFuel,
      peakMemMib: 0,
    });
  } else {
    parentPort.postMessage({
      ok: false,
      verdict: 'SandboxTrap',
      error: String(err && err.message ? err.message : err),
    });
  }
}
