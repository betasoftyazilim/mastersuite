#!/usr/bin/env node
'use strict';

/**
 * seotools.js — Google SEO, Core Web Vitals & Search Engine Optimization Toolkit (28 Araç)
 */

const { parseArgs } = require('./lib/common');
const tools = require('./seotools/index');

const USAGE = `Kullanım:
  node tools/seotools.js <komut> [argümanlar] [seçenekler]

28 Modüler SEO & Gerçek Sıralama Büyütme Aracı:
  1. Sıralama Puanı & Algoritmik Büyütme:
     serp_score         : Google SERP Sıralama Puanı (0-100) ve 85+ çıkarma reçetesi
     dwell_time         : Sitede kalma süresi (Dwell Time) & Pogo-Sticking önleyici
     entity_graph       : Google Bilgi Grafiği (Knowledge Graph) ve sameAs varlık ilişkisi
     snippet_optimizer  : Featured snippet (Pozisyon Sıfır) ve CTR mıknatısı kancalar
     low_hanging_fruits : GSC 8-20. sıra arası fırsatları ilk 3'e zıplatma motoru
     topic_cluster      : Topical Authority, Pillar-Cluster mimarisi ve link juice dağıtımı
     information_gain   : Google Information Gain patenti & özgünlük/vaka analizi skoru

  2. İndeksleme & Hızlı Ping:
     ping               : Google Indexing API, IndexNow, WebSub hızlı bot daveti
     indexnow           : Instant indexing (Bing/Yandex) protokolü entegrasyonu
     llms_txt           : AI/LLMO optimizasyonu için standart llms.txt üreteci ve denetimi

  3. Teknik, Tarama & Sunucu:
     advertools         : robots | sitemap | serp
     lighthouse         : Core Web Vitals (LCP, CLS, INP) ve Lighthouse denetimi
     goaccess           : Googlebot crawl budget ve web erişim logu analizi
     redirects          : 301/302 yönlendirme zinciri ve HTTPS protokol denetimi
     canonical          : Kanonik URL, mükerrer içerik ve self-referencing denetimi
     sitemap_generator  : W3C standartlarında XML Sitemap üreteci ve doğrulayıcısı
     security_headers   : HSTS, CSP, X-Content-Type-Options ve SEO güven sinyalleri

  4. Semantik Yapı & Sayfa İçi İçerik:
     extruct            : Schema.org JSON-LD, Microdata ve OpenGraph AST analizi
     headings           : H1-H6 semantik hiyerarşi, tek H1 kuralı ve atlamasız yapı
     images             : Görsel SEO, alt etiketleri, WebP/AVIF formatları ve CLS boyutları
     hreflang           : Çok dilli SEO, hreflang etiketleri ve x-default doğrulaması
     broken_links       : Bozuk link (404), iç link dağılımı ve çapa metin denetimi
     trafilatura        : Ana metin ayıklama, kelime sayısı ve içerik SEO metrikleri
     readability        : İçerik okunabilirlik skoru, cümle karmaşıklığı ve UX analizi
     keywords           : N-Gram anahtar kelime yoğunluğu ve aşırı optimizasyon tespiti
     geo_aeo            : Generative Engine (GEO) & Answer Engine Optimization (AEO) denetimi
     discover           : Google Discover & Google Haberler (News) uyumluluk ve WebSub denetimi

Seçenekler:
  --json                 : Çıktıyı JSON formatında verir
  --verbose              : Tüm başarılı/bilgi satırlarını gösterir
  --bot=googlebot|all    : GoAccess bot filtresi (varsayılan: googlebot)
  --keyword="kelime"     : Anahtar kelime yoğunluğu veya pillar anchor için hedef kelime
  --title="başlık"       : SERP veya CTR analizi için başlık
  --desc="açıklama"      : SERP veya CTR analizi için meta açıklama
  --sitemap="url"        : Ping komutu için sitemap URL'i
  --threshold=N          : GSC pozisyon kayıp eşiği (varsayılan: 3)`;

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length) {
    console.log(USAGE);
    process.exit(0);
  }

  const args = parseArgs(argv);
  const cmd = args._[0];
  const subOrTarget = args._[1];
  const optTarget = args._[2];

  let rep;
  try {
    switch (cmd) {
      case 'serp_score':
      case 'serp_score_booster':
      case 'booster':
        rep = await tools.serp_score_booster.calculateSerpScore(subOrTarget, args.keyword);
        break;

      case 'dwell_time':
      case 'dwell':
        rep = await tools.dwell_time_optimizer.auditDwellTime(subOrTarget);
        break;

      case 'entity_graph':
      case 'entity':
        rep = await tools.entity_graph.auditEntityGraph(subOrTarget);
        break;

      case 'advertools':
        if (subOrTarget === 'robots') rep = await tools.advertools.auditRobots(optTarget);
        else if (subOrTarget === 'sitemap') rep = await tools.advertools.auditSitemap(optTarget);
        else if (subOrTarget === 'serp') rep = tools.advertools.simulateSERP(args.title, args.desc, args.url);
        else throw new Error(`Bilinmeyen advertools alt komutu: ${subOrTarget}`);
        break;

      case 'lighthouse':
      case 'lhci':
        rep = await tools.lighthouse.auditLighthouse(subOrTarget, args);
        break;

      case 'goaccess':
        rep = await tools.goaccess.analyzeLogs(subOrTarget, args);
        break;

      case 'extruct':
        rep = await tools.extruct.extractMetadata(subOrTarget);
        break;

      case 'gsc':
        rep = await tools.gsc.analyzeGSC(subOrTarget, args);
        break;

      case 'serp':
        rep = await tools.serp.analyzeSERP(subOrTarget, args);
        break;

      case 'trafilatura':
        rep = await tools.trafilatura.analyzeContent(subOrTarget, args);
        break;

      case 'broken_links':
      case 'links':
        rep = await tools.broken_links.checkLinks(subOrTarget, args);
        break;

      case 'redirects':
        rep = await tools.redirects.auditRedirects(subOrTarget);
        break;

      case 'indexnow':
        rep = await tools.indexnow.verifyOrPushIndexNow(subOrTarget, optTarget, args._.slice(3));
        break;

      case 'hreflang':
        rep = await tools.hreflang.auditHreflang(subOrTarget);
        break;

      case 'canonical':
        rep = await tools.canonical.auditCanonical(subOrTarget);
        break;

      case 'headings':
        rep = await tools.headings.auditHeadings(subOrTarget);
        break;

      case 'images':
        rep = await tools.images.auditImages(subOrTarget);
        break;

      case 'security_headers':
      case 'headers':
        rep = await tools.security_headers.auditSecurityHeaders(subOrTarget);
        break;

      case 'sitemap_generator':
      case 'sitemap_gen':
        rep = await tools.sitemap_generator.createSitemap(subOrTarget, args._.slice(2), args.out);
        break;

      case 'llms_txt':
      case 'llms':
        rep = await tools.llms_txt.auditOrGenerateLlmsTxt(subOrTarget, args.title, args.summary);
        break;

      case 'readability':
        rep = await tools.readability.auditReadability(subOrTarget);
        break;

      case 'keywords':
        rep = await tools.keywords.auditKeywords(subOrTarget, args.keyword);
        break;

      case 'geo_aeo':
      case 'aeo':
      case 'geo':
        rep = await tools.geo_aeo.auditGeoAeo(subOrTarget);
        break;

      case 'discover':
      case 'discover_news':
      case 'news':
        rep = await tools.discover_news.auditDiscoverNews(subOrTarget);
        break;

      case 'ping':
        rep = await tools.ping.pingSearchEngines(subOrTarget, args.sitemap, args);
        break;

      case 'snippet_optimizer':
      case 'snippet':
        rep = await tools.snippet_optimizer.optimizeSnippetAndCTR(subOrTarget, args.title, args.desc);
        break;

      case 'low_hanging_fruits':
      case 'fruits':
        rep = await tools.low_hanging_fruits.findLowHangingFruits(subOrTarget, args);
        break;

      case 'information_gain':
      case 'info_gain':
        rep = await tools.information_gain.auditInformationGain(subOrTarget);
        break;

      case 'topic_cluster':
      case 'cluster':
        rep = await tools.topic_cluster.auditTopicCluster(subOrTarget, args.keyword);
        break;

      default:
        console.error(`Bilinmeyen komut: ${cmd}\n\n${USAGE}`);
        process.exit(2);
    }

    if (args.json) {
      process.exit(rep.printJson());
    } else {
      process.exit(rep.print({ verbose: args.verbose !== false }));
    }
  } catch (err) {
    console.error(`Hata: ${err.message}`);
    process.exit(1);
  }
}

main();
