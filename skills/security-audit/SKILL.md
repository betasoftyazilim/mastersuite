---
name: security-audit
description: Full OWASP Top 10:2025, PHP/Node.js SAST, secret leak, dependency CVE, and live HTTP header security audit (/security-audit).
command: "/security-audit"
rules:
  - "rules/security.md"
  - "rules/core.md"
---

# /security-audit — Uçtan Uca Güvenlik Denetimi

## İş Akışı
1. **Statik Kod & Gizli Anahtar Taraması:** `audit_security(path=".")` ve `scan_code(path=".")` ile SQLi, XSS, deserialization, zayıf kripto ve hardcoded secret kontrolü yap.
2. **Dış SAST & Bağımlılık Denetimi:** `run_linters(target=".", only="semgrep,gitleaks,trivy,composer-audit")` ile kurulu tarayıcıları çalıştır.
3. **Canlı HTTP / Çerez / TLS Denetimi:** Canlı URL varsa `audit_security(url="https://...")` ile HSTS, CSP, `HttpOnly`/`SameSite` çerezleri ve TLS sertifikasını doğrula.
4. **Düzelt & Kanıtla:** Bulunan her `FAIL` maddesini düzelt, kardeş dosyalarda `ast_grep_search` ile tara ve yeniden çalıştırıp `0 FAIL` ile kapat.
