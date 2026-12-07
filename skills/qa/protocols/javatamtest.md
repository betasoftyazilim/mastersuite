# 🏆 JAVA & SPRING BOOT TAM REGRESYON VE GÜVENLİK PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm Maven/Gradle Projesi, Spring Boot Entegrasyonu, TestContainers, SpotBugs  
> **Hedef:** Kurumsal kalitede, sızıntısız ve güvenli Java uygulaması.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Tüm proje derleme doğrulaması (mvn/gradle otomatik seçilir):
node tools/verify.js .

# 2. Tam Test Süiti ve Paketleme:
mvn clean verify
# veya:
./gradlew check

# 3. Statik Hata ve Güvenlik Analizi:
mvn spotbugs:check

# 4. Bağımlılık Güvenlik Taraması:
mvn dependency-check:check
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Birim & Entegrasyon:** %100 PASS.
- **SpotBugs:** 0 Yüksek Öncelikli Hata.
- **Paketleme:** Başarılı JAR/WAR derlemesi.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
