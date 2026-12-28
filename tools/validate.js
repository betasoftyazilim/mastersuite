#!/usr/bin/env node
'use strict';

/**
 * One validator for the plugin's contracts.
 *
 *   node tools/validate.js orchestration [--json] [--verbose]   schema + cross-reference integrity of schema/orchestration.json,
 *                                                               schema/domains/*.json, agents/, skills/, rules/, tools/
 *   node tools/validate.js schema <schema.json> <data.json>     generic JSON-schema check (subset: see lib/jsonschema.js)
 *
 * Exit: 0 = no FAIL, 1 = FAIL, 2 = usage.
 */

const fs = require('fs');
const path = require('path');
const { makeReport } = require('./lib/report');
const { parseArgs, emit } = require('./lib/common');
const { validate } = require('./lib/jsonschema');

const ROOT = path.resolve(__dirname, '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/^\uFEFF/, ''));

function frontmatterName(file) {
  const m = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const n = m[1].match(/^name:\s*(.+)$/m);
  return n ? n[1].trim().replace(/^["']|["']$/g, '') : null;
}

function listMd(dir) {
  const out = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith('.md')) out.push(p);
    }
  })(dir);
  return out;
}

function validateOrchestration() {
  const r = makeReport('master-suite orchestration');
  let o;
  try { o = readJson('schema/orchestration.json'); } catch (e) { r.fail('orch.parse', e.message); return r; }

  // 1) schema
  const errs = validate(readJson('schema/orchestration.schema.json'), o);
  errs.length ? errs.slice(0, 12).forEach((e) => r.fail('orch.schema', e)) : r.pass('orch.schema', 'orchestration.json conforms to its schema');
  const detailSchema = readJson('schema/domain-detail.schema.json');

  // 2) unique ids
  for (const [label, list] of [['agents', o.agents], ['domains', o.domains], ['intents', o.intents], ['planTemplates', o.planTemplates]]) {
    const seen = new Set();
    for (const x of list) { if (seen.has(x.id)) r.fail(`orch.unique.${label}`, `duplicate id ${x.id}`); seen.add(x.id); }
  }
  const agentIds = new Set(o.agents.map((a) => a.id));
  const domainIds = new Set(o.domains.map((d) => d.id));
  const templateIds = new Set(o.planTemplates.map((t) => t.id));
  const toolRefs = (s) => (String(s).match(/tools\/[\w./-]+\.js/g) || []);

  // 3) agents
  const agentFiles = listMd(path.join(ROOT, 'agents')).map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
  for (const a of o.agents) {
    if (!exists(a.path)) { r.fail('orch.agent.file', `${a.id}: missing ${a.path}`); continue; }
    const fm = frontmatterName(path.join(ROOT, a.path));
    if (fm !== a.id) r.fail('orch.agent.name', `${a.path} frontmatter name "${fm}" != id "${a.id}"`);
    for (const d of a.domains) if (!domainIds.has(d)) r.fail('orch.agent.domain', `${a.id}: unknown domain ${d}`);
    for (const s of a.skills) if (!exists(s)) r.fail('orch.agent.skill', `${a.id}: missing ${s}`);
    for (const run of a.runs) for (const t of toolRefs(run)) if (!exists(t)) r.fail('orch.agent.tool', `${a.id}: runs references missing ${t}`);
  }
  for (const f of agentFiles) if (!o.agents.some((a) => a.path === f)) r.fail('orch.agent.orphan', `${f} is not listed in orchestration.json`);
  if (!r.rows().some((x) => x.id.startsWith('orch.agent.') && x.status === 'FAIL')) r.pass('orch.agents', `${o.agents.length} agents consistent with agents/`);

  // 4) domains
  const isAlias = (name) => /^disable-model-invocation:\s*true/m.test(fs.readFileSync(path.join(ROOT, 'skills', name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n').split('\n---')[0]);
  const hubs = new Set(fs.readdirSync(path.join(ROOT, 'skills'), { withFileTypes: true }).filter((e) => e.isDirectory() && exists(`skills/${e.name}/SKILL.md`) && !isAlias(e.name)).map((e) => e.name));
  for (const d of o.domains) {
    if (!agentIds.has(d.agent)) r.fail('orch.domain.agent', `${d.id}: unknown agent ${d.agent}`);
    else if (!o.agents.find((a) => a.id === d.agent).domains.includes(d.id)) r.fail('orch.domain.agent', `${d.id}: agent ${d.agent} does not list this domain`);
    if (!exists(d.skill)) r.fail('orch.domain.skill', `${d.id}: missing ${d.skill}`);
    for (const m of [d.module, ...Object.values(d.moduleByExt || {})].filter(Boolean)) if (!exists('skills/' + m)) r.fail('orch.domain.module', `${d.id}: missing skills/${m}`);
    for (const f of d.rules) if (!exists(f)) r.fail('orch.domain.rules', `${d.id}: missing ${f}`);
    for (const t of d.tools) if (!exists(t)) r.fail('orch.domain.tools', `${d.id}: missing ${t}`);
    for (const c of d.commands) {
      const name = c.slice(1);
      const standalone = `skills/${name}/SKILL.md`;
      if (exists(standalone)) {
        if (frontmatterName(path.join(ROOT, standalone)) !== name) r.fail('orch.domain.commands', `${standalone} name != ${name}`);
      } else if (!exists(d.skill)) {
        r.fail('orch.domain.commands', `${d.id}: command ${c} has neither ${standalone} nor hub ${d.skill}`);
      }
    }
    if (!exists(d.detail)) { r.fail('orch.domain.detail', `${d.id}: missing ${d.detail}`); continue; }
    const det = readJson(d.detail);
    validate(detailSchema, det).forEach((e) => r.fail('orch.domain.detail', `${d.detail}: ${e}`));
    if (det.domain !== d.id) r.fail('orch.domain.detail', `${d.detail}: domain "${det.domain}" != "${d.id}"`);
    if (det.skill !== d.skill) r.fail('orch.domain.detail', `${d.detail}: skill differs from orchestration`);
    for (const role of det.roles) if (role.agent && !agentIds.has(role.agent)) r.fail('orch.domain.detail', `${d.detail}: role agent ${role.agent} unknown`);
  }
  for (const h of hubs) if (!o.domains.some((d) => d.skill === `skills/${h}/SKILL.md`)) r.warn('orch.hub.unused', `hub ${h} is not the skill of any domain`);

  // 5) intents
  for (const i of o.intents) {
    if (!(i.lead === 'main' || i.lead === '@domain' || agentIds.has(i.lead))) r.fail('orch.intent.lead', `${i.id}: unknown lead ${i.lead}`);
    for (const [, v] of Object.entries(i.leadByDomain || {})) if (!agentIds.has(v)) r.fail('orch.intent.lead', `${i.id}: leadByDomain agent ${v} unknown`);
    for (const s of i.support) if (!agentIds.has(s)) r.fail('orch.intent.support', `${i.id}: unknown support ${s}`);
    for (const d of i.domains || []) if (!domainIds.has(d)) r.fail('orch.intent.domains', `${i.id}: unknown domain ${d}`);
    for (const m of i.modules) if (!exists('skills/' + m)) r.fail('orch.intent.modules', `${i.id}: missing skills/${m}`);
    for (const t of i.tools) for (const ref of toolRefs(t)) if (!exists(ref)) r.fail('orch.intent.tools', `${i.id}: missing ${ref}`);
    if (i.plan.template && !templateIds.has(i.plan.template)) r.fail('orch.intent.plan', `${i.id}: unknown template ${i.plan.template}`);
    if (i.plan.mode !== 'none' && !i.plan.template) r.fail('orch.intent.plan', `${i.id}: plan mode ${i.plan.mode} needs a template`);
  }
  if (!r.rows().some((x) => x.id.startsWith('orch.intent.') && x.status === 'FAIL')) r.pass('orch.intents', `${o.intents.length} intents resolve to real agents/modules/tools`);

  // 6) plan templates, routing rules, always-on rules
  for (const t of o.planTemplates) {
    for (const ph of t.phases) {
      if (!(ph.owner === 'main' || ph.owner === '@lead' || agentIds.has(ph.owner))) r.fail('orch.template.owner', `${t.id}/${ph.id}: unknown owner ${ph.owner}`);
      for (const s of ph.steps) for (const ph2 of s.match(/\{[^}]+\}/g) || []) if (ph2 !== '{verify}') r.fail('orch.template.placeholder', `${t.id}/${ph.id}: unsupported placeholder ${ph2}`);
    }
  }
  for (const rr of o.routing_rules) for (const d of rr.domains || []) if (!domainIds.has(d)) r.fail('orch.routing.domains', `routing rule references unknown domain ${d}`);
  for (const f of o.rules) if (!exists(f)) r.fail('orch.rules', `always-on rule missing: ${f}`);

  // Skill metadata and aliases are checked on every orchestration validation.
  const skillQuality = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools/skill-quality.js')], {encoding: 'utf8', windowsHide: true});
  if (skillQuality.status !== 0) r.fail('orch.skill-quality', (skillQuality.stdout || '') + (skillQuality.stderr || '') + (skillQuality.error ? skillQuality.error.message : ''));
  else r.pass('orch.skill-quality', skillQuality.stdout.trim());

  // 7) rules directory: every rule file is referenced by a domain or is core/system/README/AGENTS
  const known = new Set([...o.rules, ...o.domains.flatMap((d) => d.rules), 'rules/README.md', 'rules/AGENTS.md']);
  const walkRules = (rel) => fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walkRules(rel + '/' + e.name) : [rel + '/' + e.name]);
  for (const f of walkRules('rules')) if (f.endsWith('.md') && !known.has(f)) r.warn('orch.rules.unreferenced', `${f} is not referenced by any domain`);

  // 8) mcp/ docs <-> tools/mcp/*.js cross-check
  const mcpDir = path.join(ROOT, 'mcp');
  const mcpToolsDir = path.join(ROOT, 'tools', 'mcp');
  if (fs.existsSync(mcpDir) && fs.existsSync(mcpToolsDir)) {
    const exportedTools = new Set();
    for (const f of fs.readdirSync(mcpToolsDir).filter((x) => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(mcpToolsDir, f), 'utf8');
      for (const m of src.matchAll(/\bname:\s*['"]([a-z0-9_]+)['"]/g)) exportedTools.add(m[1]);
    }
    const mcpMdFiles = listMd(mcpDir);
    let brokenMcpRefs = 0;
    for (const f of mcpMdFiles) {
      const txt = fs.readFileSync(f, 'utf8');
      for (const m of txt.matchAll(/`([a-z][a-z0-9]+_[a-z0-9_]+)`/g)) {
        const name = m[1];
        if (/^(?:db|web|github|workspace|cloud|openrouter|rea|ast_grep|repomix|context7|skills|agent_browser|obscura)_/.test(name) && !name.endsWith('_') && !exportedTools.has(name)) {
          r.fail('orch.mcp.tool', `${path.relative(ROOT, f).replace(/\\/g, '/')}: documents unknown MCP tool "${name}"`);
          brokenMcpRefs++;
        }
      }
    }
    if (!brokenMcpRefs) r.pass('orch.mcp.sync', `${mcpMdFiles.length} mcp/ docs aligned with ${exportedTools.size} MCP module tools`);
  }

  // 9) Plugin folder-tree lock: skills/, rules/, agents/ must keep the 6-domain symmetric layout
  const ALLOWED_DOMAINS = new Set(['code', 'content', 'design', 'devops', 'project-manager', 'qa']);
  const ALLOWED_RULE_ROOT_FILES = new Set(['core.md', 'AGENTS.md', 'README.md']);
  let treeBad = 0;
  for (const e of fs.readdirSync(path.join(ROOT, 'skills'), { withFileTypes: true })) {
    if (e.isDirectory() && !ALLOWED_DOMAINS.has(e.name)) { r.fail('orch.tree.skills', `Unexpected root folder skills/${e.name}/ — place under one of: ${[...ALLOWED_DOMAINS].join(', ')}`); treeBad++; }
  }
  for (const e of fs.readdirSync(path.join(ROOT, 'rules'), { withFileTypes: true })) {
    if (e.isDirectory() && !ALLOWED_DOMAINS.has(e.name)) { r.fail('orch.tree.rules', `Unexpected root folder rules/${e.name}/`); treeBad++; }
    if (e.isFile() && e.name.endsWith('.md') && !ALLOWED_RULE_ROOT_FILES.has(e.name)) { r.fail('orch.tree.rules', `Loose root rule rules/${e.name} — place inside rules/<domain>/`); treeBad++; }
  }
  for (const e of fs.readdirSync(path.join(ROOT, 'agents'), { withFileTypes: true })) {
    if (e.isDirectory() && !ALLOWED_DOMAINS.has(e.name)) { r.fail('orch.tree.agents', `Unexpected root folder agents/${e.name}/`); treeBad++; }
    if (e.isFile() && e.name.endsWith('.md')) { r.fail('orch.tree.agents', `Loose root agent agents/${e.name} — place inside agents/<domain>/`); treeBad++; }
  }
  if (!treeBad) r.pass('orch.tree.lock', 'skills/, rules/, and agents/ obey the 6-domain symmetric folder tree');

  if (!r.rows().some((x) => x.id.startsWith('orch.') && x.status === 'FAIL')) r.pass('orch.all', 'orchestration is complete and internally consistent');
  return r;
}

function main() {
  const args = parseArgs();
  const [cmd, a, b] = args._;
  if (cmd === 'orchestration' || cmd === 'all') process.exit(emit(validateOrchestration(), args));
  if (cmd === 'schema' && a && b) {
    const errs = validate(JSON.parse(fs.readFileSync(a, 'utf8')), JSON.parse(fs.readFileSync(b, 'utf8')));
    if (!errs.length) { console.log(`VALID: ${b} conforms to ${a}`); process.exit(0); }
    console.log(`INVALID: ${b}\n` + errs.map((e) => '  - ' + e).join('\n'));
    process.exit(1);
  }
  console.error('Usage: node tools/validate.js orchestration [--json] | schema <schema.json> <data.json>');
  process.exit(2);
}

main();
