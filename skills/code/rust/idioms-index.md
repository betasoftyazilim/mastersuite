---
name: rust-idioms-index
description: Prioritized Rust rule index (26 categories, impact-ordered) with the concrete do/don't of each — memory, API design, numeric safety, conversions, serde, macros, closures, collections, naming, docs, observability, performance, project structure, lints. Use when writing or reviewing Rust and you need the specific rule, not the general method.
---

# Rust idioms index (impact-ordered)

> Distilled (own words) from rust-skills (265 rules), rewrite-rs skills, Rust API Guidelines, Rust Performance Book, Effective Rust. Governed by `rules/code/rust.md`. Work top-down: a CRITICAL violation outranks any number of LOW ones. Each category ends in the command that checks it.

## CRITICAL
**1. Ownership** — borrow before clone; accept `&[T]`/`&str`/`&Path`, not `&Vec`/`&String`/`&PathBuf`; `Cow` for sometimes-owned; `Arc` across threads, `Rc` single-thread; `RefCell` only single-thread and never across a call that may re-enter; `Copy` only for small plain data; move big values or `Box` them; rely on lifetime elision, write explicit lifetimes only for 2+ references. *Check:* `cargo clippy` (`needless_pass_by_value`, `ptr_arg`, `redundant_clone`).
**2. Errors** — `thiserror` in libraries, `anyhow` in binaries; context at each layer; `?` over `match`; `expect("why this cannot fail")` only for invariants; lowercase messages, no trailing period; preserve the chain with `#[source]`; document `# Errors`; expected failure = `Result`, bug = panic. *Check:* `node tools/rust.js` (rust.unwrap, rust.swallowed-error).
**3. Memory** — `with_capacity` when size known; reuse buffers (`clear()` not new `Vec`); `SmallVec`/`ArrayVec` for tiny hot vectors; box large enum variants; `Box<[T]>`/`Arc<str>` for frozen data; avoid `format!` and `to_string()` in hot paths; `Bytes` for zero-copy network buffers; `mem::take`/`replace` instead of clone. *Check:* clippy `large_enum_variant`, `dhat`/`heaptrack` measurement.
**4. Unsafe** — see `unsafe-ffi.md`: `// SAFETY:` per block, `# Safety` per `unsafe fn`, smallest block, safe wrapper, Miri/sanitizers; `MaybeUninit` not `mem::uninitialized`; no `transmute` between layouts you do not control (`#[repr(C)]`).

## HIGH
**5. API design** — builder for >3 params (`#[must_use]` on builder and results); `Default` only if the default is valid; newtypes for ids/units; `#[non_exhaustive]` on growable public types; sealed traits for closed extension points; `impl AsRef<Path>`/`Into<String>`/`IntoIterator` in arguments; return concrete/owned; implement `From` (not `Into`), `FromStr`, `TryFrom`, `Display`, `FromIterator`, `Extend`; parse, don't validate (a type that can only hold valid data); derive `Debug` always, `Clone/PartialEq/Eq/Hash` when meaningful; `serde` fields optional with `#[serde(default, skip_serializing_if = ...)]`. *Check:* `cargo semver-checks` for libraries.
**6. Async** — see `async-web.md`: no blocking calls; bounded channels; no guard across `.await`; clone before await; `JoinSet`/structured concurrency over detached `spawn`; `CancellationToken` for shutdown; document cancel-safety; `select!` only with cancel-safe branches; `async fn` in traits (stable) over `Box<dyn Future>` unless object-safety is needed; every network await has a timeout.
**7. Concurrency** — message passing before shared state; lock order documented; `Mutex<T>` guards short; `RwLock` only when reads dominate; atomics with explicit `Ordering` and a comment why; `loom` for lock-free code.
**8. Compiler optimization (profile-first)** — measure before any knob. `lto = "fat"`, `codegen-units = 1`, `strip` are release choices for the final binary. **`panic = "abort"`, `target-cpu=native`, PGO, `-C target-feature` are application decisions: never in a library, never committed to a shared `.cargo/config.toml` (binaries fault on other CPUs), and every mention states the portability cost.** `#[inline(always)]` only with a measured reason.
**9. Numeric safety** — no lossy `as`; `checked_/saturating_/wrapping_` explicit; `try_from`; money in integers (minor units) or `Decimal`, never `f64`; compare floats with an epsilon or `total_cmp`; `usize` for indexes only, `u64` for sizes crossing the network; check `a + b` on untrusted lengths. *Check:* clippy `cast_possible_truncation`, `arithmetic_side_effects` (enabled in `lints/lints.toml`).

## MEDIUM
**10. Types** — enum over bool flags; typestate; `Option` over sentinel values; `NonZero*`; exhaustive `match` without `_ =>` on own enums; `PhantomData` for markers; `Duration`/`PathBuf`/`Url` over strings.
**11. Traits/generics** — small traits; generics in hot paths, `dyn` at plugin boundaries; associated types over extra generics; blanket impls sparingly; `impl Trait` in arguments; avoid over-abstraction nobody instantiates twice.
**12. Conversions** — `From` for lossless, `TryFrom` for fallible, `AsRef`/`Borrow` for cheap views; no `.into()` chains that hide intent; `to_owned` vs `to_string` by cost.
**13. Const/compile-time** — `const fn`, `const` tables over lazy init, `LazyLock`/`OnceLock` for globals, `static` assertions with `const _: () = assert!(...)`.
**14. Serde** — `#[serde(deny_unknown_fields)]` on config structs; `rename_all`; `default` for new fields (compat); enums tagged explicitly (`tag`, `content`); never deserialize untrusted input into unbounded `Vec`/`String` without a size limit; custom `Deserialize` returns precise errors; `Debug` of secret types redacted.
**15. Pattern matching** — `matches!`, `let ... else`, `if let` chains, binding `@`, exhaustive enums, no nested `match` pyramids (use `?`/`and_then`).
**16. Macros** — functions/generics first; `macro_rules!` for real repetition; hygiene; `$crate::` paths; proc-macros in their own crate; test with `trybuild`/`cargo expand`.
**17. Closures** — `move` for spawn; `FnOnce` < `FnMut` < `Fn` (accept the weakest that works); avoid capturing large environments; return `impl Fn` or `Box<dyn Fn>` knowingly.
**18. Collections** — `entry` API; `BTreeMap` for deterministic order; `IndexMap` for insertion order; `HashSet` for membership not `Vec::contains`; `retain` over filter+collect; `drain`/`extend` over loops; `sort_unstable*`; `FxHashMap`/`ahash` only for non-adversarial keys.
**19. Naming** — RFC 430 casing; `as_`/`to_`/`into_`; no `get_` prefix; `is_/has_` for bool; iterators `iter/iter_mut/into_iter`; error types end in `Error`; acronyms as words (`HttpServer`); crate names kebab-case, modules snake_case.
**20. Testing** — see `build-fix.md` §5; unit tests beside code, integration in `tests/`, doctests compile; `proptest` for parsers, `insta` for snapshots, `mockall`/hand-written fakes at trait seams, `tokio::test` + `time::pause`, `#[should_panic(expected = ...)]`, descriptive names (`rejects_oversized_header`); RAII fixtures for temp dirs/ports.
**21. Documentation** — every public item `///` with a first-line summary; `# Errors`, `# Panics`, `# Safety`, `# Examples` (compiling, `?` not `unwrap`); `//!` module docs; intra-doc links; `#![warn(missing_docs)]` for libraries; changelog per release. *Check:* `cargo doc --no-deps` with `RUSTDOCFLAGS="-D warnings"`, `cargo test --doc`.
**22. Observability** — `tracing` not `println!`; `#[instrument(skip(secret))]`; structured fields (`user_id = %id`) not interpolated strings; one span per request; levels: error = needs a human, warn = degraded, info = lifecycle, debug/trace = diagnostics; never log secrets/PII; metrics for rates and latencies.
**23. Performance patterns** — iterators over index loops; avoid intermediate `collect`; `&str` keys in lookups; avoid `clone` in loops; batch syscalls (`writev`, `sendfile`); preallocate; `#[inline]` only measured; cache-friendly layouts (struct of arrays for hot scans); benchmark with `criterion`/`divan` and keep the benchmark.

## LOW
**24. Project structure** — workspace with `[workspace.dependencies]` and `[workspace.lints]`; `lib.rs` re-exports the surface; `pub(crate)` default; one concept per module; no cyclic crates; `bin` thin, logic in lib; `rust-version` set; `examples/` and `benches/` compile in CI; features additive, `default-features = false` on heavy crates.
**25. Clippy/lints** — `lints/lints.toml` + `clippy.toml` are the baseline; `-D warnings` in CI; `#[expect(lint, reason = "...")]` (stable) instead of `#[allow]`; never a crate-wide allow of `unused`/`dead_code`/`clippy::all`; pedantic lints opt-in per crate with a reason.
**26. Anti-patterns** — clone-to-compile · `unwrap` chains · lock across await · `Rc<RefCell>` graphs · stringly-typed enums · `Deref` as inheritance · `Box<dyn Error>` in public APIs · empty `catch`/`let _ =` on fallible calls · over-generic code · `format!` in hot paths · premature optimization · `collect` then iterate again · `Vec` parameter that only reads · `type` aliases hiding invariants.

## How to use
- Writing: scan the CRITICAL block, then only the categories your change touches.
- Reviewing: severity = category tier (CRITICAL → P0/P1, HIGH → P1/P2, MEDIUM → P2, LOW → P3) unless it is a proven defect.
- Always finish with the gate: `node tools/rust.js <path> --cargo`.
