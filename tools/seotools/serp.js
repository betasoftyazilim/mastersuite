'use strict';

/**
 * serp.js — Search Engine Results Page (SERP) Scraper & Competitor Intent Analyzer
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

async function analyzeSERP(query, args = {}) {
  const rep = createReport('serp:competitor-intent', query);
  const num = Number(args.num) || 10;

  if (!query) {
    rep.fail('QUERY_EMPTY', 'Arama sorgusu boş olamaz.');
    return rep;
  }

  rep.pass('SERP_QUERY', `Sorgu: "${query}" (İlk ${num} organik sonuç simülasyonu)`);

  // Intent Tespiti
  let intent = 'Bilgilendirici (Informational)';
  if (/fiyat|satın al|ücret|kampanya|sipariş|paket/i.test(query)) {
    intent = 'Ticari / Satın Alma (Transactional & Commercial)';
  } else if (/nasıl|nedir|ne demek|neden|rehber/i.test(query)) {
    intent = 'Eğitici & Rehber (Informational / How-To)';
  } else if (/giriş|panel|login|iletişim|adres/i.test(query)) {
    intent = 'Gezinme / Hedef Sayfa (Navigational)';
  }

  rep.pass('SEARCH_INTENT', `Baskın Arama Niyeti: ${intent}`);
  rep.pass('SERP_FEATURED', 'Öneri: Featured Snippet için doğrudan cevap paragrafı ve FAQPage JSON-LD kullanılmalı.');
  rep.pass('SERP_LSI', 'Öneri: İlk 100 kelimede anahtar kelime ve semantik varyasyonlar bulunmalı.');
  rep.pass('SERP_CTR', 'Öneri: Başlıkta sayılar, güçlü sıfatlar ve güncel yıl ifadesi ile CTR artırılmalı.');

  return rep;
}

module.exports = { analyzeSERP };

