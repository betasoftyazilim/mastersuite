---
name: php
description: "Full-stack PHP 8.3/8.4: strict types, PDO, OWASP, php -l verification."
disable-model-invocation: true
---

# /php

- Her dosyanın başında `declare(strict_types=1);` zorunludur.
- PDO prepared statement zorunludur; kullanıcı girdisi asla doğrudan SQL sorgusuna eklenemez.
- XSS koruması: Çıktılarda `htmlspecialchars($val, ENT_QUOTES, 'UTF-8')` zorunludur.
- CSRF: Durum değiştiren her POST isteğinde token kontrolü yapılır.
- **Zorunlu Doğrulama:** Her PHP değişikliği sonrası `php -l <dosya>` çalıştırılır; sözdizim hatası kanıtsız bırakılamaz.
- Dosya yazma kuralı: Node.js / Python veya pwsh kullanılır; Win PS 5.1 KESİNLİKLE YASAKTIR.

### Canonical PHP 8.3 Yolu
`C:\Prolocal\bin\php\php-8.3.18-nts-Win32-vs16-x64\php.exe`

---
> **Details:** ${CLAUDE_PLUGIN_ROOT}/skills/code/php/php-expert.md
