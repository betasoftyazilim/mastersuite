'use strict';

/**
 * headings.js — Semantic Heading Hierarchy (H1-H6), Single H1 Mandate & Accessibility Check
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

async function auditHeadings(target) {
  const rep = createReport('headings:semantic-hierarchy', target);
  const html = await fetchOrRead(target);

  const headingRegex = /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const list = [];
  let m;
  while ((m = headingRegex.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const level = parseInt(tag[1], 10);
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    list.push({ tag, level, text });
  }

  const h1List = list.filter(h => h.level === 1);
  if (h1List.length === 0) {
    rep.fail('H1_MISSING', 'Sayfada hiç <h1> başlığı bulunamadı! Arama motorları için birincil başlık zorunludur.');
  } else if (h1List.length > 1) {
    rep.fail('H1_MULTIPLE', `Sayfada birden fazla (${h1List.length}) <h1> etiketi bulundu! Sayfa başına tek <h1> standardı ihlal edildi.`);
  } else {
    rep.pass('H1_SINGLE', `Tek H1 başarıyla doğrulandı: "${h1List[0].text.slice(0, 50)}"`);
  }

  // Boş başlık kontrolü
  const emptyHeadings = list.filter(h => !h.text);
  if (emptyHeadings.length > 0) {
    rep.warn('EMPTY_HEADINGS', `${emptyHeadings.length} adet başlık etiketi boş içerik taşıyor.`);
  } else {
    rep.pass('HEADINGS_TEXT_OK', 'Tüm başlıklar metin içeriyor.');
  }

  // Atlamalı hiyerarşi (örn. H1'den doğrudan H3'e geçiş)
  let prevLevel = 0;
  let skips = 0;
  for (const h of list) {
    if (prevLevel > 0 && h.level > prevLevel + 1) {
      skips++;
      rep.warn('HEADING_SKIP', `Başlık seviyesi atlaması tespit edildi: H${prevLevel} -> H${h.level} ("${h.text.slice(0, 30)}")`);
    }
    prevLevel = h.level;
  }

  if (skips === 0 && list.length > 0) {
    rep.pass('HIERARCHY_OK', 'Başlık hiyerarşisi atlamasız ve semantik olarak kusursuz.');
  }

  return rep;
}

module.exports = { auditHeadings };

