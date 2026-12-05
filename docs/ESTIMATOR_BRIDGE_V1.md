# External estimator bridge v1 (transport neutral)

The **Sales Consultation** app does not price projects. Prices must come back from the existing external estimating app. In v1 it uses a JSON download/import. This boundary can be replaced later by a secure HTTPS API with user-supplied endpoint, OAuth/service auth, idempotency and server-side authorization.

## Request from EZTakeoff
`src/lib/estimatingBridge.ts` exports `createEstimateHandoff(project)` with:
- `schemaVersion: 1`
- `messageType: "sns.eztakeoff.estimate-request"`
- `projectId` and integer `revision`
- `customer`: name/address/phone/email
- `project`: deck or covered deck + selected cover family/color
- `geometry`: footprint in feet, areaSqFt, deckHeightFt, stairCount
- `selections`: all approved configuration values
- `materials`: authoritative material list
- `blockers`, `assumptions`
- `photoAttachedToThisPayload: false` — **photo never attached**

## Response imported from external estimating app
```json
{
  "schemaVersion": 1,
  "projectId": "same-project-id-as-request",
  "requestRevision": 3,
  "externalEstimateId": "EST-12345",
  "quotedAt": "2026-11-17T19:00:00-06:00",
  "tiers": [
    {
      "id": "good",
      "name": "Good",
      "price": 25000,
      "currency": "USD",
      "scope": "Complete scope approved by estimator...",
      "includedOptions": ["Composite decking", "Aluminum railing"]
    },
    {
      "id": "better",
      "name": "Better",
      "price": 32000,
      "currency": "USD",
      "scope": "Enhanced scope approved by estimator...",
      "includedOptions": ["Composite decking", "Drink rail", "Cover"]
    }
  ]
}
```

Importer validates projectId, exact requestRevision, nonnegative USD amount, distinct tiers, field length constraints; rejects stale or cross-customer prices. Changes to design increment revision and clear pricing. Salesperson selects one of the returned tiers; app exports `sns.eztakeoff.accepted-scope` with selected price/scope as **draft awaiting client approval**, not an executed contract.

## Opening a saved design from Estimator

Use the Studio origin and `/consultation/from-estimator/{quote_designs.id}` for a staff link. Estimator can query its own visible `quote_designs` by `quote_id` and use a separate link for each design. Pass only the design UUID in the link. Studio uses its Estimator session to read that specific record under the existing row policies. A new device prompts for Estimator sign-in. The rep chooses the revision to load and confirms before replacing a different draft on the device.

Studio preloads leads using Estimator's `sns_ghl_customer_quickfill_v404`, filters open quotes by the selected contact and rep, reads their stored cash and financing prices, and saves the design revision with its quote reference. The November 23 Estimator web build was used to verify the lead and quote contracts. Automatically pricing changed geometry, creating priced quotes and showing client engagement inside Estimator still require integration with its pricing and staff screens.

## Matching the Mac mini Estimator release

The supplied v1.0.61 build436 archive contains React source and an iOS Xcode project. Its main React module implements `buildQuoteLineRows`, `saveQuote`, and `loadQuote`, and reads saved cash/financing price fields. Studio's quote-design reopen URL was absent from that module. The private archive SHA-256 is `749fcc290d05a3e245462724feb242945db2d11ffebbffbbfb89828fb368052a`. Retrieve the owner’s build436 Mac-ready archive from their private OneDrive and compare it with the Mac mini build before editing Estimator.

1. Keep Estimator's authenticated quick-fill and eligible-quote lookup for the consultation. Keep the returned contact, rep, quote, design ID and revision together.
2. For automatic creation/repricing, have **Estimator** expose its reviewed quote creation and calculation path to the authenticated rep. Match each supported EZTakeoff service and SKU to its Estimator pricing input. Submit an expected design revision and an idempotency key so retrying a save cannot create a second quote. Return the quote ID, priced revision, and any unmapped items. Show stale prices after a revision change only as history.
3. Store the quote/design association and open the existing Studio deep link from the Estimator quote screen. Use Estimator's existing permissions for that quote. A server migration can provide an endpoint or data to an existing reader. A new native button, navigation, push handling or installed pricing-code change needs the matched Xcode project and Apple review.
4. Keep client views and proposals attached to a sanitized shared design revision, with the existing disclosure, expiry and revocation. Deliver new cross-app activity through a staff-authorized server contract after client review parity has passed. Verify that a different rep cannot view the event or quote, double-saves return one quote, and a changed design invalidates its prior price.

These are integration steps. No new Estimator pricing endpoint or App Store build is included in this release.

## December integration candidate

Estimator's existing authenticated `quote_designs` record now carries `design_json.estimateHandoff`, generated from the Studio geometry on save. Its revision is the local project revision. The separate `current_revision` column is the cloud optimistic lock. An older design can be reopened and saved to generate its handoff. If adding the handoff would exceed the existing 1 MiB limit, the design uses the original storage format and the rep can export its complete request from Review & export.

The private Estimator candidate calls `sns_save_design_quote_v1` with the cloud revision and its usual quote-save fields. Estimator resolves service keys and quantities against the installed catalog, calculates prices in its editor, and holds unmatched scope for staff review. On reopen, the authenticated `sns_read_design_price_v1` response includes the saved quote tier. The build 438 contract can also return comparison tiers the salesperson explicitly offered for those quote terms. Studio displays only the tiers returned for that priced revision.

Each tier's `price` is its cash total in USD. An optional numeric `financingPrice` supplies the independently calculated financing total in USD. Omission or JSON null produces a cash-only offer. Review & export displays both amounts to the cent when available. Staff select a returned tier before exporting the draft scope. Its existing `priceUSD` field carries the cash total and its optional `financingPriceUSD` carries the financing alternative. The draft awaits client approval and leaves the payment method undecided. The quote picker continues to display its stored amounts. A change to the design invalidates the imported offer.

Each design saved to the Estimator cloud prepares a PNG, including designs awaiting their first estimate. Studio renders the saved cloud revision at `sns-design-private/<design UUID>/revision-<cloud revision>.png`. The Estimator snapshot migration must be present before Studio uploads. This is independent of the explicitly uploaded property photo. The separate private sale worker writes the frozen design's staff link and image into the existing job file system.

The Estimator-client review draft is attached to the Estimator project and the `/quote-review` route. Dedicated staff reviews still use the EZTakeoff project's existing `/review` route. Both retain the production feature gate. The Estimator draft retains dated visits, proposals and a staff-only issued estimate. A client opening the link sees the disclosure before loading the model. Each visible visit counts once across render retries. The rollback-only tests exercise these semantics on synthetic data. Activation still requires exact geometry parity, staging Data API and browser verification.

On Estimator-backed proposals with a linked lead, staff approval sends the accepted finish proposal and a regenerated Studio takeoff together. The server verifies the link owner, saved design revision, selected lead and each proposed finish before saving the new design revision and revoking the used link. The revised takeoff is available in the same quote's editor immediately. Studio prepares the revision image after approval. The issued estimate remains available for comparison while the previous selling price is cleared from the revised design. An older design without a lead can still accept a change and select its Estimator lead on reopening.

Build 439 maps supported installed deck boards, measured guard runs, stairs and matching drink rails to the Estimator catalog. The rep reviews remaining scope in the quote editor. Estimator owns the installed service keys, tier prices and financing. A changed or unsupported line cannot silently acquire a selling price from Studio.

The versioned Estimator issuance endpoint saves an immutable receipt for a confirmed GoHighLevel estimate, including saved lines and totals. A timeout after provider submission leaves an outstanding request. Staff can check that request without submitting the estimate again. Provider estimate creation, disclosed client model visits and submitted finish changes are separate events. The Quotes screen reads each through the existing staff permissions. A secure design link is optional for recording the provider estimate.
