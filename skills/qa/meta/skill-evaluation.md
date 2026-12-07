# Skill evaluation: use after a routing or workflow change

Keep one default workflow and load only the reference required by the task. Start with a few realistic requests plus a boundary case, rather than expanding the instruction set speculatively.

## Measurable acceptance

Use the previous backed-up version as baseline on identical inputs. For routing/metadata edits run:

- node tools/validate.js orchestration
- node tools/tests/skill-routing-regression.js

These are deterministic structural/routing checks, not model output quality evaluations. For substantive workflow changes, compare old/new executions in separate clean contexts and isolated output directories. Record task success against observable assertions, unintended changes, duration and tokens when actually available; mark unavailable values as unknown. Keep the change only when the target behavior improves without relevant regressions. Inspect execution traces and use human review for visual/style judgments. Do not present a text-length reduction or static PASS as evidence of better product quality.

## Sources reviewed 2026-10-22

- https://agentskills.io/skill-creation/best-practices — coherent scope, clear defaults, conditional references, moderate detail.
- https://agentskills.io/skill-creation/evaluating-skills — realistic cases, old/new baseline, isolated runs, observable assertions.
- https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills — progressive loading and executable reusable checks.
