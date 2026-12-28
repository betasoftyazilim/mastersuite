#!/usr/bin/env node
'use strict';

/**
 * Engine 6 — Observability Report & Portable Memory Backup/Restore.
 * Combines lessons health, MCP tool latency/error metrics (mcp_metrics.js),
 * and open skill-gap counts (feedback-queue.md). Zero LLM tokens.
 *
 * Usage:
 *   node tools/memory_report.js [--project=<dir>] [--json]
 *   node tools/memory_report.js --html=<file.html> [--project=<dir>]
 *   node tools/memory_report.js --export=<file.json> [--scope=global|project] [--project=<dir>]
 *   node tools/memory_report.js --import=<file.json> [--scope=global|project] [--project=<dir>]
 */

const fs = require('fs');
const path = require('path');
const brain = require('./lib/brain');
const mcpMetrics = require('./mcp_metrics');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_QUEUE = path.join(ROOT, 'skills', 'qa', 'bug-reports', 'feedback-queue.md');

function parseFlags(argv) {
  const f = {};
  for (const a of argv) {
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
    else f[a.slice(2)] = true;
  }
  return f;
}

function countOpenGaps(queueFile = DEFAULT_QUEUE) {
  if (!fs.existsSync(queueFile)) return 0;
  let open = 0;
  for (const line of brain.noBom(fs.readFileSync(queueFile, 'utf8')).split(/\r?\n/)) {
    if (/^\|\s*GAP-|\|\s*BUG-|\|\s*QA-/i.test(line) && /\|\s*AÇIK\s*\|/i.test(line)) open++;
  }
  return open;
}

function summarizeLessons(list) {
  const categories = {};
  for (const l of list) {
    const k = l.category || 'genel';
    categories[k] = (categories[k] || 0) + 1;
  }
  return {
    total: list.length,
    active: list.filter((l) => !brain.isSuppressed(l)).length,
    archived: list.filter((l) => l.archived).length,
    promoted: list.filter(brain.shouldPromote).length,
    downvoted: list.filter((l) => (Number(l.downvotes) || 0) > 0).length,
    stale: list.filter((l) => brain.isStale(l)).length,
    categories,
  };
}

function buildReport(projectDir = null) {
  const globalList = brain.loadLessons('global', null, { noSeed: true });
  const projectList = brain.loadLessons('project', projectDir);
  const metrics = mcpMetrics.summarize();
  return {
    generatedAt: new Date().toISOString(),
    global: summarizeLessons(globalList),
    project: summarizeLessons(projectList),
    openSkillGaps: countOpenGaps(),
    mcpCalls: metrics.total,
    topTools: metrics.tools.slice(0, 5),
  };
}

function exportLessons(file, scope = 'global', projectDir = null) {
  const list = brain.loadLessons(scope, projectDir, { noSeed: true }).map((l) => {
    const { _scope, ...rest } = l;
    return rest;
  });
  const payload = { version: 1, scope, exportedAt: new Date().toISOString(), count: list.length, lessons: list };
  const target = path.resolve(file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(payload, null, 2), 'utf8');
  return { file: target, count: list.length, scope };
}

function importLessons(file, scope = 'global', projectDir = null) {
  const src = path.resolve(file);
  if (!fs.existsSync(src)) throw new Error(`Dosya bulunamadı: ${src}`);
  const parsed = JSON.parse(brain.noBom(fs.readFileSync(src, 'utf8')));
  const incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.lessons) ? parsed.lessons : null);
  if (!incoming) throw new Error('Geçersiz yedek formatı (lessons dizisi bulunamadı).');
  const current = brain.loadLessons(scope, projectDir, { noSeed: true });
  const merged = brain.mergeLessons(current, incoming);
  brain.saveLessons(merged.list, scope, projectDir);
  return { file: src, scope, added: merged.added, merged: merged.merged, total: merged.list.length };
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readRecentApprovals(limit = 10) {
  const file = path.join(brain.globalStoreDir(), 'brain-approvals.jsonl');
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of brain.noBom(fs.readFileSync(file, 'utf8')).split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* skip */ }
  }
  return out.slice(-limit).reverse();
}

/** Generates a Semantic HTML5 report with external CSS (zero inline CSS/JS/SVG, UTF-8 without BOM). */
function writeHtmlReport(file, projectDir = null) {
  const target = path.resolve(file);
  const cssName = path.basename(target, path.extname(target)) + '.css';
  const cssPath = path.join(path.dirname(target), cssName);
  const rep = buildReport(projectDir);
  const dirs = brain.selectDirectivesForContext({ projectDir, limit: 20 });
  const approvals = readRecentApprovals(10);

  const css = [
    ':root { --bg: #f4f6fb; --card: #ffffff; --ink: #0f172a; --muted: #475569; --line: #cbd5e1; --accent: #4338ca; --ok: #166534; --ok-bg: #dcfce7; }',
    '* { box-sizing: border-box; }',
    'body { margin: 0; font-family: "Segoe UI", system-ui, sans-serif; background-color: var(--bg); color: var(--ink); line-height: 1.5; }',
    '.wrap { max-width: 1120px; margin: 0 auto; padding: 24px 16px; }',
    'header { background-color: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 18px 20px; margin-bottom: 18px; }',
    'h1 { margin: 0 0 6px; font-size: 22px; }',
    'h2 { margin: 0 0 10px; font-size: 16px; }',
    '.sub { margin: 0; color: var(--muted); font-size: 13px; }',
    '.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 18px; }',
    '.kpi { background-color: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px; }',
    '.kpi strong { display: block; font-size: 24px; color: var(--accent); }',
    '.kpi span { font-size: 12px; color: var(--muted); }',
    'section.panel { background-color: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; margin-bottom: 16px; }',
    'table { width: 100%; border-collapse: collapse; font-size: 13px; }',
    'th, td { text-align: left; padding: 8px 10px; border-top: 1px solid #e2e8f0; }',
    'thead th { border-top: 0; background-color: #f8fafc; font-size: 11px; text-transform: uppercase; color: var(--muted); }',
    'ul { margin: 0; padding-left: 18px; }',
    '.badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; background-color: var(--ok-bg); color: var(--ok); }',
    'footer { font-size: 12px; color: var(--muted); text-align: center; padding: 10px 0; }',
    '',
  ].join('\n');

  const toolRows = rep.topTools.length
    ? rep.topTools.map((t) => `<tr><th scope="row">${escHtml(t.tool)}</th><td>${t.calls}</td><td>${t.errorRatePct}%</td><td>${t.avgMs} ms</td><td>${t.p95Ms} ms</td></tr>`).join('')
    : '<tr><td colspan="5">Henüz audit.jsonl kaydı yok.</td></tr>';
  const dirItems = dirs.length
    ? dirs.map((d) => `<li><strong>[${escHtml(d._scope)}/${escHtml(d.category)}]</strong> ${escHtml(d.text)} (w=${d.weight})</li>`).join('')
    : '<li>Kayıtlı aktif kullanıcı direktifi yok.</li>';
  const appRows = approvals.length
    ? approvals.map((a) => `<tr><th scope="row">${escHtml(a.id)}</th><td>${escHtml(a.target)}</td><td>${escHtml(a.topic)}</td><td><span class="badge">${escHtml(a.decision)}</span></td></tr>`).join('')
    : '<tr><td colspan="4">Henüz onaylı geliştirme kaydı yok.</td></tr>';

  const html = [
    '<!DOCTYPE html>',
    '<html lang="tr">',
    '<head>',
    '  <meta charset="UTF-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '  <title>Master-Suite Komuta Beyni Sağlık Raporu</title>',
    `  <link rel="stylesheet" href="${escHtml(cssName)}">`,
    '</head>',
    '<body>',
    '  <div class="wrap">',
    '    <header>',
    '      <h1>Master-Suite Komuta Beyni Sağlık Raporu</h1>',
    `      <p class="sub">Üretim zamanı: ${escHtml(rep.generatedAt)} · Sıfır LLM / deterministik rapor</p>`,
    '    </header>',
    '    <main>',
    '      <section class="grid" aria-label="Özet metrikler">',
    `        <article class="kpi"><strong>${rep.global.active} / ${rep.global.total}</strong><span>Global aktif ders (terfi: ${rep.global.promoted})</span></article>`,
    `        <article class="kpi"><strong>${rep.project.active} / ${rep.project.total}</strong><span>Proje aktif ders (arşiv: ${rep.project.archived})</span></article>`,
    `        <article class="kpi"><strong>${rep.openSkillGaps}</strong><span>Açık skill boşluğu (feedback-queue.md)</span></article>`,
    `        <article class="kpi"><strong>${rep.mcpCalls}</strong><span>Toplam MCP çağrısı (audit.jsonl)</span></article>`,
    '      </section>',
    '      <section class="panel">',
    '        <h2>Aktif Kullanıcı Direktifleri</h2>',
    `        <ul>${dirItems}</ul>`,
    '      </section>',
    '      <section class="panel">',
    '        <h2>Son Beyin Onay Kayıtları</h2>',
    `        <table><thead><tr><th scope="col">ID</th><th scope="col">Hedef</th><th scope="col">Konu</th><th scope="col">Karar</th></tr></thead><tbody>${appRows}</tbody></table>`,
    '      </section>',
    '      <section class="panel">',
    '        <h2>En Çok Kullanılan MCP Araçları</h2>',
    `        <table><thead><tr><th scope="col">Araç</th><th scope="col">Çağrı</th><th scope="col">Hata Oranı</th><th scope="col">Ortalama</th><th scope="col">p95</th></tr></thead><tbody>${toolRows}</tbody></table>`,
    '      </section>',
    '    </main>',
    '    <footer>Master-Suite · Sıfır inline CSS · Sıfır inline JS · Sıfır inline SVG</footer>',
    '  </div>',
    '</body>',
    '</html>',
    '',
  ].join('\n');

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(cssPath, css, 'utf8');
  fs.writeFileSync(target, html, 'utf8');
  return { html: target, css: cssPath, report: rep };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const scope = args.scope === 'project' ? 'project' : 'global';

  if (args.html) {
    const res = writeHtmlReport(args.html, args.project || null);
    console.log(args.json ? JSON.stringify({ html: res.html, css: res.css }, null, 2) : `MEMORY_REPORT_HTML ok html=${res.html} css=${res.css}`);
    return;
  }

  if (args.export) {
    const res = exportLessons(args.export, scope, args.project || null);
    console.log(args.json ? JSON.stringify(res, null, 2) : `MEMORY_EXPORT ok scope=${res.scope} count=${res.count} file=${res.file}`);
    return;
  }
  if (args.import) {
    try {
      const res = importLessons(args.import, scope, args.project || null);
      console.log(args.json ? JSON.stringify(res, null, 2) : `MEMORY_IMPORT ok scope=${res.scope} added=${res.added} merged=${res.merged} total=${res.total}`);
    } catch (err) {
      console.error(`Hata: ${err.message}`);
      process.exit(1);
    }
    return;
  }

  const report = buildReport(args.project || null);
  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(`MEMORY_REPORT (${report.generatedAt})`);
  console.log(`  Global dersler : toplam=${report.global.total} aktif=${report.global.active} terfi=${report.global.promoted} arşiv=${report.global.archived} bayat=${report.global.stale}`);
  console.log(`  Proje dersleri : toplam=${report.project.total} aktif=${report.project.active} terfi=${report.project.promoted} arşiv=${report.project.archived} bayat=${report.project.stale}`);
  console.log(`  Açık skill gap : ${report.openSkillGaps} (feedback-queue.md)`);
  console.log(`  MCP çağrıları  : ${report.mcpCalls}`);
  for (const t of report.topTools) {
    console.log(`    - ${t.tool}: calls=${t.calls} err=${t.errorRatePct}% avg=${t.avgMs}ms`);
  }
}

if (require.main === module) main();

module.exports = { countOpenGaps, summarizeLessons, buildReport, writeHtmlReport, exportLessons, importLessons };
