# EZTakeoff — living source of truth

Updated 2026-11-30 UTC (November 29 Central). [AGENTS.md](../AGENTS.md). Continuity is documentation only; never merge this branch wholesale.

## Verified production

Repository: https://github.com/SSDesignBuild/EZTakeoff
Production: https://eztakeoff.netlify.app
Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
R4 main/published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8; PR #42; tree e32ad842f23342598ad785e151b5c0d8251c4325.
Ready Git-built production: 6b0cd200db6f571faa0aa046. Reverified during failure diagnosis; unchanged. R4 ZIP EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637; 252 verified source blobs. No R5 publication.

## Active R5 candidate — NOT DEPLOYABLE

Recover **EZTakeoff_R5_Validation_Candidate_v2.zip** from ChatGPT Library (3,594,440 bytes). SHA256 69e3e6c08f53476b3dd25c47f4a9d5d15881e4331dcb366a989c4121803cd5ab; 325 checksummed payloads, 260 source files, 51 changed/new vs R4, unchanged lockfile, no deletions. Supersedes d27ed8c2a82529f2a50e280f6061e70a9e6156dc513df5c8c0bff29da61d200e. Read START_HERE.md, CHECKPOINT.json, source/docs/R5_IMPLEMENTATION_20261130.md and R5_VIDEO_REVIEW_20261129.md.

Implemented coordinated R5 source: actual irregular polygon enclosure runs, per-edge screen/sunroom/open and treatment controls, paired corner framing, measured screen material scope and door cuts, mixed Elite/screen treatment, open-edge railing preservation and shared CAD footprints. User explicitly requires TWO pieces 2x2 7/8 framing at each shared screen corner without a patio-cover post; omit both where existing post supplies attachment. Full beam-depth single-sided seat, actual beam-pack width, shifted post/footing center, true shoulder/seat geometry, shared CAD/3D and hardware allowances. User selected shortest VersaLOK: 6-inch purchasing allowance; actual dressed 6x6 width 5.5 inches, so do NOT claim bare-post flush-through fit or approved fastener placement. Confirm appropriate connection details and tip clearance. Existing 6-inch allowance used for applicable rail posts too. Preserve earlier fascia selection/fallback, grade-clipped stair fascia and responsive/direct enclosure controls.

Irregular walls use a common joined inset; independent inside/outside placement and header/roof support require further verification. Roof footprints remain existing models; unsupported runs flagged. Screen custom-cut material quantities and Elite corner envelopes are not approved supplier deductions. Hardware symbols not manufacturer installation details.

## Evidence and next action

Owner Windows validation of original candidate installed locked dependencies and completed asset sync, then failed tests (05:42 UTC; actual 8 expected 0). Hosted reproduction matched exact assertion in test-lighting-addons-20261125.cjs:172. Old test inherited wall-attached cover on freestanding deck; real rear edge remains guarded, four post + four cap lights. Expanded regression checks both three-sided and fully enclosed four-sided cases, physical locations, exact quantities and restoration. Full corrected lighting suite passed. No runtime source change versus original R5. Seven additional previously unrun pure suites passed: deck finish, basic/installer CAD, flat support, ogee, cover fit, material register. Earlier R5 geometry/syntax results retained as historical evidence; React/Three-dependent cases still require Windows. Validator now reports first failure context/full log path; 11 helper tests passed. V2 archive integrity verified and saved to Library.

Use existing Windows workspace %LOCALAPPDATA%/SSDesignBuild/EZTakeoffDev/workspaces/R5 (owner-confirmed DEPENDENCIES_READY). Original partial source manifest unchanged. Run embedded Validate-R5.py with V2 ZIP/hash and --root; helper SHA256 9eeec1afb51f4780f5143cb28ced96548ad14b6696fd78829be8719672ec4f30; workspace helper unchanged 75e1179495bf532475058f182edbd4507561dec98f6df47e2e02edf642be4b14. Creates separate isolated candidate; preserves old failed checkout/reports; no push or deploy. Return RESULT_ZIP and console output, or full failure context. Full locked 55-suite gate/build, browser and independent CAD/solid QA still pending. Only then package verified source/build release. One production deployment. No Codex/Work required.

Retain R4 compact crew sheets, staggered rims, flat nailers/carriers, optimized cuts and order overrides, R3 physical CAD, R2 decorative profile approximation, lighting and concrete improvements. Structural and supplier approval separate. No app STEP export. Update checkpoint at meaningful milestones and after verified publication.
