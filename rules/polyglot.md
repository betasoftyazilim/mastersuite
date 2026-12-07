# POLYGLOT RULES

## LANGUAGE AND RUNTIME INVARIANTS

1. **Ownership first:** C++ uses RAII and sanitizer-backed tests; Go closes resources and checks goroutine/race behavior; Java uses null-safe boundaries and try-with-resources; Rust keeps ownership explicit and treats `unwrap`/panic as an audited decision.
2. **Concurrency:** No shared mutable state without a clear synchronization strategy. Bound goroutines, threads, futures and queues; every cancellation path must release resources.
3. **Errors:** Never discard returned errors, exceptions or process exit codes. Preserve context and return actionable diagnostics at the boundary.
4. **Memory and resources:** No unchecked buffer arithmetic, unsafe deserialization, leaked file/socket/database handles or unbounded collection growth.
5. **Portable paths:** Verify path casing and separator assumptions against Linux CI; do not rely on Windows-only behavior.

## REQUIRED CHECKS

- `node tools/verify.js <yol>` and the language's compiler/type checker.
- `node tools/scan.js <yol>` for secrets, injection and unsafe deserialization patterns.
- `node tools/lint.js <yol>` for `golangci-lint`, `clippy`, `detekt`, `semgrep` or other installed adapters.
- `node tools/test.js <dil> <yol> --mode=normal`; use `--mode=full` before release.
- C++: sanitizer or equivalent runtime check when the build supports it. Go: race detector for concurrent code. Rust: clippy with a locked dependency graph. Java: the project's configured test/lint task.

Report the literal command output and mark unavailable toolchains as `SKIPPED`; never convert them into PASS.

## GO BINARY DEPLOYED TO A LIVE SERVER

A `go build` fix is not "done" until the running binary matches the source. Before reporting a Go deploy fix as closed, follow the binary-staleness chain in `release.md` ("BINARY/DERLEME TAZELİĞİ"): compare source mtime vs. binary mtime, grep the new symbol with `strings <binary>` (or an embedded `-ldflags "-X main.commit=..."` version), confirm the systemd service's `ActiveEnterTimestamp` is after the rebuild, and verify the actual live behavior. A binary older than its source cannot contain the fix — this alone is reason to mark the item open, not closed.
