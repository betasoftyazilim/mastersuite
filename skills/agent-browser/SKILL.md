---
name: agent-browser
description: Token-efficient browser automation using vercel-labs/agent-browser (@e1/@e2 accessibility snapshots) integrated into master-suite MCP tools.
---

# Agent Browser (vercel-labs/agent-browser)

The `master-suite` MCP server provides `agent_browser_*` tools for fast, token-efficient browser automation.

## Core Workflow

1. Open the target URL with `agent_browser_open` (`url`, optional `session`).
2. Read interactive elements as `@e1`, `@e2` refs via `agent_browser_snapshot` (`interactive: true`).
3. Interact using `agent_browser_click`, `agent_browser_fill`, and `agent_browser_press`.
4. Verify state via `agent_browser_get`, `agent_browser_eval`, or `agent_browser_screenshot`.
5. Run one-shot viewport/image/console verification via `agent_browser_smoke(url)`.
6. Close the session with `agent_browser_close` when finished.
