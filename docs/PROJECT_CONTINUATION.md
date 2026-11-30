# EZTakeoff — living source of truth

Updated: 2026-11-30 UTC (November 29 Central). Read with [AGENTS.md](../AGENTS.md). This is the canonical mutable handoff; continuity is documentation only, not an app development base.

## Verified production baseline

- Repository: https://github.com/SSDesignBuild/EZTakeoff
- Production: https://eztakeoff.netlify.app
- Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
- R4 main/published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8; PR #42; tree e32ad842f23342598ad785e151b5c0d8251c4325.
- Ready Git-built production deploy: 6b0cd200db6f571faa0aa046, November 29 at 7:34:55 PM Central. Main/deployment independently verified this session; unchanged by R5 work.
- Released R4 ZIP: EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637. This session checked all 396 payload files and 252 source blobs against GitHub tree. Do not reuse its release helper for R5.

## Active R5 work — INCOMPLETE, NOT DEPLOYABLE

Owner video Nov 29, 8:15:11 PM, 5:27 long, narration transcribed and screen frames reviewed. Recover **EZTakeoff_R5_Incomplete_Source_Checkpoint_2026-11-29.zip** from ChatGPT Library by exact filename or owner download. SHA256 f63b626e0d371f58b9638c7ddb88d4bdc1b281018a794ab50a64338196fa9147; all 257 payload files independently hash-checked; full modified source, no build or release helper. Read START_HERE.md, CHECKPOINT.json, and source/docs/R5_VIDEO_REVIEW_20261129.md (timestamped requirements, integration points, verification). Preserve this actual source before further edits.

Implemented in partial source: shared stair fascia lower profile now follows true grade-clipped stringer diagonal including interior toe station; normalized perimeter fascia texture UVs plus approximate fallback colors from real bundled swatches; stair selected fascia fallback; responsive Studio portrait grid stacking; direct screen/sunroom wall editor access. Two focused regression suites passed, including 1000-point fascia coverage test; four changed TS/TSX files transpile. Browser/visual accuracy not yet verified.

Remaining:
- Irregular deck: screen/sunroom walls follow actual turns with one counted upright per corner, independent per-section kick/chair/picture railing treatment, partial coverage, doors/Elite transoms and guards on uncovered edges. Unify 3D, BOM and CAD; existing four-side rectangle/global rail suppression is inadequate.
- Full-depth one-sided support post notch, actual 3-inch double beam width and dressed beam depth; reconcile post/beam/footing centers, bearing, cuts, CAD, and hardware. Do not extend old shallow two-cheek saddle.
- Owner requested replace carriage bolts with VersaLOK screws (5-inch structural posts, 6-inch railing posts). Manufacturer lists VersaLOK 6/8/10-inch, not 5-inch; verify product identity and approved connection detail before replacing hardware. No invented SKU/spacing or structural approval.
- Verify partial fascia, mobile portrait/landscape interactions and wall buttons in real browser.

## Environment preflight and next action

Workspace kit: **EZTakeoff_Workspace_Kit_v1.zip**, SHA256 05387267f2c88efca28f0ac5483e43116079a9e0dd823c6eec17289878f0c81b. Includes the byte-identical R5 checkpoint, reusable EZTakeoff-Workspace.py, instructions, manifests and test evidence. Helper SHA256 75e1179495bf532475058f182edbd4507561dec98f6df47e2e02edf642be4b14. AGENTS.md now mandates preflight before substantial edits. Owner-run setup creates/reuses a persistent local Git workspace at %LOCALAPPDATA%/SSDesignBuild/EZTakeoffDev/workspaces/R5, with the existing npm cache. No push/deploy, no overwrite of newer edits. Toolkit passed 18 tests (actual local Git/npm fixtures and simulated failure cases); Windows setup now confirmed by owner output below. Actual R5 preflight in hosted runtime: Node 22.16.0/npm 10.9.2, registry DNS/ping failed, locked offline install ENOTCACHED zustand-5.1.0.tgz; all 254 source files unchanged. No full app build/regression/browser QA. 

Windows setup succeeded per owner PowerShell output on 2026-11-30 at 05:03 UTC. Stale lock archived; R5 source recovered and exact lockfile dependencies installed using --prefer-offline. DEPENDENCIES_READY reported at %LOCALAPPDATA%/SSDesignBuild/EZTakeoffDev/workspaces/R5; report directory reports/20261130T050302826310Z. No setup rerun needed. Local full gate and CAD/browser checks pending; local files not independently inspected by hosted assistant. Next: continue source editing in ChatGPT, not mandatory Codex/Work. If hosted dependencies remain blocked, use the already prepared Windows workspace for the canonical gate through a tested checksummed candidate-import and validation helper; preserve newer local edits, bind all evidence to exact source, return concise results and build artifacts. Adapt/test import packaging as necessary; the existing v1 setup helper alone is not a complete candidate importer. Finish remaining R5 video requirements, complete task-specific QA, then use normal verified ZIP + PowerShell + Netlify release. Codex/Work optional. Include AGENTS.md, canonical pointer and reusable tooling in next tested release; never merge continuity wholesale. No application changes or deployment in this workflow clarification.

Preserve R4 seven compact crew sheets and optional detailed registers, correct staggered rims and flat picture-frame/breaker nailers/carriers, cut/stock optimization and order overrides; R3 physical CAD and enclosure fixes; R2 decorative S-curve approximation, deck/stair/concrete and lighting improvements. Prior R4 candidate passed 54 app suites, 41 offline helper tests and independent CAD/geometry audits; those are not evidence for R5. See archived verification and source docs. Field-verify unresolved structural connections; no app STEP exporter/browser CAD kernel yet. Update this checkpoint at milestones and after verified publication.
