'use strict';

/**
 * sitemap_generator.js — W3C XML Sitemap Generator & Validator
 */

const fs = require('fs');
const path = require('path');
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

function generateSitemapXml(baseUrl, urls = [], changefreq = 'weekly', priority = '0.8') {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const now = new Date().toISOString().split('T')[0];

  const items = urls.map(u => {
    const fullUrl = u.startsWith('http') ? u : `${cleanBase}/${u.replace(/^\//, '')}`;
    return `  <url>\n    <loc>${fullUrl}</loc>\n    <lastmod>${now}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join('\n')}\n</urlset>`;
}

async function createSitemap(baseUrl, urls = [], outFile = null) {
  const rep = createReport('sitemap-gen:xml-builder', baseUrl);

  if (!baseUrl || !baseUrl.startsWith('http')) {
    rep.fail('INVALID_BASE_URL', 'Geçerli bir ana alan adı (Base URL - örn: https://example.com) belirtilmelidir.');
    return rep;
  }

  if (!urls.length) {
    rep.warn('NO_URLS', 'URL listesi boş, ana sayfa için temel sitemap oluşturuluyor.');
    urls = ['/'];
  }

  const xml = generateSitemapXml(baseUrl, urls);
  rep.pass('SITEMAP_BUILT', `${urls.length} adet URL içeren geçerli W3C XML Sitemap hazırlandı.`);

  if (outFile) {
    fs.writeFileSync(outFile, xml, 'utf8');
    rep.pass('SITEMAP_SAVED', `Sitemap dosyası kaydedildi: ${outFile}`);
  }

  return rep;
}

module.exports = { createSitemap, generateSitemapXml };

