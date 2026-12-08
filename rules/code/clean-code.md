# CLEAN CODE RULES

## CLEAN CODE READABILITY & MAINTAINABILITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Intention-Revealing Names:** Use domain-accurate, pronounceable names for variables, functions, and classes; avoid single-letter names (except short loop indices) and vague labels (`data`, `info`, `temp`, `handle`).
2. **Small, Single-Purpose Functions:** Keep functions focused on one level of abstraction (~20–40 lines), avoid flag parameters (`isAdmin` booleans that split behavior), and use guard clauses / early returns to flatten nesting.
3. **No Dead Code or Magic Values:** Delete unused code and replaced blocks (never leave commented-out code); extract magic numbers and strings into named constants.
4. **Explicit Error Handling:** Fail fast with contextual errors; forbid empty `catch` blocks and sentinel error codes when typed errors or exceptions fit.
5. **Comments Explain Why, Not What:** Write self-documenting code first; reserve comments for non-obvious invariants, trade-offs, or external constraints.
6. **Surgical Scope:** Follow the Boy Scout Rule strictly within the requested task scope—never refactor unrelated files unprompted.
7. **Verification:** Confirm readability, zero lint warnings, and passing tests on touched files.
