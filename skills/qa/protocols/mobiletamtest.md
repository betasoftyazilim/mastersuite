# 🏆 MOBİL UYGULAMA TAM REGRESYON, ENSTRÜMANTASYON VE SÜRÜM PROTOKOLÜ (Full Test)

> **Kapsam:** Tam Android / iOS Uygulama Mimarisi, Play Store / App Store Standartları, R8/Proguard, Güvenlik  
> **Hedef:** Uygulamanın mağazaya yüklenebilir, kilitlenmeyen ve sızıntısız olduğunu kanıtlamak.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Tüm projede manifest, Gradle, Compose, plist ve Swift denetimi:
node tools/audit.js . --only=mobile

# 2. Release Derleme ve Küçültme (R8 / Proguard):
./gradlew clean assembleRelease

# 3. Cihaz Enstrümantasyon ve UI Testleri:
./gradlew connectedAndroidTest

# 4. Güvenlik ve Ağ Yapılandırması:
# - Cleartext HTTP engellenmeli
# - KeyStore güvenliği doğrulanmalı
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Release Build:** 0 Warning, Başarılı APK/AAB/IPA.
- **UI Testleri:** %100 PASS.
- **Crash-Free Oranı:** >= %99.9.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
