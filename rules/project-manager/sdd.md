# SPEC-DRIVEN DEVELOPMENT (SDD) & ADR RULES

## SPECIFICATION-FIRST INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Spec Before Code (Large Work):** For new features, multi-module changes, or architecture shifts, write a concise behavioral spec (`specs/active/<feature>.md`) before generating product code.
2. **Behavioral Over Imperative:** State observable outcomes, error boundaries, and explicit out-of-scope items—not low-level line-by-line code instructions.
3. **Architecture Decision Records (ADRs):** Record non-trivial trade-offs (DB choice, auth flow, protocol, caching) in `docs/adr/NNNN-<title>.md` (Context, Decision, Consequences).
4. **Atomic Slices:** Break specs into independently verifiable slices (1–2 hour scope) with one concrete test command per slice.
5. **Living Source of Truth:** When requirements change, update the spec first, then tests, then code.
6. **Skip Overhead on Small Fixes:** Single-file bug fixes or trivial edits skip SDD artifacts and execute directly (`core.md §2`).
