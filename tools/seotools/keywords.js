'use strict';

/**
 * keywords.js — N-Gram Keyword Density, Over-Optimization & Cannibalization Inspector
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

async function auditKeywords(target, keyword = '') {
  const rep = createReport('keywords:density-analyzer', target);
  const raw = await fetchOrRead(target);
  const text = stripBoilerplate(raw);

  const words = text.toLowerCase().replace(/[^a-z0-9ğüşıöç\s]/gi, '').split(/\s+/).filter(w => w.length > 2);
  const total = words.length;

  if (total === 0) {
    rep.warn('KEYWORDS_EMPTY', 'İncelenecek metin bulunamadı.');
    return rep;
  }

  rep.pass('WORDS_COUNT', `Analiz edilen toplam kelime sayısı: ${total}`);

  // Hedef kelime sorgusu varsa
  if (keyword) {
    const cleanKw = keyword.toLowerCase().trim();
    let count = 0;
    for (const w of words) if (w === cleanKw) count++;

    const density = ((count / total) * 100).toFixed(2);
    rep.pass('TARGET_KW', `Hedef Kelime: "${cleanKw}" (Adet: ${count}, Yoğunluk: %${density})`);

    if (density > 3.5) {
      rep.fail('KEYWORD_STUFFING', `Aşırı anahtar kelime kullanımı tespit edildi (%${density} > %3.5). Google ceza riski taşır.`);
    } else if (density < 0.5) {
      rep.warn('KEYWORD_LOW', `Hedef kelime yoğunluğu düşük (%${density}). %1.0 - %2.5 arası idealdir.`);
    } else {
      rep.pass('KEYWORD_DENSITY_OK', 'Anahtar kelime yoğunluğu ideal oranda (%1 - %3).');
    }
  }

  // 2-gram (iki kelimelik tamlamalar)
  const bigrams = {};
  for (let i = 0; i < words.length - 1; i++) {
    const phrase = `${words[i]} ${words[i + 1]}`;
    bigrams[phrase] = (bigrams[phrase] || 0) + 1;
  }

  const topBigrams = Object.entries(bigrams).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (topBigrams.length > 0) {
    const list = topBigrams.map(([p, c]) => `"${p}" (${c} kez)`).join(', ');
    rep.pass('TOP_BIGRAMS', `En Sık Geçen 2'li Tamlamalar: ${list}`);
  }

  return rep;
}

module.exports = { auditKeywords };

