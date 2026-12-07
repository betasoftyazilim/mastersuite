#!/usr/bin/env node
'use strict';

/**
 * Architecture boundary checker.
 *
 * A project opts in with .master-suite-architecture.json or architecture.config.json:
 * {"layers":[{"id":"api","paths":["src/api/**"]}],"forbidden":[{"from":"api","to":"data"}]}
 * The checker is intentionally conservative: no config means SKIPPED, never a false PASS.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs, walk, readText, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');

const CODE_EXTS = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.php', '.cs', '.java', '.go', '.rs'];
const CONFIG_NAMES = ['.master-suite-architecture.json', 'architecture.config.json', '.architecture.json'];

function slash(s) { return String(s).replace(/\\/g, '/').replace(/^\.\//, ''); }
function globRegex(glob) {
  const escaped = slash(glob).replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + escaped.replace(/\*\*/g, '§§').replace(/\*/g, '[^/]*').replace(/§§/g, '.*').replace(/\?/g, '[^/]') + '$', 'i');
}
function matches(value, pattern) { return globRegex(pattern).test(slash(value)); }
function loadConfig(root, requested) {
  const candidates = requested ? [path.resolve(root, requested)] : CONFIG_NAMES.map((n) => path.join(root, n));
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try { return { file, data: JSON.parse(readText(file)) }; } catch (e) { return { file, error: e }; }
  }
  return null;
}
function layerFor(rel, layers) {
  return layers.find((l) => (l.paths || l.patterns || []).some((p) => matches(rel, p))) || null;
}
function importsOf(text) {
  const refs = new Set();
  const patterns = [
    /\bimport\s+(?:[^'";]+?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\b(?:from|import)\s+([a-zA-Z_][\w.]*)/g
  ];
  for (const re of patterns) for (const m of text.matchAll(re)) refs.add(m[1]);
  return [...refs];
}
function resolveRelative(from, ref, files) {
  if (!ref.startsWith('.')) return null;
  const base = path.resolve(path.dirname(from), ref);
  const candidates = [base, ...CODE_EXTS.map((e) => base + e), ...CODE_EXTS.map((e) => path.join(base, 'index' + e))];
  return candidates.find((p) => files.has(p)) || null;
}
function findCycles(edges) {
  const cycles = [];
  const state = new Map();
  const stack = [];
  function visit(node) {
    if (state.get(node) === 1) {
      const i = stack.indexOf(node);
      cycles.push(stack.slice(i).concat(node));
      return;
    }
    if (state.get(node) === 2) return;
    state.set(node, 1); stack.push(node);
    for (const next of edges.get(node) || []) visit(next);
    stack.pop(); state.set(node, 2);
  }
  for (const node of edges.keys()) visit(node);
  return cycles;
}
function architecture(target, opts = {}) {
  const report = makeReport('Architecture boundary audit');
  const abs = path.resolve(target || '.');
  if (!fs.existsSync(abs)) { report.fail('target', `Path not found: ${target}`); return report; }
  const root = fs.statSync(abs).isDirectory() ? findProjectRoot(abs) : findProjectRoot(path.dirname(abs));
  const loaded = loadConfig(root, opts.config);
  if (!loaded) { report.skipped('config', 'Architecture config not found (.master-suite-architecture.json / architecture.config.json)'); return report; }
  if (loaded.error) { report.fail('config', `${path.relative(root, loaded.file)} is not valid JSON: ${loaded.error.message}`); return report; }
  const config = loaded.data || {};
  const layers = Array.isArray(config.layers) ? config.layers : [];
  const rules = Array.isArray(config.forbidden) ? config.forbidden : [];
  if (!layers.length) { report.fail('config.layers', 'Architecture config must declare at least one layer with paths'); return report; }
  report.pass('config', `${path.relative(root, loaded.file)}: ${layers.length} layer(s), ${rules.length} forbidden rule(s)`);
  const files = new Set(walk(abs, { exts: CODE_EXTS, limit: 50000, maxBytes: 5 * 1024 * 1024 }));
  const layerByFile = new Map();
  for (const file of files) {
    const rel = slash(path.relative(root, file));
    const layer = layerFor(rel, layers);
    if (layer) layerByFile.set(file, layer.id || layer.name);
  }
  const layerEdges = new Map();
  const fileEdges = new Map();
  for (const file of files) {
    const from = layerByFile.get(file);
    if (!from) continue;
    const text = readText(file);
    for (const ref of importsOf(text)) {
      const toFile = resolveRelative(file, ref, files);
      const to = toFile && layerByFile.get(toFile);
      if (!to || to === from) continue;
      if (!layerEdges.has(from)) layerEdges.set(from, new Set());
      layerEdges.get(from).add(to);
      if (!fileEdges.has(file)) fileEdges.set(file, []);
      fileEdges.get(file).push({ toFile, from, to, ref });
    }
  }
  const cycles = findCycles(layerEdges);
  if (cycles.length) cycles.slice(0, 10).forEach((c, i) => report.fail(`cycle-${i + 1}`, `Circular layer dependency: ${c.join(' -> ')}`));
  else report.pass('cycles', 'No circular dependency between configured layers');
  let violations = 0;
  for (const [file, refs] of fileEdges) for (const edge of refs) {
    const rule = rules.find((r) => String(r.from) === edge.from && String(r.to) === edge.to);
    if (!rule) continue;
    violations++;
    const sev = String(rule.severity || 'fail').toLowerCase();
    const msg = `${path.relative(root, file)} -> ${path.relative(root, edge.toFile)} (${edge.ref})${rule.message ? ` — ${rule.message}` : ''}`;
    if (sev === 'warn' || sev === 'warning') report.warn('forbidden-edge', msg); else report.fail('forbidden-edge', msg);
  }
  if (!violations) report.pass('boundaries', 'No configured forbidden dependency edge observed');
  if (files.size && !layerByFile.size) report.warn('coverage', 'Code files were found but no file matched a configured layer path');
  return report;
}

const args = parseArgs(process.argv.slice(2), ['config']);
const target = args._[0] || process.cwd();
const report = architecture(target, { config: args.config });
process.exit(emit(report, args));

module.exports = { architecture, importsOf, findCycles, globRegex };
