# Technical Audit Checklist — 18 Motorlu Engine V3.0 Denetim Listesi

Bir web sitesinin teknik SEO açısından yayına hazır ve Google standartlarında sıfır hatalı olduğunu doğrulayan nihai kontrol listesidir.

## 📋 18 Motorlu Tam Kontrol Listesi

1. [ ] **Title:** 35-60 karakter, CTR kancası ve anahtar kelime içeriyor.
2. [ ] **Meta Description:** 120-155 karakter, eyleme çağrı (CTA) ile bitiyor.
3. [ ] **Canonical:** Kendini referans gösteren, HTTPS ve mutlak URL.
4. [ ] **Headings:** Tek `<h1>` mevcut, H1-H6 hiyerarşisi atlamasız.
5. [ ] **Schema JSON-LD:** Sözdizimi hatasız, `@type` ve zorunlu alanlar tam.
6. [ ] **Robots.txt:** Sitemap direktifi tanımlı, kritik sayfalar Disallow edilmemiş.
7. [ ] **Sitemap.xml:** Tüm URL'ler HTTP 200 dönüyor, HTTPS ve güncel `<lastmod>`.
8. [ ] **Core Web Vitals:** LCP ≤ 2.5s, CLS ≤ 0.1, INP ≤ 200ms.
9. [ ] **14KB AST Bütçesi:** İlk TCP paketinde kritik içerik render ediliyor.
10. [ ] **Görsel SEO:** Tüm görsellerde `alt`, `width` ve `height` tanımlı.
11. [ ] **İç Linkler:** Kırık link (404) yok, yetim sayfa yok, Crawl Depth ≤ 3.
12. [ ] **Yönlendirmeler:** 302 yerine 301 kalıcı yönlendirme, döngü veya zincir yok.
13. [ ] **HTTPS & SSL:** Güvensiz HTTP içeriği (Mixed Content) yok, HSTS aktif.
14. [ ] **Mobile Parity:** Masaüstü ve mobilde aynı DOM, içerik ve meta veriler.
15. [ ] **OpenGraph & Twitter:** `og:title`, `og:image` (1200x630px) tanımlı.
16. [ ] **Okunabilirlik & UX:** Cümleler dengeli, klişe yapay zeka dolguları yok.
17. [ ] **Bilgi Kazanımı (Information Gain):** Rakiplerden farklı en az 2 özgün veri/vaka.
18. [ ] **Fast Indexing & Ping:** IndexNow ve Search Console bot davetleri aktif.

## 🛠️ Tek Komutla Canlı Denetim
```bash
node tools/seo.js <CANLI_URL> --live
node tools/seotools.js serp_score <CANLI_URL>
```

