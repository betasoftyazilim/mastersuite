# Crawl Budget & Log Audit — Googlebot Tarama Bütçesi ve Log Analizi

Tarama Bütçesi (Crawl Budget), Googlebot'un belirli bir süre içinde sitenizde tarayabileceği sayfa sayısı limitidir.

## ⚠️ Tarama Bütçesini İsraf Eden 4 Kritik Hata

1. **Yönlendirme Zincirleri (Redirect Chains):**
   - Sayfa A -> Sayfa B -> Sayfa C. Her sekme botun bütçesini tüketir. Her yönlendirme tek adımda (A -> C) çözülmelidir.
2. **Googlebot'un Karşılaştığı 4xx ve 5xx Hataları:**
   - Bot bir sitede çok sayıda 500 veya 404 hatasıyla karşılaşırsa sunucuyu yormamak için tarama hızını derhal düşürür.
3. **Parametreli ve Filtreli Çöp URL'ler:**
   - Filtre, sayfalama ve oturum parametreleri `robots.txt` ile engellenmeli veya `canonical` ile ana sayfaya yönlendirilmelidir.
4. **Yavaş Yanıt Süresi (TTFB > 600ms):**
   - Sunucu ne kadar hızlı yanıt verirse, Googlebot aynı bütçeyle o kadar çok sayfa tarar.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js goaccess <access.log> [--bot=googlebot]
node tools/seotools.js redirects <hedef_url>
```

