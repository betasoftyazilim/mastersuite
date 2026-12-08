# GITHUB ACTIONS RULES

## GITHUB ACTIONS SECURITY, CACHING & RELIABILITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Least-Privilege `permissions`:** Declare top-level `permissions: { contents: read }` and elevate only on jobs that require it (e.g., `id-token: write` for OIDC).
2. **Pinned Actions:** Pin third-party actions to full 40-char commit SHAs (with version comment `# v4.2.0`), never mutable `@main` or `@master` refs.
3. **Script Injection Prevention:** Never interpolate untrusted `${{ github.event.issue.title }}` / PR body directly inside `run:` shell commands; pass them through `env:` variables and quote `"$VAR"`.
4. **Concurrency & Timeouts:** Set `timeout-minutes` on every job and configure `concurrency: { group: ..., cancel-in-progress: true }` on PR workflows to avoid runaway runners.
5. **Secrets & OIDC:** Never echo secrets or write them to logs/artifacts; prefer OIDC federation over static cloud keys.
6. **Deterministic Caching & Lockfiles:** Use `npm ci` / frozen lockfiles and built-in setup caching (`cache: 'npm'` / `actions/cache`).
7. **Verification:** Lint workflows with `actionlint` before committing.
