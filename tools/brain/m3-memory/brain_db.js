#!/usr/bin/env node
'use strict';

/**
 * Lightweight SQLite + FTS5 Brain Database (tools/brain/m3-memory/brain_db.js).
 * Uses Node.js built-in `node:sqlite` (zero npm deps, WAL mode, safe fallback if unavailable).
 * Stores derived indexes + operational logs across 11 tables at ~/.master-suite/brain.db.
 * Full bodies of skills/ · rules/ · agents/ stay on disk in Git (ONLY path, domain, title, mtimeMs, short summary stored).
 * Zero secrets/CSRF tokens stored. UTF-8 without BOM.
 *
 * Usage:
 *   node tools/brain/m3-memory/brain_db.js --sync [--project=<dir>] [--json]
 *   node tools/brain/m3-memory/brain_db.js --search="<query>" [--table=catalog|lessons|summaries] [--limit=5] [--json]
 *   node tools/brain/m3-memory/brain_db.js --stats [--json]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const brain = require('../../lib/brain');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SECRET_RE = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
  /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bsk-proj-[A-Za-z0-9_-]{30,}\b/g,
  /\bxox[baprs]-[0-9A-Za-z-]{20,}\b/g,
  /\b(password|passwd|parola|csrf[_-]?token)\s*[:=]\s*['"]?[^\s'"]{4,}/gi,
];

function redact(s) {
  let out = String(s || '');
  for (const re of SECRET_RE) out = out.replace(re, '[GİZLENDİ]');
  return out;
}

function dbPath() {
  return path.join(brain.globalStoreDir(), 'brain.db');
}

function loadSqlite() {
  if (process.env.MASTER_SUITE_DISABLE_DB === '1') return null;
  try {
    return require('node:sqlite');
  } catch {
    return null;
  }
}

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 3000;

CREATE TABLE IF NOT EXISTS catalog_docs (
  path TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  domain TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  mtime_ms REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS catalog_fts USING fts5(
  path, domain, title, summary, tokenize='unicode61'
);

CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  project_dir TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  symptom TEXT NOT NULL,
  root_cause TEXT NOT NULL,
  fix TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 1,
  sessions_json TEXT NOT NULL DEFAULT '[]',
  downvotes INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  used_count INTEGER NOT NULL DEFAULT 0,
  resolved_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS lessons_fts USING fts5(
  id, category, symptom, root_cause, fix, tokenize='unicode61'
);

CREATE TABLE IF NOT EXISTS directives (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  project_dir TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  weight INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals_log (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  target TEXT NOT NULL,
  evidence TEXT NOT NULL,
  decision TEXT NOT NULL,
  checks_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS handoffs_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL,
  project_slug TEXT NOT NULL DEFAULT '',
  parent_id TEXT NOT NULL DEFAULT '',
  new_id TEXT NOT NULL DEFAULT '',
  group_id TEXT NOT NULL DEFAULT '',
  purge_mode TEXT NOT NULL DEFAULT '',
  purged_count INTEGER NOT NULL DEFAULT 0,
  note_path TEXT NOT NULL DEFAULT '',
  backup_json TEXT NOT NULL DEFAULT '',
  backup_md TEXT NOT NULL DEFAULT '',
  pct REAL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events_telemetry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  status TEXT NOT NULL,
  project_slug TEXT NOT NULL DEFAULT '',
  duration_ms REAL,
  context_pct REAL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS context_summaries (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL,
  trigger_name TEXT NOT NULL,
  context_pct REAL,
  summary_md TEXT NOT NULL,
  open_tasks TEXT NOT NULL DEFAULT '',
  file_path TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS summaries_fts USING fts5(
  id, project_slug, trigger_name, summary_md, open_tasks, tokenize='unicode61'
);

CREATE TABLE IF NOT EXISTS project_instructions (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL,
  text TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 3,
  weight INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT 'user',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS project_profiles (
  project_slug TEXT PRIMARY KEY,
  project_dir TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL DEFAULT '',
  stack TEXT NOT NULL DEFAULT '',
  domains_json TEXT NOT NULL DEFAULT '[]',
  has_arge INTEGER NOT NULL DEFAULT 0,
  approved_at TEXT NOT NULL DEFAULT '',
  folder_warnings INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS architecture_decisions (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  decision TEXT NOT NULL,
  why TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'accepted',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skill_usage_stats (
  skill_path TEXT PRIMARY KEY,
  calls INTEGER NOT NULL DEFAULT 0,
  accepted INTEGER NOT NULL DEFAULT 0,
  retries INTEGER NOT NULL DEFAULT 0,
  upgrades INTEGER NOT NULL DEFAULT 0,
  last_used TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_queue (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL,
  text TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 2,
  status TEXT NOT NULL DEFAULT 'pending',
  source TEXT NOT NULL DEFAULT 'user-mid-run',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS error_fingerprints (
  fingerprint TEXT PRIMARY KEY,
  sample_signal TEXT NOT NULL,
  project_slug TEXT NOT NULL DEFAULT '',
  occurrences INTEGER NOT NULL DEFAULT 1,
  resolved_count INTEGER NOT NULL DEFAULT 0,
  last_fix TEXT NOT NULL DEFAULT '',
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checkpoints_log (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  files_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skill_incidents (
  id TEXT PRIMARY KEY,
  skill_path TEXT NOT NULL,
  kind TEXT NOT NULL,
  user_signal TEXT NOT NULL,
  research_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  project_slug TEXT NOT NULL DEFAULT '',
  verify_result TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  resolved_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS token_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  project_slug TEXT NOT NULL DEFAULT '',
  task_tokens INTEGER NOT NULL DEFAULT 0,
  total_output_tokens INTEGER NOT NULL DEFAULT 0,
  context_tokens INTEGER NOT NULL DEFAULT 0,
  context_window INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  percent_used REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tool_name TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  exit_code INTEGER NOT NULL DEFAULT 0,
  pass_count INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  warn_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  project_slug TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS file_hotspots (
  file_path TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL DEFAULT '',
  edit_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  last_touched TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS research_cache (
  cache_key TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'web',
  query TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  hit_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS research_logs (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL DEFAULT 'global',
  topic TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'general',
  sources TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  decisions TEXT NOT NULL DEFAULT '',
  artifact_path TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS research_fts USING fts5(
  id, project_slug, topic, kind, sources, summary, decisions, tokenize='unicode61'
);
`;

const SCHEMA_VERSION = '4';

function openDb(customFile = null) {
  const sqlite = loadSqlite();
  if (!sqlite) return null;
  const file = customFile ? path.resolve(customFile) : dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new sqlite.DatabaseSync(file);
  db.exec(SCHEMA_SQL);
  db.prepare(`
    INSERT INTO schema_meta(key, value, updated_at) VALUES ('schema_version', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
  `).run(SCHEMA_VERSION, new Date().toISOString());
  return { db, file };
}

function withDb(fn, customFile = null) {
  const opened = openDb(customFile);
  if (!opened) return { ok: false, skipped: true, reason: 'sqlite-unavailable' };
  try {
    const res = fn(opened.db, opened.file);
    return { ok: true, file: opened.file, ...res };
  } catch (err) {
    return { ok: false, error: err.message, file: opened.file };
  } finally {
    try { opened.db.close(); } catch { /* ignore */ }
  }
}

function walkMd(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkMd(p, out);
    else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) out.push(p);
  }
  return out;
}

function readShortMeta(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(600);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    const raw = brain.noBom(buf.toString('utf8', 0, n));
    const nameM = raw.match(/^name:\s*(.+)$/m);
    const h1M = raw.match(/^#\s+(.+)$/m);
    const title = (nameM ? nameM[1] : (h1M ? h1M[1] : path.basename(file, '.md'))).trim().slice(0, 100);
    const descM = raw.match(/^description:\s*(.+)$/m);
    const cleanBody = raw.replace(/^---[\s\S]*?---/, '').replace(/[#*`>\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    const summary = redact((descM ? descM[1] : cleanBody).slice(0, 220));
    return { title: redact(title), summary };
  } catch {
    return { title: path.basename(file, '.md'), summary: '' };
  }
}

/** Incrementally syncs skills/ · rules/ · agents/ METADATA ONLY (no full bodies!) into catalog_docs + catalog_fts. */
function syncCatalog(pluginRoot = ROOT, customFile = null) {
  return withDb((db) => {
    const now = new Date().toISOString();
    const existing = new Map();
    for (const row of db.prepare('SELECT path, mtime_ms FROM catalog_docs').all()) {
      existing.set(row.path, Number(row.mtime_ms) || 0);
    }
    const seen = new Set();
    let upserted = 0;
    const upsertDoc = db.prepare(`
      INSERT INTO catalog_docs(path, kind, domain, title, summary, mtime_ms, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(path) DO UPDATE SET kind=excluded.kind, domain=excluded.domain, title=excluded.title,
        summary=excluded.summary, mtime_ms=excluded.mtime_ms, updated_at=excluded.updated_at
    `);
    const delFts = db.prepare('DELETE FROM catalog_fts WHERE path = ?');
    const insFts = db.prepare('INSERT INTO catalog_fts(path, domain, title, summary) VALUES (?, ?, ?, ?)');

    db.exec('BEGIN');
    try {
      for (const kind of ['skills', 'rules', 'agents']) {
        const dir = path.join(pluginRoot, kind);
        for (const abs of walkMd(dir)) {
          const rel = path.relative(pluginRoot, abs).replace(/\\/g, '/');
          seen.add(rel);
          let mtimeMs = 0;
          try { mtimeMs = fs.statSync(abs).mtimeMs; } catch { continue; }
          if (existing.has(rel) && Math.abs(existing.get(rel) - mtimeMs) < 1) continue;
          const parts = rel.split('/');
          const domain = parts[1] || kind;
          const meta = readShortMeta(abs);
          upsertDoc.run(rel, kind, domain, meta.title, meta.summary, mtimeMs, now);
          delFts.run(rel);
          insFts.run(rel, domain, meta.title, meta.summary);
          upserted++;
        }
      }
      let removed = 0;
      const delDoc = db.prepare('DELETE FROM catalog_docs WHERE path = ?');
      for (const oldPath of existing.keys()) {
        if (!seen.has(oldPath)) { delDoc.run(oldPath); delFts.run(oldPath); removed++; }
      }
      db.exec('COMMIT');
      return { upserted, removed, total: seen.size };
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }, customFile);
}

function readJsonl(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

function syncStoreData(projectDir = null, customFile = null) {
  const logger = require('./memory_logger');
  const storeDir = brain.globalStoreDir();
  const res = { lessons: 0, directives: 0, projectInstructions: 0, approvals: 0, handoffs: 0, summaries: 0, adrs: 0, researchLogs: 0 };

  const globLessons = brain.loadLessons('global', null, { noSeed: true });
  const projLessons = projectDir ? brain.loadLessons('project', projectDir, { noSeed: true }) : [];
  for (const l of globLessons) if (logger.logLesson(l, 'global', '', customFile).ok) res.lessons++;
  for (const l of projLessons) if (logger.logLesson(l, 'project', projectDir, customFile).ok) res.lessons++;

  for (const d of brain.loadDirectives('global')) if (logger.logDirective(d, 'global', '', customFile).ok) res.directives++;
  if (projectDir) {
    const pSlug = path.basename(path.resolve(projectDir)).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace';
    for (const d of brain.loadDirectives('project', projectDir)) {
      if (logger.logDirective(d, 'project', projectDir, customFile).ok) res.directives++;
      if (logger.logProjectInstruction({
        id: d.id,
        projectSlug: pSlug,
        text: d.text,
        priority: 2,
        weight: d.weight,
        active: d.active !== false,
        source: d.source || 'project-directive',
      }, customFile).ok) res.projectInstructions++;
    }
    const adrDir = path.join(path.resolve(projectDir), 'docs', 'adr');
    if (fs.existsSync(adrDir) && fs.statSync(adrDir).isDirectory()) {
      for (const f of fs.readdirSync(adrDir)) {
        if (!f.toLowerCase().endsWith('.md')) continue;
        try {
          const abs = path.join(adrDir, f);
          const raw = brain.noBom(fs.readFileSync(abs, 'utf8'));
          const h1M = raw.match(/^#\s+(.+)$/m);
          const title = (h1M ? h1M[1] : path.basename(f, '.md')).trim().slice(0, 120);
          const decision = raw.replace(/^#.*$/m, '').replace(/[#*`>\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260) || title;
          const relPath = path.relative(path.resolve(projectDir), abs).replace(/\\/g, '/');
          if (logger.logAdr({
            id: `${pSlug}:${path.basename(f, '.md')}`,
            projectSlug: pSlug,
            title,
            decision,
            why: relPath,
            status: 'accepted',
          }, customFile).ok) res.adrs++;
        } catch { /* skip unreadable ADR */ }
      }
    }
    const argeAbs = path.join(path.resolve(projectDir), 'docs', 'arge.md');
    if (fs.existsSync(argeAbs) && fs.statSync(argeAbs).isFile()) {
      try {
        const rawArge = brain.noBom(fs.readFileSync(argeAbs, 'utf8'));
        const h1M = rawArge.match(/^#\s+(.+)$/m);
        const argeTitle = (h1M ? h1M[1] : `${pSlug} AR-GE`).trim().slice(0, 120);
        const argeSum = rawArge.replace(/^#.*$/m, '').replace(/[#*`>\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
        if (logger.logResearch({
          id: `${pSlug}:arge`,
          projectSlug: pSlug,
          topic: argeTitle,
          kind: 'project-discovery',
          sources: 'docs/arge.md',
          summary: argeSum,
          decisions: '',
          artifactPath: argeAbs,
        }, customFile).ok) res.researchLogs++;
      } catch { /* skip unreadable arge.md */ }
    }
  }

  for (const a of readJsonl(path.join(storeDir, 'brain-approvals.jsonl'))) if (logger.logApproval(a, customFile).ok) res.approvals++;
  for (const h of readJsonl(path.join(storeDir, 'handoffs.jsonl'))) if (logger.logHandoff(h, customFile).ok) res.handoffs++;

  // Sync existing message summaries (son-ozet.md / master-ozet.md) from ~/.gemini/messages/
  const msgRoots = process.env.MASTER_SUITE_HOME
    ? [path.join(path.resolve(process.env.MASTER_SUITE_HOME), 'messages')]
    : [path.join(os.homedir(), '.gemini', 'messages')];
  for (const mr of msgRoots) {
    if (!fs.existsSync(mr)) continue;
    for (const slug of fs.readdirSync(mr)) {
      const sDir = path.join(mr, slug);
      try {
        if (!fs.statSync(sDir).isDirectory()) continue;
        for (const f of fs.readdirSync(sDir)) {
          if (!/^(?:son-ozet|master-ozet(?:-[\d-]+)?)\.md$/i.test(f)) continue;
          const p = path.join(sDir, f);
          const md = brain.noBom(fs.readFileSync(p, 'utf8')).slice(0, 3800);
          if (logger.logSummary({ id: `${slug}:${f}`, projectSlug: slug, triggerName: f.replace(/\.md$/i, ''), summaryMd: md, filePath: p }, customFile).ok) {
            res.summaries++;
          }
        }
      } catch { /* skip unreadable */ }
    }
  }
  return res;
}

function searchFts(table, query, limit = 5, customFile = null) {
  const safeQ = String(query || '').replace(/[^\p{L}\p{N}_*\s-]+/gu, ' ').trim();
  if (!safeQ) return [];
  const ftsQuery = safeQ.split(/\s+/).filter(Boolean).map((w) => (w.endsWith('*') ? w : `${w}*`)).join(' OR ');
  const map = {
    catalog: 'SELECT path, domain, title, summary, bm25(catalog_fts) AS rank FROM catalog_fts WHERE catalog_fts MATCH ? ORDER BY rank LIMIT ?',
    lessons: 'SELECT id, category, symptom, root_cause, fix, bm25(lessons_fts) AS rank FROM lessons_fts WHERE lessons_fts MATCH ? ORDER BY rank LIMIT ?',
    summaries: 'SELECT id, project_slug, trigger_name, summary_md, bm25(summaries_fts) AS rank FROM summaries_fts WHERE summaries_fts MATCH ? ORDER BY rank LIMIT ?',
    research: 'SELECT id, project_slug, topic, kind, sources, summary, decisions, bm25(research_fts) AS rank FROM research_fts WHERE research_fts MATCH ? ORDER BY rank LIMIT ?',
  };
  const sql = map[table];
  if (!sql) return [];
  const out = withDb((db) => ({ rows: db.prepare(sql).all(ftsQuery, Math.max(1, Math.min(50, Number(limit) || 5))) }), customFile);
  return out.ok ? out.rows : [];
}

const TABLE_COUNT_SQL = Object.freeze({
  catalog_docs: 'SELECT COUNT(*) AS n FROM catalog_docs',
  lessons: 'SELECT COUNT(*) AS n FROM lessons',
  directives: 'SELECT COUNT(*) AS n FROM directives',
  approvals_log: 'SELECT COUNT(*) AS n FROM approvals_log',
  handoffs_log: 'SELECT COUNT(*) AS n FROM handoffs_log',
  events_telemetry: 'SELECT COUNT(*) AS n FROM events_telemetry',
  context_summaries: 'SELECT COUNT(*) AS n FROM context_summaries',
  project_instructions: 'SELECT COUNT(*) AS n FROM project_instructions',
  project_profiles: 'SELECT COUNT(*) AS n FROM project_profiles',
  architecture_decisions: 'SELECT COUNT(*) AS n FROM architecture_decisions',
  skill_usage_stats: 'SELECT COUNT(*) AS n FROM skill_usage_stats',
  schema_meta: 'SELECT COUNT(*) AS n FROM schema_meta',
  task_queue: 'SELECT COUNT(*) AS n FROM task_queue',
  error_fingerprints: 'SELECT COUNT(*) AS n FROM error_fingerprints',
  checkpoints_log: 'SELECT COUNT(*) AS n FROM checkpoints_log',
  skill_incidents: 'SELECT COUNT(*) AS n FROM skill_incidents',
  token_history: 'SELECT COUNT(*) AS n FROM token_history',
  verification_runs: 'SELECT COUNT(*) AS n FROM verification_runs',
  file_hotspots: 'SELECT COUNT(*) AS n FROM file_hotspots',
  research_cache: 'SELECT COUNT(*) AS n FROM research_cache',
  research_logs: 'SELECT COUNT(*) AS n FROM research_logs',
});

function getStats(customFile = null) {
  return withDb((db, file) => {
    const counts = {};
    for (const [table, sql] of Object.entries(TABLE_COUNT_SQL)) counts[table] = db.prepare(sql).get().n;
    const sizeBytes = fs.existsSync(file) ? fs.statSync(file).size : 0;
    return { sizeBytes, counts };
  }, customFile);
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
  if (args.sync) {
    const cat = syncCatalog(ROOT);
    const store = syncStoreData(args.project || null);
    const stats = getStats();
    console.log(args.json ? JSON.stringify({ cat, store, stats }, null, 2) : `BRAIN_DB_SYNC ok=${cat.ok} catalog=${cat.total || 0} (upserted=${cat.upserted || 0}) lessons=${store.lessons} directives=${store.directives} summaries=${store.summaries} dbBytes=${stats.sizeBytes || 0}`);
    return;
  }
  if (typeof args.search === 'string') {
    const rows = searchFts(args.table || 'catalog', args.search, Number(args.limit) || 5);
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (typeof args.adr === 'string') {
    const parts = args.adr.split('|').map((s) => s.trim());
    const [title, decision, why] = parts;
    const pSlug = args.project
      ? (path.basename(path.resolve(args.project)).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || String(args.project))
      : 'global';
    const logged = require('./memory_logger').logAdr({ projectSlug: pSlug, title, decision, why: why || '' });
    console.log(args.json ? JSON.stringify(logged, null, 2) : (logged.ok ? `BRAIN_DB_ADR_OK id=${logged.id} project=${pSlug}` : `BRAIN_DB_ADR_FAIL ${logged.error || logged.reason || 'invalid'}`));
    if (!logged.ok) process.exit(1);
    return;
  }
  if (typeof args.research === 'string') {
    const parts = args.research.split('|').map((s) => s.trim());
    const [topic, kind, sources, summary, decisions] = parts;
    const pSlug = args.project
      ? (path.basename(path.resolve(args.project)).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || String(args.project))
      : 'global';
    const logged = require('./memory_logger').logResearch({
      projectSlug: pSlug,
      topic: topic || '',
      kind: kind || 'general',
      sources: sources || '',
      summary: summary || '',
      decisions: decisions || '',
    });
    console.log(args.json ? JSON.stringify(logged, null, 2) : (logged.ok ? `BRAIN_DB_RESEARCH_OK id=${logged.id} project=${pSlug}` : `BRAIN_DB_RESEARCH_FAIL ${logged.error || logged.reason || 'invalid'}`));
    if (!logged.ok) process.exit(1);
    return;
  }
  if (args.stats) {
    const s = getStats();
    console.log(args.json ? JSON.stringify(s, null, 2) : `BRAIN_DB_STATS bytes=${s.sizeBytes || 0} ` + Object.entries(s.counts || {}).map(([k, v]) => `${k}=${v}`).join(' '));
    return;
  }
  console.error('Kullanım: node tools/brain/m3-memory/brain_db.js --sync [--project=<dir>] | --search="..." [--table=catalog|lessons|summaries|research] | --adr="başlık|karar|neden" [--project=<slug>] | --research="konu|tür|kaynak|özet|karar" [--project=<slug>] | --stats [--json]');
  process.exit(2);
}

module.exports = { SCHEMA_VERSION, dbPath, openDb, withDb, redact, syncCatalog, syncStoreData, searchFts, getStats };

if (require.main === module) main();
