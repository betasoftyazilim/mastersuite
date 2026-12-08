# REST API RULES

## RESTFUL API DESIGN, CONTRACT & SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Resource-Oriented Clean URLs:** Use lowercase kebab-case plural nouns (`/api/v1/listings/{id}`), never verbs or querystring actions (`?action=delete`).
2. **HTTP Semantics & Idempotency:** Use accurate methods (`GET` safe/idempotent, `POST` create, `PUT` replace, `PATCH` partial update, `DELETE` remove) and status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`). Support `Idempotency-Key` on payment/critical POSTs.
3. **UTF-8 JSON & Consistent Envelopes:** Always emit `Content-Type: application/json; charset=utf-8` with unescaped Unicode; use RFC 9457 (`application/problem+json`) or a single uniform error schema across endpoints.
4. **Pagination, Filtering & Sorting:** Never return unbounded lists; enforce cursor or page/limit pagination with strict max page size and whitelisted sort/filter fields.
5. **Input Validation & Security:** Validate every body, query, and path param against a strict schema; enforce authentication, object-level authorization (BOLA prevention), rate limiting, and explicit CORS allowlists.
6. **Backward Compatibility:** Version breaking changes (`/api/v2/...`), add optional fields non-destructively, and document contracts in OpenAPI 3.1.
7. **Verification:** Exercise changed endpoints (happy path + 4xx/auth error cases) and verify status codes and JSON payloads before completion.
