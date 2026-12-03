# EZTakeoff project continuation

## Production

GitHub main is `1717e988493f815f6ac6191935a3593c0f505bba`. Netlify getSite confirmed Ready Git production on that SHA at deploy `6b11c1215ef4c58e033549e2`, published 2026-12-03 19:27:38 UTC. PRs 45/46 shipped the approved December fixes. Previous preview `6b11bf65e507733e49e1c1a4` on `815961f` passed 73 regressions, 21 Cypress cases and 45 screenshot hashes. The owner register and private December review preserve that release evidence. The dedicated Supabase Auth Site URL is configured for staff invitations. Physical-device and proprietary CAD re-save checks remain open. Construction approvals remain project-specific.

## Active Estimator integration · 2026-12-03 22:39 UTC

Continue on [draft PR 47](https://github.com/SSDesignBuild/EZTakeoff/pull/47), branch `codex/estimator-quote-workflow`, Git head `a0dee7fce1975e506efea8373066a1dbe1dff933`. GitHub readback matched. Preview `6b11eebe07ac2b8914d8c4fd` is building at this checkpoint. The preceding preview at `43b55f2` passed 21 browser cases and 45 verified screenshots. Independent final review and owner acceptance are pending.

Both Supabase projects are healthy. The owner confirmed there is no nonproduction Estimator environment. The public Apple lookup reports 1.0.61, and the original Mac source/Xcode archive are build 436. The private 1.0.62 build 437 candidate includes the Quotes menu, issued estimates, disclosed activity, supported board repricing, design-linked editor, tier-aware cost entry and durable sold archive. Build 437's signed Release archive is in Xcode Archives on the Mac. It has not been submitted.

**Private recovery:** In the owner's existing Estimator OneDrive, restore the original build 436 Mac-ready ZIP (SHA-256 `749fcc290d05a3e245462724feb242945db2d11ffebbffbbfb89828fb368052a`) and apply `sns-estimator-1.0.62-build437-integration-overlay.zip` (SHA-256 `1c0072f531357552a07945929af6e6e7f9708bcd33309c9c908054b13b6cc0f2`) using the included instructions. Clean restore passed 1,005/1,005 tests, both isolated SQL fixtures and the 1,724-file successor manifest. OneDrive File Provider reports upload complete. Mac working copy is Developer/SnSEstimatorIntegration. Keep native sources and private QA off public Git.

Studio carries the existing lead, takeoff and cloud revision into the linked estimator, prepares a revision PNG before quote creation, and reads back the saved cash tier. The review draft holds issued line items/prices, deduplicates visible visits and captures edits and staff acceptance. Production client sharing remains disabled. Local PostgreSQL verified two visits, two edits, immutable issued prices, sale/retry, filing permissions and stale conflicts. The private simulator evidence distinguishes a signed native launch from synthetic quote-list/detail screens. Catalog entries beyond verified mappings require rep review.

The photo work adds a measured second wall and optional on-device WASM inference (Depth Anything V2 Small). A simulator Safari test generated, orbited and restored an actual 192×130 depth surface using synthetic input. Depth is visual only. The local final EZTakeoff asset/73-suite/build/security and fixture checks passed.

## Next action

Verify the final exact-head Netlify report and screenshots, then record genuine limits before a production release decision. No live synthetic sale, real Drive filing or guest-link round trip has been run. Verify these on authorized isolated infrastructure and finish full client snapshot parity before enabling sharing. Further-photo evidence, physical-device checks and remaining service mappings need independent acceptance. Follow continuity/AGENTS.md; retain generated dist/tsbuildinfo outside commits.
