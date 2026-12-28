#!/usr/bin/env node
'use strict';

/**
 * seo.js — the ONE SEO / web audit tool of this plugin (replaces seo_audit.js, seo_html_audit.js, seo_schema_check.js,
 * seo_pagespeed_check.js and scripts/{audit_engine_v3, schema_validator, heading_semantics_check, opengraph_check,
 * internal_link_check, sitemap_robots_check, web_vitals_hints, dom_utf8_full_test, seo-checker, seo-folder-scanner,
 * indexnow-pusher, llms-generator}.js). Checks live in tools/lib/seo/*.js, one module per concern.
 *
 *   node tools/seo.js <url|file|dir> [--only=html,schema,...] [--skip=geo] [--live] [--json] [--verbose]
 *   node tools/seo.js gen llms <dir|url> [--out=DIR] [--write] [--force]
 *   node tools/seo.js gen indexnow <host> <key> <urls.txt|sitemap-url|dir> [--out=DIR] [--write]
 *
 * Exit code: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const { buildContext } = require('./lib/seo/context');
const { MODULES, PAGE, ALL, runModules } = require('./lib/seo/index');
const { scanDir } = require('./lib/seo/scan');
const { runGen } = require('./lib/seo/gen');

// `node tools/seo.js ... | head` closes the pipe early; that must not crash the tool.
process.stdout.on('error', () => {});

const VALUE_FLAGS = new Set(['only', 'skip', 'key', 'strategy', 'depth', 'max-links', 'max-urls', 'max-files', 'ext', 'out', 'endpoint', 'key-location']);

const USAGE = `Kullanım:
  node tools/seo.js <url|dosya|klasör> [--only=${ALL.join(',')}] [--skip=geo] [--live] [--json] [--verbose]
  node tools/seo.js gen llms <klasör|url> [--out=DIR] [--write] [--force]
  node tools/seo.js gen indexnow <host> <anahtar> <urls.txt|sitemap-url|klasör> [--out=DIR] [--write]
Modüller: html (başlık/meta/canonical/robots/hreflang/görsel), social (OG/Twitter), headings, schema (JSON-LD),
  links (iç link + çapa metni), vitals (statik CWV + 14KB bütçe), dom (UTF-8/BOM/etiket dengesi), geo (LLMO/AEO/RAG),
  discover (Google Discover/Haberler: max-image-preview:large, 1200px+, RSS/WebSub, NewsArticle/NewsMediaOrganization),
  robots (robots.txt/sitemap/llms.txt — yalnız URL), psi (--live; PSI_API_KEY veya --key=)
Seçenekler: --depth=N --max-links=N (iç link taraması), --max-urls=N (sitemap örneği), --max-files=N --ext=.html,.php (klasör taraması),
  --strategy=mobile|desktop (psi). Çıkış: 0 = FAIL yok, 1 = FAIL var, 2 = kullanım hatası.`;

/** Lets "--only html,schema" work like "--only=html,schema" (parseArgs only understands the = form). */
function normalizeArgv(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && !a.includes('=') && VALUE_FLAGS.has(a.slice(2)) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      out.push(a + '=' + argv[++i]);
    } else out.push(a);
  }
  return out;
}

function finish(code) {
  // Flush stdout first, then leave without waiting for any still-pending sockets.
  process.stdout.write('', () => process.exit(code));
}

function csv(v) { return v && v !== true ? String(v).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : []; }

/** Picks the module list for a target kind; returns { names } or { error }. */
function selectModules(args, kind) {
  const only = csv(args.only);
  const unknown = only.filter((n) => !MODULES[n]);
  if (unknown.length) return { error: `Bilinmeyen modül: ${unknown.join(', ')} (geçerli: ${ALL.join(', ')})` };
  let names;
  if (only.length) names = only;
  else {
    names = PAGE.slice();
    if (kind === 'url') names.push('robots');
    if (args.live) names.push('psi');
  }
  if (args.live && !names.includes('psi')) names.push('psi');
  const skip = new Set(csv(args.skip));
  for (const n of ALL) if (args[n] === false) skip.add(n); // --no-geo
  names = names.filter((n) => !skip.has(n));
  if (kind === 'dir') names = names.filter((n) => MODULES[n].scope === 'page');
  return { names };
}

async function main() {
  const args = parseArgs(normalizeArgv(process.argv.slice(2)));
  if (args.help || args.h) { console.log(USAGE); return finish(0); }
  const [first] = args._;
  if (!first) { console.error(USAGE); return finish(2); }

  if (first === 'gen') {
    const { rep, out, code } = await runGen(args);
    if (code === 2) { for (const r of rep.rows()) if (r.status === 'FAIL') console.error(r.msg); console.error(USAGE); return finish(2); }
    if (args.json) { console.log(JSON.stringify(rep.toJson(), null, 2)); return finish(rep.summary().fail ? 1 : code); }
    if (out.length) console.log(out.join('\n'));
    return finish(Math.max(emit(rep, args), code));
  }

  const target = first;
  const isUrl = /^https?:\/\//i.test(target);
  let kind = 'url';
  if (!isUrl) {
    let st;
    try { st = fs.statSync(path.resolve(target)); } catch { console.error(`Hedef bulunamadı: ${target}`); return finish(2); }
    kind = st.isDirectory() ? 'dir' : 'file';
  }
  const sel = selectModules(args, kind);
  if (sel.error) { console.error(sel.error); return finish(2); }
  if (!sel.names.length) { console.error('Çalıştırılacak modül kalmadı (--only/--skip).'); return finish(2); }

  const rep = makeReport(`SEO — ${kind === 'dir' ? path.resolve(target) : target} [${sel.names.join(',')}]`);

  if (kind === 'dir') {
    await scanDir(target, args, sel.names, rep);
  } else {
    let ctx;
    try { ctx = await buildContext(target, args); }
    catch (e) {
      rep.fail('seo.http.fetch', `Sayfa alınamadı: ${String(e && e.message).slice(0, 120)}`);
      return finish(emit(rep, args));
    }
    await runModules(ctx, rep, sel.names);
  }
  return finish(emit(rep, args));
}

main().catch((e) => { console.error('HATA:', e && e.message ? e.message : e); finish(2); });
