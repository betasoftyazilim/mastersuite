'use strict';

/**
 * advertools.js — robots.txt, sitemap.xml, SERP pixel simulation & URL slug analysis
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

async function auditRobots(target) {
  const rep = createReport('advertools:robots', target);
  const content = await fetchOrRead(target);
  const lines = content.split('\n');
  const userAgents = {};
  const sitemaps = [];
  let currentAgent = '*';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const [directive, ...valParts] = line.split(':');
    const key = directive.trim().toLowerCase();
    const val = valParts.join(':').trim();

    if (key === 'user-agent') {
      currentAgent = val;
      if (!userAgents[currentAgent]) userAgents[currentAgent] = { disallow: [], allow: [] };
    } else if (key === 'disallow') {
      if (!userAgents[currentAgent]) userAgents[currentAgent] = { disallow: [], allow: [] };
      userAgents[currentAgent].disallow.push(val);
    } else if (key === 'allow') {
      if (!userAgents[currentAgent]) userAgents[currentAgent] = { disallow: [], allow: [] };
      userAgents[currentAgent].allow.push(val);
    } else if (key === 'sitemap') {
      sitemaps.push(val);
    }
  }

  if (sitemaps.length === 0) rep.warn('ROBOTS_SITEMAP', 'robots.txt içinde Sitemap yönergesi tanımlanmamış.');
  else rep.pass('ROBOTS_SITEMAP', `Sitemap referansları: ${sitemaps.join(', ')}`);

  for (const [agent, rules] of Object.entries(userAgents)) {
    if (rules.disallow.includes('/') && !rules.allow.length) {
      rep.warn('ROBOTS_DISALLOW_ALL', `User-agent '${agent}' için tüm site taramaya kapatılmış (Disallow: /).`);
    } else {
      rep.pass('ROBOTS_RULES', `User-agent '${agent}': ${rules.disallow.length} disallow, ${rules.allow.length} allow kuralı.`);
    }
  }
  return rep;
}

async function auditSitemap(target) {
  const rep = createReport('advertools:sitemap', target);
  const content = await fetchOrRead(target);
  const locMatches = [...content.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m => m[1].trim());
  const lastModMatches = [...content.matchAll(/<lastmod>([^<]+)<\/lastmod>/gi)].map(m => m[1].trim());

  if (locMatches.length === 0) {
    rep.fail('SITEMAP_EMPTY', 'Sitemap içinde <loc> URL düğümü bulunamadı.');
    return rep;
  }
  const uniqueLocs = new Set(locMatches);
  if (uniqueLocs.size < locMatches.length) {
    rep.warn('SITEMAP_DUP', `Sitemap içinde ${locMatches.length - uniqueLocs.size} adet mükerrer URL tespit edildi.`);
  } else {
    rep.pass('SITEMAP_UNIQUE', `Tüm Sitemap URL girdileri benzersiz (${locMatches.length} URL).`);
  }

  const nonHttps = locMatches.filter(u => u.startsWith('http://'));
  if (nonHttps.length > 0) {
    rep.fail('SITEMAP_INSECURE', `${nonHttps.length} adet HTTP URL bulundu! Canonical HTTPS olmalıdır.`);
  } else {
    rep.pass('SITEMAP_HTTPS', 'Tüm Sitemap URL girdileri güvenli HTTPS protokolünde.');
  }
  return rep;
}

function simulateSERP(title = '', desc = '', url = '') {
  const rep = createReport('advertools:serp', url || 'serp-preview');
  const tLen = title.length;
  if (tLen === 0) rep.fail('SERP_TITLE_EMPTY', 'Başlık (title) boş olamaz.');
  else if (tLen > 60) rep.warn('SERP_TITLE_LONG', `Başlık uzun (${tLen} karakter). Google SERP'te ~60 karakterden sonrası kesilebilir.`);
  else if (tLen < 30) rep.warn('SERP_TITLE_SHORT', `Başlık kısa (${tLen} karakter). Tıklama oranı için 40-60 karakter önerilir.`);
  else rep.pass('SERP_TITLE_OK', `Başlık uzunluğu ideal (${tLen} karakter).`);

  const dLen = desc.length;
  if (dLen === 0) rep.fail('SERP_DESC_EMPTY', 'Meta açıklama (description) boş olamaz.');
  else if (dLen > 160) rep.warn('SERP_DESC_LONG', `Açıklama uzun (${dLen} karakter). 155-160 karakter sonrası kesilebilir.`);
  else if (dLen < 70) rep.warn('SERP_DESC_SHORT', `Açıklama kısa (${dLen} karakter). 120-155 karakter önerilir.`);
  else rep.pass('SERP_DESC_OK', `Meta açıklama uzunluğu ideal (${dLen} karakter).`);

  return rep;
}

module.exports = { auditRobots, auditSitemap, simulateSERP };

