#!/usr/bin/env node
'use strict';

/**
 * Live Schema Feed Generator (tools/brain/m6-observability/schema_feed.js).
 * Reads REAL local state (directives, lessons, approvals, handoffs, backups, gaps, telemetry)
 * and writes external JS `schema-state.js` so Desktop\schema\index.html updates itself truthfully
 * without manual edits or inline JS. Zero secrets/CSRF tokens written. UTF-8 without BOM.
 *
 * Usage: node tools/brain/m6-observability/schema_feed.js [--project=<dir>] [--out=<schemaDir>] [--json]
 */

const fs = require('fs');
const path = require('path');
const brain = require('../../lib/brain');
const report = require('../../memory_report');

function parseFlags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else if (['project', 'out'].includes(a.slice(2)) && argv[i + 1] && !argv[i + 1].startsWith('--')) {
        f[a.slice(2)] = argv[++i];
      } else f[a.slice(2)] = true;
    }
  }
  return f;
}

function countJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

function countFiles(dir, re) {
  try {
    if (!fs.existsSync(dir)) return 0;
    return fs.readdirSync(dir).filter((f) => re.test(f)).length;
  } catch { return 0; }
}

function readTelemetrySafe() {
  try {
    const tele = require('../../token_telemetry');
    const r = tele.readRealTelemetry();
    if (r && r.measured) {
      return { measured: true, percentUsed: r.percentUsed, contextTokens: r.contextTokens, contextWindow: r.contextWindow, provider: r.provider };
    }
  } catch { /* ignore */ }
  return { measured: false, percentUsed: null, contextTokens: null, contextWindow: null, provider: 'unknown' };
}

function buildSchemaState(projectDir = null) {
  const storeDir = brain.globalStoreDir();
  const rep = report.buildReport(projectDir);
  const directivesGlobal = brain.loadDirectives('global').filter((d) => d.active);
  const directivesProject = brain.loadDirectives('project', projectDir).filter((d) => d.active);
  const approvals = countJsonl(path.join(storeDir, 'brain-approvals.jsonl'));
  const handoffs = countJsonl(path.join(storeDir, 'handoffs.jsonl'));
  const backupsCount = countFiles(path.join(storeDir, 'backups'), /\.(?:json|md)$/i);
  const tele = readTelemetrySafe();
  const roi = require('./roi_report').computeRoi(projectDir);
  let dbStats = { ok: false, sizeBytes: 0, counts: {} };
  try { dbStats = require('../m3-memory/brain_db').getStats(); } catch { /* ignore */ }
  let hostSyncState = { status: 'unknown', hostFingerprint: '', lastCheckAt: '', lastRepairAt: '', appUpdateDetected: false, targets: ['antigravity-hooks', 'antigravity-mcp', 'antigravity-plugin', 'claude-plugin', 'codex-plugin', 'ms-defaults'] };
  try {
    const hsFile = path.join(storeDir, 'host-sync-state.json');
    if (fs.existsSync(hsFile)) {
      const hs = JSON.parse(fs.readFileSync(hsFile, 'utf8'));
      hostSyncState = {
        status: hs.repaired && hs.repaired.length ? 'repaired' : 'in-sync',
        hostFingerprint: hs.hostFingerprint || '',
        lastCheckAt: hs.lastCheckAt || '',
        lastRepairAt: hs.lastRepairAt || '',
        appUpdateDetected: Boolean(hs.appUpdateDetected),
        targets: ['antigravity-hooks', 'antigravity-mcp', 'antigravity-plugin', 'claude-plugin', 'codex-plugin', 'ms-defaults'],
      };
    }
  } catch { /* ignore */ }

  return {
    generatedAt: new Date().toISOString(),
    hostSync: hostSyncState,
    dbOk: Boolean(dbStats && dbStats.ok),
    dbBytes: dbStats && dbStats.sizeBytes ? dbStats.sizeBytes : 0,
    dbTables: dbStats && dbStats.counts ? Object.keys(dbStats.counts).length : 0,
    dbCatalogDocs: dbStats && dbStats.counts ? dbStats.counts.catalog_docs || 0 : 0,
    dbSummaries: dbStats && dbStats.counts ? dbStats.counts.context_summaries || 0 : 0,
    dbResearchLogs: dbStats && dbStats.counts ? dbStats.counts.research_logs || 0 : 0,
    directivesCount: directivesGlobal.length + directivesProject.length,
    directivesGlobal: directivesGlobal.length,
    directivesProject: directivesProject.length,
    directives: [...directivesProject, ...directivesGlobal].map((d) => ({
      id: d.id,
      scope: d._scope || 'global',
      category: d.category,
      weight: d.weight,
      text: d.text,
    })),
    lessonsGlobalActive: rep.global.active,
    lessonsGlobalTotal: rep.global.total,
    lessonsProjectActive: rep.project.active,
    promotedTotal: rep.global.promoted + rep.project.promoted,
    openSkillGaps: rep.openSkillGaps,
    mcpCalls: rep.mcpCalls,
    approvalsCount: approvals.length,
    handoffsCount: handoffs.filter((h) => h.status === 'opened').length,
    rolloversCount: handoffs.filter((h) => h.type === 'rollover' && h.status === 'completed').length,
    backupsCount,
    telemetry: tele,
    roi,
  };
}

function writeSchemaFeed(outDir, projectDir = null) {
  const state = buildSchemaState(projectDir);
  const targetDir = path.resolve(outDir);
  fs.mkdirSync(targetDir, { recursive: true });
  const filePath = path.join(targetDir, 'schema-state.js');
  const js = `'use strict';\nwindow.BRAIN_LIVE_STATE = ${JSON.stringify(state, null, 2)};\n`;
  fs.writeFileSync(filePath, js, 'utf8');
  return { filePath, state };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  if (args.out) {
    const res = writeSchemaFeed(args.out, args.project || null);
    console.log(args.json ? JSON.stringify(res, null, 2) : `SCHEMA_FEED_OK file=${res.filePath} directives=${res.state.directivesCount} lessons=${res.state.lessonsGlobalActive}`);
    return;
  }
  const state = buildSchemaState(args.project || null);
  console.log(JSON.stringify(state, null, 2));
}

if (require.main === module) main();

module.exports = { buildSchemaState, writeSchemaFeed };
