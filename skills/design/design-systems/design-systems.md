# Design Systems, Tokens & Design DNA

Kanonik araçlar ve kaynaklar: `design_guidance`, `design_dna_extract(url)`, `skills/design/ui-ux/design-system.md`, `skills/code/html/references/design-tokens.md`, `skills/code/html/design/components.md`.

## Çekirdek İlkeler
- Tüm renk, yazı tipi, yarıçap ve gölge değerlerini harici CSS değişkenleri (`:root` token) olarak tanımla; sıfır inline `style`.
- Referans siteden stil çıkarımı için `design_dna_extract(url)` ve yerel veri seti araması için `design_guidance(mode="search"|"brief", query="...")` kullan.
- Bileşenlerin 5 durumunu eksiksiz tasarla: Default, Loading, Empty, Error, Success.
