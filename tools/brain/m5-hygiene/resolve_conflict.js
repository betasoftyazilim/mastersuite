#!/usr/bin/env node
'use strict';

/**
 * Conflict Resolver for M5 Hygiene (tools/brain/m5-hygiene/resolve_conflict.js).
 * Resolves two conflicting lessons cleanly in one step: keeps `keepId` active,
 * archives `archiveId` (never permanently deletes) with audit metadata.
 *
 * Usage: node tools/brain/m5-hygiene/resolve_conflict.js --keep=<id> --archive=<id> [--scope=global|project] [--project=<dir>] [--reason="..."] [--json]
 */

const brain = require('../../lib/brain');

function parseFlags(argv) {
  const f = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else if (['keep', 'archive', 'scope', 'project', 'reason'].includes(a.slice(2)) && argv[i + 1] && !argv[i + 1].startsWith('--')) {
        f[a.slice(2)] = argv[++i];
      } else f[a.slice(2)] = true;
    }
  }
  return f;
}

function resolveConflict({ keepId, archiveId, scope = 'global', projectDir = null, reason = 'manual-conflict-resolution' } = {}) {
  if (!keepId || !archiveId || keepId === archiveId) {
    return { ok: false, reason: 'invalid-ids', message: 'keepId ve archiveId farklı ve dolu olmalı.' };
  }
  const targetScope = scope === 'project' ? 'project' : 'global';
  const list = brain.loadLessons(targetScope, projectDir, { noSeed: true });
  const keep = list.find((l) => l.id === keepId);
  const arch = list.find((l) => l.id === archiveId);
  if (!keep || !arch) {
    return { ok: false, reason: 'not-found', message: `Ders bulunamadı (keep=${Boolean(keep)}, archive=${Boolean(arch)}).` };
  }
  const now = new Date().toISOString();
  keep.archived = false;
  keep.updated_at = now;
  keep.resolved_conflicts = [...new Set([...(keep.resolved_conflicts || []), archiveId])];
  arch.archived = true;
  arch.resolved_by = keepId;
  arch.resolved_reason = String(reason || 'manual-conflict-resolution').slice(0, 160);
  arch.updated_at = now;
  brain.saveLessons(list, targetScope, projectDir);
  return { ok: true, scope: targetScope, kept: keepId, archived: archiveId, reason: arch.resolved_reason };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const res = resolveConflict({
    keepId: args.keep,
    archiveId: args.archive,
    scope: args.scope || 'global',
    projectDir: args.project || null,
    reason: args.reason || 'manual-conflict-resolution',
  });
  console.log(args.json ? JSON.stringify(res, null, 2) : (res.ok ? `CONFLICT_RESOLVED [${res.scope}] kept=${res.kept} archived=${res.archived}` : `CONFLICT_ERROR ${res.message}`));
  if (!res.ok) process.exit(1);
}

if (require.main === module) main();

module.exports = { resolveConflict };
