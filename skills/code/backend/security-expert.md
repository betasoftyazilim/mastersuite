---
name: security-expert
description: Scans for hardcoded secrets/credentials, command injection, weak cryptographic hashes, insecure deserialization, and (for a live URL) missing HTTP security headers, CORS misconfiguration, and insecure cookie flags. Use for a dedicated security pass on any codebase or before/after deploying a site, on top of (not instead of) the language-specific OWASP checks in tools/scan.js.
---

# Security Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## This skill is layer two, not a replacement for layer one
`tools/scan.js` (used by every `*-expert` language skill) already covers `eval()`, string-concatenated SQL, PHP `unserialize()`/`@` suppression, and loose equality. **Always run that too** — this skill adds what it doesn't cover: secrets, command injection, weak crypto, insecure deserialization beyond PHP's `unserialize`, and live HTTP security headers. Running only one of the two is an incomplete security pass.

Three real, tested tools:

- **`node tools/scan.js <file-or-directory-or-URL> [--json]`** — hardcoded secrets/credentials (AWS/Google/Slack/GitHub/Stripe key formats, generic `password=`/`api_key=` literal assignments with a real exclusion list for obvious placeholders, embedded private-key blocks, JWT-looking strings), command-injection-prone shell calls (`child_process.exec` with interpolation, PHP `shell_exec`/`system`/`passthru`, Python `os.system`/`subprocess(shell=True)`), weak cryptographic hashes used insecurely (MD5/SHA-1), and insecure deserialization (`pickle.loads`, `yaml.load` without `SafeLoader`, `node-serialize`). Given a live URL instead of a path, fetches the rendered page and scans it for **client-side secret exposure** — an API key shipped in a frontend bundle is a real, common vulnerability class, not an edge case.
- **`node tools/security.js <URL> [--json]`** — a real live HTTP request checking Content-Security-Policy, Strict-Transport-Security (fails if HTTPS with none), X-Content-Type-Options, clickjacking protection (X-Frame-Options or CSP frame-ancestors), Referrer-Policy, version-leaking `Server`/`X-Powered-By` headers, CORS wildcard-origin-plus-credentials misconfiguration, and per-cookie Secure/HttpOnly/SameSite flags.
- **`node tools/security.js <file-or-directory-or-URL> [--json]`** — runs both (headers check only when given a live URL) and combines the results, plus reminds to also run `scan.js`.

## Known, deliberate gaps — don't claim these are covered
- **No dataflow/taint analysis.** Every check here is pattern-based (regex on source, real header inspection over HTTP) — it cannot trace whether a specific variable actually originates from untrusted user input before reaching a dangerous sink. A flagged `os.system()` call might be fed a hardcoded constant and be genuinely safe; treat every finding as "look at this," not an automatic confirmed vulnerability, and read the surrounding code before dismissing OR before treating it as definitely exploitable.
- **The contrast/CSP/etc. checks here don't replace a real penetration test or a dependency-vulnerability scanner** (`npm audit`, `composer audit`, Snyk, etc.) — those check known-CVE library versions, which this plugin does not attempt to track (version databases go stale immediately; run the ecosystem's own audit tool for that).
- **Secret detection has both false positives (test fixtures, documentation examples) and false negatives** (a secret split across string concatenation, base64-encoded, or loaded from an unusually-named variable won't match these patterns). This is a fast first pass, not a certified secret-scanning product.

## Verification
Zero `[FAIL]` from `scan.js` on the whole codebase (not just the changed files — a secret committed three commits ago is still a live secret). For a deployed site, `security.js` should show HSTS present at minimum (that one is a hard FAIL, not a WARN, in the tool itself) before considering a security pass complete.
