---
name: rust-build-fix
description: Fast, low-error Rust loop — compile-error resolution workflow (minimal fixes, stop rules), cheap-first check order, Cargo/feature/dependency troubleshooting, build-speed settings and test discipline (nextest, proptest, negative control). Use when `cargo` fails, builds are slow, or before claiming a Rust change works.
---

# Rust build-fix and fast loop

> Rules: `rules/code/rust.md`. Ideas distilled from public agent-skill repos (build-resolver agents, rust-lsp hooks, testing skills) and this project's audits. Goal: fewer red rounds, shorter cycles.

## 1. The loop (cheap first, expensive last)
After EVERY edit, in this order; stop at the first failure and fix it before going on:
1. `cargo check -p <crate> --message-format=short` (seconds; the crate you touched, not the workspace)
2. `cargo clippy -p <crate> --all-targets -- -D warnings` (only your lines matter; do not touch old warnings)
3. `cargo test -p <crate> <test_name>` (the single test you are writing/fixing) → then the crate's tests
4. **Only at the end:** `cargo test --workspace --offline --no-fail-fast`, `node tools/rust.js <path>` (static gate), `cargo fmt --check` on your files.
Never run the workspace test after each edit: it multiplies cost and hides which edit broke what. One red test at a time.

## 2. Compile-error resolution (minimal, surgical)
1. Read the FIRST error only (later ones are often fallout). Note code (`E0xxx`) and file:line.
2. Read the surrounding function and the types involved; decide *ownership intent* before touching syntax (see `rust-expert.md` §1).
3. Apply the smallest change that preserves intent. One fix per `cargo check`.
4. Re-run `cargo check`; if the error count did not drop, revert that attempt (do not stack guesses).
5. **Stop and report** after 3 failed attempts on the same error, when a fix creates more errors than it removes, or when the fix needs a redesign of data ownership — say what is missing instead of hacking.
**Never:** add `#[allow(...)]` to hide a lint, use `unsafe` to bypass the borrow checker, `.unwrap()` to silence a type error (propagate with `?`), `.clone()` just to compile, pin `'static` to "fix" a lifetime, delete a failing test.

| Message | Real fix |
|---|---|
| cannot borrow `x` as mutable (also borrowed as immutable) | end the shared borrow first: copy/clone the small value out (`let v = map.get(k).cloned();`), use `entry`, split struct fields, or index instead of holding refs |
| does not live long enough / returns a reference to local | return an owned value (`String`, `Arc`), `Cow`, or move the owner up |
| cannot move out of index/reference | `swap_remove`, `mem::take`, `Option::take`, or clone a cheap value |
| mismatched types / expected X found Y | add `From`/`TryFrom`/`.into()`; `?` needs `From<E>` for the error type; Option vs Result |
| trait bound not satisfied / `Send` not satisfied | add the bound at the right place; for `Send`: drop guards/`Rc`/`RefCell` before `.await` |
| no method named … | missing `use Trait;`, missing derive, or wrong receiver (`&self` vs `self`) |
| unresolved import / cannot find macro | dependency or feature missing in `Cargo.toml`, wrong `mod`/`pub use` path |
| multiple applicable items | fully qualified call `<T as Trait>::method(x)` |
| closure may outlive the current function | `move` + owned data/`Arc` clone before the closure |
| temporary value dropped while borrowed | bind it with `let` first |

## 3. Cargo / dependency / feature troubleshooting
- `cargo tree -d` (duplicates), `cargo tree -i <crate>` (who pulls it), `cargo tree -e features -i <crate>` (which feature enabled it).
- Feature combos: `cargo check -p <crate> --no-default-features`, `--all-features`, and the exact set you ship.
- Workspace: `cargo check -p <member>`; `cargo metadata --no-deps --format-version 1` to see members; keep versions in `[workspace.dependencies]`.
- Lock file: `cargo update -p <crate>` (one crate) over `cargo update` (everything); commit `Cargo.lock` for binaries.
- MSRV/edition: `rustc --version`, `rust-version` in `Cargo.toml`; this project uses edition 2021 — format with `rustfmt --edition 2021`, never 2024 unless the project moves.
- Offline CI/agents: `--offline` after the first fetch; a missing crate offline means "vendor/fetch once", not "rewrite the code".

## 4. Build speed (shared 16 GB machine: be a good neighbour)
- **Check, don't build:** `cargo check` is 2-5× faster than `build`; run tests only when needed.
- **Parallelism:** at most 3 cargo builds machine-wide; give each worktree its own `CARGO_TARGET_DIR` (never share a target between concurrent builds — a stale shared binary caused false test failures once); `CARGO_BUILD_JOBS=4` when the machine is busy.
- **Dev profile:** `[profile.dev] debug = "line-tables-only"` (or `0`), `split-debuginfo = "unpacked"` (Linux/macOS), `[profile.dev.package."*"] opt-level = 1` for heavy deps (crypto, compression) used in tests. Keep `[profile.release]` strict (lto fat, codegen-units 1) only for release builds.
- **Linker:** `lld` (`-C link-arg=-fuse-ld=lld`) or `mold` on Linux cuts link time of large binaries; on Windows use `rust-lld`/`lld-link` (`rustup component add llvm-tools`). Install only with the owner's OK (not present by default here).
- **Cache:** `sccache` (`RUSTC_WRAPPER=sccache`) helps clean/CI builds; incremental compilation already covers the edit loop.
- **Tests:** `cargo nextest run` (parallel, per-test process, retries make flakiness visible with `--retries 0` vs `2`; run doctests separately with `cargo test --doc`). Optional tools (`cargo-nextest`, `cargo-llvm-cov`, `cargo-hack`, `bacon`) are not installed here: propose installing; do not assume.
- **Avoid rebuild storms:** do not alternate `RUSTFLAGS`, features or `--release`/debug in the same target dir; keep `Cargo.lock` stable; do not `touch` shared files.
- **Test binaries that spawn the server:** build the binary once (`cargo build -p <bin-crate>`) before parallel e2e tests, use dynamic ports (`bind(:0)`), wait for a readiness line instead of sleeping.

## 5. Test discipline (errors found early are cheap)
1. **Red first:** write the failing test that shows the defect, see it fail for the right reason, then fix.
2. **Negative control:** a new test must FAIL on the old code (stash the fix or run on `origin/main`). A test that passes before and after proves nothing (repeated finding: tests that only check an echo header, or measure `yield_now()`).
3. **Count, don't infer:** for network behaviour use a fake peer that counts requests/bytes; for timing assert an upper bound measured under load, never a fixed `sleep`.
4. **Real entry path:** exercise the code through the real server process/socket/handler (HTTP/1.1 and a real `h2` client), not only the helper. "Wired" = reachable from the accept loop (`grep` the call sites).
5. **Property/fuzz where input is hostile:** `proptest` for parsers/encoders, `cargo fuzz` for protocol parsers; seeds committed.
6. **Concurrency:** `loom` for atomics/lock-free logic, repeat a flaky candidate 20× under CPU load; `tokio::time::pause` instead of sleeping.
7. **Coverage as a question, not a goal:** `cargo llvm-cov` (if installed) to find untested error paths, not to chase a number.

## 6. Pre-handoff checklist (copy into the report)
- [ ] Each fix has a red test that fails on old code (negative control shown)
- [ ] `cargo test --workspace --offline --no-fail-fast` literal output pasted (counts, not "passed")
- [ ] `node tools/rust.js <path>` literal output; no new FAIL on my lines; old FAIL list unchanged
- [ ] No formatting noise in shared files (`git diff --stat` shows only my intent)
- [ ] BOM-free UTF-8 (`node tools/bom.js --fix`), no secrets, no new `#[allow]`
- [ ] Anything not run (Linux/root/VM, clippy `-D warnings`, Miri) listed as SKIPPED/MANUAL, never implied green
