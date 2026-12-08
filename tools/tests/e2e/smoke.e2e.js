#!/usr/bin/env node
'use strict';

/**
 * E2E smoke test for master-suite MCP server, routing, and 4-stage pipeline artifacts.
 * Usage: node tools/tests/e2e/smoke.e2e.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const MCP_SERVER = path.join(ROOT, 'tools', 'mcp_server.js');

const payload = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } } },
  { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
  { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'route_task', arguments: { task: 'React arayüz testi yap', format: 'json' } } },
].map((x) => JSON.stringify(x)).join('\n') + '\n';

const r = spawnSync(process.execPath, [MCP_SERVER], {
  input: payload,
  encoding: 'utf8',
  timeout: 15000,
  env: { ...process.env, MASTER_SUITE_AUTO_UPDATE: '0' },
});
assert.equal(r.status, 0, r.stderr);
const msgs = r.stdout.trim().split(/\r?\n/).map((l) => JSON.parse(l));
assert.equal(msgs.length, 3);
assert.ok(msgs[1].result.tools.length >= 70, 'expected >= 70 MCP tools');
assert.ok(!msgs[2].result.isError, 'route_task failed');

for (const rel of [
  'agents/project-manager/skill-manager.md',
  'agents/project-manager/technical-project-manager.md',
  'agents/project-manager/software-project-manager.md',
  'agents/project-manager/web-project-manager.md',
  'tools/tests/llm-evals/run_evals.js',
  'skills/qa/bug-reports/feedback-queue.md',
]) {
  assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing ${rel}`);
}

console.log(`e2e-smoke: PASS (tools=${msgs[1].result.tools.length})`);
