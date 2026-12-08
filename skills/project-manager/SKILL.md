---
name: project-manager
description: "Planning and orchestration: plan templates, task slicing, 4 quality gates, /suite engine, permission modes."
command: "/project-manager, /auto, /pm, /safe, /suite"
agents:
  - "agents/project-manager.md"
rules:
  - "rules/system.md"
schema: "schema/orchestration.json"
---

# 🧭 /pm & /suite — Technical Project Manager & Suite Orchestrator

> Agent: `agents/project-manager.md` | Contract: `schema/orchestration.json` (intents, plan templates, quality gates)

## Flow
1. `route_task` -> plan mode `pm`? then `plan_task {write:true}` builds `docs/plan.md` from the matching template (project, feature, bugfix, audit, migration, release, refactor).
2. Refine only the slice phase: atomic tasks, each with owner agent, files and ONE verification command; `update_plan` saves the refined list.
3. Dispatch owners with their own `route_task` card; close phases with gate evidence; `log_devir` per finished task.
4. Continuous dispatch: follow `core.md` §0.7 (written queue, "who works where" table, re-run an agent's tests yourself, dispatch the next non-conflicting task at once).

## Modules
- [suite.md](suite.md) — `/suite` command engine (`tools/suite.js`).
- [permissions.md](permissions.md) — `/auto` and `/safe` permission-mode procedures.
- [standards.md](standards.md) — surgical discipline and token conservation standards.
