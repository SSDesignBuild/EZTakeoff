# Cypress browser gate on Netlify (R5)

The normal Netlify Git build ends with `npm run browser:ci`, **before** the publish step. The existing asset synchronization, full application tests and TypeScript/Vite build are retained. We use Cypress's supported CLI directly in a build-command wrapper instead of installing an additional global Netlify integration (whose default onSuccess phase cannot prevent publication). No GitHub Actions, user-side browser test or new hosting service is required.

## What the browser gate does

- Installs Cypress 15.21.2 from the committed `qa/toolchain/package-lock.json` in a separate temporary toolchain. The app's package-lock.json is unchanged.
- Runs the compiled `dist` at an ephemeral loopback origin in the **Netlify Linux build host**, with the bundled headless Electron browser, a synthetic L-shaped deck fixture, isolated browser state, and software WebGL. No managed browser policy is changed. Does not use an actual customer project, token, or external Cypress Cloud service. Installation, browser binary verification, runtime exceptions, missing WebGL, failing/skipped tests and incomplete evidence fail closed.
- The current contract has 23 browser cases across mobile dimensions, WebGL, enclosure and photo editing, pricing association, CAD, project access, saved finishes, exact deck keyboard entry, and compact Studio controls. See `qa/contract.cjs` for the required case names.
- The current contract requires 55 viewport PNG screenshots and a sanitized exact-commit report. In successful deploy previews only, `/__qa/report.json`, `/__qa/build-manifest.json`, `/__qa/toolchain-lock.json`, `/__qa/review.html`, and the named PNGs are published with the candidate. Reports bind the compiled file hashes and exact commit. No QA evidence is copied to production. Failed runs stop the build; assertion diagnostics appear in Netlify build logs, not as a successful preview.

## Release procedure

The preview-only helper transfers the complete candidate with normal Git and waits for a Ready deploy of the exact head. It never merges. Inspect the report and actual screenshots from that preview and verify commit and manifests. A Ready preview with a missing/mismatched report is not sufficient. Fix real defects, revalidate the changed head, and merge only after independent review; the same browser gate also runs on production. If Cypress installation or Netlify WebGL support is unavailable, retain current production and diagnose the build log. Do not skip or disable the gate.

These tests cover emulated viewport dimensions and synthetic touch, not native mobile hardware, structural engineering or exact manufacturer color fidelity. No baseline pixel-perfect comparison has yet been established; captures are for independent visual review, not proof of a screenshot regression comparison. The first live Netlify run is required to establish actual browser compatibility and verify the integration.

References (reviewed Nov 30, 2026):
- https://github.com/cypress-io/netlify-plugin-cypress (postBuild vs onSuccess behavior)
- https://docs.cypress.io/app/get-started/install-cypress
- https://docs.cypress.io/app/references/command-line
- https://docs.cypress.io/api/node-events/before-run-api and https://docs.cypress.io/api/node-events/after-run-api
- https://docs.cypress.io/api/node-events/browser-launch-api
- https://docs.netlify.com/extend/develop-and-share/develop-build-plugins/
