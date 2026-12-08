# Rules — one file per domain

`rules/` (plugin root). Sizes are not listed here (they go stale); check with `node tools/healthcheck.js`.

| File | Scope | Loaded |
|---|---|---|
| `core.md` | Always-on: hard rules, fatal mistakes, limits, proof, telemetry, Turkish data integrity, HTML digest, tool synthesis, project memory | every session (CLAUDE.md import) |
| `ai-reliability.md` | Evidence, uncertainty labels, safety boundaries, anti-failure patterns | route card / on demand |
| `context-handoff.md` | Context handoff instead of compaction: protocol and per-client adapters | on demand (`/handoff`, core §8) |
| `php.md` | PHP 8.3/8.4 | hook on `.php` |
| `python.md` | Python 3.12+ | hook on `.py` |
| `typescript.md` | TypeScript / Node | hook on `.ts` `.js` |
| `net.md` | .NET / C# / WPF (general; project-specific POS rules live in the project instructions) | hook on `.cs` `.xaml` |
| `mobile.md` | Android / iOS | hook |
| `rust.md` | Rust | hook on `.rs` `Cargo.toml` |
| `polyglot.md` | C++, Go, Java portability and concurrency; Go section; live-binary check | hook |
| `backend.md` | API + database | route card |
| `devops.md` | CI/CD, containers, servers | route card |
| `qa.md` | Test, verification, regression discipline | route card |
| `html.md` | HTML, Bootstrap, accessibility (also loaded when any touched file holds HTML markup) | hook on `.html` `.css` `.vue` `.jsx` `.tsx`, templates |
| `html-templates.md` | Template layer architecture (layout / page / partial / component) | on demand (`fs_read`) |
| `seo.md` | SEO / GEO / AEO Engine V3.0 | route card |
| `design.md` | Unified web design precedence | route card |
| `ui-ux.md` | UI/UX and accessibility contract (web, XAML, mobile) | route card |
| `security.md` | Cross-language security rules | route card for security audits |
| `architecture.md` `release.md` `observability.md` `performance.md` | Architecture review, release gate, SRE, performance budgets | route card |
| `system.md` | Paths, plans, isolation, directive logging | project-manager governance |
| `AGENTS.md` | Universal agent charter (Claude, Codex, Cursor) | other clients |

`core.md` is imported by CLAUDE.md in every session. The `route_task` card names the one other file you need; MCP `get_domain_guidance` returns it directly. The hook loads a domain file once per session, the first time you touch a matching file.
