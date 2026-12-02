# December owner review

Baseline is PR 45 at `edece674`. Times refer to the 25:38 owner recording. The recording, transcript, and customer media stay outside Git. A row closes after the corrected build reproduces the owner's workflow and the result is inspected.

| Video time | Acceptance check |
| --- | --- |
| 00:00–00:52 | Upload a house photo and generate editable house geometry. Enter an address and retrieve its licensed parcel automatically. Keep the drawing on the plot as it changes. Prioritize properties within 60 miles of La Vergne, Tennessee. |
| 00:52–02:19 | On phone and tablet, tap or drag to measure a segment and see its dimensions. Show the reconstructed house footprint and selectable attachment sides on the drawing board and in 3D. |
| 02:20–04:45 | Check wood lean-to wall, fascia, and roofline placements from multiple angles. Keep the selected structure visible and anchored. T&G sits against rafters at actual ½- or ¾-inch thickness and approximately 5–6-inch board faces. Support both board directions, flat ceilings and side siding infill. |
| 04:46–07:38 | Keep the scene visible while editing. Use one horizontal configuration area directly below it. Fix invisible labels and remove duplicate style, frame, roof and ceiling pickers. Offer screen activation, open-view or standard style, and a card for each actual left, right and numbered front wall. |
| 07:39–10:26 | Put uprights, guard, kick and door configuration on the selected wall. Give privacy its own control with replacement, inside and outside placement. Repeat the same measured wall navigation for Elite sections, windows and doors. |
| 10:26–12:45 | Anchor aluminum patio covers to the selected fascia, wall below fascia or roof plane. A client can view, edit permitted finishes and submit a proposal. Staff can see disclosed engagement. Produce a distinct photorealistic design visualization using the calibrated house and new project. |
| 12:45–15:37 | Switch wood and aluminum roofs in one action. Check attached and freestanding gables. Configure individual gable infill with screen, windows, siding or T&G, plus rear closure and coil. Check sloped ceiling against rafters. Preserve the accepted single king post and correct tied/braced choices, including the cross beam. |
| 15:37–17:57 | Show the actual tie and braces, K-style gutter end caps, outlets and downspouts. Use supplier-readable names and quantities for pipe, hangers, screws and elbows. Keep SKU entry out of sales. Use the room workflow for wood and aluminum alike. |
| 17:57–20:46 | Finish soffit and bird boxes, contain rafter tails, close beam ends, wrap posts to bearing, and include the front beam wrap. Align guard runs to usable cover posts and remove redundant guard posts in the model and order. |
| 20:47–22:45 | Open plans from the review. Show the actual under-stair support beam on the relevant overall, elevation, framing and stair sheets. Supply the applicable patio cover sheets. |
| 22:46–25:38 | Preserve board colors on the supplier list. Identify flat-support fasteners by use and specification and 1½-inch 10d hanger nails where the selected connector schedule calls for them. Explain each order hold against an actionable setting and clear resolved warnings. |

## Release evidence

The candidate includes the adjustable 3D view, one configuration dock, measured wall cards, touch segment feedback and wood/aluminum switching. The ceiling tests cover rafter contact, both board directions, and ½- and ¾-inch boards. Staff Auth, project isolation, concurrent saves, photo permissions, proposal acceptance, expiry and revocation passed against the dedicated US East database with synthetic accounts.

The November 23 Estimator web deploy exposes the authenticated GoHighLevel quick-fill RPC. Studio uses that RPC and saves the selected contact ID with the design. Existing Estimator quotes can be selected by contact and rep. Automatic creation of priced quotes, reopening designs inside Estimator and displaying client engagement there require the matching Estimator integration. Client sharing stays gated pending full 3D snapshot parity. Automatic parcel retrieval covers exact Metro Davidson matches and authorized local datasets. Rutherford coverage, complete house reconstruction, photorealistic output and the remaining construction checks above are open.

| Area | Available for review | Remaining acceptance work |
| --- | --- | --- |
| Consultation | One dock, adjustable 3D view, measured wall cards and grouped wood options. | Review the owner’s layouts on a physical phone and tablet. Check all per-wall doors, gable choices and privacy mounting positions. |
| Existing house | Layout shows the same modeled wall endpoints, windows, doors and roof extent as the 3D house. The photo workflow can apply recognized openings together and retain their inferred measurement status until field verification. | Detect and edit roof shapes and multiple facades. Verify attachments and retained/demolished scope against real measured examples. Deliver photorealistic output. |
| Construction | Sloped ceiling checks include two board directions, two thicknesses and rafter contact. | Inspect beam wraps, soffit returns, rail-post reuse, drainage hardware, under-stair support on each crew sheet and actionable purchasing holds. |
| Sales integration | A signed-in rep chooses a GoHighLevel lead, selects an eligible existing quote, reads its saved prices and saves the design revision. Its staff link can reopen the saved revision on a second device using Estimator permissions. | Verify service-to-price mappings and new quote creation in the current Estimator. Add the staff link and client view activity to its customer and rep screens. |
| Client review | Dedicated Auth, private photos, revision arbitration, expiration, revocation, engagement timestamps and proposal acceptance passed live fixture checks. | Prove complete sanitized client 3D geometry for every supported service before enabling shared links. |
| Parcel coverage | Metro Davidson lookup and saved, authorized county exports. | Obtain a commercial-use parcel source for Rutherford and expand across the 60-mile service radius. |

Run the application and CAD regressions, production build and real browser gate on the release source. Exercise each corrected interaction on the Git-built preview. Compare the responsive Studio, mounting geometry, crew sheets and material list against the checks above. Verify the dedicated Supabase Auth, Data API and Storage policies using isolated fixtures. The Estimator integration has its own credentials and identity contract.
