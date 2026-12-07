# Mobil web ve navigasyon standardı

## Kullanıcının kalıcı navigasyon tercihi

Yeni web arayüzü ve menü yeniden tasarımında mobil navigasyon **soldan açılan geniş offcanvas/yan paneldir**. Masaüstünde bağlantılar kompakt header içinde görünür kalır; hamburger/offcanvas yalnız mobilde kullanılır. Tetikleyicide görünür “Menü” yazısı bulunmaz, erişilebilir ad aria-label ile verilir. Kullanıcı özel olarak istemedikçe masaüstünü offcanvas menüye dönüştürme veya sağdan açılan dar çekmece kurma. Mevcut projede kapsam yalnız küçük bir içerik düzeltmesiyse menüyü kendiliğinden değiştirme.

Header kompakt olsun: masaüstünde marka, görünür bağlantılar ve ana eylemler; mobilde yazısız menü simgesi, marka ve ana eylem. Mevcut üst bilgi/slogan veya sosyal hesap şeridini kullanıcı istemeden kaldırma. Yüksekliği azaltmak içerik silme yetkisi değildir; gereksiz padding ve satırları düzenle. Kullanılabilir başlangıç hedefi masaüstünde yaklaşık 64–80 CSS px, mobilde 56–64 CSS px yüksekliktir; metin büyütme veya gerçek içerik gerektiriyorsa esneyebilir. Bu sayılar erişilebilirlik standardı değil, bu kullanıcının tasarım tercihidir.

## Sol geniş offcanvas

- Panel soldan açılır; dikey navigasyon içerir ve görünür kapatma düğmesi bulunur.
- Mobil/tablet ekranında viewport'u taşırmayan `min(30rem, calc(100vw - 1rem))` gibi esnek genişlik başlangıcı kullan. Yalnız masaüstü ölçüsünü telefona zorlamadan içerikle test et.
- Bağlantıları anlamlı gruplar halinde `nav/ul/li/a` ile kur. Alt gruplar dokunma ve klavyeyle açılabilsin; hover tek başına erişim yolu olmasın.
- Açılan modal panel odağı içine alır; Tab ve Shift+Tab panel içinde kalır; Escape ve görünür kapatma kontrolü çalışır; kapanınca odak tetikleyiciye döner. Arka içerik modal açıkken etkileşime kapalıdır.
- Native `dialog` veya mevcut framework'ün erişilebilir offcanvas bileşenini kullan. Bootstrap 5 varsa `offcanvas-start`, `data-bs-*`, gerçek başlık ilişkisi ve yerel JS bundle ile uygula; sırf menü için projeye yeni framework kurma.
- Tetikleyicinin erişilebilir adı ve `aria-controls` hedefi doğru olsun; `aria-expanded` kullanılıyorsa gerçek açık/kapalı durumuyla senkron tut.
- Panel kendi içeriğini kaydırır; sayfa arkada kaymaz. Açılma/kapanma, backdrop ve z-index düzenini gerçek etkileşimle kontrol et. Hareket azaltma tercihini koru.
- Açık tema isteğinde panel açık yüzey kullanır. Kapatma kontrolü menü uzun olduğunda veya yazılım klavyesi açıldığında erişilebilir kalır.

Kaynaklar: [Bootstrap 5.3 Offcanvas](https://getbootstrap.com/docs/5.3/components/offcanvas/), [WAI modal dialog davranışı](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Boyut ve sol yön kullanıcı tercihidir; kaynakların evrensel zorunluluğu olarak sunulmaz.

## Mobilde yeniden yerleşim

Mobil düzen masaüstünün küçültülmüş kopyası değildir. İçerik önceliğini koruyarak sütunları, görselleri, arama/filtreleri ve eylemleri tekrar düzenle. Dokunma hedeflerini yaklaşık 44–48 CSS px veya proje standardıyla uygula; bunu WCAG 2.2 AA'nın evrensel minimumu diye adlandırma. Komşu kontrollerin çakışmasını engelle.

- Başlık ve paragraf satırlarını dar ekranda gözle incele; uzun Türkçe işletme adı, adres ve fiyatı test et.
- Flex/grid çocuklarında gerektiğinde `min-width: 0`, `minmax(0,1fr)` ve uygun metin kırma kullan; taşmayı yalnız `overflow-x:hidden` ile gizleme.
- Arama alanı ve ilçe/filtre seçicileri kullanılabilir genişlikte olsun. Sabit masaüstü `max-width` değerleri telefonda tam genişliği engellemesin.
- Kartları önceliğe göre sadeleştir; önemli içerik ve eylemleri sadece sığdırmak için gizleme. Tablo gerçek veri tablosuysa kontrollü yatay kaydırma ve başlık ilişkisini koru.
- Yatay ekran yönünde, 200% metin büyütmede ve dar viewport'ta içerik/odak kırpılmasın. Sabit öğeler ekran klavyesiyle ana eylemi örtmesin; safe-area ve dinamik viewport yüksekliğini gerektiğinde kullan.
- Tek tıklama/dokunma ile erişilebilen eylemler sun; sürükleme veya hover zorunluluğu yaratma.

## Zorunlu mobil doğrulama

Projenin desteklediği ölçüleri esas al; aksi halde yaklaşık 320/390 CSS px telefon, 768 CSS px tablet ve geniş masaüstünde kontrol et. En az bir yatay yön veya kısa viewport durumunu da incele. Menü aç → alt grubu kullan → kapat → tekrar aç → Escape döngüsünü ve odak dönüşünü test et. Görsel kontrol yapılmadıysa mobil tasarımın doğrulandığını iddia etme.

Zorunlu kapı: [design/slop-gates.md](../../design/slop-gates.md)
