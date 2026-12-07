#!/usr/bin/env node
'use strict';

/**
 * Increments patch version in .claude-plugin/plugin.json and prepends entry to CHANGELOG.md.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, '.claude-plugin', 'plugin.json');
const CHANGELOG = path.join(ROOT, 'CHANGELOG.md');

function main() {
  if (!fs.existsSync(MANIFEST)) process.exit(0);
  const pkg = JSON.parse(fs.readFileSync(MANIFEST, 'utf8').replace(/^\uFEFF/, ''));
  const parts = String(pkg.version || '3.2.16').split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  const nextVer = parts.join('.');
  pkg.version = nextVer;
  fs.writeFileSync(MANIFEST, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  if (fs.existsSync(CHANGELOG)) {
    const today = new Date().toISOString().slice(0, 10);
    let cl = fs.readFileSync(CHANGELOG, 'utf8').replace(/^\uFEFF/, '');
    const entry = `## ${nextVer} — ${today}\n- Automated release update\n\n`;
    if (cl.startsWith('# Changelog')) {
      const nl = cl.indexOf('\n');
      cl = cl.slice(0, nl + 1) + '\n' + entry + cl.slice(nl + 1).replace(/^\s+/, '');
    } else {
      cl = `# Changelog\n\n${entry}${cl}`;
    }
    fs.writeFileSync(CHANGELOG, cl, 'utf8');
  }
  console.log(`VERSION_BUMPED: ${nextVer}`);
}

main();
