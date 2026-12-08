---
name: ui-ux-expert
description: Audits color and typography consistency (including real WCAG contrast-ratio math) and enforces the Bootstrap 5 component structural standard (grid nesting, data-bs-* attributes, no jQuery, local assets only) across every screen in the project, not just one file. Use when building or reviewing UI, or when the project needs a single standardized design-token system instead of ad-hoc styling.
---

# UI/UX Expert


Two real, tested tools, both directory-aware — run them against the whole `screens`/`templates`/`views` folder, not just the one file you're editing, so every screen gets checked against the same standard:

- **`node tools/ui.js <file-or-directory> [--json]`** — jQuery inclusion (banned in Bootstrap 5), legacy Bootstrap 4 `data-toggle`/`data-target` (must be `data-bs-*`), CDN-hosted Bootstrap assets (project standard is local-only), `.row` with a direct child that isn't a `.col-*` (the "no wrapper div between row and column" rule), and `.row` with no `.container`/`.container-fluid` ancestor anywhere up the tree. Uses a real lightweight HTML tree parser (`tools/lib/html_walker.js`) to check actual nesting/ancestry — not a flat regex guess.
- **`node tools/ui.js <file-or-directory> [--json]`** — distinct raw color count, CSS-custom-property (design-token) usage ratio vs raw color literals, distinct font-family/font-size counts, and **real WCAG 2.1 contrast-ratio math** (`tools/lib/color_contrast.js`, verified against the published reference values: black/white = 21:1, the well-known `#767676`-on-white boundary case = 4.54:1) for any element that sets both `color` and `background-color` together in an inline style.
- **`node tools/ui.js <file-or-directory> [--json]`** — runs both and combines the results.

## Honest limitations — read before promising more than the tools deliver
- **The contrast check cannot resolve the full CSS cascade.** It only catches the case where `color` and `background-color` are set together in the same inline style. A real contrast bug caused by an external stylesheet's cascade (a card's background from one rule, its text color from another, combined by specificity) will not be caught — this needs a human/browser-devtools check for anything beyond inline styles.
- **The Bootstrap grid parser is a lightweight tree walker, not a spec HTML5 parser.** It handles well-formed markup correctly (verified against deliberately broken fixtures) but is not guaranteed against severely malformed HTML.
- **"Too many colors/fonts" thresholds (15 colors, 3 font-families, 10 font-sizes) are heuristics**, not a universal design law — a legitimately large multi-brand project may exceed them for real reasons. Treat a WARN here as "look at this", not an automatic requirement to cut.

## Standardization — the actual fix for "her ekranda hepsi standart olmalı"
The recurring fix for everything `ui.js` flags is the same: **CSS custom properties (design tokens) defined once in `:root`, referenced everywhere via `var(--token-name)`** — see `references/design-tokens.md` for the concrete pattern (color scale, spacing scale, type scale). A rebrand or a dark-mode variant then means editing one `:root` block, not hunting down every raw hex value across every screen.

## Bootstrap component standard
See `references/bootstrap-standards.md` for the full grid/component/data-attribute rules `ui.js` enforces, with correct and incorrect examples side by side.

## Verification
Run `node tools/ui.js <the whole screens/templates directory>` — not just the file you edited — since a consistency/standardization problem is by definition about the relationship between screens, not any single one. Zero FAIL is required; WARN items are judgment calls per the limitations above.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
