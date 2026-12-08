# API Design Module (REST & GraphQL)

Load `rules/code/rest.md` or `rules/code/graphql.md` via `get_domain_guidance`.

## Key Workflow
- **REST:** Clean plural kebab-case URLs (`/api/v1/resources/{id}`), accurate HTTP verbs/status codes, UTF-8 JSON, pagination, BOLA authorization, OpenAPI 3.1 contracts.
- **GraphQL:** Schema-first Relay cursor pagination, per-request `DataLoader` (zero N+1), query depth/complexity limits, resolver-level authorization, typed `userErrors`.
