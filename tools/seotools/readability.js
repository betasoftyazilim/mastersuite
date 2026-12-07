'use strict';

/**
 * readability.js — Text Readability, Sentence Complexity & UX Engagement Score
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

function countSyllablesTr(word) {
  // Türkçe için sesli harf sayısı hece sayısına eşittir
  const vowels = word.match(/[aeıioöuüAEIİOÖUÜ]/g);
  return vowels ? vowels.length : 1;
}

async function auditReadability(target) {
  const rep = createReport('readability:content-ux', target);
  const raw = await fetchOrRead(target);
  const text = stripBoilerplate(raw);

  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 3);
  const words = text.split(/\s+/).filter(w => w.length > 0);

  if (words.length < 50) {
    rep.warn('READABILITY_TOO_SHORT', `Metin okunabilirlik analizi için çok kısa (${words.length} kelime).`);
    return rep;
  }

  const avgSentenceLength = words.length / Math.max(sentences.length, 1);
  let totalSyllables = 0;
  for (const w of words) totalSyllables += countSyllablesTr(w);
  const avgSyllablesPerWord = totalSyllables / words.length;

  // Ateşman / Flesch benzeri Türkçe Okunabilirlik Skoru
  // Skor = 198.825 - (40.175 * hece/kelime) - (2.610 * kelime/cümle)
  const score = Math.round(198.825 - (40.175 * avgSyllablesPerWord) - (2.610 * avgSentenceLength));

  rep.pass('READABILITY_METRICS', `Cümle sayısı: ${sentences.length}, Ortalama cümle uzunluğu: ${avgSentenceLength.toFixed(1)} kelime`);

  if (score >= 70) {
    rep.pass('READABILITY_SCORE', `Okunabilirlik Derecesi: Çok Kolay / Akıcı (${score}/100)`);
  } else if (score >= 50) {
    rep.pass('READABILITY_SCORE', `Okunabilirlik Derecesi: Dengeli / Standart (${score}/100)`);
  } else {
    rep.warn('READABILITY_COMPLEX', `Metin ağır ve karmaşık (${score}/100). Cümleler kısaltılmalı ve anlaşılır hale getirilmelidir.`);
  }

  return rep;
}

module.exports = { auditReadability };

