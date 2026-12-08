# SPEC-DRIVEN DEVELOPMENT (SDD) & ADR RULES

## SPECIFICATION-FIRST INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Discovery Before Spec (New Projects & Major Modules):** For new projects or major modules, complete Phase 0 (`docs/arge.md` + Approval Gate via `rules/project-manager/discovery.md`) first; then derive `docs/specs/active/<feature>.md` and `docs/plan.md` from it.
2. **Spec Before Code (Large Work):** For new features, multi-module changes, or architecture shifts, write a concise behavioral spec (`docs/specs/active/<feature>.md`) before generating product code.
3. **Behavioral Over Imperative:** State observable outcomes, error boundaries, and explicit out-of-scope items—not low-level line-by-line code instructions.
4. **Architecture Decision Records (ADRs):** Record non-trivial trade-offs (DB choice, auth flow, protocol, caching) in `docs/adr/NNNN-<title>.md` (Context, Decision, Consequences).
5. **Atomic Slices:** Break specs into independently verifiable slices (1–2 hour scope) with one concrete test command per slice.
6. **Living Source of Truth:** When requirements change, update the spec first, then tests, then code.
7. **Skip Overhead on Small Fixes:** Single-file bug fixes or trivial edits skip SDD artifacts and execute directly (`core.md §2`).
