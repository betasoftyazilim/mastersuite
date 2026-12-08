# GITLAB CI RULES

## GITLAB CI/CD PIPELINE, SECURITY & DEPLOYMENT INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Explicit Stages & `rules:`:** Define clear stages (`lint`, `test`, `build`, `deploy`), use `rules:` (not deprecated `only`/`except`), and configure `interruptible: true` on non-deploy jobs.
2. **Pinned Images & Caching:** Pin every `image:` to an immutable tag/digest; key `cache:` by lockfile (`cache:key:files`) and keep `artifacts:expire_in` bounded.
3. **Protected & Masked Secrets:** Store credentials as protected, masked CI/CD variables (or Vault/OIDC ID tokens); never print `env` or hardcode tokens in `.gitlab-ci.yml`.
4. **Fail-Fast & DAG Optimization:** Use `needs:` to parallelize independent jobs, set `timeout:` per job, and require lint/security/test gates before `deploy`.
5. **Environment Protection:** Mark production deployments `when: manual` on protected branches with explicit `environment:name` and rollback strategy.
6. **DRY Templates:** Share repeated setup with `default:` or hidden `.template` anchors (`extends:`), keeping YAML readable and auditable.
7. **Verification:** Validate YAML syntax (`yamllint`) and GitLab CI Lint schema before pushing.
