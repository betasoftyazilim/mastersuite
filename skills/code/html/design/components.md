# Component and surface contracts

Load only the section relevant to the task. Reuse the current framework, design tokens and accessible primitives. React, Vue, Svelte, Astro, plain HTML, Bootstrap and server templates share user needs; their implementation APIs differ. Native screens remain in skills/ui-ux platform modules.

## Common component contract

Specify purpose, real content/data inputs, semantic element, responsive behavior, keyboard/focus behavior and relevant states. Cover default/focus/active/disabled/loading/empty/error/success when applicable, without generating meaningless states for every component. Reuse existing primitives and avoid mixing competing dialog/menu systems in one surface.

Actions use buttons; navigation uses links. Prefer native semantics before ARIA and use accessible names for icon controls. Announce meaningful async feedback without making every streaming token a live announcement. Preserve focus and scroll across overlays; check actual Escape/close and focus restoration.

## Navigation and discovery

Use ../premium-web-art-director/references/mobile-web-and-navigation.md for the user's menu contract. For directories/marketplaces provide category/location/search hierarchy, usable filters, empty results, pagination or accessible load-more and list/detail return context. Keep meaningful filters/search in URL state where appropriate. Test long Turkish names and addresses.

## Forms, onboarding and commerce

Use visible labels, suitable input types, autocomplete and field-level help. Validate at the correct boundary, preserve entered values and link an error summary to invalid fields. Expose submit progress and prevent unintended duplicate actions; explain recovery. Confirm destructive actions with the existing accessible dialog mechanism.

Commerce surfaces need price/currency, variants, stock and cart/checkout states using actual data. Do not invent urgency, ratings or payment security claims. Onboarding/empty states should explain the next action instead of presenting decorative placeholders only.

## Dashboards, tables and charts

Prioritize tasks, useful density, headings, filters and data relationships. Distinguish loading, empty, stale, permission-denied and failure. Provide a usable narrow-screen table strategy; do not silently hide essential columns. Sorting/filtering must have visible and accessible state.

Apply a **Modern B2B SaaS Dashboard UI** (**Card-Based Elevated UI / Bento Grid**) structure without adding extra framework dependencies:
- **Balanced Bento Density (Zero Dead Space):** Keep asymmetric/balanced grid proportions (e.g., 4-col KPI row above an 8/4 or 7/5 main chart + summary stack). Never leave large empty cards or half-empty side panels; pair primary metrics with compact secondary breakdowns or actionable lists.
- **Data-Rich KPI Cards:** Structure KPI cards with clear visual hierarchy: saturated icon badge + metric label, high-contrast primary value, and a bottom row pairing a **Status Badge / Pill** (trend, health or percentage) with an inline **Sparkline** or compact micro-indicator.
- **Top Control & Navigation Bar:** Combine global search, live status pills (e.g., online nodes, mode) and quick actions in the top header; place a **Segmented Tab Bar / Pill Tabs** strip for sub-views and keep scope filters (time range, node selector, refresh, primary CTA) aligned in the overview header.
- **Visual Contrast & Elevation:** Use crisp active sidebar states (filled pill or strong left/tint contrast), subtle `1px` borders (`rgba(..., 0.08–0.14)`), consistent `12px` card radius, and soft layered elevation instead of flat washed-out boxes.

Choose chart type from the analytical question, not appearance. Provide labels, units, legends and an equivalent text/table path; do not rely on color alone. Charts data search is a starting point, not accessibility proof.

## Content, documentation and portfolios

Use reading hierarchy, article/project context, readable code and anchored navigation where relevant. Preserve long-content reflow, captions, image relationships and search/navigation continuity. Use truthful examples and actual work evidence.

## AI/chat surfaces

Handle streamed output, cancel/retry, source clarity, tool progress/approval and connection/error recovery. Keep tool output separate from user instruction. For React agent/chat work, Agent Elements may be researched as an optional specialist source; it is not the general web component foundation.

## Framework and performance adaptation

Use the existing framework's component, hydration and state conventions. On React/Next.js, consult the relevant Vercel React performance guidance only when that stack and task require it. Plain HTML/Bootstrap work must not acquire React/Tailwind dependencies to follow a reference.

Measure performance before optimization claims. Reserve media layout, avoid unnecessary client JavaScript and preserve useful loading/error behavior. Use existing qa/performance tools instead of introducing another general scanner.

## Motion, micro-interactions and UX budget
- Use responsive easing (`150ms–240ms cubic-bezier(0.22, 1, 0.36, 1)`) and interruptible transitions; avoid bouncy/overshoot gimmicks on enterprise controls.
- Prefer subtle semi-transparent borders (`rgba(..., 0.08–0.14)`) and layered elevation over harsh solid borders.
- Keep interactive touch/click targets at least `44x44px` (or equivalent hit-area padding).
- Respect `@media (prefers-reduced-motion: reduce)` and ensure scroll-triggered reveals never cause layout shift (`CLS = 0`).
- Enforce a primary task UX click budget: core actions must complete in `<= 3` clicks without redundant confirmation modals.

Zorunlu kapı (Floor + semantik HTML 1A): [slop-gates.md](slop-gates.md)
Hazır 1. sınıf HTML/CSS/Bootstrap 5 element & kart kayıt defteri: [elements/registry.json](elements/registry.json) · [elements/tokens-presets.css](elements/tokens-presets.css) · [archetypes/archetypes.json](archetypes/archetypes.json) · [references/github-150-sources.md](references/github-150-sources.md)
