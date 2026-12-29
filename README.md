# Master Suite — Minimum-Token Engineering, UI/UX, SEO & Security Plugin

[![Master Suite CI](https://github.com/betasoftyazilim/mastersuite/actions/workflows/ci.yml/badge.svg)](https://github.com/betasoftyazilim/mastersuite/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/betasoftyazilim/mastersuite?style=flat)](https://github.com/betasoftyazilim/mastersuite/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/betasoftyazilim/mastersuite?style=flat)](https://github.com/betasoftyazilim/mastersuite/network/members)
[![GitHub last commit](https://img.shields.io/github/last-commit/betasoftyazilim/mastersuite?style=flat)](https://github.com/betasoftyazilim/mastersuite/commits/main)
[![GitHub release](https://img.shields.io/github/v/release/betasoftyazilim/mastersuite?style=flat)](https://github.com/betasoftyazilim/mastersuite/releases)
[![GitHub downloads](https://img.shields.io/github/downloads/betasoftyazilim/mastersuite/total?style=flat)](https://github.com/betasoftyazilim/mastersuite/releases)
[![Total Clones](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/betasoftyazilim/mastersuite/main/.github/stats/clones-badge.json&style=flat)](https://github.com/betasoftyazilim/mastersuite/graphs/traffic)
[![Total Installs](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/betasoftyazilim/mastersuite/main/.github/stats/total-downloads-badge.json&style=flat)](https://github.com/betasoftyazilim/mastersuite/releases)
[![Glama MCP Server](https://glama.ai/mcp/servers/betasoftyazilim/mastersuite/badges/score.svg)](https://glama.ai/mcp/servers/betasoftyazilim/mastersuite)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-betasoftyazilim-mastersuite-80843e14/badge.svg)](https://www.tensorblock.co/mcp/servers/github-betasoftyazilim-mastersuite-80843e14)


**Showcase & Schema Explorer (TR / EN):** [betasoftyazilim.github.io/mastersuite](https://betasoftyazilim.github.io/mastersuite/) · **MCP Directory:** [Glama MCP Server](https://glama.ai/mcp/servers/betasoftyazilim/mastersuite) (browse tools, quality score & test online with [MCP Inspector](https://glama.ai/mcp/inspector))

**Verified:** 290 assertions, 0 failed, 0 skipped (Windows & Ubuntu CI)

**AI Validation:** Independently tested with [Gemini](tests/geminitest.md), [Claude](tests/claudetest.md) & [ChatGPT](tests/chatgpttest.md) — AI review log: [Evaluations](tests/evaluations.md) (8.8/10 – 98/100)

**Benchmark:** [`benchmark-overhead.test.js`](tools/tests/benchmark-overhead.test.js) → 76 tools (29,887 chars) → 10 tools (4,842 chars) = **-83.8% schema overhead**

**Latest Release:** [`CHANGELOG.md`](./CHANGELOG.md) (automated releases with `.zip`/`.tar.gz` archives via [`release.yml`](./.github/workflows/release.yml)) — **76 MCP tools**, `MASTER_SUITE_LITE=1` (`-83.8%`), 6-domain symmetric `skills/` (12 `SKILL.md` hubs) + `rules/` + `agents/` architecture, standalone `mcp/` hub (13 MCP folders, incl. `obscura/`), **26 schema files** (19 domains, 21 `schema/domains/*.json`), **37 specialized agents** (`PM -> Coder -> Tester -> Security Expert` + `skill-manager`), **51 rules**, M0–M6 Command Brain (`brain.db` v4), native Antigravity compatibility, and built-in `llm-evals` + `e2e` suites.

Multi-platform engineering plugin (Antigravity, Claude Code, Cursor, Windsurf, Codex) providing **76 MCP tools**, token-optimized progressive disclosure, automated quality/security gates, live browser testing, and cross-project self-learning memory.

### 1-Minute Quick Start & Working Example

```bash
git clone https://github.com/betasoftyazilim/mastersuite.git
cd mastersuite
node tools/validate.js orchestration        # SONUÇ: PASS=7 FAIL=0
node tools/tests/llm-evals/run_evals.js     # llm-evals: PASS=6 FAIL=0
node tools/tests/e2e/smoke.e2e.js           # e2e-smoke: PASS (tools=76)
node tools/tests/benchmark-overhead.test.js
# MEASURE LITE_REDUCTION: 76 tools (29887 chars) -> 10 tools (4842 chars), -83.8%
```

---

## Core Capabilities

- **Token Optimization:**
  - `MASTER_SUITE_MAX_CHARS=4000` (default output cap with automatic spill-to-file).
  - `MAX_RULES_CHARS=4500` one-time per-domain rule injection via `tools/hook.js`.
  - Lazy discovery meta-tools (`tool_search`, `tool_exec`) and optional `MASTER_SUITE_LITE=1` mode (10 core tools, **-83.8%** schema payload reduction: 29,887 → 4,842 chars).
- **Live Browser & UI/UX Engineering:**
  - `vercel-labs/agent-browser` integration (`agent_browser_open`, `agent_browser_snapshot` with `@e1`/`@e2` refs, `agent_browser_smoke` for 375px/1280px overflow, broken images & console errors).
  - Microsoft **Playwright MCP** (`@playwright/mcp`) bundled in `.mcp.json` for accessibility-tree E2E browser workflows.
  - `design_dna_extract(url)` for palette, font, radius, CSS variable, W3C DTCG (`dtcgTokens`), `tokensCss`, and `designMdDraft` extraction.
  - **1st-Class HTML Elements Registry, 5 `DESIGN.md` Archetypes & 150 Curated References:** `design_guidance` / `tools/design.js` now support `elements`, `archetypes`, and `references` modes backed by 24 zero-inline-CSS/JS semantic HTML5 + Bootstrap 5 recipes ([`elements/registry.json`](./skills/code/html/design/elements/registry.json)), 5 OKLCH themes ([`elements/tokens-presets.css`](./skills/code/html/design/elements/tokens-presets.css)), 5 anti-slop `DESIGN.md` archetypes ([`archetypes/archetypes.json`](./skills/code/html/design/archetypes/archetypes.json)), and 150 live-verified GitHub repos + 20 visual portals ([`references/github-150-sources.md`](./skills/code/html/design/references/github-150-sources.md)).
  - `audit_ui` (`ui.js`): Bootstrap 5 grid lint, WCAG 2.2 AA contrast/focus, AI-cliché humanness check, and **Zero Inline CSS/JS + Semantic HTML5** enforcement (`style=""`, `<style>`, `on*=`, inline `<script>`).
- **SEO, Schema.org & PageSpeed (`pagespeed.web.dev`):**
  - `audit_seo` (`seo.js`): 14 KB initial-payload budget, Meta/Canonical, Open Graph & Twitter Cards, JSON-LD `@graph` validation (with 2025–2026 deprecated type warnings), `vitals`, `geo`, Google Discover / Google News & AI news citation GEO (`tools/lib/seo/discover.js`, `tools/seotools/discover_news.js`), and live PageSpeed Insights v5 API (`psi.js`).
- **OWASP Top 10:2025 & SAST Security:**
  - `rules/code/security.md` (OWASP 2025 A01–A10, Project CodeGuard, Supply Chain A03, Fail-Closed A10).
  - `audit_security` & `scan_code` + `run_linters` (`gitleaks`, `trivy`, `phpstan`, `php-cs-fixer`, `composer-audit`, `biome`, `htmlhint`, `ruff`, `sqlfluff`, `clippy`, `actionlint`, `hadolint`, `shellcheck`).
  - Instant `PostToolUse` hook (`hook.js`) for BOM removal, syntax checking, secret leak detection, and prompt-injection scanning.
- **Developer Power Tools, Ecosystem MCP & Self-Improving Memory:**
  - `ast_grep_search` (`@ast-grep/cli`), `repomix_pack` (`repomix`), `context7_docs` (live library docs), `skills_discover` (`skills.sh`), `rea_run` (`morluto/rea` reverse engineering CLI).
  - Built-in ecosystem MCP tools ([`tools/mcp/integrations_tools.js`](./tools/mcp/integrations_tools.js)): `db_query` (read-only SQLite/MySQL/PostgreSQL/Supabase/MSSQL/MongoDB), `web_search` (Brave Search/Tavily/DuckDuckGo), `github_ops` (GitHub REST v3), `workspace_ops` (Slack & Notion), `cloud_ops` (Cloudflare v4 & AWS CLI), `openrouter_route` (OpenRouter multi-LLM).
  - `obscura_*` stealth/CDP browser tools (`obscura_fetch`, `obscura_smoke`, `obscura_cdp_start`, `obscura_cdp_stop`, `obscura_status` via [`mcp/obscura/obscura.md`](./mcp/obscura/obscura.md)).
  - **M0–M6 Command Brain & `brain.db` v4** (`command_brain`, [`tools/brain/`](./tools/brain/README.md)): M0 token/rollover handoff, M1 router, M2 dual-protocol hooks + `host_sync.js` AI Host Update Shield, M3 SQLite `brain.db` v4 (21 tables + 4 FTS5 indexes), M4 self-evolution & skill index, M5 conflict/hygiene, M6 observability (`schema_feed.js`, `result_gate.js`).
  - **Native Antigravity Support:** Root [`plugin.json`](./plugin.json) manifest (version-synced by `tools/bump_version.js`), `call_mcp_tool` hook normalization (`tools/hook.js`), and non-destructive `~/.gemini/config/skills.json` 12/12 nested skill sync (`tools/sync_host_config.js`).
  - Adaptive hybrid memory (`record_lesson` & `recall_lessons`): **Global lessons** (`~/.master-suite/lessons.json`) + **Project lessons** (`.master-suite/lessons.json`) with **project-first recall priority**, 3-gram semantic similarity + Turkish-folded field-weighted scoring, and continuous QA feedback (`skills/qa/bug-reports/feedback-queue.md` → `skill-manager`).
  - Complexity-aware Swarm Routing (`route_task` / `tools/lib/orchestration.js`): Automatic complexity scoring (1–10) and parallel swarm role recommendations (`Swarm: recommended`).

---

## Symmetric 6-Domain Architecture (`skills/`, `rules/`, `agents/`) + `mcp/`

All capabilities are organized into 6 symmetric domain hubs loaded progressively via `route_task` ([`schema/orchestration.json`](./schema/orchestration.json)) and [`skills/skills_manifest.md`](./skills/skills_manifest.md) (full auto-generated rules, agents & least-privilege MCP matrix: [`CATALOG.md`](./CATALOG.md)):

- **`code/`** — Languages (`php`, `python`, `typescript`, `net`, `rust`, `go`, `polyglot`), `html/` (Semantic HTML5, Bootstrap 5.3, `seo/` 5 folders, `premium-web-art-director`), `mobile/`, `frontend/` (React/Next/Vue/Angular), `frameworks/` (Laravel/Django/Rails), `backend/`, `api/` (REST/GraphQL), `debugging/`, `security/`, `testing/`, `quality/` (Clean Code & SOLID).
- **`content/`** — `copywriting/`, `technical-docs/`, `anti-ai-slop/`.
- **`design/`** — `art-direction/`, `design-systems/`, `anti-slop/`, `motion-micro/`, `ux-a11y/`, `critique-polish/`, `hallmark/`, `ui-ux/` (+ `skills/code/html/design/`: `elements/registry.json` with 24 HTML/CSS recipes & 5 OKLCH themes, `archetypes/archetypes.json` with 5 `DESIGN.md` templates, and `references/github-150-sources.md` with 150 GitHub repos + 20 visual portals).
- **`devops/`** — `architecture/`, `docker-k8s/`, `git-guardrails/`, `observability/`, `performance/`, `release/`, `standards.md` (+ `rules/devops/`: Docker, K8s, Terraform, AWS, GitHub Actions, GitLab CI).
- **`project-manager/`** — 4-stage pipeline (`PM -> Coder -> Tester -> Security Expert`), `suite.md`, `permissions.md`, `handoff/`, `self-improvement/`.
- **`qa/`** — `discipline/`, `protocols/`, `meta/`, `ai-reliability/`, `verification-before-completion/`, `bug-reports/` (`TEMPLATE.md`, `feedback-queue.md` → `skill-manager`).
- **`mcp/` (Standalone Root Hub — 13 MCP folders):** `agent-browser/`, `ast-grep/`, `brave-search/`, `cloudflare-aws/`, `context7/`, `database/`, `github/`, `obscura/`, `openrouter/`, `playwright-mcp/`, `rea/`, `repomix/`, `slack-notion/`.
- **`schema/` (26 JSON files — v3.2.0):** `orchestration.json` (19 domains), `design-system.json`, 3 JSON Schemas (`orchestration.schema.json`, `domain-detail.schema.json`, `tool-report.schema.json`) & 21 `schema/domains/*.json` (incl. `content.json`).
- **37 Specialized Agents (`agents/`):**
  - `project-manager/` (6): `project-manager`, `technical-project-manager`, `software-project-manager`, `web-project-manager`, `product-researcher`, `skill-manager`
  - `code/` (8): `developer`, `backend-developer`, `frontend-developer`, `dotnet-architect`, `mobile-engineer`, `rust-engineer` (unified 4-mode), `security-expert`, `seo-expert`
  - `design/` (6): `ui-ux-designer`, `graphic-designer`, `product-designer`, `software-designer`, `application-designer`, `ui-ux-reviewer`
  - `content/` (4): `content-manager`, `content-strategist`, `content-writer`, `writer`
  - `qa/` (8): `qa-engineer`, `software-tester`, `ux-researcher`, `ui-tester`, `seo-auditor`, `zero-error-verifier`, `polyglot-code-reviewer`, `reliability-reviewer`
  - `devops/` (5): `devops-engineer`, `architecture-reviewer`, `observability-engineer`, `performance-engineer`, `release-engineer`

---

## Directory Structure

```text
master-suite/
├── plugin.json                  Antigravity native root manifest (name: master-suite, synced by tools/bump_version.js)
├── .claude-plugin/plugin.json   Claude Code plugin manifest (name: master-suite)
├── .mcp.json                    Local MCP server config (tools/mcp_server.js)
├── agents/                      37 specialized agents in 6 domain folders (code, content, design, devops, project-manager, qa)
├── skills/                      12 SKILL.md files across 6 symmetric domain hubs + skills_manifest.md (incl. qa/bug-reports/)
├── rules/                       core.md + AGENTS.md + 51 domain rules in 5 folders (code, design, devops, project-manager, qa)
├── mcp/                         13 standalone MCP integration skill folders (incl. obscura/)
├── schema/                      26 JSON files: orchestration.json (19 domains), design-system.json, 3 schemas & 21 domains/*.json
├── hooks/hooks.json             PreToolUse secret guard, SessionStart silent resume, PostToolUse quality/threshold gates & PreCompact auto-summary
├── companents/                  Local shared runtime bins (bin/), package caches (cache/), libs (libs/choices/), and CSS presets (presets/)
└── tools/                       mcp_server.js (76 tools), brain/ (M0–M6 + host_sync), CLI auditors, and tests/ (unit, mcp, llm-evals/, e2e/)
```

---

## Installation

### 1. Clone for Your AI Coding Assistant
Pick the command matching your environment:

- **Claude Code:**
  ```bash
  git clone https://github.com/betasoftyazilim/mastersuite.git ~/.claude/plugins/master-suite
  ```
- **Antigravity / Gemini:**
  ```bash
  git clone https://github.com/betasoftyazilim/mastersuite.git ~/.gemini/config/plugins/master-suite
  ```
- **Cursor:**
  ```bash
  git clone https://github.com/betasoftyazilim/mastersuite.git ~/.cursor/plugins/master-suite
  ```
- **Windsurf:**
  ```bash
  git clone https://github.com/betasoftyazilim/mastersuite.git ~/.codeium/windsurf/plugins/master-suite
  ```
- **Codex CLI / Generic:**
  ```bash
  git clone https://github.com/betasoftyazilim/mastersuite.git ~/.codex/plugins/master-suite
  ```

### 2. Auto-Configure MCP & Host Shield (`install.js`)
Run `node install.js` inside the cloned folder to sync Antigravity (`hooks.json`, `mcp_config.json`, `skills.json`, `config.json`) plus Claude/Codex plugin flags via `tools/sync_host_config.js` (`host_sync.js`), or print the JSON snippet for Cursor / Windsurf / Codex:
```bash
node install.js          # Auto-registers Antigravity
node install.js --print  # Prints JSON config for any MCP client
```

### 3. Manual MCP Config (`mcp_config.json` / `.mcp.json`)
Add to your client's MCP configuration (replace `<PLUGIN_DIR>` with the cloned path):
```json
{
  "mcpServers": {
    "master-suite": {
      "command": "node",
      "args": ["<PLUGIN_DIR>/tools/mcp_server.js"],
      "env": {
        "MASTER_SUITE_MAX_CHARS": "4000"
      }
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@latest", "--headless"]
    }
  }
}
```
*(Optional: add `"MASTER_SUITE_LITE": "1"` for minimal 10-tool startup with `tool_search` + `tool_exec`.)*

### 4. Claude Code Local Marketplace (Alternative)
```bash
claude plugin marketplace add ~/.claude/plugins
claude plugin install master-suite@local-marketplace
```

### 5. Install Optional CLI Power Tools
```bash
npm install -g agent-browser repomix @ast-grep/cli @biomejs/biome htmlhint skills
pip install ruff sqlfluff
```
*(Optional on Windows via `winget`: `Gitleaks.Gitleaks`, `AquaSecurity.Trivy`, `BurntSushi.ripgrep.MSVC`, `Gyan.FFmpeg.Essentials`.)*

---

## Verification, Benchmarks & Adversarial Security

All claims are continuously verified on **Ubuntu & Windows** via [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (**290 assertions, 0 failed, 0 skipped**):

- **Claim Verification (`tools/tests/benchmark-overhead.test.js` — Scenario B):**
  - `MASTER_SUITE_LITE=1` reduces MCP `tools/list` schema payload from **76 tools (29,887 chars)** to **10 core tools (4,842 chars)** (**-83.8%**) while preserving full tool discovery/execution via `tool_search` and `tool_exec`.
  - Cross-session memory (`record_lesson` → `recall_lessons`) and compact `SessionStart` hook injection are verified in isolated sessions.
- **Adversarial & Sandbox Tests (`tools/tests/benchmark-overhead.test.js` & `tools/tests/mcp.test.js` — Scenario C):**
  - **Shell Command Guard (Heuristic, not OS-level isolation):** Blocks **42/42** destructive commands, **10/10** chained/encoded evasion payloads (`powershell -enc`, `cmd /c rd /s /q`, `sudo rm -rf`, `Format-Volume`), and out-of-root paths in `shell_run` commands (with default `cwd` enforced via `resolvePath`).
  - **Filesystem Boundary Protection (`MASTER_SUITE_ALLOWED_ROOTS`):** Resolves canonical paths to block `..` traversal, null-byte (`\0`) injections, **6/6** NTFS `junction` escapes across `fs_*`/`shell_run`/`project_status`, and cloud metadata SSRF (`169.254.169.254`, IPv6 link-local).
- **Transparent A/B & Platform Reports:**
  - [`tests/README.md`](./tests/README.md) — Full test matrix & reproduction commands
  - [`tests/geminitest.md`](./tests/geminitest.md) — Gemini / Antigravity full verification (**283 PASS, 0 FAIL, 0 SKIP**)
  - [`tests/claudetest.md`](./tests/claudetest.md) — Transparent Claude Code A/B benchmarks (`t1–t10`, including raw JSON data and unvarnished fixed-overhead findings)
  - [`tests/chatgpttest.md`](./tests/chatgpttest.md) — Independent ChatGPT production-readiness evaluation on `v3.2.55` (**8.8 / 10** across 10 categories)
  - [`tests/evaluations.md`](./tests/evaluations.md) — Independent AI repository evaluation log (**8.8 / 10 – 98 / 100**)

```bash
node --test tools/tests/hygiene.test.js tools/tests/design.test.js tools/tests/premium-routing.test.js tools/tests/uiux.test.js tools/tests/benchmark-overhead.test.js tools/tests/security-adversarial.test.js
node --test tools/tests/memory-brain.test.js
node tools/tests/llm-evals/run_evals.js
node tools/tests/e2e/smoke.e2e.js
node tools/tests/skill-routing-regression.js
node tools/tests/audits.test.js
node tools/tests/mcp.test.js
node tools/healthcheck.js
node tools/reliability.js
node tools/skill-quality.js
node tools/bump_version.js --check
node tools/validate.js orchestration
node tools/bom.js tools rules agents README.md package.json
```

---

## Recent Releases

Full history: [`CHANGELOG.md`](./CHANGELOG.md).

- **2026-12 — Live Total GitHub Downloads Badge, Automated Release Archives & Schema-Synced Docs (`v3.2.75–v3.2.76`):** Added live total GitHub downloads badge to `README.md`, automated `master-suite-<tag>.zip` + `.tar.gz` release archive packaging in `.github/workflows/release.yml`, and synced `README.md` with `schema/` (26 files, 19 domains, 21 `schema/domains/*.json`), 13 `mcp/` folders, 37 agents, and 12 `SKILL.md` hubs.
- **2026-12 — Native Antigravity Full Compatibility (`v3.2.74`):** Added root `plugin.json` manifest with 3-file version sync in `tools/bump_version.js`, `call_mcp_tool` dual-protocol hook normalization (`tools/hook.js` + `host_sync.js`), and automatic `~/.gemini/config/skills.json` 12/12 nested skill sync preserving the folder-tree lock.
- **2026-12 — M0–M6 Command Brain, `brain.db` v4, Obscura MCP & AI Host Update Shield (`v3.2.73`):** Added `command_brain` + `tools/brain/` (M0–M6), SQLite `brain.db` v4 (21 tables + 4 FTS5), `host_sync.js` / `tools/sync_host_config.js`, `mcp/obscura/` (5 `obscura_*` tools), `schema/domains/content.json`, `schema_feed.js`, Google Discover/News GEO (`tools/lib/seo/discover.js`, `tools/seotools/discover_news.js`), and `memory-brain.test.js` (26 tests).
- **2026-12 — 1st-Class HTML Elements Registry, 5 `DESIGN.md` Archetypes & 150 Curated Design References (`v3.2.72`):** Added 24 zero-inline-CSS/JS semantic HTML5 + Bootstrap 5 element/card recipes (`skills/code/html/design/elements/registry.json`), 5 OKLCH themes (`tokens-presets.css`), 5 anti-slop `DESIGN.md` archetypes (`archetypes/archetypes.json`), and 150 live-verified GitHub design repos + 20 visual portals (`references/github-150-sources.md` & `.json`). Extended `tools/design.js` and `design_guidance` with `elements`, `archetypes`, and `references` modes (plus enriched `brief()` output), and upgraded `design_dna_extract` to emit W3C DTCG JSON (`dtcgTokens`), `tokensCss`, and `designMdDraft`.
- **2026-12 — Multi-Provider Auto Summary & Silent Resume (`v3.2.63–3.2.69`):** Added silent background context archiving (`PreCompact` + `60% / 75% / 90%` thresholds) to `~/.<provider>/messages/<project>/summary-YYYY-MM-DD-HH-MM.md` + `son-ozet.md` with 10-file rotation across Gemini/Antigravity, Claude Code, Codex, Cursor, and Windsurf, silent `SessionStart` auto-resume (without printing to chat), and preserved `[category · project]` tags in `recall_lessons`.
- **2026-12 — Adaptive Memory, Swarm Complexity & Design Presets:** Added Ruflo-inspired zero-dependency 3-gram semantic lesson scoring (`learn_tools.js`), complexity-based swarm role recommendations (`orchestration.js`), and curated design system presets (`companents/presets/`, `DESIGN.md.template`).
- **2026-12 — Architecture & Ecosystem Maturity:** Symmetric 6-domain `skills/` + `rules/` + `agents/` layout, standalone `mcp/` hub (12 folders), 7 new MCP tools (`rea_run`, `db_query`, `web_search`, `github_ops`, `workspace_ops`, `cloud_ops`, `openrouter_route` → **70 MCP tools**, **-82.4%** LITE mode), 21 new framework/DevOps/QA/SOLID rules, 36 specialized agents (`PM -> Coder -> Tester -> Security Expert` + `skill-manager`), `tools/tests/llm-evals/` + `tools/tests/e2e/`, auto-generated [`CATALOG.md`](./CATALOG.md), MCP doc-tool cross-validation (`orch.mcp.sync`), rate-limit/retry/audit/prompt-injection guards, and real transcript-based [`tools/token_telemetry.js`](./tools/token_telemetry.js).

---


## License

This project is licensed under the **MIT License** — see [`LICENSE`](./LICENSE) for full terms. Commercial, enterprise, and personal use are permitted with attribution.
