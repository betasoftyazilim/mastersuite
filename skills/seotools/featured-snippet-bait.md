# Featured Snippet Baiting — Pozisyon Sıfır (Cevap Kutusu) Ele Geçirme

Google arama sonuçlarının en tepesinde yer alan "Featured Snippet" kutularını kapmak için kanıtlanmış metin ve HTML şablonlarıdır.

## 🪝 3 Temel Snippet Formatı ve Kodlama Kuralları

### 1. Paragraf Tipi Snippet (Targeted Answer Box)
- **Kural:** `<h2>` veya `<h3>` olarak hedef soruyu yazın (örn: `<h2>Teknik SEO Nedir?</h2>`).
- **Hemen Altına:** Tam **40 - 55 kelimelik**, net, özne ile başlayan doğrudan bir tanım paragrafı ekleyin:
  > *"Teknik SEO, arama motoru botlarının bir web sitesini sorunsuz şekilde taramasını, anlamasını ve dizine eklemesini sağlayan sunucu, hız, şema ve kod mimarisi optimizasyonları bütünüdür. Sayfa hızı, SSL, mobil uyumluluk ve yapılandırılmış veri teknik SEO'nun temel taşlarıdır."*

### 2. Liste Tipi Snippet (Ordered List Bait)
- "Nasıl Yapılır?", "Adımları Nelerdir?" sorguları için sıralı liste (`<ol>`) şarttır:
```html
<h2>Google'da Hızlı İndekslenme Adımları</h2>
<ol>
  <li><strong>Sitemap Güncellemesi:</strong> XML sitemap'e yeni URL'i ekleyin.</li>
  <li><strong>Googlebot Çağırma:</strong> URL Inspection üzerinden tarama talep edin.</li>
  <li><strong>İç Link Bağlantısı:</strong> Ana sayfadan yeni içeriğe link verin.</li>
</ol>
```

### 3. Tablo Tipi Snippet (Comparison Table Bait)
- Fiyat, özellik veya model karşılaştırmalarında `<table>` etiketi Google tarafından doğrudan çekilir:
```html
<table>
  <thead><tr><th>SEO Yöntemi</th><th>Etki Süresi</th><th>Kalıcılık</th></tr></thead>
  <tbody>
    <tr><td>Teknik SEO</td><td>2-4 Hafta</td><td>Yüksek</td></tr>
    <tr><td>İçerik Optimizasyonu</td><td>1-2 Hafta</td><td>Sürekli</td></tr>
  </tbody>
</table>
```

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js snippet_optimizer <hedef_dosya>
```

