'use strict';

/**
 * Module "robots" — origin-level crawl surfaces, http(s) URLs only:
 * robots.txt (group-aware), sitemap.xml (+ index, gzip, sampled URL status), llms.txt, agent-card.json, ai-plugin.json.
 * Merges sitemap_robots_check.js and the live-endpoint half of dom_utf8_full_test.js.
 *
 * Improvements over the originals:
 *  - robots.txt is parsed into user-agent groups; only the group that applies to Googlebot (or *) can FAIL.
 *    The old regex flagged "Disallow: /" in ANY group, e.g. a harmless "User-agent: BadBot" block.
 *  - several groups naming the same user agent are MERGED (Google: "their rules are merged into one group")
 *  - rule paths and the tested path are compared percent-encoded (a raw "/ürün/" rule matches /%C3%BC...);
 *    specificity is the length of the (escaped) pattern including "*" and "$"; LF, CRLF and CR line ends; content past
 *    500 KiB is ignored (and reported)
 *  - the audited page path is tested against the Googlebot group (longest-match, wildcards, Allow wins ties)
 *  - a missing robots.txt is WARN (Google treats it as "allow all"); a 5xx robots.txt is FAIL (Google backs off);
 *    HTTP 429 is "temporarily unavailable", never "no robots.txt"
 *  - soft-404s (HTML served for /llms.txt etc.) count as missing
 *  - sitemap URLs are sampled evenly across the list instead of "the first N"; the 50,000-URL / 50 MB limits are
 *    checked per sitemap file (an index of three 30,000-URL files is fine); *.gz sitemaps are decompressed; every
 *    <lastmod> must be a W3C datetime; 401/403/429/5xx answers are "could not verify", only 404/410 and friends fail
 *  - with --depth>=1 the sitemap URLs that the crawl never saw linked are reported as orphans (links.js feeds ctx.out)
 */

const zlib = require('zlib');
const net = require('./net');
const { trunc, list, normalizeUrl, sameUrl } = require('./html');

const name = 'robots';
const scope = 'origin';

const BOTS = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot'];
const MAX_SITEMAP_URLS = 50000;
const MAX_SITEMAP_BYTES = 50 * 1024 * 1024; // uncompressed, per sitemaps.org
const MAX_ROBOTS_BYTES = 512000; // 500 KiB, Google
const BOM_RE = new RegExp('^' + String.fromCharCode(0xfeff));
const W3C_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)?)?)?)?$/;

function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let cur = null; let lastWasAgent = false;
  let body = String(text || '').replace(BOM_RE, '');
  // Google ignores everything past 500 KiB.
  if (body.length > MAX_ROBOTS_BYTES / 4 && Buffer.byteLength(body) > MAX_ROBOTS_BYTES) body = Buffer.from(body, 'utf8').subarray(0, MAX_ROBOTS_BYTES).toString('utf8');
  for (const raw of body.split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const field = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (field === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (field === 'allow' || field === 'disallow') {
      if (cur && groups.length < 500 && cur.rules.length < 5000) cur.rules.push({ allow: field === 'allow', path: value });
      lastWasAgent = false;
    } else if (field === 'sitemap') { sitemaps.push(value); lastWasAgent = false; } else lastWasAgent = false;
  }
  return { groups, sitemaps };
}

/** Rules that apply to `bot`: ALL groups naming it are merged; the `*` groups (also merged) only when none names it. */
function groupFor(groups, bot) {
  const b = bot.toLowerCase();
  let picked = groups.filter((g) => g.agents.includes(b));
  if (!picked.length) picked = groups.filter((g) => g.agents.includes('*'));
  if (!picked.length) return null;
  return { agents: picked[0].agents, rules: [].concat(...picked.map((g) => g.rules)) };
}

/** Percent-encodes non-ASCII (UTF-8 bytes, upper-case hex) and upper-cases existing %xx; "*" and "$" survive. */
function normPath(p) {
  let out = '';
  for (const ch of String(p)) {
    if (ch.codePointAt(0) > 0x7f) { for (const b of Buffer.from(ch, 'utf8')) out += '%' + b.toString(16).toUpperCase().padStart(2, '0'); } else out += ch;
  }
  return out.replace(/%([0-9a-f]{2})/gi, (m, h) => '%' + h.toUpperCase());
}

const regexCache = new Map();
function ruleRegex(pattern) {
  let re = regexCache.get(pattern);
  if (!re) {
    const body = pattern.slice(0, 2000).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*');
    re = new RegExp('^' + body.replace(/\\\$$/, '$'));
    regexCache.set(pattern, re);
  }
  return re;
}

/** Longest-match rule evaluation (length of the escaped pattern, "*" included); Allow wins ties. Empty Disallow allows everything. */
function allowed(group, pathname) {
  if (!group) return true;
  const target = normPath(pathname);
  let best = null;
  for (const r of group.rules) {
    if (!r.path) continue;
    const pat = normPath(r.path);
    let re;
    try { re = ruleRegex(pat); } catch { continue; }
    if (!re.test(target)) continue;
    const len = pat.length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
  }
  return best ? best.allow : true;
}

async function robotsTxt(ctx, rep, state) {
  const origin = ctx.origin;
  let r;
  try { r = await net.get(origin + '/robots.txt', { timeout: 12000, maxBytes: 1024 * 1024 }); }
  catch (e) { rep.warn('seo.robots.txt', `robots.txt alınamadı: ${trunc(e.message, 50)}`); return; }
  if (r.status >= 500) { rep.fail('seo.robots.txt', `robots.txt HTTP ${r.status} — Googlebot siteyi geçici olarak engelli sayar`); return; }
  if (r.status === 429) {
    const ra = r.headers && r.headers['retry-after'];
    rep.warn('seo.robots.txt', `robots.txt geçici olarak alınamadı (HTTP 429${ra ? `, Retry-After ${trunc(ra, 20)}` : ''}) — kural durumu bilinmiyor, "her şeye izin" varsayılmadı`);
    return;
  }
  if (r.status !== 200 || !r.body.trim() || /^\s*<(!doctype|html)/i.test(r.body)) {
    rep.warn('seo.robots.txt', `robots.txt yok (HTTP ${r.status}) — her şeye izin verilir`);
    return;
  }
  const size = Buffer.byteLength(r.body);
  rep.pass('seo.robots.txt', `robots.txt bulundu (${size} bayt)`);
  if (size > MAX_ROBOTS_BYTES) rep.warn('seo.robots.size', `robots.txt ${(size / 1024).toFixed(0)} KiB (>500 KiB): fazlası Googlebot tarafından yok sayılır`);
  const parsed = parseRobots(r.body);
  state.sitemaps = parsed.sitemaps;

  const pathname = ctx.url.pathname + ctx.url.search;
  const blocked = [];
  for (const bot of BOTS) {
    const g = groupFor(parsed.groups, bot);
    if (!allowed(g, '/')) blocked.push({ bot, what: 'tüm site' });
    else if (!allowed(g, pathname)) blocked.push({ bot, what: 'bu sayfa' });
  }
  const google = blocked.find((b) => b.bot === 'Googlebot');
  const others = blocked.filter((b) => b.bot !== 'Googlebot');
  if (google) rep.fail('seo.robots.access', `Googlebot engelli (${google.what}) — robots.txt Disallow kuralı dizine eklemeyi engeller`);
  else if (others.length) rep.warn('seo.robots.access', `Engelli tarayıcılar: ${list(others, 5, (b) => `${b.bot} (${b.what})`)}`);
  else rep.pass('seo.robots.access', `${BOTS.join(', ')} erişebilir`);

  if (!parsed.sitemaps.length) rep.warn('seo.robots.sitemap-decl', 'robots.txt içinde Sitemap: satırı yok');
  else if (parsed.sitemaps.some((s) => !/^https?:\/\//i.test(s))) rep.warn('seo.robots.sitemap-decl', 'Sitemap: satırı mutlak URL olmalı');
  else rep.pass('seo.robots.sitemap-decl', `${parsed.sitemaps.length} sitemap bildirimi`);
}

function locs(xml) {
  const out = [];
  const re = /<loc>\s*([^<\s][^<]*?)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml)) && out.length < 200000) out.push(m[1].replace(/&amp;/g, '&'));
  return out;
}

/** One sitemap file as text: gzip is detected by its magic bytes (a *.gz file, or a gzip body without Content-Encoding). */
async function fetchSitemap(url) {
  const r = await net.getBuffer(url, { timeout: 20000, maxBytes: MAX_SITEMAP_BYTES + 1 });
  const out = { status: r.status, headers: r.headers, body: '', bytes: r.buffer.length, tooBig: r.truncated, gz: false, error: null };
  if (r.status !== 200) return out;
  let buf = r.buffer;
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    try { buf = zlib.gunzipSync(buf, { maxOutputLength: MAX_SITEMAP_BYTES + 1 }); out.gz = true; }
    catch (e) {
      if (e && e.code === 'ERR_BUFFER_TOO_LARGE') out.tooBig = true; else out.error = 'gzip açılamadı';
      buf = Buffer.alloc(0);
    }
  }
  out.bytes = buf.length;
  if (buf.length > MAX_SITEMAP_BYTES) out.tooBig = true;
  out.body = buf.toString('utf8').replace(BOM_RE, '');
  return out;
}

async function fetchSitemapRetry(url) {
  let r = await fetchSitemap(url);
  if (net.classify(r.status, r.headers) === 'server') {
    await new Promise((resolve) => setTimeout(resolve, 400));
    try { r = await fetchSitemap(url); } catch { /* keep the first answer */ }
  }
  return r;
}

async function sitemaps(ctx, rep, state) {
  const origin = ctx.origin;
  const declared = (state.sitemaps || []).filter((s) => /^https?:\/\//i.test(s));
  const list_ = declared.length ? declared.slice(0, 3) : [origin + '/sitemap.xml'];
  const urls = []; let ok = 0; const problems = []; const unverified = []; const lastmodBad = []; const limitHits = [];
  let indexTruncated = false;

  // Reads one sitemap file; for an index returns its child <loc>s (the caller reads them), else records the URLs.
  const read = async (sm, isChild) => {
    let r;
    try { r = await fetchSitemapRetry(sm); }
    catch (e) { unverified.push(`${trunc(sm, 50)} alınamadı (${trunc(e.message, 30)})`); return null; }
    const kind = net.classify(r.status, r.headers);
    const label = `${isChild ? 'alt sitemap ' : ''}${trunc(sm, isChild ? 40 : 50)}`;
    if (r.status !== 200) {
      (kind === 'broken' ? problems : unverified).push(`${label} → HTTP ${r.status}${kind === 'restricted' ? ' (erişim kısıtı)' : ''}`);
      return null;
    }
    if (r.error) { problems.push(`${label}: ${r.error}`); return null; }
    if (r.tooBig) limitHits.push(`${trunc(sm, 40)} 50 MB sınırını aşıyor`);
    if (!/<(urlset|sitemapindex)\b/i.test(r.body)) { problems.push(`${label} geçerli sitemap XML'i değil`); return null; }
    ok++;
    const isIndex = /<sitemapindex\b/i.test(r.body);
    if (isIndex && isChild) { problems.push(`${label} bir sitemap indeksi (iç içe indeks desteklenmez)`); return null; }
    const found = locs(r.body);
    if (found.length > MAX_SITEMAP_URLS) limitHits.push(`${trunc(sm, 40)}: ${found.length} ${isIndex ? 'sitemap' : 'URL'} (dosya başına ≤${MAX_SITEMAP_URLS})`);
    for (const m of r.body.matchAll(/<lastmod>\s*([^<]*?)\s*<\/lastmod>/gi)) {
      if (!m[1] || !W3C_DATE.test(m[1]) || Number.isNaN(Date.parse(m[1]))) lastmodBad.push(m[1] || '(boş)');
      if (lastmodBad.length > 50) break;
    }
    if (isIndex) return { children: found };
    urls.push(...found);
    return null;
  };

  for (const sm of list_) {
    const idx = await read(sm, false);
    if (idx && idx.children) {
      if (idx.children.length > 5) indexTruncated = true;
      for (const sub of idx.children.slice(0, 5)) await read(sub, true);
    }
  }
  // A sitemap we only guessed at (/sitemap.xml) being absent is advisory; a declared one that is broken is a defect.
  if (problems.length) (!declared.length && !ok ? rep.warn : rep.fail)('seo.sitemap.valid', list(problems, 3));
  else if (ok) rep.pass('seo.sitemap.valid', `${ok} sitemap dosyası, ${urls.length} URL`);
  if (unverified.length) rep.warn('seo.sitemap.unverified', `Doğrulanamadı (erişim kısıtı / sunucu hatası / ağ — bozuk sayılmadı): ${list(unverified, 3)}`);
  if (limitHits.length) rep.warn('seo.sitemap.limits', list(limitHits, 3));
  if (!urls.length) return;
  rep.info('seo.sitemap.total', `${ok} sitemap dosyası, toplam ${urls.length} URL${indexTruncated ? ' (indeksin ilk 5 alt dosyası okundu)' : ''}`);

  const dups = urls.length - new Set(urls).size;
  if (dups) rep.warn('seo.sitemap.duplicate', `${dups} yinelenen <loc>`);
  const host = ctx.url.host.toLowerCase();
  const foreign = urls.filter((u) => { try { return new URL(u).host.toLowerCase() !== host; } catch { return true; } });
  if (foreign.length) rep.warn('seo.sitemap.host', `${foreign.length} URL farklı konakta: ${list(foreign, 2, (u) => trunc(u, 45))}`);
  if (ctx.url.protocol === 'https:' && urls.some((u) => /^http:\/\//i.test(u))) rep.warn('seo.sitemap.scheme', 'https sitede http:// URL\'ler var');
  if (lastmodBad.length) rep.warn('seo.sitemap.lastmod', `${lastmodBad.length} geçersiz/boş <lastmod> (W3C datetime: YYYY-AA-GG veya tam zaman): ${list([...new Set(lastmodBad)], 2, (x) => trunc(x, 20))}`);

  const maxUrls = Math.max(1, parseInt(ctx.args['max-urls'] || '40', 10) || 40);
  // Never probe foreign hosts from a sitemap (they are reported by seo.sitemap.host instead).
  const uniq = [...new Set(urls)].filter((u) => { try { return new URL(u).host.toLowerCase() === host; } catch { return false; } });

  // Orphans: sitemap URLs that the crawl (links module, --depth>=1) never saw linked from a crawled page.
  if (ctx.out.crawlLinked && ctx.out.crawlDepth >= 1) {
    const orphans = uniq.filter((u) => !ctx.out.crawlLinked.has(normalizeUrl(u)) && !sameUrl(u, ctx.finalUrl));
    const capped = ctx.out.crawlCapped || indexTruncated;
    if (!orphans.length) rep.pass('seo.links.orphan', `Sitemap URL'lerinin hepsi taranan ${ctx.out.crawlPages} sayfadan linkli`);
    else (capped ? rep.info : rep.warn)('seo.links.orphan', `${orphans.length} sitemap URL'si taranan ${ctx.out.crawlPages} sayfadan link almıyor${capped ? ' (tarama sınırlandı: --max-links/--depth artırın, sonuç kesin değil)' : ''}: ${list(orphans, 3, (u) => trunc(u, 50))}`);
  }

  const step = Math.max(1, uniq.length / maxUrls);
  const picked = [];
  for (let i = 0; i < uniq.length && picked.length < maxUrls; i += step) picked.push(uniq[Math.floor(i)]);
  const probed = await net.pmap(picked, 3, (u) => net.probeRetry(u), Date.now() + 60000); // 60 s overall budget
  const sample = picked.filter((_, i) => probed[i]);
  const res = probed.filter(Boolean);
  if (sample.length < picked.length) rep.warn('seo.sitemap.budget', `${picked.length - sample.length} örnek URL 60 sn zaman bütçesi nedeniyle denetlenmedi`);
  if (!res.length) return;
  const kinds = res.map((r) => net.classify(r.status, r.headers));
  const unverifiedKinds = new Set(['error', 'restricted', 'server']);
  if (kinds.every((k) => unverifiedKinds.has(k))) { rep.skipped('seo.sitemap.sample', `${res.length} örnek URL doğrulanamadı (ağ / erişim kısıtı / sunucu hatası)`); return; }
  const pairs = sample.map((u, i) => [u, res[i], kinds[i]]);
  const bad = pairs.filter(([, , k]) => k === 'broken');
  const unver = pairs.filter(([, , k]) => unverifiedKinds.has(k));
  const redirected = pairs.filter(([u, r, k]) => k === 'ok' && normalizeUrl(u) !== normalizeUrl(r.url));
  if (bad.length) rep.fail('seo.sitemap.sample', `${sample.length} örnekten ${bad.length}'i hatalı: ${list(bad, 3, ([u, r]) => `${r.status || 'erişilemedi'} ${trunc(u, 45)}`)}`);
  else if (redirected.length) rep.warn('seo.sitemap.sample', `${redirected.length}/${sample.length} örnek URL yönlendiriyor: ${list(redirected, 2, ([u]) => trunc(u, 45))}`);
  else if (!unver.length) rep.pass('seo.sitemap.sample', `${sample.length} örnek URL HTTP 200`);
  if (unver.length) rep.warn('seo.sitemap.sample-unverified', `${unver.length}/${sample.length} örnek URL doğrulanamadı (erişim kısıtı / sunucu hatası / ağ — bozuk sayılmadı): ${list(unver, 3, ([u, r]) => `${r.status || 'erişilemedi'} ${trunc(u, 40)}`)}`);
}

async function llmSurfaces(ctx, rep) {
  const origin = ctx.origin;
  const fetchSurface = async (p) => {
    try {
      const r = await net.get(origin + p, { timeout: 10000 });
      const soft404 = /^\s*<(!doctype|html)/i.test(r.body) || /text\/html/i.test(r.headers['content-type'] || '');
      return { r, found: r.status === 200 && r.body.trim() && !soft404 };
    } catch (e) { return { err: e.message }; }
  };
  const [llms, full, card, plugin] = await Promise.all(['/llms.txt', '/llms-full.txt', '/.well-known/agent-card.json', '/.well-known/ai-plugin.json'].map(fetchSurface));

  if (llms.err) rep.warn('seo.llm.llms-txt', `/llms.txt alınamadı: ${trunc(llms.err, 40)}`);
  else if (!llms.found) rep.warn('seo.llm.llms-txt', '/llms.txt yok');
  else {
    const body = llms.r.body;
    const issues = [];
    if (!/^\s*#\s+\S/.test(body)) issues.push('H1 başlığı yok');
    if (!/^\s*>\s*\S/m.test(body)) issues.push('blockquote özeti yok');
    if (!/\[[^\]]+\]\([^)\s]+\)/.test(body)) issues.push('markdown bağlantısı yok');
    if (issues.length) rep.warn('seo.llm.llms-txt', `/llms.txt eksik: ${issues.join(', ')}`);
    else rep.pass('seo.llm.llms-txt', `/llms.txt geçerli (${body.length} bayt)`);
  }
  if (!full.err && full.found) rep.pass('seo.llm.llms-full', '/llms-full.txt mevcut'); else rep.info('seo.llm.llms-full', '/llms-full.txt yok');

  const jsonSurface = (res, id, label, validate) => {
    if (res.err || !res.found) { rep.info(id, `${label} yok`); return; }
    try { const j = JSON.parse(res.r.body); const msg = validate(j); if (msg) rep.warn(id, `${label}: ${msg}`); else rep.pass(id, `${label} geçerli`); }
    catch { rep.warn(id, `${label} geçerli JSON değil`); }
  };
  jsonSurface(card, 'seo.llm.agent-card', '/.well-known/agent-card.json', (j) => (j && (j.name || j['@type'] === 'AgentCard') ? '' : '"name" alanı yok'));
  jsonSurface(plugin, 'seo.llm.ai-plugin', '/.well-known/ai-plugin.json', () => '');
}

async function run(ctx, rep) {
  if (!ctx.isUrl) { rep.skipped('seo.robots.scope', 'robots/sitemap/llms denetimi yalnız http(s) URL için çalışır'); return; }
  const state = { sitemaps: [] };
  await robotsTxt(ctx, rep, state);
  await sitemaps(ctx, rep, state);
  await llmSurfaces(ctx, rep);
}

module.exports = { name, scope, run, parseRobots, groupFor, allowed, normPath, W3C_DATE };
