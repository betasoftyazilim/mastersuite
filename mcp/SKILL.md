---
name: mcp
description: "Model Context Protocol (MCP) engineering hub and all bundled MCP tool folders (GitHub, Brave Search, Database, Cloudflare/AWS, Slack/Notion, OpenRouter, REA, Playwright, Agent Browser, Obscura, ast-grep, Context7, Repomix)."
command: "/mcp"
rules:
  - "rules/code/typescript.md"
  - "rules/code/python.md"
  - "rules/code/polyglot.md"
---

# /mcp — Model Context Protocol (MCP) Hub

Follow JSON-RPC 2.0 specification, strict schema typing, and clean stdio/SSE transport when building or operating MCP servers.

## Core Engineering Rules
1. **Type Safety:** Enforce explicit input/output schemas (Zod for TypeScript, Pydantic for Python, or strict JSON Schema).
2. **Error Handling:** Return unexpected errors cleanly inside JSON-RPC error objects (`INTERNAL_ERROR`, `INVALID_PARAMS`); never crash the server process.
3. **Stdio Integrity:** Never print logs to `stdout` (breaks JSON-RPC framing); write diagnostics to `stderr` only.

## MCP Folders (`mcp/<name>/`)
- [agent-browser/agent-browser.md](agent-browser/agent-browser.md) — `agent_browser_*` browser snapshots & smoke checks
- [obscura/obscura.md](obscura/obscura.md) — `obscura_*` lightweight V8 headless render, smoke & local CDP server
- [ast-grep/ast-grep.md](ast-grep/ast-grep.md) — `ast_grep_search` structural AST search & rewrite
- [brave-search/brave-search.md](brave-search/brave-search.md) — `web_search` (Brave Search, Tavily, DuckDuckGo)
- [cloudflare-aws/cloudflare-aws.md](cloudflare-aws/cloudflare-aws.md) — `cloud_ops` (Cloudflare API v4 & AWS CLI)
- [context7/context7.md](context7/context7.md) — `context7_docs` & `skills_discover`
- [database/database.md](database/database.md) — `db_query` & `db_schema` (PostgreSQL, Supabase, MongoDB, MySQL, SQLite)
- [github/github.md](github/github.md) — `github_ops` (GitHub REST API v3)
- [openrouter/openrouter.md](openrouter/openrouter.md) — `openrouter_route` (multi-LLM discovery & routing)
- [playwright-mcp/playwright-mcp.md](playwright-mcp/playwright-mcp.md) — `@playwright/mcp` browser automation
- [rea/rea.md](rea/rea.md) — `rea_run` (`morluto/rea` reverse engineering CLI)
- [repomix/repomix.md](repomix/repomix.md) — `repomix_pack` repository context packer
- [slack-notion/slack-notion.md](slack-notion/slack-notion.md) — `workspace_ops` (Slack & Notion)
