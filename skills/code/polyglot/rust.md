---
name: rust-expert
description: Deep, gotcha-specific correctness rules for Rust — panics vs Result, unsafe, async runtime pitfalls, borrow-checker workarounds that hide real bugs. Use when writing, editing, or reviewing any .rs file.
---

# Rust Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Panic vs. error-handling gotchas
- **`.unwrap()`/`.expect()` on a `Result`/`Option` in a code path that can realistically fail at runtime** (parsing external input, a network call, a file read) crashes the whole process/thread on that failure instead of letting the caller handle it. Reserve `unwrap`/`expect` for cases that are truly programmer-guaranteed invariants (and prefer `expect("reason")` over bare `unwrap()` so the panic message says why it was assumed safe).
- **`unsafe` blocks without a documented invariant** — every `unsafe` block should have a comment stating exactly which safety invariant the surrounding code guarantees (e.g. "index is bounds-checked above", "pointer is non-null and valid for 'a because..."); without it, the next editor has no way to know what would make a change to the surrounding code unsafe.
- **Integer overflow behavior differs between debug and release builds** — debug builds panic on overflow, release builds wrap silently by default; code that "works" in a release build might be masking an overflow bug that only panics in debug/tests. Use checked/saturating/wrapping arithmetic explicitly when overflow is a real possibility, rather than relying on build-mode behavior.

## Ownership & concurrency gotchas
- **Excessive `.clone()` to silence the borrow checker** often means an ownership/lifetime design issue is being papered over rather than fixed — a clone that "fixes" a borrow error can hide a bug where the clone and original are expected to stay in sync but now can't.
- **`Rc<RefCell<T>>` runtime borrow panics** — `RefCell` moves borrow checking to runtime; calling `.borrow_mut()` while another borrow is still live (e.g. across a callback or held across a `.await`) panics at runtime instead of failing to compile. Keep borrow scopes as short as possible and never hold one across an await point.
- **`Mutex` poisoning on panic** — if a thread panics while holding a `std::sync::Mutex` lock, the mutex becomes "poisoned" and every subsequent `.lock()` call returns an `Err` by default; a single panicking thread can silently break every other consumer of that mutex unless poisoning is explicitly handled.
- **Blocking calls inside an async runtime (Tokio) task** — a synchronous, CPU-bound loop or blocking I/O call inside an `async fn` running on Tokio's default executor can starve the entire worker thread's other tasks. Use `tokio::task::spawn_blocking` for blocking/CPU-heavy work.

## Lifetime & API gotchas
- **Returning a reference with an elided lifetime that doesn't mean what it looks like** — lifetime elision rules can tie a returned reference's lifetime to the wrong parameter if there are multiple reference parameters; be explicit with lifetime annotations once there's more than one reference parameter and the relationship isn't obvious.
- **Ignoring Clippy lints** (`#[allow(clippy::...)]` added just to make a warning disappear) — Clippy frequently flags exactly the patterns above (needless clone, unwrap in fallible contexts); an `allow` attribute added without understanding why the lint fired usually means the underlying issue wasn't actually fixed.

## Verification
Run `cargo check`, `cargo clippy -- -D warnings`, and `cargo test` before claiming a change is done. For anything using `unsafe`, `RefCell`, or async blocking concerns, run `cargo test` under `--release` too — some of these bugs (overflow behavior, optimized-away invariants) only manifest in one build profile.
