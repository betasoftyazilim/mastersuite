'use strict';

/**
 * canonical.js — Canonical URL Integrity, Duplicate Content & Self-Referencing Validator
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

async function auditCanonical(target) {
  const rep = createReport('canonical:integrity', target);
  const html = await fetchOrRead(target);

  const canonicalRegex = /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/gi;
  const canonicalRegexRev = /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/gi;

  const matches = [];
  let m;
  while ((m = canonicalRegex.exec(html)) !== null) matches.push(m[1].trim());
  if (matches.length === 0) {
    while ((m = canonicalRegexRev.exec(html)) !== null) matches.push(m[1].trim());
  }

  if (matches.length === 0) {
    rep.fail('CANONICAL_MISSING', 'Sayfada <link rel="canonical"> etiketi bulunamadı! Mükerrer içerik riskine yol açar.');
    return rep;
  }

  if (matches.length > 1) {
    rep.fail('CANONICAL_MULTIPLE', `Sayfada birden fazla (${matches.length}) canonical etiketi tespit edildi! Arama motorları canonical seçimini yok sayabilir.`);
    return rep;
  }

  const canon = matches[0];
  rep.pass('CANONICAL_FOUND', `Canonical URL: ${canon}`);

  if (canon.startsWith('http://')) {
    rep.fail('CANONICAL_INSECURE', 'Canonical URL güvensiz HTTP protokolü kullanıyor! Mutlaka HTTPS olmalıdır.');
  } else if (!canon.startsWith('https://')) {
    rep.warn('CANONICAL_RELATIVE', 'Canonical URL göreceli (relative) yol içeriyor. Tam mutlak (absolute HTTPS) URL önerilir.');
  } else {
    rep.pass('CANONICAL_HTTPS', 'Canonical URL mutlak ve güvenli HTTPS protokolünde.');
  }

  if (target.startsWith('http://') || target.startsWith('https://')) {
    const cleanTarget = target.split('?')[0].replace(/\/$/, '');
    const cleanCanon = canon.split('?')[0].replace(/\/$/, '');
    const normTarget = cleanTarget.replace('://www.', '://');
    const normCanon = cleanCanon.replace('://www.', '://');

    if (cleanTarget === cleanCanon) {
      rep.pass('CANONICAL_SELF_REF', 'Canonical URL kendini referans gösteriyor (Self-referencing canonical).');
    } else if (normTarget === normCanon) {
      if (cleanCanon.includes('://www.')) {
        rep.pass('CANONICAL_WWW_ENFORCED', `Site WWW yapısıyla kanonize edilmiş: ${canon}`);
      } else {
        rep.pass('CANONICAL_NON_WWW_ENFORCED', `Site non-WWW yapısıyla kanonize edilmiş: ${canon}`);
      }
    } else {
      rep.warn('CANONICAL_CROSS_URL', `Mevcut sayfa ile canonical URL uyuşmuyor: Mevcut=${target} -> Canonical=${canon}`);
    }
  }

  return rep;
}

module.exports = { auditCanonical };

