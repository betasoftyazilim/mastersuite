# HTML / BOOTSTRAP / UI RULES

For web creation, redesign and explicit design review, use rules/design/design.md and skills/code/html/design/workflow.md. This file retains markup/framework constraints; design mode selection and source precedence live there once.

## SEMANTIC HTML5 & DOM INTEGRITY STANDARDS
### 1. STRICT DESIGN LOCK & TEMPLATE INTEGRITY
1. **Zero Unsolicited Restructuring:** Never rewrite, modernize, or alter working HTML templates, layouts, or stylesheets unless explicitly requested.
2. **DOM Hierarchy Preservation:** Maintain all existing container classes, element IDs, and semantic nesting.
3. **Stack precedence:** the existing project stack wins (design lock). New pages default to Bootstrap 5.3 with local assets; Tailwind CDN only inside the PHP admin themes (`skills/code/html/admin-ui-standards.md`).

### 2. SEMANTIC STRUCTURE & NEGATIVE CONSTRAINTS
1. **Unclosed Tags Strictly Forbidden:** Every opening tag (`<div>`, `<section>`, `<p>`, `<ul>`, `<table>`) MUST have an exactly matching closing tag.
2. **Anti-Div Soup:** Avoid generic `<div>` nesting. Use structural HTML5 elements (`<header>`, `<nav>`, `<main>`, `<article>`, `<section>`, `<aside>`, `<footer>`).
3. **Image Attributes:** Every `<img>` tag MUST have an informative `alt` attribute and explicit `width` and `height` (or CSS `aspect-ratio`) to prevent Cumulative Layout Shift (CLS).
4. **Heading Hierarchy:** Only one `<h1>` tag per page. Never skip levels (e.g., `<h2>` directly to `<h4>`).
5. **Form Controls:** Every input, select, and textarea MUST have an associated `<label for="inputId">` or `aria-label`.
6. **No Inline Styles or SVG Bloat:** Inline `style="..."` and inline `<svg>` are banned; use external stylesheets and asset files.
7. **Figures and loading:** An image with a caption or title goes in `<figure>` + `<figcaption>`; a purely decorative image uses `alt=""`. Every `<img>` gets `decoding="async"` and `loading="lazy"` except the first (hero) image of the page; use `<picture>` + `<source>` when several formats are needed.

## HTML & DOM ERROR RESOLUTIONS & ACCESSIBILITY CHECKLISTS
### 1. UNCLOSED / MISMATCHED DOM TAG REPAIR
- **Symptom:** Broken grid alignments, collapsed footers, or leaked container bounds.
- **Resolution Procedure:**
  1. Inspect indentation levels hierarchically from root to leaf.
  2. Map each opening element to its closing pair.
  3. Ensure template loop directives (`@foreach`, `while`) encapsulate balanced opening and closing tags.

### 2. PREVENTING CUMULATIVE LAYOUT SHIFT (CLS)
```html
<!-- CORRECT RESPONSIVE IMAGE (below the fold; the first/hero image of the page omits loading="lazy") -->
<img src="team.webp" alt="Support team at work" width="1280" height="720" loading="lazy" decoding="async" class="w-100 h-auto">
```

### 3. ACCESSIBILITY (WCAG 2.2 AA) PROTOCOL
- All interactive controls must be native `<button>` or `<a>` elements (never `<div onclick>`).
- Ensure full keyboard focusability and minimum 4.5:1 color contrast for standard text.

## BOOTSTRAP 5 FRAMEWORK STANDARDS & INVARIANTS
### 1. MODERN BOOTSTRAP 5.3+ & JQUERY BAN
1. **Native Vanilla JavaScript:** Bootstrap 5 relies entirely on vanilla JS. Including jQuery (`jquery.min.js`) is STRICTLY FORBIDDEN.
2. **Local Assets Only (CDN Ban):** Bootstrap CSS and JS bundles must be loaded from local project directories (`/assets/css/bootstrap.min.css`, `/assets/js/bootstrap.bundle.min.js`).

### 2. GRID SYSTEM HIERARCHY (.CONTAINER -> .ROW -> .COL)
1. **Direct Child Invariant:**
   - A `.row` must always reside within a `.container` or `.container-fluid`.
   - `.col-*` classes MUST be direct children of a `.row`.
   - NEVER inject intermediary wrapper `<div>` elements between a `.row` and its `.col` children.
2. **12-Column Grid Rule:** Grid columns in a single horizontal group must sum to 12. Structure breakpoints mobile-first:
   ```html
   <div class="container py-4">
     <div class="row g-3">
       <div class="col-12 col-md-6 col-lg-4">
         <div class="card h-100">...</div>
       </div>
       <div class="col-12 col-md-6 col-lg-4">
         <div class="card h-100">...</div>
       </div>
       <div class="col-12 col-md-12 col-lg-4">
         <div class="card h-100">...</div>
       </div>
     </div>
   </div>
   ```

### 3. BOOTSTRAP 5 DATA ATTRIBUTES SPECIFICATION
- **Bootstrap 4 Syntax Banned:** Legacy `data-toggle` and `data-target` attributes are invalid in Bootstrap 5.
- **Mandatory `data-bs-*` Syntax:**
  - Modals: `data-bs-toggle="modal" data-bs-target="#exampleModal"`
  - Dismiss: `data-bs-dismiss="modal"` or `data-bs-dismiss="alert"`
  - Dropdowns: `data-bs-toggle="dropdown"`
  - Collapses: `data-bs-toggle="collapse" data-bs-target="#collapseId"`

### 4. UTILITY CLASSES OVER INLINE STYLES
- Replace inline styles with Bootstrap utility classes:
  - Spacing: `mt-3`, `mb-4`, `p-3`, `gap-3`
  - Flexbox: `d-flex`, `align-items-center`, `justify-content-between`
  - Typography: `fw-bold`, `text-muted`, `text-truncate`

### 5. FORMS & ACCESSIBILITY
- Form controls must use `.form-control`, `.form-select`, and `.form-check-input`.
- Icon-only buttons must provide an explicit `aria-label` or `.visually-hidden` descriptor:
  ```html
  <button type="button" class="btn btn-outline-danger btn-sm" aria-label="Delete Record">
    <i class="bi bi-trash" aria-hidden="true"></i>
  </button>
  ```

## SEO-ALIGNED EXPORT (details: rules/code/seo.md, skills/code/html/html-export.md)
- **House budget, not a crawler limit:** keep `title`, meta description, canonical, viewport, robots, OpenGraph/Twitter tags, the JSON-LD block and `<main id="main-content">` with the single `<h1>` inside the first ~14 KB of markup (TCP initial window, faster first render). Google documents its crawl limits in megabytes (Googlebot reads the first 2 MB of an HTML file), never 14 KB. No large inline JS or render-blocking monolithic CSS before the primary markup.
- **Headings:** exactly one `<h1>`, never skip levels; use utility classes for visual size (`<h2 class="h1">`), never downgrade the tag to a `<div>`.
- **Structured data:** every exported page embeds valid JSON-LD in one `@graph` (WebSite + BreadcrumbList, see `skills/code/html/references/schema-org-examples.md`).
- **Landmarks + grid:** `<header><nav aria-label>`, `<main id="main-content" class="container">`, `<footer>`; Bootstrap bundle from `/assets/js/` at the end of `<body>`.
- **Sign-off:** `node tools/seo.js <file|url> [--only=headings,schema,dom]` and `node tools/bom.js --fix <file>`; acceptance is `SONUÇ: ... FAIL=0` in the output.

## Turkish in HTML (P0, see core.md §6)
- `<html lang="tr">` and `<meta charset="UTF-8">` as the first tag in `<head>`; native letters `ç Ç ğ Ğ ı İ ö Ö ş Ş ü Ü` (no ASCII fallback such as "Giris", no entities such as `&ccedil;`); write uppercase CTAs directly (`GİRİŞ YAP`).
- Form patterns must allow Turkish letters: `pattern="[a-zA-ZçÇğĞıİöÖşŞüÜ\s]+"`.
- `fetch` JSON calls send `Content-Type` and `Accept` with `application/json; charset=utf-8`.
- Mojibake (`Ý Ð Þ ý ð þ`) in templates is repaired to `İ Ğ Ş ı ğ ş` immediately.

## Profesyonel tasarım başlangıç sözleşmesi

Web/HTML sayfası veya bileşeni oluşturma ve yeniden tasarlama isteklerinde, özel komut veya “profesyonel” anahtar kelimesi gerekmeksizin otomatik olarak `skills/code/html/premium-web-art-director/SKILL.md` uygulanır. Görsel CSS'den önce semantik landmark ve H1–H6 içerik ağacı, doğru span/strong ve ul/ol/li yapısı, JSON veri modeli, sayfaya uygun JSON-LD ve SEO/Open Graph metadata sözleşmesi kurulur. Ayrıntılar: `skills/code/html/premium-web-art-director/references/semantic-data-contract.md`. Her başlık seviyesini sırf sayıyı tamamlamak için kullanma; alt başlığa inişte seviye atlama, üst bölüme dönüşe izin ver. Veri modeli gerçek içerik kaynağıyla bağlı olmalı. Sonrasında kaynaklı araştırma, projeye özgü sanat yönetimi ve masaüstü/mobil görsel kontrol yapılır. Teknik PASS görsel kalite onayı değildir.


## Mobil web ve kullanıcının navigasyon tercihi

Yeni web menüsü veya menü yeniden tasarımında mobil için varsayılan **soldan açılan geniş offcanvas** kullan; tetikleyicide görünür “Menü” yazısı yerine erişilebilir ad taşıyan simge kullan. Masaüstünde hamburger/offcanvas kullanma; bağlantıları kompakt header içinde görünür tut. Mevcut üst bilgi, slogan ve sosyal şeridi kullanıcı istemeden kaldırma; kompaktlaştırmayı padding ve gereksiz yerleşim yüksekliği üzerinden yap. Ayrıntı: `skills/code/html/premium-web-art-director/references/mobile-web-and-navigation.md`. Mobil yerleşim, dokunma/klavye erişimi, odak yönetimi, ekran yönü, metin büyütme ve dar viewport kontrolleri zorunludur. Bu tercih küçük içerik düzeltmesinde kapsam dışı menü değiştirme yetkisi değildir.

## Template splitting (layout / page / section partial / component)
Before splitting or restructuring templates into layout/page/partial/component files, read `rules/code/html-templates.md` (hook does not load it; use `fs_read`).
