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

V1 lighting assertion repaired V2; V2 privacy identifier compile error repaired V3. Independent V3 review found 12/48 angled posts without full seats; V4 preserves counts and corrects stations, 48/48 full seats and valid independent CadQuery solids. Rotated crossing packs/footing overlaps explicitly block construction handoff/export; no engineered junction invented. Other seven fixtures unchanged. Nine DXFs, 310 native dimensions, 57 PDF pages audited. Windows V4 result EZTakeoff_R5_Validation_Result_110bc889a4d3(1).zip SHA256 1e247eab2f23e19fbf7a37b5d9751fb0344ad19660bc4e9fb1c4d2e91a273f21: 192 payloads, 260 source hashes, 84 build hashes verified; all 55 suites, sync and build passed; CAD outputs match independent V4 exports.

Offline dependency bundle EZTakeoff_Offline_Dependencies(1).zip SHA256 bc35040057d6055ebbea0092baf316cbbe07a31bfef46f24c4f2ef3b9a10a543, lock SHA256 6a61cdf426a154c619aabfa02ad43f194ca71c92668e1db4201f659c5b3f519f. Linux offline install 146 packages from 148 verified tarballs; asset sync from 44 verified TimberTech and 30 bundled Sika references; all 55 suites passed in bounded batches; compiler/build passed; 83/84 outputs identical to Windows (only generated asset status differs), all 260 source files unchanged. Evidence/importer EZTakeoff_R5_Hosted_Offline_Verification.zip SHA256 8cc56a29cd1fd19c536db5c33c0f5eb668038643171ce86eb92d9b8bb0884653 (Library).

Browser: hosted Chromium managed policy URLBlocklist=* blocks all navigation; do not alter or evade. Windows Edge CDP exited before navigation; not an established app defect. New standalone **EZTakeoff_R5_One_Click_Browser_Verification.zip**, SHA256 f82c1004833ab15ccd5aac9b9c36cb60767a425597733a9877dc024408aa9171 (Library; 96 payloads including exact 84-file Windows V4 build). Replaces debugger requirement with ordinary same-origin browser test page on ephemeral loopback port, synthetic project, no npm/rebuild/deploy. 13 infrastructure checks and five actual React component/fixture checks passed; live browser not run. Uses CSS iframe viewport measurements, synthetic touch pointer events, actual WebGL drawing-buffer and styled SVG PNG capture, independent wall and finish state checks; not native phone or full-page screenshot. Next: run in authorized browser; owner may extract and double-click Run Browser Verification.cmd, attach Browser-Verification-Result.zip. Independently inspect images, metrics and report, fix only confirmed defects. No repeat canonical gate for unchanged build. Then preview/release helper and exact pinned Netlify production verification. R4 remains live.

Retain R4 compact crew sheets, staggered rims, flat nailers/carriers, optimized cuts and order overrides, R3 physical CAD, R2 decorative profile approximation, lighting and concrete improvements. Structural and supplier approval separate. No app STEP export. Update checkpoint at meaningful milestones and after verified publication.
