# Dwell Time & Pogo-Sticking — Kullanıcıyı Sayfada Tutma Rehberi

Google'ın **NavBoost** ve **RankBrain** kullanıcı etkileşimi algoritmaları, arama sonucuna tıklayan kullanıcının sitede geçirdiği süreyi (Dwell Time) ölçer.

## 🛑 Pogo-Sticking Nedir ve Nasıl Engellenir?
Kullanıcı Google'dan sitenize tıklar ve 5-10 saniye içinde cevabı bulamayarak "Geri" tuşuna basarsa (Pogo-Sticking), Google bu sayfanın arama niyetini karşılamadığını kaydeder ve sıralamasını düşürür.

### Pogo-Sticking'i Önleyen 4 Kanca (Hooks):
1. **İlk Ekran (Above-the-Fold) Netliği:** Kullanıcı ilk ekranda devasa boşluklar veya alakasız reklamlar görmemeli; doğrudan aradığı cevabın özetini veya **İçindekiler Tablosunu (TOC)** görmelidir.
2. **İnteraktif Araç / Tablo:** Sayfaya eklenen küçük bir hesaplama formu, dinamik tablo veya video, sitede kalma süresini ortalama 2.5 dakika uzatır.
3. **Kısa Paragraflar (Maksimum 3-4 Cümle):** Mobilde 80+ kelimelik devasa metin blokları okuyucuyu kaçırır. Paragraflar nefes almalıdır.
4. **Görsel Zenginlik & Şemalar:** Metni destekleyen diyagramlar ve infografikler taramayı durdurur ve okuma süresini artırır.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js dwell_time <hedef_dosya>
```

