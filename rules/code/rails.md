# RAILS RULES

## RUBY ON RAILS ARCHITECTURAL & SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Strong Parameters & Authorization:** Whitelist request attributes with `params.expect` / `params.require(...).permit(...)` and enforce record-level authorization (Pundit/CanCanCan) on every action.
2. **ActiveRecord Discipline:** Prevent N+1 queries with `includes`/`preload`/`eager_load`, add DB-level constraints (`null: false`, unique indexes, foreign keys) matching model validations, and paginate collections.
3. **Thin Controllers & Models:** Extract multi-step workflows into Service Objects / Interactors and query composition into Query Objects or named scopes.
4. **SQL & XSS Safety:** Always use parameterized ActiveRecord queries (`where("email = ?", email)`), never interpolate user input into `where`/`order`/`find_by_sql`, and forbid `.html_safe`/`raw` on untrusted data.
5. **Background Jobs & Transactions:** Wrap multi-record writes in `ActiveRecord::Base.transaction`, keep ActiveJob payloads idempotent (pass IDs, not full objects), and set timeouts on external HTTP calls.
6. **Migrations:** Keep migrations reversible and safe for zero-downtime deploys (avoid locking long tables without concurrent indexes).
7. **Verification:** Run RuboCop and targeted RSpec/Minitest specs on touched files before completion.
