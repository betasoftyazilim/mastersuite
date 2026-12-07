# 🏆 C++ TAM REGRESYON, ADDR-SANITIZER VE SİSTEM PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm CMake Projesi, AddressSanitizer (ASan), UndefinedBehaviorSanitizer (UBSan), Valgrind  
> **Hedef:** Sıfır bellek sızıntısı, sıfır tanımsız davranış (UB) ve maksimum performans.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Derleme sistemi tespiti (C++ için MANUAL satırı verir; doğrulama aşağıdaki komutlardır):
node tools/verify.js .

# 2. Sanitizer ile Derleme ve Test (ASan + UBSan):
cmake -B build-sanitize -DCMAKE_BUILD_TYPE=Debug -DENABLE_SANITIZERS=ON
cmake --build build-sanitize
ctest --test-dir build-sanitize --output-on-failure

# 3. Valgrind Bellek Sızıntısı Taraması:
valgrind --leak-check=full --error-exitcode=1 ./build/bin/app_tests

# 4. Tam Release Derlemesi:
cmake -B build-release -DCMAKE_BUILD_TYPE=Release
cmake --build build-release
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **AddressSanitizer:** 0 Heap/Stack buffer overflow, 0 Use-after-free.
- **UB-Sanitizer:** 0 Tanımsız davranış.
- **Valgrind:** 0 Kesin Bellek Kaybı (Definitely Lost).
- Araç çıktısı: `SONUÇ: ... FAIL=0` (SKIPPED/MANUAL satırları rapora aynen yazılır).
