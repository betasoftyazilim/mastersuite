'use strict';

/**
 * M6 — Gözlemlenebilirlik, HTML Sağlık Raporu ve Güvenli JSON Yedek/İçe Aktarma.
 */

const report = require('../../memory_report');
const roi = require('./roi_report');
const schemaFeed = require('./schema_feed');
const resultGate = require('./result_gate');

module.exports = {
  id: 'M6',
  folder: 'tools/brain/m6-observability',
  buildReport: report.buildReport,
  exportLessons: report.exportLessons,
  importLessons: report.importLessons,
  writeHtmlReport: report.writeHtmlReport,
  countOpenGaps: report.countOpenGaps,
  computeRoi: roi.computeRoi,
  buildSchemaState: schemaFeed.buildSchemaState,
  writeSchemaFeed: schemaFeed.writeSchemaFeed,
  evaluateResultGate: resultGate.evaluateResultGate,
  REQUIRED_CHECKS: resultGate.REQUIRED_CHECKS,
};
