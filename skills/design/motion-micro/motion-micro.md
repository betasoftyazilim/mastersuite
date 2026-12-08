# Motion & Micro-Interactions

Kanonik kaynaklar: `skills/design/hallmark/references/microinteractions.md`, `skills/design/hallmark/references/interaction-and-states.md`, `skills/design/hallmark/references/scroll-choreography.md`.

## Çekirdek İlkeler
- Doğal geçiş eğrileri (`cubic-bezier(0.16, 1, 0.3, 1)`), 150–250ms hızlı geri bildirim ve hafif basılma hissi (`scale(0.98)`).
- Yalnız GPU dostu özelliklere (`transform`, `opacity`) animasyon uygula; CLS/layout shift oluşturma.
- `@media (prefers-reduced-motion: reduce)` ile hareket azaltma tercihine tam saygı göster.
