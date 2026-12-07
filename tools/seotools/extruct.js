'use strict';

/**
 * extruct.js — Schema.org JSON-LD, Microdata, OpenGraph & Twitter Cards AST Extractor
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

async function extractMetadata(target) {
  const rep = createReport('extruct:schema-ast', target);
  const html = await fetchOrRead(target);

  // 1. JSON-LD Ayıklama
  const jsonLdBlocks = [];
  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      jsonLdBlocks.push(JSON.parse(match[1].trim()));
    } catch (e) {
      rep.fail('JSONLD_SYNTAX', `JSON-LD sözdizimi geçersiz: ${e.message}`);
    }
  }

  // 2. OpenGraph Ayıklama
  const ogTags = {};
  const ogRegex = /<meta\b[^>]*property=["'](og:[^"']+)["'][^>]*content=["']([^"']*)["'][^>]*>/gi;
  while ((match = ogRegex.exec(html)) !== null) {
    ogTags[match[1]] = match[2];
  }

  // 3. Twitter Card
  const twitterTags = {};
  const twRegex = /<meta\b[^>]*name=["'](twitter:[^"']+)["'][^>]*content=["']([^"']*)["'][^>]*>/gi;
  while ((match = twRegex.exec(html)) !== null) {
    twitterTags[match[1]] = match[2];
  }

  const hasMicrodata = /itemscope|itemtype/i.test(html);

  if (jsonLdBlocks.length === 0 && !hasMicrodata) {
    rep.warn('STRUCTURED_DATA_MISSING', 'Sayfada yapılandırılmış veri (JSON-LD veya Microdata) bulunamadı.');
  } else {
    rep.pass('JSONLD_FOUND', `${jsonLdBlocks.length} adet Schema.org JSON-LD bloğu başarıyla ayrıştırıldı.`);
    for (const b of jsonLdBlocks) {
      const type = b['@type'] || (b['@graph'] ? '@graph' : 'Bilinmeyen');
      rep.pass('SCHEMA_TYPE', `Tanımlı Şema Tipi: ${type}`);
    }
  }

  if (!ogTags['og:title'] || !ogTags['og:image']) {
    rep.warn('OG_INCOMPLETE', 'Eksik OpenGraph etiketleri: og:title ve og:image zorunludur.');
  } else {
    rep.pass('OG_COMPLETE', 'Temel OpenGraph etiketleri (og:title, og:image) eksiksiz.');
  }

  if (twitterTags['twitter:card']) {
    rep.pass('TWITTER_CARD', `Twitter Card tipi: ${twitterTags['twitter:card']}`);
  }

  return rep;
}

module.exports = { extractMetadata };

