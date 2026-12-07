---
name: repomix
description: Pack local codebases or remote GitHub repos into token-optimized Markdown/XML snapshots via repomix_pack.
---

# Repomix — Repo Paketleme ve Mimari Özetleme

Büyük projeleri veya uzak GitHub repolarını AI bağlamına uygun tek bir dosyada toplar (`repomix_pack`).

## Kullanım
- Token tasarrufu için `compress: true` ile yalnızca yapısal imzaları çıkarın.
- Belirli klasörleri hedeflemek için `include: "app/**/*.php"` kullanın.
- Çıktı dosyasını parça parça okumak için `fs_read` kullanın.
