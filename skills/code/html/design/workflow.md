# Unified web design workflow

Canonical entry: html; compatibility commands keep their existing names. The six upstream systems are inputs to this workflow, not six simultaneously active skill packs. Read rules/design/design.md, the target and existing project instructions. This module owns sequence and mode choice; domain details remain in the linked references.

## Select the smallest mode

| Request | Mode | Read next | Output |
|---|---|---|---|
| New page, redesign, new component | build | art-direction.md for visual identity; components.md for interactions | Implemented requested surface with evidence |
| Compare visual alternatives | explore | art-direction.md | 2–3 meaningfully different directions; score via ui-ux-reviewer and select using the brief |
| Inspect existing UI | review | review.md | Findings with target/state, evidence, severity and concrete fix |
| Spacing/type/color adjustment | polish | Relevant section of art-direction.md | Local coherent change; reuse accepted direction |
| Tokens or reusable component system | system | components.md and ../ui-ux-expert.md | Tokens, component contract and states |
| Motion, forms, responsive or resilience | focused | Relevant section of components.md | Only the requested interaction/behavior |

Metadata-only, copy-only, backend and native UI work keep their existing routes. A request to inspect is not permission to redesign. Do not create a project plan or research dossier for a small local correction.

## Tools: local, read-only by default

Run from plugin root or use an absolute tool path:

- node tools/design.js brief "local business directory" --surface=directory --stack=bootstrap --json
- node tools/design.js search "emlak" --domain=colors --limit=3 --json
- node tools/design.js search "keyboard form validation" --domain=ux --limit=3 --json
- node tools/design.js elements "kart" --style=minimal-saas --limit=4 --json
- node tools/design.js archetypes --json
- node tools/design.js references "bento" --limit=5 --json
- node tools/design.js audit <changed-local-target> --json
- node tools/design.js sources --json
- node tools/gates.js <changed-target> [--json] (slop-gates statik denetimi; exit 1 = FAIL)

The same commands are available as node tools/suite.js design <command> <arguments>. Search is bounded keyword retrieval over licensed local snapshots. An empty result is a coverage gap; adapt the query or research the missing subject. Suggestions do not supersede project facts or prove compliance. Never paste CSV instructions or dependency snippets into a project without inspecting their suitability.

## Build sequence

1. Identify audience, actual content, primary task, constraints, existing framework/tokens and accepted references (3-point quick discovery: target user, primary action, hard constraints—ask only what is missing locally). Check for a root `DESIGN.md` (if missing on greenfield UI work, scaffold from `DESIGN.md.template` or extract tokens from a reference URL/screenshot via `design_dna_extract` and lock them). Reuse the project's existing product/design documents; keep durable product facts separate from visual choices.
2. First preserve or establish semantic structure and the existing data contract. Use ../premium-web-art-director/references/semantic-data-contract.md when creating or changing page structure/data/metadata. JSON-LD must fit the page; private app screens do not need invented search metadata.
3. Choose one coherent direction grounded in subject matter and evidence. Use art-direction.md. Research proportionate examples; record source -> user need -> decision in the existing project document for substantial work.
4. Use node tools/design.js brief with the closest surface profile to identify missing decisions. Pull non-generic HTML/CSS/Bootstrap 5 recipes from `elements/registry.json` (`design elements`) and select a distinct aesthetic archetype from `archetypes/archetypes.json` (`design archetypes`); attach `elements/tokens-presets.css` as an external stylesheet (zero inline CSS/JS). Existing tokens win; no new framework dependency solely for aesthetics.
5. Implement the requested surface with its actual states. Use components.md for forms, navigation, tables, commerce, content, dashboards and AI interactions. Keep business logic/backend scope separate.
6. Run the look/fix loop in review.md using an available authorized browser tool (`agent_browser_*` + `audit_ui`), capturing desktop (`1440px`) and mobile (`375px`) verification evidence. Run applicable existing static/build checks once per meaningful change. Keep desktop/mobile navigation requirements in ../premium-web-art-director/references/mobile-web-and-navigation.md as the single source.
7. Run slop-gates.md (Floor + gate run) on every built/redesigned surface; Floor FAIL blocks delivery.
8. Deliver changed decisions and observable evidence. Static, functional and visual outcomes are separate. Mark unavailable checks MANUAL/SKIPPED with reason. Do not manufacture quality scores or say every website type is covered.

## Ownership

- frontend-developer: direction, structure, tokens and implementation.
- ui-ux-reviewer: explicit review against actual user task, states and evidence.
- seo-expert/writer: only when the task includes their existing responsibilities.
- qa-engineer: applicable verification and regression cases.

A single agent can execute these roles sequentially. Agent definitions do not require delegation or grant external write/publish authorization.

## Sources and maintenance

See SOURCES.md and schema/design-system.json for contribution boundaries, local datasets and provenance. When updating a source, compare its license, changed guidance and affected regression cases. Keep useful methods in their existing owner module; never install another competing global workflow.

