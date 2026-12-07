'use strict';

/**
 * Directory scan: runs the page modules on every HTML file, then folds the per-file rows into ONE row per
 * (check id, status) so a 200-page site produces a short report instead of 200 copies of the same warning.
 * Replaces seo-folder-scanner.js / seo-checker.js and adds cross-page checks: duplicate <title>/description and
 * orphan pages (nobody links to them).
 *
 * Capped for speed: --max-files (default 200), files over 3 MB are skipped, origin/live modules never run here.
 */

const path = require('path');
const { walk } = require('../common');
const { IGNORE_DIRS, isAmbiguousGenerated } = require('../language_map');
const { makeReport } = require('../report');
const { fileContext } = require('./context');
const { runModules } = require('./index');
const { collapse, list, trunc } = require('./html');

const ORDER = { FAIL: 0, MANUAL: 1, WARN: 2, SKIPPED: 3, INFO: 4, PASS: 5 };

function fold(map, id, status, file, msg) {
  const key = id + '|' + status;
  let g = map.get(key);
  if (!g) { g = { id, status, msg, files: [] }; map.set(key, g); }
  g.files.push(file);
}

async function scanDir(dir, args, moduleNames, rep) {
  const root = path.resolve(dir);
  const exts = (args.ext && args.ext !== true ? String(args.ext).split(',') : ['.html', '.htm']).map((e) => (e.startsWith('.') ? e : '.' + e).toLowerCase());
  const maxFiles = Math.max(1, parseInt(args['max-files'] || '200', 10) || 200);
  // Only unambiguous build folders are pruned while walking; cache/ storage/ build/ ... count as generated per file (project marker beside them).
  let all = walk(root, { exts, ignore: IGNORE_DIRS, limit: maxFiles + 1 + 2000, maxBytes: 3 * 1024 * 1024 });
  const generated = new Map();
  all = all.filter((f) => {
    const dir = isAmbiguousGenerated(f, root);
    if (dir) generated.set(dir, (generated.get(dir) || 0) + 1);
    return !dir;
  });
  const files = all.slice(0, maxFiles);
  if (!files.length) { rep.warn('seo.scan.empty', `${root} altında ${exts.join('/')} dosyası bulunamadı`); return; }
  if (all.length > maxFiles) rep.warn('seo.scan.cap', `Üst sınır ${maxFiles} dosya — kalanlar taranmadı (--max-files=N ile artırın)`);

  const groups = new Map();
  const titles = new Map(); const descs = new Map();
  const inbound = new Set();
  const pages = [];
  const rel = (f) => path.relative(root, f).split(path.sep).join('/');

  for (const file of files) {
    let ctx;
    try { ctx = fileContext(file, args, root); }
    catch (e) { fold(groups, 'seo.scan.read', 'SKIPPED', rel(file), `Okunamadı: ${trunc(e.message, 60)}`); continue; }
    const tmp = makeReport(file);
    await runModules(ctx, tmp, moduleNames);
    for (const r of tmp.rows()) fold(groups, r.id, r.status, rel(file), r.msg);

    const d = ctx.doc;
    // A template without <html>/doctype is a layout or partial (head.php, layouts/main.php): nobody links to it and its
    // <title> is an echo, so it is neither an orphan candidate nor a duplicate-title candidate.
    const partial = ctx.isTemplate && d.htmlAt < 0 && !d.doctype;
    if (!ctx.isFragment && !partial) {
      pages.push(file);
      const t = d.titles[0] && !d.titles[0].dynamic ? collapse(d.titles[0].text) : '';
      if (t) { if (!titles.has(t)) titles.set(t, []); titles.get(t).push(rel(file)); }
      const dm = d.metas.find((m) => m.name === 'description');
      const dc = dm && !dm.dynamic ? collapse(dm.content) : '';
      if (dc) { if (!descs.has(dc)) descs.set(dc, []); descs.get(dc).push(rel(file)); }
    }
    for (const t of ctx.out.linkTargets || []) if (t !== file) inbound.add(t);
  }

  const N = files.length;
  const rows = [];
  for (const g of groups.values()) {
    const n = g.files.length;
    const eg = list(g.files, 3);
    const msg = g.status === 'PASS' || g.status === 'INFO'
      ? `${n}/${N} dosya${g.status === 'INFO' ? ': ' + g.msg : ''}`
      : `${n}/${N} dosya: ${g.msg} (${eg})`;
    rows.push({ status: g.status, id: g.id, msg });
  }

  const dupRow = (map, id, label) => {
    const dups = [...map].filter(([, f]) => f.length > 1);
    if (dups.length) rows.push({ status: 'WARN', id, msg: `${dups.length} yinelenen ${label}: ${list(dups, 2, ([t, f]) => `"${trunc(t, 35)}" → ${list(f, 2)}`)}` });
  };
  dupRow(titles, 'seo.scan.dup-title', '<title>');
  dupRow(descs, 'seo.scan.dup-description', 'meta description');

  if (moduleNames.includes('links') && pages.length > 1) {
    const orphans = pages.filter((p) => !inbound.has(p) && !/^index\.(html?|php)$/i.test(path.basename(p)));
    if (orphans.length) rows.push({ status: 'WARN', id: 'seo.links.orphan', msg: `${orphans.length} yetim sayfa (başka sayfadan link almıyor): ${list(orphans, 3, (p) => rel(p))}` });
  }

  rows.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  for (const r of rows) rep[r.status.toLowerCase()](r.id, r.msg);
  if (generated.size) rep.info('seo.scan.generated', `${[...generated.values()].reduce((a, b) => a + b, 0)} dosya üretilmiş klasör olarak atlandı (${[...generated].map(([k, v]) => `${k}/: ${v}`).join(', ')}) — yanında proje dosyası (package.json, composer.json, *.csproj ...) var`);
  rep.info('seo.scan.summary', `${N} dosya tarandı: ${root}`);
}

module.exports = { scanDir };
