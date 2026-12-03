# EZTakeoff - canonical continuation

Read the current instructions and checkpoint on the GitHub documentation-only branch before editing:

- https://github.com/SSDesignBuild/EZTakeoff/blob/continuity/AGENTS.md
- https://github.com/SSDesignBuild/EZTakeoff/blob/continuity/docs/PROJECT_CONTINUATION.md

Use ChatGPT and ordinary ZIP + owner-run PowerShell as the default. Codex/Work are optional. Verify main and published Netlify first; recover newer source checkpoints. Never merge the continuity branch wholesale. Preserve actual edits and evidence, and run all applicable QA on the final source before publication. Do not use GitHub Create Tree or automated GitHub Actions. Netlify is the sole automated CI provider. The local workspace/cache is available only on the owner's computer; do not assume hosted access. See docs/DEVELOPMENT_WORKFLOW.md.

Browser CI: follow docs/BROWSER_CI.md and the living continuity checkpoint. Preserve the canonical asset/test/build gate plus the fail-closed Cypress step in Netlify. Use exact-head preview report and screenshots for independent review; do not merge a failed or unreviewed preview. No repeated owner-side test ZIPs.

Follow the owner results format in the canonical AGENTS.md at every handoff. Record each fix, method, test evidence and the next action for every open item.
