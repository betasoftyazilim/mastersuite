# ⚡ PYTHON DEĞİŞİKLİK VE CERRAHİ TEST STANDARDI (Delta Test)

> **Kapsam:** Python 3.10+, FastAPI, Django, Flask, Pytest  
> **Hedef:** Değiştirilen dosyanın sözdizimi, format ve hedef birim testinin doğrulanması.

---

## 🚀 1. Hızlı Çalıştırma Komutları

```bash
# 1. Hızlı Python Test Runner:
node tools/test.js python <degistirilen_dosya_yolu> --mode=normal

# 2. Hızlı Lint ve Format (Ruff):
python -m ruff check <degistirilen_dosya_yolu>

# 3. Statik Tip Denetimi (Mypy):
python -m mypy <degistirilen_dosya_yolu>

# 4. İlgili Tekil Test:
python -m pytest tests/ -k "<degistirilen_fonksiyon>" -v
```

---

## 🔍 2. Cerrahi Kontrol Maddeleri
- **Mutable Default:** `def fn(items=[])` kesinlikle yasaktır (`def fn(items=None)` olmalı).
- **Kaynak Yönetimi:** Dosya işlemlerinde `with open(..., encoding='utf-8')` zorunludur.
- **Tip Belirteçleri:** Yeni fonksiyonlarda parametre ve dönüş tipleri belirtilmelidir.
- **BOM Koruması:** Sıfır BOM.

---

## 🎯 3. Başarı Kriteri
- Ruff / Flake8: 0 Hata.
- Mypy: Temiz.
- Pytest: PASS.
