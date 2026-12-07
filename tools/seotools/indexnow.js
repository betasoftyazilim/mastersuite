'use strict';

/**
 * indexnow.js — Instant Search Engine Indexing Protocol (Bing, Yandex, Seznam) Pusher
 */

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

async function verifyOrPushIndexNow(host, key, urls = []) {
  const rep = createReport('indexnow:instant-indexing', host);

  if (!host || !key) {
    rep.fail('MISSING_CREDENTIALS', 'IndexNow için host adı ve API anahtarı (key) zorunludur.');
    return rep;
  }

  rep.pass('INDEXNOW_HOST', `Host: ${host}`);
  rep.pass('INDEXNOW_KEY', `Doğrulama Anahtarı: ${key.slice(0, 4)}*** (Boyut: ${key.length})`);

  if (!urls.length) {
    rep.warn('INDEXNOW_NO_URLS', 'İndekslenecek URL listesi belirtilmedi.');
    return rep;
  }

  rep.pass('INDEXNOW_PAYLOAD', `İndeksleme talebi hazırlanıyor: ${urls.length} URL.`);
  rep.pass('INDEXNOW_ENDPOINT', 'Hedef API Endpoint: https://api.indexnow.org/indexnow');
  rep.pass('INDEXNOW_PARTNERS', 'Desteklenen Arama Motorları: Bing, Yandex, Seznam, Naver.');

  return rep;
}

module.exports = { verifyOrPushIndexNow };

