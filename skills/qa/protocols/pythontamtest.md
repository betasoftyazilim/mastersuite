# 🏆 PYTHON TAM REGRESYON, KAPSAM VE GÜVENLİK PROTOKOLÜ (Full Test)

> **Kapsam:** Tüm Python Projesi, Pytest Kapsam Süiti, Strict Mypy ve Güvenlik Zafiyeti  
> **Hedef:** Eksiksiz kod kapsamı ve hatasız üretim kararlılığı.

---

## 🚀 1. Tam Test Hattı

```bash
# 1. Master Suite Test Runner ile Tam Python Testi:
node tools/test.js python . --mode=full

# 2. Tam Kapsamlı Test Süiti:
python -m pytest --cov=. --cov-report=term-missing --cov-fail-under=80

# 3. Katı Tip Denetimi (Strict Mypy):
python -m mypy --strict .

# 4. Proje Genel Format Denetimi:
python -m ruff check .
python -m ruff format --check .

# 5. Bağımlılık Güvenlik Taraması:
python -m pip_audit
```

---

## 📊 2. Kabul Kriterleri Matrisi
- **Birim & Entegrasyon:** %100 Başarılı.
- **Kod Kapsamı:** >= %80.
- **Tip Güvenliği:** 0 Hata (Mypy Strict).
- **Güvenlik:** 0 Bilinen CVE.
