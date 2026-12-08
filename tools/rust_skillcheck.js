#!/usr/bin/env node
'use strict';

/**
 * Rust skill self-check: keeps the Rust skill package itself error-free.
 *
 *   node tools/rust_skillcheck.js [--no-compile] [--json]
 *
 *   structure : every skills/code/rust/*.md and agents/rust-*.md has front matter (name, description);
 *               every `*.md` module / tool named in rules/code/rust.md, skills/rust/SKILL.md and the agents exists.
 *   examples  : every ```rust block (outside a "bad"/"ignore"/pseudo block) is type-checked with rustc
 *               (edition 2021, metadata only). Blocks failing ONLY on unresolved names/crates are
 *               "fragment" (expected, WARN); any other error is a SUSPECT (FAIL) — the example teaches
 *               code that does not compile.
 * Exit 0 = no FAIL. rustc missing => compile step SKIPPED (never an implied PASS).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const NO_COMPILE = args.includes('--no-compile');

function list(dir, re) { try { return fs.readdirSync(dir).filter((f) => re.test(f)).map((f) => path.join(dir, f)); } catch { return []; } }
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

const files = [
  ...list(path.join(ROOT, 'skills', 'code', 'rust'), /\.md$/),
  ...list(path.join(ROOT, 'agents', 'code'), /^rust-.*\.md$/),
  path.join(ROOT, 'rules', 'code', 'rust.md'),
  path.join(ROOT, 'skills', 'rust', 'SKILL.md'),
].filter((p) => fs.existsSync(p));

const results = { pass: 0, fail: 0, warn: 0, skipped: 0, lines: [] };
const out = (lvl, msg) => { results[lvl === 'FAIL' ? 'fail' : lvl === 'WARN' ? 'warn' : lvl === 'SKIP' ? 'skipped' : 'pass']++; results.lines.push(`${lvl} ${msg}`); };

// ---- structure
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8');
  if (t.charCodeAt(0) === 0xFEFF) out('FAIL', `${rel(f)}: BOM`);
  const isRule = /rules[\\/]rust\.md$/.test(f);
  if (!isRule) {
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) out('FAIL', `${rel(f)}: front matter yok`);
    else if (!/^name:\s*\S/m.test(m[1]) || !/^description:\s*\S/m.test(m[1])) out('FAIL', `${rel(f)}: name/description eksik`);
    else out('PASS', `${rel(f)}: front matter`);
  }
  // referenced modules/tools must exist
  const refs = new Set([...t.matchAll(/`((?:skills\/code\/rust\/|tools\/|agents\/|rules\/)[\w./-]+\.(?:md|js|toml))`/g)].map((m) => m[1]));
  for (const r of refs) {
    if (/<|\*/.test(r)) continue;
    if (!fs.existsSync(path.join(ROOT, r))) out('FAIL', `${rel(f)}: başvurulan dosya yok -> ${r}`);
  }
}

// ---- examples
const FRAG = new Set(['E0432', 'E0433', 'E0425', 'E0412', 'E0405', 'E0422', 'E0423', 'E0583', 'E0463']);
function rustc() {
  const cands = [path.join(process.env.CARGO_HOME || path.join(os.homedir(), '.cargo'), 'bin', process.platform === 'win32' ? 'rustc.exe' : 'rustc'), 'rustc'];
  for (const c of cands) { const r = spawnSync(c, ['--version'], { encoding: 'utf8' }); if (r.status === 0) return c; }
  return null;
}
const RC = NO_COMPILE ? null : rustc();
if (!RC) out('SKIP', NO_COMPILE ? 'örnek derleme atlandı (--no-compile)' : 'rustc bulunamadı: örnek derleme SKIPPED');
else {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rsc-'));
  let n = 0;
  for (const f of files) {
    const t = fs.readFileSync(f, 'utf8');
    for (const m of t.matchAll(/```rust([^\n]*)\n([\s\S]*?)```/g)) {
      const info = m[1], body = m[2];
      if (/ignore|no_run|text|bad|pseudo/i.test(info) || /\/\/\s*(BAD|bad|Bad|KÖTÜ)|\.\.\.|todo!\(\)|unimplemented!/.test(body)) continue;
      n++;
      const src = path.join(tmp, `ex${n}.rs`);
      const code = /fn\s+main\s*\(/.test(body) ? body : `#![allow(unused, dead_code)]\n${body}\n`;
      fs.writeFileSync(src, code, 'utf8');
      const r = spawnSync(RC, ['--edition', '2021', '--crate-type', /fn\s+main\s*\(/.test(body) ? 'bin' : 'lib', '--emit=metadata', '--error-format=short', '-o', path.join(tmp, `ex${n}.rmeta`), src], { encoding: 'utf8' });
      if (r.status === 0) { out('PASS', `${rel(f)}: örnek #${n} derlenir`); continue; }
      const codes = [...(r.stderr || '').matchAll(/error\[(E\d+)\]/g)].map((x) => x[1]);
      const syntaxOnly = codes.length === 0;
      const onlyFrag = codes.length > 0 && codes.every((c) => FRAG.has(c));
      if (onlyFrag) out('WARN', `${rel(f)}: örnek #${n} parça (çözülmeyen ad/crate: ${[...new Set(codes)].join(',')})`);
      else out('FAIL', `${rel(f)}: örnek #${n} DERLENMEZ ${syntaxOnly ? '(sözdizimi)' : [...new Set(codes)].join(',')}: ${(r.stderr || '').split('\n')[0].slice(0, 140)}`);
    }
  }
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* temp cleanup is best effort */ }
  if (n === 0) out('PASS', 'derlenecek örnek blok yok');
}

if (args.includes('--json')) console.log(JSON.stringify(results, null, 2));
else {
  for (const l of results.lines) if (!l.startsWith('PASS') || args.includes('--verbose')) console.log(l);
  console.log(`SONUÇ: PASS=${results.pass}  FAIL=${results.fail}  WARN=${results.warn}  SKIPPED=${results.skipped}`);
}
process.exit(results.fail ? 1 : 0);
