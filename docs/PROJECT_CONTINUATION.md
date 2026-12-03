# EZTakeoff project continuation

Updated 2026-12-03 02:20 UTC. Read [AGENTS.md](../AGENTS.md) and the [timestamped register for both owner videos](https://github.com/SSDesignBuild/EZTakeoff/blob/12822da4a7e848f27c0e5a69b1bf7d58ac30233f/docs/OWNER_ACCEPTANCE.md).

## Release and owner review

[PR 45](https://github.com/SSDesignBuild/EZTakeoff/pull/45) is open and awaiting owner review. Branch `release/r7-signature-20261202` descends from requested baseline `f540145`. Review commit `12822da4a7e848f27c0e5a69b1bf7d58ac30233f` at the [Ready Git-built preview](https://6b10cff2e9cd9c4a73aa0574--eztakeoff.netlify.app). [Visual gallery](https://6b10cff2e9cd9c4a73aa0574--eztakeoff.netlify.app/__qa/review.html) · [machine results](https://6b10cff2e9cd9c4a73aa0574--eztakeoff.netlify.app/__qa/report.json). Production/main is `348cd6dbf36d03145c14b6feb7dad256b74f7cad`, published as Ready deploy `6b0e67648a235a0db167964b`.

All 21 real Cypress cases passed at the review commit. All 45 downloaded screenshots matched the expected case names and recorded SHA-256 hashes. Asset sync, 14 utility checks, application regressions, TypeScript/Vite build and isolated database authorization passed. Separate Edge inspection of this immutable preview checked full sheets C101, C103, C104 and C106, stair beam and C106 saddle, and patio E101–E103, including sheet titles and footers. Local export audit covered 18 vector 17 × 11 pages and 61 measured DXF dimensions.

## What changed

Implemented measured per-wall single/French entries, privacy, stair station and substrate allowances, gable-plane fan stock, Town & Country setout and schedules, stair bearing saddle, wood ties/bracing/infill/returns/wraps/drainage, finish-specific fasteners and reviewed member substitutions. Measured house wings/openings and parcel rotation feed the design. Studio includes in-person presentation, day/evening PNG, direct room/lighting controls and responsive consultation styling. Fixed the 60-inch door input, returning from PNG export with Escape, and a stale prompt after switching room types. See the [client and parcel scope](https://github.com/SSDesignBuild/EZTakeoff/blob/12822da4a7e848f27c0e5a69b1bf7d58ac30233f/docs/R7_PROPERTY_AND_CLIENT_REVIEW.md).

## Admin and Estimator

Dedicated EZTakeoff project `izepxyqeizhiwmulvrwa`, migration `20261203013900_shared_construction_defaults`. Verified invitation promotion, staff reads, authorized writes, conflict handling, validation, anonymous denial and fixture rollback. The designated master admin accepted the invitation sent 2026-12-03 02:02:28 UTC and has an active settings grant. The owner authorized the PR 45 /staff/invite destination. Point Auth to the production activation page after approved release.

The private Estimator archive's React and Xcode versions are 1.0.61 build 436. The [bridge note](https://github.com/SSDesignBuild/EZTakeoff/blob/12822da4a7e848f27c0e5a69b1bf7d58ac30233f/docs/ESTIMATOR_BRIDGE_V1.md) covers existing lead, quote and revision support. Verify the archive against the authoritative Mac mini checkout and use Estimator’s pricing through a versioned authenticated API. Native quote navigation and notifications require matched Capacitor/Xcode source and Apple review.

## Next actions

1. Owner to review both video checklists in the exact preview on a real phone and tablet, including door placement, stair support, E101–E103 and client presentation. Hold merge and production release for explicit owner acceptance.
2. Obtain authorized Wilson/Rutherford parcel data, extra measured views for complex homes, and project/supplier engineering detail for held orders. Verify a DXF re-save in an independent CAD engine.
3. Finish all-service sanitized guest presentation parity, staging privacy and proposal tests before enabling external links. Complete and verify Estimator quote creation/repricing and native activity against the matching source. No new dependencies or paid services used.
