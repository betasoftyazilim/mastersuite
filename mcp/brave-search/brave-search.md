---
name: brave-search
description: Live web search via Brave Search API, Tavily API, or keyless DuckDuckGo fallback using web_search in master-suite.
---

# Brave Search & Web Search MCP (`web_search`)

Run deterministic web search directly from `master-suite` (`web_search`).

## Usage
- Auto backend (`BRAVE_API_KEY` -> `TAVILY_API_KEY` -> DuckDuckGo): `web_search(query="Next.js 15 caching", count=5)`
- Force provider: `web_search(query="PostgreSQL vacuum", provider="brave", count=5)`
- Optional official vendor MCP server: `@brave/brave-search-mcp-server`
