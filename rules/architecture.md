# ARCHITECTURE RULES

## BOUNDARIES

- Every non-trivial project declares its layers/modules and the dependencies that are forbidden between them.
- Dependency direction is explicit; presentation code does not reach directly into persistence or infrastructure.
- Circular dependencies, unresolved imports and production-to-test dependencies are FAIL unless documented as an approved exception.
- Architecture tests are executable evidence, not a diagram-only promise.

## REQUIRED CHECKS

- Run `node tools/architecture.js <path>` when an architecture config exists; missing config is reported as SKIPPED, never as a false PASS.
- For JavaScript/TypeScript use dependency-cruiser rules when the project has them.
- For .NET use architecture tests (for example ArchUnitNET) for layer and namespace boundaries.
- Record intentional exceptions with owner, reason, expiry/review date and the exact path or rule affected.

## REVIEW OUTPUT

Report the violated edge, source layer, target layer, rule name and a smallest safe remediation. Do not rewrite architecture speculatively.
