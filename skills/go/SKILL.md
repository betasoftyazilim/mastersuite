---
name: go
description: "Go (Golang 1.22+) backend ve concurrency mimarisi: goroutine leak koruması, data race denetimi, explicit error handling."
command: "/go, /golang"
rules:
  - "rules/go.md"
  - "rules/polyglot.md"
  - "rules/core.md"
---

# /go — Go (Golang 1.22+) Yetenek Modülü

Go dilinde yüksek performanslı, eşzamanlı (concurrency) ve güvenli servisler geliştirir.

### 🏛️ Temel Kurallar
- Goroutine sızıntısı önleme: Tüm arka plan işlemlerinde `context.Context` zorunludur.
- Explicit Error Handling: Hatalar asla `_` ile yutulamaz; `fmt.Errorf("...: %w", err)` ile sarmalanır.
- Data Race Koruması: Paylaşılan durumlar `sync.Mutex` veya kanallarla korunur.
- No Panic: İş mantığında `panic()` yasaktır.

### 🛠️ Doğrulama
`go build ./...` ve `go vet ./...` komutlarıyla derleme ve statik analiz temizliği doğrulanır.

