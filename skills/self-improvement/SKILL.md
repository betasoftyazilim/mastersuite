---
name: self-improvement
description: Record verified bug root causes and fixes into global master-suite memory and recall past lessons before debugging.
---

# Self-Improving Error Memory

Every verified root cause and fix is stored globally (`~/.master-suite/lessons.json`) and automatically injected on the first touch of matching domain files.

## Workflow
1. **Before Debugging:** Call `recall_lessons(query)` to check if a similar issue was already solved.
2. **After Fixing:** Only after passing verification (`verification-before-completion`), call `record_lesson(category, symptom, root_cause, fix)`.
3. **Token Economy:** Store concise root causes and exact fixes only; avoid pasting raw logs or large code blocks.
