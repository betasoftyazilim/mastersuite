---
name: seo-expert
description: Technical SEO/GEO/AEO with one tool (tools/seo.js) - HTML head, social, headings, JSON-LD, links, robots/sitemap, Core Web Vitals, DOM/encoding. Use when auditing or fixing a live site or HTML template.
---

# SEO Expert (Engine V3.0 working module)

Rules: `rules/code/seo.md` + `rules/core.md`. Audits run on the LIVE URL; if it is unknown, ask the user. The 95 KB spec `skills/html/seo-engine-v3.md` is reference only: grep its `## ` headings and open one section, never the whole file.

## One tool
`node tools/seo.js <url|file|folder> [--only=html,social,headings,schema,links,robots,vitals,dom,geo,psi] [--skip=..] [--live --key=<PSI_API_KEY>] [--depth=N --max-links=N] [--json] [--verbose]` (MCP `audit_seo`).
- URL: HTTP/redirect/compression/X-Robots-Tag/soft-404, robots.txt + sitemap, internal link sample.
- File/folder: head + body checks, orphan pages, duplicate title/description, BOM, mojibake, unclosed tags.
- `--live` = Google PageSpeed (LCP/INP/CLS lab + CrUX field); needs a URL and an API key, otherwise SKIPPED.
- `node tools/seo.js gen llms <folder|url> [--write]` builds llms.txt; `gen indexnow <host> <key> <urls|sitemap|folder> [--write]` builds/submits IndexNow (nothing is written or sent without `--write`).
- FAIL = HTTP>=400, noindex, conflicting canonical, missing title, H1 count/level skip, invalid JSON-LD or required field, broken internal link, BOM/mojibake/charset, unbalanced tags, Googlebot blocked. Everything else is WARN.

## Fix loop
1. Audit -> list FAIL then WARN by severity (P0 indexation blockers, P1 missing H1/OG/14 KB budget, P2 alt/breadcrumb, P3 link graph).
2. Patch the local source; mirror changed files into the `guncelleme/` drop-in tree with the original paths.
3. Re-run `seo.js` on the same target and `node tools/bom.js --fix <changed files>`; quote the literal summary line.

## Deliberate gaps (never claim covered)
- IndexNow does not reach Google (Bing/Yandex/Seznam/Naver only); Google needs Search Console URL Inspection/Sitemaps.
- `aggregateRating`/`review` can never be verified statically: the tool reports MANUAL; confirm the data is real before shipping.
- CrUX field data does not exist for low-traffic URLs; the tool says so instead of passing lab data off as field data.
- Static analysis only: JS-rendered content, microdata/RDFa and hreflang reciprocity are not evaluated.

## Verification
Running the tool IS the verification. Any `[FAIL]` blocks completion like a build error.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
