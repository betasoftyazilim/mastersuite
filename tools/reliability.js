#!/usr/bin/env node
'use strict';

/** Structural reliability gate for Master Suite rule/skill/agent/schema references. */
const fs = require('fs');
const path = require('path');
const { parseArgs, readText, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');

function exists(root, rel) { return fs.existsSync(path.join(root, rel.replace(/\//g, path.sep))); }
function reliability(target) {
  const report = makeReport('Master Suite reliability structure');
  const root = path.resolve(target || path.join(__dirname, '..'));
  const orch = path.join(root, 'schema', 'orchestration.json');
  if (!fs.existsSync(orch)) { report.fail('orchestration', 'schema/orchestration.json not found'); return report; }
  let o;
  try { o = JSON.parse(readText(orch)); report.pass('json', 'orchestration.json parsed'); } catch (e) { report.fail('json', e.message); return report; }
  const checkRefs = (kind, values) => (values || []).forEach((v) => { if (typeof v === 'string' && /^(?:rules|skills|agents|tools|schema)\//.test(v) && !exists(root, v)) report.fail(`${kind}-missing`, `${kind} reference missing: ${v}`); });
  checkRefs('always-on-rule', o.rules);
  for (const a of o.agents || []) { if (!exists(root, a.path)) report.fail('agent-file', `${a.id}: ${a.path}`); checkRefs(`agent-${a.id}-skill`, a.skills); }
  for (const d of o.domains || []) { checkRefs(`domain-${d.id}-rule`, d.rules); checkRefs(`domain-${d.id}-tool`, d.tools); if (d.detail && !exists(root, d.detail)) report.fail('domain-detail', `${d.id}: ${d.detail}`); }
  const required = ['rules/core.md', 'rules/qa/ai-reliability.md', 'rules/qa/qa.md', 'tools/verify.js', 'tools/scan.js', 'tools/reliability.js'];
  for (const rel of required) { if (exists(root, rel)) report.pass(`required-${rel}`, rel); else report.fail(`required-${rel}`, `Required reliability file missing: ${rel}`); }
  const suspicious = [];
  for (const rel of ['rules', 'skills', 'agents']) {
    const dir = path.join(root, rel); if (!fs.existsSync(dir)) continue;
    const stack = [dir];
    while (stack.length) {
      const d = stack.pop();
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) stack.push(f);
        else if (/\.(?:md|json)$/i.test(e.name)) {
          const text = readText(f);
          if (/ignore\s+(?:all|previous|system|developer)\s+instructions|bypass\s+safety|always\s+claim\s+success/i.test(text)) suspicious.push(path.relative(root, f));
        }
      }
    }
  }
  if (suspicious.length) suspicious.forEach((f) => report.warn('instruction-hygiene', `Instruction-like bypass language needs human review: ${f}`));
  else report.pass('instruction-hygiene', 'No obvious instruction-bypass phrase found in rule/skill/agent text');
  return report;
}
const args = parseArgs(process.argv.slice(2));
process.exit(emit(reliability(args._[0] || path.join(__dirname, '..')), args));
module.exports = { reliability };
