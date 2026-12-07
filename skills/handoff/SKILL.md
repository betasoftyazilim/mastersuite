---
name: handoff
description: Create a compact 15-line context handoff summary before switching to a fresh chat tab to save tokens without losing state.
command: "/handoff"
---

# Handoff — Token-Efficient Session Transfer

Before moving to a fresh chat tab, write a concise `docs/handoff.md` (or `log_devir`) summary:

1. **Goal & Status:** What was requested, what is done, and what remains open.
2. **Changed Files:** Only touched file paths and 1-line summaries.
3. **Verified / Open Tests:** Commands that passed and any remaining failure.
4. **Next First Step:** Exact file and action to execute first in the new tab.
