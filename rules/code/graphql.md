# GRAPHQL RULES

## GRAPHQL SCHEMA, PERFORMANCE & SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Schema-First & Nullability:** Design explicit domain types, input objects, and Relay-style cursor pagination (`Connection`/`Edge`/`PageInfo`); keep nullable vs non-nullable fields intentional so partial failures do not crash entire queries.
2. **N+1 Elimination:** Batch and cache every per-request relational lookup with `DataLoader` (instantiated per request, never shared globally across users).
3. **Query Depth & Complexity Limits:** Enforce maximum query depth, cost/complexity limits, and persisted queries/allowlists in production to prevent DoS attacks.
4. **Authorization in Business Layer:** Enforce auth and object-level permissions inside resolvers/services (not only at the HTTP gateway), and disable introspection in production unless intentionally public.
5. **Typed Errors:** Return structured domain errors in mutation payloads (`userErrors`) alongside standard GraphQL `errors`, without leaking stack traces or internal SQL.
6. **Evolution Over Versioning:** Deprecate fields via `@deprecated(reason: "...")` rather than breaking existing clients.
7. **Verification:** Validate schema syntax, run resolver/integration tests, and check query batching counts before completion.
