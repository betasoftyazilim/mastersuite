---
name: premium-web-art-director
description: Semantik HTML5, Bootstrap 5.3, sıfır inline CSS/JS, JSON-LD, Open Graph ve görsel doğrulamayla birleşik profesyonel web tasarımı.
---

# Unified Semantic HTML & Web Design Entrypoint

Apply [the unified web design workflow](../design/workflow.md) together with the modular folders under `skills/design/` (`art-direction/`, `design-systems/`, `anti-slop/`, `ux-a11y/`, `critique-polish/`).

## Semantic HTML & Contract Checklist
- **Semantic Structure:** `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<figure>`, `<footer>`; single `<h1>`, no skipped heading levels, zero inline `style` or inline `<script>`/`onclick`.
- **Bootstrap 5.3 & Layout Rhythm:** Local assets only (no CDN/jQuery), consistent `60px` vertical section spacing (`padding: 60px 0`), exact header/footer preservation across pages.
- **Structured Data & Metadata:** Consolidate JSON-LD `@graph` per [skills/html/seo/schema/schema-org.md](../seo/schema/schema-org.md) and verify with `audit_seo` + `audit_ui` + `agent_browser_smoke`.
- Additional references live in `references/` and are loaded conditionally. Existing user navigation contracts remain authoritative.
