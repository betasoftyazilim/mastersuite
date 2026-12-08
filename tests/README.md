# Master Suite — Automated Test & Verification Report

This directory documents the automated verification suite and latest measured test results for **Master Suite** (`v3.2.41+`), covering MCP server protocol compliance, security/shell/sandbox guards, BOM/encoding enforcement, static code/UI/UX/SEO audits, skill routing, and repository hygiene.

## Summary (Latest Verified Run)

| Suite / Check | Command | Passed | Failed | Skipped | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| **MCP Server & Hooks** | `node tools/tests/mcp.test.js` | **147** | 0 | 0 | Includes all `6` NTFS `junction` escape tests (`0` skipped) |
| **Audits & External Linters** | `node tools/tests/audits.test.js` | **104** | 0 | 0 | C#/XAML, Android/iOS, SQL, PHP, `lint.js` shims |
| **Unit, Overhead & Security Suite** | `node --test tools/tests/hygiene.test.js tools/tests/design.test.js tools/tests/premium-routing.test.js tools/tests/uiux.test.js tools/tests/benchmark-overhead.test.js tools/tests/security-adversarial.test.js` | **26** | 0 | 0 | Hygiene (**1,145+ files**), Design (`10/10`), Routing (`1/1`), UI/UX (`1/1`), Overhead (`6/6`), Adversarial Security & Rollback (`7/7`) |
| **Skill Routing Regression** | `node tools/tests/skill-routing-regression.js` | **7** | 0 | 0 | Language aliases, platform isolation, scope preservation |
| **Orchestration Schema** | `node tools/validate.js orchestration` | **5** | 0 | 0 | `WARN=21` (unreferenced hub/rule notices) |
| **UTF-8 / BOM Check** | `node tools/bom.js tools rules agents README.md package.json` | **1** | 0 | 0 | `0` warnings |
| **Total Assertions** | — | **290** | **0** | **0** | **100% pass rate, 0 skipped** |

> **Benchmark & Platform Reports:**
> - **Gemini / Antigravity Full Run (`290 PASS, 0 SKIP`):** [`tests/geminitest.md`](./geminitest.md)
> - **Claude Code Pilot A/B & Idle Overhead:** [`tests/claudetest.md`](./claudetest.md)
> - **AI Code Review Progression (`96–98 / 100`):** [`tests/evaluations.md`](./evaluations.md)

---

## Detailed Coverage

### 1. MCP Server, Hooks & Transport (`tools/tests/mcp.test.js`) — 147 PASS, 0 FAIL, 0 SKIP
- **JSON-RPC 2.0 Protocol (`12/12 PASS`):** Invalid requests (`-32600`, `-32700`, `-32602`, `-32601`), batch requests, notification handling, `initialize` version negotiation (`2025-11-25`), `ping`, and clean `stdout`/`stderr`.
- **Schema & Token Budget (`8/8 PASS`):** `tools/list` returns **63 tools** in **24,700 chars** (within the `24,948` char budget), every tool description is `<= 118 chars`, decision-critical parameter descriptions and flag hints (`background:true`, `full`, `live:true`, `write:true`, `submit:true`, `quick:true`) are preserved, and tool annotations (`readOnlyHint`, `idempotentHint`, `destructiveHint`) are validated.
- **Argument Validation (`14/14 PASS`):** Path traversal rejection (`../README`), type/array checks, `--help` flag injection protection on `scan_code`/`audit_code`/`run_tests`, and `audit_ui` `uiux` gate dispatch.
- **Async Execution & Process Tree Cleanup (`8/8 PASS`):** Non-blocking `ping` during long-running audits, `notifications/cancelled` process-tree termination (including Windows `SIGKILL` fallback), timeout enforcement, and graceful `stdin` close draining.
- **Shell Guard (`2/2 PASS`):** Blocks **42/42** destructive shell patterns (`rm -rf /`, `Remove-Item C:\ -Recurse`, `Format-Volume`, encoded PowerShell) while allowing **25/25** legitimate commands (`dotnet format`, `clang-format`, `rm -rf node_modules`, etc.).
- **Shell Runner (`16/16 PASS`):** Detached descendant pipe handling, timeout & cancellation cleanup, single-spill output capping (`<= 8,400 chars`), exit code preservation, UTF-8 & Turkish character handling on Windows `cmd`/PowerShell.
- **Filesystem & Encoding (`21/21 PASS` + `2/2` glob limits + `4/4` JSON verify):** Windows-1254 / UTF-16LE detection, strict BOM preservation for `.ps1`/`.csv`/`.cs`/`.xaml` (15 extensions) and BOM stripping for `.php`/`.json`/`.js`/`.ts`/`.html`/`.htaccess` (15 extensions), `tsconfig.json` comment/trailing-comma awareness, and `fs_read`/`fs_glob` pagination caps.
- **Allowed Roots Boundary (`15/15 PASS, 0 SKIP`):** Blocks out-of-root reads, `bom_fix`, `scan_code`, `log_devir`, `file://` browser navigation, and all **6/6** NTFS `junction` escapes (`fs_read`, `fs_write`, `fs_list`, `fs_grep`, `shell_run`, `project_status`) when `MASTER_SUITE_ALLOWED_ROOTS` is active.
- **Web Fetch & SSRF Protection (`15/15 PASS`):** Charset decoding (`windows-1254`, `iso-8859-9`), 5 MB streaming cap, POST/303 redirect handling, redirect loop cap (5 hops), and SSRF blocking for cloud metadata (`169.254.169.254`, IPv6 link-local) and `file://`.
- **Hook Engine & Matcher (`16/16 PASS`):** Per-domain rule injection within the `10,000` char cap, progressive loading (`.html` -> `html.md` -> `seo.md` -> `ui-ux.md`), parallel hook race safety (12x6 runs, 0 duplicates), and anchored `hooks/hooks.json` matcher excluding `TodoWrite`/`NotebookRead`/`mcp__other__*`.
- **Browser Lifecycle & Self-Test (`13/13 PASS`):** `normalizeUrl` (12 cases), single-instance browser lock, stale exit recovery, and self-test timeout/failure reporting.

### 2. Static Code Audits & External Linters (`tools/tests/audits.test.js`) — 104 PASS, 0 FAIL
- **Multi-language String/Comment Blanking & Audits:** PHP, C#/XAML, Kotlin/Android, Swift, and SQL multi-line strings/heredocs.
- **C# / XAML:** `async void`, `HttpClient`, undisposed `StreamReader`, `Thread.Sleep` on UI classes, `Task.Run().GetAwaiter().GetResult()`, WPF virtualization & `DataGrid` checks.
- **Android / Gradle:** `debuggable`, `allowBackup`, `targetSdk`, `no-minify`, release debug-signing, Jetpack Compose `remember`, companion `Context` leaks.
- **SQL & PHP:** T-SQL `#temp` tables, `GO` batch splitting, `UPDATE`/`DELETE` without `WHERE`, `SELECT *`, PHP migration string SQL audits, implicit nullable parameters, `json_encode` charset checks.
- **External Linter Adapters (`lint.js`):** Windows `.cmd` vs extensionless `sh` shim resolution preserving `PATH` order, `golangci-lint` v2/v1 fallback, `gitleaks` `dir --redact` + `detect` fallback with plaintext report deletion, `spectral`, `kubeconform`, `tflint`, `eslint`, `sqlfluff`, `squawk`, `clippy` (temp target dir), and grandchild timeout cleanup.

### 3. Unit, Hygiene, Overhead & Security Suites — 26 PASS, 0 FAIL
- **Hygiene (`hygiene.test.js`):** Scanned **1,145+ files** across the plugin; verifies zero broken internal references, clean manifests, and absence of stray artifacts.
- **Design (`design.test.js` — `10/10 PASS`):** CSV parsing, licensed dataset integrity, Turkish domain search relevance, deprecated style filtering, surface briefs, and MCP `design_guidance` parity.
- **Overhead & Claims (`benchmark-overhead.test.js` — `6/6 PASS`):** Verifies `MASTER_SUITE_LITE=1` (**24,700 → 4,842 chars, -80.4%** schema reduction), `tool_search`/`tool_exec`, `record_lesson`/`recall_lessons`, compact `session-start` hook (`301` chars), and adversarial bypasses.
- **Security, Rollback & Hybrid Memory (`security-adversarial.test.js` — `7/7 PASS`):** Verifies `bump_version.js --check`, project/global hybrid memory priority, shell/SSRF/path evasions, `MASTER_SUITE_ALLOWED_ROOTS` shell path guard, and `auto_update.js` rollback on failed verification.
- **Premium Routing (`premium-routing.test.js` — `1/1 PASS`):** Verifies `route_task` dispatches web and native workflows accurately without false triggers.
- **UI/UX Gate (`uiux.test.js` — `1/1 PASS`):** Verifies static HTML/CSS/JS fixture detection for inline styles/scripts and Semantic HTML5 rules.

### 4. Skill Routing Regression (`tools/tests/skill-routing-regression.js`) — 7 PASS, 0 FAIL
- Language aliases (`py`, `ts`, `pm`), platform isolation (HTML vs Android), and small-edit scope preservation.

---

## Reproducing Locally

Run the full CI suite from the plugin root (`Node.js >= 20`, zero external `npm install` required):

```bash
node --test tools/tests/hygiene.test.js tools/tests/design.test.js tools/tests/premium-routing.test.js tools/tests/uiux.test.js tools/tests/benchmark-overhead.test.js tools/tests/security-adversarial.test.js
node tools/tests/skill-routing-regression.js
node tools/tests/audits.test.js
node tools/tests/mcp.test.js
node tools/bump_version.js --check
node tools/validate.js orchestration
node tools/bom.js tools rules agents README.md package.json
```

All suites above also run automatically on every push and pull request via [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) on both `ubuntu-latest` and `windows-latest`.
