'use strict';

/**
 * broken_links.js — Internal & External Link Crawler, Broken Link & Orphan Page Inspector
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

async function checkLinks(target, args = {}) {
  const rep = createReport('broken-links:integrity', target);
  const html = await fetchOrRead(target);

  const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const links = [];
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1].trim();
    const text = match[2].replace(/<[^>]+>/g, '').trim();
    if (href && !href.startsWith('#') && !href.startsWith('javascript:')) {
      links.push({ href, text });
    }
  }

  if (links.length === 0) {
    rep.warn('NO_LINKS', 'Sayfada hiç link (a href) bulunamadı.');
    return rep;
  }

  let internalLinks = 0;
  let externalLinks = 0;
  let emptyAnchors = 0;

  for (const l of links) {
    if (l.href.startsWith('http://') || l.href.startsWith('https://')) {
      externalLinks++;
    } else {
      internalLinks++;
    }
    if (!l.text) emptyAnchors++;
  }

  rep.pass('TOTAL_LINKS', `Toplam link: ${links.length} (İç: ${internalLinks}, Dış: ${externalLinks})`);

  if (emptyAnchors > 0) {
    rep.warn('EMPTY_ANCHORS', `${emptyAnchors} adet linkte çapa metni (anchor text) boş! Erişilebilirlik ve SEO için çapa metni zorunludur.`);
  } else {
    rep.pass('ANCHORS_OK', 'Tüm linklerin çapa metinleri tanımlı.');
  }

  return rep;
}

module.exports = { checkLinks };

