# ⚡ JAVA DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Java 17/21+, Maven, Gradle, Spring Boot, JUnit 5  
> **Hedef:** Değiştirilen sınıfın derleme ve birim testinin saniyeler içinde doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Derleme doğrulaması (mvn/gradle köke göre otomatik seçilir):
node tools/verify.js <degistirilen_dosya_yolu>

# 2. Maven ile Tekil Test Koşusu:
mvn test -Dtest=<DegistirilenSinifTesti>

# 3. Gradle ile Tekil Test Koşusu:
./gradlew test --tests "*<DegistirilenSinifTesti>*"

# 4. BOM Taraması:
node tools/bom.js --fix <degistirilen_dosya_yolu>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Null Safety:** `Optional<T>` veya `@NonNull` belirteçleri kontrol edilmeli, `NullPointerException` önlenmeli.
- **Kaynak Yönetimi:** `try-with-resources` kullanılmalıdır (`AutoCloseable`).
- **Eşitlik:** Nesne karşılaştırmalarında `==` yerine `.equals()` kullanılmalı.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- `mvn test-compile` / `gradle compileJava`: 0 Hata.
- JUnit 5: PASS.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
