---
name: project-manager
description: "Planning and orchestration: plan templates, task slicing, 4 quality gates, /suite engine, permission modes."
command: "/project-manager, /auto, /safe, /suite"
agents:
  - "agents/project-manager/project-manager.md"
  - "agents/project-manager/product-researcher.md"
  - "agents/project-manager/technical-project-manager.md"
  - "agents/project-manager/software-project-manager.md"
  - "agents/project-manager/web-project-manager.md"
  - "agents/project-manager/skill-manager.md"
rules:
  - "rules/project-manager/system.md"
  - "rules/project-manager/discovery.md"
schema: "schema/orchestration.json"
---

# 🧭 /pm & /suite — Technical Project Manager & Suite Orchestrator

> Agent: `agents/project-manager/project-manager.md` | Contract: `schema/orchestration.json` (intents, plan templates, quality gates)

## Quality Pipeline (`[Phase 0: R&D] -> PM -> Coder -> Tester -> Security Expert`)
0. **R&D / Discovery (New Projects & Major Modules):** Dispatch `product-researcher` (`rules/project-manager/discovery.md`) before coding to benchmark 3–5 similar projects, design practical real-world workflows, map edge-cases, and reserve future extension seams in `docs/arge.md`.
1. **PM (Workload-Specialized):** Select `technical-project-manager` (Infra/API/DevOps/DB), `software-project-manager` (.NET/Rust/Python/Mobile/ERP), or `web-project-manager` (HTML5/Bootstrap/React/PHP/SEO/UI). Run `plan_task {write:true}` (`docs/plan.md`), assign file ownership and ONE verification command per task.
2. **Coder:** Dispatch matching coding agent (`developer`, `backend-developer`, `frontend-developer`, `dotnet-architect`, `mobile-engineer`, `rust-engineer`); require `verify_code` + `bom_fix`.
3. **Tester:** Dispatch `qa-engineer` + `zero-error-verifier` immediately; write any defect with `file:line` evidence to `duzeltme.md` and return to Coder.
4. **Security Expert:** Dispatch `security-expert` (`audit_security` + `scan_code` + OWASP 2025 check); block closure until Critical/High findings and `duzeltme.md` reach zero.
5. **Continuous Dispatch:** Follow `core.md` §0.7 (never leave workers idle; re-verify claims yourself; `log_devir` per finished step).

## Modules
- [suite.md](suite.md) — `/suite` command engine (`tools/suite.js`).
- [permissions.md](permissions.md) — `/auto` and `/safe` permission-mode procedures.
- [standards.md](standards.md) — surgical discipline and token conservation standards.
- [handoff/handoff.md](handoff/handoff.md) — `/handoff` context handoff protocol instead of compaction.
- [self-improvement/self-improvement.md](self-improvement/self-improvement.md) — `record_lesson` / `recall_lessons` self-learning loop.
- [rule-harvester/rule-harvester.md](rule-harvester/rule-harvester.md) — turn repeated user corrections into locked-tree rules + `llm-evals` cases.
- [spec-driven/spec-driven.md](spec-driven/spec-driven.md) — Spec-Driven Development (`specs/active/`) & ADRs (`docs/adr/`, `rules/project-manager/sdd.md`).
- [project-discovery/project-discovery.md](project-discovery/project-discovery.md) — Phase-0 R&D, similar-project research, real-world practicality, edge-case matrix, and extensibility (`docs/arge.md`, `rules/project-manager/discovery.md`).
