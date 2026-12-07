# SEO Engine V3 - section 15: 30-file deterministic delivery package ($99 model)

Moved out of `seo-engine-v3.md`; product/packaging specification, read only when building the paid delivery bundle.

## 15. 30 DOSYALIK DETERMINİSTİK TESLİMAT PAKETİ ($99 MODELİ)
Ödeme sonrası müşteriye teslim edilen paket, hiçbir dış C++ veya harici kütüphane bağımlılığı olmadan, ikili düzeyde PKWARE PKZIP 2.0 STORE (Method 0) standartlarında derlenen 30 dosyalık deterministik bir arşivdir:


HTMLHTML_AI_Search_Visibility_Roadmap_[domain]_[scanId].zip
├── 00_READ_ME.md                              # Müşteri yazılımcısı için adım adım rehber
├── 00_APPLY_WITH_AI_AGENT.prompt              # Cursor / Claude Code / Windsurf için tek tıkla enjeksiyon
├── 01_EXECUTIVE_SUMMARY.md                    # C-Level yönetim özeti ve 18 motor skoru
├── 02_IMPLEMENTATION_BLUEPRINT.md             # P0 -> P3 tam onarım reçetesi
├── 03_FINDINGS.json                           # Ham bulgular ve makine telemetrisi
├── 03_PRIORITY_ROADMAP.md                     # Görev takvimi ve eylem planı
├── 03_PRIORITY_ROADMAP.ics                    # Outlook/Google Calendar takvim dosyası
├── 04_ACCEPTANCE_TESTS.md                     # cURL ve AST kabul doğrulama komutları
├── 05_ROLLBACK_PLAN.md                        # Güvenli geri alma ve acil durma planı
├── 06_AI_READINESS.json                       # 7 Hazırlık lensi verisi
├── 07_IMPLEMENTATION_CHECKLIST.txt            # İşaretlenebilir sprint kontrol listesi
├── 08_LLMS_TXT_RECOMMENDED.txt                # Sitenin onaylı kök llms.txt dosyası
├── 09_MACHINE_SURFACE_MAP.json                # 30 Sayfalık Markdown makine haritası
├── 10_EVALUATION_REPORT.md                    # 18 motorlu detaylı denetim raporu
├── 11_SCORE_PROJECTION.md                     # Düzeltme öncesi / sonrası skor simülasyonu
├── 11_MODEL_CORPUS_SEEDING_BLUEPRINT.md       # LLM ön-eğitim havuzu için PMI tohumlama
├── 12_CROSS_ENCODER_ATTENTION_MATRIX.json     # 0.965 Rerank alıntı formülü
├── 13_KNOWLEDGE_VAULT_CONSENSUS_TRIPLES.json  # Wikidata QID / MID konsensüs üçlüleri (@graph kodu)
├── 14_CLOUDFLARE_WORKER_14KB_TOKEN_PURGE.js   # Cloudflare HTMLRewriter AST budayıcı
├── 14b_AWS_CLOUDFRONT_LAMBDA_EDGE.js          # AWS CloudFront Lambda@Edge alternatifi
├── 14c_VERCEL_EDGE_MIDDLEWARE.ts              # Vercel Edge Middleware alternatifi
├── 14d_CLOUDFLARE_1CLICK_DEPLOY.md            # Cloudflare 30 saniyelik 1-Click kurulum rehberi
├── 14e_NGINX_APACHE_EDGE_HEADERS.conf         # Nginx & Apache .htaccess edge başlıkları ve müzakere
├── 15_SECOND_ORDER_SYNTHETIC_CITATION_LOOP.md # Sentetik alıntı döngüsü şablonu
├── 16_A2A_AGENT_CARD.json                     # A2A v1.0 Agent Card
├── 17_MCP_SERVER_SPEC.json                    # Model Context Protocol sunucu spesifikasyonu
├── 18_DPO_RLAIF_TONE_CALIBRATION_GUIDE.md     # DPO / RLAIF ceza temizleme rehberi
├── 19_COLBERT_MAXSIM_TOKEN_CLUSTERS.json      # ColBERT Late-Interaction token kümesi
├── 20_C2PA_PROVENANCE_LEDGER_SPEC.json        # RFC 3161 C2PA içerik menşe defteri
├── 21_DARK_POOL_HALLUCINATION_MONITOR.py      # 15 LLM halüsinasyon denetim betiği
├── 22_N8N_AI_SEARCH_MONITORING_WORKFLOW.json  # Hazır n8n içe aktarma iş akışı (DAG)
├── 23_EXECUTIVE_BOARD_DOSSIER.md              # Yönetim Kurulu brifing dosyası
├── 24_GITHUB_ACTIONS_AI_SEARCH_GATE.yml       # CI/CD dağıtım öncesi doğrulama kapısı
├── 25_GOOGLE_PREFERRED_SOURCES_INTEGRATION.html # Google Preferred Sources 2026 P1 entegrasyonu
├── 26_WORDPRESS_DROPIN_PLUGIN.php             # WordPress tek tıkla drop-in eklentisi (Sıfır Kod)
├── 27_SHOPIFY_WEBFLOW_INJECTORS.html          # Shopify & Webflow kopyala-yapıştır enjektörleri
└── 28_GOOGLE_REGIONAL_CAROUSEL_STRUCTURED_DATA.html # Google Bölgesel Farklılıklar & Host Carousel Şablonu
15.1 İkili STORE CRC32 ZIP Derleme Mimarisi
Method 0 ile sıkıştırma heuristiği kullanılmadığından, aynı dosya girdileri her zaman bit-for-bit özdeş binary ZIP arşivi üretir:

typescript

// functions/lib/delivery-pack.ts (İkili Deterministik ZIP Yazıcısı)
function zip(entries: Entry[]): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = te.encode(entry.name);
    const data = te.encode(entry.content);
    const crc = crc32(data); // IEEE 802.3 CRC-32 checksum
    // 0x04034b50: Yerel Dosya Başlığı
    const local = concat([
      u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0),
      name, data
    ]);
    locals.push(local);
    // 0x02014b50: Merkezi Dizin Dosya Başlığı
    const central = concat([
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0),
      u16(0), u16(0), u16(0), u32(0), u32(offset), name
    ]);
    centrals.push(central);
    offset += local.length;
  }
  const localBlob = concat(locals);
  const centralBlob = concat(centrals);
  // 0x06054b50: Merkezi Dizin Sonu Kaydı (EOCD)
  return concat([
    localBlob, centralBlob,
    u32(0x06054b50), u16(0), u16(0),
    u16(entries.length), u16(entries.length),
    u32(centralBlob.length), u32(localBlob.length), u16(0)
  ]);
}
15.2 Sıfır Bilgi Yetkilendirme & Webhook Doğrulaması
HMAC-SHA256 Webhook Güvenliği: Paddle ödeme bildirimleri Paddle-Signature başlığı ve 300 saniyelik zaman penceresi toleransıyla (crypto.timingSafeEqual) doğrulanır.
Durumsuz (Stateless) Yetkilendirme Belirteçleri: Satın alan konuk kullanıcıya lisanslı domain, orderId ve son kullanma tarihini içeren imzalı bir token verilir; kalıcı veritabanı oturumuna ihtiyaç duyulmaz.
Fail-Closed İndirme Ağ Geçidi: Teslimat uç noktası (/api/delivery) kriptografik imza uyuşmadığında erişimi 403 Forbidden ile kesin olarak reddeder.
