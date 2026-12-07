# E-Commerce SEO — E-Ticaret Sıralama ve Ürün Optimizasyonu

E-ticaret sitelerinde organik satışları artırmak ve ürünleri Google Alışveriş / SERP'te öne çıkarmak için uygulanan kurallar bütünüdür.

## 🛍️ 4 Temel E-Ticaret SEO Standardı

1. **Product & AggregateOffer Schema:**
   - Ürün sayfalarında fiyat (`price`), para birimi (`priceCurrency`), stok durumu (`availability: InStock`) ve gerçek kullanıcı yorumları (`review`) JSON-LD ile işaretlenmelidir.

2. **Kategori ve Filtre Sayfalarında Kanonik Yönetimi:**
   - Renk, beden veya sıralama parametreleri içeren sayfalar ana kategori URL'ine canonical göstermelidir (`?renk=mavi -> /ayakkabi`).

3. **Tükenen Ürün (Out of Stock) Yönetimi:**
   - Tükenen ürün sayfaları 404 yapılmamalı; stok durumu `OutOfStock` olarak işaretlenmeli ve benzer ürünlere iç link verilmelidir.

4. **Kategori Açıklamaları (Category Copy):**
   - Kategori sayfasının en altında veya akordeon içinde en az 250-300 kelimelik bilgilendirici SEO metni ve SSS bloğu bulunmalıdır.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js extruct <urun_veya_kategori_url>
```

