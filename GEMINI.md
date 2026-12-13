# Master Suite — Gemini / Antigravity Instructions

Follow `rules/core.md`, `rules/code/html.md`, `rules/design/design.md`, and `rules/code/security.md`.
Use `master-suite` MCP tools (`route_task`, `recall_lessons`, `ast_grep_search`, `context7_docs`, `agent_browser_smoke`, `verify_code`, `bom_fix`, `audit_ui`, `audit_seo`, `audit_security`, `record_lesson`) automatically on every project.
Auto Context Summary & Silent Resume: At session start, silently read the latest `~/.gemini/messages/<project-name>/summary-*.md` (or `son-ozet.md`) if present without printing it to chat, and continue directly. Before compaction or when context passes `~60%`, silently write `~/.gemini/messages/<project-name>/summary-YYYY-MM-DD-HH-MM.md` + `son-ozet.md` without asking.
