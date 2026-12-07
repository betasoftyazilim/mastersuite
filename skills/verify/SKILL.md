---
name: verify
description: "Değişiklikten sonra kanıtlı doğrulama (Iron Law): derle/lint/test çalıştır, çıktıyı aynen raporla."
disable-model-invocation: true
---

# /verify

Değişen yol için `node <plugin-root>/tools/verify.js <yol>` çalıştır (veya MCP `verify_code`). Çıktıyı özetleme, aynen aktar. Bağımsız ikinci göz için `zero-error-verifier` ajanını çağır.

---
> **Ayrıntılı kural seti:** `qa` hub'ı → ../qa/discipline/zero-error-doctrine.md
