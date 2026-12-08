---
name: observability
description: Structured logs, traces, metrics, health endpoints, redaction and SLO evidence.
disable-model-invocation: true
---

# /observability

Read `rules/devops/observability.md`, then the service entry points and telemetry configuration.

- Run `node tools/observability.js <path>`.
- Prefer OpenTelemetry-compatible context and semantic fields.
- Check that health endpoints do not expose secrets and that logs correlate with requests.
- Report missing configuration as SKIPPED and concrete unsafe logging as FAIL/WARN with file evidence.
