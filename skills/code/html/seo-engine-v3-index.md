# SEO Engine V3.0 - index (read this, not the 80 KB spec)

Full spec: `seo-engine-v3.md` (grep `^## `, open ONE section). Working module: `seo-expert.md`. Audit loop: `seo-test-protocol.md`. Tool: `node tools/seo.js <url|file|dir> [--only=..]`. Rules: `rules/code/seo.md`.

## 18 engines (weight)
ENG-01 KV-Cache (5) · 02 Edge TTFB (6) · 03 Provenance (6) · 04 SEO core (12) · 05 GEO (10) · 06 AEO (9) · 07 LLMO (8) · 08 Entity Graph (8) · 09 Semantic Coherence (7) · 10 Retrieval Chunking (7) · 11 Content Quality (6) · 12 Citation Readiness (7) · 13 AAO agent protocols (6) · 14 E-E-A-T (8) · 15 Entity Consistency / Knowledge Vault (7) · 16 Claim Consistency (6) · 17 Discovery Coverage (6) · 18 Freshness (5). Overall status: score >= 80 PASS, 55-79 WARN, < 55 FAIL.

## Thresholds worth remembering
- **14 KB house budget:** title, meta description, canonical, OG, JSON-LD `@graph`, hero answer and the single H1 inside the first 14,336 bytes (TCP initial window, faster first render). It is our performance budget; Google documents megabyte crawl limits, not 14 KB.
- GEO: HTML payload < 250 KB, <= 2 render-blocking scripts, no mixed content. ENG-02: TTFB < 250 ms, HTTP/2 or HTTP/3.
- AEO/RAG: H1 matches the topic, H1-H3 hierarchy without skips, >= 3 headings, > 250 words, descriptive `alt`, `data-chunk-id` on chunks. FAQPage/HowTo/SearchAction are semantic markup only (no Google rich result).
- LLMO: reachable `/llms.txt` with an H1 and a blockquote summary (`seo.js gen llms`). ENG-17: Googlebot, OAI-SearchBot, Claude-SearchBot, PerplexityBot allowed in robots.txt.
- Knowledge Vault: Wikidata QID triples in `Organization.sameAs`; never a fabricated `aggregateRating`. ENG-18: ISO-8601 dates, no future dates.
- Remediation priority: P0 indexation blockers (404, noindex, canonical conflict, broken schema) > P1 (missing H1, invalid OG, 14 KB) > P2 (alt, breadcrumbs) > P3 (link graph).

## Section map of seo-engine-v3.md
§1 executive architecture · §2 SSOT registry · §3 n8n DAG principles · §4 eight-phase scan pipeline (Faz 0-7) · §6 seven readiness lenses · §7 thirteen deep audits · §10 diagnostic catalogue and 24-field root-cause recipes (vectors 1-8) · §13 edge CDN · §14 IndexNow · §16 master system prompt · BÖLÜM 16 tool table · BÖLÜM 17 portable audit protocol.
Moved out: section 0 (delta history) -> `references/seo-engine-v3-delta-history.md`; section 15 (30-file delivery package) -> `references/seo-engine-v3-delivery-package.md`.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
