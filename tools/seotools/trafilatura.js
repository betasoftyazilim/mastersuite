'use strict';

/**
 * trafilatura.js — Main Text Extraction, Boilerplate Stripping & Content SEO Metrics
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

function stripBoilerplate(html) {
  // Script, style, nav, footer, header temizliği
  let clean = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, '')
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, '')
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, '')
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '');

  // HTML etiketlerini kaldır ve metni normalize et
  return clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function analyzeContent(target, args = {}) {
  const rep = createReport('trafilatura:content-extraction', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  const words = text.split(/\s+/).filter(w => w.length > 1);
  const wordCount = words.length;
  const readingTimeMin = Math.ceil(wordCount / 200);

  if (wordCount < 300) {
    rep.warn('CONTENT_THIN', `İçerik zayıf (${wordCount} kelime). Google SEO için minimum 300-500 kelime önerilir.`);
  } else {
    rep.pass('WORD_COUNT', `Ana içerik kelime sayısı: ${wordCount} kelime (~${readingTimeMin} dk okuma).`);
  }

  // Kelime frekans analizi (Top 5 kelime)
  const freq = {};
  const stopWords = new Set(['ve', 'veya', 'ile', 'bir', 'bu', 'da', 'de', 'için', 'çok', 'en', 'daha', 'gibi', 'olan', 'kadar']);
  for (const w of words) {
    const cleanWord = w.toLowerCase().replace(/[^a-z0-9ğüşıöç]/gi, '');
    if (cleanWord.length > 3 && !stopWords.has(cleanWord)) {
      freq[cleanWord] = (freq[cleanWord] || 0) + 1;
    }
  }

  const sortedKeywords = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (sortedKeywords.length > 0) {
    const list = sortedKeywords.map(([k, c]) => `${k} (%${((c / wordCount) * 100).toFixed(1)})`).join(', ');
    rep.pass('TOP_KEYWORDS', `Baskın Anahtar Kelimeler: ${list}`);
  }

  return rep;
}

module.exports = { analyzeContent, stripBoilerplate };

