# Security Policy

## Supported Versions
Only the latest `main` release of `master-suite` is actively supported with security updates.

## Reporting a Vulnerability
If you discover a security issue (e.g., command injection, path traversal, or secret exposure in a tool/hook), please open a private security advisory on GitHub or contact `info@betasoft.com.tr`. Do not disclose exploitable details publicly before a fix is released.

## Built-in Security Controls
- Static secret & SAST scanning (`tools/security.js`, `tools/scan.js`, `gitleaks`, `trivy`).
- OWASP Top 10:2025 defensive rules (`rules/security.md`).
- Post-write prompt-injection and secret-leak hook (`tools/hook.js`).
