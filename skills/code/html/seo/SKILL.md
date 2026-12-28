---
name: seo
description: "Unified SEO, GEO, AEO, Schema.org JSON-LD, SERP ranking, fast indexing, and 28-engine SEOTools hub."
command: "/seo, /schema, /seotools"
agents:
  - "agents/code/seo-expert.md"
rules:
  - "rules/code/seo.md"
schema: "schema/orchestration.json"
---

# /seo — Unified SEO, Schema & SEOTools Hub

All SEO, GEO/AEO, Schema.org structured data, SERP growth, and technical audit workflows are organized under `skills/seo/`. Report only checks actually executed (`audit_seo`, `tools/seo.js`, `tools/seotools.js`).

## SEO Folders (`skills/seo/<alan>/`)
- `schema/` — [schema-org.md](schema/schema-org.md), [schema-rich-results.md](schema/schema-rich-results.md) (JSON-LD `@graph`, Rich Results, `seo.js --only schema`)
- `serp/` — [serp-ranking-booster.md](serp/serp-ranking-booster.md), [featured-snippet-bait.md](serp/featured-snippet-bait.md), [low-hanging-fruits.md](serp/low-hanging-fruits.md), [ctr-magnet-copywriting.md](serp/ctr-magnet-copywriting.md)
- `indexing/` — [discover-google-news.md](indexing/discover-google-news.md), [fast-indexing-ping.md](indexing/fast-indexing-ping.md), [crawl-budget-log-audit.md](indexing/crawl-budget-log-audit.md), [international-hreflang.md](indexing/international-hreflang.md)
- `authority/` — [ai-news-citations-geo.md](authority/ai-news-citations-geo.md), [information-gain-eeat.md](authority/information-gain-eeat.md), [topic-cluster-linkjuice.md](authority/topic-cluster-linkjuice.md), [entity-knowledge-graph.md](authority/entity-knowledge-graph.md), [dwell-time-pogosticking.md](authority/dwell-time-pogosticking.md)
- `technical/` — [technical-audit-checklist.md](technical/technical-audit-checklist.md), [core-web-vitals-speed.md](technical/core-web-vitals-speed.md), [ecommerce-seo.md](technical/ecommerce-seo.md)

## Execution Tools
- Technical/GEO/AEO/Schema/Discover audit: `audit_seo(target, only="...", live=true)` or `node tools/seo.js <target> [--live]` (`--only=discover` for Google Discover & Google News)
- 29 SEOTools engines: `node tools/seotools.js <tool> <target>` (`discover`, `serp_score`, `ping`, `indexnow`, `llms_txt`, `sitemap_generator`, `extruct`, `canonical`, `hreflang`, `headings`, `images`, `broken_links`, `redirects`, `geo_aeo`, ...)
- HTML SEO working module: `skills/html/seo-expert.md`
