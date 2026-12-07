#!/usr/bin/env node
'use strict';

/** Conservative observability audit. It never requires a vendor SDK; unsafe secret logging is always reportable. */
const fs = require('fs');
const path = require('path');
const { parseArgs, walk, readText, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const EXTS = ['.js', '.mjs', '.cjs', '.ts', '.tsx', '.py', '.php', '.cs', '.java', '.go', '.rs'];
const LOG = /(?:console\.(?:log|info|warn|error)|Console\.(?:WriteLine|Write)|logger?\.(?:log|info|warn|error|debug)|Log(?:Information|Warning|Error|Debug)|\bprint\s*\()/i;
const SECRET = /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|connectionstring|connection[_-]?string|private[_-]?key)\b/i;
function configFor(root) {
  for (const n of ['.observability.json', 'observability.config.json', 'telemetry.config.json']) {
    const f = path.join(root, n); if (!fs.existsSync(f)) continue;
    try { return { file: f, data: JSON.parse(readText(f)) }; } catch (e) { return { file: f, error: e }; }
  }
  return null;
}
function observability(target) {
  const report = makeReport('Observability and SRE audit');
  const abs = path.resolve(target || '.');
  if (!fs.existsSync(abs)) { report.fail('target', `Path not found: ${target}`); return report; }
  const root = fs.statSync(abs).isDirectory() ? findProjectRoot(abs) : findProjectRoot(path.dirname(abs));
  const files = walk(abs, { exts: EXTS, limit: 50000, maxBytes: 5 * 1024 * 1024 });
  let logs = 0, unsafe = 0, text = '';
  for (const file of files) {
    const lines = readText(file).split(/\r?\n/);
    lines.forEach((line, i) => {
      if (!LOG.test(line)) return;
      logs++; text += line + '\n';
      if (SECRET.test(line)) { unsafe++; report.fail('redaction', `${path.relative(root, file)}:${i + 1} log statement contains a secret-like field`); }
    });
  }
  if (!unsafe) report.pass('redaction', 'No obvious secret-like field found in log statements');
  if (!logs) report.info('logging', 'No common logging call found in scanned source');
  const cfg = configFor(root);
  if (!cfg) report.skipped('config', 'No observability config found (.observability.json / observability.config.json)');
  else if (cfg.error) report.fail('config', `${path.relative(root, cfg.file)} invalid JSON: ${cfg.error.message}`);
  else {
    const d = cfg.data || {};
    if (!d.serviceName) report.fail('service-name', 'Observability config must declare serviceName'); else report.pass('service-name', String(d.serviceName));
    const paths = Array.isArray(d.healthPaths) ? d.healthPaths : [];
    const combined = files.map((f) => readText(f)).join('\n');
    if (!paths.length) report.warn('health-paths', 'No healthPaths declared');
    else if (paths.some((p) => combined.includes(String(p)))) report.pass('health-paths', `Configured path(s) referenced: ${paths.join(', ')}`);
    else report.warn('health-paths', `Configured health path(s) not found in source: ${paths.join(', ')}`);
    if (/opentelemetry|activitysource|tracestate|traceparent/i.test(combined)) report.pass('telemetry', 'OpenTelemetry-compatible tracing signal found');
    else if (d.requireOpenTelemetry) report.warn('telemetry', 'requireOpenTelemetry is true but no OpenTelemetry-compatible marker was found');
    else report.skipped('telemetry', 'No OpenTelemetry marker found and requireOpenTelemetry is not enabled');
  }
  return report;
}
const args = parseArgs(process.argv.slice(2));
process.exit(emit(observability(args._[0] || process.cwd()), args));
module.exports = { observability };
