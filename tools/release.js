#!/usr/bin/env node
'use strict';

/** Release readiness and supply-chain evidence. External SBOM generation is opt-in via --generate-sbom. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { parseArgs, walk, readText, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');

function commandExists(name) {
  const r = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { encoding: 'utf8', windowsHide: true });
  return r.status === 0;
}
function versionFiles(root) {
  const out = [];
  const add = (file, version) => { if (version) out.push({ file: path.relative(root, file), version }); };
  for (const name of ['package.json', 'composer.json']) {
    const file = path.join(root, name);
    if (fs.existsSync(file)) { try { add(file, JSON.parse(readText(file)).version); } catch { /* malformed config is reported below */ } }
  }
  const py = path.join(root, 'pyproject.toml');
  if (fs.existsSync(py)) add(py, (readText(py).match(/^version\s*=\s*["']([^"']+)/m) || [])[1]);
  for (const file of walk(root, { exts: ['.csproj', '.fsproj', '.vbproj'], limit: 1000 })) add(file, (readText(file).match(/<Version(?:Prefix)?>([^<]+)</i) || [])[1]);
  const plugin = path.join(root, '.claude-plugin', 'plugin.json');
  if (fs.existsSync(plugin)) { try { add(plugin, JSON.parse(readText(plugin)).version); } catch { /* malformed config is reported below */ } }
  return out;
}
function sbomFiles(root) {
  return fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile() && /^(?:bom|sbom).*(?:\.json|\.xml)$/i.test(e.name)).map((e) => path.join(root, e.name));
}
function release(target, opts = {}) {
  const report = makeReport('Release and supply-chain audit');
  const abs = path.resolve(target || '.');
  if (!fs.existsSync(abs)) { report.fail('target', `Path not found: ${target}`); return report; }
  const root = fs.statSync(abs).isDirectory() ? findProjectRoot(abs) : findProjectRoot(path.dirname(abs));
  const versions = versionFiles(root);
  if (versions.length) report.pass('version', versions.map((v) => `${v.file}=${v.version}`).join(', '));
  else report.skipped('version', 'No supported version manifest found');
  const changelog = ['CHANGELOG.md', 'CHANGELOG', 'HISTORY.md'].map((n) => path.join(root, n)).find(fs.existsSync);
  if (changelog && readText(changelog).trim()) report.pass('changelog', path.relative(root, changelog));
  else report.warn('changelog', 'No non-empty CHANGELOG.md/CHANGELOG/HISTORY.md found');
  const envFiles = ['.env', '.env.local', '.env.production', '.env.development'].filter((n) => fs.existsSync(path.join(root, n)));
  if (envFiles.length) report.fail('secrets', `Release root contains environment files: ${envFiles.join(', ')}`);
  else report.pass('secrets', 'No release-root environment file found');
  const risky = walk(root, { exts: ['.pem', '.key', '.p12', '.pfx'], limit: 1000 }).filter((f) => !/example|sample|test/i.test(f));
  if (risky.length) report.fail('private-keys', `${risky.length} private/certificate artifact(s) found: ${risky.slice(0, 3).map((f) => path.relative(root, f)).join(', ')}`);
  else report.pass('private-keys', 'No private-key artifact found');
  const rollback = walk(root, { exts: ['.md', '.yml', '.yaml', '.json', '.sh', '.ps1'], limit: 5000 }).some((f) => /rollback|roll-back|revert/i.test(readText(f)));
  if (rollback) report.pass('rollback', 'Rollback/revert evidence found');
  else report.warn('rollback', 'No rollback/revert evidence found in release files');
  const existing = sbomFiles(root);
  if (existing.length) {
    let valid = 0;
    for (const file of existing) {
      if (!file.endsWith('.json')) continue;
      try { const d = JSON.parse(readText(file)); if (d.bomFormat === 'CycloneDX' || d.spdxVersion) valid++; else report.warn('sbom-format', `${path.relative(root, file)} is not recognizable CycloneDX/SPDX`); } catch (e) { report.fail('sbom-json', `${path.relative(root, file)} invalid JSON: ${e.message}`); }
    }
    if (valid) report.pass('sbom', `${valid} CycloneDX/SPDX SBOM file(s) found`);
  } else if (opts.generate) {
    if (!commandExists('cdxgen')) report.skipped('sbom', 'cdxgen not installed; install from https://github.com/CycloneDX/cdxgen');
    else {
      const out = path.join(root, 'bom.cdx.json');
      const r = spawnSync('cdxgen', ['-o', out, root], { cwd: root, encoding: 'utf8', timeout: 180000, windowsHide: true });
      if (r.status === 0 && fs.existsSync(out)) report.pass('sbom', `Generated ${path.relative(root, out)}`); else report.fail('sbom', `cdxgen failed: ${(r.stderr || r.stdout || '').trim().slice(0, 300)}`);
    }
  } else report.skipped('sbom', 'No CycloneDX/SPDX SBOM found; use --generate-sbom when an authorized release scan is intended');
  return report;
}
const args = parseArgs(process.argv.slice(2));
const report = release(args._[0] || process.cwd(), { generate: Boolean(args['generate-sbom']) });
process.exit(emit(report, args));
module.exports = { release, versionFiles };
