# Renaissance insulated-roof shingle option · 2026-12-04

## Source and model

- [Renaissance's Moderno FAQ](https://www.renaissancepatio.com/model-resources/moderno/) and [Contempo model FAQ](https://www.renaissancepatio.com/models/contempo/) state that shingles can be installed over their insulated roof panels. [Classico FAQ](https://www.renaissancepatio.com/model-resources/classico/) says the same.
- [GAF's low-slope bulletin](https://www.gaf.com/en-us/document-library/documents/technical-bulletins-%26-notes/r-127-shingle-application-on-low-slopes.pdf) permits most GAF shingles from 2:12 with specific underlayment requirements for 2:12 to below 4:12. The Renaissance frame planner's Studio roof is 0.5:12; its gable has a nominal 3.43:12 pitch across the frame. Side overhangs lower the actual rendered edge-to-ridge pitch; Studio checks that actual pitch remains at least 2:12 and flags an incompatible saved selection.
- Shingle area is the full roof width including side overhangs × the full projection including front/rear overhangs × `sqrt(1 + (ridge rise / half roof width)^2)`. Estimator verifies the rise from the frame width and nominal gable pitch, then receives area in 100-square-foot squares. It uses its existing `custom-extras-shingles-attached-to-roof` service ($600 per square in the checked-in catalog). The existing insulated-panel base remains part of the cover scope; the shingle overlay is an extra service.
- The 3D roof shows a textured asphalt overlay and ridge cap on both measured slopes. The color picker is a visual reference, not a supplier SKU. Material export reports net sloped area and explicitly excludes waste and accessory quantities. Confirm the exact shingle, underlayment/flashing, panel attachment, added load and HOA specification with Renaissance and the engineer before supplier ordering.

## Verification

`node scripts/test-consultation-foundation.cjs` passed all three eligible families and rejected a stale Studio-pitch shingle selection. `node --test tests/design-quotes/installed-services.test.mjs` passed five Estimator cases, including matching measured squares and low-slope rejection. Exact-head browser and hosted preview evidence remain pending for this batch.
