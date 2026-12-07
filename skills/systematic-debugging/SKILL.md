---
name: systematic-debugging
description: Root-cause-first debugging workflow that prevents trial-and-error token waste. Use whenever investigating bugs, runtime errors, or unexpected behavior.
---

# Systematic Root-Cause Debugging

Follow this 4-step discipline instead of random trial-and-error patches:

1. **REPRODUCE & OBSERVE:** Observe the failure with real input, logs, or browser output (`agent_browser_*`, `shell_run`, `fs_read`).
2. **PROVE ROOT CAUSE:** Pinpoint the exact line, query, header, or configuration causing the failure—not just the symptom.
3. **MINIMAL FIX & SIBLING SCAN:** Patch only what is needed, then scan sibling files with `ast_grep_search` or `fs_grep` for the same bug pattern.
4. **VERIFY END-TO-END:** Run `verification-before-completion` checks to prove the fix works.
