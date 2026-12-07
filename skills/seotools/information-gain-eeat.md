# Information Gain & E-E-A-T — Google Özgünlük ve Otorite Standardı

Google'ın 2022-2024 yıllarında aldığı **Information Gain (Bilgi Kazanımı)** patenti, arama motorlarının internetteki mevcut sayfaları özetleyen içerikleri geriye atıp, **kullanıcıya daha önce görmediği yeni bilgiler sunan sayfaları ödüllendirdiğini** belgeler.

## 🧠 Bilgi Kazanımı (Information Gain) Sağlama Kuralları

1. **Birinci Elden Deneyim (Experience - E-E-A-T):**
   - Sayfa şu tür somut ifadeler ve vaka analizleri içermelidir:
     - *"Laboratuvar ortamında 50 farklı sitede test ettik..."*
     - *"Yaptığımız ölçümlere göre sayfa yükleme süresi %40 azaldı..."*
     - *"Kendi vaka analizimizde gözlemlediğimiz sonuç..."*

2. **Özgün Veri & Sayısal İstatistikler:**
   - Sadece teorik anlatım yerine net yüzdeler ve veriler sunulmalıdır (örn: "%38 artış", "2.4 kat hızlanma", "1.200 test verisi").

3. **Özgün Karşılaştırma Tabloları:**
   - Kullanıcının karar vermesini kolaylaştıran, rakiplerde bulunmayan özgün bir `<table>` özeti bulunmalıdır.

4. **Klişe Dolguların Temizlenmesi:**
   - Yapay zeka klişeleri ("hızla gelişen teknoloji", "günümüz dünyasında") tamamen silinmeli, her cümle doğrudan değer üretmelidir.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js information_gain <hedef_dosya>
```

