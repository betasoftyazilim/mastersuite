# MUTATION TESTING & ANTI-FALSE-GREEN RULES

## TEST QUALITY & MUTATION INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Kill the Misguidance Effect:** Never write tautological tests that merely mirror buggy code to turn green; tests must assert business/contract invariants independently.
2. **Critical-Path Mutation Verification:** For auth, billing, security guards, and parsers, verify that flipping key conditionals (`===` -> `!==`, `<` -> `<=`, removing a guard) causes at least one test to FAIL.
3. **Tooling When Available:** Prefer `Stryker` (JS/TS/.NET), `mutmut` (Python), `infection` (PHP), or `cargo-mutants` (Rust) on changed critical modules; report `SKIPPED` if not installed.
4. **Boundary Assertions:** Assert concrete return values, HTTP status codes, and specific error messages—forbid bare `expect(res).toBeDefined()` or empty `try/catch` in tests.
5. **Revert Mutants Always:** Never leave an injected mutant in source code after verification.
