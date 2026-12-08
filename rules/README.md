# Rules — Folder-Structured by Domain (Mirrors `skills/`)

`rules/` (plugin root). Sizes are verified with `node tools/healthcheck.js`.

## Root (Always-On Core)
| File | Scope | Loaded |
|---|---|---|
| `core.md` | Always-on: hard rules, fatal mistakes, limits, proof, telemetry, Turkish data integrity, HTML digest, tool synthesis, project memory | every session |
| `AGENTS.md` | Universal agent charter (Claude, Codex, Cursor, Gemini) | other clients |

## Domain Folders (`rules/<hub>/`)
| Folder | Files | Scope |
|---|---|---|
| `rules/code/` | `php.md`, `python.md`, `typescript.md`, `net.md`, `rust.md`, `polyglot.md`, `mobile.md`, `html.md`, `html-templates.md`, `seo.md`, `react.md`, `nextjs.md`, `vue.md`, `angular.md`, `backend.md`, `laravel.md`, `django.md`, `rails.md`, `graphql.md`, `rest.md`, `security.md`, `clean-code.md`, `solid.md` | Languages, HTML/SEO, frameworks, APIs, security, Clean Code & SOLID |
| `rules/design/` | `design.md`, `ui-ux.md` | Visual design precedence, UI/UX and WCAG 2.2 contracts |
| `rules/devops/` | `devops.md`, `docker.md`, `kubernetes.md`, `terraform.md`, `aws.md`, `github-actions.md`, `gitlab-ci.md`, `architecture.md`, `observability.md`, `performance.md`, `release.md` | Containers, K8s, IaC, cloud, CI/CD, SRE, release gates |
| `rules/qa/` | `qa.md`, `ai-reliability.md`, `jest.md`, `cypress.md`, `playwright.md`, `pytest.md` | Verification, AI reliability, unit/component/E2E testing |
| `rules/project-manager/` | `system.md`, `context-handoff.md` | Plans, isolation, directive logging, context handoff |

Use MCP `get_domain_guidance(domain="<name>")` to load any rulebook on demand; `hook.js` loads matching domain rules automatically once per session on file touch.
