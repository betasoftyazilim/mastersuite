'use strict';

/**
 * Generators behind `node tools/seo.js gen <llms|indexnow> ...` (replace llms-generator.js and indexnow-pusher.js).
 * Both are DRY-RUN by default: they print what they would write/send. Only --write touches the disk or the network.
 *
 *   gen llms <dir|url> [--out=DIR] [--write] [--force]
 *       writes llms.txt + llms/core.md + llms/pages/index.md (same three files as before), but filled with the real
 *       site name, description and page list instead of a placeholder template. Existing files are kept unless --force.
 *   gen indexnow <host> <key> <urls.txt|sitemap-url|dir> [--out=DIR] [--write] [--endpoint=URL] [--key-location=URL]
 *       builds the IndexNow payload; --write POSTs it (Content-Type: application/json; charset=utf-8) and, with --out,
 *       also writes the <key>.txt verification file.
 */

const fs = require('fs');
const path = require('path');
const { walk, fetchUrl, readText, ensureDir } = require('../common');
const { makeReport } = require('../report');
const { fileContext, urlContext } = require('./context');
const net = require('./net');
const { collapse, trunc } = require('./html');

const PREVIEW_LINES = 25;

function pageInfo(ctx) {
  const d = ctx.doc;
  const title = d.titles[0] ? collapse(d.titles[0].text) : '';
  const dm = d.metas.find((m) => m.name === 'description');
  const h1 = d.headings.find((h) => h.level === 1);
  return { title: title || (h1 && h1.text) || '', desc: dm ? collapse(dm.content) : '' };
}

function siteName(ctx, fallback) {
  const og = ctx.doc.metas.find((m) => m.property === 'og:site_name' && m.content.trim());
  if (og) return collapse(og.content);
  for (const n of ctx.nodes) {
    const t = [].concat(n['@type'] || []);
    if ((t.includes('WebSite') || t.includes('Organization')) && typeof n.name === 'string' && n.name) return collapse(n.name);
  }
  const title = ctx.doc.titles[0] ? collapse(ctx.doc.titles[0].text) : '';
  const parts = title.split(/\s+[|–—-]\s+/).filter(Boolean);
  return parts.length ? parts[parts.length > 1 ? parts.length - 1 : 0] : fallback;
}

const TEXT = {
  tr: { arch: 'Mimariler ve Alt Linkler', core: 'Çekirdek Mimari', pages: 'Sayfalar', coreTitle: 'Çekirdek Sistem', pagesTitle: 'Sayfalar', site: 'Site', lang: 'Dil', origin: 'Kaynak', count: 'Sayfa sayısı', noDesc: 'Bu site için yapay zeka ajanları ve LLM\'lerin okuyabileceği özet.' },
  en: { arch: 'Architecture and sub-links', core: 'Core Architecture', pages: 'Pages', coreTitle: 'Core System', pagesTitle: 'Pages', site: 'Site', lang: 'Language', origin: 'Origin', count: 'Pages', noDesc: 'Summary for AI agents and LLMs reading this site.' }
};

function buildLlms(site) {
  const T = TEXT[/^tr/i.test(site.lang) ? 'tr' : 'en'];
  const summary = site.summary || T.noDesc;
  const top = site.pages.slice(0, 10);
  const line = (p) => `- [${p.title || p.url}](${p.url})${p.desc ? ': ' + trunc(p.desc, 140) : ''}`;
  const llms = [
    `# ${site.name}`, '', `> ${summary}`, '',
    `## ${T.arch}`,
    `- [${T.core}](/llms/core.md)`,
    `- [${T.pages}](/llms/pages/index.md)`,
    ...(top.length ? ['', `## ${T.pages}`, ...top.map(line)] : []), ''
  ].join('\n');
  const core = [
    `# ${T.coreTitle}`, '',
    `- ${T.site}: ${site.name}`,
    ...(site.lang ? [`- ${T.lang}: ${site.lang}`] : []),
    ...(site.origin ? [`- ${T.origin}: ${site.origin}`] : []),
    `- ${T.count}: ${site.pages.length}`, ''
  ].join('\n');
  const pages = [`# ${T.pagesTitle}`, '', ...site.pages.map(line), ''].join('\n');
  return [
    { rel: 'llms.txt', content: llms },
    { rel: path.join('llms', 'core.md'), content: core },
    { rel: path.join('llms', 'pages', 'index.md'), content: pages }
  ];
}

async function siteFromDir(dir) {
  const root = path.resolve(dir);
  const files = walk(root, { exts: ['.html', '.htm'], limit: 500, maxBytes: 3 * 1024 * 1024 });
  const site = { name: path.basename(root), summary: '', lang: '', origin: '', pages: [] };
  for (const f of files) {
    const ctx = fileContext(f, {}, root);
    if (ctx.isFragment) continue;
    const rel = path.relative(root, f).split(path.sep).join('/');
    const info = pageInfo(ctx);
    const isIndex = /^index\.html?$/i.test(rel);
    if (isIndex) {
      site.name = siteName(ctx, site.name);
      site.summary = info.desc;
      site.lang = ctx.lang;
      const canon = ctx.doc.links.find((l) => l.rels.has('canonical') && /^https?:\/\//i.test(l.href));
      if (canon) { try { site.origin = new URL(canon.href).origin; } catch { /* ignore */ } }
    }
    site.pages.push({ url: '/' + (isIndex ? '' : rel), title: info.title, desc: info.desc, isIndex });
  }
  site.pages.sort((a, b) => (b.isIndex ? 1 : 0) - (a.isIndex ? 1 : 0) || a.url.localeCompare(b.url));
  return { site, root };
}

async function siteFromUrl(target) {
  const ctx = await urlContext(target, {});
  const info = pageInfo(ctx);
  const site = { name: siteName(ctx, ctx.url.host), summary: info.desc, lang: ctx.lang, origin: ctx.origin, pages: [{ url: '/', title: info.title, desc: info.desc }] };
  try {
    const sm = await net.get(ctx.origin + '/sitemap.xml', { timeout: 12000, maxBytes: 5 * 1024 * 1024 });
    if (sm.status === 200) {
      const urls = [...sm.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]).filter((u) => u.startsWith(ctx.origin) && !/\.xml$/i.test(u));
      const seen = new Set(['/']);
      for (const u of urls.slice(0, 60)) {
        const p = new URL(u).pathname || '/';
        if (!seen.has(p)) { seen.add(p); site.pages.push({ url: p, title: '', desc: '' }); }
      }
    }
  } catch { /* sitemap optional */ }
  return { site, root: null };
}

function preview(content) {
  const lines = content.split('\n');
  return lines.slice(0, PREVIEW_LINES).join('\n') + (lines.length > PREVIEW_LINES ? `\n… (+${lines.length - PREVIEW_LINES} satır)` : '');
}

function writeFiles(files, outDir, args, rep, out) {
  for (const f of files) {
    const abs = path.join(outDir, f.rel);
    const bytes = Buffer.byteLength(f.content, 'utf8');
    const exists = fs.existsSync(abs);
    const id = 'seo.gen.llms.' + f.rel.replace(/[\\/]/g, '-').replace(/\.[a-z]+$/, '');
    if (!args.write) {
      out.push(`── ${abs} (${bytes} bayt) [yazılmayacak: --write verilmedi${exists ? '; dosya mevcut' : ''}]`, preview(f.content), '');
      rep.info(id, `yazılacaktı: ${abs} (${bytes} bayt)`);
    } else if (exists && !args.force) {
      rep.warn(id, `${abs} zaten var — atlandı (üzerine yazmak için --force)`);
    } else {
      ensureDir(path.dirname(abs));
      fs.writeFileSync(abs, f.content, 'utf8');
      rep.pass(id, `yazıldı: ${abs} (${bytes} bayt)`);
    }
  }
}

async function genLlms(args, rep, out) {
  const target = args._[2];
  if (!target) return usage(rep, 'gen llms <dir|url> [--out=DIR] [--write] [--force]');
  const isUrl = /^https?:\/\//i.test(target);
  let built;
  try {
    if (!isUrl && !fs.existsSync(target)) return usage(rep, `Hedef bulunamadı: ${target}`);
    built = isUrl ? await siteFromUrl(target) : await siteFromDir(target);
  } catch (e) { rep.fail('seo.gen.llms.source', `Kaynak okunamadı: ${trunc(e.message, 80)}`); return 1; }
  const outDir = args.out && args.out !== true ? path.resolve(String(args.out)) : built.root;
  if (!outDir) return usage(rep, 'URL hedefi için çıktı klasörü gerekli: --out=DIR');
  writeFiles(buildLlms(built.site), outDir, args, rep, out);
  return 0;
}

// ---------------------------------------------------------------- IndexNow
async function collectUrls(source, host) {
  if (/^https?:\/\//i.test(source)) {
    if (/sitemap|\.xml(\?|$)/i.test(source)) {
      const r = await net.get(source, { timeout: 15000, maxBytes: 20 * 1024 * 1024 });
      if (r.status !== 200) throw new Error(`sitemap HTTP ${r.status}`);
      return [...r.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
    }
    return [source];
  }
  const abs = path.resolve(source);
  const st = fs.statSync(abs);
  if (st.isDirectory()) {
    return walk(abs, { exts: ['.html', '.htm'], limit: 10000 }).map((f) => {
      const rel = path.relative(abs, f).split(path.sep).join('/');
      return `https://${host}/${/^index\.html?$/i.test(rel) ? '' : rel.replace(/\/index\.html?$/i, '/')}`;
    });
  }
  return readText(abs).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

async function genIndexNow(args, rep, out) {
  const [host, key, source] = args._.slice(2);
  if (!host || !key || !source) return usage(rep, 'gen indexnow <host> <key> <urls.txt|sitemap-url|dir> [--out=DIR] [--write]');
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host) || host.indexOf('.') === -1) return usage(rep, `Geçersiz host: ${host}`);
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) return usage(rep, 'IndexNow anahtarı 8-128 karakter, yalnız harf/rakam/tire olmalı');

  let raw;
  try { raw = await collectUrls(source, host); }
  catch (e) { rep.fail('seo.gen.indexnow.source', `URL listesi okunamadı: ${trunc(e.message, 80)}`); return 1; }
  const urls = [];
  let foreign = 0;
  for (const u of new Set(raw)) {
    try {
      const x = new URL(u);
      if (x.host.toLowerCase() !== host.toLowerCase()) { foreign++; continue; }
      urls.push(x.toString());
    } catch { foreign++; }
  }
  if (urls.length > 10000) { rep.warn('seo.gen.indexnow.limit', `${urls.length} URL — IndexNow isteği başına en fazla 10000, fazlası kesildi`); urls.length = 10000; }
  if (foreign) rep.warn('seo.gen.indexnow.host', `${foreign} URL ${host} konağına ait değil — çıkarıldı`);
  if (!urls.length) { rep.fail('seo.gen.indexnow.urls', 'Gönderilecek geçerli URL yok'); return 1; }

  const payload = { host, key, keyLocation: (args['key-location'] && args['key-location'] !== true) ? String(args['key-location']) : `https://${host}/${key}.txt`, urlList: urls };
  const body = JSON.stringify(payload);
  const endpoint = args.endpoint && args.endpoint !== true ? String(args.endpoint) : 'https://api.indexnow.org/indexnow';
  out.push(`IndexNow: ${urls.length} URL → ${host} (anahtar ${key.slice(0, 4)}…, ${Buffer.byteLength(body)} bayt)`, ...urls.slice(0, 5).map((u) => '  ' + u), urls.length > 5 ? `  … (+${urls.length - 5})` : '', `Uç nokta: ${endpoint}`, '');
  rep.info('seo.gen.indexnow.payload', `${urls.length} URL hazır`);

  const keyOut = args.out && args.out !== true ? path.join(path.resolve(String(args.out)), key + '.txt') : null;
  if (!args.write) {
    out.push(`[gönderilmedi: --write verilmedi]${keyOut ? ` ${keyOut} yazılmayacak` : ''}`);
    rep.info('seo.gen.indexnow.send', 'kuru çalıştırma — göndermek için --write');
    return 0;
  }
  if (keyOut) { ensureDir(path.dirname(keyOut)); fs.writeFileSync(keyOut, key, 'utf8'); rep.pass('seo.gen.indexnow.keyfile', `yazıldı: ${keyOut}`); }
  try {
    const r = await net.deadline(fetchUrl(endpoint, {
      method: 'POST', timeout: 20000, body,
      headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json; charset=utf-8', 'Content-Length': String(Buffer.byteLength(body)) }
    }), 25000, 'timeout');
    const why = { 400: 'geçersiz biçim', 403: 'anahtar doğrulanamadı (key dosyası yayında mı?)', 422: 'URL\'ler host ile veya anahtar ile uyuşmuyor', 429: 'çok fazla istek' }[r.status];
    if (r.status === 200 || r.status === 202) rep.pass('seo.gen.indexnow.send', `HTTP ${r.status} — ${urls.length} URL iletildi${r.status === 202 ? ' (anahtar doğrulaması bekleniyor)' : ''}`);
    else rep.fail('seo.gen.indexnow.send', `HTTP ${r.status}${why ? ' — ' + why : ''}`);
  } catch (e) { rep.fail('seo.gen.indexnow.send', `Gönderim başarısız: ${trunc(e.message, 60)}`); }
  return 0;
}

function usage(rep, msg) {
  rep.fail('seo.gen.usage', msg);
  return 2;
}

/** Entry point. Returns { rep, out, code } — code 2 = usage error. */
async function runGen(args) {
  const rep = makeReport('SEO GEN — ' + (args._[1] || ''));
  const out = [];
  let code;
  const kind = args._[1];
  if (kind === 'llms') code = await genLlms(args, rep, out);
  else if (kind === 'indexnow') code = await genIndexNow(args, rep, out);
  else code = usage(rep, 'Bilinmeyen üretici. Kullanım: gen llms <dir|url> | gen indexnow <host> <key> <kaynak>');
  return { rep, out, code };
}

module.exports = { runGen };
