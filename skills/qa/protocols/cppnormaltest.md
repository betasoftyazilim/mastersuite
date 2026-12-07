# ⚡ C++ DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** C++17/20/23, CMake, Clang, GCC, GTest  
> **Hedef:** Değiştirilen dosyanın derleme, bellek güvenliği ve birim testinin hızlı doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Derleme sistemi tespiti (C++ için MANUAL satırı verir; doğrulama aşağıdaki cmake komutlarıdır):
node tools/verify.js <degistirilen_dosya_yolu>

# 2. CMake / Ninja Hızlı Derleme:
cmake --build build --target <ilgili_test_target>

# 3. İlgili Tekil Testi Çalıştırma:
ctest --test-dir build -R <DegistirilenTestAdi> --output-on-failure

# 4. Clang-Tidy Kontrolü:
clang-tidy <degistirilen_dosya_yolu> -- -Iinclude
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Bellek Yönetimi (RAII):** Ham işaretçiler (`raw pointer`, `new`/`delete`) yerine akıllı işaretçiler (`std::unique_ptr`, `std::shared_ptr`) kullanılmalıdır.
- **Undefined Behavior:** Dizi sınırları aşımı ve başlatılmamış değişkenler taranmalıdır.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- Derleme: 0 Error, 0 Warning (-Wall -Wextra -Werror).
- GTest: PASS.
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
