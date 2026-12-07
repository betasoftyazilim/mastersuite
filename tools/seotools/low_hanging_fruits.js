'use strict';

/**
 * low_hanging_fruits.js — GSC Low-Hanging Fruit Opportunities & Quick Traffic Booster
 *
 * Hedef: Google Search Console'da 8 - 20. sıralarda bulunan (2. sayfa başı veya 1. sayfa sonu)
 * yüksek gösterimli sayfaları tespit edip, minimum çabayla ilk 3 sıraya taşıyarak organik trafiği katlamak.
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

async function findLowHangingFruits(dataPath, options = {}) {
  const rep = createReport('low-hanging-fruits:traffic-booster', dataPath || 'gsc-data');

  if (dataPath && fs.existsSync(dataPath)) {
    try {
      const data = JSON.parse(readText(dataPath));
      const rows = Array.isArray(data) ? data : data.rows || [];
      const opportunities = [];

      for (const row of rows) {
        const query = row.query || row.keys?.[0] || 'Bilinmeyen';
        const position = row.position || 0;
        const impressions = row.impressions || 0;
        const clicks = row.clicks || 0;

        // 8.0 ile 20.0 pozisyon arasındaki kelimeler
        if (position >= 7.5 && position <= 20.0 && impressions >= 50) {
          opportunities.push({ query, position, impressions, clicks });
        }
      }

      if (opportunities.length > 0) {
        rep.pass('OPPORTUNITIES_FOUND', `${opportunities.length} adet ilk 3'e taşınmaya hazır fırsat kelimesi bulundu!`);
        for (const op of opportunities.slice(0, 5)) {
          rep.pass('QUICK_WIN_KEYWORD', `"${op.query}" -> Sıra: ${op.position.toFixed(1)}, Gösterim: ${op.impressions}, Tıklama: ${op.clicks}`);
        }
      } else {
        rep.info('NO_OPPORTUNITIES', 'Belirtilen kriterlerde (8-20 sıra, >50 gösterim) fırsat bulunamadı.');
      }
    } catch (err) {
      rep.warn('PARSE_ERROR', `GSC verisi okunamadı: ${err.message}`);
    }
  } else {
    rep.pass('LOW_HANGING_METHODOLOGY', 'Düşük Meyveleri Toplama (Hızlı Trafik Katlama) Metodolojisi:');
    rep.pass('STEP_1', ' 1. GSC\'de 8. - 15. sıra aralığındaki kelimeleri listeleyin.');
    rep.pass('STEP_2', ' 2. Bu kelimeleri sayfanın yeni bir H2 veya H3 başlığı olarak içeriğe ekleyin.');
    rep.pass('STEP_3', ' 3. O başlığın altına 100-150 kelimelik net ve doyurucu bir alt bölüm yazın.');
    rep.pass('STEP_4', ' 4. Sitenin en güçlü 2 sayfasından bu sayfaya tam olarak bu kelimeyle çapa metinli (anchor) iç link verin.');
    rep.pass('STEP_5', ' 5. Sayfayı pingleyerek Googlebot\'un güncellenmiş içeriği anında yeniden değerlendirmesini sağlayın.');
  }

  return rep;
}

module.exports = { findLowHangingFruits };

