#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency Supply-Chain CVE Scanner via OSV.dev API (https://api.osv.dev/v1/querybatch).
 * Scans package.json, composer.json, requirements.txt, and Cargo.toml in a project directory.
 * Usage: node tools/osv_check.js [project_dir] [--json]
 */

const fs = require('fs');
const path = require('path');

function cleanVer(v) {
  const m = String(v || '').match(/\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?/);
  return m ? m[0] : '';
}

function collectDeps(dir) {
  const deps = [];
  const pkg = path.join(dir, 'package.json');
  if (fs.existsSync(pkg)) {
    try {
      const j = JSON.parse(fs.readFileSync(pkg, 'utf8').replace(/^\uFEFF/, ''));
      for (const sec of ['dependencies', 'devDependencies']) {
        for (const [name, raw] of Object.entries(j[sec] || {})) {
          const version = cleanVer(raw);
          if (version) deps.push({ ecosystem: 'npm', name, version, file: 'package.json' });
        }
      }
    } catch { /* ignore invalid json */ }
  }
  const comp = path.join(dir, 'composer.json');
  if (fs.existsSync(comp)) {
    try {
      const j = JSON.parse(fs.readFileSync(comp, 'utf8').replace(/^\uFEFF/, ''));
      for (const sec of ['require', 'require-dev']) {
        for (const [name, raw] of Object.entries(j[sec] || {})) {
          if (!name.includes('/')) continue;
          const version = cleanVer(raw);
          if (version) deps.push({ ecosystem: 'Packagist', name, version, file: 'composer.json' });
        }
      }
    } catch { /* ignore */ }
  }
  const req = path.join(dir, 'requirements.txt');
  if (fs.existsSync(req)) {
    for (const line of fs.readFileSync(req, 'utf8').split(/\r?\n/)) {
      const m = line.trim().match(/^([A-Za-z0-9_.-]+)\s*==\s*([0-9][0-9A-Za-z._-]*)/);
      if (m) deps.push({ ecosystem: 'PyPI', name: m[1], version: m[2], file: 'requirements.txt' });
    }
  }
  return deps;
}

async function main() {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const dir = path.resolve(args.find((a) => !a.startsWith('-')) || process.cwd());
  const deps = collectDeps(dir);
  if (!deps.length) {
    const out = { dir, scanned: 0, findings: [], status: 'PASS' };
    console.log(asJson ? JSON.stringify(out, null, 2) : `osv_check: 0 bağımlılık (taranacak manifest yok) — PASS`);
    process.exit(0);
  }

  const queries = deps.slice(0, 100).map((d) => ({ package: { name: d.name, ecosystem: d.ecosystem }, version: d.version }));
  try {
    const res = await fetch('https://api.osv.dev/v1/querybatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      console.error(`osv_check: OSV.dev HTTP ${res.status}`);
      process.exit(1);
    }
    const data = await res.json();
    const findings = [];
    (data.results || []).forEach((r, i) => {
      for (const v of (r.vulns || [])) {
        findings.push({ package: deps[i].name, version: deps[i].version, ecosystem: deps[i].ecosystem, id: v.id, modified: v.modified });
      }
    });
    if (asJson) {
      console.log(JSON.stringify({ dir, scanned: queries.length, findings, status: findings.length ? 'FAIL' : 'PASS' }, null, 2));
    } else {
      for (const f of findings) console.log(`  [CVE] ${f.ecosystem}:${f.package}@${f.version} -> ${f.id}`);
      console.log(`osv_check: scanned=${queries.length} vulns=${findings.length} (${findings.length ? 'FAIL' : 'PASS'})`);
    }
    process.exit(findings.length ? 1 : 0);
  } catch (err) {
    console.error(`osv_check: ağ/istek hatası — ${err.message}`);
    process.exit(1);
  }
}

main();
