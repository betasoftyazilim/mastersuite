---
name: verification-before-completion
description: Enforce fresh runtime/command verification evidence before claiming any task, bugfix, or build is complete. Use at the end of every coding or debugging task.
---

# No Completion Claims Without Fresh Evidence (Iron Law)

Never declare a change "done", "fixed", or "working" without fresh verification output.

## 5-Step Verification Gate
1. **IDENTIFY:** Which command, test, or live check proves the claim? (`verify_code`, `run_tests`, `php -l`, `agent_browser_smoke`, `curl`, etc.)
2. **RUN:** Execute the check **fresh after the final edit**.
3. **READ:** Inspect the full output and exit code; partial checks are not full passes.
4. **VERIFY:** Confirm all requirements are satisfied; report any unverified/incomplete part explicitly.
5. **REPORT:** Cite the exact command and literal result in one line.
