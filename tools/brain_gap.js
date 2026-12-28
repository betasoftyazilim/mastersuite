#!/usr/bin/env node
'use strict';

/**
 * Engine 4 — Skill Gap Detector & Evolution Bridge (Observe -> Inspect -> Queue -> Approve).
 * Searches existing local skills FIRST before allowing any gap entry in feedback-queue.md.
 * Never installs external skills automatically (supply-chain & human-approval gate).
 *
 * Usage:
 *   node tools/brain_gap.js --check "<topic or task>" [--json]
 *   node tools/brain_gap.js --queue --topic="<short title>" --evidence="<proof>" [--target="skills/..."] [--sources="context7,skills.sh"] [--queue-file=<path>]
 */

const fs = require('fs');
const path = require('path');
const brain = require('./lib/brain');

const ROOT = path.resolve(__dirname, '..');
const SKILLS_DIR = path.join(ROOT, 'skills');
const DEFAULT_QUEUE = path.join(ROOT, 'skills', 'qa', 'bug-reports', 'feedback-queue.md');

function parseFlags(argv) {
  const flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--') && ['check', 'topic', 'evidence', 'target', 'sources', 'queue-file'].includes(key)) {
          flags[key] = next;
          i++;
        } else flags[key] = true;
      }
    } else flags._.push(a);
  }
  return flags;
}

function walkSkills(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkSkills(p, out);
    else if (ent.isFile() && ent.name.endsWith('.md')) out.push(p);
  }
  return out;
}

function searchLocalSkills(query, limit = 5) {
  const norm = brain.normalizeText(query);
  const words = norm.split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return [];

  // Prefer persistent inverted index (O(k) lookup) instead of O(N) full directory walk
  try {
    const skillIndex = require('./brain/m4-evolve/skill_index');
    const hits = skillIndex.searchIndex(query, { skillsDir: SKILLS_DIR, limit });
    if (Array.isArray(hits)) return hits.map((h) => ({ path: h.path, score: h.score }));
  } catch { /* fallback to linear scan */ }

  const qTri = brain.trigrams(norm);
  const matches = [];
  for (const file of walkSkills(SKILLS_DIR)) {
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const relNorm = brain.normalizeText(rel);
    let head = '';
    try {
      const fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(1200);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      fs.closeSync(fd);
      head = buf.toString('utf8', 0, n);
    } catch { continue; }
    const headNorm = brain.normalizeText(head);
    const hayNorm = `${relNorm} ${headNorm}`;

    let score = 0;
    for (const w of words) {
      if (relNorm.includes(w)) score += 3.0;
      else if (headNorm.includes(w)) score += 1.2;
    }
    const sim = brain.jaccard(qTri, brain.trigrams(hayNorm)) * 4.0;
    const total = score + sim;
    if (score > 0 || sim >= 0.4) {
      matches.push({ path: rel, score: Math.round(total * 100) / 100 });
    }
  }
  return matches
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
    .slice(0, limit);
}

function checkGap(query) {
  const matches = searchLocalSkills(query, 5);
  const topScore = matches.length ? matches[0].score : 0;
  const status = topScore >= 3 ? 'covered' : topScore >= 1.2 ? 'partial' : 'gap';
  return {
    query,
    status,
    matches,
    nextSteps: status === 'covered'
      ? ['Mevcut skill yeterli görünüyor; yeni dosya açma, en üstteki skill dosyasını oku.']
      : [
          'Önce en yakın yerel skill dosyasını incele (varsa cerrahi güncelle).',
          'Yetersizse context7_docs ve skills_discover ile dış kaynak araştır.',
          'Dış skill asla otomatik kurulmaz: taslak/risk özetini kullanıcı onayına sun.',
          'Onay sonrası güncelle → eval-suite.json + skill-quality.js + validate.js orchestration çalıştır.',
        ],
  };
}

function appendQueueEntry({ topic, evidence, target, sources, queueFile }) {
  const file = path.resolve(queueFile || DEFAULT_QUEUE);
  const cleanTopic = String(topic || '').replace(/[|\r\n]+/g, ' ').trim().slice(0, 90);
  const cleanEvidence = String(evidence || '').replace(/[|\r\n]+/g, ' ').trim().slice(0, 180);
  const cleanTarget = String(target || 'skills/').replace(/[|\r\n]+/g, ' ').trim().slice(0, 80);
  const cleanSources = String(sources || 'local-check').replace(/[|\r\n]+/g, ' ').trim().slice(0, 80);
  if (!cleanTopic) throw new Error('--topic gerekli');

  const existing = fs.existsSync(file) ? brain.noBom(fs.readFileSync(file, 'utf8')) : '';
  if (brain.normalizeText(existing).includes(brain.normalizeText(cleanTopic))) {
    return { added: false, reason: 'duplicate', file, topic: cleanTopic };
  }

  const id = `GAP-${Date.now().toString(36).toUpperCase()}`;
  const date = new Date().toISOString().slice(0, 10);
  const row = `| ${id} | ${date} | brain_gap (${cleanSources}) | \`${cleanTarget}\` | ${cleanTopic} — ${cleanEvidence || 'kanıt belirtilmedi'} | AÇIK |`;

  fs.mkdirSync(path.dirname(file), { recursive: true });
  let next;
  if (!existing.trim()) {
    next = '# QA Bug Reports & Skill Manager Feedback Queue\n\n| ID | Tarih | Kaynak | Hedef (`skills/` `rules/` `tools/`) | Özet & Kanıt | Durum |\n|---|---|---|---|---|---|\n' + row + '\n';
  } else {
    next = existing.replace(/\r?\n\|\s*\*\(açık kayıt yok\)\*[^\n]*/i, '').trimEnd() + '\n' + row + '\n';
  }
  fs.writeFileSync(file, next, 'utf8');
  try {
    require('./brain/m3-memory/memory_logger').logSkillIncident({
      id,
      skillPath: cleanTarget,
      kind: 'missing',
      userSignal: `${cleanTopic} — ${cleanEvidence}`,
      researchNote: `sources=${cleanSources}`,
      status: 'open',
    });
  } catch { /* non-fatal */ }
  return { added: true, id, file, topic: cleanTopic };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  if (args.check) {
    const q = typeof args.check === 'string' ? args.check : args._.join(' ');
    if (!q.trim()) {
      console.error('Kullanım: node tools/brain_gap.js --check "<konu>" [--json]');
      process.exit(2);
    }
    const res = checkGap(q.trim());
    if (args.json) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(`BRAIN_GAP status=${res.status} query="${res.query}"`);
      if (res.matches.length) {
        for (const m of res.matches) console.log(`  - ${m.path} (skor=${m.score})`);
      } else {
        console.log('  - Eşleşen yerel skill bulunamadı.');
      }
      for (const s of res.nextSteps) console.log(`  → ${s}`);
    }
    return;
  }

  if (args.queue) {
    try {
      const res = appendQueueEntry({
        topic: args.topic,
        evidence: args.evidence,
        target: args.target,
        sources: args.sources,
        queueFile: args['queue-file'],
      });
      if (args.json) console.log(JSON.stringify(res, null, 2));
      else if (res.added) console.log(`BRAIN_GAP_QUEUED ${res.id} -> ${res.file}`);
      else console.log(`BRAIN_GAP_SKIPPED (${res.reason}): "${res.topic}" zaten kuyrukta.`);
    } catch (err) {
      console.error(`Hata: ${err.message}`);
      process.exit(2);
    }
    return;
  }

  console.error('Kullanım: node tools/brain_gap.js --check "<konu>" [--json] | --queue --topic="..." --evidence="..."');
  process.exit(2);
}

if (require.main === module) main();

module.exports = { searchLocalSkills, checkGap, appendQueueEntry };
