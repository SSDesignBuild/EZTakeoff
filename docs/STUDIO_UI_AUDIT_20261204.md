# Studio control audit — December 4, 2026

The Part 2 owner video requested one clear route for each action, usable controls, and fewer duplicate settings. This is the local source and synthetic-browser review; the exact-head Netlify preview remains the release gate.

| Control inspected | Result |
|---|---|
| Sunroom picture windows | One visible `Picture window · fixed` choice per zone. Saved legacy `window` values resolve to the same fixed opening without a second selector. |
| Concrete finishes | One top-level Concrete tab. Style, Color, Border, and Border color are four modes within that tab. `Draw concrete area` opens the layout editor; `Edit concrete drawing` names the return action. |
| Add-feature menu | Installed features are reached through their existing tabs. The menu offers actions for features that can be added; duplicate Deck/Cover settings routes and redundant footer Details actions were removed. |
| Project, View, Add-feature, and Save & sync menus | All close on outside pointer. Project and View also close on Escape and return focus to their summaries. |
| Time of day | The Studio and presentation controls use a compact, translucent single row with the time beside the slider. The 6 AM–10 PM range and lighting behavior remain. |
| House settings cards and demolition card | House cards have internal vertical scrolling. The Existing property & demolition card follows the carousel in normal layout flow; it does not cover the house controls. Siding color and Soffit color are browser reachable. |
| Construction standards, room Save changes, image Save, and cloud Save & sync | Kept because they perform distinct actions: engineering defaults, a staged room edit, image export, and account storage. |
| Project navigation | Setup stage tabs and the compact Project menu appear in different workflow views, so each has one current route. |

Evidence: `scripts/test-elite-add-a-room-studio.cjs`, `scripts/test-consultation-finish-dock-20261125.cjs`, `scripts/test-exact-deck-drawing-20261204.cjs`, and the synthetic Cypress cases `exact deck keyboard dimensions and closure` and `compact Studio menus time and concrete controls` in `qa/e2e/visual.cy.cjs`. The local Cypress run captured `exact-deck-keyboard.png` and `compact-time-concrete.png` as private review images; publication requires the final exact-head Netlify preview report and independent visual review.
