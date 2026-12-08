# HTML TEMPLATE LAYERS (on demand; referenced from html.md)

## Template layer architecture (layout / page / section partial / component) — P1

Never write a whole page in one file. Split templates into four layers; one file = one responsibility (God-file / monolithic-template is an anti-pattern: violates SRP and DRY, and tool reads cap at 300 lines).

| Layer | Responsibility | Typical path | Contains |
|---|---|---|---|
| 1. Layout | Shared shell of an area: doctype, head skeleton, header, footer, sidebar, content slot | `views/layouts/<area>.eta` (Blade: `layouts/`, Twig: base template) | Skeleton and slots only; no page-specific copy |
| 1b. Layout components (shell) | Parts shared by every page of an area: header, top bar, footer, sidebar, mobile nav, search modal | `views/partials/layout/<name>` | One copy per area; called by the layout, never by a page |
| 2. Page | One entry file per route | `views/pages/<name>` | Page meta (title, description, canonical, OG, JSON-LD), layout choice, section-partial calls. No bare section markup |
| 3. Section partial | One section of one page (hero, features, FAQ, CTA, pricing band) | `views/partials/<page>/<section>` | One `<section>`/`<article>` with its own heading |
| 4. Component partial | Small reusable structure used by 2+ pages (card, button, form field, alert, breadcrumb, modal, pagination) | `views/partials/components/<name>` | Parameter-driven; knows nothing about the page |

Note: `main` is not a component; it is the layout's content slot and `<main>` landmark. `copyright` is a small component used inside the footer (`components/`, year/brand by parameter). header/top/footer ARE components, but they belong to the area, not to a page, so they live once in `partials/layout/`, never in a per-page folder.

One layout per area (public site, auth, panel, account). Sidebar lives only in panel/account layouts.

Rules:
1. **DRY:** header, footer, mobile nav, search modal, sidebar exist once. Never copy them into a per-page folder (`partials/home/site-header` next to `partials/site-header` is a defect); page differences are passed as parameters. A section used on 2+ pages is promoted to a component.
2. **Data enters by parameter** (`include('x', { field })`). No globals, hidden dependencies, data fetching, SQL or business rules inside partials.
3. **Naming** states the responsibility (`hero`, `pricing-table`, `faq`); never `part1`, `block2`, `misc`. Lower-case, hyphenated.
4. **Size guide:** page ≈ ≤120 lines, section partial ≈ ≤250, component ≈ ≤80, nothing >300. A guide, not a target: split when a file holds independent functions regardless of line count; never shrink line count artificially.
5. **Semantic integrity:** a section partial is a valid semantic block alone (`section`/`article` + heading). Landmarks (`main`, `header`, `footer`) and the single `h1` stay at layout/page level; partials never bend heading levels for looks.
6. **Design lock:** splitting is refactoring. Classes, IDs, DOM order and output HTML must not change. Capture rendered HTML before and after and compare (byte-identical); on any diff, revert the split. Ban on `style=`, `<style>`, CDN, inline SVG applies to partials too.
7. **Ownership (parallel work):** shared layout/partial files change with Edit and only the owner's lines; no rewriting another owner's partial.
8. **Assets:** section/component CSS and JS live in external `browser/` files with a class prefix matching the section, never inline.

Extract-Partial procedure: list sections → capture output → move sections to `partials/<page>/` (shared ones to `partials/` root or `components/`) → write `include` calls in the page → recapture and diff → run `html:check`, `schema:check`, `assets:check`, `encoding:check` and the area tests; report literal output.

Done = no page file with bare section markup; header/footer/sidebar single-copy; output HTML identical; all gates green. Engine syntax: Eta `<%~ include('../partials/x', it) %>`, Blade `@include`/`@extends`/`@section`, Twig `{% include %}`/`{% extends %}`, React/Vue components as layer 4.
