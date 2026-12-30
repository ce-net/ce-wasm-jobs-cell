#!/usr/bin/env node
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import fs from 'node:fs';
import { blake3Hex } from './blake3.mjs';

const WORKER_PATH = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'wasm_worker.mjs');

export function validateBudget(budget) {
  if (budget.allow_fs || budget.allow_net || budget.allow_env) {
    return { ok: false, error_code: 'BudgetViolation', reason: 'allow_fs, allow_net, allow_env must all be false' };
  }
  if (!(budget.max_fuel >= 1 && budget.max_fuel <= 50_000_000)) {
    return { ok: false, error_code: 'BudgetViolation', reason: 'max_fuel out of bounds (1..=50000000)' };
  }
  if (!(budget.max_memory_mib >= 1 && budget.max_memory_mib <= 256)) {
    return { ok: false, error_code: 'BudgetViolation', reason: 'max_memory_mib out of bounds (1..=256)' };
  }
  if (!(budget.max_wall_ms >= 10 && budget.max_wall_ms <= 30_000)) {
    return { ok: false, error_code: 'BudgetViolation', reason: 'max_wall_ms out of bounds (10..=30000)' };
  }
  return { ok: true, error_code: 'OK' };
}

export function authorizeGrant(grant, requiredRight = 'compute.submit') {
  if (!grant || typeof grant !== 'object' || !grant.grant_id || !grant.subject) {
    return { allowed: false, status: 403, error_code: 'MissingGrant', reason: 'Default-deny: signed capability grant required' };
  }
  const nowS = Math.floor(Date.now() / 1000);
  if (grant.revoked) return { allowed: false, status: 403, error_code: 'RevokedGrant', reason: 'Grant revoked' };
  if (!grant.expires_at_s || nowS >= grant.expires_at_s) {
    return { allowed: false, status: 403, error_code: 'ExpiredGrant', reason: 'Grant expired' };
  }
  if (!Array.isArray(grant.rights) || (!grant.rights.includes(requiredRight) && !grant.rights.includes('compute.admin'))) {
    return { allowed: false, status: 403, error_code: 'InsufficientRight', reason: `Missing ${requiredRight}` };
  }
  return { allowed: true, status: 200, error_code: 'OK' };
}

export function priceFuelChecked(fuel, priceMicroUsdPer1M = 25000) {
  const f = BigInt(Math.max(0, Math.floor(fuel)));
  const p = BigInt(priceMicroUsdPer1M);
  const gross = f === 0n ? 0n : ((f * p + 999999n) / 1000000n || 1n);
  const fee = (gross * 2000n) / 10000n;
  const seller = gross - fee;
  const grossKesCents = (gross * 129000n + 9999999n) / 10000000n;
  return {
    gross_micro_usd: Number(gross),
    platform_fee_micro_usd: Number(fee),
    seller_payout_micro_usd: Number(seller),
    gross_kes_cents: Number(grossKesCents),
  };
}

export async function runWasmJob({
  jobId,
  grant,
  wasmPath,
  entrypoint,
  args = [],
  budget,
  wasiZeroTrust = false,
  priceMicroUsdPer1M = 25000,
}) {
  const auth = authorizeGrant(grant, 'compute.submit');
  if (!auth.allowed) {
    return { ok: false, http_status: auth.status, verdict: auth.error_code, error: auth.reason };
  }
  const bchk = validateBudget(budget);
  if (!bchk.ok) {
    return { ok: false, http_status: 400, verdict: bchk.error_code, error: bchk.reason };
  }
  const wasmBytes = fs.readFileSync(wasmPath);
  const wasmCid = blake3Hex(wasmBytes);
  const tStart = performance.now();

  const execRes = await new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(WORKER_PATH, {
      workerData: {
        wasmPath,
        entrypoint,
        args,
        maxFuel: budget.max_fuel,
        maxMemoryMib: budget.max_memory_mib,
        wasiZeroTrust,
      },
      resourceLimits: {
        maxOldGenerationSizeMb: Math.max(48, budget.max_memory_mib + 32),
        maxYoungGenerationSizeMb: 16,
      },
    });

    const timer = setTimeout(async () => {
      if (settled) return;
      settled = true;
      await worker.terminate();
      resolve({
        ok: false,
        verdict: 'Timeout',
        error: `Uncooperative WASM execution terminated at max_wall_ms=${budget.max_wall_ms}ms`,
        fuelUsed: budget.max_fuel,
        peakMemMib: 0,
        wallMs: Number((performance.now() - tStart).toFixed(3)),
      });
    }, budget.max_wall_ms);

    worker.on('message', (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({
        ...msg,
        wallMs: msg.wallMs ?? Number((performance.now() - tStart).toFixed(3)),
      });
    });

    worker.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        verdict: 'SandboxTrap',
        error: String(err.message || err),
        wallMs: Number((performance.now() - tStart).toFixed(3)),
      });
    });
  });

  const payload = execRes.ok
    ? `${entrypoint}(${args.join(',')})=${execRes.returnValue}`
    : `${execRes.verdict}:${execRes.error}`;
  const outputCid = `cid:wasm-out-${blake3Hex(`ce.wasm.output.v1|${jobId}|${payload}`)}`;
  const pricing = priceFuelChecked(execRes.fuelUsed ?? 0, priceMicroUsdPer1M);
  const receiptCid = `cid:wasm-rcpt-${blake3Hex(
    `ce.wasm.receipt.v1|${jobId}|${wasmCid}|${execRes.verdict}|${execRes.fuelUsed ?? 0}|${Math.round(execRes.wallMs)}|${outputCid}|${pricing.gross_micro_usd}`
  )}`;

  return {
    ok: execRes.ok,
    http_status: 200,
    job_id: jobId,
    wasm_module: path.basename(wasmPath),
    wasm_bytes: wasmBytes.length,
    wasm_cid: wasmCid,
    entrypoint,
    args,
    verdict: execRes.verdict,
    return_value: execRes.returnValue ?? null,
    error: execRes.error ?? null,
    details: execRes.details ?? null,
    fuel_used: execRes.fuelUsed ?? 0,
    max_fuel: budget.max_fuel,
    peak_mem_mib: execRes.peakMemMib ?? 0,
    max_memory_mib: budget.max_memory_mib,
    wall_ms: execRes.wallMs,
    max_wall_ms: budget.max_wall_ms,
    output_cid: outputCid,
    receipt_cid: receiptCid,
    pricing,
    settlement_policy: 'Pay passkey lock required at ce://approve (owner_sig_ref)',
    market_backend: 'ce://market',
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('ce-wasm-run')) {
  const args = process.argv.slice(2);
  if (args.includes('--anonymous')) {
    const res = await runWasmJob({
      jobId: 'cli-anon-probe',
      grant: null,
      wasmPath: path.resolve(path.dirname(WORKER_PATH), 'kernels/compute_kernel.wasm'),
      entrypoint: 'compute_primes',
      args: [100],
      budget: { max_fuel: 100000, max_memory_mib: 16, max_wall_ms: 1000, allow_fs: false, allow_net: false, allow_env: false },
    });
    console.log(JSON.stringify(res, null, 2));
    process.exit(4);
  }
  const wasmArg = args[0] || path.resolve(path.dirname(WORKER_PATH), 'kernels/compute_kernel.wasm');
  const entry = args[1] || 'compute_primes';
  const numArg = Number(args[2] ?? 10000);
  const nowS = Math.floor(Date.now() / 1000);
  const res = await runWasmJob({
    jobId: `cli-${Date.now()}`,
    grant: {
      grant_id: 'cap-local-cli',
      subject: 'agent.operator',
      issuer: 'mesh.standing',
      org_scope: 'org-ce',
      rights: ['compute.submit', 'escrow.meter'],
      expires_at_s: nowS + 3600,
      revoked: false,
    },
    wasmPath: wasmArg,
    entrypoint: entry,
    args: Number.isFinite(numArg) ? [numArg] : [],
    budget: { max_fuel: 2_000_000, max_memory_mib: 16, max_wall_ms: 2000, allow_fs: false, allow_net: false, allow_env: false },
  });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 2);
}
