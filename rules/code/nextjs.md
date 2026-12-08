# NEXT.JS RULES

## NEXT.JS APP ROUTER & FULL-STACK INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Server Components First:** Default to React Server Components (RSC); add `'use client'` only at leaf interactive boundaries.
2. **Data Fetching & Caching:** Fetch data on the server with explicit cache/revalidation semantics (`revalidate`, `cache: 'no-store'`, `revalidateTag`). Avoid client-side fetch waterfalls.
3. **Server Actions & Route Handlers:** Validate every input with a schema (e.g., Zod), enforce auth/RBAC on every action/route, and return typed error objects rather than leaking stack traces.
4. **Assets & Metadata:** Use `next/image` (with explicit dimensions/sizes), `next/font`, and the Metadata API (`generateMetadata`) for SEO, OpenGraph, and canonical URLs.
5. **Secrets & Env Separation:** Never expose server-only secrets via `NEXT_PUBLIC_*` prefixes; guard server modules with `server-only`.
6. **Routing & Boundaries:** Provide `loading.tsx`, `error.tsx`, and `not-found.tsx` for route segments; keep middleware lightweight and edge-compatible.
7. **Verification:** Run `next lint`, `tsc --noEmit`, and targeted build/route verification before completion.
