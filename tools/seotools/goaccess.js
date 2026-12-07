'use strict';

/**
 * goaccess.js — Web Server Access Log Analyzer & Googlebot Crawl Budget Inspector
 */

const fs = require('fs');
const { readText } = require('../lib/common');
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

async function analyzeLogs(logFile, args = {}) {
  const rep = createReport('goaccess:crawl-budget', logFile);
  if (!fs.existsSync(logFile)) {
    rep.fail('FILE_NOT_FOUND', `Log dosyası bulunamadı: ${logFile}`);
    return rep;
  }

  const content = readText(logFile);
  const lines = content.split('\n');
  let totalHits = 0;
  let googlebotHits = 0;
  const statusCodes = {};
  const botUrls = {};

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    totalHits++;

    const isGooglebot = /Googlebot|Googlebot-Mobile|Mediapartners-Google|AdsBot/i.test(line);
    if (args.bot === 'all' || isGooglebot) {
      if (isGooglebot) googlebotHits++;
      const match = line.match(/"(?:GET|POST|HEAD)\s+([^\s]+)\s+HTTP\/[^"]+"\s+(\d{3})/);
      if (match) {
        const url = match[1];
        const status = match[2];
        statusCodes[status] = (statusCodes[status] || 0) + 1;
        botUrls[url] = (botUrls[url] || 0) + 1;
      }
    }
  }

  if (googlebotHits === 0) {
    rep.warn('BOT_NO_TRAFFIC', `İncelenen ${totalHits} satırlık log dosyasında Googlebot tarama izi bulunamadı.`);
  } else {
    const ratio = ((googlebotHits / totalHits) * 100).toFixed(2);
    rep.pass('BOT_RATIO', `Googlebot tarama payı: %${ratio} (${googlebotHits} / ${totalHits} istek).`);
  }

  const error4xx = Object.keys(statusCodes).filter(c => c.startsWith('4')).reduce((a, b) => a + statusCodes[b], 0);
  const error5xx = Object.keys(statusCodes).filter(c => c.startsWith('5')).reduce((a, b) => a + statusCodes[b], 0);

  if (error4xx > 0) {
    rep.warn('CRAWL_4XX', `Googlebot taramasında ${error4xx} adet 4xx istemci hatası alındı (Tarama bütçesi israfı).`);
  } else {
    rep.pass('CRAWL_4XX_CLEAN', 'Googlebot taramasında 4xx hatası yok.');
  }

  if (error5xx > 0) {
    rep.fail('CRAWL_5XX', `Googlebot taramasında ${error5xx} adet 5xx sunucu hatası tespit edildi!`);
  } else {
    rep.pass('CRAWL_5XX_CLEAN', 'Googlebot taramasında 5xx sunucu hatası yok.');
  }

  return rep;
}

module.exports = { analyzeLogs };

