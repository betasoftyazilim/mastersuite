'use strict';

/**
 * Module "links" — anchor-text quality + internal link health.
 * Merges internal_link_check.js (shallow crawl, broken links, generic anchors) and the ANCHOR-TEXT part of
 * seo_html_audit.js. Differences from the originals:
 *  - the generic-anchor lists of both tools are unioned and matched Turkish-locale aware
 *  - links are verified with HEAD (GET fallback), bounded concurrency and hard timeouts
 *  - redirects are detected by comparing the final URL (the old code tested status >= 300 after fetchUrl had
 *    already followed redirects, so it never fired)
 *  - for local files, relative links are resolved on disk (extensionless / directory URLs included)
 *  - if EVERY probe fails with a network error the check is SKIPPED, not FAIL
 *  - only 404/410 and other plain client errors are "broken"; 401/403/429/999 (bot walls, rate limits), 5xx and
 *    network errors are "could not verify" (WARN) — a 403 from a CDN is not a dead page
 *  - links whose href/text comes from a template echo (<?= $x ?>, {{ x }}) are not judged
 *  - folder mode on a routed site (.htaccess rewrite / front controller): clean URLs that match no file are
 *    "unverifiable" (INFO), not FAIL
 *  - the crawl records which internal URLs it saw linked (ctx.out.crawlLinked) so the sitemap check can report orphans
 */

const fs = require('fs');
const path = require('path');
const { parseDoc } = require('./doc');
const { trunc, list, normalizeUrl } = require('./html');
const net = require('./net');

const name = 'links';
const scope = 'page';

const GENERIC = new Set([
  'buraya tıklayın', 'buraya tıklayınız', 'tıklayın', 'tıklayınız', 'tıkla', 'burayı tıklayın', 'buraya tıkla', 'buraya', 'burada',
  'daha fazla bilgi', 'daha fazla', 'devamını oku', 'devamını okuyun', 'devamı', 'devam', 'bu bağlantı', 'bu link',
  'click here', 'click', 'read more', 'learn more', 'more', 'here', 'this link', 'link', '>>', '»'
]);
const NON_PAGE = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|zip|rar|7z|css|js|json|xml|mp[34]|webm|woff2?|ttf|eot|docx?|xlsx?|pptx?|exe|msi)$/i;

function normalizeAnchor(s) {
  return String(s || '').toLocaleLowerCase('tr-TR').replace(/[….!:]+$/g, '').replace(/\s+/g, ' ').trim();
}

/** http(s), relative and root-relative links; not fragments, protocol-relative or other schemes (mailto:, tel:, javascript: ...). */
function isPageLink(href) {
  if (!href || href[0] === '#' || href.startsWith('//')) return false;
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(href);
  return !m || m[1].toLowerCase() === 'http' || m[1].toLowerCase() === 'https';
}

/** Anchor text / accessible name quality — pure static, works for URL and file targets. */
function anchorQuality(ctx, rep) {
  const anchors = ctx.doc.anchors.filter((a) => a.href && !/^(javascript:|#$)/i.test(a.href));
  if (!anchors.length) { rep.info('seo.links.anchor-text', 'Sayfada bağlantı yok'); return; }
  const generic = anchors.filter((a) => !a.dynamic && GENERIC.has(normalizeAnchor(a.text || a.imgAlt)));
  const empty = anchors.filter((a) => !a.dynamic && !a.text && !a.imgAlt && !a.ariaLabel && !a.title);
  if (generic.length) rep.warn('seo.links.anchor-text', `${anchors.length} bağlantıdan ${generic.length}'i anlamsız metinli: ${list(generic, 3, (a) => `"${trunc(a.text || a.imgAlt, 20)}"`)}`);
  else rep.pass('seo.links.anchor-text', `${anchors.length} bağlantı, anlamsız metin yok`);
  if (empty.length) rep.warn('seo.links.anchor-empty', `${empty.length} bağlantının metni/etiketi yok (ekran okuyucu + SEO): ${list(empty, 2, (a) => `satır ${ctx.doc.lineOf(a.start)} → ${trunc(a.href, 30)}`)}`);
  const emptyHref = ctx.doc.anchors.filter((a) => a.href === '');
  if (emptyHref.length) rep.warn('seo.links.href-empty', `${emptyHref.length} bağlantıda boş href`);
}

// ---------------------------------------------------------------- local files
const INDEX_FILES = ['index.html', 'index.htm', 'index.php'];
const ROUTER_FILES = ['router.php', 'routes.php', 'web.config'];
const routedCache = new Map();

function fileExists(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }

/**
 * True when the site is served through a router: an .htaccess with RewriteRule/FallbackResource, a front controller
 * (index.php / public/index.php) or a router file in the site root or up to 4 ancestors. Clean URLs (/blog/slug,
 * /indir/dosya) then have no file on disk to resolve against.
 */
function isRoutedSite(siteRoot, fromFile) {
  const start = path.resolve(siteRoot || path.dirname(fromFile));
  if (routedCache.has(start)) return routedCache.get(start);
  let dir = start;
  let routed = false;
  for (let i = 0; i < 5 && !routed; i++) {
    try { if (/RewriteRule|FallbackResource/i.test(fs.readFileSync(path.join(dir, '.htaccess'), 'utf8'))) routed = true; } catch { /* no .htaccess here */ }
    if (!routed && (fileExists(path.join(dir, 'index.php')) || fileExists(path.join(dir, 'public', 'index.php')) || ROUTER_FILES.some((f) => fileExists(path.join(dir, f))))) routed = true;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  routedCache.set(start, routed);
  return routed;
}

/** Resolves a link found in `fromFile` to an existing file. Returns abs path, null (missing) or undefined (cannot tell). */
function resolveLocalLink(href, fromFile, siteRoot) {
  let p = href.split('#')[0].split('?')[0];
  if (!p) return fromFile;
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  let base;
  if (p[0] === '/') {
    if (!siteRoot) return undefined;
    base = path.join(siteRoot, p);
  } else base = path.resolve(path.dirname(fromFile), p);
  const candidates = [base];
  if (/[\\/]$/.test(p) || !path.extname(base)) {
    for (const f of INDEX_FILES) candidates.push(path.join(base, f));
  }
  if (!path.extname(base)) candidates.push(base + '.html', base + '.htm', base + '.php');
  for (const c of candidates) {
    try { if (fs.statSync(c).isFile()) return c; } catch { /* next */ }
  }
  return null;
}

function localLinks(ctx, rep) {
  const targets = new Set();
  const broken = []; const routedMiss = []; let skippedRoot = 0; let checked = 0; let dynamic = 0;
  const seen = new Set();
  const routed = isRoutedSite(ctx.siteRoot, ctx.filePath);
  for (const a of ctx.doc.anchors) {
    if (!isPageLink(a.href) || /^https?:/i.test(a.href)) continue;
    if (a.dynamic) { dynamic++; continue; }
    const key = a.href.split('#')[0];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const r = resolveLocalLink(a.href, ctx.filePath, ctx.siteRoot);
    if (r === undefined) { skippedRoot++; continue; }
    checked++;
    if (r === null) {
      const pathPart = key.split('?')[0];
      const label = `${trunc(a.href, 50)} (satır ${ctx.doc.lineOf(a.start)})`;
      // A router may answer an extensionless clean URL that has no file; only explicit files and ../ paths are decidable.
      if (routed && !path.extname(pathPart) && pathPart.indexOf('../') === -1) routedMiss.push(label);
      else broken.push(label);
    } else targets.add(r);
  }
  ctx.out.linkTargets = [...targets];
  if (broken.length) rep.fail('seo.links.broken', `${broken.length} kırık iç link: ${list(broken, 4)}`);
  else if (checked > routedMiss.length) rep.pass('seo.links.internal', `${checked - routedMiss.length} yerel bağlantı çözüldü`);
  if (routedMiss.length) rep.info('seo.links.unchecked-routed', `${routedMiss.length} temiz URL doğrulanamadı (yönlendirmeli site: .htaccess/front controller): ${list(routedMiss, 3)}`);
  if (skippedRoot) rep.info('seo.links.unchecked', `${skippedRoot} kök-göreli bağlantı atlandı (site kökü belirsiz — klasör verin)`);
  if (dynamic) rep.info('seo.links.dynamic', `${dynamic} bağlantı şablon değeri içeriyor (<?= ... ?> / {{ ... }}) — yerelde çözülemez`);
}

// ---------------------------------------------------------------- live crawl
function collectInternal(doc, baseUrl, origin, out) {
  let base;
  try { base = new URL(doc.baseHref || baseUrl, baseUrl); } catch { base = new URL(baseUrl); }
  for (const a of doc.anchors) {
    if (a.dynamic || !isPageLink(a.href)) continue;
    let u;
    try { u = new URL(a.href, base); } catch { continue; }
    if (u.origin !== origin) continue;
    u.hash = '';
    out.set(u.toString(), baseUrl);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function crawl(ctx, rep) {
  const args = ctx.args;
  const maxLinks = Math.max(1, parseInt(args['max-links'] || '60', 10) || 60);
  const maxDepth = Math.max(0, parseInt(args.depth || '0', 10) || 0);
  const origin = ctx.origin;
  const visited = new Map(); // url -> { status, finalUrl, from, headers }
  visited.set(ctx.finalUrl.split('#')[0], { status: ctx.status, finalUrl: ctx.finalUrl, from: null, self: true });
  let pages = [{ url: ctx.finalUrl, doc: ctx.doc }];
  let probed = 0; let netErrors = 0; let skippedByBudget = 0; let crawledPages = 1;
  const linked = new Set();
  const stopAt = Date.now() + 60000; // overall time budget for the whole crawl

  for (let depth = 0; depth <= maxDepth && pages.length && probed < maxLinks; depth++) {
    const found = new Map();
    for (const p of pages) collectInternal(p.doc, p.url, origin, found);
    for (const u of found.keys()) linked.add(normalizeUrl(u));
    const todo = [...found].filter(([u]) => !visited.has(u)).slice(0, maxLinks - probed);
    const crawlNext = depth < maxDepth;
    // 3 requests in flight: a burst of 6 against a small site is enough to trigger its own rate limiter (429).
    const raw = await net.pmap(todo, 3, async ([u, from]) => {
      if (crawlNext && !NON_PAGE.test(new URL(u).pathname)) {
        try {
          let r = await net.get(u, { timeout: 12000 });
          if (net.classify(r.status, r.headers) === 'server') {
            await sleep(400);
            try { r = await net.get(u, { timeout: 12000 }); } catch { /* keep the first answer */ }
          }
          return { u, from, status: r.status, finalUrl: r.url, headers: r.headers, body: /html/i.test(r.headers['content-type'] || '') ? r.body : null };
        } catch (e) { return { u, from, status: 0, finalUrl: u, error: e.message }; }
      }
      const r = await net.probeRetry(u);
      return { u, from, status: r.status, finalUrl: r.url, headers: r.headers, error: r.error };
    }, stopAt);
    const results = raw.filter(Boolean);
    skippedByBudget += raw.length - results.length;
    probed += results.length;
    const next = [];
    for (const r of results) {
      visited.set(r.u, { status: r.status, finalUrl: r.finalUrl, from: r.from, error: r.error, headers: r.headers });
      if (r.status === 0) netErrors++;
      if (r.body && r.status < 400) next.push({ url: r.finalUrl, doc: parseDoc(r.body) });
    }
    crawledPages += next.length;
    pages = next;
  }

  ctx.out.crawlLinked = linked;
  ctx.out.crawlPages = crawledPages;
  ctx.out.crawlDepth = maxDepth;
  ctx.out.crawlCapped = probed >= maxLinks || skippedByBudget > 0;

  const rows = [...visited].filter(([, v]) => !v.self);
  if (!rows.length) { rep.info('seo.links.internal', 'Denetlenecek iç link bulunamadı'); return; }
  if (netErrors === rows.length) { rep.skipped('seo.links.internal', `${rows.length} iç linke ağ üzerinden ulaşılamadı — kontrol atlandı`); return; }
  const rel = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };
  const kind = (v) => net.classify(v.status, v.headers);
  const broken = rows.filter(([, v]) => kind(v) === 'broken');
  const unverified = rows.filter(([, v]) => { const k = kind(v); return k === 'restricted' || k === 'server' || k === 'error'; });
  const redirected = rows.filter(([u, v]) => v.status > 0 && v.status < 400 && normalizeUrl(u) !== normalizeUrl(v.finalUrl));
  const fmt = ([u, v]) => `${v.status || 'erişilemedi'} ${trunc(rel(u), 40)} ← ${trunc(rel(v.from || ctx.finalUrl), 25)}`;
  if (broken.length) rep.fail('seo.links.broken', `${broken.length} kırık iç link: ${list(broken, 4, fmt)}`);
  if (unverified.length) rep.warn('seo.links.unverified', `${unverified.length} iç link doğrulanamadı (erişim kısıtı / sunucu hatası / ağ — kırık sayılmadı): ${list(unverified, 3, fmt)}`);
  if (redirected.length) rep.warn('seo.links.redirect', `${redirected.length} yönlendirmeli iç link: ${list(redirected, 3, ([u, v]) => `${trunc(rel(u), 30)} → ${trunc(rel(v.finalUrl), 30)}`)}`);
  if (!broken.length && !redirected.length && !unverified.length) rep.pass('seo.links.internal', `${rows.length} iç link kontrol edildi, sorun yok`);
  if (skippedByBudget) rep.warn('seo.links.budget', `${skippedByBudget} link 60 sn zaman bütçesi nedeniyle denetlenmedi`);
  rep.info('seo.links.crawl', `${rows.length} benzersiz iç link, derinlik ${maxDepth}${probed >= maxLinks ? ` (üst sınır ${maxLinks})` : ''}`);
}

async function run(ctx, rep) {
  if (ctx.isFragment && !ctx.doc.anchors.length) return;
  anchorQuality(ctx, rep);
  if (ctx.isUrl) await crawl(ctx, rep);
  else localLinks(ctx, rep);
}

module.exports = { name, scope, run, resolveLocalLink, isRoutedSite };
