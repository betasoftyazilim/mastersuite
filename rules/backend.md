# BACKEND / DATABASE RULES

## DATABASE ARCHITECTURE & SQL INTEGRITY STANDARDS
### 1. STRICTLY FORBIDDEN DATABASE PATTERNS
1. **`SELECT *` Ban in Production:** Querying with `SELECT *` on production tables is FORBIDDEN. Explicitly declare only the required columns to save memory and I/O.
2. **Unindexed Foreign Keys & Filter Columns:** Foreign keys and columns frequently used in `WHERE`, `JOIN`, and `ORDER BY` must not remain unindexed.
3. **Manual Production Schema Mutation:** Applying manual database modifications via GUI or CLI without two-step (Up/Down) versioned migration scripts is STRICTLY FORBIDDEN.
4. **Multi-Table Operations Without Transactions:** Mutating multiple related tables (e.g., balance transfers, inventory deductions) without ACID transactions is BANNED.
5. **Timezone-Agnostic Timestamps:** Storing datetimes without timezone data is FORBIDDEN. Use UTC standard and `timestamptz` or `DATETIME` with UTC normalization.
6. **Plaintext Password Storage:** Storing credentials or sensitive tokens in plaintext is a catastrophic security violation. Always use Argon2id or bcrypt with salt.

## DATABASE OPTIMIZATION & DEADLOCK RESOLUTION PLAYBOOKS
### 1. SLOW QUERY & FULL TABLE SCAN RESOLUTION
- Prepend `EXPLAIN ANALYZE` to identify Sequential Scans (`Seq Scan` / `ALL`).
- Construct targeted composite indexes:
  ```sql
  CREATE INDEX idx_orders_user_status ON orders (user_id, status, created_at DESC);
  ```

### 2. DEADLOCK PREVENTION STRATEGY
- Always acquire locks and access tables in a deterministic, identical global order across all application services (e.g., always update `accounts` before `transactions`).
- Keep transaction lifespans minimal; NEVER make external HTTP calls inside a database transaction.

## API CONTRACT VERIFICATION

- OpenAPI, Swagger or AsyncAPI files are linted with `node tools/lint.js <yol> --only=spectral` when Spectral is installed.
- Client/server changes must preserve field names, types, requiredness, status codes and error envelopes. A green source-code check alone is not proof of a contract-compatible API.
- Missing Spectral is reported as `SKIPPED` with its install command; it is never silently treated as a PASS.
