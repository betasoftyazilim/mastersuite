#!/usr/bin/env node
'use strict';

/**
 * Project memory CLI: stack profile, plan generation, devir log, status, docs init.
 *
 *   node tools/project.js profile [dir] [--write] [--json]     scan the stack once; --write -> docs/proje_profili.json
 *   node tools/project.js plan "<task>" [--paths=a,b] [--project=dir] [--template=id] [--write] [--json]
 *   node tools/project.js log [dir] "<action>" ["<files>"] ["<status>"] ["<next>"]
 *   node tools/project.js status [dir]
 *   node tools/project.js init [dir] [name]
 */

const path = require('path');
const { parseArgs } = require('./lib/common');
const P = require('./lib/project');

function usage() {
  console.error('Usage: node tools/project.js <profile|plan|log|status|init> ...  (see header of tools/project.js)');
  process.exit(2);
}

function main() {
  const args = parseArgs();
  const [cmd, ...rest] = args._;
  if (!cmd) usage();

  if (cmd === 'profile') {
    const dir = path.resolve(rest[0] || args.project || process.cwd());
    const profile = P.scanProject(dir);
    if (args.write) console.error('yazıldı: ' + P.writeProfile(dir, profile));
    console.log(args.json || !args.write ? JSON.stringify(profile, null, args.json ? 2 : 0) : `profil: ${profile.stack} | domains=${profile.domains.join(',')} | ${profile.entryPoints.length} giriş noktası`);
    return;
  }
  if (cmd === 'plan') {
    const task = rest.join(' ').trim();
    if (!task) usage();
    const res = P.plan(task, {
      paths: args.paths ? String(args.paths).split(',') : [],
      project: args.project ? path.resolve(args.project) : null,
      template: args.template || null,
      write: Boolean(args.write)
    });
    console.log(args.json ? JSON.stringify(res, null, 2) : P.renderPlan(res));
    return;
  }
  if (cmd === 'log') {
    const hasDir = rest.length > 1 && /[\\/]/.test(rest[0]);
    const dir = hasDir ? rest.shift() : process.cwd();
    const [action, files, status, next] = rest;
    if (!action) usage();
    console.log(P.logDevir(dir, action, files, status, next));
    return;
  }
  if (cmd === 'status') { console.log(P.status(rest[0] || args.project || process.cwd())); return; }
  if (cmd === 'init') {
    const r = P.initDocs(rest[0] || process.cwd(), rest[1] || undefined);
    console.log('Dokümantasyon hazır: ' + r.docsDir);
    return;
  }
  usage();
}

main();
