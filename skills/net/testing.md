---
name: dotnet-testing
description: .NET unit, integration, architecture, coverage and test isolation protocol.
---

# .NET testing module

- Full mode uses Release build with warnings treated as errors and `dotnet test`.
- Integration tests own their data and clean up external resources deterministically.
- Architecture tests run against the configuration they inspect and are kept independent from application behavior tests.
- Coverage is optional and must use the collector already declared by the project; never add a hidden package during verification.
- Failed or unavailable collectors are reported literally, not converted into a green result.
