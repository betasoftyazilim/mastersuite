---
name: rust-supply-chain
description: Audit and gate a Rust dependency tree — RustSec advisories, licences, banned/duplicate/unmaintained crates, sources — and turn every finding into a decision. Use before adding a dependency, before a release, or when `cargo audit/deny` reports something.
---

# Rust supply chain

> Governed by `rules/code/rust.md`. Idea: an audit that ends in a list of advisory IDs did the easy half; every finding must end in a **decision** (upgrade · replace · vendor · accept with a written reason and an expiry date).

## 1. Source of truth
`Cargo.lock` is what is actually built (not the ranges in `Cargo.toml`). MSRV comes from `rust-version`; a "fix" that bumps a dependency past the MSRV is not a fix.

## 2. Before adding a dependency (5 questions, answer in the report)
1. Can the standard library or an existing dependency do it? (a 20-line helper beats a crate)
2. Maintenance: last release, open advisories (`cargo audit`), number of maintainers, `unsafe` volume (`cargo geiger` when installed).
3. Licence compatible with the project's policy (`deny.toml`).
4. Cost: compile time, `cargo tree -e features -i <crate>` (which features are pulled), `default-features = false`.
5. Hand-rolled alternative exists in the repo? (crypto/hash/parsers written by hand are a risk: replace with an audited crate and keep the old test vectors as regression tests.)
Never add a dependency "to silence an error". Never use `"*"` or an unpinned git dependency (`rev = "<sha>"` required).

## 3. Tools (overlap on purpose, pick one policy path)
- `cargo deny check` (advisories · bans · licenses · sources) with the repo policy file `deny.toml` (template: `lints/deny.toml`). With no policy file it runs on defaults that encode no policy.
- `cargo audit` answers only "is anything known-vulnerable". A repo already running `cargo deny check` does not also need it.
- `cargo machete` / `cargo udeps` → unused dependencies; `cargo tree -d` → duplicates (two versions = two licences, bigger binary); `cargo outdated`/`cargo update -p <crate> --dry-run` → upgrade candidates; `cargo semver-checks` → library API breaks; `cargo vet` for audited-by-someone trust records.
- `node tools/rust.js <path> --deep` runs the installed ones and prints SKIPPED + install hint for the rest. Missing tools are never an implied PASS.

## 4. Reading an advisory
An ID and a severity are only the start. Ask: does THIS repo reach the affected code path? `cargo tree -i <crate>` shows who pulls it in: direct → upgrade; transitive → upgrade the intermediary or wait. "No upstream fix yet" is a real outcome: pin · `[patch.crates-io]` · vendor · replace — record which and why. Unmaintained (`RUSTSEC-*` informational) is a planning signal with a horizon, not an emergency and not something to mute.

## 5. Decision record (one line per finding, in the report or `docs/`)
`<crate> <advisory/licence/dup> → <decision> | reason | expiry/owner`. An unactioned list is noise that trains people to ignore the tool.

## 6. Verify
`cargo deny check` and/or `cargo audit` literal output; `cargo tree -d` shows no new duplicate; `cargo build --locked` passes (lock file in sync).
