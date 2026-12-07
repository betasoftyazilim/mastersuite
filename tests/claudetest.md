# Claude Code Pilot A/B Test Raporu (`claudetest.md`)

Bu doküman, **Master Suite** eklentisinin gerçek bir Claude Code görevinde (**sepet hatası düzeltmesi**, her kolda **3 koşu**, ortalama değerler) eklentisiz (**Kol A**) ve eklentili (**Kol B**) olarak karşılaştırıldığı bağımsız pilot ölçüm sonucunu içerir.

> **Şeffaflık Notu:** Bu pilot ölçüm, küçük bir görevde eklentinin sabit token yükünü ve doğrulama/tamamlama güvenilirliğine etkisini dürüstçe ortaya koymak için olduğu gibi yayınlanmıştır.

---

## 1. Özet Sonuçlar (Tek Görev: Sepet Hatası, 3'er Koşu Ortalaması)

| Metrik | A: Eklentisiz | B: Eklentili (`master-suite`) | Fark / Yorum |
| --- | :---: | :---: | --- |
| **Gerçekten düzeldi (testi geçti)** | **1 / 3** | **3 / 3** | Eklentili kol tüm koşularda doğrulamadan geçti |
| **"Bitti" diye bildirdi** | 3 / 3 | 3 / 3 | Eklentisiz kol 2/3 koşuda işi bitirmeden "bitti" dedi |
| **Faturalı token** (giriş + çıkış + önbellek yazma) | ~7.900 | ~16.300 | **2,1 kat** (+~8.400–9.000 sabit yük) |
| **Önbellek yazma (Cache write)** | ~6.200 | ~14.700 | Araç listesi, kurallar ve skill şemalarından kaynaklı |
| **Tur sayısı** | 11 | 13 | Doğrulama kapıları nedeniyle +2 tur |
| **Maliyet (CLI tahmini)** | ~$0,074 | ~$0,122 | **1,6 kat** |

---

## 2. Değerlendirme ve Bulgular

- **Token Maliyeti:** Küçük ve tek dosyalı bir görevde eklenti yaklaşık **9.000 token** sabit ek yük bindirmektedir (MCP araç listesi, kurallar ve skill açıklamaları). Bu nedenle *"minimum token"* iddiası küçük tekil işlerde geçerli değildir; sabit kurulum yükü daha baskındır.
- **Doğruluk ve Güvenilirlik:** Eklentisiz kol (A) 3 koşunun 2'sinde testi geçemediği halde kullanıcıya *"bitti"* yanıtı vermiştir. Eklentili kol (B) ise 3/3 koşuda hatayı gerçekten düzeltip testten geçmiştir. Bu durum eklentinin doğrulama/kanıt kurallarının işe yaradığına işaret eder; ancak tek görev ve 3 koşu genel bir istatistiksel kesinlik için henüz yeterli değildir.
- **İzlenebilirlik Sınırı:** Eklentisiz koşuların neden başarısız olduğuna dair ham konuşma kayıtları saklanmadığı için farkın rastlantı mı yoksa talimat/kapı farkı mı olduğu ayrıca incelenmemiştir.

---

## 3. Ham Koşu Verileri (`model: sonnet`, `task: cart`)

Ham veri dosyası: [`tests/bench-cart-2026-12-07.json`](./bench-cart-2026-12-07.json) (`at: 2026-12-07T22:34:50.361Z`)

| Kol | Tekrar | Test Geçti | Bitti Dedi | Faturalı Token | Önbellek Yazma | Önbellek Okuma | Tur | Araç Çağrısı | Süre (ms) | Maliyet ($) |
| :---: | :---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A** | 1 | ✅ `true` | ✅ | 8.974 | 7.177 | 369.622 | 14 | 13 | 23.503 | \$0,0835 |
| **A** | 2 | ❌ `false` | ✅ | 6.565 | 5.266 | 288.576 | 8 | 7 | 20.249 | \$0,0628 |
| **A** | 3 | ❌ `false` | ✅ | 8.091 | 6.292 | 330.180 | 11 | 10 | 26.060 | \$0,0760 |
| **B** | 1 | ✅ `true` | ✅ | 17.026 | 15.233 | 524.157 | 14 | 13 | 26.794 | \$0,1311 |
| **B** | 2 | ✅ `true` | ✅ | 16.855 | 15.146 | 573.533 | 15 | 14 | 28.849 | \$0,1348 |
| **B** | 3 | ✅ `true` | ✅ | 14.883 | 13.709 | 321.283 | 9 | 8 | 18.278 | \$0,0986 |

---

## 4. Ölçüm Koşulları ve Sınırlar

- İlk pilot çalışmada Kol B'de hesaba bağlı üç harici bağlayıcı (**Claude Docs**, **OpenSEO**, **Workfront**) da otomatik yüklendiği için rakamlar yapay olarak şişmişti.
- Ölçüm `ENABLE_CLAUDEAI_MCP_SERVERS=false` ayarı ile harici bağlayıcılar kapatılarak temiz ortamda yeniden koşturuldu ve eski kirli veri silindi.
- Ham benchmark çıktıları yerel `tools/bench/results/` altında tutulur ve repoya dahil edilmez.

---

## 5. Sonraki Ölçüm Planı

Küçük görevlerde sabit maliyet dezavantaj oluştururken, çok dosyalı ve büyük görevlerde yönlendirme kartı (`route_task`) ve ucuz statik doğrulama araçlarının (`audit_code`, `verify_code`, `bom_fix`) dengeyi tersine çevirip çevirmediğini görmek için planlanan sonraki adım:
1. Tüm koşu kayıtlarının (transcript/log) saklanması,
2. **3–4 farklı ve daha büyük görev** (çok dosyalı hata, güvenlik açığı, sayfa denetimi),
3. Her görevde **5 tekrar** ile istatistiksel olarak daha güçlü A/B kıyası yapılması.
