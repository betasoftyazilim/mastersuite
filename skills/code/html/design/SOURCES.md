# Design source integration

Reviewed 2026-10-22. This is one Master Suite workflow with selected source contributions, not a redistribution or installation of eleven complete upstream systems. Upstream star counts are not evaluation evidence.

| Source | Integrated contribution | Local owner | Boundary |
|---|---|---|---|
| [Impeccable](https://github.com/pbakaus/impeccable) | Product/design separation; shape, critique, polish and evidence-led iteration | workflow.md, review.md | Original synthesis. No upstream binary, hooks, live server or telemetry installed |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Searchable colors, typography, UX, styles, product/landing/app patterns, charts and motion | data/, tools/design.js | Nine licensed CSV snapshots; original MIT license retained. Original local retrieval adapter; upstream Python reasoning engine is not included |
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) | Subject-specific direction, real credited imagery and look/fix loop | art-direction.md | Original synthesis. Existing taste-skill.md is legacy reference, not an additional automatic workflow |
| [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) | Web interface review areas; conditional React performance guidance | components.md, review.md | Original synthesis. No Vercel deployment or external service connection; no upstream source code copied |
| [UI Skills](https://github.com/ibelick/ui-skills) | Existing accessible primitives; targeted accessibility, metadata and motion review | components.md | Original synthesis. Tailwind/motion library mandates are not imported |
| [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Brief-specific identity, intentional typography/composition and critique | art-direction.md | Original synthesis. Skill-specific LICENSE.txt is Apache-2.0; no upstream source code copied |
| [Hallmark](https://github.com/nutlope/hallmark) | Floor/Reflex/Finish gates against AI tells | slop-gates.md | MIT. Original synthesis; no code copied; its CLI/plugin not installed |
| [unslop](https://github.com/heydamir/unslop) | Audit-then-fix pass order, quiet chrome, one rich moment | slop-gates.md | CC BY 4.0, credit: Damir Sokolovsky (@heydamir). Original synthesis |
| [Astryx](https://github.com/meta/astryx) | Token/theme-by-CSS-variables idea; React-only components | slop-gates.md | MIT. Not installed; used only in React projects |
| [Hairline](https://github.com/lucasmarkes/hairline) | Optional pointer-reactive hero figures | slop-gates.md | MIT. Not bundled; opt-in per page |
| [21st MCP](https://github.com/21st-dev/magic-mcp) | Optional component search/inspiration | slop-gates.md | ISC. Needs owner's API key; not configured |
| [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | Root `DESIGN.md` token contract template | DESIGN.md.template, workflow.md | Original synthesis; no upstream repo bundled |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | Micro-interaction easing, hit-areas and reduced-motion discipline | components.md, review.md | Original synthesis |
| [gstack / oil-ui / fireworks](https://github.com/garrytan/gstack) | Multi-direction explore, dual-viewport (`1440px`/`375px`) browser QA gate | workflow.md, review.md | Original synthesis using local `agent_browser_*` |
| [ux-pilot / find-animation-opportunities](https://github.com/Sakaax/ux-pilot) | 3-point quick discovery, WCAG contrast/focus gates & state-transition polish | workflow.md, review.md | Original lightweight synthesis; no external plugin installed |

## Provenance and updates

schema/design-system.json identifies source URLs, integration boundaries and dataset paths. data snapshot checksums are recorded in data-integrity.json. A recorded upstream blob is a discovery reference; local SHA-256 is the authoritative installed snapshot checksum. Do not equate a moving main URL or a hash with runtime validation.

Keep LICENSE-PRO-MAX.txt alongside the copied data. Sources synthesized without copying code retain their upstream licensing responsibility; consult their current file-level license before future vendoring. Dataset suggestions can include third-party fonts/icons/libraries with separate licenses. No font/image/component assets are bundled.

When updating: inspect upstream changes and license; replace only the selected data/methods; refresh local hashes; run design integration and routing tests plus orchestration validation. Do not install another global design skill to update this integration.

## Coverage

Profiles cover general pages, landing, directories/listings, commerce, editorial, dashboards, forms, portfolios, docs and AI/chat. They guide decisions, not a complete ready-made element library. Bespoke maps, canvas/3D editors, regulated flows and domain-specific behavior still require targeted research and implementation. Native UI continues through existing platform modules.

