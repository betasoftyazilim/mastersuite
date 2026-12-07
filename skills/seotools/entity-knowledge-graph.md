# Entity-Based Semantic SEO — Google Bilgi Grafiği & Varlık Eşleme

Modern Google SEO, kelime eşleşmesinden çıkıp **Varlık Tabanlı (Entity-Based)** bir anlamsal ağa dönüşmüştür.

## 🌐 Google Varlığı Nasıl Anlar?
Google; Kişileri (Person), Kurumları (Organization), Mekanları (Place) ve Eserleri (CreativeWork) birbiriyle ilişkili bilgi üçlüleri (Subject - Predicate - Object) olarak kaydeder.

### Kritik `sameAs` Bağlantı Standardı
JSON-LD içinde tanımlanan kurum veya yazar, otoriter dış ansiklopedi ve kaynaklarla eşleştirilmelidir:
```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Web Tasarım Ofisim",
  "url": "https://example.com",
  "logo": "https://example.com/assets/logo.png",
  "sameAs": [
    "https://www.wikidata.org/wiki/Q...",
    "https://www.linkedin.com/company/...",
    "https://twitter.com/..."
  ]
}
</script>
```

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js entity_graph <hedef_dosya_veya_url>
```

