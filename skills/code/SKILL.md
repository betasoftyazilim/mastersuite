---
name: code
description: "Unified coding hub: PHP, Python, TypeScript/JS, C#/.NET, Go, Rust, C++/Java, Frontend (React/Next/Vue/Angular), Backend Frameworks (Laravel/Django/Rails), API (REST/GraphQL), Database, Security, Debugging, TDD, and Clean Code/SOLID."
command: "/code, /html, /mobile, /seo, /schema, /profesyonel, /api, /backend, /db, /net, /php, /polyglot, /python, /rust, /sec, /ts, /typescript"
agents:
  - "agents/code/developer.md"
  - "agents/code/backend-developer.md"
  - "agents/code/security-expert.md"
rules:
  - "rules/code/php.md"
  - "rules/code/net.md"
  - "rules/code/backend.md"
  - "rules/code/python.md"
  - "rules/code/typescript.md"
schema: "schema/orchestration.json"
---

# /code — Unified Coding Hub (Folder-Structured)

Do not read every module up front: `route_task` selects the exact folder/module you need.

| Folder | Modules | Use for |
|---|---|---|
| `api/` | `api-design.md` | REST & GraphQL contracts (`rules/code/rest.md`, `rules/code/graphql.md`) |
| `backend/` | `backend-api-expert.md`, `database-dba.md`, `sql-database-expert.md`, `security-expert.md` | API architecture, 3NF/indexes/migrations, SQL tuning, secrets |
| `debugging/` | `systematic-debugging.md` | Root-cause isolation and reproducible bug fixing |
| `frameworks/` | `backend-frameworks.md` | Laravel, Django, Rails (`rules/code/laravel.md`, `django.md`, `rails.md`) |
| `frontend/` | `react-nextjs.md`, `vue-angular.md` | React 19, Next.js App Router, Vue 3, Angular (`rules/code/react.md`, `nextjs.md`, `vue.md`, `angular.md`) |
| `go/` | `go-expert.md` | Go 1.22+ concurrency, `context.Context`, race safety |
| `html/` | `SKILL.md`, `bootstrap.md`, `accessibility.md`, `seo/` (5 folders), `design/`, `premium-web-art-director/` | Semantic HTML5, Bootstrap 5.3, SEO/Schema, `/profesyonel` web engineering |
| `mobile/` | `SKILL.md`, `android-apk.md`, `mobile-optimization-expert.md`, `references/` | Android (Kotlin/Compose), iOS (SwiftUI), Flutter, APK build & optimization |
| `net/` | `csharp-expert.md` | C# 12–14, WPF/MVVM, EF Core, MSBuild, XAML |
| `php/` | `php-expert.md`, `frameworks.md`, `php-security.md` | Strict PHP 8.3/8.4, mini-MVC, PDO, OWASP security |
| `polyglot/` | `cpp.md`, `go.md`, `java.md`, `rust.md` | Cross-language memory safety and concurrency |
| `python/` | `python-expert.md`, `standards.md` | Typing, async, packaging, `uv`/venv discipline |
| `quality/` | `clean-code-solid.md` | Clean Code & SOLID principles (`rules/code/clean-code.md`, `rules/code/solid.md`) |
| `rust/` | `rust-expert.md`, `review.md`, `build-fix.md`, `async-web.md`, `unsafe-ffi.md`, `lints/` | Layered Rust engineering, clippy policy (`tools/rust.js`) |
| `security/` | `security-audit.md` | OWASP 2025, injection, auth/session & secrets audits |
| `testing/` | `tdd.md` | Test-driven development workflow (`rules/qa/jest.md`, `pytest.md`, `cypress.md`, `playwright.md`) |
| `typescript/` | `standards.md`, `gotchas.md` | Strict TS, event-loop and promise gotchas |

Short commands: `/php` `/python` `/typescript` `/net` `/polyglot` `/backend` `/api` `/db` `/sec` `/ts` `/rust` (aliases pointing to the folders above).
