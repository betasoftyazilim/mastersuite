---
name: seotools
description: "Master Suite SEOTools Hub: 15 uzmanlık başlığı ve 28 modüler araçla Google SERP puanı artırma, hızlı indeksleme ping, featured snippet, topic cluster ve teknik denetim orkestratörü."
disable-model-invocation: true
---

# /seotools — Enterprise SEO, SERP Sıralama & Büyüme Hub'ı

Bu hub, web sitelerinin Google ve modern arama motorlarında **anahtar kelimelerde ilk sıralara çıkmasını**, **anında indekslenmesini** ve **organik trafiğin katlanmasını** sağlayan 15 stratejik kılavuzu ve 28 entegre SEOTools motorunu tek merkezde birleştirir.

## 📚 SEOTools Uzmanlık Başlıkları (Rehberler)

1. [SERP Ranking Booster](serp-ranking-booster.md): Gerçek SERP puanı (0-100) hesaplama ve 85+ üzerine çıkarma reçetesi.
2. [Fast Indexing & Ping](fast-indexing-ping.md): Googlebot ve Bingbot'u dakikalar içinde çağırma ve IndexNow protokolü.
3. [Featured Snippet Baiting](featured-snippet-bait.md): Pozisyon Sıfır (Cevap Kutusu) kapma, 40-50 kelimelik özet ve tablo şablonları.
4. [Low-Hanging Fruits](low-hanging-fruits.md): GSC'de 8-20. sıra arası fırsatları tespit edip ilk 3'e fırlatma motoru.
5. [Information Gain & E-E-A-T](information-gain-eeat.md): Google'ın Bilgi Kazanımı patenti, özgün vaka ve veri zenginliği standardı.
6. [Topic Cluster & Link Juice](topic-cluster-linkjuice.md): Topical Authority, Pillar-Cluster mimarisi ve Crawl Depth ≤ 3 kuralı.
7. [Dwell Time & Pogo-Sticking](dwell-time-pogosticking.md): Sitede kalma süresini artırma ve hemen çıkma oranını düşürme.
8. [Entity Knowledge Graph](entity-knowledge-graph.md): Google Bilgi Grafiği ve Wikidata/sameAs anlamsal varlık eşleşmesi.
9. [Core Web Vitals & Speed](core-web-vitals-speed.md): LCP ≤ 2.5s, CLS ≤ 0.1, INP ≤ 200ms ve ilk 14KB AST bütçesi.
10. [Schema & Rich Results](schema-rich-results.md): JSON-LD FAQPage, Breadcrumb, Product ve Article zengin sonuçları.
11. [Crawl Budget & Log Audit](crawl-budget-log-audit.md): Googlebot tarama bütçesi, sunucu logları ve 4xx/5xx temizliği.
12. [CTR Magnet Copywriting](ctr-magnet-copywriting.md): Parantez kancaları `[2026]` ve tıklama oranını artıran başlık yazımı.
13. [E-Commerce SEO](ecommerce-seo.md): Ürün şemaları, kategori kanonikleri ve tükenen stok yönetimi.
14. [International Hreflang](international-hreflang.md): Çok dilli SEO, karşılıklı dönüş linkleri ve x-default yönlendirmeleri.
15. [Technical Audit Checklist](technical-audit-checklist.md): 18 motorlu Engine V3.0 tam yayına hazırlık kontrol listesi.

---

## 🛠️ 28 Entegre SEOTools Motoru Çalıştırma Matrisi

```bash
# Sıralama ve Büyütme
node tools/seotools.js serp_score <hedef_url> [--keyword="..."]
node tools/seotools.js ping <hedef_url> [--sitemap="..."]
node tools/seotools.js snippet_optimizer <hedef_dosya> [--title="..."]
node tools/seotools.js low_hanging_fruits [gsc_data.json]
node tools/seotools.js information_gain <hedef_dosya>
node tools/seotools.js topic_cluster <hedef_dosya> [--keyword="..."]
node tools/seotools.js dwell_time <hedef_dosya>
node tools/seotools.js entity_graph <hedef_dosya>

# İndeksleme ve Hızlı Gönderim
node tools/seotools.js indexnow <host> <key> [urls]
node tools/seotools.js llms_txt <dosya_veya_url>
node tools/seotools.js sitemap_generator <baseUrl>

# Teknik ve Hız
node tools/seotools.js lighthouse <url> [--lhci]
node tools/seotools.js goaccess <access.log>
node tools/seotools.js redirects <url>
node tools/seotools.js canonical <url|dosya>
node tools/seotools.js security_headers <url>

# Semantik, İçerik ve Görsel
node tools/seotools.js extruct <url|dosya>
node tools/seotools.js headings <url|dosya>
node tools/seotools.js images <url|dosya>
node tools/seotools.js hreflang <url|dosya>
node tools/seotools.js broken_links <url|dosya>
node tools/seotools.js trafilatura <url|dosya>
node tools/seotools.js readability <url|dosya>
node tools/seotools.js keywords <url|dosya> --keyword="..."
node tools/seotools.js geo_aeo <url|dosya>
node tools/seotools.js gsc <veri>
node tools/seotools.js serp <sorgu>
node tools/seotools.js advertools [robots|sitemap|serp]
```
