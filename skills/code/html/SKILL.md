---
name: html
description: HTML ve web tasarımında otomatik araştırma, projeye özgü sanat yönetimi, semantik HTML, JSON-LD, Open Graph, WCAG ve görsel doğrulama; özel komut gerekmez.
command: "/html, /a11y, /bootstrap, /content, /docs, /dom, /schema, /seo, /ui, /profesyonel"
agents:
  - "agents/code/frontend-developer.md"
  - "agents/code/seo-expert.md"
  - "agents/content/writer.md"
rules:
  - "rules/code/html.md"
  - "rules/code/seo.md"
schema: "schema/orchestration.json"
---

# 🌐 /html, /ui, /seo, /bootstrap, /a11y — Unified HTML, Frontend & SEO Master Skill

> **Unified Domain:** Semantic HTML5, Bootstrap 5.3, Alpine.js, Responsive UI, WCAG 2.2 AA, W3C Export, technical SEO checks  
> **Slash Commands:** `/html`, `/ui`, `/frontend`, `/bootstrap`, `/bs`, `/a11y`, `/seo`, `/schema`, `/dom`, `/profesyonel`  
> **Matching Agents:** `agents/html/`  
> **Matching Schema:** `schema/domains/html.json`  
> **Matching Rules:** `rules/code/html.md`  

---

## Birleşik web tasarımı

Web sayfası ve bileşeni oluşturma/yeniden tasarlamada [birleşik tasarım iş akışını](design/workflow.md) kullan. Mod seçimi, altı kaynağın katkıları ve doğrulama sırası burada tek yerde tutulur. [premium-web-art-director](premium-web-art-director/SKILL.md) ile /profesyonel aynı akışın uyumluluk girişleridir; özel komut şart değildir. Küçük düzeltmeler mevcut tasarım kararlarını yeniden kullanır.

## Sayfa yaparken okuma sırası (web sayfası/bileşen)
0. Başlangıç iskeleti: [templates/page.html](templates/page.html) + tokens.css/site.css/site.js (kapı 1D); yeni sayfa buradan türetilir.
1. [design/slop-gates.md](design/slop-gates.md) — Floor, inline CSS/JS yasağı, semantik (1A), schema (1B), içerik + semantik SEO (1C).
2. [design/workflow.md](design/workflow.md) — mod seçimi ve yapı sırası; yalnız gereken modül açılır (art-direction, components, review).
3. Yığına göre TEK modül: Bootstrap → [bootstrap.md](bootstrap.md); admin → [admin-ui-standards.md](admin-ui-standards.md); durum/async → [frontend-web-expert.md](frontend-web-expert.md).
4. İçerik yazılıyorsa [content-editor-expert.md](content-editor-expert.md); SEO denetimi → [seo-expert.md](seo-expert.md), [seo-test-protocol.md](seo-test-protocol.md).
5. Bitirirken: `node tools/gates.js <hedef>` (FAIL=0), sonra `node tools/design.js audit <hedef>` ve tarayıcıda look/fix döngüsü. Sonuç PASS/FAIL/MANUAL literal yazılır.

## Mobil web ve sol offcanvas

Yeni/yenilenen web navigasyonunda [mobil web ve navigasyon standardı](premium-web-art-director/references/mobile-web-and-navigation.md) uygulanır: mobilde yazısız simgeli geniş sol offcanvas, masaüstünde görünür bağlantılı kompakt header; mevcut üst bilgi/sloganı koruma, dokunma ve klavye davranışı, dar ekran/metin büyütme kontrolleri.

## 📚 Specialized Modules
- [html-export.md](html-export.md) — W3C valid, SEO-aligned semantic HTML5 export and DOM integrity.
- [bootstrap.md](bootstrap.md) — Bootstrap 5.3 + Alpine.js reactive architecture, luxury components.
- [frontend-web-expert.md](frontend-web-expert.md) — Reactive state, stuck-UI bug elimination, async loading/error handling.
- [accessibility.md](accessibility.md) — WCAG 2.2 AA compliance, ARIA attributes, keyboard navigation, contrast math.
- [seo/SKILL.md](seo/SKILL.md) — Unified SEO, Schema.org (`seo/schema/`), SERP (`seo/serp/`), Indexing (`seo/indexing/`), Authority (`seo/authority/`), and Technical SEO (`seo/technical/`).
- [ui-ux-expert.md](ui-ux-expert.md) — Standardized design tokens, typography scale, color harmony.
- [design/workflow.md](design/workflow.md) — Tek tasarım akışı; modlar, araçlar, yüzey profilleri ve kanıt.
- [design/slop-gates.md](design/slop-gates.md) — HER web sayfasında zorunlu: Floor kapıları + semantik HTML (1A) + unslop denetimi; Hallmark/unslop/Astryx/Hairline/21st.
- [design/SOURCES.md](design/SOURCES.md) — Altı kaynağın katkıları ve lisans/veri sınırları.
- [taste-skill.md](taste-skill.md) — Tarihsel referans; otomatik ikinci iş akışı olarak yüklenmez. Güncel görsel yön: [design/art-direction.md](design/art-direction.md).
- [seo-engine-v3.md](seo-engine-v3.md) — Engine V3.0 reference spec (18 engines, 14KB AST budget, ColBERT MaxSim). 95 KB: grep headings, open one section.
- [seo-test-protocol.md](seo-test-protocol.md) — Live site scanning protocol and drop-in repair tree (`guncelleme/`).
- [seo-expert.md](seo-expert.md) — SEO working module: one tool (`tools/seo.js`), fix loop, known gaps. Start here for any SEO task.
- [seo-schema.md](seo-schema.md) — Schema.org JSON-LD structured data generation & validation.
- [seo-structure-tester.md](seo-structure-tester.md) — H1-H6 heading hierarchy, landmark tags, and semantic structure testing.
- Tools: `tools/seo.js`, `tools/ui.js`, `tools/verify.js` (plugin root `tools/`).
- Cross-platform UI gate: `tools/uiux.js` plus `rules/design/ui-ux.md` and `skills/ui-ux/web.md`.
- `exports/` — System prompts and token saver guidelines.
- `references/` — Design token specs, Bootstrap standards, and Schema.org examples.

- [content-editor-expert.md](content-editor-expert.md) — Natural human writing, de-cliché editorial copywriting, competitor research.
- [technical-writer.md](technical-writer.md) — OpenAPI specs, architecture guides, READMEs, changelogs.

---

## 🚫 NATURAL WRITING DIRECTIVE (YAZARKEN SEO'YA ZORLAMA YAPMA)
> **Kullanıcı Kuralı (P0 Directive):** Metin, makale veya dökümantasyon yazarken yapay SEO optimizasyonu, anahtar kelime doldurma (keyword stuffing) veya robotik arama motoru şablonlarına zorlayarak yazmak KESİNLİKLE YASAKTIR.
> - **Doğal Dil:** İçerik tamamen akıcı, insani, temiz ve okuyucu odaklı yazılır.
> - **Sıfır Dolgu:** Yapay geçiş kalıpları, tekrarlayan kelimeler ve SEO formülleri kullanılmaz.
> - **Teknik Doğruluk:** Teknik dökümanlar ve içerikler doğrudan konuya odaklanır, arama motorları için şişirilmez.

## Hızlı Kurallar (/html)
- Semantik HTML kullan; geçerlilik iddiasını yalnız çalıştırılan doğrulamanın kapsamıyla sınırla.
- Mevcut stack korunur; Bootstrap kullanan projelerde ilgili grid ve bileşen kuralları uygulanır.
