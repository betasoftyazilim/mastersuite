# PERFORMANCE RULES

## BUDGETS

- Performance requirements are numeric: latency percentile, error rate, throughput, memory or bundle budget.
- A load test must define a safe target environment, duration and abort/threshold behavior. Never load-test production without explicit authorization.
- Optimize measured bottlenecks; do not trade correctness, accessibility or security for an unmeasured micro-optimization.

## REQUIRED CHECKS

- Run `node tools/performance.js <path>` for configured budgets and test assets.
- Use k6 thresholds for HTTP load tests when k6 is present; if it is absent, report SKIPPED with the install hint.
- Correlate a performance regression with a changed path, query, dependency or runtime setting before changing code.

## REPORTING

Report the exact threshold, observed value, target environment and whether the result is a smoke, normal-load or stress run.
