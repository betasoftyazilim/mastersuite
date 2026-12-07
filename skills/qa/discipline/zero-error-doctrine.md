---
name: zero-error-engineering
description: "Pointer to the zero-error doctrine in rules/core.md: verification before completion, minimal diffs, trust-boundary security, no silent failure."
---

# Zero-error engineering

`rules/core.md` (always-on, already loaded; do not re-read it) holds the doctrine: §1 fatal mistakes, §2 limits (minimal diff, no unasked change), §3 proof (run the real check, quote its literal output, read before write, verify both sides of a shared contract).
Procedure: follow the `route_task` card -> change -> `node tools/verify.js <changed-path>` (detects the language; also checks undefined identifiers in .svelte/.vue/.jsx/.tsx and BOMs) -> `node tools/scan.js <path>` for forbidden patterns -> quote the literal output.
Independent check: dispatch `zero-error-verifier` (mechanical) or `polyglot-code-reviewer` (second opinion); both run the same `tools/` scripts.
