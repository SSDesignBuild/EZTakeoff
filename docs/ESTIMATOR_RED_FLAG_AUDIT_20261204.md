# Estimator red flag audit — 2026-12-04

Source: read-only inspection of the active Estimator Supabase `pricing_settings.red_flag_rules` record (13 saved rules), the current Estimator catalog, and the local `SnSEstimatorIntegration` source. No live pricing setting or customer quote was changed.

| Saved rule | Finding | Local correction / status |
| --- | --- | --- |
| Montgomery County / Clarksville survey | The saved $1,500 fee used city **or** county keywords, so a Clarksville address outside Montgomery County could match. | Runtime now requires Tennessee plus an explicit Montgomery County designation and replaces the city-based warning text. Studio sends no survey fee; Estimator remains the only fee owner. |
| Williamson engineering | Saved text says aluminum $800 even though the active Renaissance engineering service is $600. City names also cross county boundaries. | Runtime replaces stale text and requires Tennessee plus explicit Williamson County. Studio maps deck/wood-roof work to separate Wood Structures jobs and a Renaissance cover to its engineering job when required or requested. |
| Custom Wood Structure — “engineering at all times” | Conflicts with the owner's confirmed optional-outside-Williamson policy. | Suppressed at runtime; optional requests remain available. The other wood-structure design-check reminder remains. |
| “4 Steps or more” | Had no location or item keywords, so the generic matcher never displayed it. | A quoted flight with at least four stair steps and no graspable handrail now prompts review. This is advisory; actual jurisdiction/flight geometry still needs verification. |
| Wood demo / haul out minimum | Saved advisory says $800; prior generic demolition service was $1,500 per job and did not represent measured deck removal. | Separate Wood Deck Tear Out service at $7.60/sq ft; quote line applies $800 per-job minimum before the selected tier multiplier. |
| Concrete demo / haul out minimum | Saved advisory says $1,500. Read-only live `pricing_settings.custom_services` check found exact ID `custom-custom-extras-tear-out-demo-concrete`, unit `Sqft`, base price $10. | Concrete uses that service and a $1,500 per-job minimum, independent of wood demolition. If the service is unavailable in a different catalog, pricing holds for manual review. |
| Murfreesboro deck footings | Saved city **or** Rutherford County keywords could show a Murfreesboro-specific note for other Rutherford towns. | Runtime now requires the explicit city of Murfreesboro, Rutherford County, and Tennessee. |
| Williamson concrete layout | Saved county-only trigger showed a concrete layout reminder on non-concrete quotes. | Runtime requires concrete scope in the quote. |
| Stair pad footing | Saved `Deck` keyword showed a stair-pad reminder on decks without stairs. | Runtime requires a quoted stair item. Physical stair destinations separately determine whether a new concrete pad is in scope. |

The remaining saved reminders concern wood-roof selections, cutting existing concrete around footers, deck fastening, and pressure-treated minimum project size. They have no automatic fee, and no new price was inferred from their text. The PT minimum wording needs an owner decision before it can become a billing rule.

Verification: `node --test tests/design-quotes/studio-services.test.mjs` passed in the Estimator source, including location/red-flag cases and distinct wood/concrete minimum-charge examples. The live red-flag record still contains its old wording; the local runtime guards and replacement Williamson message take effect only when the Estimator candidate is released. Production pricing is unchanged until then.
