# QA RULES

## QA QUALITY GATES

1. **Route first:** Follow the route card, then read only the named protocol, `rules/core.md`, changed files and their contracts.
2. **Literal proof:** A test is evidence only when the real command exits successfully and its literal output is recorded (core §3).
3. **Layered coverage:** Prefer unit tests, then integration tests, then E2E. Isolate databases, clocks, network calls and external services.
4. **Regression scope:** After fixing a bug, search the whole target for the same pattern and run the matching normal protocol. Before release, run the full protocol.
5. **Failure quality:** Every finding includes file:line, a reproducible input or scenario, expected behavior and observed behavior. No speculative severity.
6. **No false green:** Do not hide failures with broad exclusions, empty assertions, swallowed exceptions, retries without a bound or test-only production branches.

## REQUIRED CHECKS

- `node tools/test.js <dil> <yol> --mode=normal` for a change; `--mode=full` before release.
- `node tools/verify.js <yol>` for syntax, type, frontend identifiers and BOM.
- `node tools/scan.js <yol>` for forbidden patterns and secrets.
- `node tools/lint.js <yol>` for installed language and contract linters.
- `node tools/audit.js <yol>` when SQL, C#/XAML, mobile or PHP-specific rules are in scope.

## INDEPENDENT REVIEW

Dispatch `zero-error-verifier` after a code change. Use `polyglot-code-reviewer` for an independent second opinion when the change crosses languages or has concurrency, resource-lifetime or compatibility risk.

## AI EVALS & CONTINUOUS SKILL IMPROVEMENT

- Run `node tools/tests/llm-evals/run_evals.js` (routing & hallucination guards) and `node tools/tests/e2e/smoke.e2e.js` (MCP/pipeline E2E) when skills, rules, or tools change.
- Log every confirmed bug, hallucination, or prompt/rule improvement note in `skills/qa/bug-reports/feedback-queue.md` and notify `skill-manager` (`agents/project-manager/skill-manager.md`) to upgrade `skills/`, `rules/`, or `tools/`.
