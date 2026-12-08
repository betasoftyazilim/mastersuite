---
name: security-audit
description: Full OWASP Top 10:2025, PHP/Node.js SAST, secret leak, dependency CVE, and live HTTP header security audit (/security-audit).
command: "/security-audit"
rules:
  - "rules/code/security.md"
  - "rules/core.md"
---

# /security-audit — End-to-End Security Audit

## Workflow
1. **Static Code & Secret Scan:** Run `audit_security(path=".")` and `scan_code(path=".")` to detect SQLi, XSS, insecure deserialization, weak crypto, and hardcoded secrets.
2. **External SAST & Supply Chain Audit:** Run `run_linters(target=".", only="semgrep,gitleaks,trivy,composer-audit")`.
3. **Live HTTP / Cookie / TLS Check:** If a live URL exists, run `audit_security(url="https://...")` to verify HSTS, CSP, `HttpOnly`/`SameSite` flags, and TLS certificates.
4. **Fix & Verify:** Patch every `FAIL`, scan sibling files with `ast_grep_search`, and re-run until `0 FAIL`.
