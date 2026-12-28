# Master-Suite `tools/brain/` — Komuta Beyni ve Alt Motorlar

Bu klasör, mevcut MCP/hook/CLI kök yollarını bozmadan (`tools/brain_*.js`, `tools/memory_*.js`, `tools/lib/*.js`) Komuta Beyni ve 7 alt motoru modüler klasörler altında toplar.

| Klasör | Motor | Sorumluluk |
|---|---|---|
| `m0-token-handoff/` | **M0** | Min-Token kapısı, `brain_handoff.js` (`≥%60`) ve `rollover.js` (10 bağlam sonrası özet + yeni bağlam + eski `auto-handoff` bağlamlarını temizleme) |
| `m1-router/` | **M1** | Türkçe `fold()`, 25 niyet, 19 domain, tek kart yönlendirme |
| `m2-hook-arch/` | **M2** | Sır kalkanı, `O_EXCL`, `[BRAIN LEARN]`, `PreCompact` devir ve `H7` mimari kapısı |
| `m3-memory/` | **M3** | Global+proje dersleri, direktifler, Jaccard dedup, `≥2` oturum terfi |
| `m4-evolve/` | **M4** | Skill boşluk tespiti, `scope-drift`, `CB3` beyin onayı ve `brain_evolve` doğrulama kapısı |
| `m5-hygiene/` | **M5** | 4 fazlı uyku/hijyen denetimi (varsayılan `--dry-run`, çelişki elle incelenir) |
| `m6-observability/` | **M6** | Sağlık raporu (`--html`), metrik özeti ve güvenli JSON yedek/aktarım |

## Hibrit Alt-Bağlam ve 10-Bağlam Konsolidasyonu (Rollover)

- Ağır arama/log/test/çoklu dosya işleri önce alt bağlamda (`invoke_subagent`) çalışır (`M0`: `preferSubcontext: true`); ana sohbet `≥%60` olunca `brain_handoff.js --open` temiz devir sekmesi açar ve `UpdateConversation(conversationGroupId)` ile ortak grupta toplar.
- Yalnızca `["auto-handoff", "master-suite"]` etiketli ve aynı `projectId` içindeki bağlamlar sayılır; ilgisiz kullanıcı sohbetlerine dokunulmaz.
- Sıra kesindir: önce `master-ozet.md` yazılıp doğrulanır -> `CreateConversation` ile yeni kök bağlam açılır ve gruplanır -> **`rollover-yedek-<proje>-<tarih>.json/.md`** yedeği alınıp doğrulanır -> ancak ondan sonra eski `auto-handoff` bağlamları temizlenir.
- Varsayılan güvenli mod `archive` (`UpdateConversation`). Kalıcı silme (`DeleteConversation`) yalnızca açık `--confirm-delete` veya `MASTER_SUITE_ROLLOVER_DELETE=1` onayıyla çalışır.
