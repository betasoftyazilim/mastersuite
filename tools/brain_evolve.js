#!/usr/bin/env node
'use strict';

/**
 * Engine 4 (E4) — Skill Evolution Verification & Closure Pipeline.
 * Connects brain-approvals.jsonl and feedback-queue.md to deterministic verification gates
 * (eval-suite, skill-quality, validate orchestration). Never closes an item if any check fails.
 *
 * Usage:
 *   node tools/brain_evolve.js --list [--queue-file=<path>] [--json]
 *   node tools/brain_evolve.js --verify [--json]
 *   node tools/brain_evolve.js --close=<ID> [--queue-file=<path>] [--json]
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const brain = require('./lib/brain');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_QUEUE = path.join(ROOT, 'skills', 'qa', 'bug-reports', 'feedback-queue.md');

function parseFlags(argv) {
  const f = {};
  for (const a of argv) {
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
    else f[a.slice(2)] = true;
  }
  return f;
}

function readQueueItems(queueFile = DEFAULT_QUEUE) {
  if (!fs.existsSync(queueFile)) return [];
  const lines = brain.noBom(fs.readFileSync(queueFile, 'utf8')).split(/\r?\n/);
  const items = [];
  for (const line of lines) {
    if (!/^\|\s*(?:GAP|BUG|QA)-[A-Z0-9-]+/i.test(line)) continue;
    const cols = line.split('|').slice(1, -1).map((s) => s.trim());
    if (cols.length < 6) continue;
    items.push({ id: cols[0], date: cols[1], source: cols[2], target: cols[3], summary: cols[4], status: cols[5] });
  }
  return items;
}

function readApprovals() {
  const file = path.join(brain.globalStoreDir(), 'brain-approvals.jsonl');
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of brain.noBom(fs.readFileSync(file, 'utf8')).split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* skip malformed line */ }
  }
  return out;
}

function runVerifyGate(customChecks = null) {
  const checks = customChecks || [
    { id: 'skill-quality', args: [path.join(ROOT, 'tools', 'skill-quality.js')] },
    { id: 'orchestration', args: [path.join(ROOT, 'tools', 'validate.js'), 'orchestration'] },
    { id: 'llm-evals', args: [path.join(ROOT, 'tools', 'tests', 'llm-evals', 'run_evals.js')] },
  ];
  const results = [];
  let ok = true;
  for (const c of checks) {
    const script = c.args[0];
    if (!fs.existsSync(script)) {
      results.push({ id: c.id, status: 'SKIPPED', code: 0, output: `missing: ${script}` });
      continue;
    }
    const r = spawnSync(process.execPath, c.args, { cwd: ROOT, encoding: 'utf8', timeout: 30000, windowsHide: true });
    const passed = r.status === 0;
    if (!passed) ok = false;
    results.push({
      id: c.id,
      status: passed ? 'PASS' : 'FAIL',
      code: r.status,
      output: ((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/).slice(-3).join(' | '),
    });
  }
  return { ok, results };
}

function closeQueueItem(id, { queueFile = DEFAULT_QUEUE, checks = null } = {}) {
  const targetId = String(id || '').trim().toUpperCase();
  if (!targetId) throw new Error('Kapatılacak ID gerekli.');
  const gate = runVerifyGate(checks);
  if (!gate.ok) {
    return { closed: false, id: targetId, reason: 'verification-failed', gate };
  }
  if (!fs.existsSync(queueFile)) {
    return { closed: false, id: targetId, reason: 'queue-missing', gate };
  }
  const raw = brain.noBom(fs.readFileSync(queueFile, 'utf8'));
  const lines = raw.split(/\r?\n/);
  let found = false;
  const updated = lines.map((line) => {
    if (line.trim().toUpperCase().startsWith(`| ${targetId} `)) {
      found = true;
      return line.replace(/\|\s*AÇIK\s*\|\s*$/i, '| DOĞRULANDI / KAPALI |');
    }
    return line;
  });
  if (!found) return { closed: false, id: targetId, reason: 'not-found', gate };
  fs.writeFileSync(queueFile, updated.join('\n'), 'utf8');
  try {
    require('./brain/m3-memory/memory_logger').logSkillIncident({
      id: targetId,
      skillPath: 'skills/',
      kind: 'upgrade',
      userSignal: `Kuyruk öğesi doğrulandı ve kapatıldı (${targetId})`,
      researchNote: gate.results.map((r) => `${r.id}:${r.status}`).join(', '),
      status: 'closed',
      verifyResult: 'PASS',
      resolvedAt: new Date().toISOString(),
    });
  } catch { /* non-fatal */ }
  return { closed: true, id: targetId, gate };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const queueFile = args['queue-file'] ? path.resolve(args['queue-file']) : DEFAULT_QUEUE;

  if (args.list) {
    const data = { queue: readQueueItems(queueFile), approvals: readApprovals() };
    if (args.json) { console.log(JSON.stringify(data, null, 2)); return; }
    console.log(`BRAIN_EVOLVE list | queue=${data.queue.length} approvals=${data.approvals.length}`);
    for (const q of data.queue) console.log(`  - [${q.status}] ${q.id} (${q.target}) ${q.summary}`);
    return;
  }

  if (args.verify) {
    const gate = runVerifyGate();
    if (args.json) { console.log(JSON.stringify(gate, null, 2)); }
    else {
      console.log(`BRAIN_EVOLVE verify=${gate.ok ? 'PASS' : 'FAIL'}`);
      for (const r of gate.results) console.log(`  - [${r.status}] ${r.id}: ${r.output}`);
    }
    process.exit(gate.ok ? 0 : 1);
  }

  if (args.close) {
    const res = closeQueueItem(args.close, { queueFile });
    if (args.json) console.log(JSON.stringify(res, null, 2));
    else console.log(res.closed ? `BRAIN_EVOLVE_CLOSED ${res.id}` : `BRAIN_EVOLVE_REFUSED ${res.id} (${res.reason})`);
    process.exit(res.closed ? 0 : 1);
  }

  console.error('Kullanım: node tools/brain_evolve.js --list | --verify | --close=<ID>');
  process.exit(2);
}

if (require.main === module) main();

module.exports = { readQueueItems, readApprovals, runVerifyGate, closeQueueItem };
