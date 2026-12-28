'use strict';

/**
 * discover_news.js — Google Discover & Google Haberler (News) Uyumluluk ve Basari Denetleyicisi (0-100)
 */

const fs = require('fs');
const { fetchUrl, readText } = require('../lib/common');
const { makeReport } = require('../lib/report');
const { parseDoc } = require('../lib/seo/doc');
const { parseLdBlocks } = require('../lib/seo/html');
const discoverMod = require('../lib/seo/discover');

async function auditDiscoverNews(target) {
  const rep = makeReport(`discover-news — ${target}`);
  if (!target) {
    rep.fail('seo.discover.target', 'Hedef URL veya HTML dosyası belirtilmedi.');
    return rep;
  }

  let html = '';
  let headers = {};
  let isUrl = false;
  let finalUrl = target;

  if (/^https?:\/\//i.test(target)) {
    isUrl = true;
    const res = await fetchUrl(target, { headers: { 'User-Agent': 'Googlebot-News' } });
    if (res.status >= 400) {
      rep.fail('seo.discover.http', `Googlebot-News HTTP ${res.status} döndü: ${target}`);
      return rep;
    }
    html = res.body || '';
    headers = res.headers || {};
    finalUrl = res.url || target;
  } else {
    if (!fs.existsSync(target)) {
      rep.fail('seo.discover.file', `Dosya bulunamadı: ${target}`);
      return rep;
    }
    html = readText(target);
  }

  const doc = parseDoc(html);
  const jsonld = parseLdBlocks(doc.ldBlocks);
  const nodes = [];
  for (const b of jsonld) if (b.ok && b.data) nodes.push(...[].concat(b.data));

  const ctx = {
    isUrl,
    isFragment: false,
    target,
    finalUrl,
    origin: isUrl ? new URL(finalUrl).origin : '',
    headers,
    doc,
    jsonld,
    nodes,
    args: { discover: true }
  };

  await discoverMod.run(ctx, rep);
  return rep;
}

module.exports = { auditDiscoverNews };
