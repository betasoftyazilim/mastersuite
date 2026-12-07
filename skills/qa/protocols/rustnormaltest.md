# ⚡ RUST DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Rust 2021 Edition, Cargo, Tokio Async, Clippy  
> **Hedef:** Değiştirilen dosyanın derleme, borrow checker ve birim testinin hızlı doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Rust Test Runner:
node tools/test.js rust <degistirilen_dosya_yolu> --mode=normal

# 2. Hızlı Tip ve Borrow Check (Cargo Check):
cargo check --quiet

# 3. İlgili Tekil Testi Çalıştırma:
cargo test <hedef_test_adi> -- --nocapture

# 4. Hızlı Clippy Kontrolü:
cargo clippy -- -D warnings
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Panik Engelleme:** Üretim kodunda `.unwrap()` ve `.expect()` KESİNLİKLE YASAKTIR. `Result` ve `?` operatörü kullanılmalıdır.
- **Unsafe Bloklar:** Kullanıcıdan açık onay alınmadıkça `unsafe` blok eklenemez.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- `cargo check`: 0 Hata.
- `cargo test`: PASS.
- `clippy`: 0 Uyarı.
