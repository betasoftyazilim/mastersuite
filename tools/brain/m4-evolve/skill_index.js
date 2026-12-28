#!/usr/bin/env node
'use strict';

/**
 * Persistent Inverted Skill Index & Collision Detector (tools/brain/m4-evolve/skill_index.js).
 * Replaces repeated O(N) full-directory reads in brain_gap.js with a fast persistent
 * inverted token index stored at ~/.master-suite/skill-index.json (auto-rebuilt only when stale).
 * Also flags overlapping/duplicate skill entries so large skill libraries stay crisp and noise-free.
 * Zero external dependencies; UTF-8 without BOM.
 *
 * Usage:
 *   node tools/brain/m4-evolve/skill_index.js --rebuild [--json]
 *   node tools/brain/m4-evolve/skill_index.js --search="<query>" [--limit=5] [--json]
 *   node tools/brain/m4-evolve/skill_index.js --overlaps [--threshold=0.75] [--json]
 */

const fs = require('fs');
const path = require('path');
const brain = require('../../lib/brain');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const DEFAULT_SKILLS_DIR = path.join(ROOT, 'skills');
const INDEX_VERSION = 1;

function indexFilePath(customPath) {
  return customPath ? path.resolve(customPath) : path.join(brain.globalStoreDir(), 'skill-index.json');
}

function tokenize(text) {
  const norm = brain.normalizeText(text);
  const tokens = new Set();
  for (const w of norm.split(/\s+/)) {
    if (w.length >= 2) tokens.add(w);
  }
  return [...tokens];
}

function walkMarkdown(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkMarkdown(p, out);
    else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) out.push(p);
  }
  return out;
}

function extractTitle(content, fallback) {
  const head = content.slice(0, 600);
  const nameM = head.match(/^name:\s*(.+)$/m);
  if (nameM) return nameM[1].trim();
  const h1M = head.match(/^#\s+(.+)$/m);
  if (h1M) return h1M[1].trim();
  return fallback;
}

function buildIndex(skillsDir = DEFAULT_SKILLS_DIR, outFile = null) {
  const files = walkMarkdown(skillsDir);
  const docs = [];
  const postings = {};
  let maxMtime = 0;

  for (let i = 0; i < files.length; i++) {
    const abs = files[i];
    const rel = path.relative(skillsDir, abs).replace(/\\/g, '/');
    let mtimeMs = 0;
    try { mtimeMs = fs.statSync(abs).mtimeMs; } catch { continue; }
    if (mtimeMs > maxMtime) maxMtime = mtimeMs;
    let snippet = '';
    try {
      const fd = fs.openSync(abs, 'r');
      const buf = Buffer.alloc(1200);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      fs.closeSync(fd);
      snippet = brain.noBom(buf.toString('utf8', 0, n));
    } catch { /* skip unreadable */ }
    const title = extractTitle(snippet, path.basename(abs, '.md'));
    const domain = rel.split('/')[0] || 'general';
    const tokens = tokenize(`${rel.replace(/[/_.-]/g, ' ')} ${title} ${snippet.slice(0, 500)}`);
    docs.push({ id: i, path: `skills/${rel}`, title, domain, tokenCount: tokens.length });
    for (const tok of tokens) {
      if (!postings[tok]) postings[tok] = [];
      postings[tok].push(i);
    }
  }

  const indexObj = {
    version: INDEX_VERSION,
    builtAt: new Date().toISOString(),
    skillsDir: path.resolve(skillsDir),
    count: docs.length,
    maxMtime,
    termCount: Object.keys(postings).length,
    docs,
    postings,
  };

  const target = indexFilePath(outFile);
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(indexObj), 'utf8');
  } catch { /* return in-memory index safely */ }
  return indexObj;
}

function loadOrBuildIndex(skillsDir = DEFAULT_SKILLS_DIR, outFile = null, maxAgeMs = 6 * 3600 * 1000) {
  const target = indexFilePath(outFile);
  const absDir = path.resolve(skillsDir);
  if (fs.existsSync(target)) {
    try {
      const cached = JSON.parse(fs.readFileSync(target, 'utf8'));
      const age = Date.now() - Date.parse(cached.builtAt || 0);
      if (cached && cached.version === INDEX_VERSION && cached.skillsDir === absDir && age < maxAgeMs) {
        return cached;
      }
    } catch { /* rebuild on corrupt cache */ }
  }
  return buildIndex(skillsDir, outFile);
}

function searchIndex(query, { skillsDir = DEFAULT_SKILLS_DIR, indexFile = null, limit = 5, indexObj = null } = {}) {
  const idx = indexObj || loadOrBuildIndex(skillsDir, indexFile);
  const qTokens = tokenize(query);
  if (!qTokens.length) return [];
  const scores = new Map();

  for (const tok of qTokens) {
    const hits = idx.postings[tok];
    if (!hits || !hits.length) continue;
    // Rare terms score higher (lightweight IDF approximation)
    const idf = Math.log1p(idx.count / (hits.length + 1));
    for (const docId of hits) {
      scores.set(docId, (scores.get(docId) || 0) + idf);
    }
  }

  return [...scores.entries()]
    .map(([docId, score]) => ({
      path: idx.docs[docId].path,
      title: idx.docs[docId].title,
      domain: idx.docs[docId].domain,
      score: Math.round(score * 100) / 100,
    }))
    .sort((a, b) => (Math.abs(b.score - a.score) > 0.001 ? b.score - a.score : a.path.localeCompare(b.path)))
    .slice(0, Math.max(1, limit));
}

function findOverlappingSkills({ skillsDir = DEFAULT_SKILLS_DIR, indexFile = null, threshold = 0.78, limit = 20 } = {}) {
  const idx = loadOrBuildIndex(skillsDir, indexFile);
  const seen = new Map();
  const overlaps = [];

  for (const doc of idx.docs) {
    const key = brain.normalizeText(doc.title);
    if (!key || key.length < 4) continue;
    if (seen.has(key)) {
      overlaps.push({ a: seen.get(key).path, b: doc.path, title: doc.title, similarity: 1 });
      if (overlaps.length >= limit) break;
    } else {
      seen.set(key, doc);
    }
  }

  if (overlaps.length < limit) {
    const triDocs = idx.docs.slice(0, 400).map((d) => ({ path: d.path, title: d.title, tri: brain.trigrams(d.title) }));
    for (let i = 0; i < triDocs.length && overlaps.length < limit; i++) {
      for (let j = i + 1; j < triDocs.length && overlaps.length < limit; j++) {
        if (triDocs[i].title === triDocs[j].title) continue;
        const sim = brain.jaccard(triDocs[i].tri, triDocs[j].tri);
        if (sim >= threshold) {
          overlaps.push({ a: triDocs[i].path, b: triDocs[j].path, title: `${triDocs[i].title} <-> ${triDocs[j].title}`, similarity: Math.round(sim * 100) / 100 });
        }
      }
    }
  }
  return { indexed: idx.count, overlaps };
}

function parseFlags(argv) {
  const f = {};
  for (const a of argv) {
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
    else f[a.slice(2)] = true;
  }
  return f;
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  if (args.rebuild) {
    const idx = buildIndex();
    console.log(args.json ? JSON.stringify({ builtAt: idx.builtAt, count: idx.count, termCount: idx.termCount }, null, 2) : `SKILL_INDEX_BUILT docs=${idx.count} terms=${idx.termCount}`);
    return;
  }
  if (typeof args.search === 'string') {
    const hits = searchIndex(args.search, { limit: Number(args.limit) || 5 });
    console.log(args.json ? JSON.stringify(hits, null, 2) : hits.map((h) => `- [${h.score}] ${h.path} (${h.title})`).join('\n') || 'Eşleşme yok.');
    return;
  }
  if (args.overlaps) {
    const res = findOverlappingSkills({ threshold: Number(args.threshold) || 0.78 });
    console.log(args.json ? JSON.stringify(res, null, 2) : `SKILL_OVERLAPS indexed=${res.indexed} count=${res.overlaps.length}\n` + res.overlaps.slice(0, 10).map((o) => `- (${o.similarity}) ${o.a} <-> ${o.b}`).join('\n'));
    return;
  }
  console.error('Kullanım: node tools/brain/m4-evolve/skill_index.js --rebuild | --search="..." | --overlaps');
  process.exit(2);
}

if (require.main === module) main();

module.exports = { buildIndex, loadOrBuildIndex, searchIndex, findOverlappingSkills };
