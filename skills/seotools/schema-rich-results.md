# Schema.org & Rich Results — Zengin Sonuçlar ve JSON-LD Rehberi

Google arama sonuçlarında yıldızlı derecelendirmeler, SSS kutuları, fiyat etiketleri ve ekmek kırıntıları (breadcrumbs) elde etmek için Schema.org JSON-LD kullanılır.

## 🌟 En Çok Tıklama Getiren 4 Temel Şema Tipi

### 1. FAQPage (Sıkça Sorulan Sorular)
- SERP'te doğrudan genişleyen soru-cevap kutusu açar:
```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [{
    "@type": "Question",
    "name": "Soru metni buraya gelir?",
    "acceptedAnswer": {
      "@type": "Answer",
      "text": "Net ve doyurucu cevap metni buraya yazılır."
    }
  }]
}
</script>
```

### 2. BreadcrumbList (Ekmek Kırıntısı Navigasyonu)
- Arama sonucundaki URL yerine hiyerarşik kategori adlarını gösterir:
```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Ana Sayfa", "item": "https://example.com" },
    { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://example.com/blog" }
  ]
}
</script>
```

### 3. Article / BlogPosting
- Yazar (Person), yayın tarihi (datePublished) ve güncellenme tarihi (dateModified) ile Google Keşfet (Discover) ve Haberler için şarttır.

### 4. Product & Offer
- Fiyat, para birimi ve stok durumunu doğrudan SERP'te gösterir.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js extruct <hedef_dosya_veya_url>
```

