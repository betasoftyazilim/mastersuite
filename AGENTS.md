# Master Suite — Universal Agent Instructions

1. **No Assumptions & Proof Gate:** Inspect real files/schemas/APIs before coding. Never declare "done" without fresh verification output (`verify_code`, `bom_fix`, `audit_code`, tests, or `agent_browser_smoke`).
2. **Token Economy:** Call `route_task` first for non-trivial work, read targeted line ranges, and never dump large outputs into chat.
3. **Self-Learning Memory:** Call `recall_lessons` before debugging and `record_lesson` after fixing verified bugs.
4. **Frontend, SEO & Security:** Enforce Semantic HTML5, zero inline CSS/JS (`style=""`, `<style>`, `on*=`, inline `<script>`), Meta/OG/Twitter/JSON-LD (`rules/html.md`), Core Web Vitals, and OWASP Top 10:2025 (`rules/security.md`).
5. **MCP Server:** `node tools/mcp_server.js` (supports `MASTER_SUITE_MAX_CHARS=4000`, `MASTER_SUITE_LITE=1`).
6. **Auto Context Summary & Silent Resume (`~/.<provider>/messages/<project-name>/`):** At session start, silently read the latest `~/.<provider>/messages/<project-name>/summary-*.md` (or `son-ozet.md`) if present without printing its contents to chat, and continue directly. Before compaction or when context passes `~60%`, silently write `~/.<provider>/messages/<project-name>/summary-YYYY-MM-DD-HH-MM.md` + `son-ozet.md` without asking.
