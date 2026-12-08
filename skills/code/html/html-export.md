---
name: html-export
description: HTML & Bootstrap export specialist. Generates W3C-valid, sanitized, 100% SEO-aligned markup compatible with Engine V3 and tools/seo.js.
---

# HTML & BOOTSTRAP SEO EXPORT MASTER SKILL

> [!IMPORTANT]
> **CRITICAL USER OUTPUT MANDATE:** You MUST output all user-facing chat responses, explanations, progress reports, `toolAction`, and `toolSummary` strictly in **100% Turkish**. Never output English to the user.

This skill governs the production of semantic HTML5, Bootstrap 5 templates, and standalone exports strictly aligned with automated SEO analysis tools.

---

## 🎯 1. SEO & ENGINE V3.0 EXPORT REQUIREMENTS
1. **Heading Semantics (`seo.js`):**
   - Exactly ONE `<h1>` tag per document.
   - Never skip heading levels (`<h2>` must precede `<h3>`).
2. **14KB AST Budget:**
   - Place metadata, OpenGraph, JSON-LD schema, and `<main>` content inside the initial 14KB crawl chunk.
3. **Schema.org Integration (`seo.js`):**
   - Embed valid `<script type="application/ld+json">` with `WebSite`, `BreadcrumbList`, or `Organization`.
4. **Image Attributes:**
   - Every `<img>` must feature descriptive `alt`, `width`, `height`, `loading="lazy"`, and `decoding="async"`.

---

## 🎨 2. BOOTSTRAP 5 FRAMEWORK STANDARDS
1. **Semantic Landmark Pairing:** Combine native `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, `<footer>` with Bootstrap grid classes.
2. **Direct Grid Hierarchy:** `.col-*` must be a direct child of `.row`. Never inject intermediary wrapper `<div>`s.
3. **Modern Data Attributes:** Use `data-bs-*` attributes. jQuery and external CDN links are strictly forbidden.

---

## 🧪 3. VERIFICATION PROTOCOL
After every HTML/Bootstrap export, execute:
- `node .../seo.js <file>`
- `node .../seo.js <file>`
- `node .../bom.js --fix <file>`

---

## 🇹🇷 4. TÜRKÇE KARAKTER & JSON VERİ BÜTÜNLÜĞÜ (MANDATORY P0)
When generating HTML5 and Bootstrap 5 templates:
Document header, native letters, JSON `charset=utf-8` headers, form patterns and mojibake repair: `rules/code/html.md` "Turkish in HTML" and `core.md` §6 (P0).

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
