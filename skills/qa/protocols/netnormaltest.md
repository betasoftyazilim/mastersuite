# ⚡ .NET DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** C#, .NET 8/9/10, WPF, Entity Framework Core, ASP.NET Core  
> **Hedef:** Sadece değiştirilen veya eklenen dosyalara odaklı, < 3 saniyede kesin sonuç veren cerrahi doğrulama.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Sözdizimi ve Csproj Derleme Doğrulaması:
node tools/test.js net <degistirilen_dosya_yolu> --mode=normal
# veya doğrudan verify ile:
node tools/verify.js <degistirilen_dosya_yolu>

# 2. Yasaklı Desen ve BOM Taraması:
node tools/scan.js <degistirilen_dosya_yolu>

# 3. İlgili Tekil Testi Koşturma:
dotnet test <TestProject.csproj> --filter "FullyQualifiedName~<DegistirilenMetodVeyaSinif>" --no-restore
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **WPF UI Thread:** Event akışında `.Result`, `.Wait()`, `GetAwaiter().GetResult()` KESİNLİKLE YASAKTIR. `await` kullanılmalıdır.
- **DbContext:** Thread'ler arasında paylaşılmamalı, kısa unit-of-work ile açılıp dispose edilmelidir.
- **Null Safety:** C# 12/13 nullable referans tipleri (`string?`) ve koruyucu null check'ler yapılmalıdır.
- **BOM Koruması:** C# dosyası başında `ï»¿` olmamalıdır (0 BOM).

---

## 🎯 3. Başarı Kriteri
- `dotnet build`: 0 Hata, 0 Uyarı.
- Filtrelenen birim testleri: %100 PASS.
