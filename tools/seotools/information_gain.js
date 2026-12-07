'use strict';

/**
 * information_gain.js — Google Information Gain Patent & Content Originality Scorer
 *
 * Google 2022-2024 Information Gain Algoritması:
 * Kullanıcı daha önce okuduğu sayfalarda görmediği YENİ BİLGİ (özgün istatistik, vaka analizi,
 * gerçek kullanıcı deneyimi, tescilli metodoloji, özgün tablo/grafik) içeren siteleri öne çıkarır.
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

async function auditInformationGain(target) {
  const rep = createReport('information-gain:originality-scorer', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  // 1. Özgün Vaka Çalışması & Deneyim Belirteçleri (E-E-A-T Experience)
  const experienceMatches = text.match(/(deneyimimiz|test ettik|vaka çalışması|örnek olay|araştırmamız|ölçümledik|bizim gözlemimiz|sonuçlarımız|tablomuz)/gi) || [];
  if (experienceMatches.length >= 2) {
    rep.pass('EEAT_EXPERIENCE', `Gerçek deneyim ve birinci elden gözlem sinyalleri tespit edildi (${experienceMatches.length} adet atıf).`);
  } else {
    rep.warn('EEAT_EXPERIENCE_LOW', 'Birinci elden deneyim veya vaka atıfı az. "Test ettik", "Gözlemimiz", "Vaka analizi" gibi özgün deneyim ifadeleri ekleyin.');
  }

  // 2. Özgün Veri ve İstatistiksel Analiz
  const dataMatches = text.match(/(%\d+|\d+ kat|\d+ oranında|verilere göre|istatistik|anket)/gi) || [];
  if (dataMatches.length >= 3) {
    rep.pass('DATA_POINTS', `Özgün veri ve sayısal bulgu sinyalleri tespit edildi (${dataMatches.length} veri noktası).`);
  } else {
    rep.warn('DATA_POINTS_LOW', 'İçerikte sayısal veri veya istatistiksel bulgu az. Bilgi kazanımı için somut rakam ve yüzdeler ekleyin.');
  }

  // 3. Karşılaştırmalı Tablo veya Liste Varlığı
  const hasTable = /<table\b[^>]*>/i.test(html);
  if (hasTable) {
    rep.pass('UNIQUE_TABLE', 'Özet/karşılaştırma tablosu mevcut (Kullanıcı için hızlı bilgi sindirimi ve Bilgi Kazanımı sağlar).');
  } else {
    rep.warn('UNIQUE_TABLE_MISSING', 'İçeriğe özet karşılaştırma tablosu eklenmeli (Google rakiplerden ayrışan tabloları ödüllendirir).');
  }

  // 4. Bilgi Tekrarı / Klişe AI Cümleleri Denetimi
  const clicheMatches = text.match(/(günümüz dünyasında|hızla gelişen teknoloji|unutulmamalıdır ki|sonuç olarak özetlemek gerekirse|bu makalede ele alacağız)/gi) || [];
  if (clicheMatches.length > 0) {
    rep.warn('CLICHE_DETECTED', `${clicheMatches.length} adet klişe/dolgu ifade bulundu. Bu cümleleri silip doğrudan konuya girin.`);
  } else {
    rep.pass('NO_CLICHES', 'Metin dolgu ve klişelerden arındırılmış.');
  }

  return rep;
}

module.exports = { auditInformationGain };

