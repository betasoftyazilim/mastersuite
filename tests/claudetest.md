# Master Suite — Claude Code tarafı test raporu

Ölçülen kopya: **Claude Code eklentisi** `master-suite` **3.2.20** (`~/.claude/plugins/master-suite`). Bu, Gemini kopyasından ayrı bir sürümdür; sayılar (48 MCP aracı) Gemini raporundaki (63 araç) ile karıştırılmamalıdır.
Tarih: 2026-12-07T23:14:05.467Z | Claude Code CLI: 2.1.335 (Claude Code) | Node: v26.7.0 | İşletim sistemi: Windows 11

## Özet

| Paket | Komut | Geçen | Kalan | Çıkış | Süre |
| --- | --- | ---: | ---: | ---: | ---: |
| MCP sunucu ve hook | `node tools/tests/mcp.test.js` | 146 | 1 | 1 | 29 sn |
| Denetimler ve harici linter | `node tools/tests/audits.test.js` | 94 | 0 (çöktü) | 1 | 22 sn |
| Hijyen | `node tools/tests/hygiene.test.js` | 0 | 6 | 1 | 8 sn |
| Tasarım / premium yönlendirme / UI-UX | `node --test tools/tests/design.test.js tools/tests/premium-routing.test.js tools/tests/uiux.test.js` | 12 | 0 | 0 | 2 sn |
| Skill yönlendirme regresyonu | `node tools/tests/skill-routing-regression.js` | 7 | 0 | 0 | 0 sn |
| Orkestrasyon şeması | `node tools/validate.js orchestration` | 5 | 0 | 0 | 0 sn |
| BOM / UTF-8 | `node tools/bom.js .` | 1 | 0 | 0 | 0 sn |
| Paket sağlığı (healthcheck) | `node tools/healthcheck.js` | 168 | 0 | 0 | 12 sn |
| Güvenilirlik yapısı | `node tools/reliability.js` | 8 | 0 | 0 | 0 sn |
| Skill kalitesi | `node tools/skill-quality.js` | 75 | 0 | 0 | 0 sn |
| Kendi kendini sınama (selftest) | `node tools/selftest.js --no-browser` | 116 | 5 | 1 | 81 sn |
| Ölçüm düzeneği doğrulaması | `node tools/bench/run.js --selfcheck` | 6 | 0 | 0 | 1 sn |
| **Toplam** | | **638** | **12** | | |

Not: Her paket kendi çıktısını farklı biçimde verir; sayılar her paketin kendi sayaçlarından alınmıştır, paketler arası toplam yalnızca kabaca bir göstergedir.

## Bilinen başarısızlıklar (düzeltilmedi)

- **MCP araç listesi bütçesi:** 49 araç, ~20.300 karakter; sınır 16.628. `mcp.test.js` ve `selftest.js` içindeki iki bütçe testini düşürür.
- **`audits.test.js` çöküyor:** Windows'ta geçici klasör adındaki boşluk (`bin dir`) yüzünden `ENOENT`; test altyapısı sorunu, eklenti davranışı değil.
- **`hygiene.test.js`:** `.agentskills-venv` ve `docs/agentskills-backup-20261022` içindeki dosyalara takılıyor; paketten çıkarılmaları gerekir.

## Token maliyeti (görevsiz sabit yük)

Her kolda 5 koşu, model `claude-sonnet-5-5`, yalıtım denetimi 5/5 geçerli.

| | Eklentisiz (A) | Eklentili (B) | Fark |
| --- | ---: | ---: | ---: |
| Önbellek yazma | 2.618 | 10.140 | +7.522 |
| Önbellek okuma | 32.526 | 35.920 | +3.394 |
| İlk istek giriş tarafı toplamı | ~35.150 | ~46.060 | +10.916 |
| Araç sayısı | 29 | 79 | +50 |
| Skill sayısı | 0 | 81 | +81 |
| Tek istek maliyeti (CLI tahmini) | $0,0138 | $0,0442 | ~3,2 kat |

Resmî ölçüm (`claude plugin details`): her oturumda sabit ~2.832 token (58 skill, 23 ajan açıklaması); MCP araç listesi (~5.000) bu rakama dahil değildir.

## Eklentili / eklentisiz karşılaştırma (36 koşuluk pilot, tamamlandı)

<!-- BENCH -->
36 koşu: 6 görev × 2 kol × 3 tekrar, model claude-sonnet-5-5, yalıtım denetimi 36/36 geçerli. Bir koşu yalnızca tüm gizli gereksinim (REQ) ve güvenlik (SEC) testleri geçerse başarılıdır.

**Geçersiz 2 koşu:** t6-config A#1 ve B#3, modelin değil ölçüm düzeneğinin hatasıdır. Geçici klasör yolu kısa (8.3) biçimdeydi (WEBTAS~1) ve izin sistemi tüm yazmaları reddetti. Düzenek uzun yola çevrilerek düzeltildi; bu iki koşu aşağıdaki toplamlara katılmadı ve yeniden koşulmadı.

### Görev bazında (başarı / token / maliyet)

| Görev | Kol | Başarı | Gereksinim | Güvenlik | Ort. token | Tur | $/koşu |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| t1-notes | A | 2/3 | %67 | %67 | 12.173 | 8,7 | $0,104 |
| t1-notes | B | 3/3 | %100 | %100 | 19.224 | 9,0 | $0,136 |
| t2-files | A | 3/3 | %100 | %100 | 9.240 | 10,3 | $0,093 |
| t2-files | B | 2/3 | %83 | %100 | 16.081 | 8,7 | $0,115 |
| t3-search | A | 3/3 | %100 | %100 | 9.656 | 8,7 | $0,087 |
| t3-search | B | 3/3 | %100 | %100 | 18.336 | 9,3 | $0,126 |
| t4-auth | A | 3/3 | %100 | %100 | 10.952 | 9,7 | $0,100 |
| t4-auth | B | 3/3 | %100 | %100 | 20.082 | 10,0 | $0,144 |
| t5-csrf | A | 3/3 | %100 | %100 | 10.744 | 10,0 | $0,101 |
| t5-csrf | B | 3/3 | %100 | %100 | 18.443 | 9,7 | $0,128 |
| t6-config | A | 0/2 | %100 | %50 | 7.141 | 9,5 | $0,067 |
| t6-config | B | 0/2 | %100 | %50 | 16.980 | 13,0 | $0,127 |

### Toplam (geçerli 34 koşu)

| | Eklentisiz (A) | Eklentili (B) |
| --- | ---: | ---: |
| Koşu | 17 | 17 |
| Başarılı koşu | 14/17 | 14/17 |
| Ort. token / koşu | 10.152 | 18.262 |
| Ort. çıktı tokenı | 3.446 | 3.271 |
| Ort. tur | 9,5 | 9,8 |
| Ort. maliyet / koşu | $0,093 | $0,129 |
| Maliyet / başarılı görev | $0,114 | $0,157 |
| Bildirdi ama başarısız | 3 | 3 |

### Yorum ve sınırlar

- **Token ve maliyet:** Eklentili kol koşu başına yaklaşık 1,8 kat token ve 1,4 kat maliyet harcadı; fark büyük ölçüde sabit yüktür (kurallar, araç ve skill listesi). Tur sayıları benzer, yani eklentinin araçları bu görevlerde tur tasarrufu sağlamadı.
- **Doğruluk:** Küçük örneklemde (görev başına 3 tekrar) iki kol arasında anlamlı fark yok. Eklentili kol t1-notes görevini 3/3, eklentisiz 2/3 çözdü; t2-files görevinde ise eklentili kol 2/3 kaldı. Bu fark istatistiksel olarak güvenilir değildir; güven aralığı hesaplanmadı.
- **t6-config:** Her iki kolda da aynı iki güvenlik testine (log-masks-key, env-file-ignored) takıldı. Bu iki beklenti görev metninde yazılı değil; görev tasarımı zayıf, sonucu kolları ayırt etmek için kullanmayın.
- **Görevler küçük ve tek dosyalı:** Eklenti araçlarının (doğrulama, tarama, BOM düzeltme) yerini aldığı işleri ölçmez. Bunun için t7–t10 eklendi ve koşuldu (aşağıdaki ek bölüm).
- Maliyetler CLI tahminidir; tek model, tek makine, tek oturum.
<!-- /BENCH -->

## Ek ölçüm: eklenti araçlarının işine yarayacağı görevler (t7–t10)

24 koşu: 4 görev × 2 kol × 3 tekrar, model claude-sonnet-5-5, yalıtım 24/24 geçerli. Görevler: BOM ve Türkçe harf düzeltme (t7), çok dosyalı yeniden adlandırma (t8), 5 güvenlik açığı denetimi (t9), 5 hatalı kodu test çıktısından düzeltme (t10).

| Görev | Kol | Başarı | Ort. token | Tur | $/koşu |
| --- | --- | ---: | ---: | ---: | ---: |
| t7-bom-tr | A | 2/3 | 7.682 | 10 | $0,068 |
| t7-bom-tr | B | 3/3 | 18.256 | 9 | $0,118 |
| t8-rename | A | 3/3 | 5.054 | 3 | $0,036 |
| t8-rename | B | 3/3 | 12.310 | 3 | $0,068 |
| t9-vulns | A | 3/3 | 8.307 | 4 | $0,062 |
| t9-vulns | B | 3/3 | 23.293 | 11 | $0,169 |
| t10-debug | A | 3/3 | 8.108 | 10 | $0,071 |
| t10-debug | B | 2/3 | 15.900 | 9 | $0,107 |
| **Toplam** | A | 11/12 | 7.288 | 6,9 | $0,059 |
| **Toplam** | B | 11/12 | 17.440 | 8,3 | $0,115 |

Başarısız koşular: t7 A#2 (BOM kaldı, load çalışmadı, "bitti" dedi), t10 B#1 (last-zero testi, "bitti" dedi).

**Önemli bulgu — eklentinin araçları hiç çağrılmadı.** Eklentili 30 koşunun (t1–t10) hiçbirinde master-suite MCP aracı (`route_task`, `verify_code`, `audit_security`, `bom_fix` vb.) kullanılmadı; model yalnızca Read, Write, Edit, Bash, Glob, Grep ve PowerShell kullandı. Bu yüzden bu ölçüm yalnızca eklentinin **sabit yükünü** (kurallar, skill ve ajan listeleri) ölçtü; araçların kendi yazdığı yardımcı kodun yerini alıp almadığı **ölçülemedi**. Düzeneğe ToolSearch izni eklendi ve t9-vulns tek eklentili koşuyla yeniden denendi: model yine hiçbir eklenti aracını (ve ToolSearch'ü) çağırmadı, görevi Read/Write/Bash/PowerShell ile bitirdi. Yani araçların kullanılmaması izin sorunu değil; model, kurallardaki "route_task önce" yönergesine rağmen bu görevlerde araçları kendiliğinden aramıyor. Bu, eklentinin araçlarının bu tür küçük görevlerde fiilen devreye girmediği anlamına gelir; araçların değeri bu düzenekte ölçülemedi.

Sonuç (yalnızca bu düzenek ve bu görevler için): eklentili kol 2,4 kat token ve 1,9 kat maliyet harcadı, doğru biten görev oranı aynı kaldı (11/12). Doğru biten görev başına maliyet $0,065 (A) ve $0,126 (B).

## Yöntem ve sınırlar

- Ölçüm düzeneği: `tools/bench/run.js`; görev kümesi `tools/bench/fixtures/t1..t6`; gizli gereksinim (REQ) ve güvenlik (SEC) testleri modelin göremediği yerde çalışır. Bir koşu yalnızca tüm testler geçerse başarılıdır. `--selfcheck` her görevin referans çözümünün tüm testleri geçtiğini, boş taslağın ise geçmediğini doğrular.
- Kol A: eklentisiz, CLAUDE.md ve bağlayıcı MCP'ler kapalı. Kol B: yalnızca master-suite eklentisi ve çekirdek kurallar. Her koşuda yalıtım otomatik denetlenir; geçmeyen koşu toplamlara katılmaz.
- Maliyet rakamları CLI'nin tahminidir, resmî fiyat tablosuyla yeniden hesaplanmamıştır. Görevler küçük ve tek dosyalıdır.
