#!/usr/bin/env node
'use strict';

/* Fast, read-only smoke test for the packaged tool tree. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const REQUIRED = [
  'route.js', 'project.js', 'suite.js', 'validate.js', 'audit.js', 'bom.js', 'lint.js', 'architecture.js', 'release.js', 'observability.js', 'performance.js', 'reliability.js', 'uiux.js',
  'scan.js', 'security.js', 'selftest.js', 'seo.js', 'test.js', 'ui.js', 'verify.js',
  'hook.js', 'mcp_server.js', 'lib/report.js', 'lib/common.js', 'lib/orchestration.js',
  'lib/seo/index.js', 'mcp/fs_tools.js', 'mcp/shell_tools.js', 'mcp/web_tools.js', 'mcp/browser_tools.js'
];
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };
const file = (p) => path.join(ROOT, p);

for (const rel of REQUIRED) check(fs.existsSync(file(rel)), `missing: ${rel}`);

try {
  const catalog = JSON.parse(fs.readFileSync(file('catalog/index.json'), 'utf8'));
  for (const [category, spec] of Object.entries(catalog.categories || {})) {
    for (const rel of spec.tools || []) {
      const target = rel.endsWith('/') ? file(rel.slice(0, -1)) : file(rel);
      check(fs.existsSync(target), `catalog ${category}: missing ${rel}`);
    }
  }
} catch (e) {
  failures.push(`catalog: ${e.message}`);
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'bin') out.push(...walk(p));
    else if (e.isFile() && e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

for (const p of walk(ROOT)) {
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8', timeout: 15000, windowsHide: true });
  check(r.status === 0, `syntax: ${path.relative(ROOT, p)}${r.stderr ? ` — ${r.stderr.trim().split(/\r?\n/)[0]}` : ''}`);
}

const lintModule = require(file('lint.js'));
const lint = spawnSync(process.execPath, [file('lint.js'), '--list'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
check(lint.status === 0, `lint list exit ${lint.status}`);
for (const id of ['actionlint', 'hadolint', 'shellcheck', 'yamllint', 'markdownlint-cli2']) {
  check(new RegExp(`^${id}\\s+installed\\b`, 'm').test(lint.stdout || ''), `lint not installed: ${id}`);
}
for (const id of ['spectral', 'kubeconform', 'tflint', 'eslint', 'dotnet-format', 'dotnet-package-audit']) {
  check(lintModule.ADAPTERS.some((a) => a.id === id), `lint adapter missing: ${id}`);
}

const rpcInput = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'healthcheck', version: '1' } } },
  { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }
].map((x) => JSON.stringify(x)).join('\n') + '\n';
const server = spawnSync(process.execPath, [file('mcp_server.js')], { input: rpcInput, encoding: 'utf8', timeout: 15000, windowsHide: true });
const replies = (server.stdout || '').trim().split(/\r?\n/).filter(Boolean).map((x) => { try { return JSON.parse(x); } catch { return null; } });
check(server.status === 0, `MCP exit ${server.status}`);
check(replies.some((x) => x && x.id === 1 && x.result && x.result.serverInfo && x.result.serverInfo.name === 'master-suite-mcp-server'), 'MCP initialize failed');
check(replies.some((x) => x && x.id === 2 && x.result && Array.isArray(x.result.tools) && x.result.tools.length >= 30), 'MCP tools/list failed');

const total = REQUIRED.length + walk(ROOT).length + 5 + replies.length;
console.log(`HEALTHCHECK ${failures.length ? 'FAIL' : 'PASS'} checks=${total} failures=${failures.length}`);
for (const msg of failures) console.log(`- ${msg}`);
process.exit(failures.length ? 1 : 0);
