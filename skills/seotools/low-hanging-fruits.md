# Low-Hanging Fruits — GSC 8-20. Sıra Fırsatları ile Trafik Katlama

Google Search Console verilerinde 8. ile 20. sıra arasında (1. sayfa sonu veya 2. sayfa başı) sıkışmış kelimeler, organik trafiği en hızlı 3x - 5x katlama potansiyeline sahip "düşük meyvelerdir".

## 📈 5 Adımda İlk 3'e Zıplatma Metodolojisi

1. **Fırsatları Ayıkla:**
   ```bash
   node tools/seotools.js low_hanging_fruits gsc_data.json
   ```
   *Kriter:* Gösterim (Impressions) ≥ 50, Ortalama Konum 7.5 - 20.0 arası.

2. **Sayfaya Alt Başlık Olarak Ekle:**
   - Tespit edilen kelimeyi (örn: "googlebot crawl budget optimizasyonu"), mevcut içeriğe yeni bir `<h2>` veya `<h3>` başlığı olarak entegre edin.

3. **Özgün Alt Bölüm Yaz:**
   - Bu başlığın altına 100-150 kelimelik net, doyurucu ve kullanıcı sorusunu çözen bir metin ekleyin.

4. **Kuvvetli Sayfalardan Çapa Metinle (Anchor) İç Link Ver:**
   - Sitede PageRank'i en yüksek olan 2 farklı sayfadan bu sayfaya TAM OLARAK o hedef kelimeyi çapa metin yaparak link verin.

5. **Googlebot'u Davet Et:**
   - Sayfa güncellendikten hemen sonra pingleme protokolünü çalıştırın:
   ```bash
   node tools/seotools.js ping <hedef_url>
   ```

