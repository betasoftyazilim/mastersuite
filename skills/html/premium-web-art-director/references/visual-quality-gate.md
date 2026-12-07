# Görsel kalite kapısı

## Başlangıç

Mevcut ekranın görüntüsünü ve temel davranışını kaydet. Kullanıcının beğendiği örnek varsa karşılaştırma referansı olarak sakla. Sonradan üretilen görüntüyü önceki sürümün görüntüsü diye sunma.

İncelenecek kısa envanter: ilk ekran, ana içerik bölümleri, menü, arama/filtre, form, footer; yalnız mevcut veya yeni eklenen kontrolleri kapsa. Statik prototipte backend entegrasyonunun sınırını açıkla.

## Gör ve düzelt

Mevcut tarayıcı/test araçlarını kullan. Geniş ekran, dar mobil ve düzenin kırıldığı ara genişliği kontrol et; proje ölçüsü yoksa yaklaşık 1440, 390 ve 768 CSS px uygundur. Bunları evrensel cihaz standardı diye sunma.

- İlk ekran ürünün ne olduğunu ve ana eylemi anlaşılır biçimde taşıyor mu?
- Sayfa yalnız genel bir hero ve eşit kart tekrarından mı oluşuyor? Tekrar gerçek veriye hizmet ediyor mu?
- Başlıklar, paragraflar, görseller ve eylemler arasında belirgin fakat tutarlı hiyerarşi var mı?
- Görseller doğru konuya mı ait; ana nesne kötü kırpılıyor mu; eksik yükleme durumu düzgün mü?
- Uzun Türkçe başlık, fiyat, adres, boş veri ve hata mesajı düzeni bozuyor mu?
- Klavye odağı görünür mü; menü/form dokunarak da kullanılabiliyor mu; aria durumu gerçekle aynı mı?
- Renk rolleri, ikon çizgileri, hizalama, boşluklar ve bileşen durumları bir sistem oluşturuyor mu?
- Mobilde içerik yeniden düzenleniyor mu, yoksa masaüstü yalnız daraltılmış mı?

Bulunan sorunu ilgili bileşende düzelt. Değişiklik sonrası etkilenen görüntüyü/akışı yeniden kontrol et; aynı kontrolleri yeni gerekçe olmadan sonsuz tekrar etme. Belirgin sorun kaldığında yalnız öznel bir puan yükselterek işi tamamlamış sayma.

## Teknik kontrol

Değişen yollar için plugin kökündeki `node tools/verify.js <yol>` çalıştır. İlgili HTML/CSS için `node tools/ui.js <ilgili-yollar>` ve `node tools/seo.js <sayfa> --only headings,dom,meta,schema` seçeneklerini araç yardımında desteklendiğini doğrulayarak kullan. Metadata alanlarının gerçek varlığını, JSON parse'ını ve kırık görsel/linkleri ayrıca kontrol et; aracın kapsamı bütün CSS cascade'ini veya bütün standart uygunluğunu kanıtlamaz.

Çalışan arama/filtre/form için tetikleme ve görünür sonuç kontrolü yap. Görsel tasarım isteğini gerekçesiz backend projesine genişletme; mevcut işlev sınırını belirt.

## Raporlama

Başarılı teknik sonuç, görülen ekran görüntüsü ve öznel tasarım değerlendirmesini ayrı bildir. Kontrol komutlarının gerçek çıktısını koru. Açılmayan sayfa, eksik browser yetkisi, başarısız test veya erişilemeyen veri varsa kalan sınırlamayı açık yaz. Tam görsel doğrulama yokken “görsel olarak onaylandı” deme.

Zorunlu kapı: [design/slop-gates.md](../../design/slop-gates.md)
