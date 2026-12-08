---
name: performance
description: Measured performance budgets, load-test safety, latency, throughput and regression analysis.
disable-model-invocation: true
---

# /performance

Read `rules/devops/performance.md` and the project's performance budget/load-test files.

- Run `node tools/performance.js <path>`.
- Use k6 thresholds for authorized HTTP load tests; do not run stress traffic implicitly.
- Keep smoke, normal-load and stress evidence separate.
- Explain the measurement before proposing an optimization.
