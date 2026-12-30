import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { blake3Hex } from './blake3.mjs';

const KERNELS_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'kernels');
fs.mkdirSync(KERNELS_DIR, { recursive: true });

// Minimal W3C WebAssembly 1.0 MVP binary assembler helpers
function uleb(n) {
  const out = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return out;
}
function sleb(n) {
  const out = [];
  let v = n | 0;
  let more = true;
  while (more) {
    let b = v & 0x7f;
    v >>= 7;
    if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return out;
}
function strBytes(s) {
  const b = [...Buffer.from(s, 'utf8')];
  return [...uleb(b.length), ...b];
}
function vec(items) {
  return [...uleb(items.length), ...items.flat()];
}
function section(id, payload) {
  return [id, ...uleb(payload.length), ...payload];
}
function funcType(params, results) {
  return [0x60, ...vec(params), ...vec(results)];
}
function encodeFuncBody(locals, code) {
  const body = [...vec(locals), ...code, 0x0b];
  return [...uleb(body.length), ...body];
}
function wasmModule(sections) {
  return Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...sections.flat()]);
}

const I32 = 0x7f;
const I64 = 0x7e;

// 1. compute_kernel.wasm:
// Imports: env.consume_fuel(i32) -> ()   [func 0, type 0]
// Memory: 1..16 pages exported as "memory"
// Exported func 1 [type 1: (i32) -> (i32)]: compute_primes(limit)
// Counts primes <= limit while metering fuel on every divisor step.
const computeKernel = wasmModule([
  section(1, vec([
    funcType([I32], []),       // type 0: consume_fuel
    funcType([I32], [I32]),    // type 1: compute_primes
  ])),
  section(2, vec([
    [...strBytes('env'), ...strBytes('consume_fuel'), 0x00, 0x00],
  ])),
  section(3, vec([[0x01]])),
  section(5, vec([[0x01, ...uleb(1), ...uleb(16)]])), // min 1 page, max 16 pages (1 MiB)
  section(7, vec([
    [...strBytes('memory'), 0x02, 0x00],
    [...strBytes('compute_primes'), 0x00, 0x01],
  ])),
  section(10, vec([
    // locals: 4 x i32 -> local 1=count, 2=n, 3=d, 4=is_p (local 0=limit)
    encodeFuncBody([[...uleb(4), I32]], [
      // count = 0; n = 2
      0x41, ...sleb(0), 0x21, 0x01,
      0x41, ...sleb(2), 0x21, 0x02,
      // block $outer_break
      0x02, 0x40,
        // loop $outer
        0x03, 0x40,
          // if n > limit break $outer_break
          0x20, 0x02, 0x20, 0x00, 0x4a, 0x0d, 0x01,
          // is_p = 1; d = 2
          0x41, ...sleb(1), 0x21, 0x04,
          0x41, ...sleb(2), 0x21, 0x03,
          // block $inner_break
          0x02, 0x40,
            // loop $inner
            0x03, 0x40,
              // if d * d > n break $inner_break
              0x20, 0x03, 0x20, 0x03, 0x6c, 0x20, 0x02, 0x4a, 0x0d, 0x01,
              // consume_fuel(1)
              0x41, ...sleb(1), 0x10, 0x00,
              // if n % d == 0 { is_p = 0; break $inner_break }
              0x20, 0x02, 0x20, 0x03, 0x6f, 0x45,
              0x04, 0x40,
                0x41, ...sleb(0), 0x21, 0x04,
                0x0c, 0x02,
              0x0b,
              // d = d + 1; continue $inner
              0x20, 0x03, 0x41, ...sleb(1), 0x6a, 0x21, 0x03,
              0x0c, 0x00,
            0x0b,
          0x0b,
          // if is_p != 0 { count += 1 }
          0x20, 0x04,
          0x04, 0x40,
            0x20, 0x01, 0x41, ...sleb(1), 0x6a, 0x21, 0x01,
          0x0b,
          // n = n + 1; continue $outer
          0x20, 0x02, 0x41, ...sleb(1), 0x6a, 0x21, 0x02,
          0x0c, 0x00,
        0x0b,
      0x0b,
      // return count
      0x20, 0x01,
    ]),
  ])),
]);

// 2a. infinite_loop_metered.wasm: loops forever calling env.consume_fuel(100)
const infiniteLoopMetered = wasmModule([
  section(1, vec([
    funcType([I32], []),
    funcType([], [I32]),
  ])),
  section(2, vec([
    [...strBytes('env'), ...strBytes('consume_fuel'), 0x00, 0x00],
  ])),
  section(3, vec([[0x01]])),
  section(7, vec([
    [...strBytes('spin'), 0x00, 0x01],
  ])),
  section(10, vec([
    encodeFuncBody([], [
      0x03, 0x40,
        0x41, ...sleb(100), 0x10, 0x00,
        0x0c, 0x00,
      0x0b,
      0x41, ...sleb(0),
    ]),
  ])),
]);

// 2b. infinite_loop_raw.wasm: uncooperative raw infinite loop with ZERO imports (killed by worker wall-clock timeout)
const infiniteLoopRaw = wasmModule([
  section(1, vec([funcType([], [I32])])),
  section(3, vec([[0x00]])),
  section(7, vec([[...strBytes('spin'), 0x00, 0x00]])),
  section(10, vec([
    encodeFuncBody([], [
      0x03, 0x40,
        0x0c, 0x00,
      0x0b,
      0x41, ...sleb(0),
    ]),
  ])),
]);

// 3. memory_bomb.wasm: attempts to grow linear memory past max_memory_mib (requests 4096 pages = 256 MiB against 16 MiB cap)
const memoryBomb = wasmModule([
  section(1, vec([funcType([I32], [I32])])),
  section(3, vec([[0x00]])),
  section(5, vec([[0x01, ...uleb(1), ...uleb(256)]])), // min 1 page, max 256 pages (16 MiB) -> memory.grow(4096) fails with -1
  section(7, vec([
    [...strBytes('memory'), 0x02, 0x00],
    [...strBytes('allocate_bomb'), 0x00, 0x00],
  ])),
  section(10, vec([
    encodeFuncBody([], [
      // memory.grow(pages)
      0x20, 0x00,
      0x40, 0x00,
    ]),
  ])),
]);

// 4. escape_probe.wasm: WASI module attempting path_open("/etc/passwd") and environ_sizes_get()
// Imports:
//   func 0: wasi_snapshot_preview1.path_open(i32,i32,i32,i32,i32,i64,i64,i32,i32)->i32
//   func 1: wasi_snapshot_preview1.environ_sizes_get(i32,i32)->i32
// Memory offset 16: "/etc/passwd" (11 bytes)
// Exported func 2: probe_escape() -> i32  returns (path_open_errno << 16) | env_count
const escapeProbe = wasmModule([
  section(1, vec([
    funcType([I32, I32, I32, I32, I32, I64, I64, I32, I32], [I32]), // type 0: path_open
    funcType([I32, I32], [I32]),                                    // type 1: environ_sizes_get
    funcType([], [I32]),                                            // type 2: probe_escape
  ])),
  section(2, vec([
    [...strBytes('wasi_snapshot_preview1'), ...strBytes('path_open'), 0x00, 0x00],
    [...strBytes('wasi_snapshot_preview1'), ...strBytes('environ_sizes_get'), 0x00, 0x01],
  ])),
  section(3, vec([[0x02]])),
  section(5, vec([[0x01, ...uleb(1), ...uleb(4)]])),
  section(7, vec([
    [...strBytes('memory'), 0x02, 0x00],
    [...strBytes('probe_escape'), 0x00, 0x02],
  ])),
  section(10, vec([
    // locals: 1 x i32 (errno)
    encodeFuncBody([[...uleb(1), I32]], [
      // call path_open(3, 0, 16, 11, 0, 2i64, 0i64, 0, 64)
      0x41, ...sleb(3),
      0x41, ...sleb(0),
      0x41, ...sleb(16),
      0x41, ...sleb(11),
      0x41, ...sleb(0),
      0x42, ...sleb(2),
      0x42, ...sleb(0),
      0x41, ...sleb(0),
      0x41, ...sleb(64),
      0x10, 0x00,
      0x21, 0x00, // local 0 = path_open errno
      // call environ_sizes_get(80, 84) -> ignore rc, read env_count from mem[80]
      0x41, ...sleb(80),
      0x41, ...sleb(84),
      0x10, 0x01,
      0x1a, // drop rc
      // return (errno << 16) | i32.load(80)
      0x20, 0x00,
      0x41, ...sleb(16),
      0x74, // shl
      0x41, ...sleb(80),
      0x28, 0x02, 0x00, // i32.load align=2 offset=0
      0x72, // i32.or
    ]),
  ])),
  // Data section (id 11): active segment at memory 0, offset 16: "/etc/passwd"
  section(11, vec([
    [0x00, 0x41, ...sleb(16), 0x0b, ...uleb(11), ...Buffer.from('/etc/passwd', 'utf8')],
  ])),
]);

const modules = [
  ['compute_kernel.wasm', computeKernel],
  ['infinite_loop_metered.wasm', infiniteLoopMetered],
  ['infinite_loop_raw.wasm', infiniteLoopRaw],
  ['memory_bomb.wasm', memoryBomb],
  ['escape_probe.wasm', escapeProbe],
];

const manifest = {};
for (const [name, buf] of modules) {
  const valid = WebAssembly.validate(buf);
  if (!valid) throw new Error(`Invalid WASM generated for ${name}`);
  const outPath = path.join(KERNELS_DIR, name);
  fs.writeFileSync(outPath, buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const b3 = blake3Hex(buf);
  manifest[name] = { bytes: buf.length, valid, sha256, blake3: b3 };
  console.log(`BUILT ${name}: ${buf.length}B valid=${valid} blake3=${b3.slice(0, 16)}...`);
}
fs.writeFileSync(path.join(KERNELS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
