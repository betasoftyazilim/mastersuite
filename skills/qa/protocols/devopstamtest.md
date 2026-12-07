# 🏆 DEVOPS, GÜVENLİ DAĞITIM VE ALTYAPI TAM TEST PROTOKOLÜ (Full Test)

> **Kapsam:** Çok Aşamalı Docker İmajı, Güvenlik Taraması (Trivy), TLS/SSL 1.3, Nginx Ters Proxy, CI Kalite Kapısı  
> **Hedef:** Sıfır zafiyetli, yüksek performanslı ve tam izole altyapı.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Tüm projede gizli bilgi ve zayıf yapılandırma taraması:
node tools/scan.js .

# 2. Çok Aşamalı Docker Derlemesi:
docker build --no-cache -t app:production .

# 3. Konteyner Güvenlik Taraması (Trivy):
trivy image --severity HIGH,CRITICAL app:production

# 4. SSL/TLS 1.3 ve Güvenlik Başlıkları Denetimi:
node tools/security.js <canli_veya_yerel_url>
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **İmaj Güvenliği:** 0 Kritik/Yüksek Zafiyet.
- **SSL / Başlıklar:** HSTS, CSP, X-Frame-Options aktif.
- **Konteyner:** Healthy.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
