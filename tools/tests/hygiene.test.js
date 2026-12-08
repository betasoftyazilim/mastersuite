#!/usr/bin/env node
'use strict';

/**
 * Plugin hygiene gate: every text file is BOM-free UTF-8 without control characters, every .json parses,
 * every .js passes `node --check`, every relative require in JS resolves, and no markdown
 * references a tool script under tools/ that does not exist.   node tools/tests/hygiene.test.js
 * (Escapes below use \x and String.fromCharCode on purpose: some editors rewrite \u sequences into raw characters.)
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'backups', '.agentskills-venv']);
const CTRL = /[\x00-\x08\x0b\x0c\x0e-\x1f]/;
const REPLACEMENT = String.fromCharCode(0xfffd);
const PLACEHOLDERS = new Set(['X.js', 'x.js', 'name.js', 'tool.js']);
let pass = 0;
let fail = 0;
const bad = (msg) => { fail++; console.log('  FAIL ' + msg); };

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(p);
  }
})(ROOT);

const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const toolNames = new Set(files.filter((f) => /[\\/]tools[\\/][^\\/]+\.(js|py|ps1)$/.test(f)).map((f) => path.basename(f)));

for (const f of files) {
  if (!/\.(js|json|md|ps1|py|txt|yml|yaml)$/i.test(f)) continue;
  const buf = fs.readFileSync(f);
  const r = rel(f);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) bad(`${r}: UTF-8 BOM`);
  const text = buf.toString('utf8');
  if (text.includes(REPLACEMENT)) bad(`${r}: U+FFFD replacement character (invalid UTF-8 or a raw character that should be an escape)`);
  const ctrl = text.match(CTRL);
  if (ctrl) bad(`${r}: control character 0x${ctrl[0].charCodeAt(0).toString(16).padStart(2, '0')} at offset ${text.search(CTRL)}`);
  if (/\.json$/i.test(f)) { try { JSON.parse(text); } catch (e) { bad(`${r}: invalid JSON (${e.message})`); } }
  if (/\.js$/i.test(f)) {
    const c = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (c.status !== 0) bad(`${r}: node --check failed: ${(c.stderr || '').split('\n').find((l) => l.trim()) || ''}`);
    for (const m of text.matchAll(/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const target = path.resolve(path.dirname(f), m[1]);
      if (!['', '.js', '.json', '/index.js'].some((s) => fs.existsSync(target + s) && fs.statSync(target + s).isFile())) bad(`${r}: require('${m[1]}') does not resolve`);
    }
  }
  if (/\.md$/i.test(f) && !r.startsWith('skills/qa/_dev/')) {
    for (const m of text.matchAll(/\btools[\\/](?!lib[\\/]|mcp[\\/]|tests[\\/])([A-Za-z0-9_.-]+\.(?:js|py|ps1))\b/g)) {
      if (!PLACEHOLDERS.has(m[1]) && !toolNames.has(m[1])) bad(`${r}: references missing tool tools/${m[1]}`);
    }
  }
}

if (!fail) { pass++; console.log(`  PASS hygiene (${files.length} files scanned)`); }
console.log(`\nSONUÇ: ${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
