'use strict';

/**
 * geo_aeo.js — Generative Engine (GEO) & Answer Engine Optimization (AEO) Auditor
 */

const fs = require('fs');
const { fetchUrl, readText } = require('../lib/common');
const { makeReport } = require('../lib/report');
const { stripBoilerplate } = require('./trafilatura');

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

async function auditGeoAeo(target) {
  const rep = createReport('geo-aeo:ai-engine-optimization', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  // 1. Doğrudan Cevap Paragrafları (AEO Direct Answers)
  const paragraphs = text.split('\n').map(p => p.trim()).filter(p => p.length > 40 && p.length < 250);
  if (paragraphs.length >= 2) {
    rep.pass('AEO_SNIPPETS', `Yapay zeka alıntıları için uygun ${paragraphs.length} adet doğrudan cevap paragrafı bulundu.`);
  } else {
    rep.warn('AEO_SNIPPETS_LOW', 'Doğrudan cevap ve özet formatında (40-60 kelimelik) net tanımlayıcı paragraflar eksik.');
  }

  // 2. Soru-Cevap & SSS Yapısı
  const hasFaqSchema = /FAQPage/i.test(html);
  const questionMatches = text.match(/(\?|nasıl|nedir|ne kadar|kimdir|nerede)/gi) || [];

  if (hasFaqSchema) {
    rep.pass('AEO_FAQ_SCHEMA', 'FAQPage Schema.org yapılandırılmış verisi mevcut (SearchGPT/Perplexity alıntı şansı yüksek).');
  } else if (questionMatches.length >= 3) {
    rep.warn('AEO_FAQ_SCHEMA_MISSING', 'Metinde soru-cevap kalıpları var fakat FAQPage JSON-LD şeması tanımlanmamış.');
  }

  // 3. Bilgi Grafiği Varlıkları (Entity Triples)
  const hasOrganization = /"Organization"|"LocalBusiness"/i.test(html);
  const hasAuthor = /"author"|"Person"/i.test(html);

  if (hasOrganization) {
    rep.pass('GEO_ENTITY_ORG', 'Organization / LocalBusiness varlık verisi tanımlı.');
  } else {
    rep.warn('GEO_ENTITY_ORG_MISSING', 'Google Bilgi Grafiği (Knowledge Graph) için Organization şeması eksik.');
  }

  if (hasAuthor) {
    rep.pass('GEO_EEAT_AUTHOR', 'E-E-A-T için Yazar (Person) varlık atıfı mevcut.');
  } else {
    rep.info('GEO_EEAT_AUTHOR_INFO', 'İçerik güvenilirliği için Person/Author bilgisi eklenebilir.');
  }

  return rep;
}

module.exports = { auditGeoAeo };

