# Google Discover & Google Haberler (News) Optimizasyon Rehberi

Google Discover (sorgusuz keşif akışı) ve Google Haberler / Top Stories görünürlüğü için evrensel teknik, görsel ve E-E-A-T standartları.

## 1. Teknik Ön Koşullar (Zorunlu)
- **`max-image-preview:large`:** Tüm içerik sayfalarında `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">` bulunmalıdır. Bu etiket olmadan Discover büyük görsel kartı vermeyi reddeder ve CTR dramatik düşer.
- **Bot Erişimi:** `robots.txt` içinde `Googlebot` ve `Googlebot-News` engellenmemeli; `sitemap_index.xml` ile birlikte doğrudan `Sitemap: https://site.com/news-sitemap.xml` bildirilmelidir.
- **News Sitemap (48 Saat Kuralı):** `/news-sitemap.xml` yalnızca son 48 saat içinde yayımlanmış haberleri, `<news:name>`, `<news:language>`, saat dilimli ISO-8601 `<news:publication_date>` (`+03:00`), `<news:title>` ve `<image:image>` ile içermelidir. Sitemap parçaları 1.000–50.000 URL aralığında hızlı yanıt vermelidir.

## 2. Görsel CTR ve Hız (Core Web Vitals)
- **≥ 1200 px Kuralı:** Kapak görseli en az **1200 px** genişliğinde (tercihen 16:9 / 1280×720 veya 1200×675), yüksek netlikli WebP/JPEG olmalıdır (`SVG` veya küçük logo `og:image` olarak kullanılmamalı; `og:image:width`/`height` gerçek dosya boyutunu yansıtmalıdır).
- **LCP & INP Eşikleri:** İlk ekran kapak görselinde `loading="eager"` ve `fetchpriority="high"` kullanılmalı; mobilde `LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1` korunmalıdır.

## 3. Discover Takip Et (Follow) & Anlık WebSub İndeksleme
- Tüm sayfa `<head>` bölümlerinde `<link rel="alternate" type="application/rss+xml" ...>` tanımlanmalıdır.
- RSS `<channel>` içinde `<atom:link rel="hub" href="https://pubsubhubbub.appspot.com/" />` beyan edilmeli ve yeni haber yayınıyla hub'a anlık ping (`WebSub`) gönderilmelidir.

## 4. E-E-A-T, Yazar Kimliği ve Şeffaflık Şeması
- **Yazar (`Person` + `url`):** Haber sayfalarında görünür yazar/muhabir bağlantısı (`/yazar/{slug}`) ile birlikte `NewsArticle.author` alanında `@type: Person` ve `url` verilmelidir.
- **Yayıncı (`NewsMediaOrganization`):** `publisher` düğümü `NewsMediaOrganization` olmalı; `publishingPrinciples` (`/yayin-ilkeleri`), `correctionsPolicy` (`/duzeltme-politikasi`), `masthead` (`/kunye`), sosyal `sameAs` ve iletişim bilgilerini içermelidir.
- **Güncelleme Şeffaflığı:** Haber güncellendiğinde `dateModified` hem JSON-LD'de hem görünür UI'da sunulmalıdır.
- **Anti-Clickbait & Yerel Otorite:** Bilgiyi saklayan yapay merak başlıklarından kaçınılmalı; yer/kurum/kişi varlıkları net geçmeli ve özgün veri/bağlam eklenmelidir.

## 5. Otomatik Denetim
```bash
node tools/seo.js <url> --only=discover
node tools/seotools.js discover <url>
```
