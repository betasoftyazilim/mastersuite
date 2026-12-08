---
name: release
description: Release readiness, SBOM, dependency provenance, rollback and supply-chain evidence.
disable-model-invocation: true
---

# /release

Read `rules/devops/release.md` and the project's release/CI configuration.

- Run `node tools/release.js <path>`.
- Generate CycloneDX/SPDX only when the project has a supported generator; never invent package metadata.
- Treat missing external scanners as SKIPPED and include the exact installation hint.
- Require version, changelog, test evidence and rollback evidence before calling a release ready.
