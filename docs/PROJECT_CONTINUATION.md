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

## Verification and next work

Netlify completed `npm run assets:sync && npm test && npm run build && npm run browser:ci` on the exact PR head. Ready preview `6b101d1c893828f9fe325d46` passed 73 application commands, 14 release utilities and 14 real browser scenarios with zero failures, pending or skipped cases. All 30 screenshots were independently hash-checked and visually reviewed. The released browser rendered the uploaded color patch on the 3D surface. [Preview](https://6b101d1c893828f9fe325d46--eztakeoff.netlify.app/consultation) · [Evidence gallery](https://6b101d1c893828f9fe325d46--eztakeoff.netlify.app/__qa/review.html)

Independent Edge verification on that deployment exercised a new consultation using the Franklin Carter House photo, corrected an opening, omitted a building section, outlined vegetation, checked the drawing and restored the selections at phone width. Separate checks passed for the synthetic lead/quote workflow and a live public Nashville parcel. Next, compare the preview against measured jobs and the owner's construction register; finish the Estimator screens against the Mac source. Keep PR 45 open until owner acceptance.
