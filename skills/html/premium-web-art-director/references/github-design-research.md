# İncelenen GitHub kaynakları

İnceleme tarihi: 2026-10-21. Bu dosya açılıp incelenen kaynakların özgün sentezidir; üçüncü taraf skill'lerin kopyası veya kurulumu değildir. Hareketli branch bağlantıları değişebilir; karar için kullanılan sürüm/commit bulunabiliyorsa proje araştırmasına ekle. Bir kaynağın topluluk tavsiyesini standart veya sonuç garantisi diye sunma.

| Kaynak | İncelenen katkı | Master Suite'e uygulama | Sınır |
|---|---|---|---|
| [Anthropic frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) | Konu ve hedef kitleye dayalı görsel kimlik; tasarım planını koddan önce eleştirme; tipografi ve içerikle karakter kurma | Ürüne özgü brif ve başlangıç örneğiyle karşılaştırma | Tek bir estetik reçeteyi bütün projelere taşımama |
| [Impeccable](https://github.com/pbakaus/impeccable/blob/main/README.md) | Ürün gerçekleriyle görsel yönü ayırma; tasarlama, eleştirme ve son rötuş aşamaları; genel AI arayüz kalıplarını sorgulama | Araştırma belgesi, görsel brif ve ayrı görsel kalite kapısı | Belirli font/renk yasakları proje kuralının üstüne çıkmaz; CLI otomatik kurulmaz |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md) | Ürün türü ve gerçek teknolojiye göre öneri seçme; araştırma sorgusunu tek amaca daraltma; tasarım kararlarını kalıcılaştırma | Mevcut stack'i tespit etme; token sistemi ve kaynaklı kararlar | Harici veri tabanı veya script kurulu değilse çalışmış gibi davranılmaz |
| [UI UX Pro Max quick reference](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/references/quick-reference.md) | Erişilebilirlik, içerik taşması, tepki durumları, görsel boyutları ve performans kontrol alanları | Etkileşim, uzun içerik ve farklı ekran durumlarının birlikte denetlenmesi | Web CSS px ile yerel uygulama pt/dp değerlerini karıştırmama |
| [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) | Semantik kontroller, görünür odak, form etiketleri, URL durumu, yükleme/hata ve hareket azaltma | Kontrol adları ve durumlarını gerçek akışlarla test etme | İngilizce yazım tercihleri Türkçe arayüze mekanik aktarılmaz |
| [OpenAI Playwright interactive](https://github.com/openai/skills/blob/main/skills/.curated/playwright-interactive/SKILL.md) | Görsel QA ile işlevsel QA ayrımı; test envanteri, ilk ekran ve etkileşim sonrası doğrulama | Kullanılabilir tarayıcı aracıyla kaydet, gör, düzelt döngüsü | Kaynağın araç adları bu ortamda mevcut varsayılmaz |
| [Microsoft Playwright visual comparisons](https://github.com/microsoft/playwright/blob/main/docs/src/test-snapshots-js.md) | Ekran karşılaştırma baseline'ı, ortam/font/tarayıcı kaynaklı render farkları | Aynı viewport ve ortamda önce/sonra karşılaştırma; incelemeden baseline güncellememe | Piksel farkı estetik kalite puanı değildir |
| [shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/README.md) | Bileşen kodunu özelleştirerek kendi sistemini oluşturma yaklaşımı | Framework varsayılanlarının üstüne projeye ait bileşen dili | Statik HTML işini gerekçesiz React'e taşıma |
| [Radix Primitives](https://github.com/radix-ui/primitives/blob/main/README.md) | Erişilebilir davranış ile stil katmanını ayırabilen altyapı | Mevcut stack'te uygun yerel kontroller veya erişilebilir primitive davranışları | Kütüphane kullanımı bütün arayüze otomatik erişilebilirlik sağlamaz |
| [Bootstrap](https://github.com/twbs/bootstrap/blob/main/README.md) | Framework altyapısı ve sürüm dallarının ayrılması | Projede kurulu sürümü temel al; framework'ü görsel kimliğin yerine koyma | İnceleme anında main geliştirme dalı 6 serisine ait; 5.3 projesine main örneğiyle yükseltme yapılmaz |

## Birlikte uygulanacak sentez

1. Önce ürünün işi, kullanıcı görevi ve semantik/veri sözleşmesi.
2. Sonra kaynaklı araştırma ve markaya özgü kompozisyon.
3. Mevcut stack'te tek tasarım sistemi; biçim ve davranışı ayrı değerlendirme.
4. Gerçek içerikle uygulama; yapay güven metrikleri ve alakasız stok görsellerle kalite taklidi yapmama.
5. Teknik kontrol + işlevsel kontrol + görüntü üzerinden eleştiri. Birinin geçmesi diğerlerinin yerine geçmez.

Her yeni projede rakip/yerel kimlik araştırması ayrıca yapılır. Bu GitHub kaynakları Osmaniye veya başka bir iş alanına ait pazar araştırması değildir.

## Birleşik uygulama (2026-10-22)

Altı kaynağın tek iş akışına entegrasyonu: [design/SOURCES.md](../../design/SOURCES.md). Günlük işte eski araştırma tablosunu ve yeni modülleri birlikte zorunlu okuma; gereken katkının sahibi olan modülü kullan.
