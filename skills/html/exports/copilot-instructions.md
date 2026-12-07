# GitHub Copilot Instructions for Bootstrap 5.3 + Alpine.js
- Always use Bootstrap 5.3.3 utility classes and components.
- Never suggest jQuery. Use Alpine.js 3.x for declarative client-side reactivity.
- Always include `[x-cloak] { display: none !important; }` in styles when Alpine is present.
- Load Alpine with the `defer` attribute.
- Ensure all markup meets WCAG 2.1 AA accessibility standards (aria-labels, roles, keyboard focus).
- Replace any deprecated Bootstrap 4 spacing classes with Bootstrap 5 directional classes (ms-*, me-*, ps-*, pe-*).
- Avoid inline `onclick` handlers; use `@click` directives.
- Always output clean, semantic, valid HTML5 with proper Turkish character support.
