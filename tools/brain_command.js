#!/usr/bin/env node
'use strict';

/**
 * Command Brain (Komuta Beyni) — central decision-maker coordinating M0 Token Gate + M1..M6 engines
 * (including M2/H7 Architecture Gate, scope-drift detection, persistent user directives and safe approval).
 * Zero LLM tokens; never installs external skills or deletes memory without verification.
 *
 * Usage:
 *   node tools/brain_command.js --run "<task>" [--paths=a,b] [--project=<dir>] [--auto-approve] [--json]
 *   node tools/brain_command.js --decide "<task>" [--paths=a,b] [--project=<dir>] [--json]
 *   node tools/brain_command.js --directive="<user directive>" [--category=global|php|html|...] [--scope=global|project] [--project=<dir>]
 *   node tools/brain_command.js --list-directives [--project=<dir>] [--json]
 *   node tools/brain_command.js --pulse [--project=<dir>] [--json]
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const brain = require('./lib/brain');
const O = require('./lib/orchestration');
const gapTool = require('./brain_gap');
const hygiene = require('./memory_hygiene');
const report = require('./memory_report');

const ARCH_SCRIPT = path.join(__dirname, 'architecture.js');
const TELEMETRY_SCRIPT = path.join(__dirname, 'token_telemetry.js');

const SECRET_CHECK = [
  { name: 'Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'GitHub PAT', re: /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'OpenAI Key', re: /\bsk-proj-[A-Za-z0-9_-]{30,}\b/ },
  { name: 'Slack Token', re: /\bxox[baprs]-[0-9A-Za-z-]{20,}\b/ },
];

const DANGEROUS_PATTERNS = [
  /curl\s+.*\|\s*(?:sh|bash)/i,
  /\brm\s+-rf\s+\//i,
  /\beval\s*\(/i,
  /\bDROP\s+(?:TABLE|DATABASE)\b/i,
  /\bTRUNCATE\s+TABLE\b/i,
];

const ALLOWED_TREE = /^(?:skills\/(?:code|content|design|devops|project-manager|qa)\/|rules\/(?:code|design|devops|project-manager|qa)\/|tools\/)/i;
const SCOPE_DRIFT_RE = /(?:istek\s*d[ıi][sş][ıi]|bunu\s*istemedim|tasar[ıi]m[ıi]\s*de[ğg]i[sş]tirme|sadece\s+.+?(?:yap|de[ğg]i[sş]tir|d[üu]zelt)|scope\s*drift|gereksiz\s*refactor)/i;
const PROJECT_WORD_RE = /\bproj(?:e|esi|esine|eyi|ey[ei]|em|emiz|eler)\b/i;
const PROJECT_STRONG_START_RE = /(?:yeni\s+proje|proj(?:e|esine|eye)\s+ba[sş]la(?:yaca[gğ][ıi]m|yal[ıi]m|r[ıi]z|y[ıi]n|)|proj(?:e|esi)\s+(?:yapal[ıi]m|yapaca[gğ][ıi]m|olu[sş]tural[ıi]m|geli[sş]tirece[gğ]im|kural[ıi]m|yazal[ıi]m|haz[ıi]rlayal[ıi]m))/i;
const SMALL_FIX_RE = /(?:hata(?:s[ıi]n[ıi])?|bug|d[üu]zelt|fix|sil|kontrol|listele|oku|durum|ba[gğ]lam|sekme|yedek|sat[ıi]r|buton|metin|renk|css|bom)/i;
const PROJECT_START_CONFIRM_RE = /(?:^|\s)(?:evet|onay|tamam|ba[sş]la(?:yabilirsin)?|devam\s+et)\b/i;

/**
 * Phase-0 Project Discovery Gate: detects new/large project requests ("X projesine başlayacağım")
 * without false-triggering on small fixes, checks docs/arge.md, and enforces the 2-step approval loop:
 *   1) no docs/arge.md -> ask-discovery ("Dökümantasyon yazayım mı?")
 *   2) docs/arge.md exists, no start confirmation -> await-project-start ("Projeye başlayayım mı?")
 *   3) docs/arge.md exists + confirmation -> execute (with M1 skills + M0 min-token/subcontext).
 */
function evaluateProjectDiscoveryGate({ task = '', paths = [], projectDir = null } = {}) {
  const clean = String(task || '').trim();
  const hasProjectWord = PROJECT_WORD_RE.test(clean);
  const strongStart = PROJECT_STRONG_START_RE.test(clean);
  const isSmallFix = paths.length > 0 || (SMALL_FIX_RE.test(clean) && !strongStart);
  const confirmed = PROJECT_START_CONFIRM_RE.test(clean) && (hasProjectWord || /arge\.md/i.test(clean));

  if (!strongStart && !(hasProjectWord && !isSmallFix)) {
    return { triggered: false, status: 'idle', docsExists: false, profileExists: false, question: null };
  }

  const target = projectDir ? path.resolve(projectDir) : process.cwd();
  const argePath = path.join(target, 'docs', 'arge.md');
  const profilePath = path.join(target, 'docs', 'proje_profili.json');
  const docsExists = fs.existsSync(argePath);
  const profileExists = fs.existsSync(profilePath);

  if (!docsExists && !confirmed) {
    return {
      triggered: true,
      status: 'ask-discovery',
      docsExists,
      profileExists,
      argePath,
      profilePath,
      question: 'Büyük proje algılandı — kod yazmadan önce araştırma motoruyla (product-researcher) docs/arge.md dökümantasyonu yazayım mı?',
    };
  }
  if (docsExists && !confirmed) {
    return {
      triggered: true,
      status: 'await-project-start',
      docsExists,
      profileExists,
      argePath,
      profilePath,
      question: 'Dökümantasyon hazır (docs/arge.md). Projeye başlayayım mı? ("Evet" onayıyla M1 skill seçimi + M0 min-token/alt-bağlam çalışacak.)',
    };
  }
  return {
    triggered: true,
    status: 'confirmed',
    docsExists,
    profileExists,
    argePath,
    profilePath,
    question: null,
  };
}

function parseFlags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--') && ['run', 'decide', 'paths', 'project', 'directive', 'category', 'scope', 'context-pct'].includes(key)) {
          f[key] = next;
          i++;
        } else f[key] = true;
      }
    } else f._.push(a);
  }
  return f;
}

/** Reads real context fill percentage via token_telemetry.js --json when available. */
function readContextPct(overridePct) {
  if (typeof overridePct === 'number' && Number.isFinite(overridePct)) {
    return { pct: Math.max(0, Math.min(100, overridePct)), source: 'explicit' };
  }
  if (!fs.existsSync(TELEMETRY_SCRIPT)) return { pct: null, source: 'missing' };
  try {
    const r = spawnSync(process.execPath, [TELEMETRY_SCRIPT, '--json'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
    if (r.status === 0 && r.stdout) {
      const d = JSON.parse(r.stdout.trim());
      if (d && Number.isFinite(d.contextTokens) && Number.isFinite(d.contextWindow) && d.contextWindow > 0) {
        return { pct: Math.round((d.contextTokens / d.contextWindow) * 1000) / 10, source: d.provider || 'telemetry' };
      }
    }
  } catch { /* fallback to unknown */ }
  return { pct: null, source: 'unavailable' };
}

/**
 * M0 — Active Min-Token Gate: chooses token gear (normal / lean / brake),
 * lesson cap, read-line cap, search-first rule and model tier based on real context + task size.
 */
function evaluateTokenBudget({ task = '', paths = [], complexity = null, contextPct = null, toolCalls = null } = {}) {
  const ctx = readContextPct(contextPct);
  const proxyPct = ctx.pct === null && Number.isFinite(toolCalls) && toolCalls > 0
    ? Math.min(95, Math.round(toolCalls * 1.6))
    : null;
  const pct = ctx.pct !== null ? ctx.pct : proxyPct;
  const pctSource = ctx.pct !== null ? ctx.source : (proxyPct !== null ? 'tool-calls-proxy' : ctx.source);
  const score = complexity && Number.isFinite(complexity.score) ? complexity.score : (paths.length >= 4 ? 6 : task.length > 120 ? 4 : 2);
  const sizeTier = score >= 6 ? 'deep' : score >= 3 ? 'standard' : 'lean';
  const recommendedModel = sizeTier === 'deep' ? 'pro' : 'flash';
  const preferSubcontext = sizeTier === 'deep' || paths.length >= 4 || (pct !== null && pct >= 60);
  const subcontextHint = preferSubcontext
    ? 'Ağır arama/log/test işini önce alt bağlamda (invoke_subagent) çalıştır; ana bağlama yalnız kısa sonuç döndür.'
    : null;

  if (pct !== null && pct >= 75) {
    return {
      pct,
      source: pctSource,
      mode: 'brake',
      tier: sizeTier === 'deep' ? 'standard' : 'lean',
      recommendedModel: 'flash',
      outputBudgetChars: 2500,
      lessonLimit: 1,
      readMaxLines: 100,
      searchFirst: true,
      preferSubcontext: true,
      subcontextHint,
      handoff: true,
      autoHandoff: true,
      urgentHandoff: true,
      handoffAction: 'node tools/brain_handoff.js --open',
      skipOptionalEngines: true,
      note: `Bağlam %${pct} (≥%75): sıkıştırma yerine HEMEN yeni bağlam aç (brain_handoff.js --open); zorunlu lean mod, ≤100 satır!`,
    };
  }
  if (pct !== null && pct >= 60) {
    return {
      pct,
      source: pctSource,
      mode: 'lean',
      tier: sizeTier,
      recommendedModel,
      outputBudgetChars: 4000,
      lessonLimit: 2,
      readMaxLines: 150,
      searchFirst: true,
      preferSubcontext: true,
      subcontextHint,
      handoff: true,
      autoHandoff: true,
      urgentHandoff: false,
      handoffAction: 'node tools/brain_handoff.js --open',
      skipOptionalEngines: score < 4,
      note: `Bağlam %${pct} (%60–74): sıkıştırma yerine görev sınırında yeni bağlam aç (brain_handoff.js --open); lean mod, ≤150 satır.`,
    };
  }
  const fastPath = score <= 2 && paths.length <= 1;
  return {
    pct,
    source: pctSource,
    mode: fastPath ? 'fast-path' : 'normal',
    tier: sizeTier,
    recommendedModel,
    outputBudgetChars: 6000,
    lessonLimit: fastPath ? 2 : 3,
    readMaxLines: fastPath ? 200 : 300,
    searchFirst: paths.length === 0,
    preferSubcontext,
    subcontextHint,
    handoff: false,
    autoHandoff: false,
    urgentHandoff: false,
    handoffAction: null,
    skipOptionalEngines: false,
    note: pct !== null
      ? `Bağlam %${pct} (<%60, ${pctSource}): ${fastPath ? 'küçük iş fast-path' : 'normal'} mod, tier=${sizeTier}, model=${recommendedModel}.`
      : `Bağlam ölçülemedi (${pctSource}): ${fastPath ? 'fast-path' : 'normal'} mod, tier=${sizeTier}, model=${recommendedModel}.`,
  };
}

/**
 * M2/H7 — Architecture Boundary Gate: invokes tools/architecture.js via subprocess (never false PASS).
 */
function evaluateArchitectureGate({ card, paths = [], projectDir = null } = {}) {
  const nonMetaDomains = (card.domains || []).filter((d) => !['qa', 'project-manager'].includes(d));
  const needsArch = ['new-feature', 'refactor', 'architecture-review'].includes(card.intent && card.intent.id)
    || nonMetaDomains.length >= 2
    || paths.length >= 4;

  if (!needsArch) {
    return { triggered: false, status: 'idle', summary: 'Atlandı (küçük/tekil görev)', failures: [], adrHint: null };
  }

  const target = projectDir ? path.resolve(projectDir) : process.cwd();
  if (!fs.existsSync(ARCH_SCRIPT)) {
    return { triggered: true, status: 'skipped', summary: 'architecture.js bulunamadı', failures: [], adrHint: null };
  }
  try {
    const r = spawnSync(process.execPath, [ARCH_SCRIPT, target, '--json'], { encoding: 'utf8', timeout: 10000, windowsHide: true });
    let parsed = null;
    try { parsed = JSON.parse((r.stdout || '').trim()); } catch { parsed = null; }
    const items = parsed && Array.isArray(parsed.rows) ? parsed.rows : [];
    const failed = items.filter((c) => String(c.status || '').toUpperCase() === 'FAIL');
    const sum = parsed && parsed.summary ? parsed.summary : {};
    const skippedOnly = items.length > 0 && items.every((c) => String(c.status || '').toUpperCase() === 'SKIPPED');

    if (r.status !== 0 && failed.length) {
      return {
        triggered: true,
        status: 'blocked',
        summary: `Mimari ihlal: ${failed.length} FAIL (${failed.map((f) => f.id || 'rule').slice(0, 3).join(', ')})`,
        failures: failed.map((f) => f.msg || f.id),
        adrHint: 'architecture-reviewer ile katman/döngü ihlalini düzeltmeden devam etme.',
      };
    }
    if (skippedOnly || (sum.pass === 0 && sum.fail === 0 && sum.skipped > 0)) {
      return {
        triggered: true,
        status: 'skipped',
        summary: 'SKIPPED (mimari config yok — sahte PASS verilmedi)',
        failures: [],
        adrHint: 'Büyük projede .master-suite-architecture.json ve docs/adr/ kaydı önerilir.',
      };
    }
    if (r.status === 0) {
      return { triggered: true, status: 'ok', summary: 'Katman sınırları ve döngü kontrolü PASS', failures: [], adrHint: null };
    }
    return { triggered: true, status: 'warn', summary: `Mimari denetim çıkış=${r.status}`, failures: [], adrHint: null };
  } catch (err) {
    return { triggered: true, status: 'warn', summary: `Mimari kontrol hatası: ${err.message}`, failures: [], adrHint: null };
  }
}

/**
 * Deterministic Brain Approval Gate: approves safe internal skill/rule/tool improvements
 * and queues them to feedback-queue.md with an audit log entry; blocks unsafe or ambiguous requests.
 */
function evaluateDevelopmentApproval({ topic = '', evidence = '', target = 'skills/code/', queueFile = null, autoQueue = false } = {}) {
  const cleanTopic = String(topic || '').trim();
  const cleanEvidence = String(evidence || '').trim();
  const cleanTarget = String(target || 'skills/code/').replace(/\\/g, '/').trim();
  const checks = [];

  if (cleanTopic.length < 4) return { approved: false, status: 'rejected-empty', reasons: ['Geliştirme konusu boş veya çok kısa.'], checks };
  checks.push('topic-ok');

  const combined = `${cleanTopic} ${cleanEvidence} ${cleanTarget}`;
  const sec = SECRET_CHECK.find((p) => p.re.test(combined));
  if (sec) return { approved: false, status: 'rejected-secret', reasons: [`Sır deseni tespit edildi (${sec.name}).`], checks };
  checks.push('no-secret');

  const dang = DANGEROUS_PATTERNS.find((re) => re.test(combined));
  if (dang) return { approved: false, status: 'rejected-unsafe', reasons: ['Tehlikeli komut veya yıkıcı işlem deseni tespit edildi.'], checks };
  checks.push('safe-pattern');

  if (!ALLOWED_TREE.test(cleanTarget) || cleanTarget.includes('..')) {
    return { approved: false, status: 'rejected-tree', reasons: [`Hedef yol kilitli 6-domain ağacı dışında: ${cleanTarget}`], checks };
  }
  checks.push('locked-tree-ok');

  if (cleanEvidence.length < 3) {
    return { approved: false, status: 'rejected-no-evidence', reasons: ['Kanıt (evidence) eksik; varsayımla geliştirme onaylanmaz.'], checks };
  }
  checks.push('evidence-ok');

  const approvalId = `BAP-${Date.now().toString(36).toUpperCase()}`;
  const entry = {
    id: approvalId,
    approvedAt: new Date().toISOString(),
    topic: cleanTopic.slice(0, 90),
    target: cleanTarget,
    evidence: cleanEvidence.slice(0, 180),
    checks,
    decision: 'BEYIN-ONAYLI',
  };

  let queued = null;
  if (autoQueue) {
    try {
      const logDir = brain.globalStoreDir();
      fs.mkdirSync(logDir, { recursive: true });
      fs.appendFileSync(path.join(logDir, 'brain-approvals.jsonl'), JSON.stringify(entry) + '\n', 'utf8');
      try { require('./brain/m3-memory/memory_logger').logApproval(entry); } catch { /* non-fatal */ }
      queued = gapTool.appendQueueEntry({
        topic: cleanTopic,
        evidence: `[${approvalId} BEYİN-ONAYLI] ${cleanEvidence}`,
        target: cleanTarget,
        sources: 'command-brain',
        queueFile: queueFile || undefined,
      });
    } catch (err) {
      return { approved: false, status: 'rejected-io', reasons: [err.message], checks };
    }
  }

  return { approved: true, status: 'brain-approved', approvalId, target: cleanTarget, checks, queued, reasons: ['Tüm güvenlik, 6-domain ağaç ve kanıt kontrolleri geçti.'] };
}

/** Runs M0 Token Gate -> M1..M6 engines (including M2/H7 Architecture Gate & scope-drift guard). */
function runPipeline({ task = '', paths = [], projectDir = null, autoApprove = false, contextPct = null, toolCalls = null } = {}) {
  const stages = [];

  // Motor 1 pre-route (needed by M0 complexity sizing)
  const card = O.route({ task, paths, project: projectDir });

  // Motor 0: Active Min-Token Gate
  const tokenBudget = evaluateTokenBudget({ task, paths, complexity: card.complexity, contextPct, toolCalls });
  stages.push({
    motor: 0,
    name: 'Min-Token Kapısı',
    status: tokenBudget.mode === 'brake' ? 'warn' : 'ok',
    summary: `mode=${tokenBudget.mode}, tier=${tokenBudget.tier}, read≤${tokenBudget.readMaxLines}, ders≤${tokenBudget.lessonLimit}${tokenBudget.preferSubcontext ? ', ALT-BAĞLAM-ÖNER' : ''}${tokenBudget.handoff ? (tokenBudget.urgentHandoff ? ', ACİL-YENİ-BAĞLAM' : ', YENİ-BAĞLAM-ÖNER') : ''}`,
  });

  // Motor 1: Reflex & Routing
  stages.push({
    motor: 1,
    name: 'Refleks / Router',
    status: card.intent.confidence === 'low' ? 'warn' : 'ok',
    summary: `intent=${card.intent.id} (${card.intent.confidence}), domains=${card.domains.join(',') || '-'}, lead=${card.lead ? card.lead.id : 'main'}`,
  });

  // Motor 2: Hook / Secret / BOM + H7 Architecture Gate
  const secretHit = SECRET_CHECK.find((p) => p.re.test(task));
  const bomTargets = paths.filter((p) => {
    try {
      if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return false;
      const fd = fs.openSync(p, 'r');
      const b = Buffer.alloc(3);
      const n = fs.readSync(fd, b, 0, 3, 0);
      fs.closeSync(fd);
      return n === 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf;
    } catch { return false; }
  });
  const archGate = secretHit ? { triggered: false, status: 'idle', summary: 'Sır engeli nedeniyle atlandı', failures: [], adrHint: null } : evaluateArchitectureGate({ card, paths, projectDir });
  const structCheck = require('./brain/m2-hook-arch/structure_check');
  const folderCheck = (!secretHit && projectDir) ? structCheck.checkFolderStructure(projectDir) : { status: 'skipped', warnings: [] };
  const priorities = structCheck.PROJECT_PRIORITIES;

  stages.push({
    motor: 2,
    name: 'Kanca, Güvenlik & Mimari (H7)',
    status: secretHit || archGate.status === 'blocked' ? 'blocked' : (bomTargets.length || archGate.status === 'warn' || folderCheck.status === 'warn' ? 'warn' : 'ok'),
    summary: secretHit
      ? `Sır deseni engellendi (${secretHit.name})`
      : `rules=${card.rules.join(',') || '-'}, bomRisk=${bomTargets.length}, mimari=${archGate.status}, klasör=${folderCheck.status}${folderCheck.warnings.length ? `(${folderCheck.warnings.length} uyarı)` : ''}`,
  });

  if (secretHit) {
    return {
      engine: 'command-brain',
      pipeline: '0->6',
      decision: 'blocked-secret',
      tokenBudget,
      architecture: archGate,
      brainApproval: null,
      stages,
      directives: [],
      lessons: [],
      gap: null,
      route: { intent: card.intent.id, confidence: card.intent.confidence, domains: card.domains, lead: card.lead ? card.lead.id : 'main' },
      nextActions: [`Sır (${secretHit.name}) görev/kod metninden çıkarılmalı; yalnız .env kullanılmalı.`],
    };
  }

  // Motor 3: Memory & User Directives (honors M0 lessonLimit!)
  const directives = brain.selectDirectivesForContext({ domains: card.domains, query: task, projectDir, limit: tokenBudget.mode === 'brake' ? 2 : 5 });
  const lessons = (card.lessons || []).slice(0, tokenBudget.lessonLimit);
  stages.push({
    motor: 3,
    name: 'Hafıza & Direktifler',
    status: 'ok',
    summary: `direktif=${directives.length}, ders=${lessons.length}/${tokenBudget.lessonLimit} (global+proje, cache-sabit)`,
  });

  // Motor 4: Research & Evolve + Scope-Drift + Skill-Deficiency + Phase-0 Project Discovery Gate
  const scopeDrift = SCOPE_DRIFT_RE.test(task);
  const projectDiscovery = evaluateProjectDiscoveryGate({ task, paths, projectDir });
  const skillDeficiency = require('./brain/m4-evolve/skill_deficiency');
  const skillUpgrade = (!scopeDrift && !projectDiscovery.triggered)
    ? skillDeficiency.buildUpgradePlan({ message: task, paths, autoQueue: Boolean(autoApprove) })
    : { triggered: false, status: 'idle' };
  const shouldCheckGap = scopeDrift || card.intent.confidence === 'low' || /eksik|yetersiz|yeni skill|arastir|araştır|gelistir|geliştir/i.test(task);
  const gap = shouldCheckGap && task.trim().length >= 4 && !projectDiscovery.triggered && !skillUpgrade.triggered ? gapTool.checkGap(task) : null;
  stages.push({
    motor: 4,
    name: 'Araştır & Geliştir',
    status: projectDiscovery.status === 'ask-discovery' || projectDiscovery.status === 'await-project-start' || skillUpgrade.triggered || scopeDrift || (gap && gap.status === 'gap') ? 'warn' : (gap || projectDiscovery.triggered ? 'info' : 'idle'),
    summary: skillUpgrade.triggered
      ? `Mevcut skill eksik iş (${skillUpgrade.signal}) → ${skillUpgrade.targetSkill} yükseltme planı`
      : projectDiscovery.status === 'ask-discovery'
        ? 'Büyük proje algılandı → önce docs/arge.md dökümantasyon onayı iste'
        : projectDiscovery.status === 'await-project-start'
          ? 'docs/arge.md hazır → projeye başlama onayı ("Evet") bekle'
          : scopeDrift
            ? 'Scope-drift algılandı → direktif + rules/tools iyileştirme adayı'
            : gap
              ? `status=${gap.status}${gap.matches[0] ? ` (en yakın: ${path.basename(gap.matches[0].path)})` : ' (yerel eşleşme yok)'}`
              : (projectDiscovery.status === 'confirmed' ? 'Proje onayı alındı → docs/arge.md + M1 skill + M0 min-token' : 'Atlandı (yüksek güven, yerel skill yeterli)'),
  });

  // Motor 5: Hygiene / Sleep Audit (skipped in brake/fast-path unless requested; always dry-run)
  let hyg = null;
  let conflictTotal = 0;
  let candTotal = 0;
  if (tokenBudget.skipOptionalEngines) {
    stages.push({ motor: 5, name: 'Hijyen (Uyku)', status: 'idle', summary: 'M0 fren nedeniyle atlandı (token tasarrufu)' });
  } else {
    hyg = hygiene.runHygiene({ scope: 'all', projectDir, apply: false });
    conflictTotal = hyg.results.reduce((n, r) => n + r.conflicts.length, 0);
    candTotal = hyg.results.reduce((n, r) => n + r.candidates.length, 0);
    stages.push({
      motor: 5,
      name: 'Hijyen (Uyku / Dry-Run)',
      status: conflictTotal > 0 ? 'warn' : 'ok',
      summary: `aday=${candTotal}, çelişki=${conflictTotal} (onay olmadan arşivlenmez)`,
    });
  }

  // Motor 6: Observability & Metrics
  const rep = report.buildReport(projectDir);
  stages.push({
    motor: 6,
    name: 'Ölçüm & Taşıma',
    status: 'ok',
    summary: `global=${rep.global.active}/${rep.global.total}, proje=${rep.project.active}/${rep.project.total}, açıkGap=${rep.openSkillGaps}, mcp=${rep.mcpCalls}`,
  });

  let decision = 'execute';
  let brainApproval = null;
  const nextActions = [];

  if (archGate.status === 'blocked') {
    decision = 'blocked-architecture';
    nextActions.push(`MİMARİ ENGEL: ${archGate.summary}`);
    if (archGate.adrHint) nextActions.push(archGate.adrHint);
  } else if (projectDiscovery.status === 'ask-discovery') {
    decision = 'ask-discovery';
    nextActions.push(projectDiscovery.question);
    nextActions.push('Onay sonrası: product-researcher (web_search/web_fetch) -> docs/arge.md + docs/proje_profili.json');
  } else if (projectDiscovery.status === 'await-project-start') {
    decision = 'await-project-start';
    nextActions.push(projectDiscovery.question);
  } else if (!task.trim() && !paths.length) {
    decision = 'clarify';
    nextActions.push('Tek net görev veya hedef dosya yolu iste.');
  } else if (skillUpgrade.triggered) {
    decision = skillUpgrade.approval && skillUpgrade.approval.approved ? 'upgrade-skill' : `rejected-${skillUpgrade.status}`;
    brainApproval = skillUpgrade.approval || null;
    nextActions.push(skillUpgrade.approval && skillUpgrade.approval.approved
      ? `SKILL YÜKSELTME (${skillUpgrade.approval.approvalId}): ${skillUpgrade.targetSkill} — araştırma (context7/web) + eval regresyon + brain_evolve --verify.`
      : `BEYİN REDDİ (${skillUpgrade.status}): ${skillUpgrade.approval ? skillUpgrade.approval.reasons.join(' ') : ''}`);
  } else if (scopeDrift) {
    decision = 'correct-scope';
    brainApproval = evaluateDevelopmentApproval({
      topic: `Scope drift düzeltmesi: ${task.slice(0, 60)}`,
      evidence: 'Kullanıcı kapsam dışı işçilik bildirimi (core.md §0.2)',
      target: 'rules/project-manager/',
      autoQueue: Boolean(autoApprove),
    });
    try {
      require('./brain/m3-memory/memory_logger').logSkillIncident({
        id: (brainApproval && brainApproval.approvalId) || undefined,
        skillPath: card.modules[0] ? `skills/${card.modules[0]}` : 'rules/project-manager/',
        kind: 'directive-violation',
        userSignal: task.slice(0, 200),
        researchNote: 'Kapsam dışı işçilik tespit edildi (core.md §0.2)',
        status: brainApproval && brainApproval.approved ? 'open' : 'rejected',
      });
    } catch { /* non-fatal */ }
    nextActions.push(brainApproval.approved
      ? `BEYİN ONAYI (${brainApproval.approvalId}): kural/direktif güncellemesi + eval-suite regresyon vakası.`
      : `BEYİN REDDİ (${brainApproval.status}): ${brainApproval.reasons.join(' ')}`);
  } else if (gap && gap.status === 'gap') {
    decision = 'evolve-skill';
    const domFolder = card.primary && ['code', 'design', 'devops', 'project-manager', 'qa', 'content'].includes(card.primary) ? card.primary : 'code';
    brainApproval = evaluateDevelopmentApproval({
      topic: task.slice(0, 80),
      evidence: 'M1 low-confidence + M4 local-skill-gap',
      target: `skills/${domFolder}/`,
      autoQueue: Boolean(autoApprove),
    });
    nextActions.push(brainApproval.approved
      ? `BEYİN ONAYI: ${brainApproval.approvalId} (${brainApproval.target}) — geliştirme sonrası: node tools/brain_evolve.js --verify`
      : `BEYİN REDDİ (${brainApproval.status}): ${brainApproval.reasons.join(' ')}`);
  } else if (card.intent.confidence === 'low') {
    decision = 'clarify';
    nextActions.push('Kapsam belirsizse 1 net soru sor veya lider ajanla ilerle.');
  } else {
    if (card.lead) nextActions.push(`Lider ajan: ${card.lead.id} (${tokenBudget.tier})`);
    if (card.modules.length) nextActions.push(`Hedef skill: skills/${card.modules[0]}`);
    if (card.verify.length) nextActions.push(`Doğrulama: ${card.verify[0]}`);
  }

  if (archGate.adrHint && archGate.status !== 'blocked') nextActions.push(archGate.adrHint);
  for (const w of folderCheck.warnings.slice(0, 2)) nextActions.push(`KLASÖR AĞACI (#3 öncelik): ${w.msg}`);
  if (tokenBudget.subcontextHint) nextActions.push(tokenBudget.subcontextHint);
  if (tokenBudget.handoff) nextActions.push(tokenBudget.note);
  if (candTotal > 0) nextActions.push(`Hijyen önerisi: node tools/memory_hygiene.js --apply (${candTotal} aday)`);

  return {
    engine: 'command-brain',
    pipeline: '0->6',
    decision,
    tokenBudget,
    architecture: archGate,
    priorities,
    folderStructure: folderCheck,
    projectDiscovery,
    skillUpgrade,
    brainApproval,
    stages,
    directives: directives.map((d) => ({ id: d.id, scope: d._scope, category: d.category, text: d.text, weight: d.weight })),
    lessons,
    gap: gap ? { status: gap.status, topMatch: gap.matches[0] || null } : null,
    route: {
      intent: card.intent.id,
      confidence: card.intent.confidence,
      domains: card.domains,
      primary: card.primary,
      lead: card.lead ? card.lead.id : 'main',
      rules: card.rules,
      modules: card.modules,
      verify: card.verify,
    },
    nextActions,
  };
}

function decide(opts = {}) {
  return runPipeline(opts);
}

function pulse(projectDir = null) {
  const hyg = hygiene.runHygiene({ scope: 'all', projectDir, apply: false });
  const rep = report.buildReport(projectDir);
  const tok = evaluateTokenBudget({});
  const dirsGlobal = brain.loadDirectives('global').filter((d) => d.active).length;
  const dirsProject = brain.loadDirectives('project', projectDir).filter((d) => d.active).length;
  const recommendations = [];

  if (tok.handoff) recommendations.push(tok.note);
  for (const r of hyg.results) {
    if (r.conflicts.length) recommendations.push(`[${r.inventory.scope}] ${r.conflicts.length} çelişen ders — elle incele.`);
    if (r.candidates.length) recommendations.push(`[${r.inventory.scope}] ${r.candidates.length} hijyen adayı — onay sonrası: node tools/memory_hygiene.js --apply`);
  }
  if (rep.openSkillGaps > 0) recommendations.push(`feedback-queue.md içinde ${rep.openSkillGaps} açık kayıt var — node tools/brain_evolve.js --list`);
  if (!recommendations.length) recommendations.push('Sistem sağlıklı: açık çelişki, hijyen adayı veya skill boşluğu yok.');

  return {
    engine: 'command-brain-pulse',
    tokenBudget: tok,
    directives: { global: dirsGlobal, project: dirsProject },
    report: rep,
    hygieneSummary: hyg.results.map((r) => ({
      scope: r.inventory.scope,
      active: r.inventory.active,
      promoted: r.inventory.promoted,
      duplicates: r.duplicates.length,
      conflicts: r.conflicts.length,
      stale: r.stale.length,
      downvoted: r.downvoted.length,
    })),
    recommendations,
  };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const projectDir = args.project || null;
  const contextPct = args['context-pct'] !== undefined ? Number(args['context-pct']) : null;

  if (args.directive) {
    const res = brain.addDirective({
      text: args.directive,
      category: args.category || 'global',
      scope: args.scope || 'global',
      projectDir,
      source: 'user-cli',
    });
    console.log(args.json
      ? JSON.stringify(res, null, 2)
      : `DIRECTIVE_${res.added ? 'ADDED' : 'REINFORCED'} [${res.scope}] (${res.directive.id}, ağırlık=${res.directive.weight}): ${res.directive.text}`);
    return;
  }

  if (args['list-directives']) {
    const proj = brain.loadDirectives('project', projectDir).filter((d) => d.active);
    const glob = brain.loadDirectives('global').filter((d) => d.active);
    const all = [...proj, ...glob];
    if (args.json) { console.log(JSON.stringify(all, null, 2)); return; }
    if (!all.length) console.log('Kayıtlı aktif direktif yok.');
    else for (const d of all) console.log(`- [${d._scope}/${d.category}] (${d.id}, w=${d.weight}) ${d.text}`);
    return;
  }

  if (args.pulse) {
    const p = pulse(projectDir);
    if (args.json) { console.log(JSON.stringify(p, null, 2)); return; }
    console.log(`COMMAND_BRAIN PULSE | token=${p.tokenBudget.mode} | direktifler: global=${p.directives.global} proje=${p.directives.project} | açık gap=${p.report.openSkillGaps}`);
    for (const h of p.hygieneSummary) {
      console.log(`  [${h.scope}] aktif=${h.active} terfi=${h.promoted} kopya=${h.duplicates} çelişki=${h.conflicts} bayat=${h.stale} oy-=${h.downvoted}`);
    }
    for (const rec of p.recommendations) console.log(`  → ${rec}`);
    return;
  }

  if (args.run || args.decide || args._.length) {
    const raw = typeof args.run === 'string' ? args.run : (typeof args.decide === 'string' ? args.decide : args._.join(' '));
    const paths = args.paths ? String(args.paths).split(',').filter(Boolean) : [];
    const res = runPipeline({ task: raw, paths, projectDir, autoApprove: Boolean(args['auto-approve']), contextPct });
    if (args.json) { console.log(JSON.stringify(res, null, 2)); if (res.decision.startsWith('blocked-')) process.exit(2); return; }
    console.log(`COMMAND_BRAIN [0->6] decision=${res.decision}`);
    for (const s of res.stages) console.log(`  [M${s.motor} ${s.name}] (${s.status}) ${s.summary}`);
    if (res.directives.length) {
      console.log('  Direktifler:');
      for (const d of res.directives) console.log(`    - [${d.scope}/${d.category}] ${d.text}`);
    }
    if (res.lessons.length) {
      console.log('  Hatırlanan Dersler:');
      for (const l of res.lessons) console.log(`    - [${l.category}] ${l.symptom} -> ${l.fix}`);
    }
    for (const a of res.nextActions) console.log(`  → ${a}`);
    if (res.decision.startsWith('blocked-')) process.exit(2);
    return;
  }

  console.error('Kullanım: node tools/brain_command.js --run "<görev>" [--paths=a,b] [--project=<dir>] [--auto-approve] [--json] | --directive="..." | --list-directives | --pulse');
  process.exit(2);
}

if (require.main === module) main();

module.exports = { runPipeline, evaluateTokenBudget, evaluateArchitectureGate, evaluateProjectDiscoveryGate, evaluateDevelopmentApproval, decide, pulse };
