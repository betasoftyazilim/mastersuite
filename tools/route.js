#!/usr/bin/env node
'use strict';

/**
 * Task router: task text and/or file paths -> compact dispatch card
 * (intent, domains, lead/support agents, the ONE module and rule file to read, tools, plan mode).
 * Deterministic, offline, zero model tokens. Data: schema/orchestration.json.
 *
 *   node tools/route.js "PHP login sayfasındaki hatayı düzelt" [--paths=src/login.php | --paths src/login.php] [--project=dir] [--json]
 *   node tools/route.js src/ app/models.sql            (paths only; arguments that exist on disk are paths)
 *   node tools/route.js --list                         intents, commands, agents
 *   node tools/route.js --command=/seo                 which domain/agent a short command belongs to (slash optional)
 *   node tools/route.js --domain=php                   layers, roles and verification of a domain
 */

const fs = require('fs');
const { parseArgs } = require('./lib/common');
const O = require('./lib/orchestration');

function list() {
  const o = O.load();
  const L = ['INTENTS'];
  for (const i of o.intents) L.push(`  ${i.id.padEnd(15)} lead=${i.lead}${i.support.length ? ' +' + i.support.join(',') : ''} plan=${i.plan.mode}${i.plan.template ? '/' + i.plan.template : ''}`);
  L.push('DOMAINS');
  for (const d of o.domains) L.push(`  ${d.id.padEnd(16)} agent=${d.agent} cmds=${d.commands.join(' ')}`);
  L.push('AGENTS');
  for (const a of o.agents) L.push(`  ${a.id.padEnd(24)} [${a.tier}] ${a.domains.join(',')}`);
  console.log(L.join('\n'));
}

function showDomain(id) {
  const o = O.load();
  const d = o.domainById.get(id);
  if (!d) { console.error('Unknown domain: ' + id); process.exit(2); }
  let detail = null;
  try { detail = JSON.parse(fs.readFileSync(O.ROOT + '/' + d.detail, 'utf8')); } catch { /* optional */ }
  const L = [`${d.id}: agent=${d.agent} module=${d.module} rules=${d.rules.join(',') || '-'} tools=${d.tools.join(',')}`];
  if (detail) {
    detail.layers.forEach((l) => L.push(`  layer ${l.id}: ${l.responsibility}`));
    detail.roles.forEach((r) => L.push(`  role ${r.id}: ${r.how.join(' -> ')}`));
    detail.verification.forEach((v) => L.push(`  verify: ${v}`));
  }
  console.log(L.join('\n'));
}

const VALUE_FLAGS = ['paths', 'project', 'task', 'domain', 'command'];

function main() {
  const args = parseArgs(process.argv.slice(2), VALUE_FLAGS);
  for (const k of VALUE_FLAGS) if (args[k] === true) { console.error(`--${k} needs a value (--${k}=<value> or --${k} <value>)`); process.exit(2); }
  if (args.list) return list();
  if (args.domain) return showDomain(args.domain);
  if (args.command) {
    const o = O.load();
    // Git Bash (MSYS) rewrites "/seo" into "C:/Program Files/Git/seo": only the last path segment is the command
    const cmd = '/' + String(args.command).split(/[\\/]/).filter(Boolean).pop();
    const d = o.domains.find((x) => x.commands.includes(cmd));
    console.log(d ? `${cmd} -> domain=${d.id} agent=${d.agent} module=${cmd === '/profesyonel' ? O.route({ task: cmd }).modules[0] : d.module}` : `${cmd}: no domain`);
    return;
  }

  const textParts = [];
  const paths = args.paths ? String(args.paths).split(',').filter(Boolean) : [];
  for (const a of args._) {
    if (fs.existsSync(a)) paths.push(a); else textParts.push(a);
  }
  if (args.task) textParts.push(String(args.task));
  const task = textParts.join(' ').trim();
  if (!task && !paths.length) {
    console.error('Usage: node tools/route.js "<task>" [--paths=a,b] [--project=dir] [--json] | --list | --command=/x | --domain=id');
    process.exit(2);
  }
  const card = O.route({ task, paths, project: args.project || null });
  console.log(args.json ? JSON.stringify(card, null, 2) : O.renderCard(card));
}

main();
