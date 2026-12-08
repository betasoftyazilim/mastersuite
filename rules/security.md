# SECURITY RULES (cross-language; loaded for security audits — injection basics: core.md §1.2, php.md)

Synthesized from OWASP Top 10:2025, ASVS 5.0, CoSAI Project CodeGuard. Binding in every language.

1. **SSRF:** for outgoing requests to external URLs allow only `http/https` and block private/link-local ranges (`127.0.0.1`, `169.254.169.254`, `10.0.0.0/8`). SQL/shell/HTML injection: core.md §1.2.
2. **Authentication, session, CSRF:**
   - Passwords only via `password_hash(..., PASSWORD_ARGON2ID / PASSWORD_BCRYPT)` or the language equivalent; `md5`/`sha1` forbidden.
   - Session cookies `HttpOnly`, `SameSite=Lax|Strict`, `Secure` on HTTPS; regenerate the session id after login (`session_regenerate_id(true)`).
   - Every `POST/PUT/PATCH/DELETE`: CSRF token + `Origin/Referer` check + role/ownership (IDOR) check.
3. **Files, secrets, randomness:** secrets in `.env` (core.md §1.1). Path traversal: `realpath()` + root-directory check. Uploads: MIME + extension allow-list + rename. No `unserialize($userInput)`, `eval()`, `assert()`; tokens from `random_bytes()`, never `rand()`/`mt_rand()`.
4. **Errors and headers:** in production no stack trace, SQL error or file path reaches the user (log only). Send `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` and a suitable `CSP`.
