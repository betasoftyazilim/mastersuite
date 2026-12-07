# Design review and evidence loop

For explicit inspection produce findings before fixes unless fixes were requested. Each finding identifies target/state, observed problem, user impact and the smallest concrete correction. Keep subjective preference separate from functional/accessibility defects.

## Review order

1. Product/task fit and truthful content.
2. Main action, hierarchy, reading order and navigation.
3. Real keyboard/focus/overlay/form behavior and relevant states.
4. Responsive reflow, Turkish/long content, text zoom, images and motion.
5. Tokens, typography, spacing, alignment and visual coherence.
6. Applicable static/build/performance checks.

Use the existing visual gate at ../premium-web-art-director/references/visual-quality-gate.md for viewport and before/after requirements. Use an available authorized browser; no assumption that an upstream CLI, Chrome debugger or browser extension is installed.

A visual check must identify the real URL/local file, viewport, state and actual screenshot. A functional check identifies action -> observable result. An automated check records command, target, literal exit/result and limits. Never substitute a screenshot for an interaction test or a static PASS for rendered contrast.

node tools/design.js audit <changed-local-target> --json aggregates existing uiux.js and ui.js results, retaining child reports and nonzero exits. It does not launch a browser or calculate a visual score. For code/runtime changes run the matching existing compiler/tests; metadata changes use existing SEO checks. Report missing checks instead of passing them.

Fix only relevant findings and revisit the affected state. Do not repeat unchanged tests, generate new documentation for a tiny edit or broaden a content change into a redesign. If the browser is unavailable, finish the permitted static work and leave visual/interaction evidence pending.

## Regression scenarios

Use actual user tasks for tests: mobile directory filtering and return context, long editorial heading, checkout validation recovery, dense dashboard table, keyboard dialog close/focus return and reduced-motion behavior. Select only applicable cases. Compare old/new output in the same viewport/environment when claiming a design improvement. Human visual judgment remains necessary.

Zorunlu kapı (Floor + semantik HTML 1A): [slop-gates.md](slop-gates.md)
