# `master-suite` Tasarım Becerisi İçin 150 Canlı Doğrulanmış GitHub Kaynağı + 20 Görsel Referans Portalı

> **Doğrulama Tarihi:** `2026-12-24T18:27:51` · **Yöntem:** 263 canlı aday arasından seçilen 150 net-yeni GitHub reposu ve 4 referans repo canlı `gh api` (GitHub REST API) üzerinden doğrulanmıştır. Arşivlenmiş (`archived`), çatal (`fork`) veya açıklamasız tek bir repo dahil edilmemiştir.

## 1. Referans 4 Repo (Canlı Metrikler) & `master-suite` Mevcut Durum Analizi

### 1.1 Örnek Gösterilen 4 Referans Repo (150'lik Listeden Hariç Tutuldu)

| Repo | Yıldız | Dil | Lisans | Son Güncelleme | Temel Yaklaşım |
|---|---:|---|---|---|---|
| [nexu-io/open-design](https://github.com/nexu-io/open-design) | 113.392 | TypeScript | Apache-2.0 | 2026-12-24 | Yerel-öncelikli, işbirlikçi AI tasarım ajanı çalışma alanı; hareket, prototip, web sitesi, dashboard ve sunum üretimi. |
| [OpenCoworkAI/open-codesign](https://github.com/OpenCoworkAI/open-codesign) | 8.378 | TypeScript | MIT | 2026-12-24 | Açık kaynak Claude Design alternatifi; BYOK, yerel-öncelikli, çoklu model, prompt → prototip/slayt/PDF akışı. |
| [zernonia/vue0](https://github.com/zernonia/vue0) | 820 | Vue | MIT | 2026-04-23 | Vue ekosistemi için açık kaynak `v0.dev` alternatifi; bileşen ve sayfa üretimi. |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 169.441 | Python | MIT | 2026-12-24 | Çoklu platform için aranabilir tasarım veritabanı ve UI/UX kuralları sunan AI becerisi (`master-suite`'te 9 CSV tablosu zaten entegre). |

### 1.2 `master-suite` Mevcut Tasarım Altyapısı ve Boşluk Analizi

Yerel `master-suite` eklentisinin doğrudan incelenmesiyle doğrulanan mevcut bileşenler:
- **Aranabilir Yerel Veri Setleri (`skills/code/html/design/data/`):** `ui-ux-pro-max-skill` kaynaklı 9 CSV (`styles.csv` 149 KB, `products.csv` 76 KB, `typography.csv` 50 KB, `colors.csv` 38 KB, `ux-guidelines.csv` 28 KB, `landing.csv` 25 KB, `charts.csv` 23 KB, `motion.csv` 15 KB, `app-interface.csv` 11 KB) ve yerel arama adaptörü (`tools/design.js`).
- **Kilitli Sistem & Denetim Araçları:** `skills/design/hallmark/references/design-md.md` (`tokens.css` → `design.md` kilitleme), `tools/ui.js` (Bootstrap 5 yapısal lint + kural içi WCAG renk kontrastı + içerik klişe kontrolü) ve `tools/uiux.js` (çapraz platform statik a11y/etiket kapısı).
- **`schema/design-system.json` İçinde Halihazırda Kısmen Sentezlenmiş 11 Kaynak** *(150'lik yeni listede tekrar harcanmaması için burada ayrı listelenmiştir)*:

| Mevcut Kaynak | `master-suite` İçindeki Durumu |
|---|---|
| `nextlevelbuilder/ui-ux-pro-max-skill` | 9 CSV veri seti (`styles`, `colors`, `typography`, `products`, `ux-guidelines`, `landing`, `charts`, `app-interface`, `motion`) + yerel Node arama adaptörü (`tools/design.js`). |
| `pbakaus/impeccable` | Ürün/tasarım ayrımı ve eleştiri/cila yaklaşımı sentezlendi; üst akış Rust motoru ve hook'lar kurulu değil. |
| `Leonxlnx/taste-skill` | Konu odaklı yönelim ve tarayıcı bak/düzelt döngüsü sentezlendi. |
| `vercel-labs/agent-skills` | Web tasarım rehberi inceleme alanları ve koşullu React performans notları sentezlendi. |
| `ibelick/ui-skills` | Erişilebilir primitif önceliği ve hedefli a11y/motion incelemesi sentezlendi. |
| `anthropics/skills (frontend-design)` | Brief'e özel kimlik, bilinçli tipografi ve üretim öncesi eleştiri ilkeleri sentezlendi. |
| `Nutlope/hallmark` | Anti-AI-slop ilkeleri (`slop-gates.md`) ve `design-md.md` kilitli sistem kavramı sentezlendi. |
| `heydamir/unslop` | Yapay zekâ klişelerini eleme ilkeleri `slop-gates.md` içine sentezlendi. |
| `meta/astryx` | Sentez referansı eklendi; üst akış bileşen/token kodu dahil edilmedi. |
| `lucasmarkes/hairline` | Sentez referansı eklendi; üst akış izometrik DOM bileşeni dahil edilmedi. |
| `21st-dev/magic-mcp` | Yalnız kural sentezi yapıldı; canlı 21st.dev MCP sunucusu kurulu değil. |

> [!IMPORTANT]
> **Neden Gelişmiş Bir `elements` Yapısı Kritik Fark Yaratır?**
> `master-suite` şu an yalnızca **metin/CSV kuralları** (`ne yap / ne yapma`) taşıyor; elinde tekrar kullanılabilir, test edilmiş, çoklu estetik varyasyonlu **1. sınıf HTML/CSS/Bootstrap 5 + saf JS element, kart (card), bento, hero, fiyatlandırma, tablo, form, modal, mikro-etkileşim kayıt defteri (registry)** bulunmuyor. Bu eksiklik nedeniyle ajan her yeni sayfada sıfırdan standart kartlar ve benzer düzenler üretiyor. Aşağıdaki 150 net-yeni GitHub kaynağı ve 20 görsel portal, özellikle **standart dışı 1. sınıf HTML element/kart/blok kütüphanesi**, **canlı görsel düzenleme + önizleme**, **gerçek marka `DESIGN.md` havuzu**, **DTCG token motoru** ve **APCA/WCAG + Playwright görsel doğrulama** boşluklarını kapatmak için seçilmiştir.

### 1.3 Kategori Dağılım Özeti (Toplam 150 Net-Yeni Repo)

| # | Kategori | Repo Sayısı |
|---:|---|---:|
| 1 | AI Tasarım Çalışma Alanları, Canvas & v0 / Claude Design Alternatifleri | 12 |
| 2 | AI Ajan UI/UX Becerileri (SKILL.md), DESIGN.md Sistemleri & Anti-AI-Slop Tasarım Zekâsı | 14 |
| 3 | Görsel Kod Editörleri, Screenshot/Figma-to-Code & Tasarım MCP Sunucuları | 14 |
| 4 | 1. Sınıf UI Elementleri, Kartlar (Cards), Bento/Hero Blokları & Animasyonlu Bileşenler | 24 |
| 5 | Bileşen Kayıt Defterleri (shadcn Ekosistemi), Headless UI & Etkileşim Primitifleri | 18 |
| 6 | Kurumsal Tasarım Sistemleri & Referans UI Kitleri | 15 |
| 7 | Açık Kaynak Şablonlar: Dashboard, SaaS, Landing & Gerçek Ürün Referansları | 13 |
| 8 | Tasarım Token Motorları, CSS Mimari / Tema / Renk / Tipografi Sistemleri | 14 |
| 9 | Erişilebilirlik (a11y), Kontrast (APCA/WCAG) & Görsel Denetim Araçları | 10 |
| 10 | İkon, Hareket (Motion), 3D, Veri Görselleştirme, Diyagram & Sayfa Oluşturucular | 16 |
| **Toplam** | **10 Kategori (Benzersiz, Canlı Doğrulanmış, Net-Yeni)** | **150** |

## 2. 10 Kategoride 150 Seçilmiş GitHub Kaynağı

### 2.1 AI Tasarım Çalışma Alanları, Canvas & v0 / Claude Design Alternatifleri (12 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 1 | [onlook-dev/onlook](https://github.com/onlook-dev/onlook) | 28.614 | TypeScript | Apache-2.0 | 2026-12-24 | Tasarımcılar için açık kaynak AI-öncelikli görsel tasarım/kod aracı; canlı arayüzü doğrudan stilize etme ve kaynak koda geri yazma modeli sunar. |
| 2 | [penpot/penpot](https://github.com/penpot/penpot) | 63.736 | Clojure | MPL-2.0 | 2026-12-24 | Ürün ekipleri için açık kaynaklı tasarım ve prototipleme platformu; SVG/CSS tabanlı açık dosya formatıyla tasarımdan HTML/CSS akışına güçlü referans sağlar. |
| 3 | [dyad-sh/dyad](https://github.com/dyad-sh/dyad) | 22.690 | TypeScript | Other | 2026-12-24 | Yerel çalışan açık kaynak AI uygulama oluşturucu (v0/Lovable/Bolt alternatifi); canlı önizleme ve hızlı UI iterasyon mimarisi için doğrudan örnek sunar. |
| 4 | [abi/screenshot-to-code](https://github.com/abi/screenshot-to-code) | 81.928 | Python | MIT | 2026-11-15 | Ekran görüntüsünü temiz HTML/Tailwind/React/Vue koduna çeviren araç; görsel referanstan 1. sınıf HTML üretim hattı kurmak için temel referanstır. |
| 5 | [wandb/openui](https://github.com/wandb/openui) | 23.085 | TypeScript | Apache-2.0 | 2026-11-05 | Doğal dil tanımından canlı render edilen UI üreten açık kaynak proje; anlık önizleme ve bileşen iterasyonu akışına ilham verir. |
| 6 | [jangtrinh/design-os-studio](https://github.com/jangtrinh/design-os-studio) | 184 | Rust | Other | 2026-12-17 | Rust ile geliştirilmiş GPU hızlandırmalı yerel arayüz tasarım aracı; `.fig` dosyalarını açıp kaydeder ve üzerinde kodlama ajanı çalıştırır. |
| 7 | [paper-design/shaders](https://github.com/paper-design/shaders) | 4.276 | TypeScript | Apache-2.0 | 2026-12-18 | Bağımlılıksız canvas shader kütüphanesi; standart düz arka planları kırıp 1. sınıf atmosferik hero ve kart zeminleri üretmeyi sağlar. |
| 8 | [CopilotKit/CopilotKit](https://github.com/CopilotKit/CopilotKit) | 39.400 | TypeScript | MIT | 2026-12-23 | AI ajanları ve üretken UI (Generative UI) için frontend yığını ve AG-UI protokolü; dinamik ajan arayüzü kalıpları kazandırır. |
| 9 | [tldraw/tldraw](https://github.com/tldraw/tldraw) | 51.955 | TypeScript | Other | 2026-12-23 | Sonsuz tuval (infinite canvas) uygulamaları kurmak için SDK; görsel tasarım panosu, bileşen karşılaştırma ve işaretleme tuvali fikri verir. |
| 10 | [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | 138.011 | TypeScript | MIT | 2026-12-23 | El çizimi tarzında diyagram ve wireframe tahtası; hızlı düşük-sadakatli sayfa yerleşim eskizleri için referans oluşturur. |
| 11 | [stagewise-io/stagewise](https://github.com/stagewise-io/stagewise) | 6.840 | TypeScript | AGPL-3.0 | 2026-12-17 | Açık kaynak ajan odaklı IDE; canlı uygulama önizlemesi üzerinde ajan orkestrasyonu ve görsel geri bildirim akışı sunar. |
| 12 | [assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) | 13.757 | TypeScript | MIT | 2026-12-24 | AI sohbet ve ajan arayüzleri için TypeScript/React kütüphanesi; streaming, araç çağrısı ve yanıt kartı standartlarını belirler. |

### 2.2 AI Ajan UI/UX Becerileri (SKILL.md), DESIGN.md Sistemleri & Anti-AI-Slop Tasarım Zekâsı (14 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 13 | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 145.585 | Çoklu / Belirsiz | MIT | 2026-12-21 | Popüler marka tasarım sistemlerinden analiz edilmiş `DESIGN.md` koleksiyonu; `master-suite`'in marka bazlı stil havuzunu hızla zenginleştirir. |
| 14 | [VoltAgent/official-design-md](https://github.com/VoltAgent/official-design-md) | 549 | Çoklu / Belirsiz | MIT | 2026-12-21 | Şirketlerin bizzat yayımladığı birinci taraf `DESIGN.md` dosyaları; AI ajanlarının tutarlı tasarım dili okuması için resmi format referansıdır. |
| 15 | [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills) | 18.906 | TypeScript | Apache-2.0 | 2026-12-22 | Stitch MCP sunucusuyla çalışan açık standart Agent Skills kütüphanesi; ekran üretimi ve tasarım sistemi çıkarma iş akışları içerir. |
| 16 | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 67.877 | Markdown | MIT | 2026-12-17 | Tasarımcılar ve arayüz mühendisleri için hazırlanmış skill koleksiyonu; mikro-etkileşim, animasyon ve detay işçiliği kuralları sunar. |
| 17 | [plugin87/ux-ui-agent-skills](https://github.com/plugin87/ux-ui-agent-skills) | 3.348 | JavaScript | MIT | 2026-12-24 | DTCG tokenları, WCAG 2.2 AA/AAA kuralları ve 2.144 tasarım becerisi barındıran çoklu-ajan UI/UX skill havuzu. |
| 18 | [Dammyjay93/interface-design](https://github.com/Dammyjay93/interface-design) | 6.248 | Shell | MIT | 2026-06-20 | Tutarlı UI işçiliği, tasarım hafızası ve kural denetimi sunan tasarım mühendisliği becerisi; tekrarlayan görsel sapmaları önler. |
| 19 | [kwakseongjae/oh-my-design](https://github.com/kwakseongjae/oh-my-design) | 683 | JavaScript | MIT | 2026-12-21 | Tek komutla 500+ kalite puanlı şirket `DESIGN.md` referansı ve tasarım becerisi kuran araç; tekdüze şablon görünümünü kırmak için zengindir. |
| 20 | [Railly/tinte](https://github.com/Railly/tinte) | 641 | TypeScript | MIT | 2026-11-17 | Tasarım sistemini bir Agent Plugin'ine derler; herhangi bir referanstan kimlik çıkarıp `SKILL.md` + `tokens.css` üretir. |
| 21 | [bergside/design-md-chrome](https://github.com/bergside/design-md-chrome) | 3.290 | JavaScript | MIT | 2026-05-25 | Herhangi bir web sitesinin stillerini çıkarıp AI ajanları için `DESIGN.md` ve tasarım becerisi üreten Chrome eklentisi. |
| 22 | [bergside/design-md-figma](https://github.com/bergside/design-md-figma) | 163 | TypeScript | MIT | 2026-05-25 | Figma yerel stil rehberlerini okuyup AI araçları için `DESIGN.md` ve `SKILL.md` dosyalarına dönüştüren eklenti. |
| 23 | [mocasus/unprompted](https://github.com/mocasus/unprompted) | 744 | JavaScript | MIT | 2026-12-05 | 7 WCAG denetimli arketip ile AI kodlama ajanları için sanat yönelimli web tasarım motoru ve anti-slop filtresi. |
| 24 | [wzc520pyfm/open-intelligent-ui](https://github.com/wzc520pyfm/open-intelligent-ui) | 1.430 | TypeScript | MIT | 2026-12-23 | Sabit bileşen kataloğuna bağımlı kalmadan UI SDK ve `DESIGN.md` üzerinden sayfa oluşturan üretken arayüz yaklaşımı. |
| 25 | [uxKero/anydesign](https://github.com/uxKero/anydesign) | 273 | Python | MIT | 2026-09-15 | Görselleri, web sitelerini ve Figma dosyalarını analiz ederek token sistemiyle yapılandırılmış `design.md` üreten beceri. |
| 26 | [Moddingflow/better-design](https://github.com/Moddingflow/better-design) | 133 | JavaScript | MIT | 2026-10-27 | AI kodlama ajanları için sanat yönetimi, `DESIGN.md` ve tasarım tokenlarını birleştiren UI/UX frontend tasarım becerisi. |

### 2.3 Görsel Kod Editörleri, Screenshot/Figma-to-Code & Tasarım MCP Sunucuları (14 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 27 | [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) | 64.511 | TypeScript | BSD-3-Clause | 2026-12-24 | Kodlama ajanlarına doğrudan Chrome DevTools erişimi veren MCP sunucusu; canlı DOM, stil, kontrast ve performans ölçümü sağlar. |
| 28 | [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | 41.414 | TypeScript | Apache-2.0 | 2026-12-23 | Resmi Playwright MCP sunucusu; üretilen HTML tasarımlarını gerçek tarayıcıda açıp ekran görüntüsü ve etkileşim doğrulaması yapar. |
| 29 | [GLips/Figma-Context-MCP](https://github.com/GLips/Figma-Context-MCP) | 16.483 | TypeScript | MIT | 2026-12-20 | Figma yerleşim ve katman verilerini AI kodlama ajanlarına aktaran popüler MCP sunucusu; tasarımdan piksel-uyumlu HTML/CSS üretimini kolaylaştırır. |
| 30 | [BuilderIO/mitosis](https://github.com/BuilderIO/mitosis) | 14.501 | TypeScript | MIT | 2026-12-17 | Tek kez yazılan bileşeni React, Vue, Qwik, Solid, Angular, Svelte ve HTML hedeflerine derleyen sistem; `master-suite` çoklu-yığın element üretimine ilham verir. |
| 31 | [firecrawl/firecrawl-mcp-server](https://github.com/firecrawl/firecrawl-mcp-server) | 8.135 | JavaScript | MIT | 2026-12-24 | Web sayfalarını tarayıp yapısal bağlam çıkaran resmi MCP sunucusu; canlı referans sitelerin içerik ve yapı analizinde kullanılır. |
| 32 | [grab/cursor-talk-to-figma-mcp](https://github.com/grab/cursor-talk-to-figma-mcp) | 7.180 | JavaScript | MIT | 2026-07-26 | AI ajanları ile Figma arasında çift yönlü MCP köprüsü; ajanların Figma tuvalini okumasına ve düzenlemesine olanak tanır. |
| 33 | [executeautomation/mcp-playwright](https://github.com/executeautomation/mcp-playwright) | 5.684 | TypeScript | MIT | 2025-12-13 | Tarayıcı ve API otomasyonu sunan Playwright MCP sunucusu; çoklu görünüm genişliğinde (mobil/masaüstü) görsel testleri otomatikleştirir. |
| 34 | [Manavarya09/design-extract](https://github.com/Manavarya09/design-extract) | 5.400 | JavaScript | MIT | 2026-12-09 | Tek komutla herhangi bir web sitesinin DTCG tokenlarını (primitif/semantik/bileşik) çıkaran CLI ve MCP sunucusu. |
| 35 | [dembrandt/dembrandt](https://github.com/dembrandt/dembrandt) | 4.350 | TypeScript | MIT | 2026-12-20 | Tek komutla bir web sitesinden `DESIGN.md`, tasarım tokenları, `shadcn/ui` ve Tailwind teması çıkaran CLI ve MCP aracı. |
| 36 | [BuilderIO/figma-html](https://github.com/BuilderIO/figma-html) | 3.730 | TypeScript | MIT | 2025-08-19 | Herhangi bir web sayfasını düzenlenebilir Figma tasarımlarına dönüştüren araç; HTML ↔ Figma çift yönlü iş akışına referans olur. |
| 37 | [southleft/figma-console-mcp](https://github.com/southleft/figma-console-mcp) | 3.664 | TypeScript | MIT | 2026-12-23 | Tasarım sistemini API gibi açan Figma Console MCP sunucusu; çıkarma, oluşturma ve görsel hata ayıklama yetenekleri verir. |
| 38 | [Jpisnice/shadcn-ui-mcp-server](https://github.com/Jpisnice/shadcn-ui-mcp-server) | 3.133 | TypeScript | MIT | 2026-10-03 | LLM'lere bileşen yapısı, kullanım ve kurulum bağlamı sağlayan `shadcn/ui` MCP sunucusu; `master-suite` element kataloğu MCP tasarımına örnektir. |
| 39 | [awdr74100/figwright](https://github.com/awdr74100/figwright) | 1.811 | TypeScript | MIT | 2026-12-24 | Ücretsiz çift yönlü Figma MCP sunucusu; tasarımları framework-farkındalıklı koda çevirir ve kodu Figma tuvaline geri iter. |
| 40 | [marvkr/better-design](https://github.com/marvkr/better-design) | 639 | TypeScript | MIT | 2026-12-09 | Tasarım tokenları ve UI ilkeleriyle birlikte gelen açık kaynak tasarım MCP sunucusu ve `shadcn/ui` bileşen kayıt defteri. |

### 2.4 1. Sınıf UI Elementleri, Kartlar (Cards), Bento/Hero Blokları & Animasyonlu Bileşenler (24 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 41 | [animate-css/animate.css](https://github.com/animate-css/animate.css) | 83.169 | CSS | Other | 2024-07-29 | Çapraz tarayıcı uyumlu saf CSS animasyon kütüphanesi; sıfır JS ile HTML elementlerine giriş, vurgu ve geçiş hareketleri ekler. |
| 42 | [DavidHDev/react-bits](https://github.com/DavidHDev/react-bits) | 54.986 | JavaScript | Other | 2026-12-24 | Sıradışı ve göz alıcı arayüzler için en geniş açık kaynak animasyonlu, etkileşimli kart, metin, arka plan ve element koleksiyonu. |
| 43 | [nolimits4web/swiper](https://github.com/nolimits4web/swiper) | 41.932 | TypeScript | MIT | 2026-12-02 | Donanım hızlandırmalı geçişlere sahip modern dokunmatik slider/carousel; hero vitrinleri ve kart kaydırıcıları için endüstri standardıdır. |
| 44 | [IanLunn/Hover](https://github.com/IanLunn/Hover) | 29.415 | SCSS | Other | 2023-10-28 | Bağlantı, buton, kart, logo ve görsellere kolayca uygulanabilen saf CSS3 hover efektleri koleksiyonu. |
| 45 | [michalsnik/aos](https://github.com/michalsnik/aos) | 28.052 | JavaScript | MIT | 2024-03-26 | Kaydırma (scroll) sırasında HTML elementlerini zarifçe canlandıran hafif kütüphane; açılış ve vitrin sayfalarına derinlik katar. |
| 46 | [magicuidesign/magicui](https://github.com/magicuidesign/magicui) | 24.484 | MDX | MIT | 2026-12-23 | Tasarım mühendisleri için kopyala-yapıştır hazır bento grid, ışıklı kart, marquee ve animasyonlu landing bileşenleri. |
| 47 | [uiverse-io/galaxy](https://github.com/uiverse-io/galaxy) | 15.742 | HTML | MIT | 2024-09-02 | Topluluk yapımı binlerce saf HTML+CSS ve Tailwind buton, kart, anahtar (toggle), loader ve form elementi içeren dev açık kaynak kütüphane. |
| 48 | [markmead/hyperui](https://github.com/markmead/hyperui) | 12.296 | TypeScript | MIT | 2026-12-23 | Saf HTML + Tailwind CSS v4 ile yazılmış hazır kartlar, hero alanları, fiyatlandırma tabloları, navigasyon ve e-ticaret bileşenleri. |
| 49 | [cosscom/ui](https://github.com/cosscom/ui) | 11.378 | TypeScript | MIT | 2026-12-04 | Cal.com'un resmi açık kaynak tasarım sistemi; rafine tipografi, temiz kart hiyerarşisi ve üretim kalitesinde elementler sunar. |
| 50 | [pqoqubbw/icons](https://github.com/pqoqubbw/icons) | 8.424 | TypeScript | MIT | 2026-12-14 | Hover ve etkileşimde canlanan mikro-animasyonlu SVG ikon koleksiyonu; standart statik ikonların yerine 1. sınıf detay kazandırır. |
| 51 | [nolly-studio/cult-ui](https://github.com/nolly-studio/cult-ui) | 8.213 | TypeScript | MIT | 2026-10-29 | 150+ animasyonlu bileşen, özel kart düzeni, genişleyen galeri ve etkileşimli blok sunan açık kaynak tasarım mühendisliği kütüphanesi. |
| 52 | [ibelick/motion-primitives](https://github.com/ibelick/motion-primitives) | 7.332 | TypeScript | MIT | 2026-09-28 | Özelleştirilebilir, akıcı mikro-etkileşimler ve animasyonlu arayüz blokları için hafif açık kaynak UI kiti. |
| 53 | [imskyleen/animate-ui](https://github.com/imskyleen/animate-ui) | 5.553 | TypeScript | Other | 2026-12-21 | Tam animasyonlu, açık kaynak bileşen dağıtımı; etkileşimli buton, kart, sekme ve geçiş elementleri sağlar. |
| 54 | [unovue/inspira-ui](https://github.com/unovue/inspira-ui) | 5.155 | Vue | MIT | 2026-11-27 | Vue ve Nuxt projeleri için yüksek estetikli animasyonlu kartlar, 3D efektler ve vitrin bileşenleri koleksiyonu. |
| 55 | [shadcnblocks/kibo](https://github.com/shadcnblocks/kibo) | 4.014 | TypeScript | MIT | 2026-05-04 | Birleştirilebilir, erişilebilir ve genişletilebilir özel bileşen kayıt defteri; karmaşık uygulama elementleri için temiz mimari sunar. |
| 56 | [tremorlabs/tremor](https://github.com/tremorlabs/tremor) | 3.799 | TypeScript | Apache-2.0 | 2025-10-10 | Modern web ve dashboard uygulamaları için kopyala-yapıştır KPI kartları, özet bloklar ve veri bileşenleri. |
| 57 | [kokonut-labs/kokonutui](https://github.com/kokonut-labs/kokonutui) | 2.525 | TypeScript | MIT | 2026-12-24 | 200+ modern UI ve AI bileşeni; kartlar, aksiyon butonları, etkileşimli araç çubukları ve yapay zekâ girdi blokları içerir. |
| 58 | [tailark/blocks](https://github.com/tailark/blocks) | 2.365 | TypeScript | MIT | 2026-07-29 | Yüksek kaliteli pazarlama, hero, özellik kartları, referans ve CTA sayfa blokları koleksiyonu; açılış sayfalarını standart görünümden kurtarır. |
| 59 | [bklit/bklit-ui](https://github.com/bklit/bklit-ui) | 2.290 | TypeScript | MIT | 2026-12-24 | Temiz ve modern estetiğe sahip açık kaynak grafik/analitik bileşen kütüphanesi; dashboard kartları için rafine görselleştirme sunar. |
| 60 | [sadmann7/diceui](https://github.com/sadmann7/diceui) | 2.147 | TypeScript | MIT | 2026-12-24 | Erişilebilir, kopyala-yapıştır hazır ve özelleştirilebilir etkileşimli form, seçim ve veri bileşenleri. |
| 61 | [karthikmudunuri/eldoraui](https://github.com/karthikmudunuri/eldoraui) | 1.977 | TypeScript | MIT | 2026-09-26 | Web uygulamalarına kopyalanabilen yeniden kullanılabilir animasyonlu kart, metin efekti ve vitrin bileşenleri koleksiyonu. |
| 62 | [jakobhoeg/shadcn-chat](https://github.com/jakobhoeg/shadcn-chat) | 1.620 | TypeScript | MIT | 2025-08-12 | Özelleştirilebilir sohbet ve AI mesajlaşma kartı bileşenleri; modern konuşma arayüzleri için hazır bloklar sağlar. |
| 63 | [educlopez/smoothui](https://github.com/educlopez/smoothui) | 1.165 | TypeScript | MIT | 2026-12-21 | Akıcı animasyonlarla tasarlanmış modern UI kartları, butonlar ve etkileşimli mikro-elementler koleksiyonu. |
| 64 | [subhadeeproy3902/mvpblocks](https://github.com/subhadeeproy3902/mvpblocks) | 834 | TypeScript | BSD-3-Clause | 2026-10-08 | Kurulum gerektirmeden kopyalanıp özelleştirilebilen açık kaynak sayfa blokları, kartlar ve hızlı arayüz şablonları. |

### 2.5 Bileşen Kayıt Defterleri (shadcn Ekosistemi), Headless UI & Etkileşim Primitifleri (18 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 65 | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | 131.505 | TypeScript | MIT | 2026-12-24 | Kodu doğrudan projeye kopyalanan, erişilebilir ve birleştirilebilir bileşen kayıt defteri standardı; `master-suite` elements mimarisi için ana örnektir. |
| 66 | [radix-ui/primitives](https://github.com/radix-ui/primitives) | 19.868 | TypeScript | MIT | 2026-12-24 | Yüksek kaliteli, tam erişilebilir (WAI-ARIA) stilsiz UI primitifleri; modal, dropdown, sekme ve popover etkileşim standardını belirler. |
| 67 | [mui/base-ui](https://github.com/mui/base-ui) | 11.721 | TypeScript | MIT | 2026-12-24 | Radix ve Floating UI yaratıcılarından stilsiz, erişilebilir web bileşeni ve tasarım sistemi primitifleri. |
| 68 | [tailwindlabs/headlessui](https://github.com/tailwindlabs/headlessui) | 28.874 | TypeScript | MIT | 2026-04-13 | Tailwind CSS ile kusursuz çalışan, tamamen stilsiz ve klavye-erişilebilir temel etkileşim bileşenleri. |
| 69 | [chakra-ui/ark](https://github.com/chakra-ui/ark) | 5.528 | TypeScript | MIT | 2026-12-22 | React, Vue, Solid ve Svelte'te çalışan stilsiz, durum makinesi tabanlı erişilebilir UI primitifleri. |
| 70 | [ariakit/ariakit](https://github.com/ariakit/ariakit) | 8.691 | TypeScript | Belirtilmemiş | 2026-12-24 | Erişilebilir bileşenler, klavye yönetimi ve gerçek kullanım örnekleri içeren modern web araç seti. |
| 71 | [floating-ui/floating-ui](https://github.com/floating-ui/floating-ui) | 33.044 | TypeScript | MIT | 2026-12-18 | Tooltip, popover, dropdown ve açılır menülerin kusursuz konumlandırılması için framework-bağımsız JS motoru. |
| 72 | [TanStack/table](https://github.com/TanStack/table) | 28.806 | TypeScript | MIT | 2026-12-24 | HTML/JS/TS/React/Vue/Svelte için sıralama, filtreleme, gruplama ve sayfalama destekli headless veri tablosu motoru. |
| 73 | [TanStack/virtual](https://github.com/TanStack/virtual) | 7.267 | TypeScript | MIT | 2026-12-23 | Büyük listeleri ve tabloları akıcı 60 FPS ile sanallaştıran framework-bağımsız headless performans motoru. |
| 74 | [react-hook-form/react-hook-form](https://github.com/react-hook-form/react-hook-form) | 44.963 | TypeScript | MIT | 2026-12-24 | Yüksek performanslı form durum yönetimi ve doğrulama kütüphanesi; erişilebilir form kalıplarına temel oluşturur. |
| 75 | [ueberdosis/tiptap](https://github.com/ueberdosis/tiptap) | 39.378 | TypeScript | MIT | 2026-12-24 | Web için headless zengin metin (rich text) editör çatısı; modern içerik, not ve doküman arayüzleri için esnek elementler sunar. |
| 76 | [clauderic/dnd-kit](https://github.com/clauderic/dnd-kit) | 18.030 | TypeScript | MIT | 2026-12-21 | Modern, erişilebilir ve dokunmatik uyumlu sürükle-bırak (kanban, sıralanabilir kart/liste) araç seti. |
| 77 | [emilkowalski/sonner](https://github.com/emilkowalski/sonner) | 13.670 | TypeScript | MIT | 2026-12-21 | Yüksek estetikli, yığınlanabilir ve akıcı bildirim (toast) bileşeni; mikro-geri bildirim kalitesini yükseltir. |
| 78 | [emilkowalski/vaul](https://github.com/emilkowalski/vaul) | 8.892 | TypeScript | MIT | 2026-12-23 | Mobil ve masaüstünde doğal hissettiren çekmece (drawer / bottom sheet) bileşeni. |
| 79 | [dip/cmdk](https://github.com/dip/cmdk) | 13.452 | TypeScript | MIT | 2025-10-29 | Hızlı, stilsiz komut paleti (`Ctrl+K`) bileşeni; gelişmiş uygulamalarda klavye odaklı navigasyon kalıbı sunar. |
| 80 | [davidjerleke/embla-carousel](https://github.com/davidjerleke/embla-carousel) | 8.628 | TypeScript | MIT | 2026-12-23 | Hafif, akıcı hareketli ve hassas dokunmatik kaydırma sunan framework-bağımsız carousel motoru. |
| 81 | [gpbl/react-day-picker](https://github.com/gpbl/react-day-picker) | 6.922 | TypeScript | MIT | 2026-12-22 | Özelleştirilebilir takvim, tarih ve tarih aralığı seçici bileşeni; rapor ve rezervasyon formları için temiz referanstır. |
| 82 | [unovue/reka-ui](https://github.com/unovue/reka-ui) | 7.024 | TypeScript | MIT | 2026-12-24 | Vue ekosistemi için erişilebilir tasarım sistemleri kurmaya yönelik açık kaynak headless bileşen primitifleri. |

### 2.6 Kurumsal Tasarım Sistemleri & Referans UI Kitleri (15 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 83 | [twbs/bootstrap](https://github.com/twbs/bootstrap) | 175.662 | JavaScript | MIT | 2026-12-24 | Duyarlı ve mobil-öncelikli HTML, CSS ve JS çatısı; `master-suite` Bootstrap 5 semantik kural ve bileşen temelinin resmi kaynağıdır. |
| 84 | [themesberg/flowbite](https://github.com/themesberg/flowbite) | 9.428 | HTML | MIT | 2026-12-17 | HTML/Tailwind tabanlı açık kaynak UI bileşen kütüphanesi; kartlar, formlar, navigasyonlar ve veri blokları için geniş referanstır. |
| 85 | [htmlstreamofficial/preline](https://github.com/htmlstreamofficial/preline) | 6.576 | TypeScript | Other | 2026-11-11 | Tailwind CSS tabanlı önceden tasarlanmış kurumsal kalitede kart, tablo, form, modal ve uygulama arayüzü bileşen seti. |
| 86 | [saadeghi/daisyui](https://github.com/saadeghi/daisyui) | 43.254 | JavaScript | MIT | 2026-12-10 | Semantik sınıf adları ve çoklu tema desteği sunan en popüler açık kaynak Tailwind CSS bileşen kütüphanesi. |
| 87 | [ant-design/ant-design](https://github.com/ant-design/ant-design) | 100.740 | TypeScript | MIT | 2026-12-24 | Kurumsal sınıf UI tasarım dili ve bileşen kütüphanesi; karmaşık ERP/yönetim ekranları ve veri yoğun düzenler için referanstır. |
| 88 | [mui/material-ui](https://github.com/mui/material-ui) | 99.565 | JavaScript | MIT | 2026-12-24 | Google Material Design sistemini uygulayan kapsamlı bileşen kütüphanesi; yükseklik (elevation), durum ve erişilebilirlik referansı sunar. |
| 89 | [mantinedev/mantine](https://github.com/mantinedev/mantine) | 32.148 | TypeScript | MIT | 2026-12-24 | 100'den fazla bileşen, hook ve güçlü tema/stil API'si sunan tam donanımlı modern UI kütüphanesi. |
| 90 | [chakra-ui/chakra-ui](https://github.com/chakra-ui/chakra-ui) | 40.836 | TypeScript | MIT | 2026-12-22 | SaaS ürünlerini hızla geliştirmeye odaklanan modüler, erişilebilir ve token tabanlı bileşen sistemi. |
| 91 | [heroui-inc/heroui](https://github.com/heroui-inc/heroui) | 31.483 | TypeScript | Apache-2.0 | 2026-12-23 | Modern görsel stil, zarif mikro-animasyon ve yüksek hız sunan bileşen kütüphanesi (eski adıyla NextUI). |
| 92 | [microsoft/fluentui](https://github.com/microsoft/fluentui) | 20.486 | TypeScript | Other | 2026-12-23 | Microsoft'un web uygulamaları için React ve Web Components tabanlı kurumsal tasarım sistemi. |
| 93 | [adobe/react-spectrum](https://github.com/adobe/react-spectrum) | 16.172 | TypeScript | Apache-2.0 | 2026-12-23 | Adobe'nin uyarlanabilir, yüksek erişilebilirlikli ve uluslararasılaştırma destekli kurumsal tasarım sistemi. |
| 94 | [carbon-design-system/carbon](https://github.com/carbon-design-system/carbon) | 9.717 | TypeScript | Apache-2.0 | 2026-12-24 | IBM tarafından geliştirilen açık kaynak tasarım sistemi; tipografi ölçeği, grid ve veri yoğun ekran mimarisi için güçlü referanstır. |
| 95 | [primer/react](https://github.com/primer/react) | 3.960 | TypeScript | MIT | 2026-12-24 | GitHub'ın Primer Tasarım Sistemi; geliştirici araçları, rozetler, listeler ve yoğun bilgi ekranları için temiz görsel standart sunar. |
| 96 | [nuxt/ui](https://github.com/nuxt/ui) | 7.170 | TypeScript | MIT | 2026-12-24 | Reka UI ve Tailwind CSS destekli modern, tutarlı ve sezgisel Vue UI bileşen kütüphanesi. |
| 97 | [primefaces/primevue](https://github.com/primefaces/primevue) | 14.449 | Vue | MIT | 2026-12-03 | Zengin veri tabloları, grafikler, formlar ve kurumsal bileşenler içeren kapsamlı arayüz kütüphanesi. |

### 2.7 Açık Kaynak Şablonlar: Dashboard, SaaS, Landing & Gerçek Ürün Referansları (13 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 98 | [tabler/tabler](https://github.com/tabler/tabler) | 42.308 | TypeScript | MIT | 2026-12-24 | Bootstrap 5 tabanlı 100+ sayfa, 7000+ ikon, koyu mod ve RTL destekli açık kaynak admin dashboard UI kiti; HTML/Bootstrap projeleri için 1. sınıf referanstır. |
| 99 | [ColorlibHQ/AdminLTE](https://github.com/ColorlibHQ/AdminLTE) | 45.718 | Astro | MIT | 2026-12-10 | Bootstrap 5 tabanlı ücretsiz admin dashboard şablonu; klasik yönetim paneli yerleşim ve bileşen yapısını referanslar. |
| 100 | [coreui/coreui](https://github.com/coreui/coreui) | 883 | JavaScript | MIT | 2026-12-15 | jQuery olmadan saf JavaScript ve Bootstrap 5 üzerine kurulu açık kaynak UI kiti; `master-suite` sıfır-jQuery kuralıyla birebir örtüşür. |
| 101 | [satnaing/shadcn-admin](https://github.com/satnaing/shadcn-admin) | 17.442 | TypeScript | MIT | 2026-12-24 | Vite ve `shadcn/ui` ile yapılmış temiz, modern yönetim paneli şablonu; dashboard kart ve yan menü referansı sunar. |
| 102 | [Kiranism/next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) | 7.410 | TypeScript | MIT | 2026-12-20 | Next.js, `shadcn/ui` ve Tailwind CSS ile oluşturulmuş AI-öncelikli modern admin dashboard başlangıç şablonu. |
| 103 | [bundui/shadcn-ui-kit](https://github.com/bundui/shadcn-ui-kit) | 476 | TypeScript | MIT | 2026-10-06 | Hazır admin panelleri, web sitesi şablonları ve özelleştirilebilir bileşen bloklarını bir araya getiren açık kaynak UI kiti. |
| 104 | [makeplane/plane](https://github.com/makeplane/plane) | 64.649 | TypeScript | AGPL-3.0 | 2026-12-24 | Modern proje yönetimi platformu (Jira/Linear alternatifi); yüksek kaliteli kanban kartları, filtre barları ve koyu/açık tema referansı sunar. |
| 105 | [calcom/cal.diy](https://github.com/calcom/cal.diy) | 51.075 | TypeScript | MIT | 2026-12-23 | Açık kaynak randevu ve takvim altyapısı; rafine form düzenleri, zaman dilimi seçiciler ve temiz SaaS estetiği için gerçek ürün referansıdır. |
| 106 | [dubinc/dub.link](https://github.com/dubinc/dub.link) | 25.351 | TypeScript | Other | 2026-12-17 | Modern bağlantı ve analitik platformu; şık analitik kartları, filtreleme ve üst düzey SaaS arayüz işçiliği sergiler. |
| 107 | [midday-ai/midday](https://github.com/midday-ai/midday) | 15.167 | TypeScript | AGPL-3.0 | 2026-06-13 | Fatura, zaman takibi ve finansal özet uygulaması; minimal, sakin ve yüksek okunabilirlikli finans dashboard tasarımı için güçlü referanstır. |
| 108 | [documenso/documenso](https://github.com/documenso/documenso) | 16.178 | TypeScript | AGPL-3.0 | 2026-12-24 | Açık kaynak belge imzalama platformu; adım adım iş akışı, belge önizleme ve temiz kurumsal form tasarımı örneği sunar. |
| 109 | [shadcn-ui/taxonomy](https://github.com/shadcn-ui/taxonomy) | 19.285 | TypeScript | MIT | 2026-04-20 | Modern yönlendirme, belgeleme, blog ve pazarlama sayfalarını bir arada gösteren referans açık kaynak web uygulaması. |
| 110 | [satnaing/astro-paper](https://github.com/satnaing/astro-paper) | 5.263 | Astro | MIT | 2026-12-18 | Minimal, erişilebilir ve SEO dostu editoryal/blog şablonu; güçlü okuma ritmi ve tipografi hiyerarşisi için net referanstır. |

### 2.8 Tasarım Token Motorları, CSS Mimari / Tema / Renk / Tipografi Sistemleri (14 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 111 | [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | 99.189 | TypeScript | MIT | 2026-12-09 | Hızlı ve tutarlı arayüz geliştirme için utility-first CSS çatısı; modern tasarım token ve aralık ölçeklerinin temelidir. |
| 112 | [argyleink/open-props](https://github.com/argyleink/open-props) | 5.634 | HTML | MIT | 2026-10-11 | Saf CSS özel değişkenleri (custom properties) ile renk, gölge, geçiş, animasyon ve ızgara tokenları; frameworksüz HTML tasarımları 1. sınıf yapar. |
| 113 | [unocss/unocss](https://github.com/unocss/unocss) | 18.991 | TypeScript | Other | 2026-12-24 | Anında talep üzerine çalışan atomik CSS motoru; hafif ve esnek stil üretimi için mimari referans sunar. |
| 114 | [jnsahaj/tweakcn](https://github.com/jnsahaj/tweakcn) | 10.667 | TypeScript | Apache-2.0 | 2026-09-03 | `shadcn/ui` bileşenleri için görsel, kodsuz canlı tema ve renk paleti editörü; `master-suite` canlı tema önizleme fikri için örnektir. |
| 115 | [style-dictionary/style-dictionary](https://github.com/style-dictionary/style-dictionary) | 4.956 | JavaScript | Apache-2.0 | 2026-12-16 | Tek token kaynağından CSS, iOS, Android ve WPF dahil çapraz platform stil çıktıları üreten derleme sistemi. |
| 116 | [terrazzoapp/terrazzo](https://github.com/terrazzoapp/terrazzo) | 515 | TypeScript | MIT | 2026-12-24 | W3C DTCG JSON tasarım tokenlarından web, mobil ve yerel uygulamalar için temiz stil kodu üreten modern token motoru. |
| 117 | [design-tokens/community-group](https://github.com/design-tokens/community-group) | 2.211 | HTML | Other | 2026-12-16 | W3C Design Tokens Community Group (DTCG) resmi spesifikasyonu; taşınabilir tasarım token formatı standardıdır. |
| 118 | [tokens-studio/figma-plugin](https://github.com/tokens-studio/figma-plugin) | 1.640 | TypeScript | MIT | 2026-12-24 | Figma için resmi tasarım token yönetimi eklentisi; Figma ↔ kod token senkronizasyonunun endüstri standardıdır. |
| 119 | [radix-ui/colors](https://github.com/radix-ui/colors) | 1.782 | TypeScript | MIT | 2025-12-17 | Açık ve koyu temalarda yüksek erişilebilirlik ve doğal denge sağlayan 12 basamaklı renk skalası sistemi. |
| 120 | [adobe/leonardo](https://github.com/adobe/leonardo) | 2.228 | JavaScript | Apache-2.0 | 2026-07-08 | Hedef kontrast oranına göre matematiksel olarak erişilebilir renk paletleri üreten Adobe açık kaynak aracı. |
| 121 | [evilmartians/oklch-picker](https://github.com/evilmartians/oklch-picker) | 2.043 | TypeScript | Other | 2026-12-04 | Algısal olarak tutarlı OKLCH renk uzayı seçicisi; `master-suite` `tokens.css` OKLCH paletlerinin görsel doğrulanmasına eşlik eder. |
| 122 | [gka/chroma.js](https://github.com/gka/chroma.js) | 10.645 | JavaScript | Other | 2026-11-16 | Renk dönüşümü, karıştırma, ölçekleme ve kontrast hesaplama için kapsamlı JavaScript renk kütüphanesi. |
| 123 | [seek-oss/capsize](https://github.com/seek-oss/capsize) | 1.741 | TypeScript | MIT | 2026-12-17 | Font metriklerine göre CSS tipografi hizalamasını ve satır boşluklarını piksel hassasiyetinde düzenleyen araç. |
| 124 | [fontsource/fontsource](https://github.com/fontsource/fontsource) | 6.364 | TypeScript | MIT | 2026-12-24 | Açık kaynak web fontlarını CDN bağımlılığı olmadan yerel olarak paketlemeyi sağlayan kapsamlı font altyapısı. |

### 2.9 Erişilebilirlik (a11y), Kontrast (APCA/WCAG) & Görsel Denetim Araçları (10 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 125 | [storybookjs/storybook](https://github.com/storybookjs/storybook) | 92.090 | TypeScript | MIT | 2026-12-24 | UI elementlerini ve kart varyasyonlarını izole biçimde geliştirme, belgeleme ve görsel test etme standardı. |
| 126 | [GoogleChrome/lighthouse](https://github.com/GoogleChrome/lighthouse) | 31.431 | JavaScript | Apache-2.0 | 2026-12-24 | Web sayfaları için otomatik performans, erişilebilirlik, en iyi uygulama ve SEO denetim motoru. |
| 127 | [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | 8.072 | HTML | MPL-2.0 | 2026-12-24 | Otomatik web erişilebilirliği (WCAG) denetim motoru; `master-suite` statik `uiux.js` denetimini gerçek tarayıcı doğrulamasıyla tamamlar. |
| 128 | [pa11y/pa11y](https://github.com/pa11y/pa11y) | 4.617 | JavaScript | LGPL-3.0 | 2026-12-10 | CLI ve CI hatlarında otomatik erişilebilirlik taraması yapan araç; HTML sayfalarını yayından önce doğrular. |
| 129 | [harlan-zw/unlighthouse](https://github.com/harlan-zw/unlighthouse) | 5.017 | TypeScript | MIT | 2026-12-24 | Bir sitenin tüm sayfalarını tek seferde Lighthouse ile tarayan tam kapsamlı kalite ve hız denetleyicisi. |
| 130 | [Myndex/apca-w3](https://github.com/Myndex/apca-w3) | 221 | JavaScript | Other | 2026-05-06 | WCAG 3 adayı algısal kontrast algoritması (APCA); koyu/açık temalarda insan gözüne göre gerçek okunabilirlik denetimi sağlar. |
| 131 | [color-js/color.js](https://github.com/color-js/color.js) | 2.338 | JavaScript | MIT | 2026-12-21 | CSS Color spesifikasyonu editörleri tarafından yazılmış ileri düzey renk uzayı (OKLCH, P3) ve kontrast kütüphanesi. |
| 132 | [w3c/aria-practices](https://github.com/w3c/aria-practices) | 1.376 | HTML | Other | 2026-12-22 | Resmi W3C WAI-ARIA Yazarlık Uygulamaları Rehberi (APG); her HTML elementinin doğru rol ve klavye davranış referansıdır. |
| 133 | [argos-ci/argos](https://github.com/argos-ci/argos) | 684 | TypeScript | MIT | 2026-12-24 | Ekipler ve AI ajanları için açık kaynak görsel regresyon test platformu; piksel farklarını otomatik yakalar. |
| 134 | [garris/BackstopJS](https://github.com/garris/BackstopJS) | 7.207 | JavaScript | MIT | 2026-10-10 | CSS ve sayfa yerleşimi bozulmalarını ekran görüntüsü karşılaştırmasıyla yakalayan açık kaynak görsel regresyon aracı. |

### 2.10 İkon, Hareket (Motion), 3D, Veri Görselleştirme, Diyagram & Sayfa Oluşturucular (16 Repo)

| No | Repo | Yıldız | Dil | Lisans | Son Güncelleme | Ne İşe Yarar & `master-suite`'e Katkısı |
|---:|---|---:|---|---|---|---|
| 135 | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) | 26.724 | TypeScript | Other | 2026-12-23 | 2000+ tutarlı, keskin SVG vektör ikonu sunan açık kaynak ikon seti; modern HTML/UI tasarımlarının temel ikon dilidir. |
| 136 | [tabler/tabler-icons](https://github.com/tabler/tabler-icons) | 23.112 | JavaScript | MIT | 2026-12-24 | Web projeleri için 7000+ ücretsiz MIT lisanslı yüksek kaliteli SVG ikon koleksiyonu; özellikle ERP/panel ve ticari ekranlar için zengindir. |
| 137 | [tailwindlabs/heroicons](https://github.com/tailwindlabs/heroicons) | 23.972 | JavaScript | MIT | 2026-05-12 | Tailwind ekibinden temiz, dengeli çizgi ve dolgu stilli MIT lisanslı SVG ikon seti. |
| 138 | [twbs/icons](https://github.com/twbs/icons) | 8.203 | Astro | MIT | 2026-12-07 | Bootstrap'in resmi açık kaynak SVG ikon kütüphanesi; Bootstrap 5 projelerinde sıfır dış bağımlılıkla kullanılır. |
| 139 | [iconify/iconify](https://github.com/iconify/iconify) | 6.460 | TypeScript | MIT | 2026-12-24 | 100'den fazla açık kaynak ikon setini tek birleşik sözdizimi ve SVG çerçevesinde sunan evrensel ikon motoru. |
| 140 | [simple-icons/simple-icons](https://github.com/simple-icons/simple-icons) | 26.411 | JavaScript | CC0-1.0 | 2026-12-22 | Popüler markalar için tutarlı, yüksek kaliteli SVG marka logoları koleksiyonu. |
| 141 | [motiondivision/motion](https://github.com/motiondivision/motion) | 37.336 | TypeScript | MIT | 2026-12-24 | React ve saf JavaScript için modern, yay-fizikli (spring) animasyon kütüphanesi. |
| 142 | [greensock/GSAP](https://github.com/greensock/GSAP) | 32.960 | JavaScript | Belirtilmemiş | 2026-11-04 | Her türlü HTML/CSS/SVG elementi için yüksek performanslı zaman çizelgesi ve scroll animasyon motoru. |
| 143 | [juliangarnier/anime](https://github.com/juliangarnier/anime) | 76.447 | JavaScript | MIT | 2026-12-16 | Hafif ve güçlü JavaScript animasyon motoru; SVG, DOM ve CSS özellikleri üzerinde ince kontrol sağlar. |
| 144 | [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) | 18.005 | TypeScript | MIT | 2026-12-23 | Üst düzey vitrin ve açılış sayfalarına akıcı, doğal kaydırma (smooth scroll) hissi veren hafif kütüphane. |
| 145 | [formkit/auto-animate](https://github.com/formkit/auto-animate) | 14.025 | TypeScript | MIT | 2026-11-24 | Sıfır yapılandırmayla HTML/JS/React/Vue listelerine, kartlarına ve DOM değişimlerine yumuşak geçiş ekleyen yardımcı. |
| 146 | [mrdoob/three.js](https://github.com/mrdoob/three.js) | 122.524 | JavaScript | MIT | 2026-12-24 | WebGL/WebGPU tabanlı 3D görsel ve etkileşimli sahne motoru; üst segment vitrin hero alanlarına 3D derinlik katar. |
| 147 | [apache/echarts](https://github.com/apache/echarts) | 68.035 | TypeScript | Apache-2.0 | 2026-12-15 | Zengin, etkileşimli ve yüksek performanslı tarayıcı grafik/veri görselleştirme kütüphanesi. |
| 148 | [recharts/recharts](https://github.com/recharts/recharts) | 27.962 | TypeScript | MIT | 2026-12-24 | D3 tabanlı bildirimsel ve özelleştirilebilir grafik kütüphanesi; modern analitik kartları için temiz API sunar. |
| 149 | [mermaid-js/mermaid](https://github.com/mermaid-js/mermaid) | 91.627 | TypeScript | MIT | 2026-12-23 | Markdown benzeri metinden akış şeması, mimari ve sıra diyagramları üreten standart motor. |
| 150 | [GrapesJS/grapesjs](https://github.com/GrapesJS/grapesjs) | 26.539 | TypeScript | Other | 2026-12-23 | Kodsuz/görsel HTML şablon ve sayfa oluşturucu çatısı; blok/element sürükle-bırak editörü kurmak için en olgun açık kaynak temeldir. |

## 3. Ek 20 Canlı Görsel Tasarım, Kart, Akış & Element Referans Portalı

GitHub repolarına ek olarak, 1. sınıf görsel zevk, standart dışı sayfa kompozisyonu, kart/bento düzeni ve gerçek ürün akışı referansı için kullanılabilecek en güçlü 20 web portalı:

| No | Portal | Kategori | Neden Değerli? |
|---:|---|---|---|
| 1 | [Mobbin](https://mobbin.com) | Gerçek Ürün Akışları & Ekranlar | Yüzlerce gerçek web/mobil uygulamanın giriş, ödeme, dashboard ve kart ekranlarının piksel-piksel referans arşivi. |
| 2 | [Refero](https://refero.design) | Web UI Ekran & Desen Arşivi | Gerçek üretim sitelerinden filtrelenebilir sayfa, kart, navigasyon ve etkileşim kalıbı referansları. |
| 3 | [The Component Gallery](https://component.gallery) | Bileşen & Tasarım Sistemi Kataloğu | Onlarca büyük kurumsal tasarım sistemindeki kart, modal, sekme, tablo ve buton yaklaşımlarını yan yana karşılaştırır. |
| 4 | [21st.dev](https://21st.dev) | AI-Hazır UI Element & Blok Pazarı | Topluluk tarafından hazırlanmış yüksek estetikli kartlar, hero blokları ve tek komutla/MCP ile eklenebilen bileşenler. |
| 5 | [Uiverse.io](https://uiverse.io) | Saf HTML/CSS & Tailwind Elementleri | Binlerce yaratıcı buton, kart, loader, checkbox, input ve hover mikro-elementinin doğrudan HTML+CSS kodu. |
| 6 | [Godly](https://godly.website) | 1. Sınıf Web Tasarım Vitrini | Standart dışı, yüksek sanat yönetimli modern web siteleri, tipografi ve hareketli arayüz ilham galerisi. |
| 7 | [Awwwards](https://www.awwwards.com) | Ödüllü Web Tasarım & Etkileşim | Dünya çapında seçilmiş üst düzey web tasarımları, mikro-etkileşimler ve deneysel layout referansları. |
| 8 | [Land-book](https://land-book.com) | Açılış Sayfası (Landing) Galerisi | SaaS, ajans, e-ticaret ve ürün açılış sayfaları için kategoriye göre seçilmiş yüksek kaliteli tasarım örnekleri. |
| 9 | [NicelyDone](https://nicelydone.club) | Web Uygulama & Bileşen Örnekleri | Modern SaaS ürünlerinin kart, fiyatlandırma, boş durum (empty state) ve ayar ekranları koleksiyonu. |
| 10 | [SaaS Landing Page](https://saaslandingpage.com) | SaaS Bölümleri & Dönüşüm Blokları | Hero, fiyatlandırma kartları, sosyal kanıt ve özellik grid'leri için odaklı SaaS tasarım referansları. |
| 11 | [BentoGrids](https://bentogrids.com) | Bento Kart & Izgara Düzenleri | Modern asimetrik bento kart yerleşimleri ve görsel hiyerarşi örneklerinin derlenmiş galerisi. |
| 12 | [Dark Mode Design](https://www.darkmodedesign.com) | Koyu Tema Tasarım Vitrini | Koyu zeminde yüksek kontrast, katman derinliği ve rafine vurgu rengi kullanan kaliteli site örnekleri. |
| 13 | [Minimal Gallery](https://minimal.gallery) | Minimal & Editoryal Tasarım | Gereksiz süslemeden arındırılmış, güçlü boşluk (whitespace) ve tipografi odaklı referans siteler. |
| 14 | [Aceternity UI](https://ui.aceternity.com) | Animasyonlu Kart & Hero Bileşenleri | 3D kartlar, spot ışığı efektleri, bento grid'ler ve dikkat çekici etkileşimli web blokları. |
| 15 | [Shadcn Blocks](https://www.shadcnblocks.com) | Hazır Sayfa Bölümleri & Bloklar | Hero, özellikler, fiyatlandırma, SSS ve altbilgi gibi yüzlerce hazır üretim seviyesi blok düzeni. |
| 16 | [Fontshare](https://www.fontshare.com) | Ücretsiz 1. Sınıf Tipografi | Inter/Roboto tekdüzeliğini kıran, ticari kullanıma açık yüksek kaliteli ekran ve gövde font aileleri. |
| 17 | [Realtime Colors](https://www.realtimecolors.com) | Canlı Renk Paleti Önizleme | Seçilen renk paletini gerçek bir web sayfası iskeleti üzerinde anlık kontrast kontrolüyle test eder. |
| 18 | [OKLCH Color Picker](https://oklch.com) | Algısal Renk & Gamut Aracı | Modern CSS `oklch()` renk paletlerini algısal parlaklık dengesiyle oluşturma ve doğrulama aracı. |
| 19 | [Design Systems Repo](https://designsystemsrepo.com) | Kurumsal Tasarım Sistemleri Dizini | Dünyadaki büyük markaların halka açık tasarım sistemleri, token rehberleri ve bileşen dokümanları dizini. |
| 20 | [Checklist Design](https://www.checklist.design) | UI/UX Element Kontrol Listesi | Kart, form, tablo, navigasyon, boş durum ve hata mesajı gibi her element için en iyi uygulama kontrol listeleri. |

## 4. `master-suite` Tasarım Becerisi İçin Öncelikli 10 Entegrasyon Önerisi

1. **1. Sınıf `elements/` Kayıt Defteri (HTML + Saf CSS + Bootstrap 5 + Sıfır Inline CSS/JS):** `uiverse-io/galaxy`, `markmead/hyperui`, `htmlstreamofficial/preline`, `tabler/tabler`, `coreui/coreui`, `DavidHDev/react-bits`, `magicuidesign/magicui` ve `tailark/blocks` desenlerinden ilham alarak `master-suite` içine kategorize edilmiş (kartlar, bento grid, hero, KPI kartı, fiyatlandırma, SSS, tablo, form, drawer, toast, navigasyon) ve en az 5 farklı estetik varyasyonlu (`Editorial`, `Minimal SaaS`, `Kurumsal Yoğun`, `Atmosferik Koyu`, `Modern Vitrin`) **hazır HTML/CSS element kayıt defteri** kurmak.
2. **Standart Dışı Tasarım İçin Marka & Arketip `DESIGN.md` Havuzu:** `VoltAgent/awesome-design-md`, `VoltAgent/official-design-md`, `kwakseongjae/oh-my-design` ve `mocasus/unprompted` yaklaşımıyla her projede aynı şablon görünümünü kıran, sektöre ve amaca göre otomatik seçilen yapılandırılmış `DESIGN.md` arketip paketi eklemek.
3. **Tek Komutla Canlı Siteden Tasarım DNA'sı Çıkarma:** `Manavarya09/design-extract`, `dembrandt/dembrandt` ve `Railly/tinte` modelini `master-suite` içindeki `design_dna_extract` aracına entegre ederek herhangi bir referans URL'den otomatik W3C DTCG token + `tokens.css` + `DESIGN.md` üretebilmek.
4. **W3C DTCG Token + OKLCH + Open Props Altyapısı:** `argyleink/open-props`, `terrazzoapp/terrazzo`, `style-dictionary/style-dictionary`, `radix-ui/colors`, `adobe/leonardo` ve `seek-oss/capsize` prensipleriyle saf CSS değişkenlerine dayalı, algısal kontrastı garantili tema ve tipografi ölçeği motoru kurmak.
5. **Gerçek Tarayıcıda APCA + `axe-core` + Görsel Regresyon Kapısı:** `tools/ui.js` ve `tools/uiux.js` statik kontrollerinin yanına `dequelabs/axe-core`, `Myndex/apca-w3`, `microsoft/playwright-mcp` ve `argos-ci/argos` akışını ekleyerek üretilen her HTML sayfasının gerçek tarayıcıda taşma, kontrast ve erişilebilirlikten geçmesini zorunlu kılmak.
6. **Mikro-Etkileşim, Hover & Hareket Paketi (Harici CSS/JS):** `animate-css/animate.css`, `IanLunn/Hover`, `michalsnik/aos`, `darkroomengineering/lenis`, `formkit/auto-animate`, `pqoqubbw/icons` ve `paper-design/shaders` referanslarıyla `prefers-reduced-motion` uyumlu, harici dosyalı 1. sınıf hareket/mikro-etkileşim tokenları eklemek.
7. **Çift Yönlü Figma & Bileşen MCP Köprüsü:** `GLips/Figma-Context-MCP`, `awdr74100/figwright`, `southleft/figma-console-mcp` ve `Jpisnice/shadcn-ui-mcp-server` mimarisini örnek alarak `master-suite` MCP sunucusuna yerel `elements` kataloğunu sorgulayan ve doğrulayan `search_elements` / `get_element_recipe` araçları eklemek.
8. **Görsel Önizleme & Pin-to-Edit (Yorum Modu) Çalışma Alanı:** `onlook-dev/onlook`, `OpenCoworkAI/open-codesign`, `stagewise-io/stagewise` ve `jnsahaj/tweakcn` yaklaşımıyla üretilen HTML sayfası üzerinde canlı renk/font/boşluk kaydırıcıları ve tıklayıp düzeltme notu bırakma döngüsü kurmak.
9. **İkon & Veri Görselleştirme Standardizasyonu:** `lucide-icons/lucide`, `tabler/tabler-icons`, `twbs/icons`, `iconify/iconify` ve `apache/echarts` / `tremorlabs/tremor` ile her sayfada tutarlı çizgi kalınlıklı SVG ikon ve temiz analitik kart şablonları sunmak.
10. **İzole Element Vitrini & Kalite Testi:** `storybookjs/storybook` ve `w3c/aria-practices` mantığıyla `master-suite` içindeki her yeni HTML/CSS elementini tek başına açıp mobil/tablet/masaüstü kırılımında ve klavye gezinmesinde doğrulayan küçük bir yerel vitrin (catalog preview) oluşturmak.
