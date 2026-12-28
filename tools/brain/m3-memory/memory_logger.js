'use strict';

/**
 * Real-Time Memory Log Engine (tools/brain/m3-memory/memory_logger.js).
 * Writes lessons, directives, CB3 approvals, handoffs/rollovers, context summaries,
 * project instructions, project profiles, ADRs, telemetry events and skill usage stats
 * immediately into ~/.master-suite/brain.db (node:sqlite + FTS5 + WAL).
 * Always redacts secrets/CSRF tokens; never breaks callers if SQLite is unavailable.
 */

const withDb = (fn, customFile) => require('./brain_db').withDb(fn, customFile);
const redact = (s) => require('./brain_db').redact(s);

function nowIso() {
  return new Date().toISOString();
}

function logLesson(lesson, scope = 'global', projectDir = '', customFile = null) {
  if (!lesson || !lesson.id) return { ok: false, skipped: true };
  return withDb((db) => {
    const id = String(lesson.id);
    const cat = redact(lesson.category || '');
    const sym = redact(lesson.symptom || '');
    const root = redact(lesson.root_cause || '');
    const fix = redact(lesson.fix || '');
    db.prepare(`
      INSERT INTO lessons(id, scope, project_dir, category, symptom, root_cause, fix, hits, sessions_json, downvotes, archived, used_count, resolved_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET scope=excluded.scope, project_dir=excluded.project_dir, category=excluded.category,
        symptom=excluded.symptom, root_cause=excluded.root_cause, fix=excluded.fix, hits=excluded.hits,
        sessions_json=excluded.sessions_json, downvotes=excluded.downvotes, archived=excluded.archived,
        used_count=excluded.used_count, resolved_by=excluded.resolved_by, updated_at=excluded.updated_at
    `).run(
      id, scope, String(projectDir || ''), cat, sym, root, fix,
      Number(lesson.hits) || 1, JSON.stringify(lesson.sessions || []),
      Number(lesson.downvotes) || 0, lesson.archived ? 1 : 0,
      Number(lesson.used_count) || 0, String(lesson.resolved_by || ''),
      lesson.updated_at || nowIso()
    );
    db.prepare('DELETE FROM lessons_fts WHERE id = ?').run(id);
    db.prepare('INSERT INTO lessons_fts(id, category, symptom, root_cause, fix) VALUES (?, ?, ?, ?, ?)').run(id, cat, sym, root, fix);
    return { id };
  }, customFile);
}

function logDirective(dir, scope = 'global', projectDir = '', customFile = null) {
  if (!dir || !dir.id) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO directives(id, scope, project_dir, category, text, source, weight, active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET scope=excluded.scope, project_dir=excluded.project_dir, category=excluded.category,
        text=excluded.text, source=excluded.source, weight=excluded.weight, active=excluded.active, updated_at=excluded.updated_at
    `).run(
      String(dir.id), scope, String(projectDir || ''), redact(dir.category || 'global'),
      redact(dir.text || ''), String(dir.source || ''), Number(dir.weight) || 1,
      dir.active === false ? 0 : 1, dir.updated_at || nowIso()
    );
    return { id: dir.id };
  }, customFile);
}

function logApproval(entry, customFile = null) {
  if (!entry || !entry.id) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO approvals_log(id, topic, target, evidence, decision, checks_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(
      String(entry.id), redact(entry.topic || ''), redact(entry.target || ''),
      redact(entry.evidence || ''), String(entry.decision || 'BEYIN-ONAYLI'),
      JSON.stringify(entry.checks || []), entry.approvedAt || entry.created_at || nowIso()
    );
    return { id: entry.id };
  }, customFile);
}

function logHandoff(entry, customFile = null) {
  if (!entry) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO handoffs_log(event_type, status, project_slug, parent_id, new_id, group_id, purge_mode, purged_count, note_path, backup_json, backup_md, pct, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(entry.type || 'handoff'), String(entry.status || ''), String(entry.projectSlug || ''),
      String(entry.parentConversationId || ''), String(entry.newConversationId || ''),
      String(entry.conversationGroupId || ''), String(entry.purgeMode || ''),
      Number(entry.purgedCount) || 0, redact(entry.notePath || entry.masterSummaryPath || ''),
      redact(entry.backupJson || ''), redact(entry.backupMd || ''),
      Number.isFinite(entry.pct) ? entry.pct : null, entry.ts || entry.created_at || nowIso()
    );
    return { logged: true };
  }, customFile);
}

function logEvent({ eventType, source = 'brain', status = 'ok', projectSlug = '', durationMs = null, contextPct = null, detail = '' }, customFile = null) {
  return withDb((db) => {
    db.prepare(`
      INSERT INTO events_telemetry(event_type, source, status, project_slug, duration_ms, context_pct, detail, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(eventType || 'event'), String(source), String(status), String(projectSlug),
      Number.isFinite(durationMs) ? durationMs : null,
      Number.isFinite(contextPct) ? contextPct : null,
      redact(String(detail || '').slice(0, 400)), nowIso()
    );
    return { logged: true };
  }, customFile);
}

function logSummary({ id, projectSlug, triggerName = 'handoff', contextPct = null, summaryMd = '', openTasks = '', filePath = '' }, customFile = null) {
  const sid = id || `${projectSlug || 'default'}-${Date.now().toString(36)}`;
  const cleanMd = redact(String(summaryMd || '').slice(0, 3800));
  const cleanOpen = redact(String(openTasks || '').slice(0, 600));
  return withDb((db) => {
    db.prepare(`
      INSERT INTO context_summaries(id, project_slug, trigger_name, context_pct, summary_md, open_tasks, file_path, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET summary_md=excluded.summary_md, open_tasks=excluded.open_tasks, context_pct=excluded.context_pct, created_at=excluded.created_at
    `).run(
      sid, String(projectSlug || 'workspace'), String(triggerName),
      Number.isFinite(contextPct) ? contextPct : null, cleanMd, cleanOpen,
      redact(filePath || ''), nowIso()
    );
    db.prepare('DELETE FROM summaries_fts WHERE id = ?').run(sid);
    db.prepare('INSERT INTO summaries_fts(id, project_slug, trigger_name, summary_md, open_tasks) VALUES (?, ?, ?, ?, ?)').run(sid, String(projectSlug || 'workspace'), String(triggerName), cleanMd, cleanOpen);
    return { id: sid };
  }, customFile);
}

function logProjectInstruction({ id, projectSlug, text, priority = 3, weight = 1, active = true, source = 'user' }, customFile = null) {
  if (!projectSlug || !text) return { ok: false, skipped: true };
  const pid = id || `pi-${String(projectSlug).replace(/[^\w-]+/g, '-')}-${Date.now().toString(36)}`;
  return withDb((db) => {
    db.prepare(`
      INSERT INTO project_instructions(id, project_slug, text, priority, weight, active, source, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET text=excluded.text, priority=excluded.priority, weight=excluded.weight, active=excluded.active, updated_at=excluded.updated_at
    `).run(pid, String(projectSlug), redact(text).slice(0, 400), Number(priority) || 3, Number(weight) || 1, active ? 1 : 0, String(source), nowIso());
    return { id: pid };
  }, customFile);
}

function logProjectProfile({ projectSlug, projectDir = '', name = '', stack = '', domains = [], hasArge = false, approvedAt = '', folderWarnings = 0 }, customFile = null) {
  if (!projectSlug) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO project_profiles(project_slug, project_dir, name, stack, domains_json, has_arge, approved_at, folder_warnings, last_seen)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(project_slug) DO UPDATE SET project_dir=excluded.project_dir, name=excluded.name, stack=excluded.stack,
        domains_json=excluded.domains_json, has_arge=excluded.has_arge, approved_at=excluded.approved_at,
        folder_warnings=excluded.folder_warnings, last_seen=excluded.last_seen
    `).run(
      String(projectSlug), redact(projectDir), redact(name), redact(stack),
      JSON.stringify(domains || []), hasArge ? 1 : 0, String(approvedAt || ''),
      Number(folderWarnings) || 0, nowIso()
    );
    return { projectSlug };
  }, customFile);
}

function logAdr({ id, projectSlug = 'global', title, decision, why, status = 'accepted' }, customFile = null) {
  if (!title || !decision) return { ok: false, skipped: true };
  const aid = id || `adr-${Date.now().toString(36)}`;
  return withDb((db) => {
    db.prepare(`
      INSERT INTO architecture_decisions(id, project_slug, title, decision, why, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET decision=excluded.decision, why=excluded.why, status=excluded.status
    `).run(aid, String(projectSlug), redact(title), redact(decision), redact(why || ''), String(status), nowIso());
    return { id: aid };
  }, customFile);
}

function logSkillUsage({ skillPath, calls = 0, accepted = 0, retries = 0, upgrades = 0 }, customFile = null) {
  if (!skillPath) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO skill_usage_stats(skill_path, calls, accepted, retries, upgrades, last_used)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(skill_path) DO UPDATE SET
        calls=calls+excluded.calls, accepted=accepted+excluded.accepted,
        retries=retries+excluded.retries, upgrades=upgrades+excluded.upgrades,
        last_used=excluded.last_used
    `).run(String(skillPath), Number(calls) || 0, Number(accepted) || 0, Number(retries) || 0, Number(upgrades) || 0, nowIso());
    return { skillPath };
  }, customFile);
}

function logErrorFingerprint({ fingerprint, signal = '', projectSlug = '', resolved = false, fix = '' }, customFile = null) {
  if (!fingerprint) return { ok: false, skipped: true };
  return withDb((db) => {
    db.prepare(`
      INSERT INTO error_fingerprints(fingerprint, sample_signal, project_slug, occurrences, resolved_count, last_fix, last_seen)
      VALUES (?, ?, ?, 1, ?, ?, ?)
      ON CONFLICT(fingerprint) DO UPDATE SET
        occurrences=occurrences+1,
        resolved_count=resolved_count+excluded.resolved_count,
        last_fix=CASE WHEN excluded.last_fix != '' THEN excluded.last_fix ELSE last_fix END,
        last_seen=excluded.last_seen
    `).run(String(fingerprint).slice(0, 64), redact(signal).slice(0, 180), String(projectSlug), resolved ? 1 : 0, redact(fix).slice(0, 220), nowIso());
    return { fingerprint };
  }, customFile);
}

function logCheckpoint({ id, label = 'manual', filesCount = 0, status = 'created' }, customFile = null) {
  if (!id) return { ok: false, skipped: true };
  const now = nowIso();
  return withDb((db) => {
    db.prepare(`
      INSERT INTO checkpoints_log(id, label, files_count, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET status=excluded.status, updated_at=excluded.updated_at
    `).run(String(id), redact(label).slice(0, 60), Number(filesCount) || 0, String(status), now, now);
    return { id };
  }, customFile);
}

function logSkillIncident({ id, skillPath = 'skills/', kind = 'half-done', userSignal = '', researchNote = '', status = 'open', projectSlug = '', verifyResult = '', resolvedAt = '' }, customFile = null) {
  const iid = id || `INC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
  const now = nowIso();
  return withDb((db) => {
    db.prepare(`
      INSERT INTO skill_incidents(id, skill_path, kind, user_signal, research_note, status, project_slug, verify_result, created_at, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        research_note=CASE WHEN excluded.research_note != '' THEN excluded.research_note ELSE research_note END,
        status=excluded.status,
        verify_result=CASE WHEN excluded.verify_result != '' THEN excluded.verify_result ELSE verify_result END,
        resolved_at=CASE WHEN excluded.resolved_at != '' THEN excluded.resolved_at ELSE resolved_at END
    `).run(
      String(iid), redact(skillPath).slice(0, 140), String(kind || 'half-done'),
      redact(userSignal).slice(0, 260), redact(researchNote).slice(0, 260),
      String(status || 'open'), String(projectSlug || ''),
      String(verifyResult || '').slice(0, 80), now, String(resolvedAt || '')
    );
    return { id: iid };
  }, customFile);
}

function closeSkillIncident(id, { verifyResult = 'PASS', researchNote = '', status = 'closed' } = {}, customFile = null) {
  if (!id) return { ok: false, skipped: true };
  const now = nowIso();
  return withDb((db) => {
    db.prepare(`
      UPDATE skill_incidents
      SET status=?, verify_result=?, research_note=CASE WHEN ? != '' THEN ? ELSE research_note END, resolved_at=?
      WHERE id=?
    `).run(String(status), String(verifyResult), redact(researchNote).slice(0, 260), redact(researchNote).slice(0, 260), now, String(id));
    return { id };
  }, customFile);
}

function logTokenSnapshot({ sessionId = '', provider = '', model = '', projectSlug = '', taskTokens = 0, totalOutputTokens = 0, contextTokens = 0, contextWindow = 0, cacheReadTokens = 0, percentUsed = 0 }, customFile = null) {
  const sid = String(sessionId || provider || 'default').slice(0, 80);
  const ctxTok = Number(contextTokens) || 0;
  const totOut = Number(totalOutputTokens) || 0;
  return withDb((db) => {
    const last = db.prepare('SELECT context_tokens, total_output_tokens FROM token_history WHERE session_id=? ORDER BY id DESC LIMIT 1').get(sid);
    if (last && Number(last.context_tokens) === ctxTok && Number(last.total_output_tokens) === totOut) {
      return { dedup: true, sessionId: sid };
    }
    db.prepare(`
      INSERT INTO token_history(session_id, provider, model, project_slug, task_tokens, total_output_tokens, context_tokens, context_window, cache_read_tokens, percent_used, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sid, String(provider || ''), String(model || ''), String(projectSlug || ''),
      Number(taskTokens) || 0, totOut, ctxTok, Number(contextWindow) || 0,
      Number(cacheReadTokens) || 0, Number(percentUsed) || 0, nowIso()
    );
    return { dedup: false, sessionId: sid };
  }, customFile);
}

function logVerificationRun({ toolName = 'tool', target = '', exitCode = 0, passCount = 0, failCount = 0, warnCount = 0, skippedCount = 0, projectSlug = '' }, customFile = null) {
  return withDb((db) => {
    db.prepare(`
      INSERT INTO verification_runs(tool_name, target, exit_code, pass_count, fail_count, warn_count, skipped_count, project_slug, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(toolName || 'tool').slice(0, 60), redact(target).slice(0, 180),
      Number(exitCode) || 0, Number(passCount) || 0, Number(failCount) || 0,
      Number(warnCount) || 0, Number(skippedCount) || 0, String(projectSlug || ''), nowIso()
    );
    return { logged: true };
  }, customFile);
}

function logFileHotspot({ filePath, projectSlug = '', editDelta = 0, errorDelta = 0, lastError = '' }, customFile = null) {
  if (!filePath) return { ok: false, skipped: true };
  const fp = redact(filePath).slice(0, 260);
  const errTxt = redact(lastError).slice(0, 220);
  return withDb((db) => {
    db.prepare(`
      INSERT INTO file_hotspots(file_path, project_slug, edit_count, error_count, last_error, last_touched)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(file_path) DO UPDATE SET
        project_slug=CASE WHEN excluded.project_slug != '' THEN excluded.project_slug ELSE project_slug END,
        edit_count=edit_count+excluded.edit_count,
        error_count=error_count+excluded.error_count,
        last_error=CASE WHEN excluded.last_error != '' THEN excluded.last_error ELSE last_error END,
        last_touched=excluded.last_touched
    `).run(fp, String(projectSlug || ''), Number(editDelta) || 0, Number(errorDelta) || 0, errTxt, nowIso());
    return { filePath: fp };
  }, customFile);
}

function setResearchCache({ cacheKey, source = 'web', query = '', summary = '', ttlHours = 24 }, customFile = null) {
  if (!cacheKey) return { ok: false, skipped: true };
  const key = String(cacheKey).slice(0, 200);
  const now = nowIso();
  const expiresAt = new Date(Date.now() + (Number(ttlHours) || 24) * 3600 * 1000).toISOString();
  return withDb((db) => {
    db.prepare(`
      INSERT INTO research_cache(cache_key, source, query, summary, hit_count, created_at, expires_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
      ON CONFLICT(cache_key) DO UPDATE SET
        source=excluded.source, query=excluded.query, summary=excluded.summary,
        created_at=excluded.created_at, expires_at=excluded.expires_at
    `).run(key, String(source || 'web').slice(0, 40), redact(query).slice(0, 260), redact(summary).slice(0, 2500), now, expiresAt);
    return { cacheKey: key, expiresAt };
  }, customFile);
}

function getResearchCache(cacheKey, customFile = null) {
  if (!cacheKey) return { hit: false, row: null };
  const key = String(cacheKey).slice(0, 200);
  const res = withDb((db) => {
    const row = db.prepare('SELECT cache_key, source, query, summary, hit_count, created_at, expires_at FROM research_cache WHERE cache_key=? AND expires_at > ?').get(key, nowIso());
    if (!row) return { hit: false, row: null };
    db.prepare('UPDATE research_cache SET hit_count = hit_count + 1 WHERE cache_key=?').run(key);
    row.hit_count = (Number(row.hit_count) || 0) + 1;
    return { hit: true, row };
  }, customFile);
  return res.ok ? { hit: res.hit, row: res.row } : { hit: false, row: null };
}

function logResearch({ id, projectSlug = 'global', topic, kind = 'general', sources = '', summary = '', decisions = '', artifactPath = '' }, customFile = null) {
  if (!topic) return { ok: false, skipped: true, reason: 'missing-topic' };
  const rid = id || `RES-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
  const slug = String(projectSlug || 'global');
  const cleanTopic = redact(topic).slice(0, 180);
  const cleanKind = String(kind || 'general').slice(0, 40);
  const cleanSources = redact(sources).slice(0, 260);
  const cleanSum = redact(summary).slice(0, 2200);
  const cleanDec = redact(decisions).slice(0, 600);
  const cleanArt = redact(artifactPath).slice(0, 260);
  return withDb((db) => {
    db.prepare(`
      INSERT INTO research_logs(id, project_slug, topic, kind, sources, summary, decisions, artifact_path, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        project_slug=excluded.project_slug, topic=excluded.topic, kind=excluded.kind,
        sources=excluded.sources, summary=excluded.summary, decisions=excluded.decisions,
        artifact_path=CASE WHEN excluded.artifact_path != '' THEN excluded.artifact_path ELSE artifact_path END
    `).run(String(rid), slug, cleanTopic, cleanKind, cleanSources, cleanSum, cleanDec, cleanArt, nowIso());
    db.prepare('DELETE FROM research_fts WHERE id=?').run(String(rid));
    db.prepare('INSERT INTO research_fts(id, project_slug, topic, kind, sources, summary, decisions) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      String(rid), slug, cleanTopic, cleanKind, cleanSources, cleanSum, cleanDec
    );
    return { id: rid };
  }, customFile);
}

module.exports = {
  logLesson,
  logDirective,
  logApproval,
  logHandoff,
  logEvent,
  logSummary,
  logProjectInstruction,
  logProjectProfile,
  logAdr,
  logSkillUsage,
  logErrorFingerprint,
  logCheckpoint,
  logSkillIncident,
  closeSkillIncident,
  logTokenSnapshot,
  logVerificationRun,
  logFileHotspot,
  setResearchCache,
  getResearchCache,
  logResearch,
};
