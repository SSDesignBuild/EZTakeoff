# EZTakeoff project continuation

Updated 2026-12-02 21:22 UTC. Read [AGENTS.md](../AGENTS.md) and the [active owner acceptance register](https://github.com/SSDesignBuild/EZTakeoff/blob/release/r7-signature-20261202/docs/OWNER_ACCEPTANCE.md). This is the sole live status record; never develop on or merge continuity.

## Verified source and deployment

Production/main remains `348cd6dbf36d03145c14b6feb7dad256b74f7cad`, Ready Git deploy `6b0e67648a235a0db167964b` at [eztakeoff.netlify.app](https://eztakeoff.netlify.app). PR [45](https://github.com/SSDesignBuild/EZTakeoff/pull/45) remains open/unmerged, based on main. Active branch `release/r7-signature-20261202`, current source `6a9fe76ece5cc44db538256fff4f1717ae350cdc` (`fix: keep patio sheet labels within panels`). Exact-head preview `6b108bb20391631f41d77d00` is building. Do not cite older Ready deploy `6b104a9c2f2e64c92ac6bb84` as current evidence.

Netlify log for prior exact-head deploy `6b106ea51da6f6824cf1bf6b` (commit `4d89b8c`) was inspected. Asset sync (TimberTech 44/44, Sika 30/30), full `npm test`, TypeScript/Vite build (880 modules), security gate, and 14 utility checks passed. Cypress ran 16 scenarios: 15 passed, 1 failed. The new patio fan-beam case found panel-label bounds outside a module; the stair support/E101-E103 sheet case passed. The source now constrains SVG label width and the browser contract checks rendered viewport bounds.

For the current source, local `npm test`, TypeScript build-check, Cypress JS syntax, and the targeted patio layout regression passed. The full local Vite build and real browser gate remain unverified for `6a9fe76`; the exact-head Netlify run is authoritative and pending.

## Owner videos and remaining work

The active [owner acceptance register](https://github.com/SSDesignBuild/EZTakeoff/blob/release/r7-signature-20261202/docs/OWNER_ACCEPTANCE.md) now contains timestamped criteria/status for both private recordings. Local WhisperX 3.8.6 CPU-int8 transcripts/frames were reused; videos, transcripts, and customer data remain outside Git. No owner item is accepted merely by source tests.

Open first-video items include per-wall doors/privacy offsets, gable closures, aluminum attachment review, wraps/soffit returns, drainage and connector-specific quantities, supplier-color preservation, full property reconstruction/Rutherford coverage, and physical-device review. CAD-video geometry, 2/4-ft stock modules, symmetric cuts and two-beam selection pass local regressions. Product-specific CAD gutter/beam/post details and owner visual review remain open.

## Estimator boundary

EZTakeoff remains the task priority; no Estimator app or Supabase changes were made. Treat the private v1.0.61 build436 archive only as a future verified integration reference. Preserve Estimator auth, pricing and database. Existing quote/design exchange exists; new quote/reprice, reopening, identity and activity require a versioned authenticated API review. Server-only changes avoid App Store review only if the installed client already consumes the contract; iOS behavior changes require matching Xcode source/build and Apple review.

## Resume

Poll deploy `6b108bb20391631f41d77d00` and confirm it is for `6a9fe76`. On Ready, inspect `/__qa/report.json`, all required screenshots, the patio panels, and E101-E103 at that exact commit. Resolve any new failing log, then request owner visual acceptance. Keep PR open and production unchanged until owner review passes; do not merge.