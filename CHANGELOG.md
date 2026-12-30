# Changelog

All notable changes to `ce-wasm-jobs-cell` are documented in this file.

## [v1.1.0] - 2026-12-30

### Added
- **"Airbnb for Compute" Brand & In-Place Storefront Upgrade (`web/compute-market/`):**
  - Dual top-level flows: **Host Compute ("List Your Hardware")** with 60-second onboarding (`ce-market-cli` + Pure Blood `0.0.26`), interactive multi-currency earnings calculator (**USD / EUR / SEK / KES**), and instant `ce://market` listing generator; **Book Compute ("Rent Verified Nodes")** with searchable/filterable host grid, `ce://trust` & `ce://legal` badges, Multi-Company Agent Network isolation badge, and 1-click sandboxed job booking drawer (`ce://wasm-jobs` + `ce://market` + `ce://approve`).
  - Dedicated **Launch Cinema Player** wired for `./media/airbnb-for-compute-16x9.mp4` and `./media/airbnb-for-compute-9x16.mp4` with archival letterpress SVG poster fallback (`./media/airbnb-for-compute-poster.svg`).
  - Updated `TRANA-CAP-CONTENT-1.0` manifest (`license: "MIT"`, `tagline: "Airbnb for Compute — Sandboxed Capability-Gated Compute Marketplace on ce://market"`).
- **Pure Blood `0.0.26` Core (`v1.1.0`):**
  - Added checked integer **EUR cents** and **SEK öre** alongside **micro-USD** and **KES cents** in `PriceBreakdown` (`price_fuel_checked`) and `BRAND_TAG` / `LICENSE_TAG` status metadata.
  - Added unit tests covering multi-currency integer conversion invariants and `Airbnb for Compute` metadata.

### Changed
- Standardized license cleanly to enterprise-friendly **`MIT`** across `LICENSE`, `.cell/cell.toml`, and `/.well-known/ce-capability.json`.
- Embedded complete archival letterpress × Twinton Observatory CSS inside `index.html` with full heading/landmark accessibility so `ce-blood-browse verify ce://compute-market` passes 100% (`dom.ok`, `css.ok`, `accessibility.ok`, `loopback_leak: false`).

### Rollback Target
- Previous release: `v1.0.0`. Revert via `git checkout v1.0.0`.

## [v1.0.0] - 2026-12-30

### Added
- Pure Blood 0.0.26 WASM compute job ledger with fuel/memory/wall-clock caps, BLAKE3 receipts, Pay passkey lock, and isolation torture suite.
- Open-source license, `.gitignore`, and clean version control.

### Verification
- Pre-push security scan: `0` real secrets, `0` personal paths, `0` large binaries.
