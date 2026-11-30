# EZTakeoff — living source of truth

Updated 2026-11-30 UTC (November 29 Central). [AGENTS.md](../AGENTS.md). Continuity is documentation only; never merge this branch wholesale.

## Verified production

Repository: https://github.com/SSDesignBuild/EZTakeoff
Production: https://eztakeoff.netlify.app
Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
R4 main/published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8; PR #42; tree e32ad842f23342598ad785e151b5c0d8251c4325.
Ready Git-built production: 6b0cd200db6f571faa0aa046. Reverified after independent review; unchanged. R4 ZIP EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637; 252 verified source blobs. No R5 publication.

## Active R5 candidate — V4 VERIFIED BUILD; BROWSER REVIEW PENDING

Recover **EZTakeoff_R5_Validation_Candidate_v4.zip** (Library, 4,087,948 bytes), SHA256 110bc889a4d376e1165ac6c348ade34e1b44865b5bc1123dd1be3bab80d37537; 352 verified payloads, 260 source files, unchanged lockfile, no deletions. Supersedes V3 SHA256 4c7bf5ad3830f5326fa5368b54e0fb9c2df86f4bf7749ca7bf05087e5d91d382. Read START_HERE.md, CHECKPOINT.json and source/docs/R5_IMPLEMENTATION_20261130.md plus video review. Five source files differ from V3: deckModel.ts, postBearing.ts, constructionAssembly.ts, dedicated regression and implementation notes.

Implemented coordinated R5 source: actual irregular polygon enclosure runs, per-edge screen/sunroom/open and treatment controls, paired corner framing, measured screen material scope and door cuts, mixed Elite/screen treatment, open-edge railing preservation and shared CAD footprints. User explicitly requires TWO pieces 2x2 7/8 framing at each shared screen corner without a patio-cover post; omit both where existing post supplies attachment. Full beam-depth single-sided seat, actual beam-pack width, shifted post/footing center, true shoulder/seat geometry, shared CAD/3D and hardware allowances. User selected shortest VersaLOK: 6-inch purchasing allowance; actual dressed 6x6 width 5.5 inches, so do NOT claim bare-post flush-through fit or approved fastener placement. Confirm appropriate connection details and tip clearance. Existing 6-inch allowance used for applicable rail posts too. Preserve earlier fascia selection/fallback, grade-clipped stair fascia and responsive/direct enclosure controls.

Irregular walls use a common joined inset; independent inside/outside placement and header/roof support require further verification. Roof footprints remain existing models; unsupported runs flagged. Screen custom-cut material quantities and Elite corner envelopes are not approved supplier deductions. Hardware symbols not manufacturer installation details.

## Evidence and next action

V1 obsolete lighting regression repaired V2; V2 compiler privacy wall type error repaired V3. Uploaded Windows V3 result verified SHA256 fe312f27de980d602d6dd495ce8162f4a43813b4e7c73b065b1bdab4c6afd54d, all 189 payloads, exact 260 V3 source blobs and 84 build files, complete 55-suite regression/build logs. Preserve V3 result in Library; V4 includes historical evidence.

Independent review: V3 12/48 angled posts lacked full own beam seat. V4 exact unrounded angled stations and inset ends retain count, link correct owned pack; 48/48 full own seats, 48 valid independent CadQuery/OCP solids. Same-height crossing beam packs, unrelated shoulder conflict and footing overlaps remain in rotated fixture, now explicit blockers in construction handoff/export; no engineered junction invented. Other seven fixtures no new issues. Nine DXFs, 310 native dimensions, zero reader errors/repairs; 57 PDF pages no off-sheet text; targeted rendered sheet review. Final dedicated R5, crew CAD and strict library checks passed, 12 validator tests passed. V4 Windows gate and artifact integrity independently verified. Browser host navigation blocked by administrator; integrated synthetic local isolated Edge/Chrome runner syntax/static-server checked, Windows smoke stopped before navigation: Edge parent exited 0; debugger never connected.

V4 result uploaded and verified: EZTakeoff_R5_Validation_Result_110bc889a4d3.zip (Library duplicate (1)), SHA256 1e247eab2f23e19fbf7a37b5d9751fb0344ad19660bc4e9fb1c4d2e91a273f21. All 192 payloads, 260 source hashes and 84 build hashes match; all 55 suites, asset sync and build passed. Windows CAD matches independent V4 exports (90 byte-identical non-PDF files and 57 identically rendered pages). Browser diagnostics show launcher/debugger failure before any app test, not established app defect. Browser-only recovery checkpoint EZTakeoff_R5_Browser_Recovery_Checkpoint.zip SHA256 3e542202ee6ad524502b4d6424985f6383d4d2371aa349c64664b3f297236d04; corrected launcher, bounded fallback, syntax and four mocked handshake checks pass; real smoke unverified. No app changes after V4.

Owner wants minimal terminal involvement. Hosted Linux x64 npm cache contains only 12 of 191 unique locked tarballs; registry DNS unavailable. Existing ZIPs contain no dependencies. Prepared Export-EZTakeoff-Offline-Dependencies.py (SHA256 7e6ef047311f5fbce0d397a1ea0ed869d5f15ffd62a30352e9d4c9a1d86c3648) for one-time owner export of 148 verified public tarballs covering Windows/Linux x64; exact lock SHA256 6a61cdf426a154c619aabfa02ad43f194ca71c92668e1db4201f659c5b3f519f. Five tests passed including a fixture npm ci --offline from imported local tarball. Actual project export/import not yet run. Await offline bundle, verify lock/integrities, seed isolated npm cache and attempt full hosted install. Browser policy separate. Preserve V4 build and all previous evidence; no app edit/deploy. Netlify preview CI remains fallback. No Codex/Work required.

Retain R4 compact crew sheets, staggered rims, flat nailers/carriers, optimized cuts and order overrides, R3 physical CAD, R2 decorative profile approximation, lighting and concrete improvements. Structural and supplier approval separate. No app STEP export. Update checkpoint at meaningful milestones and after verified publication.
