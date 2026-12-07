#!/usr/bin/env node
'use strict';

/**
 * Rust gate: static house-rule audit (tools/lib/rust_audit.js) + Cargo.toml hygiene + optional real cargo steps.
 *
 *   node tools/rust.js <path...> [--cargo] [--deep] [--include-tests] [--max=8] [--json] [--verbose]
 *
 *   (default)  static audit of every .rs file and every Cargo.toml under the path (milliseconds, no compiler)
 *   --cargo    also runs, per Cargo workspace root: fmt --check, check, clippy -D warnings, test, test --doc
 *   --deep     also runs installed cargo-audit, cargo-deny, cargo-machete, cargo-geiger (missing ones are SKIPPED with an install hint)
 *
 * Exit 0 = no FAIL, 1 = at least one FAIL. A tool that cannot run is SKIPPED, never an implied PASS.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeReport } = require('./lib/report');
const { parseArgs, walk, emit } = require('./lib/common');
const { skipReason } = require('./lib/filters');
const { rust, cargoTomlFindings } = require('./lib/rust_audit');

const WIN = process.platform === 'win32';
const CARGO_CANDIDATES = [process.env.CARGO_HOME && path.join(process.env.CARGO_HOME, 'bin'), path.join(process.env.USERPROFILE || process.env.HOME || '', '.cargo', 'bin')].filter(Boolean);

function resolveCargo(tool) {
  const names = WIN ? [`${tool}.exe`, `${tool}.cmd`] : [tool];
  for (const dir of CARGO_CANDIDATES) for (const n of names) { const p = path.join(dir, n); if (fs.existsSync(p)) return p; }
  const r = spawnSync(WIN ? 'where' : 'which', [tool], { encoding: 'utf8' });
  if (r.status === 0 && r.stdout.trim()) return r.stdout.split(/\r?\n/)[0].trim();
  return null;
}

function run(exe, args, cwd, timeout = 570000) {
  const r = spawnSync(exe, args, { cwd, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CARGO_TERM_COLOR: 'never' } });
  return { status: r.status, out: `${r.stdout || ''}\n${r.stderr || ''}`, timedOut: r.error && r.error.code === 'ETIMEDOUT' };
}

function cargoRoots(paths) {
  const roots = new Set();
  for (const p of paths) {
    let dir = path.resolve(p);
    if (fs.existsSync(dir) && fs.statSync(dir).isFile()) dir = path.dirname(dir);
    for (let d = dir, hops = 0; hops < 12; hops++, d = path.dirname(d)) {
      const m = path.join(d, 'Cargo.toml');
      if (fs.existsSync(m)) {
        const txt = fs.readFileSync(m, 'utf8');
        if (/^\s*\[workspace\]/m.test(txt) || !fs.existsSync(path.join(path.dirname(d), 'Cargo.toml'))) { roots.add(d); break; }
        roots.add(d);
      }
      if (path.dirname(d) === d) break;
    }
  }
  return [...roots];
}

function lastLines(out, n = 6) { return out.split(/\r?\n/).filter((l) => l.trim()).slice(-n).join(' | ').slice(0, 400); }

function main() {
  const args = parseArgs();
  const paths = args._.length ? args._ : [process.cwd()];
  const max = Number(args.max) || 8;
  const report = makeReport('Rust gate');
  const findings = new Map();
  let files = 0; let skipped = 0;
  const includeTests = Boolean(args['include-tests'] || args.includeTests);

  for (const p of paths) {
    const abs = path.resolve(p);
    const base = fs.existsSync(abs) && fs.statSync(abs).isFile() ? path.dirname(abs) : abs;
    for (const file of walk(p, { limit: 20000, maxBytes: 2 * 1024 * 1024 })) {
      const isRs = rust.test(file); const isToml = /(^|[\\/])Cargo\.toml$/i.test(file);
      if (!isRs && !isToml) continue;
      let text; try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch { continue; }
      if (isRs && skipReason(file, text, { skipTests: true, includeTests, includeGenerated: false })) { skipped++; continue; }
      const rel = path.relative(base, file).replace(/\\/g, '/') || path.basename(file);
      const push = (sev, rule, line, msg) => { if (!findings.has(rule)) findings.set(rule, []); findings.get(rule).push({ sev, file: rel, line, msg }); };
      // BOM first: a UTF-8 BOM breaks TOML parsing (Cargo.toml); a literal U+FEFF inside source is invisible and wrong.
      try {
        const bytes = fs.readFileSync(file);
        const bom = Buffer.from([0xEF, 0xBB, 0xBF]);
        if (bytes.length >= 3 && bytes.subarray(0, 3).equals(bom)) push(isToml ? 'FAIL' : 'WARN', 'rust.bom', 1, `UTF-8 BOM at file start; remove it (node tools/bom.js --fix "${rel}")`);
        else if (bytes.includes(bom)) push('FAIL', 'rust.bom', 1, 'embedded U+FEFF character; write it as an escape or remove it (node tools/bom.js --fix)');
      } catch { /* unreadable files surface in the cargo steps */ }
      if (isRs) { files++; try { rust.run(file, text, push); } catch (e) { push('INFO', 'rust.internal', 0, `audit error: ${e.message}`); } }
      else for (const f of cargoTomlFindings(text)) push(f.sev, f.rule, 1, f.msg);
    }
  }

  if (!files) report.skipped('rust.audit', 'no .rs files in the target');
  else if (![...findings.keys()].some((r) => r.startsWith('rust.'))) report.pass('rust.audit', `${files} .rs file(s) scanned, no findings`);
  for (const [rule, list] of [...findings.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const worst = list.some((f) => f.sev === 'FAIL') ? 'FAIL' : list.some((f) => f.sev === 'WARN') ? 'WARN' : 'INFO';
    for (const f of list.slice(0, max)) report[f.sev === 'FAIL' ? 'fail' : f.sev === 'WARN' ? 'warn' : 'info'](rule, `${f.file}:${f.line} — ${f.msg}`);
    if (list.length > max) report[worst === 'INFO' ? 'info' : 'warn'](rule, `+${list.length - max} more`);
  }
  if (skipped) report.info('rust.skipped', `${skipped} generated/test file(s) skipped (--include-tests to scan them)`);

  if (args.cargo || args.deep) {
    const cargo = resolveCargo('cargo');
    const roots = cargoRoots(paths);
    if (!cargo) report.skipped('cargo', 'cargo not found (install rustup: https://rustup.rs)');
    else if (!roots.length) report.skipped('cargo', 'no Cargo.toml above the target');
    else for (const root of roots) {
      const tag = path.basename(root);
      const steps = [
        ['fmt', ['fmt', '--all', '--', '--check']],
        ['check', ['check', '--workspace', '--all-targets', '--offline']],
        ['clippy', ['clippy', '--workspace', '--all-targets', '--offline', '--', '-D', 'warnings']],
        ['test', ['test', '--workspace', '--offline']],
        ['doctest', ['test', '--workspace', '--doc', '--offline']]
      ];
      for (const [id, a] of steps) {
        if (args.cargo === 'fast' && (id === 'test' || id === 'doctest')) { report.skipped(`cargo.${id}`, `[${tag}] skipped (--cargo=fast)`); continue; }
        const r = run(cargo, a, root);
        if (r.timedOut) report.fail(`cargo.${id}`, `[${tag}] timed out`);
        else if (r.status === 0) {
          const m = /test result: ok\. (\d+) passed/g; let total = 0; let mm; while ((mm = m.exec(r.out))) total += Number(mm[1]);
          report.pass(`cargo.${id}`, `[${tag}] ok${id.includes('test') && total ? ` (${total} passed)` : ''}`);
        } else report.fail(`cargo.${id}`, `[${tag}] exit ${r.status}: ${lastLines(r.out)}`);
      }
      if (args.deep) {
        for (const [sub, a, hint] of [['audit', ['audit'], 'cargo install cargo-audit'], ['deny', ['deny', 'check'], 'cargo install cargo-deny'], ['machete', ['machete'], 'cargo install cargo-machete'], ['geiger', ['geiger', '--quiet'], 'cargo install cargo-geiger']]) {
          const exe = resolveCargo(`cargo-${sub}`);
          if (!exe) { report.skipped(`cargo.${sub}`, `[${tag}] cargo-${sub} not installed (${hint})`); continue; }
          const r = run(cargo, a, root, 300000);
          if (sub === 'geiger') report.info(`cargo.${sub}`, `[${tag}] ${lastLines(r.out, 3)}`);
          else if (r.status === 0) report.pass(`cargo.${sub}`, `[${tag}] clean`);
          else report[sub === 'machete' ? 'warn' : 'fail'](`cargo.${sub}`, `[${tag}] ${lastLines(r.out)}`);
        }
      }
    }
  } else report.manual('cargo', 'compiler steps not run; add --cargo (fmt, check, clippy -D warnings, test, doctest) before claiming done');

  process.exit(emit(report, args));
}

if (require.main === module) main();
