---
name: rust-port
description: Port C, C++, Python, Go or JavaScript/TypeScript code to idiomatic Rust with identical behavior, tests first. Use when migrating or rewriting a module/program in Rust.
---

# Rust Port

> Rules: `rules/code/rust.md`. Goal: same observable behavior, idiomatic Rust, proof by shared tests. Never translate line by line.

## Procedure
1. **Inventory the source:** public surface (functions, CLI flags, protocols, file formats, env vars), side effects (IO, time, randomness, globals), error behavior (exit codes, messages), performance-critical paths, third-party deps (find the Rust equivalent, §Crate map).
2. **Characterize before porting:** port or write the **tests first** (golden inputs/outputs from running the original; record edge cases and error outputs). Property/differential tests (`proptest`) where the original is runnable: feed the same random input to both and compare.
3. **Design the Rust shape (do not mirror the source):** decide ownership of each long-lived object, replace inheritance with traits/enums, replace nullable with `Option`, exceptions with `Result`, globals with passed context or `OnceLock`, callbacks with traits/closures/channels, manual memory with RAII. Write the type skeleton + error enum first.
4. **Port in thin vertical slices** (one function/module at a time), each slice compiling + tested. Keep the old implementation callable (FFI/CLI subprocess) until the differential tests pass.
5. **Verify:** `node tools/rust.js <path> --cargo`; differential test report (N cases, 0 mismatches); benchmark old vs new (`criterion`/`hyperfine`) only after correctness.
6. **Document deviations** (intentional behavior changes, fixed bugs) in the report; never silently "improve" behavior.

## Mapping cheat-sheet
| Source | Rust |
|---|---|
| C `malloc/free`, owning pointer | `Box<T>` / `Vec<T>` / RAII type; `Drop` for resources |
| C `char*` + length | `&[u8]` / `&str` / `CString`/`CStr` at FFI only |
| C `NULL` return / errno | `Option<T>` / `Result<T, E>` |
| C tagged union | `enum` with data; `match` exhaustive |
| C++ class hierarchy / virtual | trait + `dyn Trait` or enum; composition |
| C++ templates | generics + trait bounds; `impl Trait` |
| C++ exceptions | `Result` + `?`; `panic` only for bugs |
| C++ `shared_ptr` | `Arc<T>` (threads) / `Rc<T>` (single thread) |
| Python dict/list/dataclass | `HashMap`/`BTreeMap`, `Vec`, `struct` + `serde` |
| Python duck typing | trait bounds / enums; keep dynamic `serde_json::Value` only at edges |
| Python exceptions | `thiserror` enums, `anyhow` in the binary |
| Python `asyncio` | `tokio` (see `async-web.md`) |
| Go goroutine + channel | `tokio::spawn` / `std::thread` + `mpsc`; `select!` |
| Go `error` return | `Result<T, E>` |
| Go interface | trait (+ `dyn`) |
| Go `defer` | RAII guard / `Drop` / scope block |
| JS/TS Promise, async/await | `Future`, `async/.await` on tokio |
| JS objects / JSON | `struct` + `serde`; enums for tagged unions |
| JS `null/undefined` | `Option<T>` |

## Crate map (defaults)
HTTP server `axum`/`hyper` · client `reqwest` · JSON/TOML/YAML `serde_json`/`toml`/`serde_yaml` · regex `regex` (no backrefs; `fancy-regex` if needed) · CLI `clap` · logging `tracing` · date/time `jiff`/`chrono` · random `rand` · hashing `sha2`/`blake3` · crypto `ring`/`rustls`/`RustCrypto` (never roll your own) · compress `flate2`/`zstd`/`brotli` · DB `sqlx`/`rusqlite` · bytes `bytes` · parallel `rayon` · bindings: C ↔ Rust `bindgen`/`cbindgen`, Python ↔ Rust `pyo3`, Node ↔ Rust `napi-rs`, C++ ↔ Rust `cxx`.

## Pitfalls when porting
Integer semantics (C `int` overflow, Python bigints → `i128`/`num-bigint`), string encodings (bytes vs UTF-8; Go strings are bytes), sort stability and map iteration order, float formatting/rounding, locale/timezone behavior, line endings, `\0` handling, regex dialect differences, truncating vs floor division, unspecified evaluation order, global initialization order, signal handling and process exit codes.
