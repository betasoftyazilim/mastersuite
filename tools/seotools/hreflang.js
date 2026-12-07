'use strict';

/**
 * hreflang.js — International SEO, Multi-Language & Regional Hreflang Tag Validator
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

async function auditHreflang(target) {
  const rep = createReport('hreflang:international-seo', target);
  const html = await fetchOrRead(target);

  const hreflangRegex = /<link\b[^>]*rel=["']alternate["'][^>]*hreflang=["']([^"']+)["'][^>]*href=["']([^"']+)["'][^>]*>/gi;
  const hreflangRegexReverse = /<link\b[^>]*hreflang=["']([^"']+)["'][^>]*href=["']([^"']+)["'][^>]*>/gi;

  const tags = [];
  let match;
  while ((match = hreflangRegex.exec(html)) !== null) {
    tags.push({ lang: match[1].toLowerCase(), href: match[2] });
  }
  if (tags.length === 0) {
    while ((match = hreflangRegexReverse.exec(html)) !== null) {
      tags.push({ lang: match[1].toLowerCase(), href: match[2] });
    }
  }

  if (tags.length === 0) {
    rep.info('HREFLANG_NONE', 'Sayfada hreflang alternate etiketi bulunamadı (Tek dilli site veya eksik etiket).');
    return rep;
  }

  rep.pass('HREFLANG_COUNT', `Toplam ${tags.length} adet hreflang etiketi tespit edildi.`);

  const hasXDefault = tags.some(t => t.lang === 'x-default');
  if (!hasXDefault) {
    rep.warn('HREFLANG_NO_XDEFAULT', 'x-default hreflang etiketi tanımlanmamış (Eşleşmeyen diller için geri dönüş URL önerilir).');
  } else {
    rep.pass('HREFLANG_XDEFAULT', 'x-default yedek hedef dili başarıyla tanımlanmış.');
  }

  // Dil kodu doğrulama (ISO 639-1)
  const langCodes = new Set(['tr', 'en', 'de', 'fr', 'es', 'it', 'ru', 'ar', 'zh', 'ja', 'pt', 'nl', 'x-default']);
  for (const t of tags) {
    const baseLang = t.lang.split('-')[0];
    if (!langCodes.has(baseLang)) {
      rep.warn('HREFLANG_INVALID_CODE', `Şüpheli dil/bölge kodu tespit edildi: '${t.lang}'`);
    }
    if (t.href.startsWith('http://')) {
      rep.fail('HREFLANG_INSECURE', `Hreflang hedefi güvensiz HTTP URL içeriyor: ${t.href}`);
    }
  }

  return rep;
}

module.exports = { auditHreflang };

