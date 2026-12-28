#!/usr/bin/env node
'use strict';

/**
 * Single-source version manager:
 * - Default: increments patch version in .claude-plugin/plugin.json, syncs package.json, and prepends CHANGELOG.md.
 * - --check: verifies .claude-plugin/plugin.json and package.json versions match (exits 1 on mismatch).
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, '.claude-plugin', 'plugin.json');
const ROOT_MANIFEST = path.join(ROOT, 'plugin.json');
const SERVER_JSON = path.join(ROOT, 'server.json');
const PKG_JSON = path.join(ROOT, 'package.json');
const CHANGELOG = path.join(ROOT, 'CHANGELOG.md');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function main() {
  if (!fs.existsSync(MANIFEST)) process.exit(0);
  const manifest = readJson(MANIFEST);

  if (process.argv.includes('--check')) {
    const pkg = fs.existsSync(PKG_JSON) ? readJson(PKG_JSON) : null;
    if (pkg && pkg.version !== manifest.version) {
      console.error(`VERSION_MISMATCH: plugin.json=${manifest.version} package.json=${pkg.version}`);
      process.exit(1);
    }
    const rootManifest = fs.existsSync(ROOT_MANIFEST) ? readJson(ROOT_MANIFEST) : null;
    if (rootManifest && rootManifest.version !== manifest.version) {
      console.error(`VERSION_MISMATCH: .claude-plugin/plugin.json=${manifest.version} plugin.json=${rootManifest.version}`);
      process.exit(1);
    }
    const serverJson = fs.existsSync(SERVER_JSON) ? readJson(SERVER_JSON) : null;
    if (serverJson && serverJson.version !== manifest.version) {
      console.error(`VERSION_MISMATCH: .claude-plugin/plugin.json=${manifest.version} server.json=${serverJson.version}`);
      process.exit(1);
    }
    console.log(`VERSION_SYNC_OK: ${manifest.version}`);
    return;
  }

  const parts = String(manifest.version || '3.2.16').split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  const nextVer = parts.join('.');
  manifest.version = nextVer;
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  if (fs.existsSync(ROOT_MANIFEST)) {
    const rootManifest = readJson(ROOT_MANIFEST);
    rootManifest.version = nextVer;
    fs.writeFileSync(ROOT_MANIFEST, JSON.stringify(rootManifest, null, 2) + '\n', 'utf8');
  }

  if (fs.existsSync(SERVER_JSON)) {
    const serverJson = readJson(SERVER_JSON);
    serverJson.version = nextVer;
    fs.writeFileSync(SERVER_JSON, JSON.stringify(serverJson, null, 2) + '\n', 'utf8');
  }

  if (fs.existsSync(PKG_JSON)) {
    const pkg = readJson(PKG_JSON);
    pkg.version = nextVer;
    fs.writeFileSync(PKG_JSON, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  }

  if (fs.existsSync(CHANGELOG)) {
    const today = new Date().toISOString().slice(0, 10);
    let summary = 'Release update';
    try {
      const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 }).trim().split(/\r?\n/).filter(Boolean);
      if (staged.length) summary = `Updated ${staged.slice(0, 5).join(', ')}${staged.length > 5 ? ` (+${staged.length - 5} more)` : ''}`;
    } catch { /* ignore */ }
    let cl = fs.readFileSync(CHANGELOG, 'utf8').replace(/^\uFEFF/, '');
    const entry = `## ${nextVer} — ${today}\n- ${summary}\n\n`;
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
