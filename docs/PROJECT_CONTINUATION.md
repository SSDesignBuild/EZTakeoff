# EZTakeoff current checkpoint

## November 26, 2026 - R4 crew plans and framing candidate

Repository: `SSDesignBuild/EZTakeoff`. Production: https://eztakeoff.netlify.app.
Netlify site: `afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764`.

Verified starting main is `aa611bae18207c92fbdd150f32d9afe45a9d2ed8`, merged
through PR #41. Published Ready Git deploy `6b08f534a438ce93c2641527` was
published November 26 at 9:14 p.m. CST. All 243 portable R3 source files matched
that Git tree. R4 is a new candidate; a ZIP/build does not establish publication.

## Permanent release workflow

Deliver grouped, thoroughly tested changes as a complete source-and-build ZIP
and one owner-run PowerShell block. `Release-EZTakeoff.py` uses normal Git/GitHub
CLI synchronization, exact Git-built Netlify preview verification, pinned PR
merge, then published-main verification. No connector source writes, Create
Tree, manual deployment, force push or automatic GitHub Actions. Proposed R4
branch: `release/crew-plans-framing-20261126-r4`. Its expected main is the
verified R3 commit above. Build/fix requests authorize implementation and testing;
do not repeat permission questions.

Use a fresh native file download link for the release ZIP. The owner previously
could not download an old sandbox link. Do not change a ZIP after publishing its
checksum; the helper verifies every packaged file and preserves resumable state.

## R4 changes

- Default crew plans follow the requested seven views: overview, deck boards,
  framing, side elevation, footing specifications, stairs and railing. Omit
  inapplicable stair/rail views. Hardware keys belong on the relevant sheets.
  Detailed R3 drawings/registers and the complete source-coordinate CSV remain
  optional. Many distinct stair flights use readable continuations of that view.
  Preview and single-sheet/whole-set PDF/DXF export use the same scene.
- Double-band corners use full-height staggered ply ends. Flat picture-frame
  and breaker supports occupy the required clear bays, with actual lowered
  carriers supporting ends, joints and intermediate stations. Shared cut
  geometry drives 3D, plans, optimized lumber and attachment allowances.
  Rotated triangular rips retain their real outlines; beam connections reference
  only the actual touched plies.
- Crew navigation is visible and keyboard accessible. Export scope is explicit.
  Material search/category/adjustment filters preserve whole-order exports.
  Ordered and calculated quantities remain distinguishable. Per-row reset,
  save feedback and reset undo preserve existing saved keys and model geometry.
- `docs/CREW_PLANS_R4.md` records the manufacturer blocking reference and the
  original UI guidance behind these choices. It supplements the inherited
  source/units/exchange basis in `docs/CAD_ENGINEERING_R3.md`.

R3 geometry, manufacturer dimensions, physical stairs/skirting, native CAD and
enclosure/video fixes remain. R2 S-curve, patch-board removal, concrete defaults,
quick-action navigation, owner railing photos and lighting improvements remain.

## Verification and continuation

Read this archive's `VERIFICATION.md` and `CHECKPOINT.json` for completed checks,
limits and the exact source digest. The canonical gate remains
`npm run assets:sync && npm test && npm run build`. No later source mutation may
reuse an earlier successful gate. Independent ezdxf/PDF and CadQuery/OpenCascade
checks validate synthetic exports and physical solids. Carrier checks include
positive-volume clashes and actual XY/Z bearing/end-attachment anchors.

UI verification uses actual React components, state/event handlers and real
export bytes. Local browser end-to-end/WebGL review remains unavailable; it
must not be described as passed. No browser CAD kernel or application STEP
exporter is included. Any STEP example is offline QA only. Unverified supplier
internals, structural spans, foundations and post/beam connection details are
not converted into approved fabrication or structural drawings.

Resume from this checkpoint and the latest verified ZIP/Git main/published
deployment. Do not recursively reload prior conversations. Preserve Admin
Takeoff, Studio, stock optimization, customer data and pricing. Raw customer
videos and original manufacturer PDFs remain outside source. After owner
release, verify PR/head/main/published deploy, record `release-result.json` and
update this checkpoint. Keep this entry below 700 words.
