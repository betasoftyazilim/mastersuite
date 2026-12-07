# 🏆 .NET TAM REGRESYON VE SİSTEM TEST PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm Çözüm (.sln), WPF Desktop UI, EF Core Migrations, Veritabanı ve Concurrency  
> **Hedef:** Sistemin uçtan uca eksiksiz, bellek sızıntısız ve sıfır hata ile çalıştığını kanıtlamak.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Master Suite Test Runner ile Tam .NET Testi:
node tools/test.js net . --mode=full

# 2. Temiz Derleme (Tüm Uyarılar Hata Kabul Edilir):
dotnet clean
dotnet build -c Release /p:TreatWarningsAsErrors=true

# 3. Tüm Test Piramidini Koşturma:
dotnet test -c Release --no-build --verbosity normal --collect:"XPlat Code Coverage"

# 4. EF Core Şema İdempotency Denetimi:
dotnet ef migrations script --idempotent --output migrations_check.sql
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Derleme:** `dotnet build -c Release` -> 0 Error, 0 Warning.
- **Birim & Entegrasyon Testleri:** %100 PASS.
- **XAML & WPF Arayüz:** Çıktı penceresinde 0 binding hatası, WCAG 2.2 AA kontrastı, `:focus-visible` aktif.
- **Bellek ve Deadlock:** Parallel ve Channel akışlarında deadlock ve sızıntı yok.
