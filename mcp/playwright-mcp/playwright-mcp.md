---
name: playwright-mcp
description: Multi-tab, accessibility-snapshot browser automation and E2E verification via Microsoft @playwright/mcp.
---

# Playwright MCP (`@playwright/mcp`)

Microsoft's Playwright MCP server bundled with `master-suite` for multi-tab, dialog, file upload, network/console, and accessibility-tree browser testing.

## Usage Notes
- Use `agent_browser_smoke` for fast one-shot `375px`/`1280px` overflow + broken-image + console checks.
- Use `playwright` MCP tools (`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_resize`) for complex multi-step forms, dialogs, and file uploads.
