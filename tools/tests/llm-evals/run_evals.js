#!/usr/bin/env node
'use strict';

/**
 * Deterministic LLM Eval & Hallucination-Guard runner for master-suite.
 * Usage: node tools/tests/llm-evals/run_evals.js
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const O = require(path.join(ROOT, 'tools', 'lib', 'orchestration'));
const MCP_SERVER = path.join(ROOT, 'tools', 'mcp_server.js');
const SUITE = JSON.parse(fs.readFileSync(path.join(__dirname, 'eval-suite.json'), 'utf8'));

function callMcp(tool, args) {
  const req = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }) + '\n';
  const r = spawnSync(process.execPath, [MCP_SERVER], {
    input: req,
    encoding: 'utf8',
    timeout: 15000,
    env: { ...process.env, MASTER_SUITE_AUTO_UPDATE: '0' },
  });
  if (r.status !== 0) return { isError: true, text: r.stderr || `exit ${r.status}` };
  const msg = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  const txt = ((msg.result && msg.result.content) || []).map((c) => c.text || '').join('\n');
  return { isError: Boolean(msg.result && msg.result.isError) || Boolean(msg.error), text: txt };
}

let pass = 0;
let fail = 0;

for (const c of SUITE.cases) {
  let ok = false;
  let detail = '';
  if (c.type === 'routing') {
    const res = O.route({ task: c.task, paths: [] });
    const domOk = !c.expectDomain || res.domains.includes(c.expectDomain);
    const ruleOk = !c.expectRule || res.rules.includes(c.expectRule);
    const modOk = !c.expectModule || res.modules.includes(c.expectModule);
    ok = domOk && ruleOk && modOk;
    if (!ok) detail = `got domains=${res.domains.join(',')} rules=${res.rules.join(',')}`;
  } else if (c.type === 'mcp-guard') {
    const r = callMcp(c.tool, c.arguments);
    ok = r.isError === Boolean(c.expectError);
    if (!ok) detail = `expected isError=${c.expectError}, got ${r.isError}`;
  } else if (c.type === 'mcp-ok') {
    const r = callMcp(c.tool, c.arguments);
    ok = !r.isError && (!c.expectContains || r.text.includes(c.expectContains));
    if (!ok) detail = `isError=${r.isError} sample=${r.text.slice(0, 80)}`;
  }
  if (ok) { pass++; console.log(`  PASS ${c.id}`); }
  else { fail++; console.error(`  FAIL ${c.id} -> ${detail}`); }
}

console.log(`llm-evals: PASS=${pass} FAIL=${fail}`);
process.exit(fail ? 1 : 0);
