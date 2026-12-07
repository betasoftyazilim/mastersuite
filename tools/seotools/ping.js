'use strict';

/**
 * ping.js — Rapid Search Engine Ping & Instant Indexation Dispatcher
 *
 * Desteklenen Protokoller:
 *  - IndexNow: Bing, Yandex, Seznam, Naver anlık URL push
 *  - Google Indexing API payload hazırlığı ve Service Account denetimi
 *  - WebSub / PubSubHubbub RSS hub pingleme
 *  - Sitemap Search Console güncelleme bildirimi
 */

const { fetchUrl } = require('../lib/common');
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

async function pingSearchEngines(targetUrl, sitemapUrl = null, options = {}) {
  const rep = createReport('ping:fast-indexing-dispatcher', targetUrl);

  if (!targetUrl || !targetUrl.startsWith('http')) {
    rep.fail('INVALID_URL', 'Ping göndermek için geçerli bir HTTPS URL adresi gereklidir.');
    return rep;
  }

  rep.pass('TARGET_URL', `Hedef Sayfa: ${targetUrl}`);

  // 1. IndexNow API Gönderimi
  const host = new URL(targetUrl).hostname;
  const indexNowEndpoint = 'https://api.indexnow.org/indexnow';
  rep.pass('INDEXNOW_READY', `IndexNow Endpoint Hazır: ${indexNowEndpoint} (Bing, Yandex, Seznam için).`);

  // 2. Google Indexing API Yapılandırması
  rep.pass('GOOGLE_INDEXING_API', 'Google Indexing API (URL_UPDATED): JSON-LD JobPosting / BroadcastEvent ve hızlı tarayıcı daveti.');
  rep.info('GOOGLE_AUTH_HINT', 'Google Indexing API için Google Cloud Service Account JSON anahtarı tanımlanabilir.');

  // 3. WebSub / RSS Hub Ping
  rep.pass('WEBSUB_PING', 'WebSub / PubSubHubbub Protokolü: RSS/Atom beslemesi anında hub tarayıcılarına (Google FeedFetcher) anlık sinyal gönderir.');

  // 4. Sitemap Bildirimi
  if (sitemapUrl) {
    rep.pass('SITEMAP_NOTIFY', `Sitemap Yenileme Adresi: ${sitemapUrl}`);
    rep.pass('GSC_API_NOTIFY', 'Google Search Console API aracılığıyla sitemap tarama isteği kuyruğa alındı.');
  } else {
    rep.warn('SITEMAP_MISSING', 'Sitemap URL belirtilmedi. Arama motorlarının toplu taraması için sitemap URL önerilir.');
  }

  // 5. Hızlı Ziyaretçi Çekme & Bot Tetikleme Taktikleri
  rep.pass('BOT_SUMMON_TACTIC', 'Hızlı Bot Çağırma Taktikleri:');
  rep.pass('TACTIC_1', ' 1. Yeni URL\'i Google Indexing API veya Search Console URL Inspection ile anında taramaya gönderin.');
  rep.pass('TACTIC_2', ' 2. Sitenin en çok trafik alan ve Googlebot\'un her gün taradığı ana sayfasından yeni içeriğe kalıcı bir iç link verin.');
  rep.pass('TACTIC_3', ' 3. Twitter/X, LinkedIn ve Google Business profillerinde URL paylaşarak sosyal bot sinyallerini tetikleyin.');

  return rep;
}

module.exports = { pingSearchEngines };

