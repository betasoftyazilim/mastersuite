# OWASP TOP 10:2025 & PROJECT CODEGUARD GÜVENLİK KURALLARI

Bu kural seti; **OWASP Top 10:2025, ASVS 5.0, CoSAI Project CodeGuard** ve **OWASP Secure Coding with AI** rehberlerinden sentezlenmiştir. Tüm dillerde (PHP, Node.js, Python, .NET, Go) kod yazılırken koşulsuz bağlayıcıdır.

## 1. Varsayılan Güvenlik (Secure-by-Default)
1. **Enjeksiyon Önleme (SQLi / XSS / Command / SSRF):**
   - SQL sorgularında daima parametreli prepared statement (`PDO::prepare`, parameterized queries) kullan; dize birleştirme yasaktır.
   - HTML çıktılarında bağlam kaçışı (`htmlspecialchars(..., ENT_QUOTES, 'UTF-8')` / framework escape); `innerHTML` yerine `textContent`.
   - İşletim sistemi komutlarında kabuk dizesi birleştirme (`exec("cmd " . $x)`) yasaktır; argüman dizisi ve beyaz liste kullan.
   - Dış URL isteklerinde (SSRF) protokol (`http/https`) ve özel IP aralıklarını (`127.0.0.1`, `169.254.169.254`, `10.0.0.0/8`) engelle.
2. **Kimlik Doğrulama, Oturum ve CSRF:**
   - Parolalar yalnızca `password_hash(..., PASSWORD_ARGON2ID / PASSWORD_BCRYPT)` ile saklanır; `md5`/`sha1` yasaktır.
   - Oturum çerezleri `HttpOnly`, `SameSite=Lax|Strict` ve HTTPS'te `Secure` olmalı; giriş sonrası `session_regenerate_id(true)` çağrılır.
   - Tüm `POST/PUT/PATCH/DELETE` uç noktalarında CSRF token + `Origin/Referer` doğrulaması ve rol/sahiplik (`IDOR`) kontrolü zorunludur.
3. **Gizli Anahtarlar & Dosya Güvenliği:**
   - API anahtarı, DB şifresi, JWT secret ve tokenlar `.env` içinde tutulur; koda, loglara ve istemci çıktısına gömülemez.
   - Dosya yollarında (`Path Traversal`) `realpath()` + kök dizin doğrulaması; kullanıcı yüklemelerinde MIME + uzantı beyaz listesi + yeniden adlandırma zorunludur.
   - Güvensiz `unserialize($userInput)`, `eval()`, `assert()` ve zayıf `rand()`/`mt_rand()` (`random_bytes()` kullan) yasaktır.
4. **Hata Yönetimi & Başlıklar:**
   - Üretimde stack trace, SQL hatası veya dosya yolu kullanıcıya gösterilmez; yalnızca loglanır.
   - `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` ve uygun `CSP` başlıkları gönderilir.
