# Slop gates (her web sayfasında zorunlu)

Bağlantılar: [workflow](workflow.md) · [art-direction](art-direction.md) · [components](components.md) · [review](review.md) · [SOURCES](SOURCES.md) · [semantik sözleşme](../premium-web-art-director/references/semantic-data-contract.md) · [html-export](../html-export.md) · [erişilebilirlik](../accessibility.md) · [mobil/nav](../premium-web-art-director/references/mobile-web-and-navigation.md) · [görsel kalite kapısı](../premium-web-art-director/references/visual-quality-gate.md) · [SEO](../seo-expert.md) · [JSON-LD şema](../seo-schema.md) · [SEO test](../seo-test-protocol.md) · [içerik yazımı](../content-editor-expert.md) · [içerik yerleşimi](../references/semantic-html-placement.md) · [yapay zekâ kalıpları](../references/ai-tell-phrases.md) · [Engine V3 indeks](../seo-engine-v3-index.md) · [Engine V3 şartname](../seo-engine-v3.md) · [SEO yapı testi](../seo-structure-tester.md) · [Bootstrap](../bootstrap.md) · [admin UI](../admin-ui-standards.md) · [frontend durum](../frontend-web-expert.md) · [teknik yazım](../technical-writer.md) · [taste (tarihsel)](../taste-skill.md) · [sayfa iskeleti](../templates/page.html)

Kurulu beceriler: [hallmark](../../hallmark/SKILL.md) (`/hallmark`, MIT; yalnız yeni sayfa veya adıyla çağrıda; `sloplint` betiği ile) ve `unslop` eklentisi (`/unslop`). Kapı her zaman geçerli, bunlar ek denetimdir.

Sources: Hallmark (MIT), unslop (CC BY 4.0, Damir Sokolovsky, @heydamir; credit kept), Astryx (MIT), Hairline (MIT), 21st MCP (ISC). Original synthesis; no upstream code vendored.

Applies to EVERY new/redesigned web page or component, in addition to workflow.md. Small copy/backend fixes skip it.

## 1. Floor (never ship) — from Hallmark
1. Colors and fonts only via tokens at `:root`; no literal color/font-family after the token block.
2. No `transition: all`; never animate width/height/top/left.
3. `overflow-x: clip` on html and body; never `100vw`. Image grid tracks `minmax(0,1fr)`.
4. Every interactive element has instant `:focus-visible`; every animation has `prefers-reduced-motion` fallback; content visible with JS off.
5. No invented metrics, testimonials, logos, counts. Missing material = honest stand-in or absent.
6. No eyebrow above headings, no tracked-capital labels, no one-coloured word in a headline, no purple-blue gradient, no glow, no card-in-card, no emoji icons, no middle-dot meta strings, no fake browser/OS windows.
7. Hero: headline, one sentence and primary action visible at 1280x800 without scroll; ~80 words per screen; container capped and centred.
8. Forms must really submit; no "thanks" without sending; no unrequested newsletter block at page end.
9. Turkish letters/case rules in rules/core.md §6 still apply.
10. **Inline CSS yasak:** `style="..."` niteliği ve HTML içinde `<style>` bloğu yok; stiller harici `.css` dosyasında, sınıf ile.
11. **Inline JS yasak:** `onclick=`/`onload=` gibi olay nitelikleri, `javascript:` bağlantıları ve HTML içinde `<script>` gövdesi yok; betikler harici `.js` dosyasında (`defer`), olaylar `addEventListener` ile.
12. İstisna yalnız `<script type="application/ld+json">` (1B) ve zorunlu dinamik veri taşıyıcısıdır (`type="application/json"`, çalıştırılmaz); başka istisna sahibin yazılı onayıyla.
13. Doğrulama: `grep -rnP '(style=|<style|\son[a-z]+=|javascript:|<script(?![^>]*(src=|ld\+json)))' <hedef>` sonucu boş olmalı; sonuç PASS/FAIL yazılır.

## 1A. Semantic HTML (Floor'un parçası; ayrıntı: ../premium-web-art-director/references/semantic-data-contract.md)
1. `<html lang="tr">`, `<meta charset="UTF-8">` ilk; ilk odaklanılan öğe "ana içeriğe atla" bağlantısı.
2. Landmark: `header`, adlandırılmış `nav` (`ul/li/a`), tek görünür `main`, konulu bölümde `section` + başlık, bağımsız içerikte `article`, `aside`, `footer`. Salt stil sarmalayıcısı `div`.
3. Tek H1; seviye atlanmaz (H2 → H3 → H4).
4. Yerel öğe önce: `button` eylem, `a` gezinme, `label`+`input`, `table` tablo verisi, `figure/figcaption`, `time`, `address`; tıklanır `div/span` yok, gereksiz ARIA yok.
5. Görsellerde anlamlı `alt` (dekoratifte `alt=""`), `width/height`; JSON-LD yalnız sayfaya uyan türde.
6. Doğrulama: W3C/yapı kontrolü için [html-export.md](../html-export.md) §3 protokolü; sonuç PASS/FAIL/MANUAL yazılır.

## 1B. Schema / metadata (her sayfada; ayrıntı: [seo-schema.md](../seo-schema.md), semantik sözleşme "JSON-LD" + "Head ve Open Graph")
1. Head: tekil `title`, `meta description`, mutlak `canonical`, `og:title/type/image/url` (+ açıklama, site adı, locale, görsel alt), `twitter:card`; canonical = og:url = JSON-LD url.
2. JSON-LD tek `@graph`: `WebSite` + `Organization`/`LocalBusiness`, `WebPage` (+ `BreadcrumbList` iç sayfada); sayfa türüne göre `Article`, `Product`, `FAQPage`, `ItemList`, `Event`. Yalnız görünür gerçek içerikle tutarlı alanlar; olmayan veri uydurulmaz.
3. Üretim güvenli serializer ile (`json_encode` UNESCAPED_UNICODE|UNESCAPED_SLASHES|THROW_ON_ERROR; `<` → `<`); string birleştirme yok. Türkçe karakter bozulmaz.
4. Doğrulama: JSON parse + [seo-schema.md](../seo-schema.md) §Doğrulama + canlıda `node tools/seo.js <url>`; parse başarısı rich-result garantisi değildir, sonuç PASS/FAIL/MANUAL.

## 1C. İçerik yazımı + semantik SEO kelime yapısı (ayrıntı: [content-editor-expert.md](../content-editor-expert.md), [semantic-html-placement.md](../references/semantic-html-placement.md), [seo-engine-v3-index.md](../seo-engine-v3-index.md) ENG-08/09/10/11/14/15)
Sayfa metni yazılıyorsa HTML'den ÖNCE şu sırayla kurulur; gerçek veri yoksa uydurulmaz:
1. **Konu varlığı:** sayfanın tek ana varlığı/konusu (ör. Osmaniye + kategori) ve niyeti (bilgi/liste/işlem) bir cümlede yazılır; H1 bunu söyler.
2. **Kelime kümesi:** ana anahtar kelime 1 adet; ona bağlı eş/yakın anlamlı terimler, sorular (kim/nerede/ne kadar/nasıl), yerel varlıklar (ilçe, semt, kurum, ürün) ve ilişkili alt konular çıkarılır. Kaynak: SERP/rakip araştırması (içerik editörü adım 1) ve projenin gerçek verisi; hacim/rakam uydurulmaz. Kümeler tabloya değil içeriğin yapısına dağıtılır.
3. **Yerleşim:** ana kelime H1 + ilk paragraf + title/description'da doğal geçer; alt terimler H2/H3 başlıklarına, sorular FAQ/H3 + kısa doğrudan cevaba, varlıklar ilk geçişte tam adıyla yazılır. Kelime doldurma yok; aynı varlık hep aynı adla (varlık tutarlılığı).
4. **Parça yapısı:** her H2 altı kendi başına anlaşılır, 40-80 kelimelik net cevapla başlar; sayfa >250 kelime; iç bağlantılar açıklayıcı bağlantı metniyle ilgili sayfalara; görsel `alt` konuyu anlatır.
5. **Yazım kalitesi:** somut, kaynaklı, rakipte olmayan boşluğu dolduran metin; [ai-tell-phrases.md](../references/ai-tell-phrases.md) kalıpları yok; E-E-A-T (yazar/kaynak/tarih gerçek ise); Türkçe karakter ve büyük/küçük harf kuralları (core.md §6).
6. **Tutarlılık:** metindeki başlık/ad/URL/görsel = head metadata = JSON-LD (1B). Doğrulama: `node tools/seo.js <url>` + içerik denetleyici (içerik editörü adım 6); sonuç PASS/FAIL/MANUAL, sıralama garantisi verilmez.

## 1D. HTML5 tam kontrol + tasarım iskeleti (başlangıç: [templates/page.html](../templates/page.html), [tokens.css](../templates/tokens.css), [site.css](../templates/site.css), [site.js](../templates/site.js))
Yeni sayfa bu iskeletten türetilir; iskelet 1-1C kapılarını geçer (`node tools/gates.js skills/html/templates` = PASS).
1. **Head:** viewport, theme-color, favicon, font `preload`, harici CSS (tokens önce, site sonra), JSON-LD, tüm OG/Twitter alanları.
2. **Gövde:** skip-link, `header` > `nav[aria-label]`, `main#icerik`, `section[aria-labelledby]`, `footer`; `aria-current="page"`.
3. **Medya:** `picture/source` (avif/webp) + `img` `alt` `width` `height` `loading="lazy"` (hero hariç) `decoding="async"`; `figure/figcaption`; video `controls` + `preload="none"` + `poster`.
4. **Form:** her alan `label[for]`, doğru `type` ve `autocomplete`, `button type` açık, gerçek sunucu `action`, CSRF alanı (PHP projesinde), hata metni `aria-live`/`aria-describedby`.
5. **Etkileşim:** `details/summary`, `dialog`, `button` yerel öğeleri önce; JS yalnız harici dosyada, `defer`, `addEventListener`.
6. **Tasarım:** renk/font/boşluk/ölçü yalnız `tokens.css` değişkenleri; yatay kap `--olcu-kap`, metin `--olcu-metin`; mobil önce, 375/768/1280 kontrol; kontrast WCAG AA; dokunma hedefi ≥44px; `prefers-reduced-motion` ve `prefers-color-scheme` (karanlık tema varsa) tanımlı.
7. **Performans:** kritik olmayan görsel lazy, font `font-display: swap`, CSS/JS tek dosya + `defer`, ilk HTML ≤14KB (SEO Engine bütçesi), CLS için boyut nitelikleri.
8. **Güvenlik:** inline yasağı CSP `script-src 'self'; style-src 'self'` ile uyumlu olmalı; kullanıcı girdisi çıktıda `htmlspecialchars`; dış bağlantı `rel="noopener"`.
9. Türkçe: `lang="tr"`, UTF-8 BOM'suz, büyük/küçük harf tr-TR kuralı.

## 2. Unslop audit pass (existing/AI-looking UI, or before delivering)
Order of fixes, whole screen per pass: spacing, color, icons, copy, type, layout, details, visuals, motion. Chrome stays quiet; richness goes into one or two memorable content moments. Light slop = polish only; no slop = say so, change nothing. Redesign keeps content, wiring and section order.

## 3. Component and motion sources
- Astryx: React 19 design system. Use only if the project is already React; theme = CSS custom property overrides. PHP/Bootstrap projects: take only the token/theming idea, install nothing.
- Hairline (`@lucasmarkes/hairline`, vanilla DOM or React): optional isometric pointer-reactive figure for a hero, only when it fits the subject and the page has a prefers-reduced-motion path; never a default.
- 21st MCP (`https://21st.dev/api/mcp`, needs the owner's own API key, never stored in repo/chat): optional component search/inspiration for React/Tailwind. Adapt output to the project's stack and tokens; do not paste unreviewed.
  **Öğrenme döngüsü:** 21st her kullanıldığında (arama/inspiration/generate), işe yarayan desen ve karşılaşılan sorun 1-3 satır olarak [components.md](components.md) altına "21st notları" başlığıyla eklenir; kapı kurallarıyla çelişen bir bileşen önerisi kapıya uydurulur, kapı gevşetilmez. Anahtar hiçbir dosyaya/komut geçmişine yazılmaz.

## 4. Gate run
After building: `node tools/gates.js <changed-target>` (statik: inline CSS/JS, semantik, head/JSON-LD, Floor CSS; FAIL=0 şart), then `node tools/design.js audit <changed-target> --json`, then look/fix loop in review.md in a real browser at 1280 and 375 widths. Report each Floor item PASS/FAIL/MANUAL literally.
