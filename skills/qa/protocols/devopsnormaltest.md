# ⚡ DEVOPS, DOCKER VE CI/CD DEĞİŞİKLİK TEST STANDARDI (Delta Test)

> **Kapsam:** Dockerfile, docker-compose.yml, Nginx Konfigürasyonları, GitHub Actions CI  
> **Hedef:** Değiştirilen sunucu veya konteyner ayarının saniyeler içinde sözdizimi açısından test edilmesi.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Gizli bilgi ve zayıf yapılandırma taraması:
node tools/scan.js <degistirilen_dosya_yolu>

# 2. Dockerfile Lint Denetimi:
hadolint Dockerfile

# 3. Docker Compose Doğrulaması:
docker-compose config --quiet

# 4. Nginx Yapılandırma Testi:
nginx -t -c <nginx_config_yolu>
```

---

## 🎯 2. Başarı Kriteri
- Hadolint: 0 Hata.
- `docker-compose config`: 0 Hata.
- Nginx: `syntax is ok`.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
