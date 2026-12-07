'use strict';

/**
 * snippet_optimizer.js — Position Zero (Featured Snippet Bait) & CTR Magnet Optimizer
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

async function optimizeSnippetAndCTR(target, title = '', desc = '') {
  const rep = createReport('snippet-optimizer:ctr-magnets', target);
  let html = '';
  if (target && (target.startsWith('http') || fs.existsSync(target))) {
    html = await fetchOrRead(target);
  }

  // 1. CTR Kancaları (Title Hooks) Analizi
  const currentTitle = title || (html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  rep.pass('TITLE_INSPECTED', `İncelenen Başlık: "${currentTitle}"`);

  const hasBracketHook = /[\[\(].*?[\]\)]/.test(currentTitle); // [2026], (Rehber) vb.
  const hasNumber = /\b\d+\b/.test(currentTitle); // Sayı kullanımı
  const hasPowerWord = /nasıl|adımda|en iyi|ücretsiz|rehberi|güncel|taktik|yöntem|uzman/i.test(currentTitle);

  if (hasBracketHook) {
    rep.pass('CTR_BRACKET_HOOK', 'Başlıkta parantez kancası mevcut [Örn: [2026], (Rehber)]. CTR\'ı ortalama %38 artırır.');
  } else {
    rep.warn('CTR_BRACKET_HOOK_MISSING', 'Başlıkta parantez kancası yok. Örnek: "SEO Rehberi [2026 Güncel]" veya "(Adım Adım)".');
  }

  if (hasNumber) {
    rep.pass('CTR_NUMBER_MAGNET', 'Başlıkta sayı/rakam kullanımı tespit edildi (Tıklama mıknatısı).');
  } else {
    rep.warn('CTR_NUMBER_MISSING', 'Başlıkta sayı yok. "10 İpucu", "5 Adımda" veya "2026" gibi rakamlar CTR\'ı yükseltir.');
  }

  if (hasPowerWord) {
    rep.pass('CTR_POWER_WORDS', 'Başlıkta güçlü harekete geçirici kelimeler tespit edildi.');
  } else {
    rep.warn('CTR_POWER_WORDS_LOW', 'Daha yüksek tıklama için güçlü tetikleyici kelimeler ekleyin (Örn: En İyi, Hızlı, Kanıtlanmış).');
  }

  // 2. Featured Snippet Bait (Pozisyon Sıfır) Denetimi
  if (html) {
    const hasOrderedList = /<ol\b[^>]*>/i.test(html);
    const hasTable = /<table\b[^>]*>/i.test(html);
    const hasDefList = /<dl\b[^>]*>/i.test(html);

    if (hasOrderedList || hasTable || hasDefList) {
      rep.pass('SNIPPET_STRUCTURE', 'Sayfada Tablo veya Sıralı Liste (<ol>/<table>) tespit edildi (Liste/Tablo snippet şansı yüksek).');
    } else {
      rep.warn('SNIPPET_STRUCTURE_MISSING', 'Google featured snippet için adım adım listeler (<ol>) veya karşılaştırma tabloları (<table>) eklenmeli.');
    }

    // 40-58 kelimelik doğrudan cevap paragrafı kontrolü
    const text = stripBoilerplate(html);
    const paragraphs = text.split('\n').map(p => p.trim()).filter(p => p.length >= 180 && p.length <= 320);

    if (paragraphs.length > 0) {
      rep.pass('SNIPPET_ANSWER_BOX', `Featured Snippet için uygun (${paragraphs.length} adet) 40-55 kelimelik net özet paragraf bulundu.`);
    } else {
      rep.warn('SNIPPET_ANSWER_BOX_MISSING', 'H2 başlığının hemen altına "X nedir?" sorusunu doğrudan 40-50 kelimede yanıtlayan Snippet Bait paragrafı ekleyin.');
    }
  }

  return rep;
}

module.exports = { optimizeSnippetAndCTR };

