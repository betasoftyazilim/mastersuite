# RUST RULES (always loaded for .rs Cargo.toml Cargo.lock clippy.toml)

**MANDATORY NEXT READ: `skills/code/rust/rust-expert.md` (the Rust skill — layered reasoning, error-to-design map, anti-patterns), once per task. Then only the sub-module the task needs: `build-fix.md` (cargo red / fast loop) · `idioms-index.md` (specific rule lookup) · `async-web.md` · `unsafe-ffi.md` · `review.md` · `port.md` · `domains.md` · `supply-chain.md` (dependencies) · `ci-hooks.md` (CI / pre-commit). Gate before "done": `node tools/rust.js <path> --cargo`.**

Distilled from the Rust API Guidelines, Effective Rust, Rust Design Patterns, Google and Microsoft Rust guidelines and the rust-skills / BeautifulRust agent skills. Machine-checkable parts: `tools/rust.js` and `skills/code/rust/lints/`.

## 0. ENCODING FIRST — NO BOM (solve this before anything else)
1. Every file you write (`.rs`, `Cargo.toml`, `Cargo.lock`, `clippy.toml`, `rust-toolchain.toml`, `.md`, configs) is **UTF-8 WITHOUT BOM**. A BOM makes `Cargo.toml`/TOML fail to parse ("unexpected character") and slips an invisible U+FEFF into `include_str!`/`read_to_string` data.
2. **Never write files with Windows PowerShell 5.1 (`Out-File`, `Set-Content`, `>`)** — it adds a BOM. Use the editor/Write/Edit tools, Node (`fs.writeFileSync(p, s, 'utf8')`), Python (`open(p, 'w', encoding='utf-8')`) or PowerShell 7 (`pwsh`).
3. Never put a literal U+FEFF character in source. To strip a BOM when reading text use the escape: `s.strip_prefix('\u{feff}').unwrap_or(&s)`.
4. **Check before and after writing:** `node tools/bom.js --fix <file-or-dir>`; the gate `node tools/rust.js <path>` also reports `rust.bom` (FAIL on Cargo.toml / embedded U+FEFF). A BOM finding is fixed first, before any other work or report.
5. Turkish letters (ç ğ ı İ ö ş ü) must survive every write: no mojibake (`Ã¼`, `ÅŸ`), no ASCII fallback.

## 1. FORBIDDEN (each one has shipped a bug)
1. **`unwrap()` / `expect()` / `panic!` / `unreachable!` / indexing `v[i]` on external input or any fallible path.** Only for proven invariants, and then `expect("why this cannot fail")`. Library code returns `Result`; panics belong to bugs.
2. **`unsafe` without a `// SAFETY:` comment** stating the exact invariant and why it holds; every `unsafe fn` has a `# Safety` doc section. Smallest possible block; wrap in a safe API.
3. **Lossy `as` casts** (`u64 as u32`, `i64 as usize`, float→int). Use `try_from` / `TryFrom` / `u32::try_from(x)?`, or `checked_*` / `saturating_*` / `wrapping_*` arithmetic where overflow is possible (release builds wrap silently, debug builds panic).
4. **`.clone()` to silence the borrow checker.** First ask who should own the data (move, `&T`, `Arc<T>` for shared immutable, `Cow`). A clone that "fixes" E0382/E0502 usually hides a design error.
5. **Holding a `std::sync::Mutex`/`RwLock` guard or a `RefCell` borrow across `.await`.** Scope the guard in a block, or use `tokio::sync::Mutex` only when the lock must span an await, or message-pass.
6. **Blocking in async:** `std::thread::sleep`, `std::fs`, `std::net`, sync DB/HTTP clients, heavy CPU loops inside `async fn`. Use `tokio::time::sleep`, `tokio::fs`, `spawn_blocking`, or a rayon pool.
7. **Detached `tokio::spawn` with a dropped `JoinHandle` and no shutdown path, unbounded channels/queues, and any network/IO await without a timeout.** Every task has an owner, a cancellation signal and a bound.
8. **Swallowed errors:** `let _ = fallible();`, `.ok();`, `if let Ok(..)` that drops the `Err`, `Err(_) => {}`. Log with context or propagate.
9. **`#[allow(...)]` / `#![allow(warnings)]` to make a lint disappear** without a one-line reason and a scoped item. `unused`, `dead_code`, `clippy::all` are never globally allowed.
10. **`mem::forget`, `transmute`, `static mut`, `Box::leak`, `std::env::set_var` after threads start, `unsafe impl Send/Sync`** without a written proof. Prefer `OnceLock` / `LazyLock` / `AtomicX` / `Arc<Mutex<_>>`.
11. **Secrets, tokens, passwords in source, logs or `Debug` output.** Wrap secrets in a type with redacted `Debug` (`secrecy::SecretString`); keep them in env/files outside the repo.
12. **`println!`/`eprintln!`/`dbg!` in library or server code.** Use `tracing` (`info!`, `warn!`, `error!`, `#[instrument(skip(secret))]`).
13. **Wildcard dependency versions (`"*"`), git dependencies without `rev`, unpinned `Cargo.lock` for binaries, unused or duplicate dependencies.**
14. **Stringly-typed domains:** raw `String`/`u64` for ids, money, paths, units. Use newtypes (`struct UserId(u64)`), enums, `PathBuf`, `Duration`, `Decimal` for money (never `f64`).

## 2. REQUIRED STYLE
- **Edition 2021+ (2024 for new crates); `rust-version` (MSRV) set in `Cargo.toml`.** `cargo fmt` is law; no hand formatting.
- **Naming (RFC 430):** `snake_case` fns/vars/modules, `UpperCamelCase` types/traits/variants, `SCREAMING_SNAKE` consts. Conversions: `as_` (cheap borrow), `to_` (costly copy), `into_` (consumes). Getters have no `get_` prefix. Iterators: `iter()`, `iter_mut()`, `into_iter()`.
- **Errors:** library = `thiserror` enum per crate with `#[from]`/`#[source]`, `Display` lowercase without trailing period; application = `anyhow::Result` + `.context("doing X")`. `Box<dyn Error + Send + Sync>` only at boundaries. Never `Result<_, String>` in a public API.
- **API design:** private fields + constructors/builders for types with invariants; `#[non_exhaustive]` on public enums/structs that may grow; accept `impl AsRef<Path>`, `&str`, `&[T]`, `impl Into<String>`, `impl IntoIterator` — return owned/concrete types; derive `Debug` on every public type, plus `Clone, PartialEq, Eq, Hash, Default, Send, Sync` where sensible; implement `From`, `FromStr`, `Display`, `TryFrom` instead of ad-hoc `new_from_x`.
- **Types make illegal states unrepresentable:** enums over bool flags, newtypes, typestate (`Builder<Missing>` → `Builder<Ready>`), `Option` over sentinels, `NonZeroU32`, exhaustive `match` (no `_ =>` on enums you own).
- **Ownership:** borrow by default, move to store, `Arc` to share across threads, `Rc` single-thread only, `Cow<'_, str>` when sometimes-owned. Lifetimes explicit once two references are in play. Return iterators (`impl Iterator<Item = T> + '_`), not `Vec`, when the caller may stream.
- **Concurrency:** `Send + Sync` bounds checked at compile time; channels (`mpsc`, `broadcast`, `watch`, `oneshot`) over shared state; `tokio::select!` with cancellation-safe futures; graceful shutdown via `CancellationToken`; lock order documented; no lock inside a hot loop.
- **Docs & tests:** every public item has `///` with `# Errors`, `# Panics`, `# Safety`, and a doctest that compiles (`?` not `unwrap`). Unit tests beside code (`#[cfg(test)] mod tests`), integration tests in `tests/`, no sleeps for sync (use `tokio::time::pause`), property tests (`proptest`) for parsers, `cargo test --doc`. For a parser/protocol crate that reads untrusted input (HTTP, config, wire formats): `cargo fuzz` (nightly, one target per entry point, run on a schedule, not a one-off) — finds panics/crashes proptest's generators miss.
- **Performance by measurement:** `criterion`/`divan` benchmark + profile before optimizing; avoid per-request allocation in hot paths (reuse buffers, `Bytes`, `SmallVec`); `#[inline]` only on measured small hot fns; no premature `Box<dyn Trait>` where generics are free.
- **Profile-first:** measure before any optimisation knob. Release profile for server binaries: `lto = "fat"`, `codegen-units = 1`, `strip = true`, `debug = "line-tables-only"`. `panic = "abort"`, `target-cpu=native`, PGO and `-C target-feature` are *application* decisions: never in a library, never committed in a shared `.cargo/config.toml` (binaries fault on other CPUs / break `#[should_panic]`), and every mention states the portability cost.
- **Every skill/answer ends in a command that was run** (compiler, clippy, test, `cargo tree -d`, Miri...), at the lint level the repo already configured; `-D warnings` is only the fallback when the repo has no lint config. Never weaken a configured lint level.
- **Lints:** `#[expect(lint, reason = "...")]` over `#[allow]` where the lint must stay visible; baseline in `skills/code/rust/lints/` (`lints.toml`, `clippy.toml`, `deny.toml`).
- **Cargo hygiene:** workspace with `[workspace.dependencies]` and `[workspace.lints]`; features additive only; `default-features = false` on heavy crates; `cargo deny` (licenses/bans/advisories) and `cargo audit` clean.

## 3. PROOF (Iron Law)
**Fast loop first (see `skills/code/rust/build-fix.md`):** after each edit `cargo check -p <crate>` → `cargo clippy -p <crate>` → `cargo test -p <crate> <test>`; the full workspace run comes only at the end. Every fix needs a test that fails on the old code (negative control). Stop after 3 failed attempts on one error and report.
Run, in this order, and quote the literal outcome (never "should work"):
1. `cargo fmt --all -- --check`
2. `cargo check --workspace --all-targets`
3. `cargo clippy --workspace --all-targets -- -D warnings`
4. `cargo test --workspace` (+ `cargo test --doc`) — `cargo nextest run` instead when installed (faster, better CI output, same coverage minus doctests). Coverage check (optional, before a release): `cargo llvm-cov --workspace`.
5. For `unsafe`/FFI: `cargo miri test` (nightly) or sanitizers; for concurrency: `loom`/repeat-run flaky tests 20×; for deps: `cargo audit`, `cargo deny check`.
6. Optional, before a release, on a crate with real test coverage (checks that the tests actually catch mutated logic, not just that they run): `cargo mutants` — still immature in the ecosystem (2026), run it, read the surviving mutants, decide per-finding; never block a merge on it alone.
Shortcut: `node tools/rust.js <path> --cargo` (static audit + steps 1–4, skipping missing tools with an install hint). A step that cannot run is `SKIPPED`/`MANUAL`, never an implied pass. Debug and `--release` can differ (overflow, optimized-away invariants): run tests in both when arithmetic or `unsafe` changed.

7. **When the crate is deployed as a server binary on a live host** (not just `cargo test` locally): passing tests proves the *source* is correct, not that the *running* binary has it. Before reporting a live-server fix as closed, follow `release.md`'s binary-staleness chain: compare the running binary's mtime against the source file's mtime (`ls -la`/`stat`), confirm the new symbol/behavior via `strings <binary> | grep <new_fn>` or an embedded build version (`env!("GIT_HASH")` / `build.rs`), confirm the systemd service's `ActiveEnterTimestamp` is after the rebuild (not just that a new binary exists on disk), and verify the actual live behavior end to end. A binary built before the source fix was written cannot contain it — report it open, not closed.

## 4. TURKISH DATA (P0, see core.md §6)
Never `to_uppercase()` / `to_lowercase()` on Turkish text (i/İ/ı/I are wrong); use `icu`/`unicode-segmentation` aware locale handling or explicit mapping. Read files as UTF-8 without BOM (`std::fs::read_to_string`; strip `\u{feff}`), JSON `charset=utf-8`, DB `utf8mb4_turkish_ci`.
