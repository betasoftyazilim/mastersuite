/**
 * Self-improving memory & Command Brain MCP surface for master-suite.
 * Keeps tools/list lean (3 tools): record_lesson, recall_lessons, command_brain
 * (command_brain handles mode=run [M1->M6], pulse, directive, directives, downvote, archive).
 */

'use strict';

const { text, fail } = require('./common');
const brain = require('../lib/brain');

const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });

function findTargetLesson(list, args) {
  if (args.id) return list.find((l) => l.id === String(args.id).trim()) || null;
  if (args.category && args.symptom) {
    const nc = brain.normalizeText(args.category);
    const ns = brain.normalizeText(args.symptom);
    return list.find((l) => brain.normalizeText(l.category) === nc && brain.normalizeText(l.symptom) === ns) || null;
  }
  return null;
}

const tools = [
  {
    name: 'record_lesson',
    description: 'Save verified bug fix to memory.',
    annotations: { destructiveHint: true },
    inputSchema: S({
      category: { type: 'string' },
      symptom: { type: 'string' },
      root_cause: { type: 'string' },
      fix: { type: 'string' },
      scope: { type: 'string', enum: ['global', 'project'] },
      project_dir: { type: 'string' },
      session_id: { type: 'string' },
    }, ['category', 'symptom', 'root_cause', 'fix']),
    handler: async (a) => {
      let scope = a.scope === 'project' ? 'project' : 'global';
      let leakRedirect = '';
      if (scope === 'global') {
        const risks = brain.findGlobalLeakRisk(`${a.symptom} ${a.root_cause} ${a.fix}`);
        if (risks.length) {
          scope = 'project';
          leakRedirect = ` [PII/proje-özel koruma: ${risks.join(',')} -> project scope'a yönlendirildi]`;
        }
      }
      const list = brain.loadLessons(scope, a.project_dir);
      const sid = brain.currentSessionId(a.session_id);
      const now = new Date().toISOString();
      const dup = brain.findDuplicateLesson(list, a.category, a.symptom, 0.72);
      if (dup) {
        const existing = dup.match;
        const sessions = new Set(brain.distinctSessions(existing).filter((s) => s !== 'legacy' || !existing.sessions));
        sessions.add(sid);
        existing.sessions = [...sessions];
        existing.root_cause = String(a.root_cause).trim();
        existing.fix = String(a.fix).trim();
        existing.hits = (Number(existing.hits) || 1) + 1;
        existing.archived = false;
        existing.updated_at = now;
        brain.saveLessons(list, scope, a.project_dir);
        const promoted = brain.shouldPromote(existing);
        return text(`Ders güncellendi [${scope}] (${existing.id}, tekrar=${existing.hits}, oturum=${existing.sessions.length}${dup.exact ? '' : `, benzerlik=${dup.similarity.toFixed(2)}`}${promoted ? ', TERFİ=EVET' : ''}): ${existing.fix}${leakRedirect}`);
      }
      const id = `${brain.normalizeText(a.category).replace(/\s+/g, '-') || 'genel'}-${Date.now().toString(36)}`;
      list.push({
        id,
        category: String(a.category).trim(),
        symptom: String(a.symptom).trim(),
        root_cause: String(a.root_cause).trim(),
        fix: String(a.fix).trim(),
        hits: 1,
        sessions: [sid],
        downvotes: 0,
        archived: false,
        used_count: 0,
        created_at: now,
        updated_at: now,
      });
      brain.saveLessons(list, scope, a.project_dir);
      return text(`Yeni ders kaydedildi [${scope}] (${id}, oturum=${sid}, toplam=${list.length}).${leakRedirect}`);
    },
  },
  {
    name: 'recall_lessons',
    description: 'Recall top lessons (max 5).',
    annotations: { readOnlyHint: true },
    inputSchema: S({
      query: { type: 'string' },
      scope: { type: 'string', enum: ['all', 'project', 'global'] },
      project_dir: { type: 'string' },
      include_archived: { type: 'boolean' },
    }, ['query']),
    handler: async (a) => {
      const scope = a.scope || 'all';
      const raw = scope === 'project'
        ? brain.loadLessons('project', a.project_dir)
        : scope === 'global'
          ? brain.loadLessons('global')
          : brain.loadCombinedLessons(a.project_dir);
      const list = a.include_archived ? raw : raw.filter((l) => !brain.isSuppressed(l));
      const queryNorm = brain.normalizeText(a.query || '');
      const words = queryNorm.split(/\s+/).filter((w) => w.length >= 2);
      const qTrigrams = brain.trigrams(queryNorm);
      const scored = list
        .map((l) => {
          const { total, matched } = brain.scoreLesson(l, words, qTrigrams);
          return { lesson: l, score: total, matched };
        })
        .filter((x) => !words.length || x.matched)
        .sort(brain.compareStable)
        .slice(0, 5)
        .sort((x, y) => String(x.lesson.id || '').localeCompare(String(y.lesson.id || '')));
      if (!scored.length) return text('Eşleşen geçmiş ders yok.');
      try { brain.touchLessonUsage(scored.map((x) => x.lesson.id), a.project_dir); } catch { /* non-fatal */ }
      return text(scored.map(({ lesson: l, score }) => (
        `[${l.category}${l._scope === 'project' ? ' · project' : ''}] ${l.symptom} (id=${l.id}, skor=${score.toFixed(2)}, tekrar=${l.hits || 1}, oturum=${brain.distinctSessions(l).length}${l.downvotes ? `, oy-=${l.downvotes}` : ''}${l.archived ? ', ARŞİV' : ''})\n`
        + `  Neden: ${l.root_cause}\n  Çözüm: ${l.fix}`
      )).join('\n\n'));
    },
  },
  {
    name: 'command_brain',
    description: 'Brain: run M1-M6, directives, vote/archive.',
    annotations: { destructiveHint: true },
    inputSchema: S({
      mode: { type: 'string', enum: ['run', 'pulse', 'directive', 'directives', 'downvote', 'archive', 'handoff'] },
      task: { type: 'string' },
      id: { type: 'string' },
      paths: { type: 'array', items: { type: 'string' } },
      category: { type: 'string' },
      scope: { type: 'string', enum: ['global', 'project'] },
      archived: { type: 'boolean' },
      project_dir: { type: 'string' },
    }, []),
    handler: async (a) => {
      const cmd = require('../brain_command');
      const mode = a.mode || 'run';
      const scope = a.scope === 'project' ? 'project' : 'global';

      if (mode === 'directive') {
        if (!a.task) return fail('directive modu için task metni gerekli.');
        const res = brain.addDirective({
          text: a.task,
          category: a.category || 'global',
          scope,
          projectDir: a.project_dir,
          source: 'command-brain-mcp',
        });
        return text(`Direktif ${res.added ? 'alındı' : 'pekiştirildi'} [${res.scope}] (${res.directive.id}, w=${res.directive.weight}): ${res.directive.text}`);
      }
      if (mode === 'directives') {
        const dirs = brain.selectDirectivesForContext({ projectDir: a.project_dir, limit: 10 });
        return dirs.length
          ? text(dirs.map((d) => `- [${d._scope}/${d.category}] (${d.id}, w=${d.weight}) ${d.text}`).join('\n'))
          : text('Kayıtlı aktif direktif yok.');
      }
      if (mode === 'downvote') {
        const list = brain.loadLessons(scope, a.project_dir, { noSeed: true });
        const target = findTargetLesson(list, a);
        if (!target) return fail('Ders bulunamadı (id veya category+symptom verin).');
        target.downvotes = (Number(target.downvotes) || 0) + 1;
        target.last_downvote_reason = a.task ? String(a.task).trim().slice(0, 160) : 'unspecified';
        target.updated_at = new Date().toISOString();
        if (target.downvotes >= 2) target.archived = true;
        brain.saveLessons(list, scope, a.project_dir);
        return text(`Ders düşürüldü [${scope}] (${target.id}, oy-=${target.downvotes}, arşiv=${target.archived ? 'EVET' : 'HAYIR'}).`);
      }
      if (mode === 'archive') {
        if (!a.id) return fail('archive modu için id gerekli.');
        const list = brain.loadLessons(scope, a.project_dir, { noSeed: true });
        const target = list.find((l) => l.id === String(a.id).trim());
        if (!target) return fail(`Ders bulunamadı: ${a.id}`);
        target.archived = a.archived !== false;
        target.updated_at = new Date().toISOString();
        brain.saveLessons(list, scope, a.project_dir);
        return text(`Ders ${target.archived ? 'arşivlendi' : 'geri alındı'} [${scope}] (${target.id}).`);
      }
      if (mode === 'handoff') {
        const handoff = require('../brain_handoff');
        const res = await handoff.runHandoff({
          projectDir: a.project_dir || process.cwd(),
          title: a.task || undefined,
          nextStep: a.task || undefined,
          reason: 'mcp-command-brain',
          apply: a.archived !== true,
        });
        return text(`HANDOFF [${res.status}] note=${res.notePath}${res.conversationId ? ` id=${res.conversationId}` : ''}\n${res.manualHint || ''}`.trim());
      }
      if (mode === 'pulse') {
        const p = cmd.pulse(a.project_dir);
        return text([
          `COMMAND_BRAIN PULSE | direktifler: global=${p.directives.global} proje=${p.directives.project} | açık gap=${p.report.openSkillGaps}`,
          ...p.hygieneSummary.map((h) => `- [${h.scope}] aktif=${h.active} terfi=${h.promoted} kopya=${h.duplicates} çelişki=${h.conflicts} bayat=${h.stale} oy-=${h.downvoted}`),
          ...p.recommendations.map((r) => `→ ${r}`),
        ].join('\n'));
      }
      const res = cmd.runPipeline({
        task: a.task || '',
        paths: Array.isArray(a.paths) ? a.paths : [],
        projectDir: a.project_dir,
      });
      const lines = [
        `COMMAND_BRAIN [${res.pipeline}] decision=${res.decision}`,
        ...res.stages.map((s) => `- [M${s.motor} ${s.name}] (${s.status}) ${s.summary}`),
        ...(res.directives.length ? ['Direktifler: ' + res.directives.map((d) => `[${d.scope}/${d.category}] ${d.text}`).join(' | ')] : []),
        ...(res.lessons.length ? ['Dersler: ' + res.lessons.map((l) => `[${l.category}] ${l.fix}`).join(' | ')] : []),
        ...res.nextActions.map((n) => `→ ${n}`),
      ];
      return res.decision === 'blocked-secret' ? fail(lines.join('\n')) : text(lines.join('\n'));
    },
  },
];

module.exports = { tools, loadLessons: brain.loadLessons };
