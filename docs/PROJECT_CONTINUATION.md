# EZTakeoff project continuation

Read [AGENTS.md](../AGENTS.md) and the [acceptance register](https://github.com/SSDesignBuild/EZTakeoff/blob/release/r7-signature-20261202/docs/OWNER_ACCEPTANCE.md). Continuity contains documentation only.

## Source and release gate

Production/main `348cd6dbf36d03145c14b6feb7dad256b74f7cad`, Ready Git production deploy `6b0e67648a235a0db167964b`. [PR 45](https://github.com/SSDesignBuild/EZTakeoff/pull/45) is open on `release/r7-signature-20261202` (requested baseline `f540145`). Last successful Git preview `e179c9e`, deploy `6b10ad019d808c431b565284`, passed 17/17 cases and 36 PNG hashes, including the stair support, E101–E103 and fan panels. The newer pushed head `2852e7244b0f1c96c0fdb38c53c4d33b330215e0`, deploy `6b10af7738b691c1ce5115b3`, failed one of 17 cases. The per-wall station saved 113.9 instead of the entered 60 inches. The other 16 cases passed. Owner approval remains outstanding. Keep production and PR merge on hold.

## Current work

Work continues in the release checkout on the actual attached December 2 updates recording (27:54+), the separate patio CAD recording and earlier acceptance items. Local WhisperX results, local frames, construction regressions and actual browser workflows supply the evidence. Keep customer media out of Git. The latest working changes cover native wall station editing, wood framing/closures/drainage, independent wall doors, Town & Country panel drawings, existing-house geometry and parcel placement, native client presentation and the finish dock. None of the unpushed work has a passing Git preview yet. Run the complete regression suite, build and real preview gate before marking items verified.

## Database and Estimator

Dedicated EZTakeoff project `izepxyqeizhiwmulvrwa` applied `20261203013900_shared_construction_defaults`. A rollback test verified confirmed-invite manager activation, staff read, revision-checked writes and denied anonymous/unauthorized edits. The owner-designated admin is reserved in the private database. Its activation requires the verified dedicated Auth identity. Estimator remains a separate authenticated system with its own pricing and identity. Studio supports lead quick-fill, existing-quote prices and stored design revisions. New priced quotes, in-app reopening and activity require verification against the Mac mini source and existing server contracts. Native changes go through Xcode and Apple review.

## Resume

Continue on PR 45. Inspect the current push and its exact Git-built preview. Verify rendered coverage against both recordings, preserve any unresolved field/supplier/licensing requirements and update this record with the final result. No merge before owner acceptance.