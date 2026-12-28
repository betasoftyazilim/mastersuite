# Yapay Zekada (ChatGPT, Perplexity, AI Overviews, Gemini, Claude) Haber Çıkma & Alıntılanma Teknikleri (GEO)

Haber portallarının üretken yapay zeka arama motorlarında kaynak gösterilmesi (**Citation**) ve haber özetlerinde yer alması için küresel **Generative Engine Optimization (GEO)** standartları.

## 1. Tarama & Erişim Matrisi (Arama Botu vs Eğitim Botu Ayrımı)
- **AI Arama / Grounding Botlarına Kesin İzin (`robots.txt` + WAF/Cloudflare):**
  - `OAI-SearchBot` (ChatGPT Search), `PerplexityBot` (Perplexity), `Claude-SearchBot` / `Claude-User` (Anthropic), `Googlebot` (Google AI Overviews / Gemini), `Bingbot` (Copilot / ChatGPT Bing indeksi).
  - İstenirse model eğitim botları (`GPTBot`, `CCBot`, `Google-Extended`) ayrı yönetilebilir; ancak **arama/grounding botları** asla engellenmemelidir.
- **Sıfır JS / Tam SSR HTML:** Tüm haber metni, spot, tarih ve yazar ilk HTML yanıtında bulunmalıdır.

## 2. AI Keşif Yüzeyleri (`/llms.txt`, Full-Text RSS, OpenAPI & WebSub)
- **Her Sayfada Keşif Bağlantısı:** `<link rel="describedby" href="/llms.txt">` ve `<link rel="alternate" type="application/rss+xml" href="/rss/haberler">` tüm haber ve kategori şablonlarının `<head>` bölümünde yer almalıdır.
- **`/llms.txt` & `/llms-full.txt`:** Site haritalarını, kategorileri ve son haberleri özetleriyle birlikte temiz Markdown olarak sunmalıdır (`spot` + tarih + URL).
- **`/.well-known/ai-plugin.json` & `/openapi.json`:** `ai-plugin.json` içinde tanımlanan `/openapi.json` kesinlikle `404` dönmemeli, salt-okunur güncel haber JSON ucu sunmalıdır.
- **Tam Metin RSS (`<content:encoded>`) + WebSub:** Sadece 200-300 karakter kırpılmış özet değil, HTML etiketlerinden arındırılmış tam haber metni sunmak AI ajanlarının ve Bing/Google FeedFetcher'ın bağlamı eksiksiz almasını sağlar.

## 3. Pasaj Çıkarımı & "Answer-First" Gazetecilik Formatı
- **İlk 100 Kelime Kuralı:** Kim, ne, nerede, ne zaman, neden/nasıl (5N1K) özeti ilk 100 kelimede (`spot` / ilk paragraf) doğrudan verilmelidir.
- **Semantik RAG Sınırları (`data-chunk-id`):** Haber başlık+özet bloğu (`data-chunk-id="haber-ozet"`) ve ana gövde (`data-chunk-id="haber-govde"`) net sınırlarla ayrılmalıdır.
- **Özgün Veri, Sayısal Bulgu ve Doğrudan Alıntılar:** LLM'ler sentez yaparken kaynak gösterebilmek için **somut tarih, yüzde, resmi rakam ve tırnak içi yetkili açıklamalara** öncelik verir.
- **Alt Başlıklar (H2/H3):** "Ne Oldu?", "Kimler Yararlanabilecek?", "Başvuru Şartları Neler?" gibi kullanıcı sorusu formatındaki alt başlıklar alıntı şansını artırır.

## 4. Yapısal Veri (`NewsArticle` + Entity Linking + Provenance)
- **`NewsArticle` Tam Gövde & Bağlam:** `articleBody` (kesilmemiş/uzun metin), `wordCount`, `keywords`, `dateline` (haber şehri), `about` (konum `Place` & konu `Thing`), `speakable` (`.article-title`, `.article-excerpt`, ilk paragraf).
- **Yazar & Kurum Kimliği (E-E-A-T):** `author` alanında `Person` + `/yazar/{slug}`, `publisher` alanında `NewsMediaOrganization` + `publishingPrinciples` + `correctionsPolicy` + `masthead` + Wikidata `sameAs`.
- **Köken & Alıntı Meta Etiketleri:** `dcterms.issued`, `dcterms.modified`, `citation_title`, `citation_author`, `citation_publication_date`, `citation_publisher`.

## 5. Otomatik Denetim
```bash
node tools/seo.js <url> --only=geo,schema,discover
node tools/seotools.js geo_aeo <url>
```
