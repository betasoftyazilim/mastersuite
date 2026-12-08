---
name: openrouter
description: Multi-LLM model discovery, pricing lookup, and prompt routing via openrouter_route in master-suite.
---

# OpenRouter MCP (`openrouter_route`)

Discover available models/pricing (keyless) and route prompts across LLM providers via `openrouter_route`.

## Usage
- Discover models (keyless): `openrouter_route(action="models", query="gemini", limit=10)`
- Route prompt (`OPENROUTER_API_KEY`): `openrouter_route(action="chat", model="google/gemini-2.5-flash", prompt="...")`
