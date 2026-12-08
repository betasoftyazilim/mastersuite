---
name: git-guardrails
description: Prevent destructive git mistakes, enforce branch isolation/worktrees, secret checks, and Conventional Commits before pushing.
command: "/git-guardrails"
---

# Git Guardrails

1. **Protect Main Branch:** Never force-push (`git push --force`) or commit directly to `main`/`master` unless explicitly instructed.
2. **Isolate Parallel Work:** Use feature branches or `git worktree` when running concurrent refactors.
3. **Pre-Commit Hygiene:** Verify `git status` and `git diff --staged` contain no `.env`, credentials, or build artifacts (`gitleaks` / `scan_code`).
4. **Clean Commits:** Use concise Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
