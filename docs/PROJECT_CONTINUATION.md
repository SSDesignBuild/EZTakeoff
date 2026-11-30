# EZTakeoff — living source of truth

Updated 2026-11-30 UTC (November 29 Central). [AGENTS.md](../AGENTS.md). Continuity is documentation only; never merge this branch wholesale.

## Verified production

Repository: https://github.com/SSDesignBuild/EZTakeoff
Production: https://eztakeoff.netlify.app
Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
R4 main/published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8; PR #42; tree e32ad842f23342598ad785e151b5c0d8251c4325.
Ready Git-built production: 6b0cd200db6f571faa0aa046. Reverified after owner V3 validation; unchanged. R4 ZIP EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637; 252 verified source blobs. No R5 publication.

## Active R5 candidate — LOCAL GATE PASSED; REVIEW PENDING

Recover **EZTakeoff_R5_Validation_Candidate_v3.zip** from ChatGPT Library (3,595,519 bytes). SHA256 4c7bf5ad3830f5326fa5368b54e0fb9c2df86f4bf7749ca7bf05087e5d91d382; 330 checksummed payloads, 260 source files, 52 changed/new vs R4, unchanged lockfile, no deletions. Supersedes V2 SHA256 69e3e6c08f53476b3dd25c47f4a9d5d15881e4331dcb366a989c4121803cd5ab. Read START_HERE.md, CHECKPOINT.json, source/docs/R5_IMPLEMENTATION_20261130.md and R5_VIDEO_REVIEW_20261129.md.

Implemented coordinated R5 source: actual irregular polygon enclosure runs, per-edge screen/sunroom/open and treatment controls, paired corner framing, measured screen material scope and door cuts, mixed Elite/screen treatment, open-edge railing preservation and shared CAD footprints. User explicitly requires TWO pieces 2x2 7/8 framing at each shared screen corner without a patio-cover post; omit both where existing post supplies attachment. Full beam-depth single-sided seat, actual beam-pack width, shifted post/footing center, true shoulder/seat geometry, shared CAD/3D and hardware allowances. User selected shortest VersaLOK: 6-inch purchasing allowance; actual dressed 6x6 width 5.5 inches, so do NOT claim bare-post flush-through fit or approved fastener placement. Confirm appropriate connection details and tip clearance. Existing 6-inch allowance used for applicable rail posts too. Preserve earlier fascia selection/fallback, grade-clipped stair fascia and responsive/direct enclosure controls.

Irregular walls use a common joined inset; independent inside/outside placement and header/roof support require further verification. Roof footprints remain existing models; unsupported runs flagged. Screen custom-cut material quantities and Elite corner envelopes are not approved supplier deductions. Hardware symbols not manufacturer installation details.

## Evidence and next action

V1 failed obsolete lighting regression; V2 corrected test to verify real open-edge guards/lights versus four-sided enclosure. Owner V2 Windows run 2026-11-30 05:51 UTC completed locked dependencies, assets-sync and all npm tests, then tsc -b stopped at RenaissanceCover3D.tsx:571 TS2322: privacy renderer rejected ScreenDoorWall polygon edge identifiers. V3 fixes canonical shared type via type-only import and adds strict compiler regression to existing privacy test. Hosted V3 strict contract passed with failing V2 negative control; emitted renderer JS byte-identical; full privacy and dedicated R5 geometry regressions passed; 11 validator tests passed. Repeat lighting invocation exceeded combined hosted timeout; no new pass claimed. V3 full locked build not executed here (registry EAI_AGAIN, host TS 5.8.3 vs locked 5.9.3). Only two source files differ vs V2; archive verified against recovered R4. Saved to Library.

Owner Windows V3 console output confirms LOCAL_GATE_PASSED, locked dependencies, asset sync, npm tests, production build and CAD sample export (2026-11-30 05:59 UTC). Result: EZTakeoff_R5_Validation_Result_4c7bf5ad3830.zip, reported SHA256 fe312f27de980d602d6dd495ce8162f4a43813b4e7c73b065b1bdab4c6afd54d; local directory %LOCALAPPDATA%/SSDesignBuild/EZTakeoffDev/reports/R5-validation-20261130T055934848734Z. No deployment performed. Result archive not yet attached or independently inspected. Next: owner attaches exact result ZIP; verify its hash, source/build manifests, full logs and CAD outputs. Complete independent CAD/solid and task-specific browser/visual QA before release; document remaining limitations. Do not repeat dependency setup or canonical gate merely to recover already generated artifacts. If source changes after validation, rerun gate. Then prepare verified source/build ZIP + normal PowerShell sync, exact-head Ready preview, pinned PR merge and matching published production. One production deployment; no Codex/Work required.

Retain R4 compact crew sheets, staggered rims, flat nailers/carriers, optimized cuts and order overrides, R3 physical CAD, R2 decorative profile approximation, lighting and concrete improvements. Structural and supplier approval separate. No app STEP export. Update checkpoint at meaningful milestones and after verified publication.
