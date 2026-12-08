#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency Dead-Code & Unused-Export Scanner for JS/TS/PHP directories.
 * Reports exported symbols that have zero references outside their own defining file.
 * Usage: node tools/dead_code.js <dir> [--json]
 */

const fs = require('fs');
const path = require('path');

const SKIP = new Set(['node_modules', '.git', 'vendor', 'dist', 'build', 'bin', 'obj', 'cache', 'companents', '.agentskills-venv']);
const EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.php']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (EXTS.has(path.extname(e.name).toLowerCase())) out.push(full);
  }
  return out;
}

function extractExports(ext, src) {
  const names = new Set();
  if (ext === '.php') {
    for (const m of src.matchAll(/^\s*function\s+([a-zA-Z_][a-zA-Z0-9_]{2,})\s*\(/gm)) names.add(m[1]);
  } else {
    for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]{2,})/g)) names.add(m[1]);
    for (const m of src.matchAll(/module\.exports\s*=\s*\{([^}]+)\}/g)) {
      for (const tok of m[1].split(',')) {
        const k = tok.split(':')[0].trim();
        if (/^[A-Za-z_$][A-Za-z0-9_$]{2,}$/.test(k)) names.add(k);
      }
    }
  }
  return [...names];
}

function scanDeadCode(targetDir) {
  const root = path.resolve(targetDir || '.');
  const files = walk(root);
  const contents = files.map((f) => ({ file: f, rel: path.relative(root, f).replace(/\\/g, '/'), ext: path.extname(f).toLowerCase(), src: fs.readFileSync(f, 'utf8') }));
  const unused = [];
  for (const entry of contents) {
    if (/\.test\.|\.spec\./i.test(entry.rel)) continue;
    const exps = extractExports(entry.ext, entry.src);
    for (const sym of exps) {
      const re = new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      const usedElsewhere = contents.some((other) => other.file !== entry.file && re.test(other.src));
      if (!usedElsewhere) unused.push({ file: entry.rel, symbol: sym });
    }
  }
  return { scannedFiles: files.length, unusedCount: unused.length, unused };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const dir = args.find((a) => !a.startsWith('-')) || '.';
  const res = scanDeadCode(dir);
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    for (const u of res.unused.slice(0, 40)) console.log(`  [UNUSED] ${u.file} -> ${u.symbol}`);
    if (res.unused.length > 40) console.log(`  ... (+${res.unused.length - 40} daha)`);
    console.log(`dead_code: scanned=${res.scannedFiles} unused_exports=${res.unusedCount}`);
  }
}

module.exports = { scanDeadCode };
