---
name: database-dba
description: Database architecture and DBA skill. Covers 3NF normalization, index optimization, two-step migrations, and ACID transactions.
---

# DATABASE ARCHITECT & DBA MASTER SKILL

## 🗄️ 1. SCHEMA & QUERY INVARIANTS
1. **Zero `SELECT *` in Production:** Always query specific columns to preserve memory and network bandwidth.
2. **Indexing Invariant:** Index all foreign keys and filter columns frequently used in `WHERE` and `JOIN` clauses.
3. **ACID Transactions:** Wrap multi-table state transitions in transactions with rollback handlers.
4. **Deterministic Migration:** Apply database changes exclusively through versioned Up/Down migration scripts.

### Türkçe Collation & Karakter Kodlaması Standardı (Zorunlu P0)
- Tüm MySQL / MariaDB tabloları ve kolonları `utf8mb4_turkish_ci` collation ile yapılandırılır (`utf8_turkish_ci` = utf8mb3 kullanılmaz; `utf8mb4_unicode_ci` kullanılmaz).
- Veritabanı bağlantısı açılır açılmaz `SET NAMES utf8mb4 COLLATE utf8mb4_turkish_ci` sorgusu zorunludur.
- Veritabanından çekilen veya yazılan Türkçe metinlerde mojibake (`Ý, Ð, Þ, ý, ð, þ`) otomatik onarılır.

---

## PHP-MySQL integration standards
### 1. PHP-MySQL Entegrasyon Standartları

#### PDO Bağlantısı

```php
<?php
declare(strict_types=1);

$pdo = new PDO(
    'mysql:host=localhost;dbname=mydb;charset=utf8mb4',
    $_ENV['DB_USER'],
    $_ENV['DB_PASS'],
    [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]
);
```

#### Prepared Statement Zorunluluğu

```php
// ✅ DOĞRU
$stmt = $pdo->prepare('SELECT id, name, email FROM users WHERE email = :email');
$stmt->execute([':email' => $email]);
$user = $stmt->fetch();

// ❌ YASAK — SQL Injection
$result = $pdo->query("SELECT id, name, email FROM users WHERE email = '$email'");
```

---

### 2. Migration Kuralı (Çift Adımlı)

```
1. database/Migrations/NNN_ad.sql dosyasını oluştur (bir sonraki numara)
2. Geri alma (Down) SQL'ini de yaz
3. Önce kopya/staging şemada dene: SQL Server/SQLite DDL'i transaction içinde denenir ve geri alınır; MySQL/MariaDB DDL örtük commit eder (ROLLBACK geri almaz), bu yüzden yedek + Down hazır olmalı
4. Üretim şemasına yalnız sahibin onayıyla uygula (elle değil, bu betikle)
```

```sql
-- database/Migrations/001_create_users.sql
CREATE TABLE users (
    id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email      VARCHAR(255) NOT NULL UNIQUE,
    created_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) -- UTC: oturum time_zone='+00:00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_turkish_ci;
```

---

### 3. N+1 Sorgu Yasağı

```php
// ❌ YASAK — N+1
foreach ($orders as $order) {
    $user = $pdo->query("SELECT id, name, email FROM users WHERE id = {$order['user_id']}")->fetch();
}

// ✅ DOĞRU — JOIN ile tek sorgu
$stmt = $pdo->prepare('
    SELECT o.id, o.status, o.total, u.name, u.email
    FROM orders o
    JOIN users u ON u.id = o.user_id
    WHERE o.status = :status
');
$stmt->execute([':status' => 'active']);
$orders = $stmt->fetchAll();
```

---

### 4. Sayfalama — Keyset (Cursor)

```php
// ❌ YASAK — büyük tabloda yavaş
$stmt = $pdo->prepare('SELECT id, title, created_at FROM posts LIMIT :limit OFFSET :offset');

// ✅ DOĞRU — keyset pagination
$stmt = $pdo->prepare('
    SELECT id, title, created_at FROM posts
    WHERE id > :last_id
    ORDER BY id ASC
    LIMIT :limit
');
$stmt->execute([':last_id' => $lastId, ':limit' => $perPage]);
```

---

### 5. Veritabanı Kolonu Tipleri (Best Practice)

| Tip | Kullanım |
|---|---|
| `BIGINT UNSIGNED` | Primary key, foreign key |
| `VARCHAR(255)` | E-posta, isim, slug |
| `TEXT` | Uzun metin (≤65KB) |
| `MEDIUMTEXT` | Makale içeriği |
| `DECIMAL(10,2)` | Para birimi (FLOAT değil!) |
| `TINYINT(1)` | Boolean flag |
| `DATETIME(6)` | created_at, updated_at (UTC). `TIMESTAMP` 2038-01-19 03:14:07 UTC'de biter |
| `JSON` | MySQL 5.7+ yapılandırma/metadata |

---

### 6. İndeks Stratejisi

```sql
-- Composite index: sık birlikte sorgulanan kolonlar
CREATE INDEX idx_orders_user_status ON orders (user_id, status);

-- Covering index: SELECT kolonları da index'e dahil
CREATE INDEX idx_posts_slug_title ON posts (slug, title);

-- EXPLAIN ile doğrula
EXPLAIN SELECT id, status FROM orders WHERE user_id = 1 AND status = 'active';
```
