# ⚡ GO (GOLANG) DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Go 1.21/1.22/1.23+, Goroutines, Channels, REST / gRPC Servisleri  
> **Hedef:** Değiştirilen Go paketinin saniyeler içinde derleme ve test doğrulaması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Go Test Runner:
node tools/test.js go <degistirilen_dosya_yolu> --mode=normal

# 2. İlgili Paketi Derleme ve Vet Kontrolü:
go vet ./...
go build -o /dev/null <degistirilen_dosya_yolu>

# 3. İlgili Tekil Testi Çalıştırma:
go test -v -run <DegistirilenTestFonksiyonu> ./...

# 4. BOM ve Format Denetimi:
gofmt -l -w <degistirilen_dosya_yolu>
node tools/bom.js --fix <degistirilen_dosya_yolu>
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Hata Yönetimi (Error Handling):** `err != nil` kontrolü asla atlanmamalı, hata sessizce yutulmamalıdır.
- **Goroutine Kaçağı (Goroutine Leak):** Başlatılan goroutine'lerin çıkış şartı (`context.Context` veya `done` kanalı) olmalıdır.
- **Mutex Kilitleme:** `mu.Lock()` çağrısından hemen sonra `defer mu.Unlock()` kullanılmalıdır.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- `go vet`: 0 Hata.
- `go test`: PASS.
