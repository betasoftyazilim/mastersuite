#!/usr/bin/env node
'use strict';

/**
 * Post-Result Verification & Loop-Back Control Gate (tools/brain/m6-observability/result_gate.js).
 * After producing a result (SONUÇ), checks acceptance criteria:
 *   design, security, structure, tests, matchesRequest.
 * - All PASS        -> status='accepted', action='deliver', loopBack=false
 * - Any FAIL (<max) -> status='retry',    action='loop-to-brain', loopBack=true
 * - Any FAIL (=max) -> status='escalate', action='ask-owner', loopBack=false (prevents infinite loops)
 * Zero external dependencies; UTF-8 without BOM.
 *
 * Usage: node tools/brain/m6-observability/result_gate.js --design=1 --security=1 --structure=1 --tests=1 --matches=1 [--attempt=1] [--max=3] [--json]
 */

const REQUIRED_CHECKS = ['design', 'security', 'structure', 'tests', 'matchesRequest', 'evidenceVerified'];

function normalizeBool(v) {
  if (v === true || v === 1) return true;
  if (typeof v === 'string') return ['1', 'true', 'pass', 'ok', 'evet', 'yes'].includes(v.trim().toLowerCase());
  return false;
}

function evaluateResultGate({ checks = {}, attempt = 1, maxRetries = 3, reason = '', authorRole = '', verifierRole = '', projectSlug = '', skillPath = '' } = {}) {
  const curAttempt = Math.max(1, Number(attempt) || 1);
  const cap = Math.max(1, Math.min(5, Number(maxRetries) || 3));
  const failedChecks = [];

  for (const key of REQUIRED_CHECKS) {
    if (!normalizeBool(checks[key])) failedChecks.push(key);
  }
  const sameActor = Boolean(authorRole && verifierRole && String(authorRole).trim().toLowerCase() === String(verifierRole).trim().toLowerCase());
  if (sameActor) failedChecks.push('independentQa');

  const recordOutcome = (status) => {
    try {
      const logger = require('../m3-memory/memory_logger');
      logger.logEvent({ eventType: 'result_gate', source: 'result_gate', status, projectSlug, detail: `attempt=${curAttempt}/${cap} failed=${failedChecks.join(',') || '-'}` });
      if (skillPath) {
        logger.logSkillUsage({
          skillPath,
          calls: 1,
          accepted: status === 'accepted' ? 1 : 0,
          retries: status === 'retry' || status === 'escalate' ? 1 : 0,
        });
      }
    } catch { /* non-fatal */ }
  };

  if (!failedChecks.length) {
    recordOutcome('accepted');
    return {
      status: 'accepted',
      action: 'deliver',
      loopBack: false,
      attempt: curAttempt,
      maxRetries: cap,
      failedChecks: [],
      independentQa: Boolean(authorRole && verifierRole && !sameActor),
      note: 'Kontrol PASS: 6/6 kriter + kanıt doğrulandı → kullanıcıya teslim.',
    };
  }

  if (curAttempt < cap) {
    recordOutcome('retry');
    return {
      status: 'retry',
      action: 'loop-to-brain',
      loopBack: true,
      attempt: curAttempt,
      nextAttempt: curAttempt + 1,
      maxRetries: cap,
      failedChecks,
      reason: reason || `Eksik/başarısız kontroller: ${failedChecks.join(', ')}`,
      note: `Kontrol RED (deneme ${curAttempt}/${cap}): ${failedChecks.join(', ')} → başa dön (CB2), düzelt ve tekrar kontrol et.`,
    };
  }

  recordOutcome('escalate');
  return {
    status: 'escalate',
    action: 'ask-owner',
    loopBack: false,
    attempt: curAttempt,
    maxRetries: cap,
    failedChecks,
    reason: reason || `Eksik/başarısız kontroller: ${failedChecks.join(', ')}`,
    note: `Kontrol RED (${cap}/${cap} deneme doldu): sonsuz döngü durduruldu; somut kanıtla kullanıcıya raporla.`,
  };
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
  const res = evaluateResultGate({
    checks: {
      design: args.design,
      security: args.security,
      structure: args.structure,
      tests: args.tests,
      matchesRequest: args.matches,
      evidenceVerified: args.evidence,
    },
    attempt: args.attempt,
    maxRetries: args.max,
    authorRole: typeof args.author === 'string' ? args.author : '',
    verifierRole: typeof args.verifier === 'string' ? args.verifier : '',
    reason: typeof args.reason === 'string' ? args.reason : '',
  });
  console.log(args.json ? JSON.stringify(res, null, 2) : `RESULT_GATE [${res.status}] action=${res.action} loopBack=${res.loopBack} failed=${res.failedChecks.join(',') || '-'} | ${res.note}`);
  if (res.status !== 'accepted') process.exit(1);
}

if (require.main === module) main();

module.exports = { REQUIRED_CHECKS, evaluateResultGate };
