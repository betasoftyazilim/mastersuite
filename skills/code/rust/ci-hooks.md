---
name: rust-ci-hooks
description: Put the Rust gate where errors are cheapest to catch — editor/agent hook after each .rs edit, pre-commit, and CI workflow — with the same commands the skill uses. Use when setting up or repairing Rust CI, pre-commit or edit-time checks.
---

# Rust CI, pre-commit and edit-time hooks

> Governed by `rules/code/rust.md` §3. One rule: **the lint level the repo already configured wins** (`clippy.toml`, `[lints]`); `-D warnings` is only the fallback when the repo has none. Never silently weaken or override it. Do not install tools or edit user settings/hooks without the owner's OK; present the recipe.

## 1. Edit-time (seconds): after every `.rs` edit
`cargo check -p <crate> --message-format=short` (and `cargo fmt -- --check <file>`). In Claude Code this is a `PostToolUse` hook on `Edit|Write` for `*.rs` — offered as a proposal, not installed automatically. The master-suite hook already loads `rules/code/rust.md` the first time a `.rs` file is touched.

## 2. Pre-commit (under ~1 min)
```
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
node <plugin>/tools/rust.js <changed paths>        # static gate incl. BOM + Cargo.toml hygiene
```
Add `cargo test -p <changed crates>`; the full workspace test belongs in CI. Hooks must never be bypassed with `--no-verify`.

## 3. CI (GitHub Actions shape; adapt, keep the order cheap → expensive)
1. `rustup` toolchain pinned by `rust-toolchain.toml` (+ `rustfmt`, `clippy`); `Swatinem/rust-cache` (or `sccache`) for dependencies.
2. `cargo fmt --all -- --check`
3. `cargo clippy --workspace --all-targets --all-features --locked -- -D warnings`
4. `cargo test --workspace --locked` (+ `cargo test --doc`; `cargo nextest run` when available)
5. `cargo doc --no-deps` with `RUSTDOCFLAGS="-D warnings"`
6. `cargo deny check` (see `supply-chain.md`), `cargo build --release --locked` for binaries
7. Matrix only where it matters: MSRV (`cargo +<msrv> check`), Linux + Windows if both ship, `--no-default-features`/`--all-features`.
8. Nightly/periodic: `cargo miri test` (unsafe crates), `cargo fuzz` smoke, `cargo udeps`/`machete`, advisory re-scan (new advisories appear without code changes).
Gate failures block merge; a flaky test is fixed or quarantined with an owner, never retried until green.

## 4. Verify the setup itself
Break something on a scratch branch (unformatted line, unused import, `unwrap` in a library) and confirm each stage fails. A gate that has never gone red proves nothing.
