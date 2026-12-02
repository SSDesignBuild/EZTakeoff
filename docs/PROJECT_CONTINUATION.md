# EZTakeoff project continuation

Updated 2026-12-02 13:35 UTC. Read [AGENTS.md](../AGENTS.md) and the [timestamped owner acceptance register](https://github.com/SSDesignBuild/EZTakeoff/blob/release/r7-signature-20261202/docs/OWNER_ACCEPTANCE.md).

## Source and deployment

Production R6 is Git commit `348cd6dbf36d03145c14b6feb7dad256b74f7cad`, Netlify site `afb809fb-cc3e-4b69-ae1a-1e8d5fd8c764`, Ready Git-built production deploy `6b0e67648a235a0db167964b`. Prior R5 rollback is `6b0e0f22f15709a7700f73ec`. [Production](https://eztakeoff.netlify.app)

Continue from [PR 45](https://github.com/SSDesignBuild/EZTakeoff/pull/45), branch `release/r7-signature-20261202`, commit `68311d99d8cc5035c31168bfe2b1a540e57f342f`. The owner rejected the older `edece674` layout. The complete 25:38 recording has been reviewed. Keep recordings, transcripts, customer photos and credentials outside Git. Production awaits owner review and outstanding release criteria.

## Photo reconstruction and Studio

Uploading a property photo starts on-device analysis. Studio proposes a visible facade, openings, and a roof profile and displays a rotatable, photo-textured volume. Reps can trace corrections, set scale and depth, mark a door or window, split and omit a building section, and outline a foreground object. Switching back to Property allows restoration. The main scene and drawing use the same retained sections. Photos and trace coordinates are omitted from the estimate handoff. Hidden faces use the entered depth. Separate source views for complex roofs and multiple wings, field dimensions and photorealistic output remain open.

The Studio also has an adjustable 3D view, one configuration dock, per-wall enclosure controls, touch measurement and wood/aluminum switching. Rafter-contact tests cover both T&G board directions and two thicknesses. The register tracks outstanding crew sheets, hardware, purchasing holds and physical-device review.

## Estimator, parcels and private projects

The current Estimator web recovery comes from its November 23 Netlify deploy `6b049af2f135dfa038f65cf0`. The local ZIP contains 29 verified static assets. The deployed web build exposed the GoHighLevel quick-fill, quote fields and rep identity contract. The original Xcode and matching editable Estimator source are on the owner's Mac mini.

A rep signs into Studio with Estimator credentials, chooses a lead, selects an eligible existing quote, sees its stored cash/financing prices and saves a design revision. The staff link `/consultation/from-estimator/{design-id}` queries that record under the rep's Estimator permissions. Integrate the link and client view activity into Estimator, verify installed service pricing mappings and implement creation/repricing in the current Estimator source. Prior tests used synthetic rep and lead data.

Dedicated EZTakeoff Supabase `izepxyqeizhiwmulvrwa` belongs to Sergios Org in US East at the approved $10/month. Real fixture tests covered staff membership, conflicting revisions, private photos, expiry, revocation and proposal acceptance. Temporary accounts and projects were removed. Client sharing stays gated pending full sanitized model parity. Estimator retains its own auth and database. Parcel lookup supports Metro Davidson and authorized local exports. Secure Rutherford coverage first, then extend within 60 miles of La Vergne.

## Current source of truth and handoff

The Studio source is release branch `release/r7-signature-20261202` at commit `f540145` (`Show stair supports and cover sheets in crew drawings`), pushed after the checks below. The continuity branch remains documentation-only. The only untracked local item is the existing `supabase/.temp/` test scratch directory.

This commit projects the same measured intermediate stair-support beam shown in 3D into the overall, framing, elevation and stair crew views on a dashed `PROPOSED` layer. It stays outside the installed assembly, estimator materials and purchase quantities. The crew planbook now includes the applicable patio-cover setout, front elevation and side elevation sheets `E101`–`E103`. The CAD purpose and regression checks were updated so cover sheets can repeat one purpose while physical deck sheets remain one per purpose.

Verified locally with `npm test` (full suite passed), `node ./node_modules/typescript/bin/tsc -b --pretty false` (passed), `npm run build` (passed with the existing large-chunk warning), `test-construction-cad-crew.cjs`, `test-construction-project-cad.cjs`, `test-wood-roof-assembly-r6.cjs`, `test-r6-connection-fastening.cjs` and `test-studio-owner-upgrades-20261130.cjs`. The new crew regression proves the proposed beam reaches an applicable drawing and that the cover sheets are present. No new Netlify deploy has been made for `f540145`; PR 45 stays open for owner review.

The remaining video work is the physical-device review of per-wall doors, privacy replacement and offsets, gable infill/closures, aluminum attachment choices, beam and post wraps, soffit/bird-box returns, guard-post reuse and color-preserving supplier rows. Resolve K-style end caps, outlet/downspout fittings, hanger/strap/screw quantities and generic drainage holds against selected supplier details. Clarify flat-support attachment screws and connector-specific 1½-inch 10d hanger nails by approved manufacturer schedule. Review the new stair beam and cover sheets on real projects before release.

The Estimator source is still on the owner’s Mac mini. After it arrives, connect new priced-quote creation and repricing, design reopening, saved rep/client identity and client-view activity inside Estimator. Then reconcile the 60-mile La Vergne parcel counties, complete sanitized shared-model parity and revisit photorealistic output. Keep PR 45 unmerged until the exact-head preview and owner acceptance pass.

## Next-chat prompt

Continue EZTakeoff from the canonical files [AGENTS.md](https://github.com/SSDesignBuild/EZTakeoff/blob/continuity/AGENTS.md) and [PROJECT_CONTINUATION.md](https://github.com/SSDesignBuild/EZTakeoff/blob/continuity/docs/PROJECT_CONTINUATION.md). Reconcile GitHub branch `release/r7-signature-20261202` at `f540145`, inspect the exact Netlify production and PR 45 state, then verify the new stair-support beam and `E101`–`E103` crew sheets in a Git-built preview. Continue the outstanding video fixes listed above. Do not merge until owner review is complete. When the Mac mini Estimator source arrives, integrate against that source instead of the old checkout.
