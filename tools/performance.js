#!/usr/bin/env node
'use strict';

/** Performance budget and k6-script audit. It does not generate traffic implicitly. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs, walk, readText, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
function commandExists(name) { const r = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { encoding: 'utf8', windowsHide: true }); return r.status === 0; }
function loadConfig(root) {
  for (const n of ['performance.config.json', '.performance.json']) {
    const f = path.join(root, n); if (!fs.existsSync(f)) continue;
    try { return { file: f, data: JSON.parse(readText(f)) }; } catch (e) { return { file: f, error: e }; }
  }
  return null;
}
function performance(target) {
  const report = makeReport('Performance budget audit');
  const abs = path.resolve(target || '.');
  if (!fs.existsSync(abs)) { report.fail('target', `Path not found: ${target}`); return report; }
  const root = fs.statSync(abs).isDirectory() ? findProjectRoot(abs) : findProjectRoot(path.dirname(abs));
  const cfg = loadConfig(root);
  if (!cfg) report.skipped('config', 'No performance.config.json/.performance.json found');
  else if (cfg.error) report.fail('config', `${path.relative(root, cfg.file)} invalid JSON: ${cfg.error.message}`);
  else {
    const budgets = cfg.data && cfg.data.budgets;
    if (!budgets || typeof budgets !== 'object') report.warn('budgets', 'Config exists but no budgets object is declared');
    else {
      const invalid = Object.entries(budgets).filter(([, v]) => typeof v !== 'number' || !Number.isFinite(v) || v <= 0);
      if (invalid.length) report.fail('budgets', `Invalid positive numeric budget(s): ${invalid.map(([k]) => k).join(', ')}`); else report.pass('budgets', `${Object.keys(budgets).length} numeric budget(s) declared`);
    }
  }
  const files = walk(abs, { exts: ['.js', '.mjs', '.ts'], limit: 10000, maxBytes: 2 * 1024 * 1024 }).filter((f) => /(?:^|[\\/])(?:k6|load|performance|stress|benchmark)(?:[\\/]|[-_.])/i.test(path.relative(root, f)) || /\.k6\.(?:js|mjs|ts)$/i.test(f));
  if (!files.length) { report.skipped('scripts', 'No k6/load/performance script found'); return report; }
  const missingThresholds = files.filter((f) => !/thresholds\s*:/i.test(readText(f)));
  if (missingThresholds.length) report.warn('thresholds', `${missingThresholds.length} performance script(s) have no k6 thresholds: ${missingThresholds.slice(0, 3).map((f) => path.relative(root, f)).join(', ')}`);
  else report.pass('thresholds', 'Every discovered performance script declares thresholds');
  if (!commandExists('k6')) report.skipped('k6', 'k6 not installed; install from https://grafana.com/docs/k6/latest/set-up/install-k6/');
  else {
    for (const file of files) {
      const r = spawnSync('k6', ['inspect', '--json', file], { cwd: root, encoding: 'utf8', timeout: 60000, windowsHide: true });
      if (r.status === 0) report.pass('k6-inspect', `${path.relative(root, file)} parsed by k6`); else report.fail('k6-inspect', `${path.relative(root, file)}: ${(r.stderr || r.stdout || '').trim().slice(0, 240)}`);
    }
  }
  report.info('traffic', 'No load traffic was generated; use an explicitly authorized environment for k6 run');
  return report;
}
const args = parseArgs(process.argv.slice(2));
process.exit(emit(performance(args._[0] || process.cwd()), args));
module.exports = { performance };
