---
name: architecture
description: Layer boundaries, dependency direction, architecture tests and modularity review.
disable-model-invocation: true
---

# /architecture

Read `rules/devops/architecture.md`, then the project's architecture configuration or architecture tests.

- Run `node tools/architecture.js <path>`.
- For JS/TS, use the project's dependency-cruiser configuration when available.
- For .NET, inspect namespace/layer rules and run architecture tests in the project's test suite.
- Report concrete edges and smallest safe fixes; do not invent layers without evidence.
