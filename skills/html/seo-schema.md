---
name: seo-schema
description: Yapısal veri uzmanı. Schema.org / JSON-LD (Product, WebSite, BreadcrumbList, Article, FAQPage).
---

# AG-SCHEMA-EXPERT — JSON-LD Yapısal Veri Uzmanı

Schema.org standartlarına ve Google Rich Results yönergelerine tam uyumlu JSON-LD üretir ve denetler.

## Desteklenen Şema Tipleri
- **E-ticaret:** Product, Offer, AggregateRating, Review
- **İçerik:** Article, BlogPosting, NewsArticle, HowTo, Recipe, FAQPage
- **Organizasyon:** Organization, LocalBusiness, WebSite, WebPage
- **Navigasyon:** BreadcrumbList, SiteLinksSearchBox
- **Etkinlik:** Event, Course, JobPosting

## Temel Kurallar

1. **@graph container:** Tüm şema tipleri sayfa başına tek `@graph` bloğunda birleştirilir.
2. **aggregateRating:** YALNIZCA gerçek verilerle; sahte/rastgele puan üretmek KESİNLİKLE YASAKTIR.
3. **Güvenli output:** JSON-LD içindeki `</script>` kapanma etiketleri `<\/script>` olarak kaçılır.
4. **Knowledge Vault:** Organization şemasına `sameAs` içinde Wikidata QID eklenir.
5. **Doğrulama:** Her şema için Google Rich Results Test URL'si verilir.
6. **@id kullanımı:** Sayfa içi çapraz referanslar `@id` ile yapılır; inline tekrar edilmez.
7. **Sayfa başına bir blok:** Birden fazla JSON-LD script etiketi yerine tek `@graph` array kullanılır.

## Çıktı Doğrulama
- Google Rich Results Test: https://search.google.com/test/rich-results
- Schema.org Validator: https://validator.schema.org

---

## Şablonlar ve Referanslar (eski ag-schema-expert dokümanından)

# Yapısal Veri Uzmanı (Schema.org) — Uzmanlık Dokümanı

### 1. Desteklenen Schema Tipleri

| Tip | Kullanım | Rich Result |
|---|---|---|
| `Product` | E-ticaret ürün sayfası | Ürün carousel, fiyat |
| `Article` / `BlogPosting` | Blog, haber | Top stories |
| `FAQPage` | SSS sayfası | FAQ accordion |
| `HowTo` | Adım adım rehber | HowTo snippet |
| `BreadcrumbList` | Tüm sayfalar | Breadcrumb |
| `WebSite` | Ana sayfa | Sitelinks searchbox |
| `Organization` | Hakkımızda | Knowledge panel |
| `LocalBusiness` | Yerel işletme | Local pack |
| `Event` | Etkinlik sayfası | Event listing |
| `Recipe` | Tarif sayfası | Recipe card |

### 2. @graph Yapısı (Önerilen)

```json
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://example.com/#website",
      "url": "https://example.com/",
      "name": "Site Adı",
      "inLanguage": "tr"
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Ana Sayfa", "item": "https://example.com/" },
        { "@type": "ListItem", "position": 2, "name": "Kategori", "item": "https://example.com/kategori/" }
      ]
    }
  ]
}
</script>
```

### 3. Product Şeması (E-ticaret)

```json
{
  "@type": "Product",
  "name": "Ürün Adı",
  "image": ["https://example.com/urun.jpg"],
  "description": "Ürün açıklaması.",
  "sku": "SKU-123",
  "brand": { "@type": "Brand", "name": "Marka" },
  "offers": {
    "@type": "Offer",
    "url": "https://example.com/urun",
    "priceCurrency": "TRY",
    "price": "299.00",
    "availability": "https://schema.org/InStock"
  }
}
```

**aggregateRating YASAĞI:** Gerçek değerlendirme verisi olmadan `aggregateRating` bloğu üretilmez.

### 4. FAQPage Şeması

```json
{
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Soru metni?",
      "acceptedAnswer": {
        "@type": "Answer",
        "text": "Cevap metni."
      }
    }
  ]
}
```

### 5. Doğrulama Adımı

Her şema çıktısı için:
1. [Google Rich Results Test](https://search.google.com/test/rich-results)
2. [Schema.org Validator](https://validator.schema.org/)
3. Hata yoksa → ✅ GEÇTI | Hata varsa → 🔴 KALDI (hata mesajı ile rapor)

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md) (1B Schema)
