# SUPPLY-CHAIN SECURITY RULES

## DEPENDENCY & PACKAGE INTEGRITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Verify Before Installing:** Before adding or bumping any package (`npm`, `composer`, `pip`, `cargo`, `nuget`), check known advisories via `node tools/osv_check.js <project>` (OSV.dev API) or `npm audit` / `composer audit`.
2. **Lockfile & Pinning Discipline:** Commit lockfiles (`package-lock.json`, `composer.lock`, `Cargo.lock`, `uv.lock`) and install with frozen/reproducible flags (`npm ci`) in CI.
3. **Typosquatting & Maintainer Check:** Confirm exact package spelling, official scope, license compatibility, and recent maintenance before introducing a new dependency.
4. **Minimal Footprint:** Prefer runtime built-ins (Node stdlib, PHP stdlib, Python stdlib) over adding single-function micro-dependencies.
5. **Post-Install Script Caution:** Inspect or disable untrusted lifecycle scripts (`--ignore-scripts`) when installing unknown packages.
6. **Cache Reuse:** Reuse `companents/cache/` for package downloads where supported.
7. **Verification:** Report exact CVE count and scanned manifest path (`PASS`/`FAIL`/`SKIPPED`)—never assume a dependency is safe without checking.
