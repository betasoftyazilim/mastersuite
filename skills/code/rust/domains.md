---
name: rust-domains
description: Domain constraints for Rust (layer 3) — CLI, cloud-native services, FinTech, embedded/no_std, ML/data, IoT, WebAssembly, libraries and workspaces. Pick the section that matches the project, then trace down to design and mechanics.
---

# Rust domain constraints

> Layer 3 comes first: the domain decides the design. Rules: `rules/code/rust.md`.

## CLI tools (clap)
`clap` derive; `--help`/`--version`; exit codes (0 ok, 1 failure, 2 usage, 130 on SIGINT); stdout = data, stderr = logs/diagnostics; `--json` machine output; config precedence **flags > env > project file > user file > defaults**; no panics for user mistakes (friendly `anyhow` chain, `{:#}`); honor `NO_COLOR`, detect TTY (`std::io::IsTerminal`), handle `SIGPIPE`/broken pipe quietly; stream large input (`BufRead`), never read whole files blindly; tests with `assert_cmd` + `predicates` + `insta`; cross-platform paths (`PathBuf`, `dirs`), CRLF aware.

## Cloud-native / microservices
12-factor config from env; health `/healthz` + readiness; graceful shutdown on SIGTERM within the orchestrator's grace period; structured JSON logs (`tracing-subscriber` json); OpenTelemetry (`tracing-opentelemetry`); bounded concurrency and timeouts on every call; idempotency keys and retries with jitter (`backon`/`tower::retry`); circuit breaker/bulkhead for dependencies; stateless handlers (state in DB/cache); migrations versioned (`sqlx migrate`) and forward-compatible; container: multi-stage build, `musl` or distroless, non-root user, read-only FS; `cargo-chef` for layer cache; SBOM + `cargo audit` in CI.

## FinTech / money / audit
Never `f64` for money: `rust_decimal` or integer minor units + currency newtype; explicit rounding mode; checked arithmetic (`checked_add`) with overflow = error; immutable audit records (`Arc<Record>`, append-only log), monotonic ids, UTC timestamps (`time`/`jiff`), idempotent operations, double-entry invariants asserted in tests (sum of entries = 0), exact-once processing via DB constraints, PII redaction in logs, deterministic serialization for hashing/signing, property tests on balances.

## Embedded / `no_std`
`#![no_std]`, `core`/`alloc` only; no heap unless an allocator is configured (`embedded-alloc`); `heapless` collections; HAL traits (`embedded-hal`), PAC/HAL crates, RTIC/Embassy for concurrency; ISR-safe sharing via `critical_section::Mutex<RefCell<_>>` or atomics; no panics → `panic-halt`/`defmt` + `probe-rs`; avoid recursion/dynamic dispatch where stack is tiny; `const fn`/statics for tables; `#[repr(C)]` for registers; size-optimized profile (`opt-level = "z"`, `lto`), check `cargo bloat`/`cargo size`; test logic on host (`#[cfg(test)]` with `std`), hardware-in-loop separate.

## ML / data processing
`ndarray`/`nalgebra`/`candle`/`burn`/`ort` (ONNX); avoid copies (views, `Cow`, memory-map with `memmap2`), batch processing with `rayon`, `arrow`/`polars` for columnar data, deterministic seeds (`rand_chacha`), explicit dtype/shape types (newtype or const generics), GPU through feature-gated backends, benchmark with realistic batch sizes, never `unwrap` on tensor shape errors (return error with expected/actual shapes).

## IoT / edge
Offline-first with local queue + backoff retry; small binaries (`strip`, `panic=abort`, `lto`); MQTT (`rumqttc`), TLS with pinned roots, secure update path (signed artifacts), watchdog/restart policy, bounded memory, time sync assumptions, power-aware polling, structured telemetry with sampling.

## WebAssembly
`wasm-bindgen`/`wasm-pack`/`trunk`; no threads/files/sockets by default; keep crate `no_std`-friendly for core logic; small size (`opt-level = "s"`, `wasm-opt`); panics → `console_error_panic_hook` (dev only); pass data as `&[u8]`/typed arrays to limit copies; run logic tests natively, glue tests with `wasm-bindgen-test`.

## Libraries (crates.io quality bar)
Rust API Guidelines checklist (naming, interoperability traits, docs with examples, predictability, flexibility, type safety, dependability, debuggability, future-proofing); semver discipline (`cargo-semver-checks`), `#[non_exhaustive]`, sealed traits, minimal default features, MSRV policy documented and tested in CI, `README` + `CHANGELOG`, `cargo doc --no-deps` warning-free (`#![deny(missing_docs)]`), `cargo package --list` reviewed, no `unsafe` unless justified (`#![forbid(unsafe_code)]`).

## Workspaces / monorepos
`[workspace.package]`/`[workspace.dependencies]`/`[workspace.lints]` as single source of versions and lints; split crates along ownership + compile-time boundaries (types/config · pure logic · IO/network · binary) with an acyclic graph; shared test utilities in a `dev-dependencies`-only crate; one `rust-toolchain.toml`; CI matrix (stable, MSRV, nightly for miri/sanitizers); cache with `sccache`/`Swatinem/rust-cache`; limit parallel cargo builds on small machines (separate `CARGO_TARGET_DIR` per checkout, `-j`).
