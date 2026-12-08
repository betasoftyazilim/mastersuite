# PROJECT DISCOVERY, R&D & APPROVAL GATE RULES

## PHASE-0 DISCOVERY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Evidence-Backed Research · Practical Real-World Design
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **No Code Before Discovery & Approval (New Projects & Major Modules):** For any new project, major module, or product redesign, execute Phase 0 (`product-researcher` -> `docs/arge.md`) and pass the **Hard Approval Gate** before creating any product source file or locking `docs/plan.md`.
2. **Sufficiency Check & Targeted Question Loop:** Before modeling scope, verify whether goal, audience, constraints, and expectations are clear. If anything is missing—or if a new ambiguity appears during any discovery step—pause and ask targeted questions instead of guessing.
3. **Similar-Project Benchmark & Proactive Idea Enrichment:** Always use `web_search` / `web_fetch` to study 3–5 real comparable products. Do not merely mirror the user's raw prompt: propose proven industry standards, practical differentiators, and pitfalls to avoid.
4. **Structured Technical Blueprint Before Code:** Produce concrete artifacts in `docs/arge.md`: (a) Scope & MVP/Phase-2/3 boundaries, (b) Entity Inventory, (c) Extensible ERD (fields, constraints, migration order, future extension seams), (d) Role-Based Flows & State Machine, (e) Edge-Case/Risk/Assumption Matrix, and (f) Dependency-ordered Task Tree & DoD.
5. **Real Functionality & User Practicality Gate:** Never stop at raw CRUD. Audit every main workflow for fewest clicks, smart defaults, fast search/filter/sort, bulk actions where natural, undo/cancel safety, empty/loading/error states, and real device ergonomics (mobile/field or keyboard-first desktop).
6. **Future-Proof Extensibility Without Over-Engineering:** Anticipate likely Phase-2/Phase-3 additions (roles, branches/tenants, notifications, exports, API/webhooks, integrations) and design clean schema/module seams so future features attach cleanly without rewrites.
7. **Zero Overhead on Small Fixes:** Single-file bug fixes, style tweaks, or minor mechanical edits skip Phase 0 and execute directly (`core.md` §2).
