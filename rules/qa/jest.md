# JEST RULES

## JEST UNIT & INTEGRATION TESTING INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **AAA Structure & Behavior Focus:** Follow Arrange-Act-Assert; test observable behavior and public contracts rather than private implementation details.
2. **Deterministic Isolation:** Never share mutable state across tests; call `jest.restoreAllMocks()` / `jest.clearAllMocks()` in `afterEach` and use fake timers (`jest.useFakeTimers()`) instead of real `setTimeout` waits.
3. **Minimal, Honest Mocking:** Mock only external boundaries (HTTP, DB, clock, filesystem); never mock the unit under test.
4. **Async & Error Assertions:** Always `await` async expectations (`expect(fn()).rejects.toThrow(...)`) and never leave floating promises or open handles (`--detectOpenHandles`).
5. **Readable Coverage:** Cover happy paths, edge cases, empty/null inputs, and error paths; avoid brittle massive snapshots.
6. **Fast Targeted Runs:** Run only affected test files during iteration (`npx jest path/to/file.test.ts`), not the entire suite unless requested.
7. **Verification:** Report exact executed Jest command and literal pass/fail counts.
