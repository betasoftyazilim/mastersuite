---
name: qa
description: Tests, verification, debugging, bug hunting, review, simplification, MCP/skill building; per-language test protocols.
command: "/qa, /ai-reliability, /hunt, /mcp, /test, /verify"
agents:
  - "agents/qa/qa-engineer.md"
  - "agents/qa/software-tester.md"
  - "agents/qa/ux-researcher.md"
  - "agents/qa/ui-tester.md"
  - "agents/qa/seo-auditor.md"
  - "agents/qa/zero-error-verifier.md"
  - "agents/qa/polyglot-code-reviewer.md"
  - "agents/qa/reliability-reviewer.md"
schema: "schema/orchestration.json"
---

# /qa — QA, Doğrulama ve Mühendislik Disiplini (tek hub)

> Kısa komutlar: `/qa` `/test` `/hunt` `/verify` `/mcp`. Hata ayıklama ve sadeleştirme için bu hub'ı çağırıp isteği doğal dille söyle (`discipline/` modülleri).

> Eski `testing` ve `engineering` hub'larının birleşimi. **Ne zaman ne?** tablosu aşağıda.
> **Ajanlar** (`agents/`): `qa-engineer`, `zero-error-verifier`, `polyglot-code-reviewer`. Hata avı modülü: `discipline/bug-hunter.md`.

## Ne zaman ne?

| Durum | Yap | Araç / modül |
|---|---|---|
| Kod değiştirdim, tamamlandı demeden önce | Doğrula, çıktıyı aynen raporla | `node tools/verify.js <yol>` · MCP `verify_code` · [zero-error-doctrine](discipline/zero-error-doctrine.md) |
| Dil bazlı test koşturmak | Küçük değişiklikte *normal*, sürüm öncesi *tam* protokol | `node tools/test.js <dil> <yol> --mode=normal|full` · aşağıdaki tablo |
| Hata/test kırığı var | Önce kök neden, sonra düzeltme | [systematic-debugging](discipline/systematic-debugging.md) → [root-cause-tracing](discipline/root-cause-tracing.md), [defense-in-depth](discipline/defense-in-depth.md), [condition-based-waiting](discipline/condition-based-waiting.md) |
| Henüz bulunmamış hataları ara | Statik analiz, kenar durum, bellek sızıntısı | [bug-hunter](discipline/bug-hunter.md) |
| Önemli karar / riskli değişiklik | Taze bağlamda karşı inceleme | [doubt-driven-development](discipline/doubt-driven-development.md) |
| Çalışıyor ama karmaşık | Davranışı değiştirmeden sadeleştir | [code-simplification](discipline/code-simplification.md) |
| MCP sunucusu / yeni skill yazmak | Rehbere uy | [mcp-builder](meta/mcp-builder.md), [skill-creator](meta/skill-creator.md) |
| AI güvenilirlik & kanıt kapısı | Belirsizlik etiketi ve doğrulama disiplini | [ai-reliability](ai-reliability/ai-reliability.md), [verification-before-completion](verification-before-completion/verification-before-completion.md) |
| AI Eval, E2E & Sürekli İyileştirme | Halüsinasyon/doğruluk testi + Skill Yöneticisine geri bildirim | `tools/tests/llm-evals/run_evals.js` · `tools/tests/e2e/smoke.e2e.js` · `skills/qa/bug-reports/feedback-queue.md` → `skill-manager` |
| Zayıf / sahte-yeşil test kontrolü | Kritik koşullarda mutasyon kapısı | [mutation-gate](discipline/mutation-gate.md) · `rules/qa/mutation-testing.md` |

## Temel kurallar (Iron Law)
- **Kanıtsız tamamlandı yok:** test/derleme/çalıştırma çıktısı sunulmadan görev bitmiş sayılmaz; çıktı özetlenmez, aynen aktarılır.
- **Belirlenimli sonuç:** sahte-pozitif yok, ortamlar arasında tekrarlanabilir koşu, izole test veritabanı.
- **Test piramidi:** Unit > Integration > E2E; PHPUnit/Pest ve Playwright senaryoları kurulur ve gerçekten koşturulur.
- **Aynı hata kalıbını tüm kod tabanında ara** (yalnız raporlanan satırı değil); geliştirme ≠ üretim işletim sistemiyse dosya adı büyük/küçük harf denetimi ayrı kategoridir.
- **Hata avı:** tip uyumsuzluğu, tanımsız değişken, null dereference, off-by-one; boş string, sıfıra bölme, dizi sınırı, yarış durumu. Varsayım değil, satır numarası + çalıştırma senaryosu ile kanıt.

## Dile göre test protokolleri
*Normal* = yalnız değişikliği hedefleyen hızlı doğrulama; *Tam* = tam regresyon, güvenlik ve sürüm kontrolü.

| Teknoloji | Normal | Tam |
|---|---|---|
| .NET / C# / WPF / EF Core | [netnormaltest.md](protocols/netnormaltest.md) | [nettamtest.md](protocols/nettamtest.md) |
| PHP / mini-MVC / Laravel | [phpnormaltest.md](protocols/phpnormaltest.md) | [phptamtest.md](protocols/phptamtest.md) |
| HTML / Frontend / SEO / A11y | [htmlnormaltest.md](protocols/htmlnormaltest.md) | [htmltamtest.md](protocols/htmltamtest.md) |
| Node.js / JavaScript | [nodenormaltest.md](protocols/nodenormaltest.md) | [nodetamtest.md](protocols/nodetamtest.md) |
| TypeScript | [tsnormaltest.md](protocols/tsnormaltest.md) | [tstamtest.md](protocols/tstamtest.md) |
| Python / FastAPI / Django | [pythonnormaltest.md](protocols/pythonnormaltest.md) | [pythontamtest.md](protocols/pythontamtest.md) |
| Go | [gonormaltest.md](protocols/gonormaltest.md) | [gotamtest.md](protocols/gotamtest.md) |
| Rust | [rustnormaltest.md](protocols/rustnormaltest.md) | [rusttamtest.md](protocols/rusttamtest.md) |
| Java / Spring Boot | [javanormaltest.md](protocols/javanormaltest.md) | [javatamtest.md](protocols/javatamtest.md) |
| C++ 17/20/23 | [cppnormaltest.md](protocols/cppnormaltest.md) | [cpptamtest.md](protocols/cpptamtest.md) |
| Mobil (Android / iOS) | [mobilenormaltest.md](protocols/mobilenormaltest.md) | [mobiletamtest.md](protocols/mobiletamtest.md) |
| Backend API & 3NF veritabanı | [backendnormaltest.md](protocols/backendnormaltest.md) | [backendtamtest.md](protocols/backendtamtest.md) |
| DevOps / Docker / altyapı | [devopsnormaltest.md](protocols/devopsnormaltest.md) | [devopstamtest.md](protocols/devopstamtest.md) |

`tools/test.js` yalnız 8 yığını koşturur: net, php, node/js, ts, python, go, rust, html (+ seo). Java, C++, mobil, backend ve DevOps protokollerinin ilk komutu `verify.js` / `audit.js` / `scan.js`'tir; kabul ölçütü her yerde `SONUÇ: ... FAIL=0`. Sunucu gerektiren E2E için: `tools/with_server.py`.

## Klasör haritası
- `protocols/` — 26 dil protokolü (yukarıdaki tablo)
- `discipline/` — zero-error doktrini, hata ayıklama, hata avcısı, karşı inceleme, sadeleştirme
- `meta/` — MCP sunucusu geliştirme (+ `reference/`, `scripts/`), skill üretimi
- `_dev/` — systematic-debugging skill'inin kendi deneme/baskı-testi kayıtları (çalışma sırasında okunmaz)
