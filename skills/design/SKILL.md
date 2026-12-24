---
name: design
description: "Görsel Tasarım, UI/UX, Design Engineering ve Anti-Slop Estetik Yeteneği (Anthropic frontend-design, UI/UX Pro Max, Taste Skill, Vercel Guidelines, Emil Kowalski, Bencium UX)."
command: "/design, /ui-ux, /taste, /polish, /critique"
agents:
  - "agents/design/ui-ux-designer.md"
  - "agents/design/graphic-designer.md"
  - "agents/design/product-designer.md"
  - "agents/design/software-designer.md"
  - "agents/design/application-designer.md"
  - "agents/design/ui-ux-reviewer.md"
rules:
  - "rules/design/design.md"
  - "rules/code/html.md"
  - "rules/core.md"
---

# 🎨 GÖRSEL TASARIM, ESTETİK VE DESIGN ENGINEERING (10 OTORİTER TASARIM KAYNAĞI)

Bu yetenek modülü; HTML, CSS ve arayüz tasarlarken **sıradan ve klişe yapay zeka çıktılarının ötesine geçerek**, dünya standartlarında yüksek estetikli, nefes alan, ritmik ve kusursuz kullanıcı deneyimine sahip arayüzler üretir.

---

## 🏛️ SENTEZLENEN 10 OTORİTER TASARIM KAYNAĞI

1. **Anthropic frontend-design:** Kod yazmadan önce hedef kitle analizi, 60-30-10 renk rolü dağılımı, tipografi skalası ve ASCII tel kafes (wireframe) planlaması.
2. **UI/UX Pro Max:** 70+ tasarım stili (Modern Editorial, Clean SaaS, Luxury Minimalist, Glassmorphism, Brutalism), 190+ uyumlu renk paleti ve yazı tipi çiftleri.
3. **Impeccable:** Tasarım eleştirisi (`/critique`), görsel detay cilalama (`/polish`) ve boşluk/kontrast denetimi (`/audit`).
4. **Taste Skill (Anti-Slop Doktrini):** Yapay mor gradyanları, iç içe boğucu kartları, anlamsız büyük stok 3D ikonları ve generic AI kalıplarını engelleyen katı zevk ve estetik kuralları.
5. **Vercel Web Design Guidelines:** 100+ kural: 4-8-16-24-32px ritmik boşluk ölçeği, tipografik ritim, layout shifting engelleme ve WCAG 2.2 kontrastı.
6. **Addy Osmani Frontend UI Engineering:** Atomic design bileşen mimarisi, tasarım sistemleri, responsive tasarım ve bileşenlerin 5 durumu (Default, Loading, Empty, Error, Success).
7. **Emil Kowalski Design Engineering:** Mikro etkileşimler, akıcı doğal geçiş eğrileri (`cubic-bezier(0.16, 1, 0.3, 1)`), tıklama küçülme efekti (`scale(0.98)`), skeleton yükleyiciler ve `prefers-reduced-motion` erişilebilirliği.
8. **Vercel Composition Patterns:** Esnek, modüler, prop-drilling'den uzak, temiz ve sürdürülebilir bileşen kompozisyonları.
9. **Canvas Design:** Sayfa içi dinamik görsel hiyerarşi, asimetrik görsel denge, odak noktaları ve kanvas grafik estetiği.
10. **Bencium UX Designer:** Bilgi mimarisi, Fitts Kanunu (min 44×44px / 48×48px dokunma alanları), Hick Kanunu (bilişsel yükü azaltma) ve taranabilirlik (scannability).
11. **Hallmark (`Nutlope/hallmark`):** WCAG 2.2 odak yönetimi (`:focus-visible`, `.skip-link`), `375px/768px/1280px` kırılım kontrolü ve sıfır yatay taşma.
12. **Oil-UI & Design DNA (`oil-oil/oil-ui`, `zanwei/design-dna`):** Sıfırdan tasarımlarda 3 yönlü estetik seçenek üretimi, `agent_browser_screenshot` ile canlı görsel doğrulama ve `design_dna_extract(url)` ile referans siteden renk/font/token çıkarımı.

---

## ⚡ HTML TASARLARKEN ZORUNLU UYGULAMA REÇETESİ

Kod yazmaya başlamadan ve arayüz tasarlarken şu sıra takip edilir:

```
[1. Ton ve Stil Seçimi] ──► Editorial/Gazete, SaaS Modern, Luxury Minimalist
         │
         ▼
[2. Renk Mimarisi]       ──► 60% Zemin (Nötr), 30% Yapı (Kart/Bar), 10% Vurgu (CTA)
         │
         ▼
[3. Ritmik Boşluk]       ──► 4-8-16-24-32-48px 8-point grid adımları
         │
         ▼
[4. Tipografi Düzeni]    ──► Başlık (Line-height: 1.1-1.25) + Gövde (Line-height: 1.5-1.6, Max: 70ch)
         │
         ▼
[5. Mikro Etkileşimler]  ──► Doğal cubic-bezier geçişler + Aktif basılma hissi (scale 0.98)
```

---

## 🛠️ DENETİM VE CİLALAMA KOMUTLARI
- `/critique`: Sayfanın görsel hiyerarşisini, kontrastını ve tasarım açıklarını eleştirir.
- `/polish`: Boşlukları (margin/padding), tipografi puntosunu, gölgeleri ve buton mikro etkileşimlerini mükemmelleştirir.

---

## 📁 TASARIM ALT KLASÖRLERİ (`skills/design/<alan>/`)
- [art-direction/art-direction.md](art-direction/art-direction.md) — Sanat yönetimi, 60-30-10 renk ve görsel hiyerarşi
- [design-systems/design-systems.md](design-systems/design-systems.md) — Tasarım sistemleri, CSS token'ları ve Design DNA
- [anti-slop/anti-slop.md](anti-slop/anti-slop.md) — Taste Skill ve Anti-Slop kalite kapıları
- [motion-micro/motion-micro.md](motion-micro/motion-micro.md) — Mikro etkileşimler, geçiş eğrileri ve `prefers-reduced-motion`
- [ux-a11y/ux-a11y.md](ux-a11y/ux-a11y.md) — UX ergonomisi (Fitts/Hick) ve WCAG 2.2 erişilebilirlik
- [critique-polish/critique-polish.md](critique-polish/critique-polish.md) — `/critique`, `/polish` ve `375px/768px/1280px` görsel doğrulama
- [hallmark/SKILL.md](hallmark/SKILL.md) — Hallmark (`Nutlope/hallmark`) tema, anatomi ve `sloplint` modülleri
- [ui-ux/SKILL.md](ui-ux/SKILL.md) — Platform bazlı UI/UX sözleşmeleri (`web.md`, `mobile.md`, `net-xaml.md`, `design-system.md`)
- [../code/html/design/elements/registry.json](../code/html/design/elements/registry.json) — 24 adet 1. sınıf semantik HTML/CSS/Bootstrap 5 element & kart kayıt defteri (sıfır inline CSS/JS)
- [../code/html/design/elements/tokens-presets.css](../code/html/design/elements/tokens-presets.css) — 5 temalı OKLCH token çekirdeği (`editorial`, `minimal-saas`, `enterprise-dense`, `atmospheric-dark`, `modern-showcase`)
- [../code/html/design/archetypes/archetypes.json](../code/html/design/archetypes/archetypes.json) — 5 standart dışı `DESIGN.md` arketip paketi
- [../code/html/design/references/github-150-sources.md](../code/html/design/references/github-150-sources.md) — 150 canlı doğrulanmış GitHub tasarım kaynağı + 20 görsel referans portalı


