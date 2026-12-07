# 🏆 HTML, SEO V3, SCHEMA & ERİŞİLEBİLİRLİK TAM TEST PROTOKOLÜ (Full Test)

> **Kapsam:** W3C Semantic HTML5, 18-Engine Engine V3.0 SEO, Schema.org JSON-LD, WCAG 2.2 AA, Core Web Vitals  
> **Hedef:** Arama motorları, yapay zeka ajanları (AEO/GEO) ve engelli kullanıcılar için %100 kusursuzluk.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Tam HTML testi (kimlik taraması, BOM ve seo.js):
node tools/test.js html <hedef_dosya_veya_dizin> --mode=full

# 2. SEO/GEO/AEO: başlık, schema (JSON-LD), sosyal etiketler, linkler, robots, vitals, DOM (14KB bütçe dahil).
#    Tek modül için: --only=headings,schema,social,links,vitals,dom
node tools/seo.js <hedef_url_veya_dosya>

# 3. Bootstrap yapısı ve WCAG 2.2 AA renk kontrastı:
node tools/ui.js <dizin_veya_dosya>

# 4. Yapay zeka klişe taraması (doğal dil):
node tools/ui.js --only content <metin_veya_dosya>
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **seo.js / ui.js:** `SONUÇ: ... FAIL=0`; WARN satırları tek tek incelenir.
- **Yapısal Veri (JSON-LD):** schema modülünde FAIL yok (geçerli JSON-LD).
- **DOM & Karakter:** DOM modülünde FAIL yok, temiz UTF-8 (BOM yok).
- **Erişilebilirlik:** WCAG 2.2 AA Kontrast (>= 4.5:1).
