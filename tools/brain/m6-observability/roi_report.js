#!/usr/bin/env node
'use strict';

/**
 * Honest Brain ROI & Savings Telemetry (tools/brain/m6-observability/roi_report.js).
 * Computes real disk-derived metrics only — explicitly labels measured vs structural figures.
 * Never fabricates token savings or scores. UTF-8 without BOM.
 *
 * Usage: node tools/brain/m6-observability/roi_report.js [--project=<dir>] [--json]
 */

const fs = require('fs');
const path = require('path');
const brain = require('../../lib/brain');
const report = require('../../memory_report');

function readJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

function computeRoi(projectDir = null) {
  const storeDir = brain.globalStoreDir();
  const globLessons = brain.loadLessons('global', null, { noSeed: true });
  const projLessons = brain.loadLessons('project', projectDir, { noSeed: true });
  const allLessons = [...globLessons, ...projLessons];

  const totalHits = allLessons.reduce((n, l) => n + (Number(l.hits) || 1), 0);
  const duplicatesPrevented = allLessons.reduce((n, l) => n + Math.max(0, (Number(l.hits) || 1) - 1), 0);
  const totalRecalls = allLessons.reduce((n, l) => n + (Number(l.used_count) || 0), 0);
  const promotedRules = allLessons.filter((l) => brain.shouldPromote(l)).length;
  const directivesCount = brain.loadDirectives('global').filter((d) => d.active).length
    + brain.loadDirectives('project', projectDir).filter((d) => d.active).length;

  const approvals = readJsonl(path.join(storeDir, 'brain-approvals.jsonl'));
  const handoffs = readJsonl(path.join(storeDir, 'handoffs.jsonl'));
  const rep = report.buildReport(projectDir);

  return {
    source: 'measured-from-disk',
    lessonsActive: allLessons.filter((l) => !l.archived).length,
    lessonsTotal: allLessons.length,
    totalHits,
    duplicatesPrevented,
    totalRecalls,
    promotedRules,
    directivesCount,
    approvalsLogged: approvals.length,
    handoffsOpened: handoffs.filter((h) => h.status === 'opened').length,
    rolloversCompleted: handoffs.filter((h) => h.type === 'rollover' && h.status === 'completed').length,
    openSkillGaps: rep.openSkillGaps,
    mcpCalls: rep.mcpCalls,
    note: 'Gerçek disk kayıtlarından hesaplanır; tahmini token rakamı üretilmez.',
  };
}

function main() {
  const args = process.argv.slice(2);
  const projArg = args.find((a) => a.startsWith('--project='));
  const roi = computeRoi(projArg ? projArg.slice('--project='.length) : null);
  if (args.includes('--json')) {
    console.log(JSON.stringify(roi, null, 2));
    return;
  }
  console.log(`BRAIN_ROI | ders=${roi.lessonsActive}/${roi.lessonsTotal} | tekrar=${roi.totalHits} | önlenenKopya=${roi.duplicatesPrevented} | hatırlama=${roi.totalRecalls} | terfi=${roi.promotedRules} | direktif=${roi.directivesCount} | onay=${roi.approvalsLogged} | devir=${roi.handoffsOpened} | rollover=${roi.rolloversCompleted} | mcp=${roi.mcpCalls}`);
}

if (require.main === module) main();

module.exports = { computeRoi };
