# International SEO & Hreflang — Çok Dilli ve Bölgesel Sıralama

Birden fazla dilde veya ülkede hizmet veren sitelerde doğru kullanıcının doğru dildeki sayfaya yönlenmesini sağlar ve mükerrer içerik cezasını engeller.

## 🌍 Hreflang Uygulama Kuralları

1. **Karşılıklı Geri Dönüş Linki (Return Tags):**
   - Sayfa A, Sayfa B'ye `hreflang="en"` veriyorsa; Sayfa B de mutlaka Sayfa A'ya `hreflang="tr"` vermelidir. Tek taraflı hreflang Google tarafından geçersiz sayılır.

2. **x-default Yedek Dili:**
   - Eşleşmeyen tüm diğer coğrafyalar için mutlaka bir `x-default` tanımlanmalıdır:
   ```html
   <link rel="alternate" hreflang="tr" href="https://example.com/tr/" />
   <link rel="alternate" hreflang="en" href="https://example.com/en/" />
   <link rel="alternate" hreflang="x-default" href="https://example.com/en/" />
   ```

3. **Geçerli Dil ve Bölge Kodları:**
   - Dil kodu: ISO 639-1 (örn: `en`, `tr`, `de`)
   - Bölge kodu: ISO 3166-1 Alpha 2 (örn: `en-US`, `en-GB`, `de-DE`)

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js hreflang <url_veya_dosya>
```

