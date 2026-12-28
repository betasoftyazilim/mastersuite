'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test } = require('node:test');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-brain-test-'));
const fakeHome = path.join(tmpBase, 'home');
const fakeProj = path.join(tmpBase, 'project');
fs.mkdirSync(fakeHome, { recursive: true });
fs.mkdirSync(fakeProj, { recursive: true });
process.env.MASTER_SUITE_HOME = fakeHome;

const brain = require('../lib/brain');
const learnTools = require('../mcp/learn_tools').tools;
const O = require('../lib/orchestration');
const gapTool = require('../brain_gap');
const hygiene = require('../memory_hygiene');
const report = require('../memory_report');
const commandBrain = require('../brain_command');

const toolByName = (name) => learnTools.find((t) => t.name === name);

test.after(() => {
  try { fs.rmSync(tmpBase, { recursive: true, force: true }); } catch { /* ignore */ }
});

test('Engine 3: multi-session promotion gate blocks single-session auto-promote', async () => {
  const rec = toolByName('record_lesson');
  await rec.handler({
    category: 'php',
    symptom: 'Oturum kapandiktan sonra header misafir gosteriyor',
    root_cause: 'session_write_close sonrasi status NONE donuyor',
    fix: 'Headerda $_SESSION user_id kontrol et',
    scope: 'global',
    session_id: 's1',
  });
  await rec.handler({
    category: 'php',
    symptom: 'Oturum kapandiktan sonra header misafir gosteriyor',
    root_cause: 'session_write_close sonrasi status NONE donuyor',
    fix: 'Headerda $_SESSION user_id kontrol et',
    scope: 'global',
    session_id: 's1', // same session!
  });
  const list1 = brain.loadLessons('global', null, { noSeed: true });
  const target1 = list1.find((l) => l.symptom.includes('header misafir'));
  assert.ok(target1);
  assert.strictEqual(target1.hits, 2);
  assert.strictEqual(brain.shouldPromote(target1), false, 'tek oturumda terfi olmamali');

  // Now verify in a SECOND distinct session
  await rec.handler({
    category: 'php',
    symptom: 'Oturum kapandiktan sonra header misafir gosteriyor',
    root_cause: 'session_write_close sonrasi status NONE donuyor',
    fix: 'Headerda $_SESSION user_id kontrol et',
    scope: 'global',
    session_id: 's2',
  });
  const list2 = brain.loadLessons('global', null, { noSeed: true });
  const target2 = list2.find((l) => l.symptom.includes('header misafir'));
  assert.strictEqual(brain.shouldPromote(target2), true, '2 ayri oturumda terfi olmali');
  const promotedMd = fs.readFileSync(path.join(fakeHome, 'promoted_rules.md'), 'utf8');
  assert.ok(promotedMd.includes('header misafir'));
});

test('Engine 3: Jaccard dedup merges near-duplicate symptoms and respects domain aliases', async () => {
  const rec = toolByName('record_lesson');
  await rec.handler({
    category: 'wordpress-php8',
    symptom: 'WordPress PHP 8 eklenti undefined array key uyarisi veriyor',
    root_cause: 'Bos POST anahtari dogrudan okunuyor',
    fix: 'Null coalescing ?? kullan',
    scope: 'project',
    project_dir: fakeProj,
    session_id: 's1',
  });
  const beforeCount = brain.loadLessons('project', fakeProj).length;
  await rec.handler({
    category: 'wordpress-php8',
    symptom: 'WordPress PHP 8 eklenti undefined array key uyarisi cikartiyor',
    root_cause: 'Bos POST anahtari dogrudan okunuyor',
    fix: 'Null coalescing ?? kullan',
    scope: 'project',
    project_dir: fakeProj,
    session_id: 's2',
  });
  const afterList = brain.loadLessons('project', fakeProj);
  assert.strictEqual(afterList.length, beforeCount, 'yakin kopya yeni kayit acmamali');

  const picked = brain.selectLessonsForContext({
    domain: 'php',
    query: 'wordpress php',
    projectDir: fakeProj,
    limit: 3,
    noSeed: true,
  });
  assert.ok(picked.some((x) => x.lesson.category === 'wordpress-php8'), 'php alias wordpress-php8 bulmali');
});

test('Engine 2/3: cache-stable id tiebreaker ordering and downvote/archive lifecycle', async () => {
  const rec = toolByName('record_lesson');
  const cb = toolByName('command_brain');
  const recall = toolByName('recall_lessons');

  await rec.handler({ category: 'rust', symptom: 'Cargo borrow checker hata alpha', root_cause: 'mutable ref', fix: 'clone veya scope', scope: 'project', project_dir: fakeProj, session_id: 's1' });
  await rec.handler({ category: 'rust', symptom: 'Cargo borrow checker hata beta', root_cause: 'lifetime', fix: 'explicit lifetime', scope: 'project', project_dir: fakeProj, session_id: 's1' });

  const s1 = brain.selectLessonsForContext({ domain: 'rust', projectDir: fakeProj, limit: 3, noSeed: true }).map((x) => x.lesson.id);
  const s2 = brain.selectLessonsForContext({ domain: 'rust', projectDir: fakeProj, limit: 3, noSeed: true }).map((x) => x.lesson.id);
  assert.deepStrictEqual(s1, s2, 'siralama deterministik olmali');
  assert.deepStrictEqual(s1, [...s1].sort((a, b) => a.localeCompare(b)), 'id.localeCompare sirasinda olmali');

  const beta = brain.loadLessons('project', fakeProj).find((l) => l.symptom.includes('beta'));
  await cb.handler({ mode: 'downvote', id: beta.id, scope: 'project', project_dir: fakeProj, task: 'eski cozum' });
  await cb.handler({ mode: 'downvote', id: beta.id, scope: 'project', project_dir: fakeProj, task: 'tekrar yanlis' });

  const afterDown = await recall.handler({ query: 'beta', scope: 'project', project_dir: fakeProj });
  assert.ok(afterDown.content[0].text.includes('Eşleşen geçmiş ders yok'), '2 downvote sonrasi arsivlenip gizlenmeli');

  await cb.handler({ mode: 'archive', id: beta.id, archived: false, scope: 'project', project_dir: fakeProj });
  const restored = brain.loadLessons('project', fakeProj).find((l) => l.id === beta.id);
  assert.strictEqual(restored.archived, false, 'arsivden geri alinabilmeli');
});

test('Engine 4: brain_gap checks local skills first and queues without duplicating', () => {
  const covered = gapTool.checkGap('php security');
  assert.ok(covered.matches.length > 0);
  const qFile = path.join(tmpBase, 'feedback-queue.md');
  const first = gapTool.appendQueueEntry({ topic: 'Quantum Cobol Debugger', evidence: 'no skill match', target: 'skills/code/', sources: 'context7', queueFile: qFile });
  const dup = gapTool.appendQueueEntry({ topic: 'Quantum Cobol Debugger', evidence: 'repeat', target: 'skills/code/', sources: 'context7', queueFile: qFile });
  assert.strictEqual(first.added, true);
  assert.strictEqual(dup.added, false);
  assert.strictEqual(report.countOpenGaps(qFile), 1);
});

test('Engine 5: memory_hygiene detects stale/duplicate/conflict safely (dry-run vs apply)', () => {
  const hygProj = path.join(tmpBase, 'hyg-proj');
  fs.mkdirSync(hygProj, { recursive: true });
  const oldDate = new Date(Date.now() - 120 * 24 * 3600 * 1000).toISOString();
  brain.saveLessons([
    { id: 'st-1', category: 'sql', symptom: 'Yavas sorgu index eksik', root_cause: 'full scan', fix: 'CREATE INDEX idx_a', hits: 1, sessions: ['s1'], downvotes: 0, archived: false, updated_at: oldDate },
    { id: 'cf-1', category: 'css', symptom: 'Header mobilde tasma yapiyor ve kayiyor', root_cause: 'fixed width', fix: 'max-width 100% ve flex-wrap kullan', hits: 2, sessions: ['s1', 's2'], downvotes: 0, archived: false },
    { id: 'cf-2', category: 'css', symptom: 'Header mobilde tasma yapiyor ve kayiyor', root_cause: 'overflow', fix: 'position absolute margin-left -50px ver', hits: 1, sessions: ['s1'], downvotes: 0, archived: false },
  ], 'project', hygProj);

  const dry = hygiene.runHygiene({ scope: 'project', projectDir: hygProj, apply: false });
  assert.strictEqual(dry.results[0].stale.length, 1);
  assert.strictEqual(dry.results[0].conflicts.length, 1, 'farkli cozum celiski olarak isaretlenmeli');
  assert.strictEqual(dry.results[0].archivedCount, 0, 'dry-run arsivlememeli');

  const applied = hygiene.runHygiene({ scope: 'project', projectDir: hygProj, apply: true });
  assert.strictEqual(applied.results[0].archivedCount, 1, 'yalniz bayat kayit arsivlenmeli, celiski elle incelenmek uzere korunmali');
  const post = brain.loadLessons('project', hygProj);
  assert.strictEqual(post.find((l) => l.id === 'st-1').archived, true);
  assert.strictEqual(post.find((l) => l.id === 'cf-2').archived, false);
});

test('Engine 6: memory_report export and safe merge import', () => {
  const exportFile = path.join(tmpBase, 'backup.json');
  const exp = report.exportLessons(exportFile, 'global');
  assert.ok(exp.count >= 1);

  const importProj = path.join(tmpBase, 'import-proj');
  const imp = report.importLessons(exportFile, 'project', importProj);
  assert.strictEqual(imp.added, exp.count);
  const impAgain = report.importLessons(exportFile, 'project', importProj);
  assert.strictEqual(impAgain.added, 0);
  assert.strictEqual(impAgain.merged, exp.count);
});

test('Command Brain: evolves from user directives and coordinates 6 engines', async () => {
  const cbTool = toolByName('command_brain');
  await cbTool.handler({ mode: 'directive', task: 'HTML sayfalarinda asla inline style kullanma', category: 'html', scope: 'global' });
  await cbTool.handler({ mode: 'directive', task: 'HTML sayfalarinda asla inline style kullanma', category: 'html', scope: 'global' });
  const listed = await cbTool.handler({ mode: 'directives', project_dir: fakeProj });
  assert.ok(listed.content[0].text.includes('inline style'));
  assert.ok(listed.content[0].text.includes('w=2'), 'tekrarlayan direktif pekistirilmeli');

  const card = O.route({ task: 'index.html tasarimini duzenle', paths: ['index.html'], project: fakeProj });
  assert.ok(Array.isArray(card.directives) && card.directives.length >= 1, 'route_task direktifi icermeli');
  const rendered = O.renderCard(card);
  assert.ok(rendered.includes('Directive'), 'kart metninde direktif gorunmeli');

  const dec1 = commandBrain.decide({ task: 'src/login.php oturum hatasını düzelt', paths: ['src/login.php'], projectDir: fakeProj });
  assert.strictEqual(dec1.decision, 'execute');
  assert.ok(dec1.lessons.length >= 1, 'komuta beyni php dersini getirmeli');

  const decGap = commandBrain.decide({ task: 'quantum cobol teleportation flux', projectDir: fakeProj });
  assert.strictEqual(decGap.decision, 'evolve-skill', 'eslesmeyen gorevde evolve-skill karari vermeli');

  const p = commandBrain.pulse(fakeProj);
  assert.strictEqual(p.engine, 'command-brain-pulse');
  assert.ok(p.directives.global >= 1);
  assert.ok(Array.isArray(p.recommendations) && p.recommendations.length >= 1);

  // Full 0 -> 6 pipeline execution test (M0 Token Gate -> M1..M6)
  const pipe = commandBrain.runPipeline({ task: 'src/login.php oturum hatasını düzelt', paths: ['src/login.php'], projectDir: fakeProj, contextPct: 42 });
  assert.strictEqual(pipe.pipeline, '0->6');
  assert.strictEqual(pipe.stages.length, 7, 'M0 dahil 7 motor asamasi calismali');
  assert.deepStrictEqual(pipe.stages.map((s) => s.motor), [0, 1, 2, 3, 4, 5, 6]);
  assert.strictEqual(pipe.decision, 'execute');
  assert.strictEqual(pipe.tokenBudget.mode, 'normal');

  // M0 Fast-path test (tiny task, low complexity, <60%)
  const fast = commandBrain.evaluateTokenBudget({ task: 'kısa not', paths: [], complexity: { score: 1 }, contextPct: 25 });
  assert.strictEqual(fast.mode, 'fast-path');
  assert.strictEqual(fast.tier, 'lean');

  // M0 Token Brake test (>=75%)
  const brake = commandBrain.runPipeline({ task: 'src/login.php oturum hatasını düzelt', paths: ['src/login.php'], projectDir: fakeProj, contextPct: 78 });
  assert.strictEqual(brake.tokenBudget.mode, 'brake');
  assert.strictEqual(brake.tokenBudget.handoff, true);
  assert.strictEqual(brake.tokenBudget.lessonLimit, 1);
  assert.ok(brake.lessons.length <= 1, 'fren modunda en fazla 1 ders donmeli');
  assert.strictEqual(brake.stages.find((s) => s.motor === 5).status, 'idle', 'fren modunda M5 atlanmali');

  // M0 Lean mode test (60-74%)
  const lean = commandBrain.evaluateTokenBudget({ task: 'index.html duzelt', paths: ['index.html'], contextPct: 65 });
  assert.strictEqual(lean.mode, 'lean');
  assert.strictEqual(lean.lessonLimit, 2);

  // Scope-drift detection test
  const drift = commandBrain.runPipeline({ task: 'İstek dışı işçilik: tasarımı değiştirme, sadece metni düzelt', projectDir: fakeProj, contextPct: 30 });
  assert.strictEqual(drift.decision, 'correct-scope');
  assert.strictEqual(drift.brainApproval.approved, true);

  // M2/H7 Architecture Gate: skipped when no config, blocked on forbidden edge
  const noArchProj = path.join(tmpBase, 'no-arch');
  fs.mkdirSync(noArchProj, { recursive: true });
  const skipArch = commandBrain.runPipeline({ task: 'Yeni backend ve html ozelligi ekle', paths: ['src/a.php', 'src/b.html'], projectDir: noArchProj, contextPct: 30 });
  assert.strictEqual(skipArch.architecture.status, 'skipped');

  const badArchProj = path.join(tmpBase, 'bad-arch');
  fs.mkdirSync(path.join(badArchProj, 'src', 'api'), { recursive: true });
  fs.mkdirSync(path.join(badArchProj, 'src', 'data'), { recursive: true });
  fs.writeFileSync(path.join(badArchProj, '.master-suite-architecture.json'), JSON.stringify({
    layers: [{ id: 'api', paths: ['src/api/**'] }, { id: 'data', paths: ['src/data/**'] }],
    forbidden: [{ from: 'api', to: 'data', message: 'API directly imports data layer' }],
  }), 'utf8');
  fs.writeFileSync(path.join(badArchProj, 'src', 'api', 'ctrl.js'), 'const d = ' + 'req' + "uire('../data/repo'); module.exports = d;\n", 'utf8');
  fs.writeFileSync(path.join(badArchProj, 'src', 'data', 'repo.js'), 'module.exports = {};\n', 'utf8');
  const blockedArch = commandBrain.runPipeline({ task: 'Yeni refactor yap', paths: ['src/api/ctrl.js'], projectDir: badArchProj, contextPct: 30 });
  assert.strictEqual(blockedArch.architecture.status, 'blocked');
  assert.strictEqual(blockedArch.decision, 'blocked-architecture');

  // Secret block short-circuit at Motor 2
  const blocked = commandBrain.runPipeline({ task: 'config.php icine ghp_' + 'A'.repeat(36) + ' yaz', projectDir: fakeProj, contextPct: 30 });
  assert.strictEqual(blocked.decision, 'blocked-secret');
  assert.strictEqual(blocked.stages.length, 3, 'sir yakalaninca M0->M1->M2 seviyesinde durmali');

  // MCP command_brain wrapper verification
  assert.ok(cbTool, 'command_brain MCP araci kayitli olmali');
  const cbRun = await cbTool.handler({ mode: 'run', task: 'src/login.php oturum hatasını düzelt', paths: ['src/login.php'], project_dir: fakeProj });
  assert.ok(cbRun.content[0].text.includes('COMMAND_BRAIN [0->6]'));
  assert.ok(cbRun.content[0].text.includes('[M0 Min-Token Kapısı]'));
  assert.ok(cbRun.content[0].text.includes('[M6 Ölçüm & Taşıma]'));
  const cbDir = await cbTool.handler({ mode: 'directive', task: 'Tum API yanitlarinda charset=utf-8 zorunlu', category: 'backend', scope: 'global' });
  assert.ok(cbDir.content[0].text.includes('Direktif alındı'));

  // Command Brain self-approval gate tests
  const qFile = path.join(tmpBase, 'cb-queue.md');
  const okApp = commandBrain.evaluateDevelopmentApproval({
    topic: 'Yeni GraphQL cache denetim skill',
    evidence: 'M4 local gap ve tekrarlayan 2 sorgu hatasi',
    target: 'skills/code/backend/',
    queueFile: qFile,
    autoQueue: true,
  });
  assert.strictEqual(okApp.approved, true);
  assert.strictEqual(okApp.status, 'brain-approved');
  assert.ok(fs.existsSync(path.join(fakeHome, 'brain-approvals.jsonl')));
  assert.strictEqual(report.countOpenGaps(qFile), 1);

  const badTree = commandBrain.evaluateDevelopmentApproval({ topic: 'Kok dizine dosya ekle', evidence: 'deneme', target: '../outside/evil.md' });
  assert.strictEqual(badTree.approved, false);
  assert.strictEqual(badTree.status, 'rejected-tree');

  const badSec = commandBrain.evaluateDevelopmentApproval({ topic: 'ghp_' + 'B'.repeat(36), evidence: 'secret', target: 'skills/code/' });
  assert.strictEqual(badSec.approved, false);
  assert.strictEqual(badSec.status, 'rejected-secret');

  // E4 brain_evolve closure gate: refuses to close if verification fails, closes when passing
  const evolve = require('../brain_evolve');
  const evQueue = path.join(tmpBase, 'ev-queue.md');
  const queued = gapTool.appendQueueEntry({ topic: 'Sample Evolution Gap', evidence: 'test', target: 'skills/code/', sources: 'test', queueFile: evQueue });
  const refused = evolve.closeQueueItem(queued.id, {
    queueFile: evQueue,
    checks: [{ id: 'fail-check', args: [path.join(tmpBase, 'nonexistent.js')] }],
  });
  // missing check is SKIPPED, so use a real failing inline check via a temp script
  const failScript = path.join(tmpBase, 'fail.js');
  const passScript = path.join(tmpBase, 'pass.js');
  fs.writeFileSync(failScript, 'process.exit(1);\n', 'utf8');
  fs.writeFileSync(passScript, 'process.exit(0);\n', 'utf8');
  const refusedReal = evolve.closeQueueItem(queued.id, { queueFile: evQueue, checks: [{ id: 'fail', args: [failScript] }] });
  assert.strictEqual(refusedReal.closed, false);
  assert.strictEqual(refusedReal.reason, 'verification-failed');
  assert.ok(refused.gate);

  const closedOk = evolve.closeQueueItem(queued.id, { queueFile: evQueue, checks: [{ id: 'pass', args: [passScript] }] });
  assert.strictEqual(closedOk.closed, true);
  assert.strictEqual(report.countOpenGaps(evQueue), 0);

  // M6 HTML report generation: Semantic HTML5, zero inline CSS/JS/SVG
  const htmlOut = path.join(tmpBase, 'report.html');
  const hRes = report.writeHtmlReport(htmlOut, fakeProj);
  assert.ok(fs.existsSync(hRes.html) && fs.existsSync(hRes.css));
  const htmlBody = fs.readFileSync(hRes.html, 'utf8');
  assert.ok(htmlBody.includes('<html lang="tr">') && htmlBody.includes('<main>'));
  assert.ok(!/style=|onclick=|<script|<svg/i.test(htmlBody), 'HTML raporda inline CSS/JS/SVG olmamali');
});

test('Brain Handoff: opens fresh context instead of compaction with O_EXCL lock and safe fallback', async () => {
  const http = require('http');
  const { spawnSync } = require('child_process');
  const handoff = require('../brain_handoff');
  const cbTool = toolByName('command_brain');

  // M0 threshold checks: 60-74% enables handoff, >=75% marks urgentHandoff
  const lean60 = commandBrain.evaluateTokenBudget({ task: 'index.html', paths: ['index.html'], contextPct: 62 });
  assert.strictEqual(lean60.handoff, true);
  assert.strictEqual(lean60.autoHandoff, true);
  assert.strictEqual(lean60.urgentHandoff, false);
  assert.ok(lean60.handoffAction.includes('brain_handoff.js'));

  const brake76 = commandBrain.evaluateTokenBudget({ task: 'index.html', paths: ['index.html'], contextPct: 76 });
  assert.strictEqual(brake76.handoff, true);
  assert.strictEqual(brake76.urgentHandoff, true);

  // Dry-run writes compact note without calling API
  const hProj = path.join(tmpBase, 'handoff-proj');
  fs.mkdirSync(hProj, { recursive: true });
  const dry = await handoff.runHandoff({
    projectDir: hProj,
    transcriptPath: null,
    contextPct: 64,
    nextStep: 'Login dogrulama adimina devam et',
    apply: false,
  });
  assert.strictEqual(dry.status, 'dry-run');
  assert.ok(fs.existsSync(dry.notePath));
  assert.ok(dry.payloadPreview.noteChars <= handoff.MAX_NOTE_CHARS);

  // Missing API returns graceful no-api fallback (must NEVER hit live ANTIGRAVITY_LS_ADDRESS)
  const noApi = await handoff.runHandoff({
    projectDir: hProj,
    transcriptPath: null,
    apply: true,
    apiUrl: '',
    csrfToken: '',
  });
  assert.strictEqual(noApi.status, 'no-api', 'bos apiUrl canli APIye dusmemeli');
  const savedAddr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const savedCsrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
  delete process.env.ANTIGRAVITY_LS_ADDRESS;
  delete process.env.ANTIGRAVITY_CSRF_TOKEN;
  const noApiReal = await handoff.runHandoff({ projectDir: hProj, transcriptPath: null, apply: true });
  assert.strictEqual(noApiReal.status, 'no-api');
  if (savedAddr) process.env.ANTIGRAVITY_LS_ADDRESS = savedAddr;
  if (savedCsrf) process.env.ANTIGRAVITY_CSRF_TOKEN = savedCsrf;

  // Real local mock HTTP server verifying Antigravity ConversationService/CreateConversation contract
  const received = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ url: req.url, headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ conversation: { id: `conv-mock-${received.length}` } }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const mockAddr = `127.0.0.1:${port}`;
  const mockCsrf = 'mock-csrf-secret-value';

  try {
    const opened = await handoff.runHandoff({
      projectDir: hProj,
      transcriptPath: null,
      contextPct: 68,
      title: 'Test Yeni Baglam',
      nextStep: 'Test adimina devam et',
      apply: true,
      apiUrl: mockAddr,
      csrfToken: mockCsrf,
      projectId: 'proj-test-1',
      lockKey: 'conv-lock-1',
    });
    assert.strictEqual(opened.status, 'opened');
    assert.strictEqual(opened.conversationId, 'conv-mock-1');
    assert.strictEqual(opened.grouped, true);
    assert.ok(opened.conversationGroupId.startsWith('master-suite-handoff-'));
    assert.strictEqual(received[0].url, '/product.v1.ConversationService/CreateConversation');
    assert.strictEqual(received[0].headers['connect-protocol-version'], '1');
    assert.strictEqual(received[0].headers['x-antigravity-csrf-token'], mockCsrf);
    assert.strictEqual(received[0].body.projectId, 'proj-test-1');
    assert.ok(received[0].body.tags.includes('auto-handoff'));
    assert.ok(received[0].body.prompt[0].text.includes('son-ozet.md'));
    assert.strictEqual(received[1].url, '/product.v1.ConversationService/UpdateConversation');
    assert.strictEqual(received[1].body.annotations.conversationGroupId, opened.conversationGroupId);

    // M0 hybrid sub-context policy checks
    const tiny = commandBrain.evaluateTokenBudget({ task: 'not', paths: [], complexity: { score: 1 }, contextPct: 20 });
    assert.strictEqual(tiny.preferSubcontext, false);
    const heavy = commandBrain.evaluateTokenBudget({ task: 'buyuk tarama', paths: ['a.js', 'b.js', 'c.js', 'd.js'], complexity: { score: 7 }, contextPct: 30 });
    assert.strictEqual(heavy.preferSubcontext, true);
    assert.ok(heavy.subcontextHint.includes('invoke_subagent'));

    // Audit log must never leak CSRF token
    const auditText = fs.readFileSync(path.join(fakeHome, 'handoffs.jsonl'), 'utf8');
    assert.ok(!auditText.includes(mockCsrf), 'handoffs.jsonl CSRF token sizdirmamali');

    // Second call with same lockKey is blocked to prevent duplicate tabs
    const countBeforeLock = received.length;
    const dup = await handoff.runHandoff({
      projectDir: hProj,
      transcriptPath: null,
      apply: true,
      apiUrl: mockAddr,
      csrfToken: mockCsrf,
      lockKey: 'conv-lock-1',
    });
    assert.strictEqual(dup.status, 'already-handed-off');
    assert.strictEqual(received.length, countBeforeLock);

    // hook.js pre-compact triggers automatic fresh-context handoff via mock server (async spawn so mock server loop is free!)
    const { spawn } = require('child_process');
    const hookScript = path.join(__dirname, '..', 'hook.js');
    const hookOut = await new Promise((resolve) => {
      const child = spawn(process.execPath, [hookScript, 'pre-compact'], {
        env: { ...process.env, MASTER_SUITE_HOME: fakeHome, ANTIGRAVITY_LS_ADDRESS: mockAddr, ANTIGRAVITY_CSRF_TOKEN: mockCsrf, ANTIGRAVITY_PROJECT_ID: 'proj-hook', MASTER_SUITE_AUTO_HANDOFF: '1' },
      });
      let stdout = '';
      child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
      child.on('close', (status) => resolve({ status, stdout }));
      child.stdin.end(JSON.stringify({ cwd: hProj, session_id: 'hook-pc-1' }));
    });
    assert.strictEqual(hookOut.status, 0);
    assert.ok(received.filter((c) => c.url.endsWith('/CreateConversation')).length === 2, 'pre-compact otomatik yeni baglam acmali');
    assert.ok(hookOut.stdout.includes('yeni bağlam') || hookOut.stdout.includes('conv-mock-'));

    // MASTER_SUITE_AUTO_HANDOFF=0 disables automatic creation
    const countBeforeOff = received.length;
    const hookDisabled = await new Promise((resolve) => {
      const child = spawn(process.execPath, [hookScript, 'pre-compact'], {
        env: { ...process.env, MASTER_SUITE_HOME: fakeHome, ANTIGRAVITY_LS_ADDRESS: mockAddr, ANTIGRAVITY_CSRF_TOKEN: mockCsrf, MASTER_SUITE_AUTO_HANDOFF: '0' },
      });
      child.on('close', (status) => resolve({ status }));
      child.stdin.end(JSON.stringify({ cwd: hProj, session_id: 'hook-pc-2' }));
    });
    assert.strictEqual(hookDisabled.status, 0);
    assert.strictEqual(received.length, countBeforeOff, 'AUTO_HANDOFF=0 iken yeni sekme acilmamali');

    // MCP command_brain mode=handoff (archived=true -> safe dry-run)
    const mcpDry = await cbTool.handler({ mode: 'handoff', task: 'MCP handoff testi', project_dir: hProj, archived: true });
    assert.ok(mcpDry.content[0].text.includes('HANDOFF [dry-run]'));
  } finally {
    server.close();
  }
});

test('Brain Folder Tree & 10-Context Rollover: consolidates summaries, opens new context, protects unrelated chats', async () => {
  const http = require('http');
  const unifiedBrain = require('../brain');
  assert.strictEqual(unifiedBrain.id, 'command-brain');
  assert.deepStrictEqual(Object.keys(unifiedBrain.motors), ['m0', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6']);
  assert.strictEqual(typeof unifiedBrain.motors.m0.runRollover, 'function');
  assert.strictEqual(typeof unifiedBrain.motors.m4.runVerifyGate, 'function');
  assert.strictEqual(unifiedBrain.motors.m0.DEFAULT_MAX_CONTEXTS, 10);

  const rProj = path.join(tmpBase, 'rollover-proj');
  const msgDir = path.join(fakeHome, 'messages', 'rollover-proj');
  fs.mkdirSync(rProj, { recursive: true });
  fs.mkdirSync(msgDir, { recursive: true });
  fs.writeFileSync(path.join(msgDir, 'summary-2026-12-28-01-00.md'), '# Oturum\n## Son Kullanıcı İstekleri\n- Login token ghp_' + 'C'.repeat(36) + ' temizle\n## Son Dokunulan Dosyalar\n- src/login.php\n', 'utf8');

  const convs = [];
  for (let i = 1; i <= 10; i++) {
    convs.push({
      id: `auto-${i}`,
      metadata: { projectId: 'proj-r', tags: ['auto-handoff', 'master-suite'] },
      annotations: { title: `Devir ${i}` },
      state: { summary: `Oturum ${i}`, runState: 'RUN_STATE_IDLE' },
    });
  }
  // Unrelated user conversation and running conversation must NEVER be deleted
  convs.push({ id: 'user-private', metadata: { projectId: 'proj-r', tags: ['personal'] }, state: { runState: 'RUN_STATE_IDLE' } });
  convs.push({ id: 'auto-running', metadata: { projectId: 'proj-r', tags: ['auto-handoff', 'master-suite'] }, state: { runState: 'RUN_STATE_RUNNING' } });

  const calls = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      calls.push({ url: req.url, body });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url.endsWith('/ListConversations')) res.end(JSON.stringify({ conversations: convs }));
      else if (req.url.endsWith('/CreateConversation')) res.end(JSON.stringify({ conversation: { id: 'rollover-new-root' } }));
      else res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const mockAddr = `127.0.0.1:${server.address().port}`;

  try {
    // 1. Delete requested without confirmDelete -> creates summary + new context, halts permanent delete
    const awaiting = await unifiedBrain.motors.m0.runRollover({
      projectDir: rProj,
      apiUrl: mockAddr,
      csrfToken: 'tok-r',
      projectId: 'proj-r',
      maxContexts: 10,
      purgeMode: 'delete',
      confirmDelete: false,
      apply: true,
    });
    assert.strictEqual(awaiting.status, 'rolled-over-awaiting-delete-confirm');
    assert.strictEqual(awaiting.newConversationId, 'rollover-new-root');
    assert.strictEqual(awaiting.purgedCount, 0);
    assert.ok(fs.existsSync(awaiting.masterSummaryPath));
    const masterMd = fs.readFileSync(awaiting.masterSummaryPath, 'utf8');
    assert.ok(!masterMd.includes('ghp_'), 'master-ozet.md sir sizdirmamali');
    assert.ok(masterMd.includes('[GİZLENDİ]'));
    assert.strictEqual(calls.filter((c) => c.url.endsWith('/DeleteConversation')).length, 0);

    // 2. Delete WITH confirmDelete=true -> deletes ONLY 10 auto-handoff idle contexts (not user-private, not running, not new root)
    calls.length = 0;
    const deleted = await unifiedBrain.motors.m0.runRollover({
      projectDir: rProj,
      apiUrl: mockAddr,
      csrfToken: 'tok-r',
      projectId: 'proj-r',
      maxContexts: 10,
      purgeMode: 'delete',
      confirmDelete: true,
      apply: true,
    });
    assert.strictEqual(deleted.status, 'rolled-over');
    assert.strictEqual(deleted.purgedCount, 10);
    assert.strictEqual(deleted.summariesRemoved, 1);
    assert.strictEqual(deleted.grouped, true);
    assert.ok(deleted.backupJson && fs.existsSync(deleted.backupJson));
    assert.ok(deleted.backupMd && fs.existsSync(deleted.backupMd));
    assert.ok(!fs.readFileSync(deleted.backupJson, 'utf8').includes('tok-r'), 'yedek CSRF sizdirmamali');
    assert.ok(calls.some((c) => c.url.endsWith('/UpdateConversation') && c.body.annotations && c.body.annotations.conversationGroupId === deleted.conversationGroupId));
    const delIds = calls.filter((c) => c.url.endsWith('/DeleteConversation')).map((c) => c.body.conversationId);
    assert.strictEqual(delIds.length, 10);
    assert.ok(!delIds.includes('user-private'));
    assert.ok(!delIds.includes('auto-running'));
    assert.ok(!delIds.includes('rollover-new-root'));

    // 3. Archive default mode
    calls.length = 0;
    const archived = await unifiedBrain.motors.m0.runRollover({
      projectDir: rProj,
      apiUrl: mockAddr,
      csrfToken: 'tok-r',
      projectId: 'proj-r',
      maxContexts: 10,
      apply: true,
    });
    assert.strictEqual(archived.status, 'rolled-over');
    assert.strictEqual(archived.purgeMode, 'archive');
    assert.strictEqual(archived.grouped, true);
    assert.strictEqual(calls.filter((c) => c.url.endsWith('/UpdateConversation') && c.body.annotations && c.body.annotations.archived === true).length, 10);
    assert.strictEqual(calls.filter((c) => c.url.endsWith('/UpdateConversation') && c.body.annotations && c.body.annotations.conversationGroupId === archived.conversationGroupId).length, 1);
  } finally {
    server.close();
  }
});

test('Phase-0 Project-Start Gate: asks discovery doc before code, asks start after doc, avoids false positives', () => {
  const projNew = path.join(tmpBase, 'rehber-proj');
  fs.mkdirSync(projNew, { recursive: true });

  // 1. "ben rehber yazılımı projesine başlayacağım" without docs/arge.md -> ask-discovery
  const step1 = commandBrain.runPipeline({ task: 'ben rehber yazılımı projesine başlayacağım', projectDir: projNew, contextPct: 20 });
  assert.strictEqual(step1.decision, 'ask-discovery');
  assert.strictEqual(step1.projectDiscovery.status, 'ask-discovery');
  assert.ok(step1.nextActions.some((a) => a.includes('docs/arge.md')));

  // 2. docs/arge.md written, not yet confirmed -> await-project-start
  fs.mkdirSync(path.join(projNew, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(projNew, 'docs', 'arge.md'), '# Rehber Yazılımı AR-GE\n', 'utf8');
  const step2 = commandBrain.runPipeline({ task: 'rehber yazılımı projesi', projectDir: projNew, contextPct: 20 });
  assert.strictEqual(step2.decision, 'await-project-start');
  assert.strictEqual(step2.projectDiscovery.status, 'await-project-start');
  assert.ok(step2.nextActions.some((a) => a.includes('Projeye başlayayım mı')));

  // 3. Owner says "evet projeye başla" with docs/arge.md ready -> execute
  const step3 = commandBrain.runPipeline({ task: 'evet rehber yazılımı projesine başla', projectDir: projNew, contextPct: 20 });
  assert.strictEqual(step3.projectDiscovery.status, 'confirmed');
  assert.notStrictEqual(step3.decision, 'ask-discovery');
  assert.notStrictEqual(step3.decision, 'await-project-start');

  // 4. False-positive guards: small bug fix & context question mentioning "proje"
  const smallFix = commandBrain.runPipeline({ task: 'bu projedeki login.php hatasını düzelt', paths: ['src/login.php'], projectDir: projNew, contextPct: 20 });
  assert.strictEqual(smallFix.projectDiscovery.triggered, false);
  const ctxMsg = commandBrain.runPipeline({ task: 'bu projede 10 bağlam oldu', projectDir: projNew, contextPct: 20 });
  assert.strictEqual(ctxMsg.projectDiscovery.triggered, false);
});

test('Full Autonomous Brain (Gaps 1-8): M1 intent, bootstrap, dispatch, budget, rollback, PII guard, conflict resolver, ROI & live feed', async () => {
  const unified = require('../brain');
  const outFilter = require('../lib/output-filter');
  const rec = toolByName('record_lesson');

  // Gap 1: M1 natively routes Turkish project kickoff to plan-project (no longer explain/low!)
  const routed = O.route({ task: 'ben rehber yazılımı projesine başlayacağım' });
  assert.strictEqual(routed.intent.id, 'plan-project');
  assert.strictEqual(routed.lead.id, 'project-manager');

  // Gap 3: project_bootstrap creates 6-section docs/arge.md + proje_profili.json + adr/ without overwriting
  const bootDir = path.join(tmpBase, 'boot-rehber');
  const boot1 = unified.motors.m4.bootstrapProject({ projectDir: bootDir, name: 'Rehber Yazılımı', domains: ['php', 'html'] });
  assert.strictEqual(boot1.status, 'bootstrapped');
  assert.ok(fs.existsSync(boot1.argePath) && fs.existsSync(boot1.profilePath) && fs.existsSync(boot1.adrDir));
  const boot2 = unified.motors.m4.bootstrapProject({ projectDir: bootDir, name: 'Rehber Yazılımı' });
  assert.strictEqual(boot2.status, 'already-exists');

  // Gap 4 + 5: dispatch + M0 recommendedModel + outputBudgetChars + toolCalls proxy + applyBudget
  const disp = unified.dispatch({ task: 'src/app.php hatasını düzelt', paths: ['src/app.php'], projectDir: bootDir, contextPct: 78 });
  assert.strictEqual(disp.autonomous, true);
  assert.strictEqual(disp.outputBudgetChars, 2500);
  assert.strictEqual(disp.recommendedModel, 'flash');
  assert.ok(disp.verifyMatrix.some((v) => v.domain === 'php'));
  const budgeted = outFilter.applyBudget('x'.repeat(5000), 1000);
  assert.strictEqual(budgeted.truncated, true);
  assert.ok(budgeted.outputChars <= 1060);

  // Gap 6: safe file snapshot checkpoint + rollback
  const sampleFile = path.join(tmpBase, 'chk-sample.txt');
  fs.writeFileSync(sampleFile, 'ORIGINAL_CONTENT', 'utf8');
  const chk = unified.motors.m2.createCheckpoint([sampleFile], 'unit');
  fs.writeFileSync(sampleFile, 'BROKEN_EDIT', 'utf8');
  const rest = unified.motors.m2.restoreCheckpoint(chk.id);
  assert.strictEqual(rest.restored, true);
  assert.strictEqual(fs.readFileSync(sampleFile, 'utf8'), 'ORIGINAL_CONTENT');

  // Gap 7a: global PII/private-IP/local-path leak guard redirects to project scope
  assert.ok(brain.findGlobalLeakRisk('192.168.1.50 sunucusunda hata').includes('private-ip'));
  const piiProj = path.join(tmpBase, 'pii-proj');
  fs.mkdirSync(piiProj, { recursive: true });
  const piiRes = await rec.handler({
    category: 'network',
    symptom: '192.168.1.50 baglanti hatasi',
    root_cause: 'yerel firewall',
    fix: 'port 443 ac',
    scope: 'global',
    project_dir: piiProj,
    session_id: 's1',
  });
  assert.ok(piiRes.content[0].text.includes('project'));

  // Gap 7b: one-command conflict resolver keeps A and archives B
  const cfProj = path.join(tmpBase, 'cf-proj');
  fs.mkdirSync(cfProj, { recursive: true });
  brain.saveLessons([
    { id: 'keep-a', category: 'css', symptom: 'kutu kayma', root_cause: 'flex', fix: 'flex-wrap', hits: 2, sessions: ['s1', 's2'], downvotes: 0, archived: false },
    { id: 'drop-b', category: 'css', symptom: 'kutu kayma', root_cause: 'float', fix: 'margin -50px', hits: 1, sessions: ['s1'], downvotes: 0, archived: false },
  ], 'project', cfProj);
  const resolved = unified.motors.m5.resolveConflict({ keepId: 'keep-a', archiveId: 'drop-b', scope: 'project', projectDir: cfProj, reason: 'flex daha guvenli' });
  assert.strictEqual(resolved.ok, true);
  const afterCf = brain.loadLessons('project', cfProj, { noSeed: true });
  assert.strictEqual(afterCf.find((l) => l.id === 'keep-a').archived, false);
  assert.strictEqual(afterCf.find((l) => l.id === 'drop-b').archived, true);

  // Gap 2 + 8: ROI report + live external schema-state.js feed
  const feedDir = path.join(tmpBase, 'schema-feed');
  const feed = unified.motors.m6.writeSchemaFeed(feedDir, bootDir);
  assert.ok(fs.existsSync(feed.filePath));
  const feedJs = fs.readFileSync(feed.filePath, 'utf8');
  assert.ok(feedJs.includes('window.BRAIN_LIVE_STATE ='));
  assert.strictEqual(feed.state.roi.source, 'measured-from-disk');
});

test('Skill Deficiency Detector: catches half-done complaints for existing skill upgrade without false positives on questions', () => {
  const unified = require('../brain');

  // 1. Real user complaint -> upgrade-skill targeting existing PHP skill
  const pipe = commandBrain.runPipeline({
    task: 'php login sayfasında CSRF kontrolünü atlamışsın, iş yarım kaldı',
    paths: ['src/login.php'],
    contextPct: 25,
  });
  assert.strictEqual(pipe.decision, 'upgrade-skill');
  assert.strictEqual(pipe.skillUpgrade.triggered, true);
  assert.ok(pipe.skillUpgrade.targetSkill.startsWith('skills/'));
  assert.strictEqual(pipe.skillUpgrade.approval.approved, true);
  assert.strictEqual(pipe.skillUpgrade.researchPlan.length, 5);

  // 2. Auto-queue writes upgrade entry cleanly without duplicating
  const qFile = path.join(tmpBase, 'upg-queue.md');
  const q1 = unified.motors.m4.buildUpgradePlan({
    message: 'html form etiketlerini eksik yapmışsın',
    paths: ['index.html'],
    queueFile: qFile,
    autoQueue: true,
  });
  assert.strictEqual(q1.triggered, true);
  assert.strictEqual(q1.approval.approved, true);
  assert.strictEqual(report.countOpenGaps(qFile), 1);

  // 3. False-positive guards on meta questions
  assert.strictEqual(unified.motors.m4.detectSkillDeficiency('skill eksik iş yaptığını tespit eden bir yapı var mı?').triggered, false);
  assert.strictEqual(unified.motors.m4.detectSkillDeficiency('eksik bir şey kaldı mı?').triggered, false);
  assert.strictEqual(unified.motors.m4.detectSkillDeficiency('yoksa yapılması lazım').triggered, false);

  // 4. Secret in complaint is blocked by CB3 before queuing
  const secPipe = commandBrain.runPipeline({
    task: 'eksik yapmışsın ghp_' + 'D'.repeat(36) + ' ekle',
    contextPct: 25,
  });
  assert.strictEqual(secPipe.decision, 'blocked-secret');
});

test('Project Priorities & Folder-Tree Discipline: enforces Design > Security > Extensible Folder Tree automatically', () => {
  const unified = require('../brain');

  // 1. Fixed priority order attached to pipeline result
  const p = commandBrain.runPipeline({ task: 'index.html tasarımı kontrol et', paths: ['index.html'], contextPct: 20 });
  assert.deepStrictEqual(p.priorities.map((x) => x.label), ['Tasarım', 'Güvenlik', 'Klasör Ağacı']);

  // 2. Flat themes/ pile triggers warning without needing user reminder
  const flatProj = path.join(tmpBase, 'flat-theme-proj');
  fs.mkdirSync(path.join(flatProj, 'themes'), { recursive: true });
  fs.writeFileSync(path.join(flatProj, 'themes', 'index.php'), '<?php\n', 'utf8');
  fs.writeFileSync(path.join(flatProj, 'themes', 'style.css'), 'body{}\n', 'utf8');
  fs.writeFileSync(path.join(flatProj, 'themes', 'app.js'), '// js\n', 'utf8');
  const flatRes = unified.motors.m2.checkFolderStructure(flatProj);
  assert.strictEqual(flatRes.status, 'warn');
  assert.ok(flatRes.warnings.some((w) => w.id === 'flat-theme-root'));
  const pipeWarn = commandBrain.runPipeline({ task: 'theme güncelle', projectDir: flatProj, contextPct: 20 });
  assert.ok(pipeWarn.nextActions.some((a) => a.includes('KLASÖR AĞACI')));

  // 3. Clean nested themes/modern/{layouts,partials,assets/{css,js}} passes
  const cleanProj = path.join(tmpBase, 'clean-theme-proj');
  fs.mkdirSync(path.join(cleanProj, 'themes', 'modern', 'layouts'), { recursive: true });
  fs.mkdirSync(path.join(cleanProj, 'themes', 'modern', 'partials'), { recursive: true });
  fs.mkdirSync(path.join(cleanProj, 'themes', 'modern', 'assets', 'css'), { recursive: true });
  fs.writeFileSync(path.join(cleanProj, 'themes', 'modern', 'layouts', 'main.php'), '<?php\n', 'utf8');
  fs.writeFileSync(path.join(cleanProj, 'themes', 'modern', 'assets', 'css', 'theme.css'), 'body{}\n', 'utf8');
  const cleanRes = unified.motors.m2.checkFolderStructure(cleanProj);
  assert.strictEqual(cleanRes.status, 'ok');
  assert.strictEqual(cleanRes.warnings.length, 0);
});

test('Post-Result Control Gate: accepts when all 6 checks + independent QA pass, loops back on failure, stops at maxRetries', () => {
  const unified = require('../brain');

  const ok = unified.evaluateResultGate({
    checks: { design: true, security: true, structure: true, tests: true, matchesRequest: true, evidenceVerified: true },
    authorRole: 'developer',
    verifierRole: 'zero-error-verifier',
    attempt: 1,
    maxRetries: 3,
  });
  assert.strictEqual(ok.status, 'accepted');
  assert.strictEqual(ok.action, 'deliver');
  assert.strictEqual(ok.loopBack, false);
  assert.strictEqual(ok.independentQa, true);

  // Missing evidenceVerified blocks fake PASS and loops back
  const noProof = unified.evaluateResultGate({
    checks: { design: true, security: true, structure: true, tests: true, matchesRequest: true, evidenceVerified: false },
    attempt: 1,
    maxRetries: 3,
  });
  assert.strictEqual(noProof.status, 'retry');
  assert.deepStrictEqual(noProof.failedChecks, ['evidenceVerified']);

  // Author verifying their own work fails independentQa
  const selfQa = unified.evaluateResultGate({
    checks: { design: true, security: true, structure: true, tests: true, matchesRequest: true, evidenceVerified: true },
    authorRole: 'developer',
    verifierRole: 'developer',
    attempt: 1,
    maxRetries: 3,
  });
  assert.strictEqual(selfQa.status, 'retry');
  assert.ok(selfQa.failedChecks.includes('independentQa'));

  const retry = unified.evaluateResultGate({
    checks: { design: true, security: true, structure: false, tests: true, matchesRequest: false, evidenceVerified: true },
    attempt: 1,
    maxRetries: 3,
  });
  assert.strictEqual(retry.status, 'retry');
  assert.strictEqual(retry.action, 'loop-to-brain');
  assert.strictEqual(retry.loopBack, true);
  assert.strictEqual(retry.nextAttempt, 2);
  assert.deepStrictEqual(retry.failedChecks, ['structure', 'matchesRequest']);

  const stop = unified.evaluateResultGate({
    checks: { design: true, security: false, structure: true, tests: true, matchesRequest: true, evidenceVerified: true },
    attempt: 3,
    maxRetries: 3,
  });
  assert.strictEqual(stop.status, 'escalate');
  assert.strictEqual(stop.action, 'ask-owner');
  assert.strictEqual(stop.loopBack, false);
});

test('Scalable Skill Index: builds persistent inverted index, searches fast and flags overlapping duplicate skills', () => {
  const unified = require('../brain');
  const sDir = path.join(tmpBase, 'skills-scale-test');
  const idxFile = path.join(tmpBase, 'skills-idx.json');
  fs.mkdirSync(path.join(sDir, 'code', 'php'), { recursive: true });
  fs.mkdirSync(path.join(sDir, 'code', 'backend'), { recursive: true });
  fs.writeFileSync(path.join(sDir, 'code', 'php', 'auth.md'), '# PHP Session Guard\nVerify session and CSRF token.\n', 'utf8');
  fs.writeFileSync(path.join(sDir, 'code', 'backend', 'auth-copy.md'), '# PHP Session Guard\nDuplicate auth rules.\n', 'utf8');
  fs.writeFileSync(path.join(sDir, 'code', 'backend', 'graphql.md'), '# GraphQL Resolver\nBatch queries with dataloader.\n', 'utf8');

  const idx = unified.motors.m4.buildSkillIndex(sDir, idxFile);
  assert.strictEqual(idx.count, 3);
  assert.ok(fs.existsSync(idxFile));

  const hits = unified.motors.m4.searchSkillIndex('graphql dataloader', { skillsDir: sDir, indexFile: idxFile, limit: 3 });
  assert.strictEqual(hits[0].path, 'skills/code/backend/graphql.md');

  const ov = unified.motors.m4.findOverlappingSkills({ skillsDir: sDir, indexFile: idxFile });
  assert.strictEqual(ov.overlaps.length, 1);
  assert.strictEqual(ov.overlaps[0].similarity, 1);
});

test('SQLite brain.db (21 tables + 4 FTS5) & Real-Time Memory Logger: logs live without storing full .md bodies or secrets', () => {
  const unified = require('../brain');
  const dbMod = unified.motors.m3.db;
  const logMod = unified.motors.m3.logger;
  const testDb = path.join(tmpBase, 'test-brain.db');

  // Skip gracefully if running on Node without node:sqlite
  const opened = dbMod.openDb(testDb);
  if (!opened) return;
  opened.db.close();

  // 1. Metadata-only catalog sync (NO full .md body stored!)
  const fakeRoot = path.join(tmpBase, 'fake-plugin');
  fs.mkdirSync(path.join(fakeRoot, 'skills', 'code', 'php'), { recursive: true });
  fs.mkdirSync(path.join(fakeRoot, 'rules', 'code'), { recursive: true });
  fs.mkdirSync(path.join(fakeRoot, 'agents', 'code'), { recursive: true });
  const secretSentinel = 'UNIQUE_BODY_TEXT_NOT_IN_DB_99999';
  fs.writeFileSync(path.join(fakeRoot, 'skills', 'code', 'php', 'sample.md'), `# PHP Auth Guard\nCSRF korumasi.\n${'x'.repeat(900)}\n${secretSentinel}\n`, 'utf8');
  fs.writeFileSync(path.join(fakeRoot, 'rules', 'code', 'php.md'), '# PHP Rules\nBOM yok.\n', 'utf8');
  fs.writeFileSync(path.join(fakeRoot, 'agents', 'code', 'dev.md'), '# Dev Agent\nKod yazar.\n', 'utf8');

  const sync = dbMod.syncCatalog(fakeRoot, testDb);
  assert.strictEqual(sync.ok, true);
  assert.strictEqual(sync.total, 3);
  const catHits = dbMod.searchFts('catalog', 'CSRF', 5, testDb);
  assert.strictEqual(catHits.length, 1);
  assert.ok(!catHits[0].summary.includes(secretSentinel), 'tam .md govdesi DB icine yazilmamali');

  // 2. All operational tables accept real-time logging & redact secrets
  assert.strictEqual(logMod.logLesson({ id: 'ls-1', category: 'php', symptom: 'ghp_' + 'E'.repeat(36) + ' leak', root_cause: 'raw', fix: 'env' }, 'global', '', testDb).ok, true);
  assert.strictEqual(logMod.logDirective({ id: 'dr-1', category: 'global', text: '100% Turkce', weight: 2, active: true }, 'global', '', testDb).ok, true);
  assert.strictEqual(logMod.logApproval({ id: 'BAP-1', topic: 'test', target: 'skills/code/', evidence: 'ok', decision: 'BEYIN-ONAYLI' }, testDb).ok, true);
  assert.strictEqual(logMod.logHandoff({ type: 'handoff', status: 'opened', projectSlug: 'demo', newConversationId: 'c1', conversationGroupId: 'g1' }, testDb).ok, true);
  assert.strictEqual(logMod.logEvent({ eventType: 'result_gate', source: 'qa', status: 'accepted', projectSlug: 'demo', durationMs: 12, contextPct: 24 }, testDb).ok, true);
  assert.strictEqual(logMod.logSummary({ id: 'sum-1', projectSlug: 'demo', triggerName: 'rollover', contextPct: 68, summaryMd: 'Rehber yazilimi MVP tamamlandi', openTasks: 'Test ekle' }, testDb).ok, true);
  assert.strictEqual(logMod.logProjectInstruction({ id: 'pi-1', projectSlug: 'demo', text: 'Demo ozel kural', priority: 1 }, testDb).ok, true);
  assert.strictEqual(logMod.logProjectProfile({ projectSlug: 'demo', projectDir: '/demo', name: 'Demo', stack: 'php', domains: ['php'], hasArge: true }, testDb).ok, true);
  assert.strictEqual(logMod.logAdr({ id: 'adr-1', projectSlug: 'demo', title: 'SQLite', decision: 'node:sqlite', why: 'sifir bagimlilik' }, testDb).ok, true);
  assert.strictEqual(logMod.logSkillUsage({ skillPath: 'skills/code/php/sample.md', calls: 2, accepted: 1, retries: 1, upgrades: 1 }, testDb).ok, true);
  assert.strictEqual(logMod.logErrorFingerprint({ fingerprint: 'fp-1', signal: 'php fatal', projectSlug: 'demo', resolved: true, fix: 'is_array' }, testDb).ok, true);
  assert.strictEqual(logMod.logCheckpoint({ id: 'chk-1', label: 'unit', filesCount: 1, status: 'created' }, testDb).ok, true);
  assert.strictEqual(logMod.logSkillIncident({ id: 'INC-1', skillPath: 'skills/code/php/sample.md', kind: 'half-done', userSignal: 'CSRF atlamissin', status: 'open' }, testDb).ok, true);
  assert.strictEqual(logMod.closeSkillIncident('INC-1', { verifyResult: 'PASS', researchNote: 'context7 ile eklendi' }, testDb).ok, true);
  assert.strictEqual(logMod.logTokenSnapshot({ sessionId: 's-1', provider: 'gemini', model: 'm', projectSlug: 'demo', taskTokens: 100, totalOutputTokens: 200, contextTokens: 1000, contextWindow: 1000000, cacheReadTokens: 500, percentUsed: 0.1 }, testDb).ok, true);
  assert.strictEqual(logMod.logVerificationRun({ toolName: 'verify', target: 'a.php', exitCode: 0, passCount: 2, failCount: 0, warnCount: 0, skippedCount: 0, projectSlug: 'demo' }, testDb).ok, true);
  assert.strictEqual(logMod.logFileHotspot({ filePath: '/demo/a.php', projectSlug: 'demo', editDelta: 1, errorDelta: 0 }, testDb).ok, true);
  assert.strictEqual(logMod.setResearchCache({ cacheKey: 'k1', source: 'context7', query: 'php', summary: 'cached doc', ttlHours: 1 }, testDb).ok, true);
  assert.strictEqual(logMod.logResearch({ id: 'RES-1', projectSlug: 'demo', topic: 'PHP Auth', kind: 'library-doc', sources: 'context7', summary: 'CSRF token kullan', decisions: 'SameSite=Lax' }, testDb).ok, true);
  const qDb = dbMod.withDb((db) => {
    db.prepare(`INSERT INTO task_queue(id, project_slug, text, priority, status, source, note, created_at, updated_at) VALUES ('q-t1', 'demo', 'test', 2, 'pending', 'unit', '', '2026-12-28T00:00:00Z', '2026-12-28T00:00:00Z')`).run();
    return { ok: true };
  }, testDb);
  assert.strictEqual(qDb.ok, true);

  const lHits = dbMod.searchFts('lessons', 'env', 5, testDb);
  assert.strictEqual(lHits.length, 1);
  assert.ok(!lHits[0].symptom.includes('ghp_'), 'token maskelenmeli');
  assert.strictEqual(dbMod.searchFts('summaries', 'Rehber', 5, testDb).length, 1);
  assert.strictEqual(dbMod.searchFts('research', 'CSRF', 5, testDb).length, 1);

  const stats = dbMod.getStats(testDb);
  assert.strictEqual(stats.ok, true);
  assert.strictEqual(Object.keys(stats.counts).length, 21, '21 tablonun tamami olmali');
  for (const [tbl, n] of Object.entries(stats.counts)) assert.ok(n >= 1, `${tbl} en az 1 kayit icermeli`);
});

test('Non-Blocking Instruction Queue: queues mid-run user instructions in priority order without stopping active work', () => {
  const unified = require('../brain');
  const q = unified.motors.m3.queue;
  const r1 = q.enqueueInstruction({ text: 'Normal öncelikli görev', projectSlug: 'demo', priority: 2 });
  const r2 = q.enqueueInstruction({ text: 'Acil düzeltme görevi', projectSlug: 'demo', priority: 1 });
  assert.strictEqual(r1.queued, true);
  assert.strictEqual(r2.queued, true);
  assert.strictEqual(r2.position, 2);
  assert.ok(r2.message.includes('durmadı'));

  const first = q.nextInstruction({ projectSlug: 'demo' });
  assert.strictEqual(first.found, true);
  assert.strictEqual(first.item.id, r2.id, 'priority=1 once alinmali');
  assert.strictEqual(q.completeInstruction(r2.id, 'uygulandı').ok, true);

  const second = q.nextInstruction({ projectSlug: 'demo' });
  assert.strictEqual(second.item.id, r1.id);
  assert.strictEqual(q.completeInstruction(r1.id, 'tamam').ok, true);
  assert.strictEqual(q.nextInstruction({ projectSlug: 'demo' }).found, false);
});

test('Live DB Wiring: project_instructions, error_fingerprints, architecture_decisions and handoff context_summaries', () => {
  const { spawnSync } = require('child_process');
  const unified = require('../brain');
  const dbMod = unified.motors.m3.db;
  const handoff = require('../brain_handoff');
  const wireProj = path.join(tmpBase, 'wire-proj');
  fs.mkdirSync(wireProj, { recursive: true });

  // 1. project_instructions mirrored when saving project-scoped directives
  brain.addDirective({ text: 'Yalnız proje kuralı', scope: 'project', projectDir: wireProj, category: 'global' });
  const checkPi = dbMod.withDb((db) => ({
    dirCount: db.prepare("SELECT COUNT(*) AS n FROM directives WHERE scope='project'").get().n,
    piCount: db.prepare("SELECT COUNT(*) AS n FROM project_instructions WHERE project_slug='wire-proj'").get().n,
  }));
  assert.strictEqual(checkPi.ok, true);
  assert.ok(checkPi.dirCount >= 1, 'directives icinde project kaydi olmali');
  assert.ok(checkPi.piCount >= 1, 'project_instructions icinde ayna kayit olmali');

  // 2. error_fingerprints written by hook.js post on failure and marked resolved on success
  const hookScript = path.join(__dirname, '..', 'hook.js');
  const hookEnv = { ...process.env, MASTER_SUITE_HOME: fakeHome };
  const errRun = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({
      cwd: wireProj,
      session_id: 'wire-fp-sess',
      tool_name: 'Bash',
      tool_input: { command: 'php -l bad.php' },
      tool_response: { isError: true, output: 'Command exited with code 1' },
    }),
    encoding: 'utf8',
    env: hookEnv,
  });
  assert.strictEqual(errRun.status, 0);
  const okRun = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({
      cwd: wireProj,
      session_id: 'wire-fp-sess',
      tool_name: 'Bash',
      tool_input: { command: 'php -l bad.php' },
      tool_response: { output: 'No syntax errors detected' },
    }),
    encoding: 'utf8',
    env: hookEnv,
  });
  assert.strictEqual(okRun.status, 0);
  const fpRow = dbMod.withDb((db) => ({
    row: db.prepare("SELECT occurrences, resolved_count FROM error_fingerprints WHERE project_slug='wire-proj' LIMIT 1").get(),
  }));
  assert.strictEqual(fpRow.ok, true);
  assert.ok(fpRow.row, 'error_fingerprints satiri olusmali');
  assert.ok(fpRow.row.occurrences >= 2, `occurrences >= 2 olmali (actual=${fpRow.row.occurrences})`);
  assert.ok(fpRow.row.resolved_count >= 1, `resolved_count >= 1 olmali (actual=${fpRow.row.resolved_count})`);

  // 3. architecture_decisions written by project_bootstrap + syncStoreData scanning docs/adr/*.md
  unified.motors.m4.bootstrapProject({ projectDir: wireProj, name: 'Wire Demo', domains: ['php', 'html'] });
  fs.mkdirSync(path.join(wireProj, 'docs', 'adr'), { recursive: true });
  fs.writeFileSync(path.join(wireProj, 'docs', 'adr', '001-stack.md'), '# Stack Kararı\nPHP 8.3 ve MySQL 8 kullanılacak.\n', 'utf8');
  const syncRes = dbMod.syncStoreData(wireProj);
  assert.ok(syncRes.adrs >= 1, 'docs/adr/*.md senkronlanmali');
  const adrCount = dbMod.withDb((db) => ({
    n: db.prepare("SELECT COUNT(*) AS n FROM architecture_decisions WHERE project_slug='wire-proj'").get().n,
  }));
  assert.strictEqual(adrCount.ok, true);
  assert.ok(adrCount.n >= 2, `architecture_decisions >= 2 olmali (actual=${adrCount.n})`);

  // 4. context_summaries + summaries_fts written directly by brain_handoff.buildHandoffNote
  handoff.buildHandoffNote({ projectDir: wireProj, transcriptPath: null, contextPct: 63, nextStep: 'Wire test devam et' });
  const sumCount = dbMod.withDb((db) => ({
    n: db.prepare("SELECT COUNT(*) AS n FROM context_summaries WHERE project_slug='wire-proj'").get().n,
  }));
  assert.strictEqual(sumCount.ok, true);
  assert.ok(sumCount.n >= 1, 'context_summaries satiri olusmali');
  const ftsHits = dbMod.searchFts('summaries', 'Wire', 5);
  assert.ok(ftsHits.length >= 1, 'summaries_fts icinde bulunmali');
});

test('DB v4 Live Writers: token_history, verification_runs, file_hotspots, research_cache TTL and research_logs FTS5', () => {
  const { spawnSync } = require('child_process');
  const unified = require('../brain');
  const dbMod = unified.motors.m3.db;
  const logMod = unified.motors.m3.logger;
  const { makeReport } = require('../lib/report');
  const { emit } = require('../lib/common');

  // 1. token_history dedup + second distinct entry
  const t1 = logMod.logTokenSnapshot({ sessionId: 'v4-tok', provider: 'gemini', model: 'neon', projectSlug: 'demo', taskTokens: 50, totalOutputTokens: 100, contextTokens: 2000, contextWindow: 1000000, cacheReadTokens: 1000, percentUsed: 0.2 });
  const t2 = logMod.logTokenSnapshot({ sessionId: 'v4-tok', provider: 'gemini', model: 'neon', projectSlug: 'demo', taskTokens: 50, totalOutputTokens: 100, contextTokens: 2000, contextWindow: 1000000, cacheReadTokens: 1000, percentUsed: 0.2 });
  const t3 = logMod.logTokenSnapshot({ sessionId: 'v4-tok', provider: 'gemini', model: 'neon', projectSlug: 'demo', taskTokens: 90, totalOutputTokens: 190, contextTokens: 2500, contextWindow: 1000000, cacheReadTokens: 1500, percentUsed: 0.3 });
  assert.strictEqual(t1.dedup, false);
  assert.strictEqual(t2.dedup, true);
  assert.strictEqual(t3.dedup, false);
  const tokRows = dbMod.withDb((db) => ({ n: db.prepare("SELECT COUNT(*) AS n FROM token_history WHERE session_id='v4-tok'").get().n }));
  assert.strictEqual(tokRows.n, 2);

  // 2. verification_runs via lib/common emit()
  const rep = makeReport('v4-unit');
  rep.pass('c1', 'ok');
  rep.warn('c2', 'minor');
  const origLog = console.log;
  console.log = () => {};
  try { emit(rep, { _: ['src/sample.js'] }); } finally { console.log = origLog; }
  const vrRow = dbMod.withDb((db) => ({ row: db.prepare("SELECT pass_count, fail_count, warn_count FROM verification_runs WHERE target='src/sample.js' ORDER BY id DESC LIMIT 1").get() }));
  assert.ok(vrRow.row && vrRow.row.pass_count === 1 && vrRow.row.warn_count === 1 && vrRow.row.fail_count === 0);

  // 3. file_hotspots via hook.js Write event (broken JS file -> edit_count >= 1, error_count >= 1)
  const hsFile = path.join(tmpBase, 'hs-broken.js');
  fs.writeFileSync(hsFile, 'function broken( { return 1;\n', 'utf8');
  const hookScript = path.join(__dirname, '..', 'hook.js');
  const hRun = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({ cwd: tmpBase, session_id: 'v4-hs', tool_name: 'Write', tool_input: { file_path: hsFile } }),
    encoding: 'utf8',
    env: { ...process.env, MASTER_SUITE_HOME: fakeHome },
  });
  assert.strictEqual(hRun.status, 0);
  const hsRow = dbMod.withDb((db) => ({ row: db.prepare('SELECT edit_count, error_count FROM file_hotspots WHERE file_path=?').get(hsFile) }));
  assert.ok(hsRow.row && hsRow.row.edit_count >= 1 && hsRow.row.error_count >= 1, 'file_hotspots hata sayaci artmali');

  // 4. research_cache TTL hit/miss/increment
  logMod.setResearchCache({ cacheKey: 'v4-live', source: 'context7', query: 'bootstrap modal', summary: 'modal docs', ttlHours: 1 });
  const hit1 = logMod.getResearchCache('v4-live');
  assert.strictEqual(hit1.hit, true);
  assert.strictEqual(hit1.row.hit_count, 1);
  logMod.setResearchCache({ cacheKey: 'v4-expired', source: 'web', query: 'old', summary: 'stale', ttlHours: -1 });
  const miss = logMod.getResearchCache('v4-expired');
  assert.strictEqual(miss.hit, false);

  // 5. research_logs + research_fts via project_bootstrap + secret redaction
  const resDir = path.join(tmpBase, 'res-proj');
  unified.motors.m4.bootstrapProject({ projectDir: resDir, name: 'Arastirma Demo', domains: ['php'] });
  logMod.logResearch({ id: 'RES-SEC', projectSlug: 'res-proj', topic: 'Guvenlik Benchmark', kind: 'web-research', sources: 'ddg', summary: 'Ornek token ghp_' + 'F'.repeat(36) + ' gizlenmeli', decisions: 'OWASP uygula' });
  const rHits = dbMod.searchFts('research', 'Arastirma', 5);
  assert.ok(rHits.length >= 1, 'bootstrap research_logs FTS icinde olmali');
  const sHits = dbMod.searchFts('research', 'Benchmark', 5);
  assert.ok(sHits.length === 1 && !sHits[0].summary.includes('ghp_'), 'research_logs sir sizdirmamali');
});

test('Cross-Project Summary Leak Guard: isolates summaries by Dizin path and blocks tmpdir leaks', () => {
  const { spawnSync } = require('node:child_process');
  const fakeHome = path.join(tmpBase, 'leak-home');
  const projA = path.join(tmpBase, 'projA', 'docs');
  const projB = path.join(tmpBase, 'projB', 'docs');
  fs.mkdirSync(projA, { recursive: true });
  fs.mkdirSync(projB, { recursive: true });
  const msgDir = path.join(fakeHome, '.gemini', 'messages', 'docs');
  fs.mkdirSync(msgDir, { recursive: true });
  // Summary explicitly owned by projA
  fs.writeFileSync(
    path.join(msgDir, 'summary-2026-12-28-07-00.md'),
    `# Oturum Bağlam Özeti\n- **Sağlayıcı:** gemini | **Proje:** docs | **Tetikleyici:** pre-compact\n- **Dizin:** ${projA}\n`,
    'utf8'
  );
  // Legacy summary without Dizin line (must NOT match generic 'docs')
  fs.writeFileSync(
    path.join(msgDir, 'summary-2026-12-24-02-11.md'),
    '# Oturum Bağlam Özeti\n- **Sağlayıcı:** claude | **Proje:** docs | **Tetikleyici:** pre-compact\n',
    'utf8'
  );

  const hookScript = path.join(__dirname, '..', 'hook.js');
  const runStart = (cwd, extraEnv = {}) => spawnSync(process.execPath, [hookScript, 'session-start'], {
    input: JSON.stringify({ cwd }),
    encoding: 'utf8',
    env: { ...process.env, HOME: fakeHome, USERPROFILE: fakeHome, MASTER_SUITE_HOME: path.join(fakeHome, '.ms'), MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0', ...extraEnv },
  });

  const outA = runStart(projA).stdout;
  const outB = runStart(projB).stdout;
  assert.ok(outA.includes('summary-2026-12-28-07-00.md'), `projA kendi özetini almalı: ${outA}`);
  assert.ok(!outB.includes('summary-2026-12-28-07-00.md'), `projB projA özetini almamalı: ${outB}`);
  assert.ok(!outB.includes('summary-2026-12-24-02-11.md'), `legacy jenerik docs özeti sızmamalı: ${outB}`);

  // Without MASTER_SUITE_HOME, tmpdir cwd must stay silent (never leak real $HOME summaries or directives)
  const isoOut = spawnSync(process.execPath, [hookScript, 'session-start'], {
    input: JSON.stringify({ cwd: projB }),
    encoding: 'utf8',
    env: { ...process.env, MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0', MASTER_SUITE_HOME: '' },
  }).stdout;
  assert.strictEqual(isoOut, '', `izole tmpdir session-start sessiz olmalı, gelen: ${isoOut}`);
});

test('Antigravity Dual-Protocol hook.js: SessionStart, PreToolUse deny exit 0, PostToolUse -> PreInvocation queue', () => {
  const { spawnSync } = require('node:child_process');
  const agyHome = path.join(tmpBase, 'agy-dual-home');
  const agyWork = path.join(tmpBase, 'agy-work');
  fs.mkdirSync(path.join(agyWork, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(agyWork, 'docs', 'plan.md'), '# Plan\n1. [x] kurulum\n2. [ ] test\n', 'utf8');
  const phpFile = path.join(agyWork, 'bom_test.php');
  fs.writeFileSync(phpFile, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('<?php echo 1;\n')]));

  const hookScript = path.join(__dirname, '..', 'hook.js');
  const env = { ...process.env, HOME: agyHome, USERPROFILE: agyHome, MASTER_SUITE_HOME: path.join(agyHome, '.ms'), MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0' };
  const sid = 'agy-dual-' + process.pid;

  // 1. SessionStart -> injectSteps protojson
  const ss = spawnSync(process.execPath, [hookScript, 'session-start'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'SessionStart', workspacePaths: [agyWork], cwd: agyWork }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(ss.status, 0);
  const ssJson = JSON.parse(ss.stdout);
  assert.ok(Array.isArray(ssJson.injectSteps) && ssJson.injectSteps[0].systemMessage.systemMessage.includes('1/2 adım'));

  // 2. PreToolUse secret guard -> exit 0 + decision:"deny"
  const fakePat = 'ghp_' + 'A'.repeat(36);
  const pre = spawnSync(process.execPath, [hookScript, 'pre'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'PreToolUse', toolCall: { name: 'write_file', args: { Path: path.join(agyWork, 'a.js'), Content: `const t = "${fakePat}";` } } }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(pre.status, 0, 'Antigravity PreToolUse deny exit 0 dönmeli');
  const preJson = JSON.parse(pre.stdout);
  assert.strictEqual(preJson.decision, 'deny');
  assert.ok(preJson.reason && preJson.reason.includes('GitHub PAT'));

  // 3. PostToolUse write_file BOM -> strips BOM, outputs {}, queues note for PreInvocation
  const post = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'PostToolUse', cwd: agyWork, toolCall: { name: 'write_file', args: { Path: phpFile } } }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(post.status, 0);
  assert.strictEqual(post.stdout.trim(), '{}');
  assert.strictEqual(fs.readFileSync(phpFile)[0], 0x3c, 'BOM temizlenmiş olmalı');

  // 4. PreInvocation consumes queued note once, then returns {}
  const pi1 = spawnSync(process.execPath, [hookScript, 'pre-invocation'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'PreInvocation', invocationNum: 0 }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(pi1.status, 0);
  const pi1Json = JSON.parse(pi1.stdout);
  assert.ok(pi1Json.injectSteps && pi1Json.injectSteps[0].systemMessage.systemMessage.includes('BOM removed'));

  const pi2 = spawnSync(process.execPath, [hookScript, 'pre-invocation'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'PreInvocation', invocationNum: 1 }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(pi2.stdout.trim(), '{}', 'kuyruk tüketildikten sonra boş {} dönmeli');
});

test('AI Host Update Shield (host_sync.js): preserves userSettings/other hooks and repairs after app update', () => {
  const hostSync = require('../brain/m2-hook-arch/host_sync');
  const fakeHome = path.join(tmpBase, 'shield-home');
  const fakeMsHome = path.join(fakeHome, '.master-suite');
  const geminiCfg = path.join(fakeHome, '.gemini', 'config');
  const claudeDir = path.join(fakeHome, '.claude');
  fs.mkdirSync(geminiCfg, { recursive: true });
  fs.mkdirSync(claudeDir, { recursive: true });

  const otherHook = { SessionStart: [{ type: 'command', command: 'C:\\app-0.35.0\\node.exe rec.mjs', timeout: 5 }] };
  const hooksFile = path.join(geminiCfg, 'hooks.json');
  fs.writeFileSync(hooksFile, JSON.stringify({ 'antigravity-manager-session-activity': otherHook }, null, 2), 'utf8');

  const skillsFile = path.join(geminiCfg, 'skills.json');
  const shadowCodePath = path.resolve(__dirname, '..', '..', 'skills', 'code').replace(/\\/g, '/');
  const shadowDesignPath = path.resolve(__dirname, '..', '..', 'skills', 'design').replace(/\\/g, '/');
  fs.writeFileSync(skillsFile, JSON.stringify({ entries: [{ path: '~/personal-skills' }, { path: shadowCodePath }, { path: shadowDesignPath }] }, null, 2), 'utf8');

  const mcpFile = path.join(geminiCfg, 'mcp_config.json');
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { playwright: { command: 'playwright-mcp', args: ['--headless'] } } }, null, 2), 'utf8');

  const cfgFile = path.join(geminiCfg, 'config.json');
  const origUserSettings = { enableTerminalSandbox: true, customFlag: 42 };
  fs.writeFileSync(cfgFile, JSON.stringify({ plugins: { 'other-plugin': { enabled: true }, 'master-suite': { enabled: false } }, userSettings: origUserSettings }, null, 2), 'utf8');

  const claudeFile = path.join(claudeDir, 'settings.json');
  fs.writeFileSync(claudeFile, JSON.stringify({ enabledPlugins: { 'unslop@heydamir': true }, spinnerTipsEnabled: false }, null, 2), 'utf8');

  // Initial sync
  const r1 = hostSync.syncHostConfig({ homeDir: fakeHome, masterSuiteHome: fakeMsHome, apply: true, logEvent: false });
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.status, 'repaired');
  assert.ok(r1.repaired.includes('antigravity-hooks'));
  assert.ok(r1.repaired.includes('antigravity-mcp'));
  assert.ok(r1.repaired.includes('antigravity-skills'));
  assert.ok(r1.repaired.includes('antigravity-plugin-enabled'));
  assert.ok(r1.repaired.includes('claude-plugin-enabled'));

  const hooksAfter1 = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
  assert.ok(hooksAfter1['master-suite'].PreToolUse[0].matcher.includes('call_mcp_tool'), 'PreToolUse matcher call_mcp_tool içermeli');
  assert.ok(hooksAfter1['master-suite'].PostToolUse[0].matcher.includes('call_mcp_tool'), 'PostToolUse matcher call_mcp_tool içermeli');

  const skillsAfter1 = JSON.parse(fs.readFileSync(skillsFile, 'utf8'));
  assert.ok(skillsAfter1.entries.some((e) => e.path === '~/personal-skills'), 'kullanıcı skills.json girdisi korunmalı');
  assert.ok(!skillsAfter1.entries.some((e) => String(e.path).replace(/\\/g, '/').endsWith('/skills/code')), '1. seviye skills/code gölge yolu temizlenmeli');
  assert.ok(!skillsAfter1.entries.some((e) => String(e.path).replace(/\\/g, '/').endsWith('/skills/design')), '1. seviye skills/design gölge yolu temizlenmeli');
  for (const rel of ['skills/code/html', 'skills/code/html/premium-web-art-director', 'skills/code/html/seo', 'skills/code/mobile', 'skills/design/hallmark', 'skills/design/ui-ux']) {
    assert.ok(skillsAfter1.entries.some((e) => String(e.path).replace(/\\/g, '/').endsWith('/' + rel)), `${rel} skills.json içinde olmalı`);
  }

  const cfgAfter1 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  assert.deepStrictEqual(cfgAfter1.userSettings, origUserSettings, 'userSettings korunmalı');
  assert.strictEqual(cfgAfter1.plugins['master-suite'].enabled, true);
  assert.strictEqual(cfgAfter1.plugins['other-plugin'].enabled, true);

  // Clean re-run must be in-sync
  const rClean = hostSync.syncHostConfig({ homeDir: fakeHome, masterSuiteHome: fakeMsHome, apply: false, logEvent: false });
  assert.strictEqual(rClean.status, 'in-sync');
  assert.strictEqual(rClean.drifted.length, 0);

  // Simulate AI app update: app-0.35.0 -> app-0.36.0 and master-suite wiped from hooks.json & mcp_config.json
  const updatedOtherHook = { SessionStart: [{ type: 'command', command: 'C:\\app-0.36.0\\node.exe rec.mjs', timeout: 5 }] };
  fs.writeFileSync(hooksFile, JSON.stringify({ 'antigravity-manager-session-activity': updatedOtherHook }, null, 2), 'utf8');
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { playwright: { command: 'playwright-mcp', args: ['--headless'] } } }, null, 2), 'utf8');

  const r2 = hostSync.syncHostConfig({ homeDir: fakeHome, masterSuiteHome: fakeMsHome, apply: true, logEvent: false });
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.appUpdateDetected, true, 'uygulama güncellemesi tespit edilmeli');
  assert.ok(r2.repaired.includes('antigravity-hooks'));
  assert.ok(r2.repaired.includes('antigravity-mcp'));

  const hooksAfter2 = JSON.parse(fs.readFileSync(hooksFile, 'utf8'));
  assert.deepStrictEqual(hooksAfter2['antigravity-manager-session-activity'], updatedOtherHook, 'diğer hook korunmalı');
  assert.strictEqual(hooksAfter2['master-suite'].enabled, true, 'master-suite hook geri yazılmalı');
  const mcpAfter2 = JSON.parse(fs.readFileSync(mcpFile, 'utf8'));
  assert.ok(mcpAfter2.mcpServers.playwright, 'diğer MCP sunucu korunmalı');
  assert.ok(mcpAfter2.mcpServers['master-suite'], 'master-suite MCP geri yazılmalı');
  const cfgAfter2 = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  assert.deepStrictEqual(cfgAfter2.userSettings, origUserSettings, 'userSettings güncelleme onarımında da korunmalı');
});

test('hook.js --antigravity flag: empty stdin still emits valid Antigravity protojson', () => {
  const { spawnSync } = require('node:child_process');
  const hookScript = path.join(__dirname, '..', 'hook.js');
  const env = { ...process.env, MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0', MASTER_SUITE_HOME: path.join(tmpBase, 'agy-flag-ms') };
  const ss = spawnSync(process.execPath, [hookScript, 'session-start', '--antigravity'], {
    input: '{}',
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(ss.status, 0);
  const ssParsed = JSON.parse(ss.stdout);
  assert.ok(!('hookSpecificOutput' in ssParsed), 'Claude hookSpecificOutput dönmemeli');

  const pre = spawnSync(process.execPath, [hookScript, 'pre', '--antigravity'], {
    input: '{}',
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(pre.status, 0);
  assert.strictEqual(pre.stdout.trim(), '{}');
});

test('hook.js RULE_ONLY_FOR framework filter: plain .js skips vue/angular/react rules, .tsx loads react', () => {
  const { spawnSync } = require('node:child_process');
  const hookScript = path.join(__dirname, '..', 'hook.js');
  const fwDir = path.join(tmpBase, 'fw-filter');
  fs.mkdirSync(fwDir, { recursive: true });
  const jsFile = path.join(fwDir, 'plain.js');
  const tsxFile = path.join(fwDir, 'comp.tsx');
  fs.writeFileSync(jsFile, 'export const x = 1;\n', 'utf8');
  fs.writeFileSync(tsxFile, 'export const C = () => null;\n', 'utf8');
  const env = { ...process.env, MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0', MASTER_SUITE_HOME: path.join(tmpBase, 'fw-ms') };

  const rJs = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({ session_id: 'fw-js-' + process.pid, cwd: fwDir, tool_name: 'Read', tool_input: { file_path: jsFile } }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(rJs.status, 0);
  const jsCtx = JSON.parse(rJs.stdout).hookSpecificOutput.additionalContext;
  assert.ok(jsCtx.includes('[master-suite rules/code/typescript.md '), 'düz .js typescript.md almalı');
  assert.ok(!jsCtx.includes('[master-suite rules/code/vue.md '), 'düz .js vue.md almamalı');
  assert.ok(!jsCtx.includes('[master-suite rules/code/angular.md '), 'düz .js angular.md almamalı');
  assert.ok(!jsCtx.includes('[master-suite rules/code/react.md '), 'düz .js react.md almamalı');

  const rTsx = spawnSync(process.execPath, [hookScript, 'post'], {
    input: JSON.stringify({ session_id: 'fw-tsx-' + process.pid, cwd: fwDir, tool_name: 'Read', tool_input: { file_path: tsxFile } }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(rTsx.status, 0);
  const tsxCtx = JSON.parse(rTsx.stdout).hookSpecificOutput.additionalContext;
  assert.ok(tsxCtx.includes('[master-suite rules/code/react.md '), '.tsx react.md almalı');
});

test('host_sync.js Codex TOML shield & Claude copy/cache sync preserves unrelated entries', () => {
  const hostSync = require('../brain/m2-hook-arch/host_sync');
  const fakeHome = path.join(tmpBase, 'codex-claude-home');
  const fakeMsHome = path.join(fakeHome, '.master-suite');
  const codexDir = path.join(fakeHome, '.codex');
  const claudeCopy = path.join(fakeHome, '.claude', 'plugins', 'master-suite');
  const claudePluginsDir = path.join(fakeHome, '.claude', 'plugins');
  fs.mkdirSync(codexDir, { recursive: true });
  fs.mkdirSync(claudeCopy, { recursive: true });

  const codexToml = path.join(codexDir, 'config.toml');
  const origToml = [
    'model = "gpt-6.2-sol"',
    '',
    '[plugins."master-suite@local-marketplace"]',
    'enabled = false',
    '',
    '[hooks.state."master-suite@local-marketplace:hooks/hooks.json:session_start:0:0"]',
    'trusted_hash = "sha256:abc123"',
    '',
    '[projects.\'D:\\demo\']',
    'trust_level = "trusted"',
    '',
  ].join('\n');
  fs.writeFileSync(codexToml, origToml, 'utf8');

  // Seed old installed_plugins.json pointing to 3.2.68
  const installedFile = path.join(claudePluginsDir, 'installed_plugins.json');
  fs.writeFileSync(installedFile, JSON.stringify({
    version: 2,
    plugins: {
      'master-suite@local-marketplace': [{ scope: 'user', installPath: 'C:\\old\\3.2.68', version: '3.2.68', lastUpdated: '2026-01-01T00:00:00.000Z' }],
    },
  }, null, 2), 'utf8');

  const res = hostSync.syncHostConfig({ homeDir: fakeHome, masterSuiteHome: fakeMsHome, apply: true, syncCopies: true, logEvent: false });
  assert.strictEqual(res.ok, true);
  assert.ok(res.repaired.includes('codex-plugin-enabled'));
  assert.ok(res.repaired.includes('claude-plugin-copy'));
  assert.ok(res.repaired.includes('claude-plugin-cache'));

  const nextToml = fs.readFileSync(codexToml, 'utf8');
  assert.ok(nextToml.includes('[plugins."master-suite@local-marketplace"]\nenabled = true'));
  assert.ok(nextToml.includes('trusted_hash = "sha256:abc123"'), 'trusted_hash korunmalı');
  assert.ok(nextToml.includes("[projects.'D:\\demo']\ntrust_level = \"trusted\""), 'projects korunmalı');

  assert.ok(fs.existsSync(path.join(claudeCopy, 'tools', 'brain', 'index.js')), 'claude kopya tools/brain/index.js içermeli');
  assert.ok(fs.existsSync(path.join(claudeCopy, 'tools', 'sync_host_config.js')), 'claude kopya sync_host_config.js içermeli');

  const installedAfter = JSON.parse(fs.readFileSync(installedFile, 'utf8'));
  const entry = installedAfter.plugins['master-suite@local-marketplace'][0];
  assert.strictEqual(entry.version, res.pluginVersion);
  assert.ok(fs.existsSync(path.join(entry.installPath, 'tools', 'brain', 'index.js')), 'claude cache tools/brain/index.js içermeli');
});

test('hook.js Antigravity call_mcp_tool normalization: guards fs_write, skips non-write, loads rules on fs_read/fs_write', () => {
  const { spawnSync } = require('node:child_process');
  const hookScript = path.join(__dirname, '..', 'hook.js');
  const mcpWork = path.join(tmpBase, 'agy-mcp-hook');
  fs.mkdirSync(mcpWork, { recursive: true });
  const phpFile = path.join(mcpWork, 'mcp_bom.php');
  const csFile = path.join(mcpWork, 'Service.cs');
  fs.writeFileSync(phpFile, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('<?php echo 1;\n')]));
  fs.writeFileSync(csFile, 'public class Service {}\n', 'utf8');

  const env = { ...process.env, MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0', MASTER_SUITE_HOME: path.join(tmpBase, 'agy-mcp-ms') };
  const sid = 'agy-mcp-' + process.pid;
  const fakePat = 'ghp_' + 'B'.repeat(36);

  // 1. PreToolUse call_mcp_tool fs_write with secret -> deny exit 0
  const preDeny = spawnSync(process.execPath, [hookScript, 'pre', '--antigravity'], {
    input: JSON.stringify({
      conversationId: sid,
      hookEventName: 'PreToolUse',
      cwd: mcpWork,
      toolCall: { name: 'call_mcp_tool', args: { ServerName: 'master-suite', ToolName: 'fs_write', Arguments: { path: path.join(mcpWork, 'cfg.js'), content: `const t = "${fakePat}";` } } },
    }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(preDeny.status, 0);
  const preDenyJson = JSON.parse(preDeny.stdout);
  assert.strictEqual(preDenyJson.decision, 'deny');
  assert.ok(preDenyJson.reason.includes('GitHub PAT'));

  // 2. PreToolUse call_mcp_tool non-write (route_task) with secret-like text -> allow ({})
  const preAllow = spawnSync(process.execPath, [hookScript, 'pre', '--antigravity'], {
    input: JSON.stringify({
      conversationId: sid,
      hookEventName: 'PreToolUse',
      cwd: mcpWork,
      toolCall: { name: 'call_mcp_tool', args: { ServerName: 'master-suite', ToolName: 'route_task', Arguments: { task: fakePat } } },
    }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(preAllow.status, 0);
  assert.strictEqual(preAllow.stdout.trim(), '{}');

  // 3. PostToolUse call_mcp_tool fs_write BOM .php -> strips BOM + queues BOM removed & php.md
  const postWrite = spawnSync(process.execPath, [hookScript, 'post', '--antigravity'], {
    input: JSON.stringify({
      conversationId: sid,
      hookEventName: 'PostToolUse',
      cwd: mcpWork,
      toolCall: { name: 'call_mcp_tool', args: { ServerName: 'master-suite', ToolName: 'fs_write', Arguments: { path: phpFile } } },
    }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(postWrite.status, 0);
  assert.strictEqual(postWrite.stdout.trim(), '{}');
  assert.strictEqual(fs.readFileSync(phpFile)[0], 0x3c, 'call_mcp_tool fs_write BOM temizlemeli');

  // 4. PostToolUse call_mcp_tool fs_read .cs -> queues net.md
  const postRead = spawnSync(process.execPath, [hookScript, 'post', '--antigravity'], {
    input: JSON.stringify({
      conversationId: sid,
      hookEventName: 'PostToolUse',
      cwd: mcpWork,
      toolCall: { name: 'call_mcp_tool', args: { ServerName: 'master-suite', ToolName: 'fs_read', Arguments: { path: csFile } } },
    }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(postRead.status, 0);
  assert.strictEqual(postRead.stdout.trim(), '{}');

  const pi = spawnSync(process.execPath, [hookScript, 'pre-invocation', '--antigravity'], {
    input: JSON.stringify({ conversationId: sid, hookEventName: 'PreInvocation', invocationNum: 0 }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(pi.status, 0);
  const msg = JSON.parse(pi.stdout).injectSteps[0].systemMessage.systemMessage;
  assert.ok(msg.includes('BOM removed'), 'PreInvocation BOM removed içermeli');
  assert.ok(msg.includes('rules/code/php.md'), 'PreInvocation php.md içermeli');
  assert.ok(msg.includes('rules/code/net.md'), 'PreInvocation net.md içermeli');
});
