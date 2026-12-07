---
name: rust
description: "Rust: layered reasoning, ownership/async/unsafe discipline, clippy policy, review and porting. Entry for any .rs / Cargo.toml work."
disable-model-invocation: true
---

# /rust

Read `rules/rust.md`, then `skills/code/rust/rust-expert.md`. Pick one sub-module only if needed: `build-fix.md` (cargo errors, fast loop, tests) · `idioms-index.md` (impact-ordered rule index) · `review.md` · `port.md` · `unsafe-ffi.md` · `async-web.md` · `domains.md` · `supply-chain.md` · `ci-hooks.md`. Agents: `rust-engineer` (write/fix), `rust-build-resolver` (red cargo), `rust-researcher` (real API/crate lookup, read-only), `rust-reviewer` (independent audit). Skill self-check: `node tools/rust_skillcheck.js`. Proof: `node tools/rust.js <path> --cargo` (static audit + fmt + check + clippy -D warnings + test + doctest); `--deep` adds cargo-audit/deny/machete/geiger when installed. Drop-in lint policy: `skills/code/rust/lints/`.

---
> **Details:** ${CLAUDE_PLUGIN_ROOT}/skills/code/rust/rust-expert.md
