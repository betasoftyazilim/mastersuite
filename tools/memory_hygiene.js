#!/usr/bin/env node
'use strict';

/**
 * Engine 5 — Memory Hygiene / Sleep Consolidation (4-phase deterministic audit).
 * Inspired by grandamenium/dream-skill (4-phase consolidation) and
 * wan-huiyan/memory-hygiene (human approves every fix).
 * Defaults to --dry-run (read-only). Never deletes records; --apply archives only.
 *
 * Usage:
 *   node tools/memory_hygiene.js [--scope=all|global|project] [--project=<dir>] [--stale-days=90] [--dup-threshold=0.72] [--apply] [--json]
 */

const brain = require('./lib/brain');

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

function analyzeScope(scope, projectDir, opts = {}) {
  const threshold = Number(opts.dupThreshold) || 0.72;
  const staleDays = Number(opts.staleDays) || 90;
  const list = brain.loadLessons(scope, projectDir, { noSeed: true });
  const active = list.filter((l) => !l.archived);

  // Phase 1: Inventory
  const inventory = {
    scope,
    total: list.length,
    active: active.length,
    archived: list.filter((l) => l.archived).length,
    promoted: list.filter(brain.shouldPromote).length,
  };

  // Phase 2: Duplicate & conflict detection (Jaccard within same category)
  const duplicates = [];
  const conflicts = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (brain.normalizeText(a.category) !== brain.normalizeText(b.category)) continue;
      const symSim = brain.jaccard(brain.trigrams(a.symptom), brain.trigrams(b.symptom));
      if (symSim < threshold) continue;
      const fixSim = brain.jaccard(brain.trigrams(a.fix), brain.trigrams(b.fix));
      const pair = {
        category: a.category,
        keepId: (a.hits >= b.hits ? a : b).id,
        dropId: (a.hits >= b.hits ? b : a).id,
        symptomSim: Math.round(symSim * 100) / 100,
        fixSim: Math.round(fixSim * 100) / 100,
      };
      if (fixSim < 0.35) conflicts.push(pair);
      else duplicates.push(pair);
    }
  }

  // Phase 3: Staleness & negative-feedback candidates
  const downvoted = active.filter((l) => (Number(l.downvotes) || 0) >= 2).map((l) => ({ id: l.id, category: l.category, downvotes: l.downvotes }));
  const stale = active.filter((l) => brain.isStale(l, staleDays, opts.nowMs)).map((l) => ({ id: l.id, category: l.category, last: l.last_used_at || l.updated_at || l.created_at }));

  // Phase 4: Safe archival (only when --apply is explicitly passed; conflicts are NEVER auto-archived)
  const archiveIds = new Set([
    ...duplicates.map((d) => d.dropId),
    ...downvoted.map((d) => d.id),
    ...stale.map((s) => s.id),
  ]);

  let archivedCount = 0;
  if (opts.apply && archiveIds.size) {
    for (const l of list) {
      if (archiveIds.has(l.id) && !l.archived) {
        l.archived = true;
        l.archived_reason = 'memory_hygiene';
        l.updated_at = new Date().toISOString();
        archivedCount++;
      }
    }
    if (archivedCount > 0) brain.saveLessons(list, scope, projectDir);
  }

  return {
    inventory,
    duplicates,
    conflicts,
    downvoted,
    stale,
    candidates: [...archiveIds].sort(),
    applied: Boolean(opts.apply),
    archivedCount,
  };
}

function runHygiene({ scope = 'all', projectDir = null, staleDays = 90, dupThreshold = 0.72, apply = false, nowMs = Date.now() } = {}) {
  const scopes = scope === 'global' ? ['global'] : scope === 'project' ? ['project'] : ['project', 'global'];
  return {
    mode: apply ? 'apply' : 'dry-run',
    results: scopes.map((s) => analyzeScope(s, projectDir, { staleDays, dupThreshold, apply, nowMs })),
  };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const res = runHygiene({
    scope: args.scope || 'all',
    projectDir: args.project || null,
    staleDays: args['stale-days'] ? Number(args['stale-days']) : 90,
    dupThreshold: args['dup-threshold'] ? Number(args['dup-threshold']) : 0.72,
    apply: Boolean(args.apply),
  });

  if (args.json) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  console.log(`MEMORY_HYGIENE mode=${res.mode}`);
  for (const r of res.results) {
    const iv = r.inventory;
    console.log(`  [${iv.scope}] toplam=${iv.total} aktif=${iv.active} arşiv=${iv.archived} terfi=${iv.promoted}`);
    console.log(`    kopya=${r.duplicates.length} çelişki=${r.conflicts.length} oy-=${r.downvoted.length} bayat=${r.stale.length} aday=${r.candidates.length}`);
    for (const c of r.conflicts) console.log(`    ⚠ ÇELİŞKİ [${c.category}]: ${c.keepId} vs ${c.dropId} (fixSim=${c.fixSim}) — elle incele`);
    if (res.mode === 'apply') console.log(`    arşivlenen=${r.archivedCount}`);
  }
  if (res.mode === 'dry-run') console.log('  (Sadece rapor. Arşivlemek için kullanıcı onayı sonrası --apply ekleyin.)');
}

if (require.main === module) main();

module.exports = { analyzeScope, runHygiene };
