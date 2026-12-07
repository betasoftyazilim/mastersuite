#!/usr/bin/env node
'use strict';

/**
 * /suite command engine (replaces scripts/suite.js, self_updater.js, language_synthesizer.js).
 *
 *   node tools/suite.js help
 *   node tools/suite.js project "<goal>" [--project=dir]     plan from the matching template -> docs/plan.md
 *   node tools/suite.js status [dir]                         plan / devir / directives / profile
 *   node tools/suite.js start [dir]                          docs triad + stack profile + status
 *   node tools/suite.js stop [dir] ["<note>"]                devir row + status
 *   node tools/suite.js test <target>                        4 quality gates (syntax, bom, security, proof)
 *   node tools/suite.js fix <target>                         strip BOMs (bom.js --fix)
 *   node tools/suite.js add lang <name>                      scaffold rules/<name>.md + code/<name> module + alias
 *   node tools/suite.js update "<note>" [--minor|--major]    bump plugin version, CHANGELOG, manifest, validate
 *   node tools/suite.js sync [--apply|--ack [--skip=a,b]]    new files from the Gemini copy (tools/sync-gemini.js)
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs } = require('./lib/common');
const P = require('./lib/project');

const TOOLS = __dirname;
const ROOT = path.resolve(TOOLS, '..');

function run(script, args) {
  const r = spawnSync(process.execPath, [path.join(TOOLS, script), ...args], { encoding: 'utf8', cwd: process.cwd(), timeout: 180000 });
  return { code: r.status === null ? 1 : r.status, out: `${r.stdout || ''}${r.stderr || ''}`.trim() };
}

function help() {
  console.log(`/suite komutları
  project "<hedef>"        Şablondan plan üretir, docs/plan.md yazar
  status [dizin]           Plan, devir, talimatlar ve profil özeti
  start [dizin]            docs üçlüsü + yığın profili + durum
  stop [dizin] ["not"]     Devir satırı + durum
  test <hedef>             4 kalite kapısı: syntax, bom, security, proof
  design <komut> <arg>     Yerel tasarım: brief, search, audit, sources
  skills <işlem> <skill>   Agent Skills: validate, read-properties, to-prompt
  fix <hedef>              UTF-8 BOM temizler
  add lang <ad>            Yeni dil: rules/<ad>.md + skills/code/<ad>/ + alias
  update "<not>" [--minor|--major]   Sürüm artır, CHANGELOG, manifest, doğrulama
  sync [--apply|--ack]     Gemini kopyasından yeni dosyaları ezmeden eşitle (kuru çalışma varsayılan)`);
}

function gates(target) {
  const checks = [
    ['syntax', 'verify.js', [target]],
    ['bom', 'bom.js', [target]],
    ['security', 'scan.js', [target]]
  ];
  let failed = 0;
  const L = [];
  for (const [id, script, args] of checks) {
    const r = run(script, args);
    const lines = r.out.split('\n');
    const bad = lines.filter((l) => /\[FAIL\]/.test(l)).slice(0, 4);
    L.push(`${r.code === 0 ? 'PASS' : 'FAIL'}  ${id.padEnd(8)} ${lines.filter((l) => /^SONUÇ/.test(l)).pop() || lines[lines.length - 1] || ''}`);
    bad.forEach((b) => L.push('      ' + b.slice(0, 160)));
    if (r.code !== 0) failed++;
  }
  L.push(`${failed === 0 ? 'PASS' : 'FAIL'}  proof    kanıt = yukarıdaki literal çıktılar (${failed} kapı başarısız)`);
  console.log(L.join('\n'));
  return failed === 0 ? 0 : 1;
}

function scaffoldLanguage(raw) {
  const name = String(raw || '').toLowerCase().replace(/[^a-z0-9+#.-]/g, '');
  if (!name) { console.error('Dil adı gerekli: add lang <ad>'); return 2; }
  const slug = name.replace(/[+#.]/g, (c) => ({ '+': 'p', '#': 'sharp', '.': '' }[c]));
  const files = [
    [path.join(ROOT, 'rules', `${slug}.md`), `# ${name.toUpperCase()} RULES\n\n## Typing and errors\n- Explicit types/contracts; no silent failure; every blocking call has a timeout.\n\n## Verification\n- Run the language's compiler/linter/test command (see tools/verify.js) after every change and report the literal output.\n\n## Security\n- Validate input only at trust boundaries; parameterized queries; no secrets in code.\n`],
    [path.join(ROOT, 'skills', 'code', slug, `${slug}-expert.md`), `---\nname: ${slug}-expert\ndescription: ${name} correctness, typing, concurrency and verification gotchas.\n---\n\n# ${name} expert\n\nList the concrete gotchas of ${name} here (memory/ownership, concurrency, error handling, packaging), each with a counter-example and the exact check that catches it.\n`],
    [path.join(ROOT, 'skills', slug, 'SKILL.md'), `---\nname: ${slug}\ndescription: "${name} coding rules."\ndisable-model-invocation: true\n---\n\n# /${slug}\n\nRead the module, apply rules/${slug}.md, verify with tools/verify.js.\n\n---\n> **Details:** \${CLAUDE_PLUGIN_ROOT}/skills/code/${slug}/${slug}-expert.md\n`]
  ];
  for (const [f, text] of files) {
    if (fs.existsSync(f)) { console.log('var, atlandı: ' + path.relative(ROOT, f)); continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text, 'utf8');
    console.log('oluşturuldu: ' + path.relative(ROOT, f));
  }
  console.log(`Sonraki adım: schema/orchestration.json içine "${slug}" alanını ekle (domains[] + agents[developer].domains), sonra: node tools/validate.js orchestration`);
  return 0;
}

function bumpVersion(note, level) {
  const mf = path.join(ROOT, '.claude-plugin', 'plugin.json');
  const manifest = JSON.parse(fs.readFileSync(mf, 'utf8'));
  const [a, b, c] = manifest.version.split('.').map(Number);
  manifest.version = level === 'major' ? `${a + 1}.0.0` : level === 'minor' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
  fs.writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const cl = path.join(ROOT, 'CHANGELOG.md');
  const entry = `## ${manifest.version} — ${new Date().toISOString().slice(0, 10)}\n- ${note}\n\n`;
  const prev = fs.existsSync(cl) ? fs.readFileSync(cl, 'utf8').replace(/^# Changelog\n+/, '') : '';
  fs.writeFileSync(cl, `# Changelog\n\n${entry}${prev}`, 'utf8');
  const builder = require(path.join(ROOT, 'skills', 'skills_manifest_builder.js'));
  fs.writeFileSync(path.join(ROOT, 'skills', 'skills_manifest.md'), builder.render(), 'utf8');
  const v = run('validate.js', ['orchestration']);
  console.log(`Sürüm ${manifest.version} | CHANGELOG + manifest güncellendi\n${v.out.split('\n').slice(-3).join('\n')}`);
  return v.code;
}

function main() {
  const args = parseArgs();
  const [cmd, ...rest] = args._;
  switch (cmd) {
    case 'project': {
      const goal = rest.join(' ').trim();
      if (!goal) { console.error('Hedef gerekli: project "<hedef>"'); return 2; }
      const res = P.plan(goal, { project: args.project ? path.resolve(args.project) : null, write: true });
      console.log(P.renderPlan(res));
      return 0;
    }
    case 'status': console.log(P.status(rest[0])); return 0;
    case 'start': {
      const dir = path.resolve(rest[0] || process.cwd());
      P.initDocs(dir, path.basename(dir));
      const prof = P.scanProject(dir);
      P.writeProfile(dir, prof);
      P.logDevir(dir, 'Oturum başlatıldı', 'docs/', '✅ TAMAM', 'route_task ile görev yönlendir');
      console.log(P.status(dir));
      return 0;
    }
    case 'stop': {
      const hasDir = rest[0] && fs.existsSync(rest[0]) && fs.statSync(rest[0]).isDirectory();
      const dir = path.resolve(hasDir ? rest[0] : process.cwd());
      const note = (hasDir ? rest.slice(1) : rest).join(' ') || 'Oturum kapatıldı';
      P.logDevir(dir, note, '', '✅ TAMAM', 'Sonraki oturumda project_status ile devam et');
      console.log(P.status(dir));
      return 0;
    }
    case 'test': if (!rest[0]) { console.error('Hedef gerekli'); return 2; } return gates(rest[0]);
    case 'design': return require('./design').main(process.argv.slice(3));
    case 'skills': return require('./agent-skills').main(rest);
    case 'fix': {
      if (!rest[0]) { console.error('Hedef gerekli'); return 2; }
      const r = run('bom.js', ['--fix', rest[0]]);
      console.log(r.out);
      return r.code;
    }
    case 'add':
      if (rest[0] === 'lang') return scaffoldLanguage(rest[1]);
      console.error('Kullanım: add lang <ad>'); return 2;
    case 'update': return bumpVersion(rest.join(' ') || 'Güncelleme', args.major ? 'major' : args.minor ? 'minor' : 'patch');
    case 'sync': {
      const r = require('child_process').spawnSync(process.execPath, [require('path').join(__dirname, 'sync-gemini.js'), ...process.argv.slice(3)], { stdio: 'inherit' });
      return r.status === null ? 1 : r.status;
    }
    case 'help': case undefined: help(); return 0;
    default: help(); return 2;
  }
}

process.exit(main());
