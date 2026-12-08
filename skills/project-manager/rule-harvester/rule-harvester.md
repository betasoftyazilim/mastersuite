# Rule Harvester (`skills/project-manager/rule-harvester/`)

Convert repeated user corrections or recurring QA defects into permanent, verifiable plugin rules without violating the locked 6-domain folder tree.

## Trigger
- The user corrects the same mistake more than once, or `skills/qa/bug-reports/feedback-queue.md` logs a recurring defect/hallucination.

## Workflow
1. **Locate Canonical Target:** Place the new rule ONLY under `rules/{code,design,devops,project-manager,qa}/` (never at `rules/` root) and link it in `schema/orchestration.json`.
2. **Draft Regression Case:** Add a deterministic check to `tools/tests/llm-evals/eval-suite.json` so the same failure cannot regress silently.
3. **Hand Off to `skill-manager`:** Dispatch `agents/project-manager/skill-manager.md` to apply the surgical edit, run `node tools/tests/llm-evals/run_evals.js` + `node tools/validate.js orchestration`, and persist via `record_lesson`.
