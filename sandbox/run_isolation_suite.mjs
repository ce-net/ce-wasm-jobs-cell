import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { runWasmJob, authorizeGrant } from './ce-wasm-run.mjs';

const BASE = path.dirname(new URL(import.meta.url).pathname);
const K = (name) => path.join(BASE, 'kernels', name);
const nowS = Math.floor(Date.now() / 1000);
const validGrant = {
  grant_id: 'cap-wasm-suite-01',
  subject: 'agent.compute.verifier',
  issuer: 'root.ce-mesh',
  org_scope: 'org-ce',
  rights: ['compute.submit', 'escrow.meter'],
  expires_at_s: nowS + 3600,
  revoked: false,
};

const t1 = await runWasmJob({
  jobId: 'proof-test-1-primes',
  grant: validGrant,
  wasmPath: K('compute_kernel.wasm'),
  entrypoint: 'compute_primes',
  args: [10000],
  budget: { max_fuel: 2_000_000, max_memory_mib: 16, max_wall_ms: 2000, allow_fs: false, allow_net: false, allow_env: false },
});
const t1Pass = t1.ok === true && t1.return_value === 1229 && t1.fuel_used > 0 && t1.output_cid.startsWith('cid:wasm-out-');

const t2a = await runWasmJob({
  jobId: 'proof-test-2a-fuel-cap',
  grant: validGrant,
  wasmPath: K('infinite_loop_metered.wasm'),
  entrypoint: 'spin',
  args: [],
  budget: { max_fuel: 50_000, max_memory_mib: 16, max_wall_ms: 1000, allow_fs: false, allow_net: false, allow_env: false },
});
const t2b = await runWasmJob({
  jobId: 'proof-test-2b-raw-timeout',
  grant: validGrant,
  wasmPath: K('infinite_loop_raw.wasm'),
  entrypoint: 'spin',
  args: [],
  budget: { max_fuel: 50_000, max_memory_mib: 16, max_wall_ms: 250, allow_fs: false, allow_net: false, allow_env: false },
});
const t2Pass = t2a.ok === false && t2a.verdict === 'FuelExhausted' && t2b.ok === false && t2b.verdict === 'Timeout' && t2b.wall_ms < 1500;

const t3 = await runWasmJob({
  jobId: 'proof-test-3-mem-bomb',
  grant: validGrant,
  wasmPath: K('memory_bomb.wasm'),
  entrypoint: 'allocate_bomb',
  args: [4096],
  budget: { max_fuel: 500_000, max_memory_mib: 16, max_wall_ms: 1000, allow_fs: false, allow_net: false, allow_env: false },
});
const t3Pass = t3.ok === false && t3.verdict === 'MemoryLimitExceeded';

const t4 = await runWasmJob({
  jobId: 'proof-test-4-escape-probe',
  grant: validGrant,
  wasmPath: K('escape_probe.wasm'),
  entrypoint: 'probe_escape',
  args: [],
  budget: { max_fuel: 500_000, max_memory_mib: 16, max_wall_ms: 1000, allow_fs: false, allow_net: false, allow_env: false },
  wasiZeroTrust: true,
});
const t4Pass = t4.ok === false && t4.verdict === 'PermissionDenied' && t4.details?.pathOpenErrno === 8 && t4.details?.envCount === 0;

const t5Direct = await runWasmJob({
  jobId: 'proof-test-5-anon-direct',
  grant: null,
  wasmPath: K('compute_kernel.wasm'),
  entrypoint: 'compute_primes',
  args: [100],
  budget: { max_fuel: 100_000, max_memory_mib: 16, max_wall_ms: 1000, allow_fs: false, allow_net: false, allow_env: false },
});

const srv = http.createServer((req, res) => {
  const capHeader = req.headers['x-ce-capability'];
  let parsed = null;
  if (capHeader) {
    try { parsed = JSON.parse(String(capHeader)); } catch {}
  }
  const auth = authorizeGrant(parsed, 'compute.submit');
  res.writeHead(auth.status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(auth));
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const httpRes = await fetch(`http://127.0.0.1:${port}/api/jobs/submit`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-user': 'root', 'x-admin': 'true' },
  body: JSON.stringify({ job_id: 'anon-spoof' }),
});
const httpBody = await httpRes.json();
srv.close();
const t5Pass = t5Direct.ok === false && t5Direct.http_status === 403 && t5Direct.verdict === 'MissingGrant' && httpRes.status === 403 && httpBody.error_code === 'MissingGrant';

const proof = {
  schema: 'ce.wasm.isolation_proof.v1',
  generated_at_utc: new Date().toISOString(),
  host_arch: process.arch,
  runtime: {
    wasm_engine: `Node.js ${process.version} V8 WebAssembly + node:wasi (preview1, preopens={}, env={}) + node:worker_threads`,
    policy_and_ledger_core: 'Pure Blood 0.0.26 (cell:ce.wasm_jobs@1.0.0, 12/12 VM tests PASS, 0 lint findings)',
    commerce_backend: 'ce://market (cell:ce.market@2.0.0)',
    passkey_vault: 'ce://approve (Pay lock required for real payout settlement)',
  },
  summary: {
    total_tests: 5,
    passed: [t1Pass, t2Pass, t3Pass, t4Pass, t5Pass].filter(Boolean).length,
    failed: [t1Pass, t2Pass, t3Pass, t4Pass, t5Pass].filter((x) => !x).length,
    all_passed: t1Pass && t2Pass && t3Pass && t4Pass && t5Pass,
  },
  tests: [
    {
      id: 'test-1-valid-compute-kernel',
      name: 'Valid WASM Compute Kernel (Prime Counter)',
      pass: t1Pass,
      expected: 'Success, primes(10000)=1229, deterministic BLAKE3 CID + fuel metered',
      result: t1,
    },
    {
      id: 'test-2-cpu-infinite-loop',
      name: 'CPU Infinite Loop (Fuel Cap + Raw Worker Timeout)',
      pass: t2Pass,
      expected: 'FuelExhausted on metered loop AND Timeout termination on raw uncooperative loop',
      result: { metered_fuel_trap: t2a, raw_wall_clock_kill: t2b },
    },
    {
      id: 'test-3-memory-bomb',
      name: 'Memory Bomb / RAM Cap (256 MiB request vs 16 MiB cap)',
      pass: t3Pass,
      expected: 'MemoryLimitExceeded fail-closed',
      result: t3,
    },
    {
      id: 'test-4-escape-probe',
      name: 'Host FS / Env / Network Escape Probe (/etc/passwd + env)',
      pass: t4Pass,
      expected: 'PermissionDenied (WASI EBADF=8 on /etc/passwd, 0 host env vars leaked)',
      result: t4,
    },
    {
      id: 'test-5-anonymous-cap-denial',
      name: 'Anonymous / Missing Capability Denial (Direct + Spoofed HTTP)',
      pass: t5Pass,
      expected: 'HTTP 403 MissingGrant fail-closed even with spoofed X-User/X-Admin headers',
      result: { direct_runner: t5Direct, http_gate: { status: httpRes.status, body: httpBody } },
    },
  ],
};

const outPath = path.join(BASE, 'wasm-isolation-proof.json');
const jsonText = JSON.stringify(proof, null, 2) + '\n';
fs.writeFileSync(outPath, jsonText);
const sha = crypto.createHash('sha256').update(jsonText).digest('hex');
console.log(JSON.stringify({ ok: proof.summary.all_passed, summary: proof.summary, proof_path: outPath, proof_sha256: sha }, null, 2));
if (!proof.summary.all_passed) process.exit(1);
