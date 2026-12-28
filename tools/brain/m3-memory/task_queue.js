#!/usr/bin/env node
'use strict';

/**
 * Non-Blocking Instruction Queue (tools/brain/m3-memory/task_queue.js).
 * Primary store: SQLite `task_queue` table in ~/.master-suite/brain.db (WAL-safe for parallel agents).
 * Fallback: ~/.master-suite/instruction-queue.json when SQLite is unavailable.
 * Mid-run user instructions never stop active work; they are queued with priority (1-3) and executed in order.
 */

const fs = require('fs');
const path = require('path');
const brain = require('../../lib/brain');
const dbMod = require('./brain_db');

function queueFile() {
  return path.join(brain.globalStoreDir(), 'instruction-queue.json');
}

function loadJsonQueue() {
  const f = queueFile();
  if (!fs.existsSync(f)) return [];
  try {
    const parsed = JSON.parse(brain.noBom(fs.readFileSync(f, 'utf8')));
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveJsonQueue(list) {
  const f = queueFile();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(list, null, 2), 'utf8');
}

function enqueueInstruction({ text, projectSlug = 'global', priority = 2, source = 'user-mid-run' } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return { queued: false, reason: 'empty-text' };
  const now = new Date().toISOString();
  const id = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const item = {
    id,
    projectSlug: String(projectSlug || 'global'),
    text: dbMod.redact(clean).slice(0, 400),
    priority: Math.max(1, Math.min(3, Number(priority) || 2)),
    status: 'pending',
    source: String(source),
    note: '',
    createdAt: now,
    updatedAt: now,
  };

  let position = 1;
  const dbRes = dbMod.withDb((db) => {
    db.prepare(`
      INSERT INTO task_queue(id, project_slug, text, priority, status, source, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'pending', ?, '', ?, ?)
    `).run(item.id, item.projectSlug, item.text, item.priority, item.source, now, now);
    const cnt = db.prepare(`SELECT COUNT(*) AS n FROM task_queue WHERE status='pending' AND project_slug=?`).get(item.projectSlug).n;
    return { position: cnt };
  });

  if (dbRes.ok) {
    position = dbRes.position;
  } else {
    const list = loadJsonQueue();
    list.push(item);
    saveJsonQueue(list);
    position = list.filter((x) => x.status === 'pending' && x.projectSlug === item.projectSlug).length;
  }

  try {
    require('./memory_logger').logEvent({
      eventType: 'queued-instruction',
      source: 'task_queue',
      status: 'pending',
      projectSlug: item.projectSlug,
      detail: `${id} (#${position}): ${clean.slice(0, 120)}`,
    });
  } catch { /* non-fatal */ }
  return { queued: true, id, position, item, store: dbRes.ok ? 'sqlite' : 'json', message: `Çalışma durmadı; talimat sıraya alındı (#${position}).` };
}

function listQueue({ projectSlug = null, status = null } = {}) {
  const dbRes = dbMod.withDb((db) => {
    let rows;
    if (projectSlug && status) {
      rows = db.prepare('SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt, updated_at AS updatedAt FROM task_queue WHERE project_slug = ? AND status = ? ORDER BY priority ASC, created_at ASC').all(projectSlug, status);
    } else if (projectSlug) {
      rows = db.prepare('SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt, updated_at AS updatedAt FROM task_queue WHERE project_slug = ? ORDER BY priority ASC, created_at ASC').all(projectSlug);
    } else if (status) {
      rows = db.prepare('SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt, updated_at AS updatedAt FROM task_queue WHERE status = ? ORDER BY priority ASC, created_at ASC').all(status);
    } else {
      rows = db.prepare('SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt, updated_at AS updatedAt FROM task_queue ORDER BY priority ASC, created_at ASC').all();
    }
    return { rows };
  });
  if (dbRes.ok) return dbRes.rows;
  return loadJsonQueue()
    .filter((x) => (!projectSlug || x.projectSlug === projectSlug) && (!status || x.status === status))
    .sort((a, b) => (a.priority - b.priority) || String(a.createdAt).localeCompare(String(b.createdAt)));
}

function nextInstruction({ projectSlug = null } = {}) {
  const now = new Date().toISOString();
  const dbRes = dbMod.withDb((db) => {
    const sql = projectSlug
      ? `SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt FROM task_queue WHERE status='pending' AND project_slug=? ORDER BY priority ASC, created_at ASC LIMIT 1`
      : `SELECT id, project_slug AS projectSlug, text, priority, status, source, note, created_at AS createdAt FROM task_queue WHERE status='pending' ORDER BY priority ASC, created_at ASC LIMIT 1`;
    const row = projectSlug ? db.prepare(sql).get(projectSlug) : db.prepare(sql).get();
    if (!row) return { found: false, item: null };
    db.prepare(`UPDATE task_queue SET status='in_progress', updated_at=? WHERE id=?`).run(now, row.id);
    row.status = 'in_progress';
    row.updatedAt = now;
    return { found: true, item: row };
  });
  if (dbRes.ok) return { found: dbRes.found, item: dbRes.item };

  const list = loadJsonQueue();
  const pending = list
    .filter((x) => x.status === 'pending' && (!projectSlug || x.projectSlug === projectSlug))
    .sort((a, b) => (a.priority - b.priority) || String(a.createdAt).localeCompare(String(b.createdAt)));
  if (!pending.length) return { found: false, item: null };
  const target = list.find((x) => x.id === pending[0].id);
  target.status = 'in_progress';
  target.updatedAt = now;
  saveJsonQueue(list);
  return { found: true, item: target };
}

function completeInstruction(id, note = '') {
  const cleanId = String(id || '').trim();
  const cleanNote = dbMod.redact(String(note || '').slice(0, 200));
  const now = new Date().toISOString();
  const dbRes = dbMod.withDb((db) => {
    const row = db.prepare(`SELECT id, project_slug FROM task_queue WHERE id=?`).get(cleanId);
    if (!row) return { ok: false, reason: 'not-found' };
    db.prepare(`UPDATE task_queue SET status='done', note=?, updated_at=? WHERE id=?`).run(cleanNote, now, cleanId);
    return { ok: true, projectSlug: row.project_slug };
  });

  if (dbRes.ok && dbRes.projectSlug !== undefined) {
    try {
      require('./memory_logger').logEvent({ eventType: 'queued-instruction', source: 'task_queue', status: 'done', projectSlug: dbRes.projectSlug, detail: `${cleanId}: ${cleanNote || 'tamamlandı'}` });
    } catch { /* non-fatal */ }
    return { ok: true, id: cleanId, status: 'done' };
  }
  if (dbRes.ok && dbRes.reason === 'not-found') return { ok: false, reason: 'not-found' };

  const list = loadJsonQueue();
  const target = list.find((x) => x.id === cleanId);
  if (!target) return { ok: false, reason: 'not-found' };
  target.status = 'done';
  target.note = cleanNote;
  target.updatedAt = now;
  saveJsonQueue(list);
  return { ok: true, id: target.id, status: 'done' };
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
  if (typeof args.add === 'string') {
    const r = enqueueInstruction({ text: args.add, projectSlug: args.project || 'global', priority: Number(args.priority) || 2 });
    console.log(args.json ? JSON.stringify(r, null, 2) : `QUEUE_ADDED ${r.id} #${r.position} [${r.store}] | ${r.message}`);
    return;
  }
  if (args.next) {
    const r = nextInstruction({ projectSlug: args.project || null });
    console.log(args.json ? JSON.stringify(r, null, 2) : (r.found ? `QUEUE_NEXT ${r.item.id} [p=${r.item.priority}] ${r.item.text}` : 'QUEUE_EMPTY'));
    return;
  }
  if (typeof args.done === 'string') {
    const r = completeInstruction(args.done, args.note || '');
    console.log(args.json ? JSON.stringify(r, null, 2) : (r.ok ? `QUEUE_DONE ${r.id}` : `QUEUE_ERROR ${r.reason}`));
    if (!r.ok) process.exit(1);
    return;
  }
  const items = listQueue({ projectSlug: args.project || null, status: args.status || null });
  console.log(args.json ? JSON.stringify(items, null, 2) : (items.length ? items.map((x) => `- [${x.status}/p${x.priority}] ${x.id}: ${x.text}`).join('\n') : 'QUEUE_EMPTY'));
}

if (require.main === module) main();

module.exports = { enqueueInstruction, listQueue, nextInstruction, completeInstruction };
