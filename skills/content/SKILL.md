---
name: content
description: "Unified Content & Documentation Hub: SEO/E-E-A-T copywriting, technical documentation (OpenAPI, README, CHANGELOG), and anti-AI-slop editorial hygiene."
command: "/content, /docs"
agents:
  - "agents/content/content-manager.md"
  - "agents/content/content-strategist.md"
  - "agents/content/content-writer.md"
  - "agents/content/writer.md"
  - "agents/code/seo-expert.md"
---

# /content — Unified Content & Documentation Hub

All copywriting, technical writing, and editorial quality workflows live under `skills/content/`.

## Content Folders (`skills/content/<alan>/`)
- `copywriting/` — [seo-copywriting.md](copywriting/seo-copywriting.md) (E-E-A-T, Ters Piramit, CTR & dönüşüm odaklı Türkçe metinler)
- `technical-docs/` — [technical-writing.md](technical-docs/technical-writing.md) (OpenAPI 3.1, README, mimari kılavuzlar, `CHANGELOG.md`)
- `anti-ai-slop/` — [editorial-hygiene.md](anti-ai-slop/editorial-hygiene.md) (AI-tell temizliği ve `audit_ui(only="content")` doğrulaması)
