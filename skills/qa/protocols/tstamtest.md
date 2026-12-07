# 🏆 TYPESCRIPT TAM REGRESYON VE PAKETLEME PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm Proje, Vitest / Jest Kapsam Süiti, Üretim Derlemesi ve Paket Güvenliği  
> **Hedef:** Üretim seviyesinde tam tip güvenliği ve optimize edilmiş paket çıktısı.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Master Suite Test Runner ile Tam TS Testi:
node tools/test.js ts . --mode=full

# 2. Tam Tip Denetimi:
npx tsc --noEmit --project tsconfig.json

# 3. Kapsamlı Test Süiti:
npx vitest run --coverage

# 4. Üretim Paketi Derleme Testi:
npm run build

# 5. Bağımlılık Güvenlik Taraması:
npm audit --audit-level=high

# 6. Stuck UI Donma Taraması:
node tools/verify.js src/
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Tip Güvenliği:** 0 Hata (Strict Mode).
- **Birim & Entegrasyon:** %100 PASS.
- **Üretim Derlemesi:** 0 Hata, bütçe sınırları içinde bundle boyutu.
