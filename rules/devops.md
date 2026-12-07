# DEVOPS RULES

## DEVOPS, INFRASTRUCTURE & DEPLOYMENT INVARIANTS
### 1. STRICTLY FORBIDDEN INFRASTRUCTURE PATTERNS
1. **Hardcoded Secrets Ban:** Embedding API keys, database credentials, or private certificates into source code, Dockerfiles, or scripts is STRICTLY FORBIDDEN. Use `.env` variables.
2. **Root User Execution Ban:** Running web services or container entrypoints as `root` is BANNED. Define dedicated low-privilege users (`www-data`, `appuser`).
3. **Unbounded Log Growth:** Writing application logs without size caps or rotation (`logrotate`) is FORBIDDEN.
4. **Missing Healthchecks:** Deploying services without automated `healthcheck` endpoints and restart policies (`restart: unless-stopped`) is BANNED.
5. **Unverified Deployments:** Deploying any codebase that has not passed automated verification gates (4/4 PASS) is strictly forbidden.

## MANIFEST AND IAC VALIDATION

- YAML style is checked with `yamllint`; GitHub Actions with `actionlint`; Dockerfiles with `hadolint`.
- Kubernetes manifests must pass `node tools/lint.js <yol> --only=kubeconform` with a pinned Kubernetes schema/version where the project requires it.
- Terraform modules must pass `node tools/lint.js <yol> --only=tflint` before plan/apply. Review `terraform plan`; never let lint replace plan review.
- Missing external validators are explicit `SKIPPED` results, not a green deployment gate.

## DEVOPS INCIDENT RESPONSE & TROUBLESHOOTING PLAYBOOKS
### 1. SECRET LEAK RESPONSE PROTOCOL
1. Immediately revoke and rotate the exposed API key or credential in the upstream provider console.
2. Add the leaked path pattern to `.gitignore`.
3. Purge history using BFG Repo-Cleaner or git filter-repo before pushing.

### 2. CONTAINER CRASH (CRASHLOOPBACKOFF) DIAGNOSTICS
1. Inspect termination logs: `docker logs --tail 100 <container_name>`.
2. Verify port bindings and environment variable completeness.
3. Validate internal file ownership: `chown -R www-data:www-data /var/www/html`.
