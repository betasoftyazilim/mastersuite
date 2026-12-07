'use strict';

/**
 * dwell_time_optimizer.js — Dwell Time (Sitede Kalma Süresi) & Pogo-Sticking Önleyici
 *
 * Google NavBoost & RankBrain Sinyalleri:
 * Kullanıcı Google'dan geldikten sonra sayfada 2-3 dakikadan fazla kalırsa sayfa yükselir.
 * Eğer 5 saniyede geri dönerse (Pogo-Sticking), Google bu sayfanın arama niyetini
 * karşılamadığını düşünür ve sıralamasını düşürür.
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

async function auditDwellTime(target) {
  const rep = createReport('dwell-time-optimizer:navboost-signals', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  // 1. İlk Ekran (Above-the-Fold) Kancası
  const first100Words = text.split(/\s+/).slice(0, 100).join(' ');
  const hasEarlyHook = /(bu rehberde|öğreneceksiniz|adımda|özetle|hızlı cevap|içindekiler)/i.test(first100Words);
  if (hasEarlyHook) {
    rep.pass('ABOVE_FOLD_HOOK', 'İlk ekranda doğrudan kullanıcıyı tutan kanca veya içindekiler tablosu mevcut.');
  } else {
    rep.warn('ABOVE_FOLD_HOOK_MISSING', 'İlk 100 kelimede kullanıcıyı tutacak net bir vaat veya İçindekiler Tablosu (TOC) eksik (Pogo-sticking riski).');
  }

  // 2. İnteraktif Öğeler (Hesaplayıcı, Tablo, Video, Accordion)
  const hasInteractive = /<table|<video|<iframe|<details|<form/i.test(html);
  if (hasInteractive) {
    rep.pass('INTERACTIVE_ELEMENTS', 'Sayfada kullanıcı etkileşimini artıran tablo/video/form/akordeon öğeleri bulundu (Sitede kalma süresini uzatır).');
  } else {
    rep.warn('INTERACTIVE_ELEMENTS_MISSING', 'Sayfa tamamen düz metin. Kullanıcıyı sayfada tutmak için interaktif bir tablo, hesaplayıcı veya video gömün.');
  }

  // 3. İçerik Derinliği ve Tahmini Tüketim Süresi
  const words = text.split(/\s+/).filter(Boolean);
  const estimatedReadMinutes = (words.length / 200).toFixed(1);
  rep.pass('ESTIMATED_DWELL_POTENTIAL', `İçerik Uzunluğu: ${words.length} kelime (Tahmini ortalama tüketim süresi: ~${estimatedReadMinutes} dakika).`);

  if (words.length < 400) {
    rep.warn('THIN_DWELL_RISK', 'İçerik çok kısa (< 400 kelime). Kullanıcı sayfayı 15 saniyede terk edebilir.');
  } else {
    rep.pass('DWELL_DEPTH_OK', 'İçerik derinliği 2+ dakikalık dwell time sağlamak için yeterli.');
  }

  // 4. Paragraf Nefes Alma Alanı (UX Skimability)
  const pTags = html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/gi) || [];
  let longParagraphs = 0;
  for (const p of pTags) {
    const pWordCount = p.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;
    if (pWordCount > 80) longParagraphs++;
  }

  if (longParagraphs > 2) {
    rep.warn('PARAGRAPH_TOO_LONG', `${longParagraphs} adet 80+ kelimelik devasa metin bloğu tespit edildi (Mobilde okumayı zorlaştırır, çıkış oranını artırır).`);
  } else {
    rep.pass('PARAGRAPH_FLOW_OK', 'Paragraflar okunabilir ve dengeli uzunlukta bölünmüş.');
  }

  return rep;
}

module.exports = { auditDwellTime };

