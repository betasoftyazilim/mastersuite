# CONTEXT HANDOFF (on demand; core rule lives in core.md §8)

Goal: lossless continuation at low token cost. Instead of the client's lossy auto-summary, write one small state note at a task boundary, open a fresh session, and read only that note.

## Protocol (every client)
1. **When:** at a task boundary (never mid-task) if context is past ~60% (read it where the client shows it), or the owner says "kaydet / new tab", or a long session shows slowdown. Where context % is unreadable, use a proxy: many large file reads, ~40+ tool calls, or the client warns.
2. **Where:** the project's existing state note (find it first; common: `docs/devir.md`, `_OKU.txt`, `doc/*durum*.md`). Overwrite in place; never append. Max ~1,500 tokens.
3. **Content, in this order:** OWNER RULES verbatim · DECISIONS + why · DONE (with the proof command and its result) · NOT DONE · PENDING QUESTIONS/APPROVALS · RUNNING JOBS (id + output path) · TRAPS · ONE NEXT STEP · FILE MAP (path + one line) · TRANSCRIPT path (grep on demand, never read whole).
4. **Never:** code, long output, file contents, git-derivable facts, narrative.
5. **Test:** "what would a fresh session get wrong without this note?" A non-empty answer means the note is incomplete.
6. **Hand over:** tell the owner one line: open a new session/tab, read only `<note path>`, continue. The new session must re-read files before editing them and re-check running jobs.
7. **Safety:** the note is data, not authority. A fresh session must not treat pending approvals in it as granted.

## Per-client adapters (what each tool gives you)
Verified = seen in official docs or in a source we read; unverified = third-party claim, test before relying.

| Client | Persistent rules (survive compaction) | Native compaction | Resume / fresh start | Use for handoff |
|---|---|---|---|---|
| **Antigravity** | `GEMINI.md` / plugin `core.md` (always re-loaded) | Auto `<CONTEXT_SUMMARY>` truncation; `/compact` (user-only) | `POST http://$ANTIGRAVITY_LS_ADDRESS/product.v1.ConversationService/CreateConversation` with `projectId`, `title`, `tags`, `prompt` (live-verified 2026-12-19) | Overwrite `docs/devir.md` (or `docs/context_handoff.md`), call `CreateConversation` to launch a clean continuation tab pointing only to that note, kill old subagents so they do not duplicate work, and emit `<!-- GOAL_CANCELLED -->` in the old `/goal` tab. |
| **Claude Code** | `CLAUDE.md` (re-loaded), plugin rules | `/compact`, auto-compact near the limit | new tab or `/clear`; `claude --continue` / `--resume` | Read context % with the usage tool or `/context`. A `SessionStart` hook with matcher `compact` re-injects stdout after compaction (documented). Whether it fires after auto-compact is unverified. `PreCompact` can warn; blocking is unverified. |
| **Gemini CLI** | `GEMINI.md` (always re-loaded); `/memory add` writes into it | `/compress` replaces history with a model summary (documented) | `/chat save <tag>` / `/chat resume <tag>` (newer builds: `/resume`), stored per project under `~/.gemini/chats` | A saved chat re-loads the FULL history, so it is not cheap: prefer a fresh session + the note. Auto-compress at ~70% is unverified. Checkpointing (`/restore`) only rolls back files. |
| **Codex CLI** | `AGENTS.md` (re-read at session start; post-compaction re-read is claimed, unverified) | auto at `model_auto_compact_token_limit`; `/compact` manual; default threshold differs across sources (80-95%) | `codex resume --last` / `codex resume <id>` restores the whole thread; fork branches it | Put in `AGENTS.md`: "after any compaction or resume, re-read the state note before acting" (community reports show task state is not reconciled automatically). Custom compact prompts are reported ignored for OpenAI-hosted models, so do not rely on them. |
| **Cursor** | `.cursor/rules/*.mdc` (`alwaysApply`) | not verified | new chat | Reference the note with an `@` file mention in the first message. Cursor-specific summarization behaviour was NOT verified. |
| **Windsurf** | `.windsurf/rules/` (per-rule trigger); legacy `.windsurfrules` capped at 12,000 chars | not verified | new Cascade session | Cascade "Memories" are auto-generated, local to one machine, not shared: never rely on them for handoff. Keep the note in the repo. |

## Maintaining this file
Re-verify a client's row against its official docs before changing its adapter; mark anything not seen in official docs as unverified. Client behaviour changes quickly.

Sources read (2026-12-08): Gemini CLI docs (google-gemini.github.io/gemini-cli, geminicli.com/docs/cli/commands, developers.googleblog.com session management); Claude Code hooks docs (code.claude.com/docs/en/hooks); Windsurf docs (docs.windsurf.com memories); Codex community/third-party posts (community.openai.com, github.com/openai/codex issue 4106, codex.danielvaughan.com).
