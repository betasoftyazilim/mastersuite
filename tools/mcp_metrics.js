#!/usr/bin/env node
'use strict';

/**
 * MCP Tool Latency & Error-Rate Analyzer.
 * Reads secret-free audit records from os.tmpdir()/master-suite/audit.jsonl.
 * Usage: node tools/mcp_metrics.js [--json]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const AUDIT_LOG = path.join(os.tmpdir(), 'master-suite', 'audit.jsonl');

function summarize(file = AUDIT_LOG) {
  if (!fs.existsSync(file)) return { total: 0, tools: [] };
  const stats = new Map();
  let total = 0;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    let r;
    try { r = JSON.parse(line); } catch { continue; }
    const name = String(r.tool || 'unknown');
    if (!stats.has(name)) stats.set(name, { tool: name, calls: 0, ok: 0, fail: 0, ms: [] });
    const s = stats.get(name);
    s.calls++;
    total++;
    if (r.ok) s.ok++; else s.fail++;
    if (typeof r.ms === 'number' && Number.isFinite(r.ms)) s.ms.push(r.ms);
  }
  const tools = [...stats.values()].map((s) => {
    const sorted = s.ms.slice().sort((a, b) => a - b);
    const avg = sorted.length ? Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : 0;
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const errRate = s.calls ? Math.round((s.fail / s.calls) * 1000) / 10 : 0;
    return { tool: s.tool, calls: s.calls, ok: s.ok, fail: s.fail, errorRatePct: errRate, avgMs: avg, p95Ms: p95 };
  }).sort((a, b) => b.calls - a.calls);
  return { total, tools };
}

if (require.main === module) {
  const asJson = process.argv.includes('--json');
  const res = summarize();
  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else if (!res.total) {
    console.log('mcp_metrics: henüz audit.jsonl kaydı yok (0 çağrı).');
  } else {
    console.log(`mcp_metrics: toplam=${res.total} çağrı`);
    for (const t of res.tools) {
      console.log(`  - ${t.tool}: calls=${t.calls} ok=${t.ok} fail=${t.fail} err=${t.errorRatePct}% avg=${t.avgMs}ms p95=${t.p95Ms}ms`);
    }
  }
}

module.exports = { summarize };
