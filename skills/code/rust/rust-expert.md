---
name: rust-expert
description: Advanced Rust engineering — three-layer reasoning (domain → design → mechanics), compiler-error-to-design map, idiomatic API/ownership/error/async patterns, anti-patterns, performance and verification. Use for ANY .rs / Cargo.toml work (write, fix, refactor, design).
---

# Rust Expert (advanced)

> Governed by `rules/core.md` and `rules/code/rust.md`. Read both once per task. Sub-modules: `build-fix.md` (cargo errors, fast loop, build speed, test discipline — read when a build fails or before claiming done), `idioms-index.md` (impact-ordered rule index: memory, API, numeric, serde, docs, observability...), `supply-chain.md` (add/audit dependencies), `ci-hooks.md` (edit-time/pre-commit/CI gate), `review.md` (audit a diff/crate), `port.md` (C/C++/Python/Go/JS → Rust), `unsafe-ffi.md`, `async-web.md` (tokio, servers, proxies), `domains.md` (CLI, embedded, cloud, fintech, ML/IoT), `lints/` (drop-in clippy config). Tool: `node tools/rust.js <path> [--cargo]`.

## 00. FIRST: encoding / BOM (before reading code, before writing code)
UTF-8 **without BOM** for every file you touch (`rules/code/rust.md` §0). Never write files with Windows PowerShell 5.1 (`Out-File`/`Set-Content`/`>`); use the editor tools, Node, Python (`encoding='utf-8'`) or `pwsh`. Run `node tools/bom.js --fix <path>` before and after writing; a BOM finding (`rust.bom`, `BOM-INNER`) is fixed first. Turkish characters must stay intact. This costs seconds and prevents `Cargo.toml` parse failures and invisible U+FEFF bugs.

## 0. Method: trace layers BEFORE answering (rust-skills meta-cognition)
A compiler error is a symptom. Never answer with the first mechanical fix (`.clone()`, `Rc<RefCell>`, `'static`, `unsafe`).
1. **Layer 3 — domain (WHY):** what does this data/operation mean? Audit record (share, immutable) · request-scoped state (borrow) · long-lived config (Arc, reload) · hot path (no alloc) · untrusted input (validate, bound).
2. **Layer 2 — design (WHAT):** pick the ownership/abstraction that fits: move vs `&` vs `Arc`, enum vs trait object vs generics, channel vs lock, builder vs constructor, `Result` vs panic.
3. **Layer 1 — mechanics (HOW):** only now write the lifetimes/bounds/syntax.
Entry point by signal: `E0xxx` → start at 1 and trace UP · "how to design…" → 2, both ways · "server/CLI/embedded/fintech…" → 3 and trace DOWN · "slow" → 1→2→measure.

## 1. Compiler error → real question
| Error | Symptom meaning | Ask / fix direction |
|---|---|---|
| E0382 use after move | ownership unclear | Who should own it? borrow `&T`; share `Arc<T>`; split struct borrows; reorder; clone only if cheap AND independent |
| E0499 / E0502 | aliasing mutable | restructure: take data out (`mem::take`), split fields, indices instead of refs, scoped borrows, `entry` API |
| E0505 / E0506 | move/assign while borrowed | end the borrow earlier (NLL), clone the key, or hold an index/id |
| E0597 / E0515 / E0106 | reference outlives owner / missing lifetime | return owned (`String`, `Arc`), `Cow`, or tie lifetimes explicitly; never `'static` to "fix" |
| E0277 trait bound | missing capability | add the bound at the right place; `Send`/`Sync` failures = something non-thread-safe crosses `.await`/spawn |
| E0308 mismatched types | wrong model | `From`/`Into`/`TryFrom`; `?` needs `From<E>`; Option vs Result |
| E0599 no method | trait not in scope / bound missing | `use Trait`; derive; generic bound |
| E0433 / E0432 | path/crate | `Cargo.toml` dependency, feature flag, `mod` declaration, `pub use` |
| E0373 closure may outlive | captured ref in spawn | `move` + owned data/`Arc` clone before the closure |
| E0716 temporary dropped | `&temp().field` | bind to a `let` first |
| "future is not Send" | non-Send value held across await | drop guard/`Rc`/`RefCell` before the await, use `Arc`+`tokio::sync` |
| E0004 non-exhaustive | missing variant | handle it; avoid `_ =>` on owned enums so new variants break loudly |

## 2. Idioms to apply (distilled from Effective Rust, API Guidelines, Design Patterns)
- **Make states unrepresentable:** newtype ids/units · enum instead of `bool`+`Option` combos · typestate builder · `NonZero*`, `Duration`, `PathBuf`, `Url`, `Decimal`.
- **Errors:** `thiserror` (lib) / `anyhow` (app); one error enum per module boundary; add context at each layer (`.with_context(|| format!("reading {path}"))`); map to HTTP/exit codes in ONE place; distinguish *expected* (Result) from *bug* (panic).
- **Constructors:** `new()` infallible-or-`try_new()`; `Default` + builder for >3 params; `FromStr`/`TryFrom` for parsing; `#[must_use]` on builders and `Result`-like returns.
- **Traits:** small, object-safe where dynamic dispatch is wanted; blanket impls sparingly; sealed trait pattern for extension-restricted public traits; prefer generics (`T: Trait`) in hot paths, `dyn Trait` at plugin boundaries; `impl Trait` in argument position for ergonomics.
- **Iterators over index loops:** `iter().map().collect::<Result<Vec<_>,_>>()?`, `windows`, `chunks`, `zip`, `fold`; `collect` into the right type once; avoid intermediate `Vec`s; `sort_unstable_by_key`.
- **Strings & bytes:** `&str`/`&[u8]` in, owned out; `Cow<str>` when conditionally changed; `bytes::Bytes` for zero-copy network buffers; never slice a `str` by byte index on user text (use `char_indices`/`get(..)`).
- **Collections:** `HashMap` with `entry`; `BTreeMap` for ordered/deterministic output; `IndexMap` for insertion order; pre-size with `with_capacity`; `SmallVec`/`ArrayVec` for tiny hot vectors.
- **Interior mutability:** `Cell` (Copy), `RefCell` (single-thread, short scopes), `Mutex`/`RwLock`/atomics (threads), `OnceLock`/`LazyLock` (global init). Prefer redesign over `Rc<RefCell<_>>` graphs: arena + indices (`slotmap`, `typed-arena`).
- **Lifetimes:** structs holding refs only for short-lived parsers/views; otherwise own the data. Return owned from APIs that cross threads/tasks.
- **Drop/RAII:** guards for locks, temp files (`tempfile`), spans, metrics; `Drop` must not panic or block; explicit `close()/shutdown()` for async resources.
- **Macros last:** functions and generics first; `macro_rules!` only to remove real repetition; proc-macros live in a separate crate.
- **Modules:** `lib.rs` re-exports the public surface (`pub use`); keep `pub(crate)` default; one concept per module; no cyclic deps between crates; split into workspace crates by compile-time/ownership boundary (types · core logic · IO · bin).

## 3. Anti-patterns (rust-skills m15 + Design Patterns)
Clone-to-compile · `Rc<RefCell<T>>` everywhere · `unwrap` chains · `Box<dyn Error>` leaking into public API · stringly-typed enums · `Deref` to fake inheritance · God `struct AppState` with `Mutex` per field and nested locking · `async` fn that never awaits · returning `Vec` where an iterator streams · `pub` fields on invariant-bearing types · global `static mut` · over-generic code nobody instantiates twice · `#[derive(Default)]` that creates invalid objects · sleeping in tests · `as` casts for conversions.

## 4. Performance workflow
1. Write correct, idiomatic code. 2. Benchmark (`criterion`/`divan`, realistic input) 3. Profile (`cargo flamegraph`, `perf`, `samply`; allocations: `dhat`/`heaptrack`) 4. Fix the top item only (algorithm → allocation → copy → lock → syscall → micro). 5. Re-measure, keep the benchmark. Common wins: reuse buffers, `Bytes`/`Arc<str>` instead of `String` clones, batch syscalls (`writev`, `sendfile`), bounded channels, avoid `format!` in hot paths, `FxHashMap`/`ahash` for non-adversarial keys, LTO + `codegen-units=1`, `target-cpu` only for own fleet.

## 5. Ecosystem defaults (choose these unless the project already has another)
async `tokio` · HTTP server `axum` (hyper 1.x) / custom `hyper`+`tokio-rustls` · client `reqwest` · TLS `rustls` · serialization `serde` (+`serde_json`, `toml`) · errors `thiserror`/`anyhow` · logging `tracing` + `tracing-subscriber` · CLI `clap` (derive) · config `figment`/`config` · DB `sqlx` (async, compile-checked) or `diesel` · time `jiff`/`time`/`chrono` · bytes `bytes` · parallel `rayon` · test `proptest`, `insta`, `wiremock`, `tokio-test`, `loom` · supply chain `cargo-deny`, `cargo-audit`, `cargo-vet`, `cargo-machete`, `cargo-semver-checks`.

## 6. Verification
`node tools/rust.js <path> --cargo` then the Iron Law in `rules/code/rust.md` §3. Report literal output; list `SKIPPED`/`MANUAL` steps. After a fix, grep the workspace for the same pattern (`unwrap`, `as u32`, lock-across-await) before saying done.
