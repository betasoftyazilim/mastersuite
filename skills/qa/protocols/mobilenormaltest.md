# ⚡ MOBİL (ANDROID / IOS) DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Android (Kotlin, Jetpack Compose), iOS (Swift, SwiftUI), Cross-Platform (Flutter, React Native)  
> **Hedef:** Değiştirilen ekranın, bileşenin veya ViewModel'in saniyeler içinde izole test edilmesi.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Manifest, Gradle, Compose, plist ve Swift denetimi:
node tools/audit.js <degistirilen_dosya_yolu> --only=mobile

# 2. Android Birim Testi:
./gradlew :feature:home:testDebugUnitTest --tests "*HomeViewModelTest*"

# 3. iOS Tekil Testi:
xcodebuild test -workspace App.xcworkspace -scheme App -only-testing:AppTests/HomeViewModelTests

# 4. Flutter / React Native:
flutter test test/features/home_test.dart
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **State Hoisting:** Composable/SwiftUI içinde kontrolsüz state tutulmamalı, ViewModel'e aktarılmalıdır.
- **Ekran Döndürme:** Konfigürasyon değişiminde veri kaybı yaşanmamalıdır.
- **Dokunmatik Alan:** Minimum `48x48dp` (iOS: `44x44pt`) boyutunda olmalıdır.
- **Ana Thread:** Ağ ve disk işleri IO thread üzerinde yürütülmelidir.

---

## 🎯 3. Başarı Kriteri
- Birim testleri: %100 PASS.
- Lint: 0 Hata.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
