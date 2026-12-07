'use strict';

/**
 * topic_cluster.js — Topic Cluster Architecture & Internal Link Juice Maximizer
 *
 * Pillar Page (Ana Otorite) <---> Cluster Pages (Alt Niş Konular)
 * Doğru iç linkleme ile Google'a konu otoritesi (Topical Authority) kanıtlar.
 */

const fs = require('fs');
const { fetchUrl, readText } = require('../lib/common');
const { makeReport } = require('../lib/report');

function createReport(title, target) {
  const inner = makeReport(title + (target ? ` — ${target}` : ''));
  return {
    pass: (id, msg) => msg !== undefined ? inner.pass(id, msg) : inner.pass('KONTROL', id),
    warn: (id, msg) => msg !== undefined ? inner.warn(id, msg) : inner.warn('UYARI', id),
    fail: (id, msg) => msg !== undefined ? inner.fail(id, msg) : inner.fail('HATA', id),
    info: (id, msg) => msg !== undefined ? inner.info(id, msg) : inner.info('BILGI', id),
    print: (opts) => inner.print(opts),
    printJson: () => inner.printJson(),
    toText: (opts) => inner.toText(opts),
    toJson: () => inner.toJson()
  };
}

async function fetchOrRead(target) {
  if (target.startsWith('http://') || target.startsWith('https://')) {
    const res = await fetchUrl(target, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}: ${target} alınamadı.`);
    return res.body;
  }
  if (!fs.existsSync(target)) throw new Error(`Dosya bulunamadı: ${target}`);
  return readText(target);
}

async function auditTopicCluster(target, pillarKeyword = '') {
  const rep = createReport('topic-cluster:topical-authority', target);
  const html = await fetchOrRead(target);

  const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const internalLinks = [];
  let m;

  while ((m = linkRegex.exec(html)) !== null) {
    const href = m[1].trim();
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('#') && !href.startsWith('mailto:') && !href.startsWith('tel:')) {
      internalLinks.push({ href, text });
    }
  }

  rep.pass('INTERNAL_LINK_COUNT', `Sayfadaki iç bağlantı (internal link) sayısı: ${internalLinks.length}`);

  if (internalLinks.length < 3) {
    rep.warn('INTERNAL_LINKS_TOO_FEW', 'Sayfada çok az iç link var (< 3). Topic Cluster otoritesini dağıtmak için ilgili alt ve üst sayfalara en az 3-5 iç link verin.');
  } else {
    rep.pass('INTERNAL_LINKS_HEALTHY', 'İç bağlantı sayısı Topic Cluster yapısını desteklemek için yeterli.');
  }

  // Pillar Keyword ile bağlantılı çapa metin kontrolü
  if (pillarKeyword) {
    const matchingAnchors = internalLinks.filter(l => l.text.toLowerCase().includes(pillarKeyword.toLowerCase()));
    if (matchingAnchors.length > 0) {
      rep.pass('PILLAR_ANCHOR_FOUND', `Pillar konusuyla ("${pillarKeyword}") eşleşen ${matchingAnchors.length} adet çapa metinli iç link bulundu.`);
    } else {
      rep.warn('PILLAR_ANCHOR_MISSING', `Pillar konusuna ("${pillarKeyword}") doğrudan işaret eden zengin çapa metinli iç link tespit edilemedi.`);
    }
  }

  // Tıklama derinliği kuralı (Crawl Depth)
  rep.pass('CRAWL_DEPTH_RULE', 'Crawl Depth Kuralı: Önemli hiçbir içerik ana sayfadan 3 tıklamadan daha derinde olmamalıdır (Depth <= 3).');
  rep.pass('HUB_SPOKE_RULE', 'Hub-and-Spoke Kuralı: Alt sayfalar mutlaka ana sütun sayfaya, ana sütun sayfa da ilgili alt kümelere çift yönlü bağ kurmalıdır.');

  return rep;
}

module.exports = { auditTopicCluster };

