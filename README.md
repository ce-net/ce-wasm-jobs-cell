# CE-Net Zero-Trust WASM Compute Jobs Cell (Pure Blood 0.0.26) (`ce-wasm-jobs-cell`)

- **Canonical URI:** `ce://wasm-jobs`
- **License:** Dual-licensed under `MIT OR Apache-2.0`

## Overview

Pure Blood 0.0.26 WASM compute job ledger with fuel/memory/wall-clock caps, BLAKE3 receipts, Pay passkey lock, and isolation torture suite.

## Security Guarantees

- **CE-SCOPE-20 Default-Deny:** Capability-gated access with pure `ce://` addressing and zero loopback router leaks.
- **4 Hardware Personal-Signature Passkey Locks:** `Pay`, `SignLegal`, `PermanentDelete`, and `ExternalSend` strictly route to `ce://approve`.
- **Zero Secrets:** Fail-closed 10-family secret scrubbing enforced.
