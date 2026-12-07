# ⚡ TYPESCRIPT DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** TypeScript 5.x+, Strict Mode, React, Vue, Svelte, Vitest  
> **Hedef:** Değiştirilen dosyanın derleme, tip güvenliği ve testlerinin saniyeler içinde doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı TypeScript Test Runner:
node tools/test.js ts <degistirilen_dosya_yolu> --mode=normal

# 2. Artımlı Tip Denetimi:
npx tsc --noEmit

# 3. Tanımsız Değişken Taraması (Stuck UI):
node tools/verify.js <degistirilen_dosya_yolu>

# 4. İlgili Vitest Testi:
npx vitest run <test_dosyasi_yolu>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Sıfır Any:** `any` kullanımı yasaktır; kesin tip veya `unknown` kullanılmalıdır.
- **Null & Undefined:** Opsiyonel zincirleme (`?.`) ve nullish coalescing (`??`) doğru kullanılmalı.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- `tsc --noEmit`: 0 Tip Hatası.
- Vitest: %100 PASS.
