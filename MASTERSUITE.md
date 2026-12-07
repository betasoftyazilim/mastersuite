# MASTER SUITE — blueprint

Pillars: **skills** (6 hubs), **agents** (12), **rules** (core.md + one file per domain), **schema** (orchestration.json: intents, domains, agents, plan templates, quality gates, token policy), plus **tools** and a local **MCP server**.

Flow: task -> `route_task` card -> (plan template via project-manager when needed) -> surgical change -> verify with the card's tools -> `log_devir`.

Token policy: Route first, read only what the card lists, let tools do the mechanical work, cap and spill long output, remember what was learned in files instead of re-reading.

Load order: route_task card -> the one rule file named on the card -> the hub module named on the card -> hub SKILL.md only when the card asks.

Quality gates: syntax, bom, security, proof.
