# Topic Cluster & Link Juice — Konu Otoritesi ve İç Link Dağıtımı

Topical Authority (Konu Otoritesi), Google'a belirli bir alanda sitenizin tam bir otorite olduğunu kanıtlamanın birincil yoludur.

## 🏛️ Hub-and-Spoke (Pillar & Cluster) Mimarisi

```
             [ ANA SAYFA ] (PageRank Kaynağı)
                   │
                   ▼
       [ PILLAR SAYFA: /seo-rehberi ] (Hub)
         ▲         ▲         ▲
         │         │         │
    ┌────┴────┐ ┌──┴───┐ ┌───┴────┐
    ▼         ▼ ▼      ▼ ▼        ▼
[Teknik SEO] [İçerik] [Sayfa Hızı] [Backlink] (Cluster Pages)
```

## 📐 İç Linkleme İnvariantları (Hard Kurallar)

1. **Çift Yönlü Bağlantı:** Her alt küme sayfası (Cluster Page) ana sütun sayfasına (Pillar Page) en az 1 adet **tam eşleşen veya LSI çapa metinle** link vermelidir.
2. **Kardeş Sayfa Linklemesi:** Birbiriyle doğrudan ilgili 2 alt sayfa (örn: Teknik SEO ile Sayfa Hızı) metin içi bağlamda birbirine link vermelidir.
3. **Crawl Depth ≤ 3 Kuralı:** Sitedeki hiçbir değerli sayfa ana sayfadan 3 tıklamadan daha derinde yer alamaz.
4. **Sıfır Yetim Sayfa (Zero Orphan Pages):** İç bağlantısı olmayan sayfa Googlebot tarafından değersiz görülür veya hiç taranmaz.

## 🛠️ Otomatik Denetim
```bash
node tools/seotools.js topic_cluster <hedef_dosya> --keyword="teknik seo"
```

