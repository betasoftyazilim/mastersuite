# UI/UX QUALITY CONTRACT — WEB · .NET XAML/WPF · MOBILE

Bu kural kitabı görsel zevki, kullanılabilirliği ve erişilebilirliği aynı teslimat
ölçütünde birleştirir. UI yalnızca “güzel görünen” değil; anlaşılır, erişilebilir,
ölçülebilir ve platformun doğal davranışına uygun olmalıdır.

## 1. Tasarım sistemi kilidi

1. Proje varsa mevcut tasarım sistemi, token'ları, bileşenleri ve platform dili
   korunur; gerekçesiz yeniden tasarım yapılmaz.
2. Renk, boşluk, tipografi, yarıçap, gölge, z-index ve hareket değerleri mümkün
   olduğunca merkezi token'lardan gelir. Aynı anlam için farklı sabit değerler
   üretilmez.
3. Her bileşen en az şu durumları tasarlar: default, hover/pointing, focus,
   pressed/active, disabled, loading, empty, success ve error.
4. Renk tek başına anlam taşımaz; metin, ikon, desen veya durum açıklamasıyla
   desteklenir. Destructive işlemler görünür ve geri dönüşü düşünülmüş onay ister.
5. İçerik hiyerarşisi önce anlamı, sonra görsel vurgu ve süslemeyi belirler.

## 2. WCAG 2.2 AA ortak taban çizgisi

1. Normal metin için kontrast hedefi en az 4.5:1, büyük metin için en az 3:1;
   disabled veya salt dekoratif içerik bu istisnalarla karıştırılmaz.
2. Klavye ile tüm işlevler kullanılmalı; görünür focus, mantıklı tab sırası ve
   focus'un içerik tarafından kesilmemesi sağlanmalıdır.
3. Kontrollerin adı, amacı ve sonucu erişilebilir teknolojiye açık olmalıdır:
   placeholder label yerine geçmez; icon-only kontrolde erişilebilir isim gerekir.
4. Responsive düzen; zoom, reflow, büyük yazı ve dar ekranlarda yatay kaydırma
   veya içerik kaybı üretmemelidir.
5. Hareket anlamlı, kısa ve iptal edilebilir olmalı; `prefers-reduced-motion`,
   Reduce Motion ve platform eşdeğerlerine saygı gösterilmelidir.
6. Kontrast, klavye, screen reader, zoom/reflow ve gerçek cihaz kontrolleri
   statik taramanın yerine geçmez; araç “SKIPPED/MANUAL” dediğinde tamamlanmış
   kabul edilmez.

## 3. Platform profilleri

### Web

- Semantik HTML ve native controls önceliklidir; `div` üzerinde click, tabindex
  hilesi ve yalnızca renkli focus göstergesi kullanılmaz.
- Form alanı `label`/`aria-labelledby` ile bağlanır; `img` için anlamlı `alt`,
  boyut veya aspect-ratio verilir; responsive kırılımlar içerik ihtiyacına göre
  seçilir.
- Touch hedefi en az 44×44 CSS px hedeflenir; komşu hedefler arasında yeterli
  boşluk bırakılır. Hover, klavye ve touch aynı işi engellememelidir.
- `:focus-visible`, mobil viewport, safe-area ve reduced-motion stilleri
  tasarım sisteminin parçasıdır.

### .NET XAML / WPF

- Mantıklı `TabIndex`/tab sırası, görünür keyboard focus ve klavye kısayolları
  sağlanır; işlev yalnızca mouse'a bağlanmaz.
- `AutomationProperties.Name`, `HelpText`, `LabeledBy` ve anlamlı `Content`
  ile UI Automation ağacı doğrulanır; dekoratif görseller erişilebilirlikten
  çıkarılır.
- Tema token'ları ResourceDictionary içinde tutulur. High Contrast ve ölçekli
  yazı test edilir; metin `TextTrimming` ile sessizce kaybolmaz.
- Etkileşimli kontroller için rahat hedef ölçüsü (genellikle en az 44×44 DIP),
  görünür pressed/disabled/error durumları ve sanal listeleme korunur.

### Mobil (Android / iOS / Compose / SwiftUI)

- Android etkileşimli hedefleri en az 48×48 dp; iOS hit region'ları en az
  44×44 pt olmalıdır. Görsel ikon daha küçük olabilir, dokunma alanı olamaz.
- Android `contentDescription`/Compose semantics; iOS `accessibilityLabel`,
  `Traits`, Dynamic Type ve VoiceOver davranışı kontrol edilir.
- Safe area, orientation, büyük yazı, ekran okuyucu, reduced motion ve dark/high
  contrast temaları tasarım kabul kriteridir.
- Loading, offline, empty, validation ve destructive durumlar gerçek cihazda
  anlaşılır geri bildirim verir; gesture tek alternatif değildir.

## 4. Teslimat ve doğrulama kapısı

1. Önce mevcut ekran/akış ve kullanıcı görevi tarif edilir; varsayımlar açıkça
   yazılır.
2. Değişiklikten sonra `node tools/uiux.js <yol>` çalıştırılır; ilgili stack'in
   `ui.js`, `audit.js`, `seo.js`, `dotnet build/test` veya mobil testleri eklenir.
3. FAIL düzeltilmeden tamamlandı denmez. WARN, SKIPPED ve MANUAL satırları
   raporda aynen belirtilir; otomatik araç görsel doğrulama yapılmış gibi
   gösterilmez.
4. Tasarım kararı doğrulanamıyorsa en güvenli varsayım seçilir ve kullanıcıya
   geri dönülebilir bir seçenek sunulur; uydurma ölçüm veya “%100 hatasız” iddiası
   yasaktır.
