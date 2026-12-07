'use strict';

/**
 * entity_graph.js — Google Knowledge Graph & Entity-Based Semantic SEO Validator
 *
 * Google Varlık Tabanlı Sıralama:
 * Google artık sayfaları sadece anahtar kelime eşleşmesiyle değil, dünyadaki "Varlıklar" (Entities:
 * Markalar, İnsanlar, Mekanlar, Ürünler) arasındaki ilişkiler (Triples) ile anlar.
 * `sameAs` referansları ile Wikidata / Wikipedia bağlantıları kuran sayfalar güvenilirlik kazanır.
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

async function auditEntityGraph(target) {
  const rep = createReport('entity-graph:knowledge-graph-seo', target);
  const html = await fetchOrRead(target);

  const jsonLdBlocks = [];
  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      jsonLdBlocks.push(JSON.parse(match[1].trim()));
    } catch {}
  }

  if (jsonLdBlocks.length === 0) {
    rep.fail('NO_ENTITY_SCHEMA', 'JSON-LD bulunamadı! Varlık tanımlaması (Entity definition) yapılamıyor.');
    return rep;
  }

  let hasSameAs = false;
  let sameAsCount = 0;
  let entityTypes = [];

  function traverse(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (obj['@type']) entityTypes.push(obj['@type']);
    if (obj.sameAs) {
      hasSameAs = true;
      if (Array.isArray(obj.sameAs)) sameAsCount += obj.sameAs.length;
      else sameAsCount++;
    }
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === 'object') traverse(obj[k]);
    }
  }

  jsonLdBlocks.forEach(traverse);

  rep.pass('ENTITIES_DETECTED', `Tespit Edilen Varlık Tipleri: ${[...new Set(entityTypes)].join(', ')}`);

  if (hasSameAs) {
    rep.pass('SAME_AS_CONNECTIONS', `Bilgi Grafiği Otoritesi: ${sameAsCount} adet 'sameAs' dış varlık doğrulaması mevcut (Wikidata/Sosyal/Resmi kaynaklar).`);
  } else {
    rep.warn('SAME_AS_MISSING', 'Organization veya Person şemalarında "sameAs" dizisi eksik. Wikidata, Wikipedia veya doğrulanmış sosyal medya profilleri bağlayın.');
  }

  // Brand / Publisher Kontrolü
  const hasBrandOrPublisher = entityTypes.some(t => /Organization|Brand|Corporation|LocalBusiness/i.test(t));
  if (hasBrandOrPublisher) {
    rep.pass('BRAND_ENTITY_OK', 'Marka/Yayımcı varlığı (Brand/Organization) başarıyla ilişkilendirilmiş.');
  } else {
    rep.warn('BRAND_ENTITY_MISSING', 'Google Bilgi Grafiği (Knowledge Panel) için birincil Organization/Brand varlığı şemada eksik.');
  }

  return rep;
}

module.exports = { auditEntityGraph };

