'use strict';

/**
 * images.js — Image SEO, Alt Attributes, Modern Formats (WebP/AVIF) & CLS Dimensions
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

async function auditImages(target) {
  const rep = createReport('images:image-seo', target);
  const html = await fetchOrRead(target);

  const imgRegex = /<img\b([^>]*?)>/gi;
  const images = [];
  let m;
  while ((m = imgRegex.exec(html)) !== null) {
    const attrs = m[1];
    const srcMatch = attrs.match(/src=["']([^"']+)["']/i);
    const altMatch = attrs.match(/alt=["']([^"']*)["']/i);
    const widthMatch = attrs.match(/width=["']([^"']+)["']/i);
    const heightMatch = attrs.match(/height=["']([^"']+)["']/i);
    const lazyMatch = /loading=["']lazy["']/i.test(attrs);

    images.push({
      src: srcMatch ? srcMatch[1] : 'Bilinmeyen',
      hasAltAttr: Boolean(altMatch),
      altText: altMatch ? altMatch[1].trim() : null,
      hasDimensions: Boolean(widthMatch && heightMatch),
      isLazy: lazyMatch
    });
  }

  if (images.length === 0) {
    rep.info('IMAGES_NONE', 'Sayfada hiç <img> etiketi bulunamadı.');
    return rep;
  }

  rep.pass('IMAGE_COUNT', `Toplam görsel sayısı: ${images.length}`);

  let missingAlt = 0;
  let emptyAlt = 0;
  let missingDimensions = 0;
  let modernFormats = 0;

  for (const img of images) {
    if (!img.hasAltAttr) missingAlt++;
    else if (!img.altText) emptyAlt++;

    if (!img.hasDimensions) missingDimensions++;

    if (/\.(webp|avif|svg)(\?.*)?$/i.test(img.src)) {
      modernFormats++;
    }
  }

  if (missingAlt > 0) {
    rep.fail('IMG_ALT_MISSING', `${missingAlt} adet görselde alt etiketi hiç tanımlanmamış! Arama motoru görsel indeksi için zorunludur.`);
  } else if (emptyAlt > 0) {
    rep.warn('IMG_ALT_EMPTY', `${emptyAlt} adet görselde alt etiketi boş bırakılmış.`);
  } else {
    rep.pass('IMG_ALT_OK', 'Tüm görsellerde açıklayıcı alt metinleri mevcut.');
  }

  if (missingDimensions > 0) {
    rep.warn('IMG_CLS_RISK', `${missingDimensions} adet görselde width/height boyutları eksik (Kümülatif Yer Değişimi - CLS riski).`);
  } else {
    rep.pass('IMG_DIMENSIONS_OK', 'Tüm görseller width ve height boyutlarına sahip.');
  }

  const modernRatio = ((modernFormats / images.length) * 100).toFixed(1);
  rep.pass('IMG_MODERN_FORMATS', `Modern görsel formatları (WebP, AVIF, SVG): ${modernFormats}/${images.length} (%${modernRatio})`);

  return rep;
}

module.exports = { auditImages };

