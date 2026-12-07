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
4. Continuous dispatch (core.md §0 rule 8, owner order 2026-11-08): keep a written queue (`docs/biten.md` "SIRADAKİ İŞLER") and a "who works where" table (task, session/agent, file area, state). The moment an agent finishes, re-run its tests yourself, then send the next non-conflicting queued task to a NEW worker at once; long tasks become VISIBLE linked sessions (start_session), hidden sub-agents only for short or read-only work. Conflicting tasks start when the owner of the shared files finishes. One owner per file set; shared files (adapters, index, rpc registry) only via `Edit` of own lines. Never idle, never ask the owner the same question twice, apply the recommended option when unanswered. Final step: full tests + build + package + install commands.

## Modules
- [suite.md](suite.md) — `/suite` command engine (`tools/suite.js`).
- [permissions.md](permissions.md) — `/auto` and `/safe` permission-mode procedures.
- [standards.md](standards.md) — surgical discipline and token conservation standards.
