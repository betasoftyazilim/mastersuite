# Fast Indexing & Rapid Ping — Anında Dizine Ekletme Protokolü

Googlebot ve Bingbot'un yeni yayınlanan veya güncellenen sayfaları günler yerine **dakikalar içinde** tarayıp dizine eklemesini sağlayan protokoller bütünüdür.

## 📡 Desteklenen Hızlı Ping Kanalları

### 1. IndexNow API (Bing, Yandex, Seznam, Naver)
- Tek komutla tüm IndexNow ortaklarına URL bildirimini anında push eder:
```bash
node tools/seotools.js indexnow example.com <API_KEY> https://example.com/yeni-sayfa
```

### 2. Google Indexing API & Search Console Bot Daveti
- URL Inspection API ve Google Indexing API entegrasyonu:
```bash
node tools/seotools.js ping https://example.com/yeni-sayfa --sitemap=https://example.com/sitemap.xml
```

### 3. Ana Sayfadan İç Link Enjeksiyonu (Juice Injection)
- **Kritik Kural:** Googlebot ana sayfaları her gün onlarca kez tarar. Yeni yayınlanan içeriğe ana sayfadan (en az 48 saatliğine) görünür bir iç bağlantı vermek, botun sayfayı 10-15 dakika içinde keşfetmesini sağlar.

### 4. WebSub / PubSubHubbub RSS Push
- Sitenin RSS/Atom beslemesini `pubsubhubbub.appspot.com` hub'ına pingleterek Google FeedFetcher'ı tetikler.

