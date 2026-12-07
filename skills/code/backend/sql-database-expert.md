---
name: sql-database-expert
description: Deep, gotcha-specific correctness and performance rules for SQL and relational database design — injection, N+1, transactions, indexing, migrations. Use when writing or reviewing SQL queries, ORM code, or schema/migration files, in any language.
---

# SQL / Database Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Query-correctness gotchas
- **`NULL` compared with `=`/`!=`** always yields `NULL` (neither true nor false), never matching — use `IS NULL`/`IS NOT NULL` explicitly; a `WHERE column != 'x'` silently excludes every row where `column` is `NULL`, which is rarely the intent.
- **Implicit type coercion in a `WHERE` clause** (comparing a string column to a number, or vice versa) can force a full table scan even with an index present, because the engine may not be able to use the index once it has to coerce every row's value.
- **`SELECT *`** couples the query to the table's current full column set, fetches columns nobody needed (I/O and network cost), and silently breaks if a column is renamed/reordered in ways ordinal-position code depends on — always list the columns actually needed.
- **Non-deterministic pagination** — `ORDER BY` on a column with duplicate values, without a tiebreaker (usually the primary key) included in the ordering, can return rows in different orders across pages, causing rows to be skipped or duplicated as a user pages through results.

## Injection & data-integrity gotchas
- **String-concatenated queries with any external input** — the canonical SQL injection vector, regardless of host language; always use parameterized/prepared statements with bound parameters, never build the query text from untrusted strings.
- **Multi-statement writes without a transaction** — e.g. decrementing inventory and inserting an order as two separate statements: a crash/failure between them leaves the data inconsistent. Wrap related writes in a transaction with rollback on any failure.
- **Storing timestamps without timezone context** — a naive `DATETIME` with no timezone information is ambiguous across environments/deployments; store in UTC consistently (or a timezone-aware type) and convert at the display layer.
- **Plaintext credential storage** — passwords/API secrets must be hashed with a slow, salted algorithm (Argon2id/bcrypt), never stored or logged in plaintext, and never returned in an API response.

## Performance gotchas
- **N+1 query pattern from an ORM** — accessing a lazy-loaded relation inside a loop over a result set issues one query per row instead of one query total; use eager loading / explicit joins / batched `IN (...)` fetches instead.
- **Unindexed foreign keys and frequently-filtered/joined/ordered columns** — every column that regularly appears in `WHERE`, `JOIN ON`, or `ORDER BY` on a table of meaningful size needs to be covered by an index (composite indexes for multi-column filters, in the order the query actually filters).
- **Manual, unversioned schema changes against production** — any schema change must go through a versioned migration with a matching rollback (down migration), applied the same way in every environment; a hand-run `ALTER TABLE` against production that isn't captured in a migration file will drift and eventually cause an environment-specific bug that's very hard to reproduce.

## Verification
Before trusting a query, run it against representative data volume with `EXPLAIN`/`EXPLAIN ANALYZE` and confirm it's not doing a full/sequential scan where an index scan was intended. For a migration, verify both the up and down paths actually run cleanly against a copy of real schema, not just against an empty test database.
