#!/usr/bin/env node
'use strict';

/**
 * Existing-Skill Deficiency Detector & Upgrade Planner (tools/brain/m4-evolve/skill_deficiency.js).
 * Detects when a user's conversation reports that an EXISTING skill left work half-done,
 * skipped a required step, or behaved insufficiently — distinct from missing-skill gaps (brain_gap.js)
 * and scope-drift complaints. Never auto-edits skills blindly: builds a research + CB3 approval brief
 * targeting the EXISTING skill path, queues it to feedback-queue.md, and requires brain_evolve --verify.
 *
 * Usage: node tools/brain/m4-evolve/skill_deficiency.js "<user message>" [--paths=a,b] [--skill=skills/...] [--queue] [--json]
 */

const path = require('path');
const O = require('../../lib/orchestration');
const brain = require('../../lib/brain');
const gapTool = require('../../brain_gap');

// Direct user complaints about incomplete/flawed execution by an existing skill
const DEFICIENCY_RE = /(?:yar[ıi]m\s*(?:kald[ıi]|b[ıi]rak|yap|kalm[ıi][sş])|eksik\s*(?:yap|kal|b[ıi]rak|[çc]al[ıi][sş]|i[sş]\s*yap|olmu[sş]|etmi[sş])|atlam[ıi][sş](?:s[ıi]n)?|unutmu[sş](?:sun)?|tam\s*yapma(?:m[ıi][sş]|d[ıi]n)|tamamlama(?:m[ıi][sş]|d[ıi]n)|h[aâ]l[aâ]\s*(?:eksik|bozuk|[çc]al[ıi][sş]m[ıi]yor|hatal[ıi])|yine\s*ayn[ıi]\s*hata|skill\s*(?:eksik|yetersiz|hatal[ıi])|half[- ]?done|missed\s+(?:a\s+)?step|incomplete\s+work)/i;

// Exclude architectural/meta questions ("var mı?", "olmalı değil mi?", "eksik kaldı mı?")
const QUESTION_GUARD_RE = /(?:\bvar\s+m[ıi]\b|\bde[gğ]il\s*mi\b|\byap[ıi]lmas[ıi]\s+laz[ıi]m\b|\beksik\s+(?:bir\s+[sş]ey\s+)?kald[ıi]\s+m[ıi]\b|\beksik\s+mi\b|\byar[ıi]m\s+m[ıi]\b|\byoksa\b)/i;

function parseFlags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else if (['paths', 'skill', 'project', 'queue-file'].includes(a.slice(2)) && argv[i + 1] && !argv[i + 1].startsWith('--')) {
        f[a.slice(2)] = argv[++i];
      } else f[a.slice(2)] = true;
    } else f._.push(a);
  }
  return f;
}

function detectSkillDeficiency(message = '') {
  const raw = String(message || '').trim();
  if (raw.length < 8) return { triggered: false, reason: 'too-short' };
  const hit = raw.match(DEFICIENCY_RE);
  if (!hit) return { triggered: false, reason: 'no-signal' };
  if (QUESTION_GUARD_RE.test(raw) || raw.endsWith('?')) {
    return { triggered: false, reason: 'question-guard' };
  }
  return { triggered: true, signal: hit[0], reason: 'user-deficiency-report' };
}

function resolveTargetSkill({ task = '', paths = [], activeSkill = null } = {}) {
  if (activeSkill && String(activeSkill).trim()) {
    const norm = String(activeSkill).replace(/\\/g, '/').trim();
    return norm.startsWith('skills/') ? norm : `skills/${norm.replace(/^\/+/, '')}`;
  }
  const card = O.route({ task, paths });
  if (card.modules && card.modules.length) return `skills/${card.modules[0]}`;
  const validDomain = card.primary && ['code', 'design', 'devops', 'project-manager', 'qa', 'content'].includes(card.primary)
    ? card.primary
    : 'code';
  return `skills/${validDomain}/`;
}

function buildUpgradePlan({ message = '', paths = [], activeSkill = null, queueFile = null, autoQueue = false } = {}) {
  const det = detectSkillDeficiency(message);
  if (!det.triggered) return { triggered: false, status: 'idle', reason: det.reason };

  const targetSkill = resolveTargetSkill({ task: message, paths, activeSkill });
  const leakRisks = brain.findGlobalLeakRisk(message);
  const safeEvidence = leakRisks.length
    ? `[PII-MASKELİ: ${leakRisks.join(',')}] Kullanıcı eksik/yarım iş bildirimi (sinyal: "${det.signal}")`
    : `Kullanıcı bildirimi (sinyal: "${det.signal}"): ${message.slice(0, 140)}`;

  // Lazy-require to avoid circular dependency with brain_command.js
  const { evaluateDevelopmentApproval } = require('../../brain_command');
  const targetDir = path.posix.extname(targetSkill) ? path.posix.dirname(targetSkill) + '/' : targetSkill;
  const approval = evaluateDevelopmentApproval({
    topic: `Skill yükseltme: ${targetSkill} (${det.signal})`,
    evidence: safeEvidence,
    target: targetDir,
    queueFile,
    autoQueue: Boolean(autoQueue),
  });

  const researchPlan = [
    `1. Mevcut skill dosyasını oku: ${targetSkill}`,
    '2. Eksik bırakılan adım için recall_lessons + context7_docs / web_search araştırması yap.',
    '3. Yeni kopya skill açma; eksik kontrol/adım maddesini MEVCUT skill içine ekle.',
    '4. tools/tests/llm-evals/ içine bu şikâyeti yakalayan regresyon vakası ekle.',
    '5. Doğrulama kapısını çalıştır: node tools/brain_evolve.js --verify',
  ];

  let queued = approval.queued || null;
  if (autoQueue && approval.approved && !queued) {
    queued = gapTool.appendQueueEntry({
      topic: `Skill Yükseltme: ${targetSkill}`,
      evidence: safeEvidence,
      target: targetSkill,
      sources: 'skill-deficiency-detector',
      queueFile: queueFile || undefined,
    });
  }

  try {
    const logger = require('../m3-memory/memory_logger');
    logger.logSkillUsage({ skillPath: targetSkill, upgrades: 1 });
    logger.logSkillIncident({
      id: (approval && approval.approvalId) || undefined,
      skillPath: targetSkill,
      kind: 'half-done',
      userSignal: safeEvidence,
      researchNote: 'context7/web araştırma + eval regresyon planlandı',
      status: approval && approval.approved ? 'open' : 'rejected',
    });
  } catch { /* non-fatal */ }

  return {
    triggered: true,
    status: approval.approved ? 'upgrade-skill' : approval.status,
    signal: det.signal,
    targetSkill,
    approval,
    researchPlan,
    queued,
    verifyCmd: 'node tools/brain_evolve.js --verify',
  };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const message = args._.join(' ');
  const paths = args.paths ? String(args.paths).split(',').filter(Boolean) : [];
  const res = buildUpgradePlan({
    message,
    paths,
    activeSkill: typeof args.skill === 'string' ? args.skill : null,
    queueFile: typeof args['queue-file'] === 'string' ? args['queue-file'] : null,
    autoQueue: Boolean(args.queue),
  });
  if (args.json) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (!res.triggered) {
    console.log(`SKILL_DEFICIENCY idle (${res.reason})`);
    return;
  }
  console.log(`SKILL_DEFICIENCY [${res.status}] target=${res.targetSkill} signal="${res.signal}"`);
  for (const step of res.researchPlan) console.log(`  ${step}`);
}

if (require.main === module) main();

module.exports = { DEFICIENCY_RE, QUESTION_GUARD_RE, detectSkillDeficiency, resolveTargetSkill, buildUpgradePlan };
