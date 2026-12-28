# MASTER SUITE — blueprint

Pillars: **skills** (6 hubs), **agents** (12), **rules** (core.md + one file per domain), **schema** (orchestration.json: intents, domains, agents, plan templates, quality gates, token policy), plus **tools** and a local **MCP server**.

Flow: task -> `route_task` card -> (plan template via project-manager when needed) -> surgical change -> verify with the card's tools -> `log_devir`.

Token policy: Route first, read only what the card lists, let tools do the mechanical work, cap and spill long output, remember what was learned in files instead of re-reading.

Load order: route_task card -> the one rule file named on the card -> the hub module named on the card -> hub SKILL.md only when the card asks.

Quality gates: syntax, bom, security, proof.

Command Brain (`tools/brain/` — `m0-token-handoff`..`m6-observability`, root CLI `tools/brain_command.js` / MCP `command_brain`): `M0` Token Gate (`fast-path | normal | lean | brake` + `preferSubcontext`), Grouped New-Context Handoff (`tools/brain_handoff.js`, `>=60%` / `PreCompact` -> `CreateConversation` + `conversationGroupId`) & 10-Context Rollover (`tools/brain/m0-token-handoff/rollover.js`: `master-ozet.md` -> grouped new context -> automatic JSON+MD backup -> archive or `--confirm-delete`) -> `M1` Router -> `M2` Hook, Secret, `[BRAIN LEARN]` & `H7` Architecture Gate (`tools/architecture.js`) -> `M3` Hybrid Memory & User Directives (`tools/lib/brain.js`) -> `M4` Gap, Phase-0 Project-Start Gate (`ask-discovery -> docs/arge.md -> await-project-start`) & Approval Gate (`tools/brain_gap.js`, `tools/brain_evolve.js`) -> `M5` Hygiene (`tools/memory_hygiene.js`, default `--dry-run`) -> `M6` Report & Backup (`tools/memory_report.js --html|--export|--import`).
