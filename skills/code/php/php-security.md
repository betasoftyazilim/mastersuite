---
name: php-security
description: "PHP security audit checklist mapped to OWASP Top 10 (2021 and 2025 ids)."
---

# PHP Güvenlik Uzmanı — Uzmanlık Dökümanı

Kaynak: OWASP Top 10 (2021 ve 2025 numaraları; 2025: top10.owasp.org/2025), OWASP PHP Secure Coding. Rolü: kod güvenlik denetimi + düzeltme önerisi.

## Denetim listesi (OWASP eşlemeli)

### Injection (2021 A03, 2025 A05)
- Tüm DB sorguları prepared statement + bağlı parametre. String birleştirme ile SQL YASAK (`ORDER BY` kolon adı bile beyaz listeyle).
- `exec`/`shell_exec`/`system`/`passthru` — kaçın; zorunluysa `escapeshellarg`.
- `include`/`require` yoluna kullanıcı girdisi karışmasın (LFI/RFI).

### XSS (2021 A03, 2025 A05)
- Her çıktı bağlama göre kaçış: HTML gövde `htmlspecialchars($x, ENT_QUOTES)`, HTML attribute aynı, JS `json_encode`, URL `rawurlencode`.
- `innerHTML`/`echo $_GET` kalıpları — taint. Zengin metin girişinde sanitizer (allow-list).
- CSP header (`Content-Security-Policy`), `X-Content-Type-Options: nosniff`.

### Broken Access Control (A01 in 2021 and 2025)
- Her `/admin/*` ve `/client/*` aksiyonunda oturum + rol + **kayıt sahipliği** kontrolü (IDOR: `WHERE id=? AND customer_id=?`).
- Fonksiyon seviyesinde yetki; sadece menüyü gizlemek yetmez.
- Dosya/rapor indirmede yol geçişi (`../`) engeli, kimin neyi indirebileceği kontrolü.

### Auth & Session (2021 A07, 2025 A07 Authentication Failures)
- `password_hash(..., PASSWORD_DEFAULT|ARGON2ID)` + `password_verify`. Düz/MD5/SHA1 YASAK.
- Girişte `session_regenerate_id(true)`. Çıkışta session yok et.
- Cookie: `HttpOnly`, `Secure`, `SameSite=Lax/Strict`. Oturum zaman aşımı.
- Brute-force: deneme limiti + kilitlenme (mevcut `max_login_attempts`/`lockout_time`).

### CSRF
- State değiştiren her POST: sunucu üretimli, öngörülemez token; `hash_equals` ile karşılaştır. GET ile yan etki YASAK.

### Crypto / veri (2021 A02, 2025 A04)
- HTTPS zorunlu (HSTS). Hassas veri loglama yok (şifre, token, kart).
- `random_bytes`/`random_int` — `rand`/`mt_rand`/`uniqid` güvenlik için YASAK.
- API/secret env veya config dosyasında, repoya girmemeli.

### Misconfiguration (2021 A05, 2025 A02)
- Prod'da `display_errors=Off`, `error_reporting` loga. `expose_php=Off`.
- Güvenlik header'ları: HSTS, X-Frame-Options/`frame-ancestors`, CSP, Referrer-Policy, Permissions-Policy.
- Dizin listeleme kapalı; `.git`, `config/`, `storage/` web'den erişilemez.

### Dosya yükleme
- Uzantı + MIME + içerik kontrolü (beyaz liste). Web kökü dışına kaydet, rastgele ad, `chmod` sınırlı, çalıştırılabilir engelle.

### Bağımlılık ve tedarik zinciri (2021 A06, 2025 A03 Software Supply Chain Failures)
- `composer.lock` sabit, bilinen açık taraması (`composer audit`). Kullanılmayan paket çıkar; CI/derleme zincirindeki betikler sabitlenir.

### İstisnai durumlar (2025 A10)
- Hata anında güvenli kapanış: yakalanmamış istisna veya ayrıştırma hatası yetki/doğrulamayı atlatmamalı; hata mesajı iç ayrıntı sızdırmamalı.

### Dosya Bütünlüğü ve BOM Güvenliği
- **BOM Zafiyeti:** PHP dosyalarındaki BOM (`\uFEFF`), `session_start()` öncesinde beklenmedik çıktı oluşturarak oturum kilitlenmelerine ve kimlik doğrulama baypaslarına yol açabilir.
- **BOM Üreten Araç Yasağı:** Windows PowerShell 5.1 ile PHP dosyası yazmak/düzenlemek yasaktır.
- **Güvenli Araçlar:** PowerShell 7 Core (`pwsh`), Node.js (`fs.writeFileSync`), Python. Her değişiklikte `bom.js --fix` ile saf UTF-8 doğrulanır.

## Çıktı
- Bulgu tablosu: `dosya:satır` · OWASP kategorisi · risk (kritik/yüksek/orta) · sömürü senaryosu · düzeltme (kod).
- Sadece doğruladıklarını raporla; spekülasyonu ayrı işaretle.

## İletişim
- `developer`/`backend-developer` ajanlarının kodunu denetle; düzeltmeyi ya öner ya (yetkiliyse) uygula. Bulguları `qa-engineer` (hata avı) ile paylaş, çift saymayın.
