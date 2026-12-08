# Project Discovery, R&D & Approval Gate (`skills/project-manager/project-discovery/`)

Load `rules/project-manager/discovery.md` and dispatch `agents/project-manager/product-researcher.md` as **Phase 0** for every new project, new module, or major feature before planning (`docs/plan.md`) or writing the first line of code.

## Decision & Processing Tree (Zero Product Files Until Approval Gate)

| Adım | Faz | Ne Yapılır? | Somut Çıktı (`docs/arge.md`) |
|---|---|---|---|
| **0** | Yeterlilik Kontrolü | Amaç, hedef kitle, kısıtlar ve beklenti net mi? Eksikse hedefli soru sor, tamamlanmadan ilerleme. | Netleştirilmiş proje özeti |
| **1** | Ar-Ge & Fikir Zenginleştirme | `web_search` / `web_fetch` ile 3–5 benzer/rakip projeyi tara; sektör standartlarını, güçlü/zayıf yönleri ve kullanıcının düşünmediği pratik fikirleri öner. | Rakip kıyas tablosu + proaktif fikir önerileri |
| **2** | Kapsam & Sınır Çıkarımı | Dahil / hariç sınırlarını çiz; MVP, Faz-2 ve Faz-3 ayrımını netleştir. | Modül listesi + MVP/Faz-2/3 + kapsam dışı |
| **3** | Varlık Envanteri | Sistemde takip edilecek tüm nesneleri, rolleri ve temel ilişkileri listele. | Varlık listesi + ilişki taslağı + öznitelik özeti |
| **4** | Genişletilebilir Veri Şeması (ERD) | Tablo alanları, tipler, kısıtlar, migration sırası, örnek veri ve Faz-2/3 uzantı noktalarını (ayar, rol, soft-delete, audit, API) kur. | ERD + alan/kısıt tablosu + genişleme noktaları |
| **5** | İşleyiş, State Machine & Pratiklik | Ekran akışları, rol bazlı süreçler ve durum geçişlerini çıkar; her akışı en az tık, akıllı varsayılan, arama/filtre, toplu işlem, geri alma ve boş/hata durumu açısından denetle. | Akış şeması + state machine + pratiklik denetimi |
| **6** | İhtimal (Edge-Case) & Risk/Varsayım | Yetki, çift/boş kayıt, eşzamanlılık, iptal/iade, büyük veri, zaman/para birimi, etki/olasılık ve varsayımları kaydet. | Edge-case & risk/varsayım matrisi + açık sorular |
| **7** | Görev Ağacı & Kabul Kriterleri | Bağımlılık sırasına göre sprint/modül kırılımı ve her görev için somut Definition of Done (DoD) hazırla (`project-manager` devri). | Görev kırılımı + DoD listesi |

- **Geri Besleme Döngüsü:** 1–7. adımların herhangi birinde yeni bir belirsizlik çıkarsa varsayım yapma; tekrar hedefli soru sorarak netleştir.
- **Sert Onay Kapısı:** Kapsam + Fikir Önerileri + ERD + Akış/Pratiklik + Risk/Edge-Case + DoD kullanıcı tarafından gözden geçirilip onaylanmadan **Kod Fazına geçilmez ve hiçbir ürün dosyası oluşturulmaz.**

## `docs/arge.md` Şablonu
```markdown
# Proje Ar-Ge, Ürün Keşfi ve Mimari Taslak — <Proje / Modül Adı>

## 1. Amaç, Hedef Kitle ve Kısıtlar
- Problem, hedef kullanıcı rolleri, teknik/iş kısıtları, başarı ölçütleri.

## 2. Benzer Projeler, Rakip İncelemesi ve Fikir Zenginleştirme
| Referans / Rakip | Güçlü Yönler (Alınacak) | Zayıf Yönler (Kaçınılacak) | Bizim Farkımız |
|---|---|---|---|
- **Proaktif Pratik Özellik Önerileri:** (Kullanıcının ilk metninde geçmeyen ama sektörde değer yaratan öneriler)

## 3. Kapsam ve Sınırlar (MVP / Faz-2 / Faz-3)
- **MVP (Şimdi):** ...
- **Faz-2 / Faz-3 (Gelecek):** ...
- **Kapsam Dışı:** ...

## 4. Varlık Envanteri ve Genişletilebilir Veri Şeması (ERD)
- **Varlıklar & İlişkiler:** ...
- **Tablo / Alan / Kısıt Özeti + Migration Sırası + Örnek Veri Planı:** ...
- **Gelecek Uzantı Noktaları (Kırmadan Büyüme):** (Ayar/parametre yapısı, rol/şube genişlemesi, soft-delete, audit, webhook/API hazırlığı)

## 5. İşleyiş Akışları, Durum Geçişleri ve Pratiklik Denetimi
- **Rol Bazlı Akışlar & State Machine:** ...
- **Pratiklik Kontrolü:** En az tık, akıllı varsayılanlar, hızlı arama/filtre/sıralama, toplu işlem, geri alma/iptal, boş/yükleniyor/hata ekranları, mobil/masaüstü ergonomi.

## 6. İhtimal (Edge-Case), Risk ve Varsayım Matrisi
| Senaryo / Risk / Varsayım | Etki / Olasılık | Önlem / Sistem Davranışı |
|---|---|---|

## 7. Görev Ağacı ve Kabul Kriterleri (DoD)
- Bağımlılık sırasına göre faz/görev listesi ve her görev için somut "bitti" kriteri (`docs/plan.md` girdisi).

## 8. Onay Kapısı Kontrol Listesi
- [ ] Kapsam ve zenginleştirilmiş fikir önerileri onaylandı
- [ ] Varlıklar, genişletilebilir ERD ve akışlar/state machine onaylandı
- [ ] Riskler, varsayımlar, açık sorular ve kabul kriterleri (DoD) kapatıldı
```
