'use strict';

/**
 * Module "html" — document-level on-page SEO: HTTP status/HTTPS/mixed content, <html lang>, title, meta description,
 * canonical, robots meta + X-Robots-Tag, hreflang (incl. return links), viewport, image alt text, <strong>/<b> overuse.
 * (Merges seo_html_audit.js + the head half of opengraph_check.js + the lang/alt parts of heading_semantics_check.js.)
 *
 * Template sources (PHP/Twig/Blade ... : ctx.isTemplate) get their <head> from includes, and their values from
 * server-side echoes (doc records carry `dynamic:true`): absence checks drop from FAIL to WARN with a "şablon" tag and
 * dynamic values are never judged (no length, no URL-shape checks on `<?= $x ?>`).
 */

const { collapse, trunc, list, sameUrl } = require('./html');
const { parseDoc } = require('./doc');
const net = require('./net');

const name = 'html';
const scope = 'page';

const TPL = ' (şablon: include ile gelebilir)';

function metaContent(doc, key) {
  const m = doc.metas.find((x) => x.name === key);
  return m ? m.content : null;
}

function http(ctx, rep) {
  if (!ctx.isUrl) return;
  const st = ctx.status;
  if (st >= 400) rep.fail('seo.http.status', `HTTP ${st} — sayfa dizine eklenemez`);
  else if (st >= 300) rep.warn('seo.http.status', `Yönlendirme tamamlanmadı (HTTP ${st})`);
  else rep.pass('seo.http.status', `HTTP ${st}`);

  if (ctx.requestedUrl && !sameUrl(ctx.requestedUrl, ctx.finalUrl, true)) {
    const down = /^https:/i.test(ctx.requestedUrl) && /^http:/i.test(ctx.finalUrl);
    (down ? rep.warn : rep.info)('seo.http.redirect', `${trunc(ctx.requestedUrl, 80)} → ${trunc(ctx.finalUrl, 80)}${down ? ' (HTTPS → HTTP düşüşü)' : ''}`);
  }
  if (ctx.url.protocol === 'https:') rep.pass('seo.http.https', 'HTTPS');
  else if (net.isDevHost(ctx.url.hostname)) rep.info('seo.http.https', 'Yerel geliştirme adresi — HTTPS beklenmez');
  else rep.warn('seo.http.https', 'Sayfa HTTPS üzerinden sunulmuyor');

  if (ctx.url.protocol === 'https:') {
    const insecure = ctx.doc.resources.filter((r) => /^http:\/\//i.test(r.url));
    const active = insecure.filter((r) => r.active);
    const passive = insecure.filter((r) => !r.active);
    if (active.length) rep.fail('seo.http.mixed-content', `${active.length} aktif karışık içerik (tarayıcı engeller): ${list(active, 2, (r) => trunc(r.url, 60))}`);
    else if (passive.length) rep.warn('seo.http.mixed-content', `${passive.length} güvensiz (http://) kaynak: ${list(passive, 2, (r) => trunc(r.url, 60))}`);
    else rep.pass('seo.http.mixed-content', 'Karışık içerik yok');
  }
}

function lang(ctx, rep) {
  const l = ctx.lang;
  if (!l) rep.warn('seo.html.lang', '<html lang> yok' + (ctx.isTemplate ? TPL : ''));
  else if (/<\?|\{\{|\{%|<%/.test(l)) rep.info('seo.html.lang', 'lang dinamik (şablon)');
  else if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(l)) rep.warn('seo.html.lang', `Geçersiz dil kodu: "${trunc(l, 20)}"`);
  else rep.pass('seo.html.lang', `lang="${l}"`);
}

// Google documents no limit for <title> or the meta description (the snippet is cut to the device width), so the
// lengths below are rules of thumb, never a pass/fail threshold.
function title(ctx, rep) {
  const titles = ctx.doc.titles;
  if (!titles.length) { (ctx.isTemplate ? rep.warn : rep.fail)('seo.title.present', '<title> yok' + (ctx.isTemplate ? TPL : '')); return; }
  const text = collapse(titles[0].text);
  if (titles[0].dynamic) {
    rep.info('seo.title.present', `<title> dinamik (şablon): ${trunc(text, 60)}`);
    if (titles.length > 1) rep.warn('seo.title.multiple', `${titles.length} adet <title> etiketi`);
    return;
  }
  if (!text) { rep.fail('seo.title.present', '<title> boş'); return; }
  rep.pass('seo.title.present', `"${trunc(text, 70)}"`);
  const len = [...text].length;
  if (len > 60) rep.info('seo.title.length', `Başlık ${len} kr — pratik öneri (resmi sınır değil): ~30-60 kr; uzun başlık sonuçta cihaz genişliğine göre kırpılabilir`);
  else rep.pass('seo.title.length', `${len} kr`);
  if (titles.length > 1) rep.warn('seo.title.multiple', `${titles.length} adet <title> etiketi`);
}

function description(ctx, rep) {
  const descs = ctx.doc.metas.filter((m) => m.name === 'description');
  if (!descs.length) { rep.warn('seo.desc.present', 'meta description yok' + (ctx.isTemplate ? TPL : '')); return; }
  if (descs[0].dynamic) { rep.info('seo.desc.present', `meta description dinamik (şablon): ${trunc(collapse(descs[0].content), 60)}`); return; }
  const text = collapse(descs[0].content);
  if (!text) { rep.warn('seo.desc.present', 'meta description boş'); return; }
  rep.pass('seo.desc.present', `${text.length} kr`);
  const len = [...text].length;
  if (len < 70 || len > 160) rep.info('seo.desc.length', `Açıklama ${len} kr — pratik öneri (resmi sınır değil): ~70-160 kr; snippet cihaz genişliğine göre kırpılır`);
  else rep.pass('seo.desc.length', `${len} kr`);
  const distinct = new Set(descs.map((d) => collapse(d.content)));
  if (distinct.size > 1) rep.warn('seo.desc.multiple', `${distinct.size} farklı meta description`);
}

function canonical(ctx, rep) {
  const canon = ctx.doc.links.filter((l) => l.rels.has('canonical'));
  if (!canon.length) { rep.warn('seo.canonical.present', 'rel=canonical yok' + (ctx.isTemplate ? TPL : '')); return; }
  if (canon.every((l) => l.dynamic)) { rep.info('seo.canonical.present', `canonical dinamik (şablon): ${trunc(canon[0].href, 70)}`); return; }
  rep.pass('seo.canonical.present', trunc(canon[0].href, 90));
  if (canon.some((l) => !l.inHead)) rep.warn('seo.canonical.position', 'canonical <head> dışında — arama motorları yok sayar');
  const hrefs = [...new Set(canon.filter((l) => !l.dynamic).map((l) => l.href))];
  if (hrefs.length > 1) { rep.fail('seo.canonical.url', `Çakışan ${hrefs.length} canonical: ${list(hrefs, 2, (h) => trunc(h, 50))}`); return; }
  const href = hrefs[0];
  if (!href) rep.fail('seo.canonical.url', 'canonical href boş');
  else if (!/^https?:\/\//i.test(href)) rep.warn('seo.canonical.url', `Canonical mutlak URL değil: ${trunc(href, 60)}`);
  else if (ctx.isUrl && !sameUrl(href, ctx.finalUrl)) rep.warn('seo.canonical.url', `Canonical başka adrese işaret ediyor: ${trunc(href, 80)}`);
  else rep.pass('seo.canonical.url', ctx.isUrl ? 'Kendine referans veriyor' : 'Mutlak URL');
}

// Rule names Google documents for robots meta / X-Robots-Tag. A "<word>:" prefix that is NOT one of these is a user agent.
const ROBOTS_RULES = new Set(['all', 'index', 'follow', 'noindex', 'nofollow', 'none', 'noarchive', 'nosnippet', 'notranslate', 'noimageindex',
  'indexifembedded', 'max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after', 'nositelinkssearchbox', 'nocache', 'noodp', 'noydir']);

/**
 * Parses a robots directive list like Google: comma-separated rules; "name: value" keeps only the name; an optional
 * "<useragent>:" prefix (header only) scopes that rule and the following ones until the next prefix.
 * Returns [{ agent|null, name }]. Only a rule named exactly noindex/none blocks indexing (max-image-preview:none does not).
 */
function parseRobotsRules(value, allowAgent) {
  const out = [];
  let agent = null;
  for (let part of String(value || '').toLowerCase().split(',')) {
    part = part.trim();
    if (!part) continue;
    const colon = part.indexOf(':');
    if (allowAgent && colon > 0) {
      const head = part.slice(0, colon).trim();
      if (!ROBOTS_RULES.has(head) && /^[a-z][a-z0-9._-]*$/.test(head)) {
        agent = head;
        part = part.slice(colon + 1).trim();
        if (!part) continue;
      }
    }
    const c2 = part.indexOf(':');
    const names = c2 > 0 ? [part.slice(0, c2).trim()] : part.split(/\s+/);
    for (const n of names) if (n) out.push({ agent, name: n });
  }
  return out;
}

const blocksIndexing = (r) => r.name === 'noindex' || r.name === 'none';
const forGoogle = (r) => r.agent === null || r.agent === 'googlebot' || r.agent === 'google';

function robotsMeta(ctx, rep) {
  const ms = ctx.doc.metas.filter((m) => (m.name === 'robots' || m.name === 'googlebot') && !m.dynamic);
  const rules = ms.flatMap((m) => parseRobotsRules(m.content, false));
  if (rules.some(blocksIndexing)) {
    rep.fail('seo.robots.meta', `<meta name="robots" content="${trunc(ms.map((m) => m.content).join(' | '), 60)}"> dizine eklemeyi engelliyor`);
  } else if (rules.some((r) => r.name === 'nofollow')) {
    rep.warn('seo.robots.meta', 'robots meta nofollow — sayfadaki bağlantılar izlenmez');
  } else if (ctx.doc.metas.some((m) => (m.name === 'robots' || m.name === 'googlebot') && m.dynamic) && !ms.length) {
    rep.info('seo.robots.meta', 'robots meta dinamik (şablon)');
  } else {
    rep.pass('seo.robots.meta', ms.length ? trunc(ms[0].content, 60) : 'yok — dizine eklenebilir');
  }
  const xr = ctx.headers && ctx.headers['x-robots-tag'];
  if (xr) {
    const v = Array.isArray(xr) ? xr.join(', ') : String(xr);
    const hr = parseRobotsRules(v, true);
    const mine = hr.filter(forGoogle);
    const others = hr.filter((r) => !forGoogle(r) && blocksIndexing(r));
    if (mine.some(blocksIndexing)) rep.fail('seo.robots.header', `X-Robots-Tag: ${trunc(v, 60)} dizine eklemeyi engelliyor`);
    else {
      rep.pass('seo.robots.header', `X-Robots-Tag: ${trunc(v, 60)}`);
      if (others.length) rep.info('seo.robots.header-agent', `X-Robots-Tag başka tarayıcıya noindex veriyor (${list([...new Set(others.map((r) => r.agent))], 3)}) — Googlebot etkilenmez`);
    }
  }
}

/** Do the alternates of this page link back to it? (Google ignores hreflang annotations without return links.) */
async function hreflangReturnLinks(ctx, rep, alts) {
  if (!ctx.isUrl) { rep.info('seo.hreflang.reciprocal', 'Dönüş bağlantısı (karşılıklılık) denetimi için URL gerekir — dosya/klasör modunda yapılamaz'); return; }
  const seen = new Set();
  const others = [];
  for (const a of alts) {
    if (a.dynamic || !/^https?:\/\//i.test(a.href) || sameUrl(a.href, ctx.finalUrl)) continue;
    const key = a.href.replace(/#.*$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    others.push(a);
  }
  if (!others.length) return;
  const picked = others.slice(0, 8);
  const mine = [ctx.finalUrl, ctx.requestedUrl].concat(ctx.doc.links.filter((l) => l.rels.has('canonical') && l.href).map((l) => l.href)).filter(Boolean);
  const res = await net.pmap(picked, 4, async (a) => {
    try {
      const r = await net.get(a.href, { timeout: 8000, maxBytes: 1024 * 1024 });
      if (r.status >= 400) return { a, status: r.status };
      const doc = parseDoc(r.body || '');
      const back = doc.links.some((l) => {
        if (!l.rels.has('alternate') || !l.hreflang || !l.href) return false;
        let abs;
        try { abs = new URL(l.href, r.url || a.href).toString(); } catch { return false; }
        return mine.some((m) => sameUrl(abs, m));
      });
      return { a, status: r.status, back };
    } catch (e) { return { a, err: String(e && e.message).slice(0, 40) }; }
  }, Date.now() + 40000);
  const done = res.filter(Boolean);
  const reachable = done.filter((x) => !x.err && x.status < 400);
  const down = done.filter((x) => x.err || x.status >= 400);
  const label = (x) => `${x.a.hreflang} (${trunc(x.a.href, 45)})`;
  if (!reachable.length) { rep.skipped('seo.hreflang.reciprocal', `${down.length} alternatif sayfaya ulaşılamadı — dönüş bağlantısı doğrulanamadı`); return; }
  const missing = reachable.filter((x) => !x.back);
  if (missing.length) rep.warn('seo.hreflang.reciprocal', `${missing.length}/${reachable.length} alternatif sayfa bu sayfaya hreflang ile geri bağlanmıyor (Google karşılıklı olmayan etiketleri yok sayar): ${list(missing, 3, label)}`);
  else rep.pass('seo.hreflang.reciprocal', `${reachable.length} alternatif sayfa geri bağlanıyor`);
  if (down.length) rep.warn('seo.hreflang.alternate-status', `${down.length} alternatif sayfa erişilemiyor veya hata veriyor: ${list(down, 3, (x) => `${x.status || x.err} ${label(x)}`)}`);
  if (others.length > picked.length) rep.info('seo.hreflang.reciprocal-cap', `${others.length} alternatiften ilk ${picked.length}'i denetlendi`);
}

async function hreflang(ctx, rep) {
  const alts = ctx.doc.links.filter((l) => l.rels.has('alternate') && l.hreflang);
  if (!alts.length) return;
  const stat = alts.filter((a) => !a.dynamic);
  if (!stat.length) { rep.info('seo.hreflang', `${alts.length} hreflang dinamik (şablon)`); return; }
  const problems = [];
  const seen = new Set();
  for (const a of stat) {
    const code = a.hreflang.toLowerCase();
    if (code !== 'x-default' && !/^[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?$/.test(code)) problems.push(`geçersiz kod "${a.hreflang}"`);
    if (seen.has(code)) problems.push(`yinelenen "${a.hreflang}"`);
    seen.add(code);
    if (!/^https?:\/\//i.test(a.href)) problems.push(`mutlak olmayan URL (${a.hreflang})`);
  }
  if (ctx.isUrl && !stat.some((a) => sameUrl(a.href, ctx.finalUrl))) problems.push('sayfa kendisine hreflang vermiyor');
  if (stat.length > 1 && !seen.has('x-default')) problems.push('x-default yok');
  if (problems.length) rep.warn('seo.hreflang', `${alts.length} hreflang: ${list([...new Set(problems)], 3)}`);
  else rep.pass('seo.hreflang', `${alts.length} hreflang tamam`);
  if (stat.length > 1) await hreflangReturnLinks(ctx, rep, stat);
}

function viewport(ctx, rep) {
  const vp = metaContent(ctx.doc, 'viewport');
  if (vp === null) { rep.warn('seo.viewport', 'meta viewport yok (mobil uyumsuz)' + (ctx.isTemplate ? TPL : '')); return; }
  if (!/width\s*=\s*device-width/i.test(vp)) rep.warn('seo.viewport', `viewport width=device-width değil: ${trunc(vp, 50)}`);
  else if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\s*(,|$)/i.test(vp)) rep.warn('seo.viewport', 'viewport yakınlaştırmayı kısıtlıyor (erişilebilirlik)');
  else rep.pass('seo.viewport', trunc(vp, 60));
}

function images(ctx, rep) {
  const imgs = ctx.doc.images.filter((i) => i.role !== 'presentation' && i.role !== 'none' && !i.ariaHidden);
  if (!imgs.length) { rep.info('seo.img.alt', 'Sayfada <img> yok'); return; }
  const missing = imgs.filter((i) => i.alt === null);
  if (missing.length) rep.warn('seo.img.alt', `${imgs.length} <img> içinde ${missing.length} alt eksik: ${list(missing, 2, (i) => trunc(i.src || '(src yok)', 40))}`);
  else rep.pass('seo.img.alt', `${imgs.length} <img>, hepsinde alt var`);
}

function strongOveruse(ctx, rep) {
  const d = ctx.doc;
  if (d.words < 30) return;
  const ratio = d.strongWords / d.words;
  if (ratio > 0.15) rep.warn('seo.text.strong-overuse', `Metnin %${(ratio * 100).toFixed(0)}'i <strong>/<b> içinde — vurgu anlamını yitirir (≤%15)`);
  else rep.pass('seo.text.strong-overuse', `%${(ratio * 100).toFixed(1)} vurgulu metin`);
}

async function run(ctx, rep) {
  http(ctx, rep);
  if (ctx.isFragment) return;
  lang(ctx, rep);
  title(ctx, rep);
  description(ctx, rep);
  canonical(ctx, rep);
  robotsMeta(ctx, rep);
  await hreflang(ctx, rep);
  viewport(ctx, rep);
  images(ctx, rep);
  strongOveruse(ctx, rep);
}

module.exports = { name, scope, run, parseRobotsRules };
