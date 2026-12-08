# QA Testing & AI Evaluation (`qa-testing/`)

Kalite güvence, yapay zeka yanıt doğruluğu/halüsinasyon testleri, E2E otomasyon ve sürekli `skills/` + `rules/` + `tools/` iyileştirme merkezi.

## Klasör Yapısı
- `llm-evals/` — Yapay zeka yanıt doğruluğu, yönlendirme isabeti ve halüsinasyon kapısı testleri (`node qa-testing/llm-evals/run_evals.js`).
- `e2e/` — Eklenti ve uygulama arayüzü uçtan uca otomasyon testleri (`node qa-testing/e2e/smoke.e2e.js`).
- `bug-reports/` — Hata kayıtları, prompt/kural iyileştirme notları ve **Skill Yöneticisi (`agents/project-manager/skill-manager.md`)** bildirim kuyruğu (`feedback-queue.md`).

## Sürekli İyileştirme Döngüsü
`QA Ekibi (llm-evals / e2e / canlı test)` → `bug-reports/feedback-queue.md` → `Skill Yöneticisi (skill-manager)` → `skills/ + rules/ + tools/ güncellemesi` → `Yeniden Test & Kapanış`
