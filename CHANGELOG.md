# Changelog

## 3.2.82 — 2026-12-28
- Updated README.md, glama.json, package.json, server.json, smithery.yaml (+1 more)

## 3.2.81 — 2026-12-28
- Updated .github/pages/assets/css/site.css, .github/pages/assets/img/og-cover.png, .github/pages/assets/js/site.js, .github/pages/data/site-data.json, .github/pages/index.html (+1 more)

## 3.2.80 — 2026-12-28
- Updated .github/pages/assets/css/site.css, .github/pages/assets/js/site.js, .github/pages/data/site-data.json, .github/pages/index.html, tools/build_pages_data.js

## 3.2.79 — 2026-12-28
- Updated .github/pages/assets/css/site.css, .github/pages/assets/img/architecture-diagram.svg, .github/pages/assets/img/og-cover.svg, .github/pages/assets/js/site.js, .github/pages/data/site-data.json (+2 more)

## 3.2.78 — 2026-12-28
- Updated .github/pages/assets/css/bootstrap.min.css, .github/pages/assets/css/site.css, .github/pages/assets/img/architecture-diagram.svg, .github/pages/assets/img/logo.svg, .github/pages/assets/img/og-cover.svg (+10 more)

## 3.2.77 — 2026-12-28
- Updated .github/stats/clones-badge.json, .github/stats/total-downloads-badge.json, .github/stats/traffic.json, .github/workflows/traffic-counter.yml, README.md (+1 more)

## 3.2.76 — 2026-12-28
- Updated README.md

## 3.2.75 — 2026-12-28
- Updated .github/workflows/release.yml, README.md

## 3.2.74 — 2026-12-28
- Updated plugin.json, tools/brain/m2-hook-arch/host_sync.js, tools/bump_version.js, tools/hook.js, tools/tests/memory-brain.test.js

## Unreleased — 2026-12-28
- Added Command Brain (`tools/brain_command.js`) and shared memory core (`tools/lib/brain.js`): unified `0->6` pipeline (`M0` Min-Token Gate, `M1` Router, `M2` Hook + `H7` Architecture Gate, `M3` Memory & Directives, `M4` Research/Approval, `M5` Hygiene, `M6` Observability/Portability)
- Added single MCP gateway `command_brain` (`tools/mcp/learn_tools.js`) with modes `run | pulse | directive | directives | downvote | archive | handoff`
- Added `tools/brain/` modular folder tree (`m0-token-handoff/`, `m1-router/`, `m2-hook-arch/`, `m3-memory/`, `m4-evolve/`, `m5-hygiene/`, `m6-observability/`) keeping root CLI paths stable
- Added `tools/brain/m0-token-handoff/rollover.js` (`>=10` `auto-handoff` consolidation into verified `master-ozet.md` -> grouped `CreateConversation` -> automatic JSON+MD backup -> `UpdateConversation` archive default or `DeleteConversation` with `--confirm-delete`)
- Added hybrid sub-context policy (`preferSubcontext` in `M0`) and `conversationGroupId` grouping in `tools/brain_handoff.js` / `rollover.js`; fixed empty `apiUrl: ''` fallback bug (`!== undefined`)
- Added Phase-0 Project-Start Gate (`evaluateProjectDiscoveryGate()` in `tools/brain_command.js`): detects new/large projects (`ask-discovery` -> `docs/arge.md` -> `await-project-start` -> `execute`) without false positives on small fixes
- Added full autonomous brain modules (Gaps 1-8): native `plan-project` Turkish kickoff keywords (`schema/orchestration.json`), `tools/brain/dispatch.js`, `tools/brain/m4-evolve/project_bootstrap.js`, `tools/brain/m2-hook-arch/verify_matrix.js` (runtime checks + snapshot checkpoints), `tools/brain/m5-hygiene/resolve_conflict.js`, `tools/brain/m6-observability/roi_report.js`, `tools/brain/m6-observability/schema_feed.js`, `applyBudget()` (`output-filter.js`), `findGlobalLeakRisk()` (`brain.js` + `learn_tools.js` PII guard), and `recommendedModel`/`outputBudgetChars`/proxy `%` (`brain_command.js`)
- Added `tools/brain/m4-evolve/skill_deficiency.js` (`decision: 'upgrade-skill'`): detects user complaints of half-done/skipped work by an existing skill (with question false-positive guards), plans research (`context7`/web) + `CB3` approval targeting the existing skill path, and queues upgrades for `brain_evolve.js --verify`
- Added `tools/brain/m2-hook-arch/structure_check.js` enforcing fixed project priorities (`1. Tasarım`, `2. Güvenlik`, `3. Derli Toplu Klasör Ağacı`) and warning on flat-pile themes/folders automatically
- Added `tools/brain/m6-observability/result_gate.js` post-result control gate (`accepted` -> deliver | `retry` -> loop back to `CB2`, max 3 | `escalate` -> ask owner), upgraded with `evidenceVerified` (6th required check) and `independentQa` (`authorRole !== verifierRole`)
- Added `tools/brain/m4-evolve/skill_index.js` persistent inverted skill index (`~/.master-suite/skill-index.json`) and overlap/collision detector wired into `tools/brain_gap.js`
- Added `tools/brain/m3-memory/brain_db.js` (11-table `node:sqlite` + `FTS5` + `WAL` database at `~/.master-suite/brain.db`, storing metadata-only index for `skills/rules/agents` without full `.md` bodies) and real-time `tools/brain/m3-memory/memory_logger.js` wired into `brain.js`, `brain_command.js`, `brain_handoff.js`, `rollover.js`, `result_gate.js`, `project_bootstrap.js`, and `skill_deficiency.js`
- Added `tools/brain/m3-memory/task_queue.js` non-blocking instruction queue (now backed by `brain.db` `task_queue` table with JSON fallback) and upgraded `brain.db` schema to `v3` (`16` tables: `schema_meta`, `task_queue`, `error_fingerprints`, `checkpoints_log`, and `skill_incidents` tracking `half-done | directive-violation | missing | upgrade` across `skill_deficiency.js`, `brain_command.js`, `brain_gap.js`, and `brain_evolve.js`)
- Wired the 4 remaining live `brain.db` writers: `project_instructions` (`brain.js` + `brain_db.js --sync`), `error_fingerprints` (`hook.js`), `architecture_decisions` (`project_bootstrap.js` + `brain_db.js --sync` / `--adr`), and `context_summaries` (`brain_handoff.js`)
- Upgraded `brain.db` schema to `v4` (`21` tables + `4` `FTS5`): added `token_history` (`token_telemetry.js`), `verification_runs` (`common.js emit()`), `file_hotspots` (`hook.js`), `research_cache` (`TTL` cache in `context7_docs`/`web_search`), and `research_logs` + `research_fts` (Araştırma Kayıtları in `context7_docs`, `web_search`, `project_bootstrap.js`, and `brain_db.js --sync/--research`)
- Added `tools/brain_handoff.js` (lossless new-context handoff via `ConversationService/CreateConversation` with `O_EXCL` single-tab lock, `>=60%` `M0` threshold and `PreCompact` auto-handoff hook)
- Added `tools/brain_gap.js`, `tools/brain_evolve.js`, `tools/memory_hygiene.js`, `tools/memory_report.js` (`--html`, `--export`, `--import`) and `tools/tests/memory-brain.test.js`
- Updated `tools/hook.js` (`SessionStart` directives, global+project lessons with domain aliases, single-error `[BRAIN LEARN]` signal) and `tools/lib/orchestration.js` (card directives/lessons/gapHint)

## 3.2.73 — 2026-12-24
- Updated README.md

## 3.2.72 — 2026-12-24
- Updated skills/code/html/design/archetypes/archetypes.json, skills/code/html/design/components.md, skills/code/html/design/elements/registry.json, skills/code/html/design/elements/tokens-presets.css, skills/code/html/design/references/github-150-sources.json (+7 more)

## 3.2.71 — 2026-12-13
- Updated skills/code/html/design/components.md, skills/code/html/design/review.md, tools/hook.js, tools/lib/output-filter.js, tools/mcp_server.js (+1 more)

## 3.2.70 — 2026-12-13
- Updated README.md

## 3.2.69 — 2026-12-13
- Updated tools/mcp/learn_tools.js

## 3.2.68 — 2026-12-13
- Updated .cursor/rules/master-suite.mdc, .windsurfrules, AGENTS.md, GEMINI.md, tools/hook.js

## 3.2.67 — 2026-12-13
- Updated .cursor/rules/master-suite.mdc, .windsurfrules, AGENTS.md, GEMINI.md, tools/hook.js

## 3.2.66 — 2026-12-13
- Updated .cursor/rules/master-suite.mdc, .windsurfrules, AGENTS.md, GEMINI.md, tools/hook.js

## 3.2.65 — 2026-12-13
- Updated tools/hook.js

## 3.2.64 — 2026-12-13
- Updated tools/hook.js

## 3.2.63 — 2026-12-13
- Updated hooks/hooks.json, tools/hook.js

## 3.2.62 — 2026-12-13
- Updated README.md, companents/libs/choices/choices.min.css, companents/libs/choices/choices.min.js, companents/presets/corporate-showcase.css, companents/presets/ecommerce-clean.css (+9 more)

## 3.2.61 — 2026-12-08
- Updated CATALOG.md, README.md, agents/project-manager/product-researcher.md, agents/project-manager/project-manager.md, agents/project-manager/software-project-manager.md (+17 more)

## 3.2.60 — 2026-12-08
- Updated CATALOG.md, hooks/hooks.json, rules/project-manager/sdd.md, rules/qa/mutation-testing.md, schema/orchestration.json (+10 more)

## 3.2.59 — 2026-12-08
- Updated CATALOG.md, rules/code/supply-chain.md, schema/orchestration.json, skills/project-manager/SKILL.md, skills/project-manager/rule-harvester/rule-harvester.md (+5 more)

## 3.2.58 — 2026-12-08
- Updated agents/project-manager/skill-manager.md, rules/core.md, tools/validate.js

## 3.2.57 — 2026-12-08
- Updated tools/mcp/dev_tools.js, tools/mcp/integrations_tools.js

## 3.2.56 — 2026-12-08
- Updated README.md, tests/chatgpttest.md, tests/evaluations.md

## 3.2.55 — 2026-12-08
- Updated README.md

## 3.2.54 — 2026-12-08
- Updated tools/tests/hygiene.test.js

## 3.2.53 — 2026-12-08
- Updated tools/lib/orchestration.js

## 3.2.52 — 2026-12-08
- Updated tools/token_telemetry.js

## 3.2.51 — 2026-12-08
- Updated CATALOG.md, README.md, package.json, tools/catalog_builder.js, tools/mcp/integrations_tools.js (+1 more)

## 3.2.50 — 2026-12-08
- Updated README.md

## 3.2.49 — 2026-12-08
- Updated agents/project-manager/skill-manager.md, qa-testing/README.md, rules/qa/qa.md, schema/orchestration.json, skills/qa/SKILL.md (+6 more)

## 3.2.48 — 2026-12-08
- Updated agents/project-manager/skill-manager.md, qa-testing/README.md, qa-testing/bug-reports/TEMPLATE.md, qa-testing/bug-reports/feedback-queue.md, qa-testing/e2e/smoke.e2e.js (+6 more)

## 3.2.47 — 2026-12-08
- Updated GEMINI.md, agents/code/backend-developer.md, agents/code/developer.md, agents/code/dotnet-architect.md, agents/code/frontend-developer.md (+489 more)

## 3.2.46 — 2026-12-08
- Updated README.md, skills/code/backend/backend-api-expert.md, skills/code/backend/security-expert.md, skills/code/backend/sql-database-expert.md, skills/code/polyglot/go.md (+3 more)

## 3.2.45 — 2026-12-08
- Updated README.md, tests/evaluations.md

## 3.2.44 — 2026-12-08
- Updated README.md

## 3.2.43 — 2026-12-08
- Updated tests/README.md, tests/evaluations.md

## 3.2.42 — 2026-12-08
- Updated README.md

## 3.2.41 — 2026-12-08
- Updated tests/README.md, tests/geminitest.md, tools/bump_version.js

## 3.2.40 — 2026-12-08
- Automated release update

## 3.2.39 — 2026-12-08
- Automated release update

## 3.2.38 — 2026-12-08
- Automated release update

## 3.2.37 — 2026-12-08
- Automated release update

## 3.2.36 — 2026-12-08
- Automated release update

## 3.2.35 — 2026-12-08
- Automated release update

## 3.2.34 — 2026-12-08
- Automated release update

## 3.2.33 — 2026-12-08
- Automated release update

## 3.2.32 — 2026-12-08
- Automated release update

## 3.2.31 — 2026-12-08
- Automated release update

## 3.2.30 — 2026-12-08
- Automated release update

## 3.2.29 — 2026-12-08
- Automated release update

## 3.2.28 — 2026-12-08
- Automated release update

## 3.2.27 — 2026-12-08
- Automated release update

## 3.2.26 — 2026-12-08
- Automated release update

## 3.2.25 — 2026-12-08
- Automated release update

## 3.2.24 — 2026-12-07
- Automated release update

## 3.2.23 — 2026-12-07
- Automated release update

## 3.2.22 — 2026-12-07
- Automated release update

## 3.2.21 — 2026-12-07
- Automated release update

## 3.2.20 — 2026-12-07
- Automated release update

## 3.2.19 — 2026-12-07
- Automated release update

## 3.2.18 — 2026-12-07
- Automated release update

## 3.2.17 — 2026-12-07
- Automated release update

## 3.2.16 — 2026-12-07
- Gemini'den hook ders enjeksiyonu ve promoted_rules.md alindi

## 3.2.15 — 2026-12-07
- Gemini ile tam karsilastirma: kapsamli olan taraf esitlendi; proje ozel skill (vetro-git) ve proje adi referanslari kaldirildi

## 3.2.14 — 2026-12-07
- suite sync komutu: Gemini kopyasindan yeni dosyalari ezmeden esitle

## 3.2.13 — 2026-12-07
- Gemini kopyasindan yeni dosyalari ezmeden esitleme araci eklendi (kuru calistirma, --apply, --ack)

## 3.2.12 — 2026-12-07
- skills tdd/handoff: Gemini'ye ozgu command alani kaldirildi

## 3.2.11 — 2026-12-07
- skills: tdd ve handoff (Gemini kopyasindan, yalniz kullanici cagirir)

## 3.2.10 — 2026-12-07
- core.md: hata arama oncesi recall_lessons, dogrulanmis cozum sonrasi record_lesson kurali

## 3.2.9 — 2026-12-07
- hook.js: Edit/Write sonrasi sozdizimi denetimi (json, js, php, py); tsconfig/.vscode JSON atlanir, PHP Prolocal yolu

## 3.2.8 — 2026-12-07
- Gemini kopyasindan: 64 yeni dosya (seotools, 11 skill, go/security kural, dev/learn MCP araclari), seo-expert+orchestration seotools baglantisi, .mcp.json MAX_CHARS=4000, psi.js anahtarsiz CrUX

## 3.2.7 — 2026-12-07
- SessionStart hook: Graphify (graphifyy, uv tool) offline code graph rebuilt in background; MASTER_SUITE_GRAPHIFY=0 disables

## 3.2.6 — 2026-11-15
- verify.js: monorepo ust dizin tsc/bin aramasi; ui/uiux/patterns/encoding: .eta .ejs .njk .hbs sablon destegi; ui.js ROW-WRAPPER sablon ifadeli class atlanir

## 3.2.5 — 2026-11-15
- html.md: sablon katman mimarisi (layout/sayfa/bolum partial/bilesen) kurali eklendi

## 3.2.4 — 2026-11-13
- rust.md: cargo-mutants (opsiyonel mutasyon testi) eklendi

## 3.2.3 — 2026-11-13
- rust.md: cargo-fuzz (parser/protokol fuzzing) + cargo-nextest/cargo-llvm-cov referansi eklendi

## 3.2.2 — 2026-10-30
- project-manager: vetro-git modülü (VetroPanel oturum dalları ve GitHub yönetimi)

## 3.2.1 — 2026-10-22
- net.md: sahip tekrar eden düzeltmeleri (yerel görünüm, ekran boyutları, ayar anahtarları, sekme, modal gölge yok) madde 10-17

