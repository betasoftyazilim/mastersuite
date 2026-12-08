---
name: database
description: Read-only schema inspection and SQL/NoSQL querying across PostgreSQL, Supabase, MSSQL/SQL Server, MongoDB, MySQL, and SQLite via db_schema and db_query.
---

# Database MCP (`db_query` & `db_schema`)

Inspect database schemas and run bounded read-only queries (`SELECT`, `SHOW`, `DESCRIBE`, `EXPLAIN`, `PRAGMA`) safely. Mutating SQL is blocked.

## Usage
- Schema: `db_schema(target=".", table="users")` (MSSQL supports `dbo.Users` or `Users`)
- Read-only SQL: `db_query(engine="auto", target=".", query="SELECT id, name FROM users LIMIT 20")`
- PostgreSQL / Supabase: configure `DATABASE_URL` or `SUPABASE_DB_URL` in `.env` (uses `psql`).
- Microsoft SQL Server (MSSQL): configure `MSSQL_URL` (`mssql://...`), `MSSQL_CONNECTION_STRING`, `.env` (`DB_CONNECTION=sqlsrv|mssql`, `MSSQL_HOST`/`DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, or Windows Auth), or `.NET` `appsettings.json` (`ConnectionStrings.DefaultConnection`) — uses `sqlcmd` with `-X1 -x`.
- MongoDB: configure `MONGODB_URI` in `.env` and pass the collection name as `query` (uses `mongosh`).
