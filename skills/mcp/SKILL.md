---
name: mcp
description: "Model Context Protocol (MCP) server development standards (Node.js/TypeScript and Python)."
command: "/mcp"
rules:
  - "rules/typescript.md"
  - "rules/python.md"
  - "rules/polyglot.md"
---

# /mcp — Model Context Protocol (MCP) Engineering

Follow JSON-RPC 2.0 specification, strict schema typing, and clean stdio/SSE transport when building MCP servers.

## Core Rules
1. **Type Safety:** Enforce explicit input/output schemas (Zod for TypeScript, Pydantic for Python, or strict JSON Schema).
2. **Error Handling:** Return unexpected errors cleanly inside JSON-RPC error objects (`INTERNAL_ERROR`, `INVALID_PARAMS`); never crash the server process.
3. **Stdio Integrity:** Never print logs to `stdout` (breaks JSON-RPC framing); write diagnostics to `stderr` only.
