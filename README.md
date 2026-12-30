# CE-Net Compute Market & Zero-Trust WASM Jobs (`ce-wasm-jobs-cell`)

> **Airbnb for Compute** — Rent Idle GPUs, CPUs & Sandboxed WASM Nodes From Anyone on Earth, Or Host Your Own Machine in 60 Seconds.

- **Compute Marketplace URI:** `ce://compute-market` (public dual-rail: `https://compute-market.ce-net.com`)
- **Sandboxed WASM Runner URI:** `ce://wasm-jobs`
- **Single Commerce Backend:** `ce://market` (`cell:ce.market@2.0.0`, zero duplicate marketplace DB)
- **Trust & Legal Verification:** `ce://trust` + `ce://legal`
- **Brand Kit:** `ce://brand`
- **Hardware Passkey Vault:** `ce://approve`
- **Engine:** Pure Blood `0.0.26`
- **License:** `MIT`

## Overview

`ce-wasm-jobs-cell` provides the Pure Blood `0.0.26` zero-trust WASM compute job & escrow ledger (`cell:ce.wasm_jobs@1.1.0`), the 5-test real WebAssembly isolation torture suite (`sandbox/`), and the canonical **"Airbnb for Compute"** thin storefront (`web/compute-market/`) powered directly by `ce://market`.

### Key Capabilities

- **Host Compute ("List Your Hardware"):** 60-second onboarding (`ce-market-cli` / Pure Blood `0.0.26`), checked 80% Host / 20% Protocol Fee multi-currency earnings calculator (**USD / EUR / SEK / KES**), `<= 85%` load safety ceiling, and zero-trust WASM isolation.
- **Book Compute ("Rent Verified Nodes"):** Searchable multi-region host grid with `ce://trust` scores and `ce://legal` verified company badges, Multi-Company Agent Network tenant isolation, and 1-click sandboxed job booking wired to `ce://wasm-jobs` + `ce://market`.
- **Checked Integer Multi-Currency Math:** Exact integer micro-USD, EUR cents, SEK öre, and KES cents calculations with overflow protection and `SelfTradeDenied` enforcement.

## Security Guarantees

- **CE-SCOPE-20 Default-Deny:** Every `compute.offer`, `compute.submit`, `escrow.meter`, and `escrow.settle` call enforces signed capability grants with mathematical delegation attenuation (`EscalationDenied`).
- **Zero-Trust WASM Sandbox:** `allow_fs = false`, `allow_net = false`, `allow_env = false`, hard fuel (`<= 50M`), RAM (`<= 256 MiB`), and wall-clock (`<= 30s`) caps.
- **Pure `ce://` Addressing:** Zero loopback router URL leaks, zero personal paths, zero secrets (10-family scanner).
- **4 Hardware Passkey Locks:** `Pay`, `SignLegal`, `PermanentDelete`, and `ExternalSend` strictly fail closed with `PasskeyRequired` and route to `ce://approve`.

## Verification (Linux Worker)

```bash
blood check && blood lint && blood test --engine vm
node sandbox/run_isolation_suite.mjs
ce-http-expose check --slug compute-market web/compute-market --json
```
