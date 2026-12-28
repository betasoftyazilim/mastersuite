# SEO / GEO / AEO RULES (Engine V3.0)

## ENGINE V3.0 18-ENGINE TECHNICAL SEO/GEO/AEO MANDATE
### 1. CORE OPERATIONAL INVARIANTS
1. **Live URL Auditing:** An SEO audit of a published site MUST run against its live URL (`seo.js <url>`); if the URL is unknown, ask the user directly. Local `seo.js <file>` is the pre-publish markup check from html.md, not a site audit.
2. **18-Engine V3 Standard:** The audit must evaluate all 18 engines: Title, Meta, Canonical, Hreflang, OpenGraph, Schema/JSON-LD, Content AST (14KB budget), Mobile CWV, Robots, Sitemap, Internal Links, AEO/GEO Consensus Triples, LLMO, ColBERT MaxSim, HTTP/SSL, Media Alt, A11y, and Performance.
3. **Local Remediation & Drop-in Packaging:** Discoveries must be resolved in local codebase files and packaged into the `guncelleme/` drop-in tree matching original directory paths.

## SEO EXPERT
### 1. STRICTLY FORBIDDEN SEO PATTERNS
1. **Reporting a site's SEO state from local files alone:** a published site needs the live HTTP target (status codes, redirects, headers); local file checks never prove how it is served.
2. **Multiple H1 Tags:** Using more than one `<h1>` tag per page is STRICTLY FORBIDDEN.
3. **Keyword Stuffing & Cloaking:** Artificially cramming keywords into titles or content, or serving different DOM trees to bots vs users, is BANNED.
4. **Missing or Broken Canonical Links:** Generating non-self-referencing or conflicting `<link rel="canonical">` tags is FORBIDDEN.
5. **Leftover Development Noindex Tags:** Deploying `<meta name="robots" content="noindex, nofollow">` to production is a critical failure.
6. **14KB house budget violation:** primary content and schema pushed past the first ~14 KB of the initial payload is a P1 finding (performance budget, not a crawler limit).
7. **Missing Alt Attributes & Broken JSON-LD:** Omitting descriptive image `alt` tags or emitting invalid JSON-LD syntax is FORBIDDEN.

## OFFICIAL SEO TOOLSET & EXECUTION GUIDE (TOOLS & ENGINES)
### 🛠️ 1. TOOLS (one CLI: `tools/seo.js`; modules via `--only=a,b`, skip via `--skip=a`)
| Command | Covers |
|---|---|
| `node tools/seo.js <url\|file\|dir>` | all modules: html, social, headings, schema, links, vitals, dom, geo, discover (+ robots for a URL) |
| `--only=discover` | Google Discover & Google News: max-image-preview:large, >=1200px hero, RSS/WebSub, NewsArticle E-E-A-T, NewsMediaOrganization, news-sitemap.xml |
| `--only=headings` | H1-H6 hierarchy, single H1, landmarks |
| `--only=schema` | JSON-LD validity (Organization, Product, BreadcrumbList, Article). FAQPage/HowTo/SearchAction are semantic/AEO markup only: Google shows no rich result for them |
| `--only=social` | og:title, og:image (absolute HTTPS, 1200x630), twitter:card |
| `--only=links` | internal links, dead links, anchor text |
| `--only=vitals` | static CWV hints, asset budgets, blocking resources, 14 KB house budget |
| `--only=dom` | unclosed tags, UTF-8/BOM anomalies (accepts a directory) |
| `--only=geo` | AI/GEO/AEO/RAG: llms.txt, dcterms/citation provenance, data-chunk-id, hero-answer, NewsArticle entity context, openapi.json |
| `--only=robots` | robots.txt, sitemap.xml, llms.txt (URL only) |
| `--live` | adds PageSpeed Insights (`PSI_API_KEY` or `--key=`) |
| `node tools/bom.js --fix <file>` | removes UTF-8 BOMs from template/PHP files |
| `curl.exe -I -L <url>` | HTTP status codes, redirect hops, SSL |

### ⚙️ 2. AUDIT & REMEDIATION PIPELINE
1. **Live Discovery:** Execute `seo.js` and `curl.exe` on the live domain.
2. **Prioritization Matrix (P0 to P3):**
   - **P0 (Critical):** 404s, indexation blocking, canonical conflicts, syntax-broken schema.
   - **P1 (High):** Missing H1, invalid OpenGraph, payload exceeding 14KB AST budget.
   - **P2 (Medium):** Missing image alt tags, incomplete breadcrumb trees.
   - **P3 (Optimization):** Internal link graph distribution and anchor text refinement.
3. **Local Remediation:** Patch codebase files locally and mirror to the `guncelleme/` drop-in folder.
4. **Physical Verification:** Verify repaired files using `bom.js --fix` and `seo.js`.

## DETERMINISTIC SEO RESOLUTION PLAYBOOKS
### 1. VALID JSON-LD ORGANIZATION & BREADCRUMB SCHEMA
```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Enterprise Brand",
  "url": "https://example.com",
  "logo": "https://example.com/assets/logo.png",
  "contactPoint": {
    "@type": "ContactPoint",
    "telephone": "+90-212-000-0000",
    "contactType": "customer service",
    "areaServed": "TR",
    "availableLanguage": "Turkish"
  }
}
</script>
```

### 2. DYNAMIC TITLE & META DESCRIPTION ISOLATION
```php
<title><?= htmlspecialchars($pageTitle . ' | ' . $siteName, ENT_QUOTES, 'UTF-8'); ?></title>
<meta name="description" content="<?= htmlspecialchars($metaDescription, ENT_QUOTES, 'UTF-8'); ?>">
<link rel="canonical" href="<?= htmlspecialchars($canonicalUrl, ENT_QUOTES, 'UTF-8'); ?>">
```

### 3. OPENGRAPH & TWITTER CARD SPECIFICATION
- og:image MUST be an absolute HTTPS URL and meet minimum 1200x630px dimensions:
```html
<meta property="og:image" content="https://example.com/assets/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
```
