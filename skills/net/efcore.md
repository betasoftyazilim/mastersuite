---
name: efcore
description: EF Core 9/10 data access, migrations, query correctness and provider portability.
---

# EF Core module

- Treat `DbContext` as a short-lived unit of work; never share it across threads.
- Review generated SQL and query shape for N+1, accidental tracking and unbounded result sets.
- Every schema change has a reviewed Up path, a safe Down/rollback story and provider-specific evidence.
- Run `dotnet ef migrations has-pending-model-changes` when supported, then validate the migration against the project's test database strategy.
- Keep SQLite and SQL Server differences explicit; never assume provider equivalence.
