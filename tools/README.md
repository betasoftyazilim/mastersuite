# Tools

Kategoriler: `catalog/index.json`. Kök CLI yolları MCP/hook ve eski kartlarla uyumluluk için korunur; gerçek sorumluluk alanları bu katalogda gruplanır.

One CLI per function. Conventions: `--json` prints the tools/lib/report.js JSON, `--verbose` lists PASS rows, exit 0 = no FAIL / 1 = FAIL / 2 = usage. Reports are compact by default (only FAIL/WARN/MANUAL/SKIPPED + a summary line).

| Tool | Purpose |
|---|---|
| `audit.js` | Deep audits without a compiler: C# + XAML, Android/iOS/Flutter, SQL migrations, PHP house rules (`--only=csharp,xaml,mobile,sql,php`, `--quick`) |
| `architecture.js` | Opt-in layer/dependency boundary audit; configured forbidden edges and circular layer dependencies, missing config = SKIPPED |
| `bom.js` | UTF-8 BOM / mojibake scan and `--fix` (single file or directory) |
| `hook.js` | Plugin hook: session-start project memory, BOM guard and once-per-session rule injection by file type |
| `lint.js` | Adapter for installed external linters (Spectral OpenAPI/AsyncAPI, kubeconform Kubernetes, TFLint Terraform, ESLint, .NET format and NuGet vulnerability audit, ruff, phpstan, golangci-lint, semgrep, gitleaks, trivy, biome, sqlfluff, swiftlint, detekt, axe...); missing ones are SKIPPED with an install hint (`--list`) |
| `project.js` | `profile` (stack -> docs/proje_profili.json), `plan` (template -> docs/plan.md), `log` (devir), `status`, `init` |
| `release.js` | Release preflight: version, changelog, secret/private-key artifacts, rollback evidence and optional CycloneDX generation |
| `route.js` | Task/paths -> dispatch card (`--json`, `--list`, `--command=/x`, `--domain=id`, `--paths=a,b`) |
| `scan.js` | Forbidden patterns, secrets, weak crypto, injection, insecure deserialization (taint-aware, test fixtures downgraded) |
| `security.js` | Static scan + live HTTP headers/cookies/TLS (`--url=`) |
| `observability.js` | Structured-log redaction, health-path and OpenTelemetry marker audit; missing config is SKIPPED |
| `performance.js` | Numeric performance-budget and k6-script threshold audit; parses k6 without generating traffic |
| `reliability.js` | Rules/skills/agents/schema reference integrity and instruction-hygiene gate |
| `uiux.js` | Cross-platform UI/UX gate for Web, .NET XAML/WPF, Android/Compose and iOS/SwiftUI; static evidence plus explicit manual gate |
| `selftest.js` | Plugin self-test: MCP server end to end + hook (`--no-browser`) |
| `seo.js` | SEO/GEO/AEO: html, social, headings, schema, links, robots, vitals, dom; `--live` PageSpeed; `gen llms|indexnow` |
| `suite.js` | `/suite` engine: project, status, start, stop, test (4 gates), fix, add lang, update |
| `test.js` | Per-language test runner: `<lang> <path> --mode=normal|full` |
| `ui.js` | Bootstrap lint, color/typography contrast, editorial-copy humanness (`--stdin`) |
| `validate.js` | `orchestration` (schema + cross-reference integrity), `schema <schema> <data>` |
| `verify.js` | Compile/lint/type-check by language (also single files without a project), frontend identifiers, BOM, include casing |
| `healthcheck.js` | Salt-okunur paket sağlık testi: dosya sözleşmeleri, Node sözdizimi, MCP initialize/tools-list ve beş bundled linter |

Klasör ağacı: `lib/` paylaşılan çalışma kodu; `lib/seo/` tek SEO modül kaynağı; `mcp/` MCP modülleri; `tests/` regresyon testleri; `bin/` sürüm sabitli Windows lint çalıştırıcıları; `catalog/` kategori kataloğu. `with_server.py` E2E testleri için geçici sunucu başlatır.
MCP server: `mcp_server.js` (registered in `.mcp.json`).
