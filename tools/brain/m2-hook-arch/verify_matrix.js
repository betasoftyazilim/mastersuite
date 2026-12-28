#!/usr/bin/env node
'use strict';

/**
 * Runtime Verification Matrix & Safe Checkpoint Rollback (tools/brain/m2-hook-arch/verify_matrix.js).
 * Maps touched extensions/domains to REAL runtime checks (never confuses syntax check with "working"),
 * and provides non-destructive file snapshot checkpoints before risky edits.
 * Zero external dependencies; UTF-8 without BOM.
 */

const fs = require('fs');
const path = require('path');
const brain = require('../../lib/brain');

const MATRIX = {
  php: { domain: 'php', syntax: 'php -l <dosya>', bom: 'node tools/bom.js --fix <dosya>', runtime: 'HTTP 200 + oturum/form testi (agent_browser)' },
  html: { domain: 'html', syntax: 'node tools/seo.js --only=headings,dom <dosya>', bom: 'node tools/bom.js --fix <dosya>', runtime: 'Sıfır inline CSS/JS/SVG + tarayıcı ekran görüntüsü' },
  typescript: { domain: 'typescript', syntax: 'node --check <dosya> | npx tsc --noEmit', bom: 'node tools/bom.js --fix <dosya>', runtime: 'node --test / npm test (gerçek çıktı kanıtı)' },
  net: { domain: 'net', syntax: 'dotnet build --no-restore', bom: 'bom korunan (.cs/.xaml)', runtime: 'dotnet test + UI akış doğrulaması' },
  rust: { domain: 'rust', syntax: 'cargo check', bom: 'UTF-8', runtime: 'cargo test + CLI/HTTP duman testi' },
  python: { domain: 'python', syntax: 'python -m py_compile <dosya>', bom: 'node tools/bom.js --fix <dosya>', runtime: 'pytest (gerçek çıktı kanıtı)' },
  backend: { domain: 'backend', syntax: 'node tools/audit.js <yol> --only=sql', bom: 'UTF-8', runtime: 'EXPLAIN + API HTTP durum/gövde doğrulaması' },
};

const EXT_DOMAIN = {
  '.php': 'php', '.phtml': 'php', '.html': 'html', '.htm': 'html', '.css': 'html',
  '.js': 'typescript', '.mjs': 'typescript', '.ts': 'typescript', '.tsx': 'typescript',
  '.cs': 'net', '.xaml': 'net', '.csproj': 'net', '.rs': 'rust', '.py': 'python', '.sql': 'backend',
};

function buildVerifyMatrix({ domains = [], paths = [] } = {}) {
  const keys = new Set();
  for (const d of domains || []) if (MATRIX[d]) keys.add(d);
  for (const p of paths || []) {
    const ext = path.extname(String(p || '')).toLowerCase();
    if (EXT_DOMAIN[ext]) keys.add(EXT_DOMAIN[ext]);
  }
  if (!keys.size) return [{ domain: 'genel', syntax: 'node tools/verify.js <yol>', bom: 'node tools/bom.js --fix <yol>', runtime: 'İlgili komut/test çıktısı ile uçtan uca kanıt' }];
  return [...keys].map((k) => MATRIX[k]);
}

function checkpointsDir() {
  return path.join(brain.globalStoreDir(), 'checkpoints');
}

function createCheckpoint(files = [], label = 'manual') {
  const id = `chk-${Date.now().toString(36)}-${String(label).replace(/[^\w-]+/g, '-').slice(0, 24)}`;
  const dir = path.join(checkpointsDir(), id);
  const manifest = { id, createdAt: new Date().toISOString(), label, files: [] };
  fs.mkdirSync(dir, { recursive: true });

  for (let i = 0; i < files.length; i++) {
    const abs = path.resolve(files[i]);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const snapName = `${i}-${path.basename(abs)}`;
    fs.copyFileSync(abs, path.join(dir, snapName));
    manifest.files.push({ original: abs, snapshot: snapName, bytes: fs.statSync(abs).size });
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  try {
    require('../m3-memory/memory_logger').logCheckpoint({ id, label, filesCount: manifest.files.length, status: 'created' });
  } catch { /* non-fatal */ }
  return manifest;
}

function restoreCheckpoint(id) {
  const dir = path.join(checkpointsDir(), String(id || '').replace(/[^\w-]+/g, ''));
  const mPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mPath)) return { restored: false, reason: 'checkpoint-not-found', count: 0 };
  const manifest = JSON.parse(fs.readFileSync(mPath, 'utf8'));
  let count = 0;
  for (const f of manifest.files || []) {
    const src = path.join(dir, f.snapshot);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(f.original), { recursive: true });
    fs.copyFileSync(src, f.original);
    count++;
  }
  try {
    require('../m3-memory/memory_logger').logCheckpoint({ id: manifest.id, label: manifest.label || 'manual', filesCount: count, status: 'restored' });
  } catch { /* non-fatal */ }
  return { restored: true, id: manifest.id, count };
}

module.exports = { MATRIX, buildVerifyMatrix, createCheckpoint, restoreCheckpoint };
