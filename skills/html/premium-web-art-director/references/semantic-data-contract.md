# Tasarım öncesi semantik HTML, JSON ve metadata sözleşmesi

Bu modülde semantik HTML, içerik/veri JSON modeli, JSON-LD, temel SEO ve Open Graph başlangıçta kullanılır. Mevcut proje varsa eşdeğer yapıyı yeniden üretmek yerine doğrula ve eksiklerini tamamla. Kaynaklı HTML kurallarıyla bu skill'in daha sıkı proje tercihlerini birbirinden ayır.

## Landmark ve içerik modeli

- Sayfa dilini gerçek dil ile `html[lang]` üzerinde tanımla; Türkçe içerikte `tr` kullan.
- Sayfa düzeyinde `header`, isimlendirilmiş `nav`, bir görünür `main`, amaca uygun `section`, bağımsız içerikte `article`, ikincil içerikte `aside`, sayfa sonunda `footer` kur.
- `section` yalnız stil sarmalayıcısı değildir; konulu bölüm için kullan ve uygun başlıkla tanımla. Stil sarmalayıcısında `div` kullanılması geçerlidir.
- Her navigasyona ayırt edici erişilebilir ad ver. Site menüsü için `ul/li/a` kullan; sıradan site menüsünü uygulama `role="menu"` modeline gerekçesiz dönüştürme.
- Sayfanın ilk erişilebilir kontrolü olarak ana içeriğe atlama bağlantısı sun. Yerel HTML semantiği yeterliyse gereksiz ARIA ekleme.

Kaynaklar: [WAI page regions](https://www.w3.org/WAI/tutorials/page-structure/regions/), [WHATWG sections](https://html.spec.whatwg.org/dev/sections.html), [WHATWG main](https://html.spec.whatwg.org/dev/grouping-content.html#the-main-element).

## H1, H2, H3, H4, H5, H6

Bu skill'in varsayılanı sayfanın ana konusunu anlatan tek H1'dir. H2 ana bölüm; H3 onun alt konusu; H4, H5 ve H6 gerektiğinde bir önceki seviyenin alt konusudur. Alt konuya inerken seviye atlama: H2 → H4 yerine H2 → H3 → H4. Üst bölüme dönerken H4 → H2 geçişi doğrudur.

Altı seviyenin hepsini kullanmak zorunlu değildir; içerik derinliği gerektirmiyorsa H5/H6 üretme. Görsel boyutu CSS belirler, başlık seviyesini konu ilişkisi belirler. Boş/dekoratif başlık, başlık içine başka başlık, atlanmış seviyeyi gizleyen CSS veya `span/strong` ile başlık taklidi kullanma. Başlık ağacını DOM sırasından çıkararak kontrol et.

Kaynak: [W3C WAI headings](https://www.w3.org/WAI/tutorials/page-structure/headings/).

## span, strong ve metin semantiği

`span` genel bir satır içi gruplamadır; tek başına başlık, önem veya kontrol anlamı taşımaz. Stil, dil veya kısa metin parçası için kullan. Metne yüksek önem/ciddiyet/aciliyet katılması gerektiğinde `strong`; vurgu için `em` uygundur. Yalnız kalın görünüm isteniyorsa CSS kullan. Bu etiketler H1–H6 ağacına yeni bir seviye eklemez. İçlerine uygunsuz blok yapısı koyma.

Eylem için `button`, başka konuma gitmek için `a[href]` kullan. Etkileşimli `span/div` ile yerel klavye ve form davranışını yeniden icat etme. Link içinde link veya buton içinde başka etkileşimli kontrol kurma.

Kaynak: [WHATWG text-level semantics](https://html.spec.whatwg.org/dev/text-level-semantics.html).

## ul, ol, li ve diğer veri yapıları

Sırasız grupta `ul`, sıra anlamlıysa `ol`, öğelerde `li` kullan. Proje HTML'inde bu listelerin doğrudan içerik öğeleri `li` olsun; teknik script-supporting içerik istisnasını sıradan içerik sarmalamak için kullanma. İç içe liste ilgili `li` içinde yer alır; iki `li` arasına bağımsız alt `ul` bırakma. `li` öğesini uygun liste ebeveyni olmadan kullanma.

Tanım/özellik çiftlerinde `dl/dt/dd`, paragrafta `p`, gerçekten tablosal veride `table`, açıklayıcı `caption` ve ilişkili `th` başlıkları kullan. Görsel yerleşim için tablo kurma. Liste işaretleri kaldırıldığında gerekli ekran okuyucu davranışını test et; proje kuralı istiyorsa `role="list"` koru.

Kaynak: [WHATWG grouping content](https://html.spec.whatwg.org/dev/grouping-content.html).

## JSON veri modeli: başlangıçta kullanılacak

Veri modelinde sayfa kimliği, dil, URL, başlık, açıklama, navigasyon ve tekrarlanan içeriklerin ilişkisini tanımla. Mevcut API/CMS/model varsa aynı verinin ikinci kaynağını oluşturma; bu modelin HTML ve metadata alanlarına eşlemesini belgele. Statik HTML'de ayrı içerik JSON'u veya build-time model kullanılabilir; JSON zorunluluğu gereksiz istemci fetch'i ya da SPA gerektirmez.

JSON Schema, modelin tür/alan doğrulama sözleşmesidir; JSON-LD ise varlıkların anlamını açıklar. Ayrı amaçlara hizmet ederler. Modeli gerçek tüketicisine bağla veya statik üretim eşlemesini açıkça kaydet; kullanılmayan dekoratif bir `.json` dosyası ekleyerek şartı geçmiş sayma.

JSON parse'ını doğrula. HTML, head metadata ve JSON-LD'deki başlık, URL, görsel ve kimlik değerleri aynı gerçek kaynağa dayanmalı. Script içine JSON gömerken güvenli serializer kullan; kullanıcı içeriğindeki `<` işaretini `\u003c` olarak kaçırarak `</script>` ile kırılmayı engelle. JSON'u string birleştirmeyle üretme.

## JSON-LD: başlangıçta kullanılacak

`script[type="application/ld+json"]` içinde geçerli JSON ve `@context: https://schema.org` kullan. `@type` sayfanın konusuna uysun. Paylaşılan varlıkları tutarlı `@id` ile bağla; gerektiğinde `@graph` kullan. Head/body içinde geçerli yerleşim yapılabilir; proje footer istiyorsa footer'a yerleştir.

| Sayfa | Uygun başlangıç türü |
|---|---|
| Ana sayfa | `WebSite`, `WebPage`; gerçek yayıncı varsa `Organization` |
| Liste/kategori | `CollectionPage`; gerçek öğe listesi için `ItemList` |
| İç sayfa yolu | Gerçek görünür yolla uyumlu `BreadcrumbList` |
| Haber | İçeriğe uygun `Article` veya `NewsArticle` |
| İşletme | Gerçek işletmeye uygun `LocalBusiness` alt türü |
| Etkinlik / iş ilanı / ürün | İçeriğe uygun `Event`, `JobPosting`, `Product` |

Bu türler koşulludur; bütün türleri her sayfaya doldurma. Gerçek ve görünür içerikle JSON-LD tutarlı olsun. Gerekli bilgi eksikse bulabildiğin kaynağı kontrol et, eksikliği raporla. Parse başarısı schema uygunluğu veya Google zengin sonuç garantisi değildir; uygun doğrulayıcıyla ayrıca denetle.

Kaynaklar: [Schema.org WebPage](https://schema.org/WebPage), [Schema.org ItemList](https://schema.org/ItemList), [Google structured data policies](https://developers.google.com/search/docs/appearance/structured-data/sd-policies).

## Head ve Open Graph: başlangıçta kullanılacak

Her sayfada `charset`, yakınlaştırmayı engellemeyen `viewport`, sayfaya özgü `title`, doğru `description` ve doğrulanmış canonical URL kullan. Robots değeri yayın ortamının indeksleme amacına uygun olsun; özel/admin sayfasını otomatik `index,follow` yapma. Çok dilli sayfa varsa gerçek karşılıkları için `hreflang` kur.

Open Graph temel dört alanı `property` niteliğiyle head'e ekle: `og:title`, `og:type`, `og:image`, `og:url`. Bu skill ayrıca açıklama, site adı, locale ve görsel alternatif metnini ister. Görselin gerçek türü/boyutu biliniyorsa `og:image:type`, `og:image:width`, `og:image:height` ekle. URL'ler mutlak, canonical ile tutarlı ve sosyal botların erişebileceği yapıda olsun. Makalede uygun `article:*` alanlarını gerçek veriye göre ekle. 1200×630 yaygın paylaşım görseli tercihidir, Open Graph protokolünün zorunlu tek boyutu değildir.

Kaynak: [Open Graph protocol](https://ogp.me/).

X/Twitter kart desteği hedefleniyorsa `name="twitter:card"`, `twitter:title`, `twitter:description`, `twitter:image`, `twitter:image:alt` alanlarını kur. `summary_large_image` gerçek uygun görselle eşleşsin. Platforma özgü zorunlu alanları o platformun güncel resmi belgesinden doğrula.

## Kontrol listesi

- Head alanları tekil, doğru ve sayfaya özgü mü? Canonical, OG URL ve JSON-LD URL aynı sayfayı mı anlatıyor?
- OG görseli gerçekten var mı; MIME/boyut bilgisi gerçek dosyayla eşleşiyor mu?
- H1–H6 ağacı anlamlı mı; boş başlık, hatalı iniş veya stil için seviye değişimi var mı?
- Landmark, iç içe liste, span/strong ve etkileşimli kontrol ebeveynleri doğru mu?
- Formlarda gerçek label, hata ilişkisi, input türü ve uygun autocomplete var mı?
- Görsellerde amaca uygun alt, boyutlar ve yükleme önceliği var mı?
- JSON ve bütün JSON-LD blokları parse oluyor mu; veri modeli gerçekten kullanılıyor mu?
- Render edilmiş DOM, klavye sırası ve mobil/uzun içerik durumları incelendi mi?

Kaynakların teknik kurallarıyla tasarım beğenisini ayır. Otomatik kontrol aracının desteklemediği bir standardı kontrol etmiş gibi raporlama.

Zorunlu kapı: [design/slop-gates.md](../../design/slop-gates.md)
