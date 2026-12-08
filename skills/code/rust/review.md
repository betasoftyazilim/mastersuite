---
name: rust-review
description: Prioritized review of existing Rust (file, crate, diff or PR). Every finding cites the rule it breaks, the evidence and a concrete fix; tool-first, then judgment. Use when asked to review, audit or "check" Rust code.
---

# Rust Review

> Rules: `rules/code/rust.md`. Method: tool first, then read the risky parts, then report. Never report a finding you did not locate in the code.

## Procedure
1. **Scope:** `git diff --stat <base>` or the named files/crates. Note crate type (lib/bin/server/FFI/embedded) — it changes severity.
2. **Mechanical pass:** `node tools/rust.js <path> --cargo` → static audit + fmt/check/clippy/test. Copy FAIL/WARN rows verbatim as evidence. Missing tools = `SKIPPED` in the report.
3. **Judgment pass, in this order (stop reading deeper only after the top risks are covered):**
   1. **Soundness & safety:** `unsafe` blocks (SAFETY comment true? aliasing, lifetimes, uninit, `Send/Sync`), FFI boundaries (null, length, ownership, panics across `extern "C"`), `transmute`, raw pointers.
   2. **Correctness under failure:** unwrap/expect/index on external input, integer overflow/casts, `Result` ignored, partial writes, non-atomic file updates (write temp + rename), retries without bound, timeouts missing on every await that touches the network/disk.
   3. **Concurrency:** lock held across await, lock ordering, blocking in async, unbounded channels/tasks, shutdown/cancellation, shared mutable state, `Arc<Mutex>` hot spots, data races hidden by `unsafe impl Sync`.
   4. **Security:** untrusted input to paths (`..`, symlinks, absolute), shell/SQL/header/log injection, request-size and time limits (slowloris, decompression bombs), TLS verification disabled, secrets in logs/Debug, `dangerous_*` APIs, privilege drop order (setgroups → setgid → setuid, verify cannot regain root).
   5. **API & design:** public fields on invariant types, `Box<dyn Error>`/`String` errors in public API, missing `#[non_exhaustive]`, bool params, stringly-typed domain, leaky abstractions, missing `Debug`/`Send`.
   6. **Performance:** allocation or clone in hot loops, `format!` per request, N+1 IO, `Vec` where iterator, missing capacity, O(n²) over user-sized input — only with a plausible load argument.
   7. **Tests & docs:** failure paths tested? flaky `sleep`? doc examples with `unwrap`? `# Errors`/`# Safety` sections? tests that assert nothing (always-true assertions)?
   8. **Style:** only what clippy/rustfmt did not catch; never block on taste.
4. **Verify claims of the author** (reports like "wired", "integrated", "tested"): grep that the function is called from the real entry path (`main`, request handler), not only from its own tests. An unused `pub fn` + a unit test is *not* integration.

## Report format (short; the file, not the chat, holds long output)
```
## Rust review — <target> (<commit>)
Verdict: BLOCK | FIX FIRST | OK WITH NOTES | OK
Evidence: <commands + literal results, SKIPPED tools>
### P0 (blocks merge)  / P1 (fix before release) / P2 (improve) / P3 (nit)
1. [P0][rule rust.unsafe-no-safety] src/x.rs:34 — <what is wrong, 1 sentence>
   Why it matters: <failure scenario with concrete input>
   Fix: <minimal diff or snippet>
Not reviewed / assumptions: <list>
```
Severity: P0 = memory unsafety, data loss/corruption, security hole, crash on normal input. P1 = wrong behavior under failure/load, API that cannot be fixed later (semver). P2 = maintainability/perf with evidence. P3 = style.

## Rules for the reviewer
- No finding without file:line and a failure scenario. No generic advice. No more than 15 findings; merge duplicates ("same pattern at N sites").
- Separate *verified by tool/test* from *read-only judgment* in the verdict. Do not claim "no bugs"; claim what was checked.
- A fix proposal must compile in principle (types, lifetimes); prefer the smallest change. Do not rewrite the module.
- After a fix: re-run the same commands and quote the new literal outcome.
