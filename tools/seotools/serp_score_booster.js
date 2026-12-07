'use strict';

/**
 * serp_score_booster.js — Google SERP Ranking Score Calculator & Ranking Booster
 *
 * Bir sayfanın Google SERP'te ilk sayfaya ve ilk 3 sıraya çıkma potansiyelini
 * 100 üzerinden puanlar (SERP Score 0-100) ve puanı 85+ üzerine taşımak için
 * somut eksikleri raporlar.
 *
 * Puanlama Ağırlıkları (Toplam 100):
 *  1. Title CTR Magnet & Kanca (15 puan)
 *  2. Information Gain & Özgün Vaka/Veri (15 puan)
 *  3. Featured Snippet Bait & Tablo/Liste (15 puan)
 *  4. Heading Hiyerarşisi & Tek H1 (10 puan)
 *  5. Schema.org JSON-LD Zengin Sonuç (10 puan)
 *  6. İç Link Juice & Topic Cluster (10 puan)
 *  7. Görsel SEO & CLS Boyutları (10 puan)
 *  8. Temiz Canonical & HTTPS Güvenliği (10 puan)
 *  9. Anahtar Kelime Dengesi (%1 - %3) (5 puan)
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

async function calculateSerpScore(target, keyword = '') {
  const rep = createReport('serp-score-booster:ranking-potential', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  let totalScore = 0;
  const recommendations = [];

  // 1. Title CTR Magnet (15 Puan)
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';
  let titleScore = 0;
  if (title.length >= 35 && title.length <= 60) titleScore += 5;
  if (/[\[\(].*?[\]\)]/.test(title)) titleScore += 5; // [2026], (Rehber)
  if (/\b\d+\b/.test(title)) titleScore += 5; // Sayı
  totalScore += titleScore;
  if (titleScore < 15) recommendations.push('Başlığa sayı ve parantez kancası ekleyin (Örn: [2026 Güncel]).');

  // 2. Information Gain & Özgünlük (15 Puan)
  let infoScore = 0;
  if (/deneyimimiz|test ettik|vaka çalışması|ölçümledik/i.test(text)) infoScore += 8;
  if (/(%\d+|\d+ kat|verilere göre|istatistik)/i.test(text)) infoScore += 7;
  totalScore += infoScore;
  if (infoScore < 15) recommendations.push('Özgün vaka deneyimi ("test ettik") ve sayısal istatistik ekleyin.');

  // 3. Featured Snippet Bait & Yapı (15 Puan)
  let snippetScore = 0;
  if (/<table\b[^>]*>/i.test(html)) snippetScore += 8;
  if (/<ol\b[^>]*>/i.test(html)) snippetScore += 7;
  totalScore += snippetScore;
  if (snippetScore < 15) recommendations.push('Sayfaya karşılaştırma tablosu (<table>) veya sıralı liste (<ol>) ekleyin.');

  // 4. Heading Hiyerarşisi & Tek H1 (10 Puan)
  const h1Matches = html.match(/<h1\b[^>]*>/gi) || [];
  let headingScore = 0;
  if (h1Matches.length === 1) headingScore = 10;
  else if (h1Matches.length > 1) headingScore = 4;
  totalScore += headingScore;
  if (headingScore < 10) recommendations.push('Sayfada tam olarak 1 adet <h1> başlığı kullanın.');

  // 5. Schema.org JSON-LD (10 Puan)
  const hasSchema = /<script\b[^>]*type=["']application\/ld\+json["']/i.test(html);
  let schemaScore = hasSchema ? 10 : 0;
  totalScore += schemaScore;
  if (schemaScore === 0) recommendations.push('Schema.org JSON-LD yapılandırılmış veri ekleyin (FAQPage, Article, Organization).');

  // 6. İç Linkleme (10 Puan)
  const linkCount = (html.match(/<a\b[^>]*href=["'][^"']+["']/gi) || []).length;
  let linkScore = linkCount >= 5 ? 10 : linkCount >= 2 ? 5 : 0;
  totalScore += linkScore;
  if (linkScore < 10) recommendations.push('Sayfadan ilgili diğer alt/üst sayfalara en az 3-5 iç link verin.');

  // 7. Görsel Boyut ve Alt (10 Puan)
  const imgCount = (html.match(/<img\b[^>]*>/gi) || []).length;
  let imgScore = 10;
  if (imgCount > 0) {
    const missingAlt = (html.match(/<img\b(?![^>]*\balt=)[^>]*>/gi) || []).length;
    if (missingAlt > 0) imgScore -= 5;
    const missingDim = (html.match(/<img\b(?![^>]*\bwidth=)[^>]*>/gi) || []).length;
    if (missingDim > 0) imgScore -= 5;
  }
  totalScore += imgScore;
  if (imgScore < 10) recommendations.push('Tüm görsellere alt etiketi ve width/height tanımlayın.');

  // 8. Canonical & Güvenlik (10 Puan)
  const hasCanonical = /<link\b[^>]*rel=["']canonical["']/i.test(html);
  let canonScore = hasCanonical ? 10 : 0;
  totalScore += canonScore;
  if (canonScore === 0) recommendations.push('Kendi URL\'ini gösteren kanonik (self-referencing canonical) link ekleyin.');

  // 9. Kelime Yoğunluğu (5 Puan)
  let kwScore = 5;
  if (keyword) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const count = words.filter(w => w.includes(keyword.toLowerCase())).length;
    const density = (count / Math.max(words.length, 1)) * 100;
    if (density > 3.5 || density < 0.5) kwScore = 2;
  }
  totalScore += kwScore;

  rep.pass('SERP_SCORE', `Toplam SERP Sıralama Skoru: ${totalScore}/100`);

  if (totalScore >= 85) {
    rep.pass('RANKING_STATUS', '🏆 Mükemmel SERP Sıralama Potansiyeli! Sayfa ilk 3 sıra için hazır.');
  } else if (totalScore >= 65) {
    rep.warn('RANKING_STATUS', '⚠️ Orta Düzey SERP Potansiyeli. Sayfa 1. sayfa sınırında, optimizasyon gerekli.');
  } else {
    rep.fail('RANKING_STATUS', '❌ Düşük SERP Potansiyeli! Kritik sıralama sinyalleri eksik.');
  }

  if (recommendations.length > 0) {
    rep.pass('BOOSTER_REC_HEADER', 'Sıralama Puanını 90+\'a Yükseltme Reçetesi:');
    for (let i = 0; i < recommendations.length; i++) {
      rep.warn(`REC_${i + 1}`, ` ${i + 1}. ${recommendations[i]}`);
    }
  }

  return rep;
}

module.exports = { calculateSerpScore };

