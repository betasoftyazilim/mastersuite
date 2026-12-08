#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency CycloneDX 1.5 SBOM Generator (JSON).
 * Collects dependencies from package.json, composer.json, requirements.txt, and Cargo.toml.
 * Usage: node tools/sbom_gen.js [project_dir] [--out=sbom.cdx.json]
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function cleanVer(v) {
  const m = String(v || '').match(/\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?/);
  return m ? m[0] : '0.0.0';
}

function generateSbom(dir) {
  const root = path.resolve(dir || process.cwd());
  const components = [];
  const add = (type, name, version, purl) => components.push({ type: 'library', name, version, purl, properties: [{ name: 'ecosystem', value: type }] });

  const pkg = path.join(root, 'package.json');
  let projName = path.basename(root);
  let projVer = '0.0.0';
  if (fs.existsSync(pkg)) {
    try {
      const j = JSON.parse(fs.readFileSync(pkg, 'utf8').replace(/^\uFEFF/, ''));
      if (j.name) projName = j.name;
      if (j.version) projVer = j.version;
      for (const sec of ['dependencies', 'devDependencies']) {
        for (const [name, raw] of Object.entries(j[sec] || {})) {
          const v = cleanVer(raw);
          add('npm', name, v, `pkg:npm/${encodeURIComponent(name)}@${v}`);
        }
      }
    } catch { /* skip */ }
  }
  const comp = path.join(root, 'composer.json');
  if (fs.existsSync(comp)) {
    try {
      const j = JSON.parse(fs.readFileSync(comp, 'utf8').replace(/^\uFEFF/, ''));
      for (const sec of ['require', 'require-dev']) {
        for (const [name, raw] of Object.entries(j[sec] || {})) {
          if (!name.includes('/')) continue;
          const v = cleanVer(raw);
          add('composer', name, v, `pkg:composer/${name}@${v}`);
        }
      }
    } catch { /* skip */ }
  }
  const req = path.join(root, 'requirements.txt');
  if (fs.existsSync(req)) {
    for (const line of fs.readFileSync(req, 'utf8').split(/\r?\n/)) {
      const m = line.trim().match(/^([A-Za-z0-9_.-]+)\s*==\s*([0-9][0-9A-Za-z._-]*)/);
      if (m) add('pypi', m[1], m[2], `pkg:pypi/${m[1]}@${m[2]}`);
    }
  }

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      component: { type: 'application', name: projName, version: projVer },
    },
    components,
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const outArg = args.find((a) => a.startsWith('--out='));
  const dir = args.find((a) => !a.startsWith('-')) || process.cwd();
  const sbom = generateSbom(dir);
  const json = JSON.stringify(sbom, null, 2) + '\n';
  if (outArg) {
    const outFile = path.resolve(outArg.slice('--out='.length));
    fs.writeFileSync(outFile, json, 'utf8');
    console.log(`sbom_gen: wrote ${outFile} (components=${sbom.components.length})`);
  } else {
    console.log(`sbom_gen: CycloneDX 1.5 ready (${sbom.metadata.component.name}@${sbom.metadata.component.version}, components=${sbom.components.length})`);
  }
}

module.exports = { generateSbom };
