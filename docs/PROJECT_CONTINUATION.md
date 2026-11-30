# EZTakeoff — living source of truth

Updated: 2026-11-30 01:52 UTC (November 29, 2026 Central). Read with [AGENTS.md](../AGENTS.md). This is the canonical mutable handoff; historical snapshots in release ZIPs or main are not current status. This branch is documentation only.

## Verified production baseline

- Repository: https://github.com/SSDesignBuild/EZTakeoff
- Production: https://eztakeoff.netlify.app
- Netlify site: afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764
- R4 main and published commit: 509d1f9a0dea0972279a9ccfe245be72c9f2f9c8
- PR #42 merged; candidate head 97a0580a3d9ed90cda95186ce637479eeab49d14.
- Published Git-built Ready production: 6b0cd200db6f571faa0aa046, November 29 at 7:34:55 PM Central.
- GitHub main and Netlify current deploy/detail independently checked in this session; matching commit. Recheck at start of next session.

## Portable recovery

R4 archive: EZTakeoff_2026-11-26_R4_Source_and_Build.zip, SHA-256 e6d8b632cb9f4fdbc6e1d191de544dc324092e6cf6bb9d36b52e9b3897091637. Owner Downloads or ChatGPT Library by exact filename; verification report EZTakeoff_R4_Verification.md and sample EZTakeoff_R4_Crew_Planbook_Example.pdf. Archive was prepared against R3 main aa611bae18207c92fbdd150f32d9afe45a9d2ed8; now released. Do not rerun old release helper for new changes. Prefer clone of current verified main for fresh work. No private artifact access identifiers in this public file.

## Current product state

R4 adds seven default crew views (overview, decking, framing, elevation, footing specifications, stairs, railing), optional detailed registers, per-sheet and whole-set PDF/DXF exports, actual cut lengths and hardware keys. Staggered band plies, flat picture-frame/breaker nailers with lowered carriers, triangular rips and actual beam-ply contacts are shared physical geometry. Takeoff search/filter, calculated vs ordered quantities, row reset and feedback preserve saved overrides and full-order exports.

R3 retains physical installer CAD, exact member cuts, product-specific board widths/thickness, enclosure-aware railing, door/receiver and roof clearance corrections, structured cuts and stock assignments. R2 retains reference-guided S-curves, no arbitrary sunroom closure board, concrete defaults, quick-action navigation, user-authorized railing images, symmetric lighting, all enabled lenses glowing, fan lights and stair-post clearance. Preserve existing functionality, not only latest changes.

Relevant files: src/lib/constructionFraming.ts, constructionAssembly.ts, deckFinishSupport.ts, constructionCadInstaller.ts, constructionCadScene.ts, constructionCadExport.ts, constructionProjectCad.ts; src/components/ConstructionCadPanel.tsx, MaterialTable.tsx, visual3d/DeckStructure3D.tsx; inspect current source for exact entry points. Detailed references: docs/CREW_PLANS_R4.md, docs/CAD_ENGINEERING_R3.md, docs/DEVELOPMENT_WORKFLOW.md.

## Evidence and limits

Prior R4 candidate verification reported 54 application suites, production build, 41 offline release-helper tests, 8 drawing cases/56 pages, 314 native dimensions, zero DXF audit errors/fixes or text overflow, 1851 solids and 9152 contact anchors across six fixtures, 396 checksummed payload files. See archived report for scope. These are prior-release results, not a new test run. Live browser/WebGL E2E was unavailable during candidate preparation. Current session verified deployment metadata, not app interactions or byte-level package parity. Post/beam details and unverified connector patterns remain field-verify; structural approval is separate. No application STEP export/browser CAD kernel yet.

## Active work and next action

Current task: establish persistent cross-chat/Codex/Work continuity. No application edits or deployment requested. AGENTS.md created on continuity; this checkpoint replaces the stale status on that branch. No known unpublished application candidate from this conversation. Next session: read both canonical documents from continuity, verify main/deploy, retrieve any newer saved candidate before edits, then implement the owner's next request. Include AGENTS.md and a canonical checkpoint pointer/snapshot on main in the next normal tested code release; do not merge the continuity branch wholesale. Save progress to this branch at milestones and handoff; keep this record below 700 words. Use established source/build ZIP + one PowerShell release workflow.
