'use strict';

/**
 * Module "vitals" — static, source-based Core Web Vitals hints + the 14 KB initial-payload budget.
 * (Merges web_vitals_hints.js, the 14KB checks of audit_engine_v3.js / seo-checker.js / seo-folder-scanner.js.)
 * This is NOT lab or field data — use --live (PageSpeed Insights) for real numbers. Everything here is WARN at most:
 * performance hints never block indexing.
 *
 * 14 KB budget, done properly: the old tools compared the WHOLE document size with 14,336 bytes, which every
 * real page fails. What the project rule actually demands is that the critical elements (title, description,
 * canonical, og:title, first JSON-LD block, <main>, <h1>) sit inside the first 14,336 bytes, so that is measured.
 *
 * Compression is checked with a separate HEAD request that advertises gzip/br: the shared HTTP client does not
 * send Accept-Encoding, so the main response never carries content-encoding (the old check always warned).
 */

const { trunc, list } = require('./html');
const net = require('./net');

const name = 'vitals';
const scope = 'page';
const BUDGET = 14336;
const kb = (b) => (b / 1024).toFixed(1) + ' KB';

function hostOf(u, base) { try { return new URL(u, base).host.toLowerCase(); } catch { return ''; } }

function budget(ctx, rep) {
  const d = ctx.doc;
  const total = ctx.bytes;
  const items = [];
  const add = (label, idx) => { if (typeof idx === 'number' && idx >= 0) items.push([label, d.byteAt(idx)]); };
  if (d.titles[0]) add('<title>', d.titles[0].start);
  const desc = d.metas.find((m) => m.name === 'description'); if (desc) add('meta description', desc.start);
  const canon = d.links.find((l) => l.rels.has('canonical')); if (canon) add('canonical', canon.start);
  const ogt = d.metas.find((m) => m.property === 'og:title'); if (ogt) add('og:title', ogt.start);
  if (d.ldBlocks[0]) add('JSON-LD', d.ldBlocks[0].end);
  if (d.landmarks.main[0] !== undefined) add('<main>', d.landmarks.main[0]);
  add('<h1>', d.h1At);
  const over = items.filter(([, b]) => b > BUDGET);
  if (total <= BUDGET) rep.pass('seo.budget.14kb', `HTML ${kb(total)} (≤14 KB)`);
  else if (over.length) rep.warn('seo.budget.14kb', `İlk 14 KB dışında kalan kritik öğeler: ${list(over, 4, ([l, b]) => `${l} (${kb(b)})`)} — toplam ${kb(total)}`);
  else rep.pass('seo.budget.14kb', `Kritik öğeler ilk 14 KB içinde (toplam ${kb(total)})`);

  const headInline = d.styles.filter((s) => s.inHead).reduce((a, s) => a + s.bytes, 0) + d.scripts.filter((s) => s.inHead && !s.src && !/ld\+json/.test(s.type)).reduce((a, s) => a + s.bytes, 0);
  if (headInline > 8192) rep.warn('seo.budget.head-bloat', `<head> içinde ${kb(headInline)} satır içi CSS/JS — anlamsal içeriği 14 KB penceresinin dışına iter`);
}

function payload(ctx, rep) {
  if (ctx.bytes > 102400) rep.warn('seo.vitals.html-size', `HTML ${kb(ctx.bytes)} (>100 KB) — TTFB/LCP riski`);
  else rep.pass('seo.vitals.html-size', `HTML ${kb(ctx.bytes)}`);
  if (ctx.doc.scriptCount > 20) rep.warn('seo.vitals.scripts', `${ctx.doc.scriptCount} <script> etiketi (>20)`);
}

function blocking(ctx, rep) {
  const d = ctx.doc;
  const css = d.links.filter((l) => l.inHead && l.rels.has('stylesheet') && !/\bprint\b/.test(l.media) && !l.onload);
  if (css.length > 2) rep.warn('seo.vitals.css-blocking', `${css.length} render-blocking stylesheet (≤2 hedefleyin)`);
  else rep.pass('seo.vitals.css-blocking', `${css.length} render-blocking stylesheet`);
  const js = d.scripts.filter((s) => s.inHead && s.src && !s.async && !s.defer && s.type !== 'module');
  if (js.length) rep.warn('seo.vitals.js-blocking', `<head> içinde async/defer olmayan ${js.length} script: ${list(js, 2, (s) => trunc(s.src, 40))}`);
  else rep.pass('seo.vitals.js-blocking', '<head> scriptleri async/defer/module');
}

function thirdParty(ctx, rep) {
  const d = ctx.doc;
  const self = ctx.isUrl ? ctx.url.host.toLowerCase() : '';
  const base = ctx.finalUrl;
  const isExt = (h) => h && h !== self && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h);
  const res = [];
  for (const s of d.scripts) if (/^(https?:)?\/\//i.test(s.src)) res.push({ host: hostOf(s.src, base), inHead: s.inHead, kind: 'script' });
  for (const l of d.links) if (l.rels.has('stylesheet') && /^(https?:)?\/\//i.test(l.href)) res.push({ host: hostOf(l.href, base), inHead: l.inHead, kind: 'css' });
  const ext = res.filter((r) => isExt(r.host));
  const hosts = [...new Set(ext.map((r) => r.host))];
  if (hosts.length >= 4) rep.warn('seo.vitals.third-party', `${hosts.length} harici köken: ${list(hosts, 4)}`);
  else if (hosts.length) rep.info('seo.vitals.third-party', `Harici köken: ${hosts.join(', ')}`);
  const pre = new Set(d.links.filter((l) => l.rels.has('preconnect') || l.rels.has('dns-prefetch')).map((l) => hostOf(l.href, base)));
  const noPre = [...new Set(ext.filter((r) => r.inHead).map((r) => r.host))].filter((h) => !pre.has(h));
  if (noPre.length) rep.warn('seo.vitals.preconnect', `<head> kaynağı için preconnect/dns-prefetch yok: ${list(noPre, 3)}`);
}

function fonts(ctx, rep) {
  const d = ctx.doc;
  const gf = d.links.find((l) => l.inHead && /fonts\.googleapis\.com/i.test(l.href));
  const problems = [];
  if (gf) {
    if (!d.links.some((l) => l.rels.has('preconnect') && /fonts\.gstatic\.com/i.test(l.href))) problems.push('Google Fonts var, gstatic preconnect yok');
    if (!/display=swap/i.test(gf.href)) problems.push('Google Fonts URL\'sinde display=swap yok');
  }
  if (d.hasFontFace && !d.hasFontDisplay) problems.push('@font-face var, font-display yok (FOIT)');
  if (problems.length) rep.warn('seo.vitals.fonts', problems.join('; '));
}

function images(ctx, rep) {
  const imgs = ctx.doc.images;
  if (!imgs.length) return;
  const noDim = imgs.filter((i) => !(i.width && i.height) && !/aspect-ratio/i.test(i.style));
  if (noDim.length) rep.warn('seo.vitals.img-dimensions', `${noDim.length}/${imgs.length} görselde width/height yok (CLS riski): ${list(noDim, 2, (i) => trunc(i.src || '(src yok)', 35))}`);
  else rep.pass('seo.vitals.img-dimensions', `${imgs.length} görselde boyut var`);
  const below = imgs.slice(2).filter((i) => i.loading !== 'lazy' && i.fetchpriority !== 'high');
  if (below.length > 2) rep.warn('seo.vitals.img-lazy', `${below.length} katlama altı görselde loading="lazy" yok`);
  // The first image is an LCP candidate only when little text precedes it (roughly "above the fold").
  if (imgs[0] && imgs[0].loading === 'lazy' && imgs[0].wordsBefore < 100) rep.warn('seo.vitals.lcp-lazy', 'İlk görsel (katlama üstü) loading="lazy" — LCP\'yi geciktirir');
  const legacy = imgs.filter((i) => /\.(jpe?g|png|gif)(\?|$)/i.test(i.src) && !i.hasSrcset);
  if (legacy.length >= 3) rep.warn('seo.vitals.img-format', `${legacy.length} görsel jpg/png/gif — webp/avif düşünün`);
  else if (legacy.length) rep.info('seo.vitals.img-format', `${legacy.length} görsel jpg/png/gif`);
}

async function transport(ctx, rep) {
  if (!ctx.isUrl) return;
  const headers = { 'Accept-Encoding': 'gzip, deflate, br' };
  let r = null; let why = '';
  try { r = await net.get(ctx.finalUrl, { method: 'HEAD', timeout: 12000, headers }); } catch (e) { why = e.message; }
  // A HEAD that is refused (405/403/404) or says nothing proves nothing about GET: ask again with GET, response head only.
  if (!r || r.status >= 400 || !r.headers['content-encoding']) {
    try {
      const g = await net.getBuffer(ctx.finalUrl, { timeout: 12000, headersOnly: true, headers });
      if (g.status < 400) r = g;
      else if (!r || r.status >= 400) { r = null; why = why || `HTTP ${g.status}`; }
    } catch (e) {
      why = why || e.message;
      if (r && r.status >= 400) r = null;
    }
  }
  if (!r || r.status >= 400) { rep.skipped('seo.vitals.compression', `Sıkıştırma başlığı okunamadı: ${trunc(why || 'HEAD/GET reddedildi', 40)}`); return; }
  const enc = r.headers['content-encoding'];
  if (enc) rep.pass('seo.vitals.compression', `content-encoding: ${enc}`);
  else if (ctx.bytes > 1400) rep.warn('seo.vitals.compression', 'HTML sıkıştırılmıyor (gzip/br yok)');
  if (!r.headers['cache-control']) rep.info('seo.vitals.cache', 'cache-control başlığı yok');
}

async function run(ctx, rep) {
  if (ctx.isFragment) return;
  payload(ctx, rep);
  budget(ctx, rep);
  blocking(ctx, rep);
  thirdParty(ctx, rep);
  fonts(ctx, rep);
  images(ctx, rep);
  await transport(ctx, rep);
}

module.exports = { name, scope, run };
