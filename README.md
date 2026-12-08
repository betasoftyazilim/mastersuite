# Master Suite — Minimum-Token Engineering, UI/UX, SEO & Security Plugin

[![Master Suite CI](https://github.com/betasoftyazilim/mastersuite/actions/workflows/ci.yml/badge.svg)](https://github.com/betasoftyazilim/mastersuite/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

**Verified:** 290 assertions, 0 failed, 0 skipped (Windows & Ubuntu CI)

**AI Validation:** Independently tested with [Gemini](tests/geminitest.md) & [Claude](tests/claudetest.md) — AI review log: [Evaluations](tests/evaluations.md) (97–98/100)

**Benchmark:** [`benchmark-overhead.test.js`](tools/tests/benchmark-overhead.test.js) → 63 tools (24,700 chars) → 10 tools (4,842 chars) = **-80.4% schema overhead**

**Latest Release:** [`CHANGELOG.md`](./CHANGELOG.md) (automated releases via [`release.yml`](./.github/workflows/release.yml)) — `MASTER_SUITE_LITE=1` (`-80.4%`), hybrid project/global memory, `shell_run` path guard & `auto_update` rollback, and **290** CI-verified assertions.

Multi-platform engineering plugin (Antigravity, Claude Code, Cursor, Windsurf, Codex) providing **63 MCP tools**, token-optimized progressive disclosure, automated quality/security gates, live browser testing, and cross-project self-learning memory.

### 1-Minute Quick Start & Working Example

```bash
git clone https://github.com/betasoftyazilim/mastersuite.git
cd mastersuite
node tools/validate.js orchestration   # SONUÇ: PASS=5 FAIL=0
node tools/tests/benchmark-overhead.test.js
# MEASURE LITE_REDUCTION: 63 tools (24700 chars) -> 10 tools (4842 chars), -80.4%
# MEASURE SESSION_START_HOOK: 301 chars
```

---

## Core Capabilities

- **Token Optimization:**
  - `MASTER_SUITE_MAX_CHARS=4000` (default output cap with automatic spill-to-file).
  - `MAX_RULES_CHARS=4500` one-time per-domain rule injection via `tools/hook.js`.
  - Lazy discovery meta-tools (`tool_search`, `tool_exec`) and optional `MASTER_SUITE_LITE=1` mode (10 core tools, **-80.4%** schema payload reduction: 24,700 → 4,842 chars).
- **Live Browser & UI/UX Engineering:**
  - `vercel-labs/agent-browser` integration (`agent_browser_open`, `agent_browser_snapshot` with `@e1`/`@e2` refs, `agent_browser_smoke` for 375px/1280px overflow, broken images & console errors).
  - Microsoft **Playwright MCP** (`@playwright/mcp`) bundled in `.mcp.json` for accessibility-tree E2E browser workflows.
  - `design_dna_extract(url)` for palette, font, radius, and CSS variable extraction.
  - `audit_ui` (`ui.js`): Bootstrap 5 grid lint, WCAG 2.2 AA contrast/focus, AI-cliché humanness check, and **Zero Inline CSS/JS + Semantic HTML5** enforcement (`style=""`, `<style>`, `on*=`, inline `<script>`).
- **SEO, Schema.org & PageSpeed (`pagespeed.web.dev`):**
  - `audit_seo` (`seo.js`): 14 KB initial-payload budget, Meta/Canonical, Open Graph & Twitter Cards, JSON-LD `@graph` validation (with 2025–2026 deprecated type warnings), `vitals`, `geo`, and live PageSpeed Insights v5 API (`psi.js`).
- **OWASP Top 10:2025 & SAST Security:**
  - `rules/security.md` (OWASP 2025 A01–A10, Project CodeGuard, Supply Chain A03, Fail-Closed A10).
  - `audit_security` & `scan_code` + `run_linters` (`gitleaks`, `trivy`, `phpstan`, `php-cs-fixer`, `composer-audit`, `biome`, `htmlhint`, `ruff`, `sqlfluff`, `clippy`, `actionlint`, `hadolint`, `shellcheck`).
  - Instant `PostToolUse` hook (`hook.js`) for BOM removal, syntax checking, secret leak detection, and prompt-injection scanning.
- **Developer Power Tools & Self-Improving Memory:**
  - `ast_grep_search` (`@ast-grep/cli`), `repomix_pack` (`repomix`), `context7_docs` (live library docs), `skills_discover` (`skills.sh`).
  - Hybrid memory (`record_lesson` & `recall_lessons`): **Global lessons** (`~/.master-suite/lessons.json`) shared across projects + **Project lessons** (`.master-suite/lessons.json`) scoped to the current repository, with **project-first recall priority**.
  - Built-in workflows: `tdd`, `handoff`, `verification-before-completion`, `systematic-debugging`, `self-improvement`, `security-audit`.

---

## Modular Skills (59) & Specialized Agents (23)

Skills are loaded progressively via `route_task` and `skills/skills_manifest.md` so unused domains never bloat your context window:

- **Engineering & Reliability Workflows:** `tdd`, `systematic-debugging`, `verification-before-completion`, `handoff`, `self-improvement`, `git-guardrails`, `project-manager`, `release`, `architecture`, `qa`, `ai-reliability`, `observability`, `performance`, `hunt`, `verify`, `test`, `safe`, `auto`, `suite`, `profesyonel`
- **Languages, Backends & Infrastructure:** `php`, `python` (`py`), `typescript` (`ts`), `net`, `go`, `rust`, `mobile`, `react-nextjs`, `backend`, `api`, `db`, `docker-k8s`, `devops`, `polyglot`
- **Frontend, UI/UX, Accessibility & SEO:** `html`, `ui`, `ui-ux`, `bootstrap`, `design`, `a11y`, `dom`, `seo`, `seotools`, `schema`, `content`, `docs`
- **Security & MCP Power Integrations:** `security-audit` (`sec`), `agent-browser`, `playwright-mcp`, `ast-grep`, `repomix`, `context7`, `mcp`, `hallmark`, `code`
- **23 Specialized Agents (`agents/`):** `developer`, `backend-developer`, `frontend-developer`, `dotnet-architect`, `mobile-engineer`, `devops-engineer`, `architecture-reviewer`, `polyglot-code-reviewer`, `security-expert`, `seo-expert`, `ui-ux-reviewer`, `qa-engineer`, `performance-engineer`, `observability-engineer`, `reliability-reviewer`, `release-engineer`, `project-manager`, `writer`, `zero-error-verifier`, and `rust-{engineer,researcher,reviewer,build-resolver}`.

---

## Directory Structure

```text
master-suite/
├── .claude-plugin/plugin.json   Plugin manifest (name: master-suite)
├── .mcp.json                    Local MCP server config (tools/mcp_server.js)
├── agents/                      Specialized agent definitions
├── skills/                      Modular SKILL.md hubs + skills_manifest.md
├── rules/                       core.md + per-domain rules (html, design, security, php, python, typescript, net, go, rust...)
├── schema/                      orchestration.json & domain schemas
├── hooks/hooks.json             SessionStart memory + PostToolUse quality/BOM/security gates
├── companents/                  Local shared runtime bins (bin/), package caches (cache/), and libs (libs/)
└── tools/                       mcp_server.js, CLI auditors (verify, ui, seo, security, lint, bom), and tests/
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

### 2. Auto-Configure MCP (`install.js`)
Run `node install.js` inside the cloned folder to automatically register `master-suite` in Antigravity (`~/.gemini/config/mcp_config.json`), or print the JSON snippet for Cursor / Windsurf / Codex:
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
  - `MASTER_SUITE_LITE=1` reduces MCP `tools/list` schema payload from **63 tools (24,700 chars)** to **10 core tools (4,842 chars)** (**-80.4%**) while preserving full tool discovery/execution via `tool_search` and `tool_exec`.
  - Cross-session memory (`record_lesson` → `recall_lessons`) and compact `SessionStart` hook injection (**301 chars**) are verified in isolated sessions.
- **Adversarial & Sandbox Tests (`tools/tests/benchmark-overhead.test.js` & `tools/tests/mcp.test.js` — Scenario C):**
  - **Shell Command Guard (Heuristic, not OS-level isolation):** Blocks **42/42** destructive commands, **10/10** chained/encoded evasion payloads (`powershell -enc`, `cmd /c rd /s /q`, `sudo rm -rf`, `Format-Volume`), and out-of-root paths in `shell_run` commands (with default `cwd` enforced via `resolvePath`).
  - **Filesystem Boundary Protection (`MASTER_SUITE_ALLOWED_ROOTS`):** Resolves canonical paths to block `..` traversal, null-byte (`\0`) injections, **6/6** NTFS `junction` escapes across `fs_*`/`shell_run`/`project_status`, and cloud metadata SSRF (`169.254.169.254`, IPv6 link-local).
- **Transparent A/B & Platform Reports:**
  - [`tests/README.md`](./tests/README.md) — Full test matrix & reproduction commands
  - [`tests/geminitest.md`](./tests/geminitest.md) — Gemini / Antigravity full verification (**283 PASS, 0 FAIL, 0 SKIP**)
  - [`tests/claudetest.md`](./tests/claudetest.md) — Transparent Claude Code A/B benchmarks (`t1–t10`, including raw JSON data and unvarnished fixed-overhead findings)
  - [`tests/evaluations.md`](./tests/evaluations.md) — Independent AI repository evaluation log (**97–98 / 100**)

```bash
node --test tools/tests/hygiene.test.js tools/tests/design.test.js tools/tests/premium-routing.test.js tools/tests/uiux.test.js tools/tests/benchmark-overhead.test.js tools/tests/security-adversarial.test.js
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
