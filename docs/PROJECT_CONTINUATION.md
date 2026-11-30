# EZTakeoff — living source of truth

Updated 2026-11-30 UTC (November 29 Central). [AGENTS.md](../AGENTS.md). Continuity is documentation only; never merge this branch wholesale.

## Verified production

Repository: https://github.com/SSDesignBuild/EZTakeoff
Production: https://eztakeoff.netlify.app
Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
R4 main/published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8; PR #42; tree e32ad842f23342598ad785e151b5c0d8251c4325.
Ready Git-built production: 6b0cd200db6f571faa0aa046. Reverified before R5 edits. R4 ZIP EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637; 252 verified source blobs. No R5 publication.

## Active R5 candidate — NOT DEPLOYABLE

Recover **EZTakeoff_R5_Validation_Candidate.zip** from ChatGPT Library (exact filename, 3,587,456 bytes). SHA256 d27ed8c2a82529f2a50e280f6061e70a9e6156dc513df5c8c0bff29da61d200e. 313 checksummed payload files, 260 source files, 50 changed/new relative to R4; no deletions, unchanged dependency lockfile. Read START_HERE.md, CHECKPOINT.json and source/docs/R5_IMPLEMENTATION_20261130.md. Original video requirements in source/docs/R5_VIDEO_REVIEW_20261129.md.

Implemented coordinated R5 source: actual irregular polygon enclosure runs, per-edge screen/sunroom/open and treatment controls, paired corner framing, measured screen material scope and door cuts, mixed Elite/screen treatment, open-edge railing preservation and shared CAD footprints. User explicitly requires TWO pieces 2x2 7/8 framing at each shared screen corner without a patio-cover post; omit both where existing post supplies attachment. Full beam-depth single-sided seat, actual beam-pack width, shifted post/footing center, true shoulder/seat geometry, shared CAD/3D and hardware allowances. User selected shortest VersaLOK: 6-inch purchasing allowance; actual dressed 6x6 width 5.5 inches, so do NOT claim bare-post flush-through fit or approved fastener placement. Confirm appropriate connection details and tip clearance. Existing 6-inch allowance used for applicable rail posts too. Preserve earlier fascia selection/fallback, grade-clipped stair fascia and responsive/direct enclosure controls.

Irregular walls use a common joined inset; independent inside/outside placement and header/roof support require further verification. Roof footprints remain existing models; unsupported runs flagged. Screen custom-cut material quantities and Elite corner envelopes are not approved supplier deductions. Hardware symbols not manufacturer installation details.

## Evidence and next action

Hosted dedicated R5 regression passed (both L windings, corner counts, mixed runs, guards, cuts, bearing, CAD); core assembly/crew CAD/project CAD and prior fascia/scope regressions exercised. Across intermediate runs 37 passed, five blocked by absent React/Three. Final 149 TS/TSX syntax checks passed; targeted pure-library typecheck passed earlier. Eight validation-helper safety tests passed. Full 55-suite locked npm gate/build, browser interaction/WebGL and independent CAD/solid review not yet passed.

Use already prepared Windows workspace %LOCALAPPDATA%/SSDesignBuild/EZTakeoffDev/workspaces/R5; owner reported DEPENDENCIES_READY 05:03 UTC. Original partial R5 ZIP SHA256 f63b626e0d371f58b9638c7ddb88d4bdc1b281018a794ab50a64338196fa9147; 254 original source blobs in candidate PREVIOUS_SOURCE.json. No setup rerun required. Run embedded Validate-R5.py with candidate ZIP path/hash and --root; helper SHA256 9c71229a75b1269da3d1f9c2f12a449631170d5004cfc4b54501d31e06a634a4. Checks upstream/old source, isolates candidate, uses npm cache, runs canonical asset-sync/test/build and crew CAD export. No push/deploy; preserve local edits and any failed candidate. Return RESULT_ZIP plus console output; review exact artifacts and visual/CAD QA before packaging final verified source/build release. One production deployment only. ChatGPT-first; Codex/Work optional.

Retain R4 compact crew sheets, staggered rims, flat nailers/carriers, optimized cuts and order overrides, R3 physical CAD, R2 decorative profile approximation, lighting and concrete improvements. Structural and supplier approval separate. No app STEP export. Update checkpoint at meaningful milestones and after verified publication.
