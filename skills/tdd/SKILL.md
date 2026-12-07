---
name: tdd
description: Enforce Red-Green-Refactor Test-Driven Development cycle before fixing bugs or implementing new features.
command: "/tdd"
---

# TDD — Test-Driven Development (Red -> Green -> Refactor)

## Cycle
1. **RED:** Write the smallest failing test that proves the bug or expected behavior, run it (`run_tests`), and observe it fail.
2. **GREEN:** Write the simplest code required to make that test pass without over-engineering.
3. **REFACTOR & VERIFY:** Clean up duplication, then re-run `verify_code` and all relevant tests (`0 FAIL`).
