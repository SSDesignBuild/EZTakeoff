# EZTakeoff project continuation

Updated 2026-12-03 05:56 UTC. Read [AGENTS.md](../AGENTS.md) and the [reference UI acceptance checklist](https://github.com/SSDesignBuild/EZTakeoff/blob/4998ee4fad139ae089e440bb48f08b4c4155a0f8/docs/OWNER_UI_REFERENCE.md).

## Release and owner acceptance

[PR 45](https://github.com/SSDesignBuild/EZTakeoff/pull/45) is open on `release/r7-signature-20261202`. Source `4998ee4fad139ae089e440bb48f08b4c4155a0f8` descends from the previous Ready mobile preview `6d1e5cd` and requested baseline `f540145`. The [reference UI Git build](https://app.netlify.com/projects/eztakeoff/deploys/6b11045c6b87d0065477ffa8) is in progress. Prior commit `29efa79` passed regressions and build, and 18 of 21 browser cases. The follow-up keeps the open Project menu above the panels, hides it from hit testing while closed, and handles absent pre-save wall settings in the test. Production remains Ready at `348cd6dbf36d03145c14b6feb7dad256b74f7cad`, deploy `6b0e67648a235a0db167964b`. Owner approval gates any merge.

## Reference UI pass

The owner rejected the previous layout and asked to match the supplied phone/tablet Screen and Sunroom mockups across the application. Rebuilt the shared compact header, preview-first navigation, measured wall selector, mobile accordions, tablet card grids and anchored room actions. Shared teal, ivory and brass tokens also cover Admin Takeoff, the library, dialogs and account/client entry. Existing product geometry, options, material quantities and export behavior are retained. Studio changes preview as a draft and Save commits them. Duplicate and Apply to all keep actual measured walls and their independent entries. Checked receipt of earlier supplied assets via tracked logo and manifest paths.

Independent Edge review passed at 390 × 844, 768 × 1024 and 960 × 922 after fixing the original room footer visibility, legacy field contrast, active underline and tablet density. Verified no horizontal page overflow, keyboard accordions, selected wall readability, staged-save persistence and preview expansion. Admin checks covered all seven services at 390, 960 and 1440 px, including section-specific previews and a complete multi-page export. TypeScript/Vite passed locally. Finish the exact Git browser gate and inspect published captures before owner handoff.

## Prior work and next scope

The [video results](https://github.com/SSDesignBuild/EZTakeoff/blob/6d1e5cdc9d0ea5a1ceba6a2fe128a7546f4e48b0/docs/OWNER_REVIEW_MOBILE.md) record local WhisperX, the CAD and Classico fan fixes, wood drainage, photo draft and icons. Private footage and supplier PDFs stay in owner storage. No feature backlog work proceeds until the owner accepts the reference UI.

The dedicated EZTakeoff database `izepxyqeizhiwmulvrwa` has the confirmed master admin and shared-defaults migration `20261203013900_shared_construction_defaults`. Auth uses the approved PR activation route until release. The Estimator source is 1.0.61 build 436. Use the matching Mac mini checkout for future native changes and keep the separate pricing authority. [Estimator contract](https://github.com/SSDesignBuild/EZTakeoff/blob/4998ee4fad139ae089e440bb48f08b4c4155a0f8/docs/ESTIMATOR_BRIDGE_V1.md). External guest sharing still requires staging and all-service parity. Wilson and Rutherford exports, complex home measurements, independent CAD re-save and physical iPhone/iPad acceptance remain open. No new dependencies or paid services.
