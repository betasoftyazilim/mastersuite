---
name: code
description: "Coding hub: PHP, Python, TypeScript/JS, C#/.NET, C++/Go/Java/Rust plus API, database and security modules."
command: "/code, /api, /backend, /db, /net, /php, /polyglot, /py, /python, /rust, /sec, /ts, /typescript"
agents:
  - "agents/developer.md"
  - "agents/backend-developer.md"
  - "agents/security-expert.md"
rules:
  - "rules/php.md"
  - "rules/net.md"
  - "rules/backend.md"
  - "rules/python.md"
  - "rules/typescript.md"
schema: "schema/orchestration.json"
---

# /code — coding hub (languages + backend)

Do not read this index to start work: `route_task` names the exact module. Modules are plain files under `skills/code/`.

| Area | Module | Use for |
|---|---|---|
| PHP | code/php/php-expert.md | strict types, mini-MVC, PDO, PHP gotchas |
| PHP | code/php/frameworks.md | Laravel, Symfony, CodeIgniter 4, Yii2, Slim 4 |
| PHP | code/php/php-security.md | OWASP-mapped PHP audit checklist |
| Backend | code/backend/backend-api-expert.md | REST/IPC contracts, auth, errors, PHP architecture conventions |
| Backend | code/backend/database-dba.md | 3NF, indexes, migrations, PHP-MySQL (PDO) integration |
| Backend | code/backend/sql-database-expert.md | SQL dialect details, tuning |
| Backend | code/backend/security-expert.md | secrets, headers, crypto (tools: security.js, scan.js) |
| .NET | code/net/csharp-expert.md (C#, WPF/MVVM, EF Core, MSBuild, XAML design) | C# 12-14, WPF/MVVM, EF Core |
| Python | code/python/python-expert.md, code/python/standards.md | typing, async, packaging |
| TypeScript | code/typescript/standards.md, code/typescript/gotchas.md | strict mode, event-loop and promise gotchas |
| Polyglot | code/polyglot/cpp.md, go.md, java.md, rust.md | memory safety and concurrency per language |
| Rust | code/rust/rust-expert.md (+ review.md, port.md, unsafe-ffi.md, async-web.md, domains.md, lints/) | advanced Rust: layered reasoning, async/unsafe discipline, clippy policy; tool `tools/rust.js` |

Short commands: `/php` `/python` `/typescript` `/net` `/polyglot` `/backend` `/api` `/db` `/sec` `/py` `/ts` (hidden aliases that point at the modules above).
