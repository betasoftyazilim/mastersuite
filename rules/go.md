# GO (GOLANG 1.22+) STANDARTLARI VE GÜVENLİK KURALLARI

Bu kural seti; Go dilinde yazılan tüm backend servisleri, API'ler, CLI araçları ve eşzamanlı (concurrency) sistemler için bağlayıcıdır.

---

## 🐹 1. EŞZAMANLILIK (CONCURRENCY) VE GOROUTINE GÜVENLİĞİ
1. **Goroutine Sızıntısı (Leak) Yasağı:**
   Her başlatılan goroutine'in kesin bir sonlanma yolu olmalıdır. Asla sonsuza kadar bekleyen goroutine bırakılamaz.
   Tüm uzun süren veya arka plan işlemlerinde `context.Context` (`context.WithTimeout` veya `context.WithCancel`) kullanılmalıdır.
2. **Data Race Denetimi:**
   Paylaşılan durumlar (shared state) mutlaka `sync.Mutex`, `sync.RWMutex` veya channel'lar (`chan`) ile korunmalıdır.
   Tüm testler ve doğrulamalar `go test -race ./...` ile çalıştırılmalıdır.
3. **Channel Kullanım İlkeleri:**
   Yalnızca channel'ın yazarı (sender) channel'ı kapatmalıdır (`close(ch)`). Kapatılmış bir channel'a yazmak runtime panic sebebidir.

---

## 🛡️ 2. HATA YÖNETİMİ (ERROR HANDLING) VE PANIC POLİTİKASI
1. **Explicit Error Handling:**
   Hatalar asla yutulamaz veya `_` ile göz ardı edilemez. Her hata açıkça kontrol edilmeli ve bağlam eklenerek sarmalanmalıdır:
   ```go
   if err != nil {
       return fmt.Errorf("kullanici getirilemedi (id: %d): %w", id, err)
   }
   ```
2. **Panic Yasağı:**
   Kütüphane veya iş mantığında `panic()` kullanımı KESİNLİKLE YASAKTIR. `panic()` yalnızca uygulama başlangıcında (main/init) kritik konfigürasyon eksikse kullanılabilir.
3. **HTTP / Sunucu Recovery:**
   Web sunucularında olası paniklerin servisi çökertmemesi için her HTTP route'unda `recover()` middleware'i bulunmalıdır.

---

## ⚡ 3. BELLEK YÖNETİMİ VE PERFORMANS
1. **Kaynak Kapatma (Defer Cleanup):**
   Açılan her dosya, HTTP response body ve veritabanı bağlantısı hemen ardından `defer` ile kapatılmalıdır:
   ```go
   resp, err := client.Do(req)
   if err != nil {
       return err
   }
   defer resp.Body.Close()
   ```
2. **Nil Pointer Dereference Önleme:**
   Pointer döndüren fonksiyonların sonucu kontrol edilmeden asla field erişimi yapılamaz (`ptr.Field`).
3. **Bellek Tahsisi (Allocation) Azaltma:**
   Sık üretilen/tüketilen büyük nesnelerde `sync.Pool` kullanılır; slice'lar önceden bilinen kapasiteyle ilklendirilir (`make([]T, 0, capacity)`).

---

## 🚪 4. GRACEFUL SHUTDOWN
Tüm Go sunucu uygulamaları `os.Interrupt` ve `syscall.SIGTERM` sinyallerini dinlemeli ve gelen sinyalde aktif isteklerin bitmesi için en az 5-10 saniyelik timeout ile `server.Shutdown(ctx)` çağırmalıdır.

---

## 🔍 5. DOĞRULAMA MOTORU
- Sözdizim ve Derleme: `go build ./...`
- Kod Denetimi: `go vet ./...`
- Yarış Koşulu Testi: `go test -race ./...`

