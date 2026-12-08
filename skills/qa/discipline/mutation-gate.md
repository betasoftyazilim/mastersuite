# Mutation Testing Gate (`skills/qa/discipline/mutation-gate.md`)

Load `rules/qa/mutation-testing.md` when reviewing AI-generated unit tests on security, auth, payment, or parser logic.

## Procedure
1. Inspect new assertions for vanity checks (`toBeTruthy()`, `not.toThrow()` without outcome check).
2. Run installed mutation runner (`npx stryker run`, `mutmut run`, `vendor/bin/infection`, `cargo mutants`) on touched files, or perform a 1-condition mental/temporary mutant check on the critical guard and confirm the test suite fails.
3. Log surviving mutants (weak tests) to `skills/qa/bug-reports/feedback-queue.md` or `duzeltme.md`.
