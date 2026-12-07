# MASTER SUITE — agent charter (Claude, Codex, Cursor)

Source of truth: the `master-suite` plugin. First step of every task: `route_task` (or `node tools/route.js "<task>"`), then follow the card. Always-on rules: `rules/core.md`. Domain rulebooks: `rules/<domain>.md`, read only when the card names them.

## Hubs
- **code** `/code` `/api` `/backend` `/db` `/net` `/php` `/polyglot` `/py` `/python` `/sec` `/ts` `/typescript` — Coding hub: PHP, Python, TypeScript/JS, C#/.NET, C++/Go/Java/Rust plus API, database and security modules
- **devops** `/devops` — Docker, Nginx/Apache, SSL/TLS, CI/CD, deployment and rollback standards
- **polyglot** `/polyglot` — C++, Go, Java and Rust compiler, concurrency and portability standards
- **html** `/html` `/a11y` `/bootstrap` `/content` `/docs` `/dom` `/schema` `/seo` `/ui` — HTML/Bootstrap/UI, WCAG, SEO Engine V3.0, JSON-LD, documentation and copy modules
- **mobile** `/mobile` — Native Android (Kotlin/Compose) and iOS (SwiftUI) plus mobile Core Web Vitals
- **project-manager** `/project-manager` `/auto` `/pm` `/safe` `/suite` — Planning and orchestration: plan templates, task slicing, 4 quality gates, /suite engine, permission modes
- **qa** `/qa` `/hunt` `/mcp` `/test` `/verify` — Tests, verification, debugging, bug hunting, review, simplification, MCP/skill building; per-language test protocols
- **architecture** `/architecture` — Dependency direction, layer boundaries and architecture-test evidence
- **release** `/release` — Release readiness, SBOM/provenance, dependency risk and rollback evidence
- **observability** `/observability` — Structured logs, traces, metrics, health signals and SLO evidence
- **performance** `/performance` — Numeric budgets, safe load testing and measured regressions
- **ai-reliability** — Evidence-first reasoning, uncertainty calibration, least privilege and prompt-injection resistance
- **ui-ux** `/ui-ux` — Web, .NET XAML/WPF and mobile design-system, usability and accessibility quality

## Quality gates
1. **syntax:** php -l / node --check / py_compile / tsc --noEmit passes for every changed file (tools/verify.js)
2. **bom:** No UTF-8 BOM (0xEF 0xBB 0xBF): node tools/bom.js --fix <file>
3. **security:** No raw SQL concatenation, unescaped output or exposed secrets (tools/scan.js, tools/security.js)
4. **proof:** Completion is reported with literal command output, never a paraphrase
5. **reliability:** Assumptions, unknowns, skipped checks and external-action authorization are explicit; no false green or unsupported certainty
6. **ui-ux:** Platform-appropriate semantics, accessible names, visible focus, target sizes and full state matrix are evidenced; visual/device checks remain explicit MANUAL when not run

## Output
No greetings or recaps; short telemetry; no code dumps in chat; finish with the two-line usage report taken from the real usage tool, never estimated.
