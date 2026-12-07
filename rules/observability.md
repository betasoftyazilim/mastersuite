# OBSERVABILITY AND SRE RULES

## TELEMETRY

- Services use structured logs with a stable service name, environment and correlation/request identifier.
- Trace, metric and log context is propagated across service boundaries when the stack supports it; OpenTelemetry is the default vendor-neutral choice.
- Secrets, access tokens, passwords, connection strings and personal data are redacted before logging.

## HEALTH AND OPERATIONS

- Long-running services expose separate liveness and readiness signals; readiness must reflect dependency availability.
- Errors include an actionable code and preserve the original cause without leaking sensitive data.
- Critical paths define an observable success metric and an alert/SLO threshold before performance claims are made.

## VERIFICATION

Run `node tools/observability.js <path>`. Missing telemetry configuration is SKIPPED, not silently treated as complete; static findings are reported with file and line evidence.
