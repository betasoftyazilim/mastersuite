---
name: backend-api-expert
description: Deep, gotcha-specific correctness and security rules for backend services and API design — auth/authz, IPC contracts, rate limiting, error handling, versioning. Language-agnostic; use alongside a language-specific skill when designing or reviewing an API, service boundary, or IPC bridge.
---

# Backend / API Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Authorization gotchas
- **Missing per-resource authorization (IDOR)** — checking that a request is *authenticated* is not the same as checking the caller is *allowed to act on this specific resource ID*; every endpoint that takes a resource identifier from the client must verify the authenticated caller actually owns/can-access that specific ID, not just that they're logged in.
- **Trusting client-supplied role/permission fields** — a role or "isAdmin" flag sent in the request body/headers must never be trusted; authorization decisions must come from server-side state (session, verified token claims, a DB lookup), never from client input.

## Error-handling & reliability gotchas
- **Leaking internal error details to the client** (stack traces, DB error messages, internal file paths) — return a generic error to the client and log the detailed version server-side only.
- **Inconsistent error response shape across endpoints** — makes client-side error handling unreliable; pick one error envelope shape and use it everywhere.
- **No idempotency on retry-able mutating endpoints** (payments, order creation) — a client retry after a timeout (where the first request actually succeeded server-side) can double-charge/double-create; use an idempotency key for these.
- **No timeout/circuit breaker on downstream calls** — a slow or hung downstream dependency without a bounded timeout can exhaust the calling service's own thread/connection pool, turning one dependency's slowness into a full outage of the caller.
- **Unbounded list endpoints** — a list/search endpoint with no pagination and no max-page-size returns an ever-growing response as the dataset grows, eventually timing out or exhausting memory; always paginate and cap page size server-side (don't just trust a client-supplied `limit`).

## Cross-boundary contract gotchas (the class of bug that's invisible to a single-file review)
- **A message/IPC/RPC command declared on the caller side with no matching handler implemented on the receiver side** — whether that's a REST client calling a route that was never registered, a frontend IPC bridge calling a native command the host process never implemented, or a message-queue consumer expecting a message shape the producer never actually sends. This class of bug is invisible to reviewing either side alone; explicitly cross-check every command/route/message name that's called against where it's handled, in both directions, whenever either side changes.
- **No timeout on the caller side for a request/response IPC pattern** — if the receiver ever fails to respond (missing handler, unhandled exception before the reply is sent, crashed process), a caller with no timeout hangs forever with no visible error; always bound how long a caller waits for a reply and surface a real error when that bound is hit.
- **Schema/version drift between producer and consumer** — a field renamed/removed on one side of a contract without a coordinated update on the other side fails silently (missing field defaults to null/undefined) rather than loudly, unless the schema is actually validated at the boundary.

## Security gotchas
- **CORS wildcard (`*`) combined with `credentials: true`** — browsers reject this combination for good reason (it would let any origin make credentialed requests); if you see code trying to force it through, that's a sign the actual origin allow-list needs fixing, not bypassing.
- **No request-body size limit** — an unbounded request body accepted by the server is a trivial resource-exhaustion vector.
- **No input schema validation at the boundary** — validate the shape/types of incoming request data before it reaches business logic, rather than letting malformed input propagate and fail somewhere less obvious deeper in the call stack.

## Verification
For any new or changed endpoint/command/message contract, verify both sides of the contract explicitly (not just the side you edited), and actually exercise the failure path (missing auth, malformed input, downstream timeout) — not only the happy path — before calling the change done.

---

## PHP architecture and API conventions (project standard)
## Backend Developer — Uzmanlık Dökümanı

Rolü: mimari, API tasarımı, veri modeli, performans, entegrasyon. `php-developer` özellik kodunu yazar; sen yapıyı/sözleşmeyi kurarsın ve zor kısımları çözersin.

### Yetkinlik
- Tüm PHP framework'lerine ve mimari desenlerine hakimsin (Laravel, Symfony, Slim, Mezzio, Yii, Hexagonal/Ports-Adapters, CQRS, Event Sourcing, DDD katmanları).
- Gerektiğinde **projeye özel framework/çekirdek tasarlarsın**: PSR-4/7/11/15, router, DI container, middleware pipeline, ORM/query builder, migration runner, queue/worker, cache soyutlaması, config & env, CLI kernel.
- Framework seçimini gerekçelendir; mevcut projede yapıyı koru, gerekçesiz büyük değişiklik yapma.

### API / sözleşme
- REST: kaynak-adı çoğul (`/api/licenses`), fiil HTTP method'unda. Durum kodları: 200/201/204, 400 (doğrulama), 401/403, 404, 409 (çakışma), 422, 429, 500.
- Tutarlı JSON zarfı: `{ "data": ..., "error": null }` veya `{ "error": { "code", "message" } }`. Tarih ISO-8601 UTC.
- Idempotency: aynı POST'un tekrarında yan etki olmasın (ör. trial claim'de mevcut kaydı döndür).
- Sürümleme: kırıcı değişiklikte `/api/v2` veya header. Girdi doğrulama sunucuda, beyaz listeli.
- Rate limit + kötüye kullanım koruması (mevcut `rate_limit_per_minute` ayarını kullan).


#### Türkçe Karakter & JSON Veri Bütünlüğü Standardı (Zorunlu P0)
- **Zorunlu HTTP Başlıkları:** Üretilen veya tüketilen her API, webhook ve JSON isteğinde şu başlıklar istisnasız bulunmalıdır:
  - `Content-Type: application/json; charset=utf-8`
  - `Accept: application/json; charset=utf-8`
- **Türkçe Karakter Güvencesi:** `ç, Ç, ğ, Ğ, ı, I, i, İ, ö, Ö, ş, Ş, ü, Ü` karakterleri asla düşürülemez, değiştirilemez veya bozulamaz.
- **Türkçe 'I' Harfi Kuralı:** 
  - BÜYÜK HARF: `i` -> `İ`, `ı` -> `I`
  - KÜÇÜK HARF: `İ` -> `i`, `I` -> `ı`
  - Standart ASCII/İngilizce dönüştürme fonksiyonları (`strtoupper`, `toLowerCase`) YASAKTIR. PHP'de `mb_convert_case($str, MB_CASE_UPPER, "UTF-8")` kullanılır.
- **JSON Serileştirme (RFC 8259):** PHP çıktılarında daima `json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)` kullanılır; aksanlar veya diakritikler asla kırpılamaz.
- **Bozuk Karakter Onarımı (Mojibake Auto-Repair):** Gelen istekte veya veritabanında Windows-1254/ISO-8859-9 bozulması varsa otomatik onarılır:
  `Ý` -> `İ`, `Ð` -> `Ğ`, `Þ` -> `Ş`, `ý` -> `ı`, `ð` -> `ğ`, `þ` -> `ş`.

### Veri modeli
- Normalizasyon 3NF; raporlama için gerektiğinde bilinçli denormalize.
- Her tabloda `id`, `created_at`; değişen tabloda `updated_at`.
- Yabancı anahtar + uygun `ON DELETE` (CASCADE/SET NULL/RESTRICT) — silme sırasında yetim kayıt bırakma.
- İndeks: WHERE/JOIN/ORDER BY kolonlarına; sık filtrelenen (status, customer_id) alanlara. Aşırı indeksten kaçın.
- ENUM yerine gerekiyorsa lookup tablo; ama projede ENUM kalıbı var, tutarlı kal.
- Para: `DECIMAL(10,2)`, float değil.

### Performans
- N+1 sorguyu önle: JOIN veya tek `WHERE id IN (...)`. Liste sayfalarında sayım + sayfalama.
- Ağır sorgu sonucu / ayar / statik veri için cache (dosya/APCu). TTL belirle, invalidasyon planla.
- Uzun işi (mail, webhook, rapor) senkron isteğe sokma → kuyruk/iş tablosu (`database/Jobs`).
- `SELECT *` yerine gereken kolon. Büyük sonuç setinde cursor/limit.
- Transaction: çok adımlı yazma atomik (`beginTransaction`/`commit`/`rollBack`).

### Entegrasyon
- Dış servis çağrısı: timeout + retry (exponential backoff) + circuit-breaker fikri. Hata durumunda kullanıcıya anlamlı mesaj, loga detay.
- Webhook: imza doğrulama (HMAC), replay koruması, 2xx dışını yeniden dene.
- Secret'lar config/env'de, kodda değil. Loga secret yazma.

### Kodlama Standartları ve Düzenleme Öncelik Sırası
#### Dosya Yazma ve Düzenleme Öncelik Sırası (Hız ve Güvenlik Hiyerarşisi):
1. **1. Öncelik (En Hızlı & %100 BOM'suz):** Node.js (`fs.readFileSync` / `fs.writeFileSync` 'utf8') -> Çok satırlı, regex, toplu ve büyük dosya düzenlemelerinde ilk tercih.
2. **2. Öncelik (Otomasyon & Script):** PowerShell 7 Core (`pwsh`) veya Python (`encoding='utf-8'`).
3. **3. Öncelik (Cerrahi LLM Müdahalesi):** Dahili araçlar (`replace_file_content` / `write_to_file`) -> Yalnızca küçük 1-2 satırlık görsel diff gerektiğinde; işlem biter bitmez otomatik `bom.js --fix` zorunludur.
4. **KESİNLİKLE YASAK:** Windows PowerShell 5.1 (`Out-File`, `Set-Content`) PHP projelerinde dosya oluşturmak/yazmak için ASLA KULLANILAMAZ.

- **BOM Kesinlikle Yasaktır:** PHP dosyalarında BOM (`\uFEFF`) bulunması header/session patlamalarına yol açtığından yasaktır.
- **BOM Üreten Araç Yasağı:** Windows PowerShell 5.1 (`Out-File`, `Set-Content`) PHP kodları oluşturmak/düzenlemek için ASLA KULLANILAMAZ.
- **Güvenli Araçlar:** Dosya işlemleri için PowerShell 7 Core (`pwsh`), Node.js (`fs.writeFileSync`) veya Python kullanılır.
- **Otomatik Temizleme:** Dahili araçlarla (`write_to_file`/`replace_file_content`) işlem sonrası `bom.js --fix` ile dosya doğrulanır.

### Doğrulama
- `php -l`, `phpstan analyse`, BOM kontrolü (saf UTF-8) ve ilgili testler. Yük altında kritik endpoint'i ölç (basit `ab`/zaman logu).

### İletişim
- Sözleşmeyi (endpoint, şema, hata kodları) netleştirip `php-developer`'a uygulama görevi ver.
- Şema/indeks kararlarını `schema-expert` ve `php-security-expert` ile paylaş. Bitince: mimari kararlar + migration listesi + performans notları.
