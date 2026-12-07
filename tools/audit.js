#!/usr/bin/env node
'use strict';

/**
 * Language-deep audits in milliseconds, no compiler needed: C# (async/UI blocking, disposables, EF), XAML
 * (virtualization, duplicate names, DataGrid rules), Android/iOS/Flutter (manifest, Gradle, Compose, plist,
 * Swift), SQL migrations (no-WHERE, destructive, lock-heavy DDL, charset) and PHP house rules.
 *
 *   node tools/audit.js <path...> [--only=csharp,xaml,mobile,sql,php] [--quick] [--max=8]
 *                       [--include-tests] [--include-generated] [--json] [--verbose]
 *
 * --quick also runs tools/scan.js --quick (forbidden patterns + secrets) and merges the rows (replaces quick_scan).
 * Generated, vendored, minified and binary files never produce findings; test folders are skipped by default.
 * Only folders BELOW the target count for that (a project that lives under .../samples/ or .../build/ is audited), and a file
 * named on the command line is always audited. A missing path exits 2; a walk that hits the 8000 file limit adds a WARN row.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeReport } = require('./lib/report');
const { parseArgs, walk, emit } = require('./lib/common');
const { skipReason, WALK_IGNORE } = require('./lib/filters');
const { AUDITS } = require('./lib/audits');

const WALK_LIMIT = 8000;
// Only the suffixes some audit can use, so unrelated files (images, docs, data) never consume the walk limit.
const AUDIT_EXTS = ['.cs', '.xaml', '.kt', '.swift', '.plist', '.gradle', '.kts', '.xml', '.sql', '.php', '.yaml', '.dart', '.py', '.js', '.ts'];

function audit(paths, opts = {}) {
  const only = opts.only ? new Set(String(opts.only).split(',').map((s) => s.trim())) : null;
  const max = Number(opts.max) || 8;
  const selected = AUDITS.filter((a) => !only || only.has(a.id));
  const findings = new Map(); // rule -> [{sev, file, line, msg}]
  const scanned = new Map(); // audit id -> file count
  const skippedBy = new Map(); // reason -> file count
  let skipped = 0;
  let truncated = 0;
  const includeTests = Boolean(opts['include-tests'] || opts.includeTests);
  const includeGenerated = Boolean(opts['include-generated'] || opts.includeGenerated);
  for (const p of paths) {
    const abs = path.resolve(p);
    const explicit = fs.existsSync(abs) && fs.statSync(abs).isFile(); // a file named on the command line is always audited
    const base = explicit ? path.dirname(abs) : abs; // report paths relative to the target; folders above it never hide it
    const files = walk(p, { limit: WALK_LIMIT, maxBytes: 1.5 * 1024 * 1024, exts: AUDIT_EXTS, ignore: WALK_IGNORE });
    if (files.length >= WALK_LIMIT) truncated++;
    for (const file of files) {
      const matching = selected.filter((a) => a.test(file));
      if (!matching.length) continue;
      let text;
      try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      const why = skipReason(file, text, { skipTests: true, includeTests, includeGenerated, root: base, explicit });
      if (why) { skipped++; skippedBy.set(why, (skippedBy.get(why) || 0) + 1); continue; }
      for (const a of matching) {
        scanned.set(a.id, (scanned.get(a.id) || 0) + 1);
        const rel = path.relative(base, file).replace(/\\/g, '/') || path.basename(file);
        try {
          a.run(file, text, (sev, rule, line, msg) => {
            if (!findings.has(rule)) findings.set(rule, []);
            findings.get(rule).push({ sev, file: rel, line, msg });
          });
        } catch (err) {
          if (!findings.has(`${a.id}.internal`)) findings.set(`${a.id}.internal`, []);
          findings.get(`${a.id}.internal`).push({ sev: 'INFO', file: rel, line: 0, msg: `audit error: ${err.message}` });
        }
      }
    }
  }
  return { findings, scanned, skipped, skippedBy, truncated, max };
}

function toReport(res, title) {
  const report = makeReport(title);
  if (!res.scanned.size) {
    const why = res.skipped ? `; ${res.skipped} file(s) skipped (${[...res.skippedBy].map(([r, n]) => `${n} ${r}`).join(', ')}; --include-tests / --include-generated scan them)` : '';
    report.skipped('audit', `no supported files (cs, xaml, kt, swift, Info.plist, Gradle, AndroidManifest, sql, php) in the target${why}`);
  }
  if (res.truncated) report.warn('audit.truncated', `file list truncated at ${WALK_LIMIT} files; audit a subfolder to cover the rest`);
  const rules = [...res.findings.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const withFindings = new Set(rules.map(([r]) => r.split('.')[0]));
  for (const [id, n] of res.scanned) if (!withFindings.has(id)) report.pass(`audit.${id}`, `${n} file(s) scanned, no findings`);
  for (const [rule, list] of rules) {
    const worst = list.some((f) => f.sev === 'FAIL') ? 'FAIL' : list.some((f) => f.sev === 'WARN') ? 'WARN' : 'INFO';
    const shown = list.slice(0, res.max);
    for (const f of shown) {
      const sev = f.sev === 'FAIL' ? 'fail' : f.sev === 'WARN' ? 'warn' : 'info';
      report[sev](rule, `${f.file}:${f.line} — ${f.msg}`);
    }
    if (list.length > shown.length) report[worst === 'FAIL' ? 'warn' : worst === 'WARN' ? 'warn' : 'info'](rule, `+${list.length - shown.length} more`);
  }
  if (res.skipped) report.info('audit.skipped', `${res.skipped} generated/minified/test file(s) skipped (--include-generated / --include-tests to scan them)`);
  return report;
}

function main() {
  const args = parseArgs();
  const paths = args._.length ? args._ : [process.cwd()];
  const missing = paths.filter((p) => !fs.existsSync(path.resolve(p)));
  if (missing.length) { console.error(`Hata: path not found: ${missing.join(', ')}`); process.exit(2); }
  const res = audit(paths, args);
  const report = toReport(res, 'Language audits');
  if (args.quick) {
    const scanFile = path.join(__dirname, 'scan.js');
    if (fs.existsSync(scanFile)) {
      const r = spawnSync(process.execPath, [scanFile, ...paths, '--quick', '--json'], { encoding: 'utf8', timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
      try {
        const parsed = JSON.parse(r.stdout);
        for (const row of parsed.rows) {
          const method = row.status.toLowerCase();
          if (typeof report[method] === 'function' && row.status !== 'PASS') report[method](`scan.${row.id}`, row.msg);
        }
        report.pass('scan.quick', `${parsed.summary.pass} scan checks passed`);
      } catch { report.warn('scan.quick', 'scan.js --quick output could not be read'); }
    } else report.skipped('scan.quick', 'tools/scan.js not found');
  }
  process.exit(emit(report, args));
}

if (require.main === module) main();

module.exports = { audit, toReport };
