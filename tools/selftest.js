#!/usr/bin/env node
'use strict';

/**
 * Plugin self-test: MCP server end to end (stdio JSON-RPC) + plugin hook.
 *   node tools/selftest.js [--no-browser]
 * Exit 0 = all green. The browser group needs Edge/Chrome and is skipped with --no-browser.
 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const SERVER = path.join(__dirname, 'mcp_server.js');
const NOBROWSER = process.argv.includes('--no-browser');
const COMPONENTS_ONLY = process.argv.includes('--components-only');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-mcp-test-'));
const HOOK_TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-mcp-hook-selftest-'));
const RPC_TIMEOUT = Number(process.env.MS_SELFTEST_RPC_TIMEOUT_MS) || 30000;
const SLOW_TIMEOUT = process.env.MS_SELFTEST_RPC_TIMEOUT_MS ? RPC_TIMEOUT : 120000; // audits, builds, linters
const SLOW_TOOLS = new Set(['verify_code', 'scan_code', 'audit_security', 'audit_seo', 'audit_ui', 'audit_code', 'bom_fix', 'run_tests', 'run_linters']);
const WATCHDOG_MS = Number(process.env.MS_SELFTEST_WATCHDOG_MS) || 300000;
const CHILD_TIMEOUT_MS = Number(process.env.MS_SELFTEST_CHILD_TIMEOUT_MS) || 90000;
const t0 = Date.now();

let serverChild = null; // the MCP server under test: killed on any exit path (it holds TMP as its cwd, which blocks deletion on Windows)
function cleanup() {
  if (serverChild && serverChild.exitCode === null) { try { serverChild.kill(); } catch { /* gone */ } }
  for (const d of [TMP, HOOK_TMP]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* best effort */ } }
}
process.on('exit', cleanup);
// nothing may hang the run for ever: the watchdog ends it with exit 2
setTimeout(() => { console.log(`\nWATCHDOG: ${Math.round(WATCHDOG_MS / 1000)} sn aşıldı, self-test sonlandırıldı.`); cleanup(); process.exit(2); }, WATCHDOG_MS).unref();

/** Regression suites: every tools/tests/*.test.js is a standalone script (exit 0 = pass, prints its own PASS/FAIL lines). */
function componentTests(check) {
  console.log('== component tests ==');
  const dir = path.join(__dirname, 'tests');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.test.js')).sort()) {
    const started = Date.now();
    const r = require('child_process').spawnSync(process.execPath, [path.join(dir, f)], { encoding: 'utf8', timeout: CHILD_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
    const lines = ((r.stdout || '') + '\n' + (r.stderr || '')).split(/\r?\n/).filter((l) => l.trim());
    let detail = '';
    if (r.status !== 0) {
      const hits = lines.filter((l) => /FAIL|Error|SyntaxError/.test(l));
      const why = r.error ? `hata ${r.error.code || r.error.message}` : r.signal ? `sinyal ${r.signal}` : `çıkış ${r.status}`;
      detail = `${why} :: ${(hits.length ? hits.slice(0, 6) : lines.slice(-8)).join(' | ')}`.slice(0, 600);
    }
    check('tests/' + f + ` (${Math.round((Date.now() - started) / 1000)} sn)`, r.status === 0, detail);
  }
}

function hookTests(check) {
  console.log('== hook ==');
  const HOOK = path.join(__dirname, 'hook.js');
  const T = HOOK_TMP;
  fs.mkdirSync(path.join(T, 'docs'), { recursive: true });
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  fs.writeFileSync(path.join(T, 'a.php'), Buffer.concat([bom, Buffer.from('<?php echo 1;\n')]));
  fs.writeFileSync(path.join(T, 'b.cs'), 'class B {}\n');
  fs.writeFileSync(path.join(T, 'notes.txt'), 'y\n');
  fs.writeFileSync(path.join(T, 'c.php'), 'ok\n');

  const run = (mode, payload, raw) => {
    const r = require('child_process').spawnSync(process.execPath, [HOOK, mode], {
      input: raw !== undefined ? raw : JSON.stringify(payload),
      encoding: 'utf8',
      env: { ...process.env, MASTER_SUITE_HOME: path.join(T, '.ms-home'), MASTER_SUITE_AUTO_SYNC: '0', MASTER_SUITE_AUTO_UPDATE: '0' },
    });
    let json = null; try { json = JSON.parse(r.stdout); } catch { /* sessiz */ }
    return { code: r.status, out: r.stdout, ctx: json ? json.hookSpecificOutput.additionalContext : '', event: json && json.hookSpecificOutput.hookEventName, err: r.stderr };
  };

  const SID = 'ht' + process.pid;
  let r = run('post', { session_id: SID, tool_name: 'Read', cwd: T, tool_input: { file_path: path.join(T, 'a.php') } });
  check('Read .php -> PostToolUse + php.md yüklenir', r.event === 'PostToolUse' && r.ctx.includes('rules/code/php.md') && r.ctx.length > 1000, r.out.slice(0, 100));
  check('Read BOM silmez (yalnız Edit/Write)', fs.readFileSync(path.join(T, 'a.php'))[0] === 0xef);
  check('php.md yalnız php (net/python karışmaz)', !r.ctx.includes('rules/code/net.md') && !r.ctx.includes('rules/code/python.md'));

  r = run('post', { session_id: SID, tool_name: 'Write', cwd: T, tool_input: { file_path: path.join(T, 'a.php') } });
  check('Write -> BOM silinir ve bildirilir', fs.readFileSync(path.join(T, 'a.php'))[0] === 0x3c && /BOM removed/.test(r.ctx), r.out.slice(0, 120));
  check('aynı oturumda php.md ikinci kez gelmez', !r.ctx.includes('loaded once'), r.ctx.slice(0, 120));

  r = run('post', { session_id: SID, tool_name: 'mcp__plugin_master-suite_master-suite__fs_read', tool_input: { path: path.join(T, 'b.cs') } });
  check('MCP fs_read .cs -> net.md', r.ctx.includes('rules/code/net.md'), r.out.slice(0, 100));

  r = run('post', { session_id: SID, tool_name: 'Read', tool_input: { file_path: path.join(T, 'notes.txt') } });
  check('.txt -> sessiz', r.out === '' && r.code === 0);

  r = run('post', { session_id: 'baska' + process.pid, tool_name: 'Edit', tool_input: { file_path: path.join(T, 'c.php') } });
  check('yeni oturum php.md yeniden yükler', r.ctx.includes('rules/code/php.md'), r.out.slice(0, 100));

  r = run('post', null, 'garbage');
  check('bozuk stdin -> sessiz, çıkış 0', r.out === '' && r.code === 0);

  r = run('post', { session_id: SID, tool_name: 'Read', tool_input: { file_path: path.join(__dirname, 'lint.js') } });
  check('eklentinin kendi dosyaları kural yüklemez', r.out === '');

  r = run('session-start', { cwd: path.join(T, 'docs') });
  check('session-start docs yoksa sessiz', r.out === '', r.out);
  fs.writeFileSync(path.join(T, 'docs', 'plan.md'), '# Plan\n1. [x] a\n2. [ ] ⏳ b\n');
  r = run('session-start', { cwd: T });
  check('session-start plan özeti verir', r.event === 'SessionStart' && /1\/2 adım/.test(r.ctx), r.out.slice(0, 200));

  fs.rmSync(T, { recursive: true, force: true });
}

let pass = 0;
let failCount = 0;
const failures = [];
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { failCount++; failures.push(name); console.log('  FAIL ' + name + (detail ? '  -> ' + String(detail).slice(0, 300) : '')); }
}

const page = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Test Sayfası</title></head><body>
<h1>Merhaba Dünya</h1><a href="/other">Diğer sayfa</a><br>
<input id="q" placeholder="Ara"><button id="b" onclick="document.getElementById('out').textContent='Tıklandı: '+document.getElementById('q').value;console.log('tiklandi-log')">Gönder</button>
<div id="out"></div></body></html>`;
const web = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  if (req.url === '/other') res.end('<!doctype html><title>Diğer</title><h2>İkinci sayfa</h2>');
  else if (req.url === '/json') { res.setHeader('content-type', 'application/json'); res.end('{"ok":true}'); }
  else res.end(page);
});

(async () => {
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${web.address().port}`;

  if (COMPONENTS_ONLY) { // --components-only: just the tools/tests/*.test.js runner (no server, no hook)
    componentTests(check);
    web.close();
    console.log(`\nSONUÇ: ${pass} geçti, ${failCount} kaldı`);
    if (failCount) console.log('Kalanlar: ' + failures.join(' | '));
    process.exit(failCount ? 1 : 0);
  }

  const child = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'pipe'], cwd: TMP });
  serverChild = child;
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const pending = new Map();
  readline.createInterface({ input: child.stdout }).on('line', (l) => {
    let m; try { m = JSON.parse(l); } catch { console.log('  !! stdout JSON değil: ' + l.slice(0, 100)); failCount++; failures.push('stdout kirliliği'); return; }
    if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  let seq = 0;
  let dead = false; // set by the first RPC timeout: an unresponsive server must not cost 30 s per remaining check
  const rpc = (method, params, timeoutMs) => new Promise((resolve) => {
    if (dead) { resolve({ timeout: true, error: { code: -1, message: 'sunucu yanıt vermiyor' } }); return; }
    const id = ++seq;
    const timer = setTimeout(() => {
      pending.delete(id); dead = true;
      console.log(`  !! RPC zaman aşımı: ${method} (${Math.round((timeoutMs || RPC_TIMEOUT) / 1000)} sn)`);
      resolve({ timeout: true, error: { code: -1, message: 'zaman aşımı: ' + method } });
    }, timeoutMs || RPC_TIMEOUT);
    pending.set(id, (m) => { clearTimeout(timer); resolve(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const call = async (name, args = {}) => {
    const r = await rpc('tools/call', { name, arguments: args }, SLOW_TOOLS.has(name) ? SLOW_TIMEOUT : RPC_TIMEOUT);
    const result = r.result || {};
    const txt = (result.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    return { ...result, txt, error: r.error };
  };

  console.log('== protokol ==');
  const init = await rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  check('initialize protokol sürümünü eşler', init.result && init.result.protocolVersion === '2025-03-26', JSON.stringify(init));
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const list = await rpc('tools/list', {});
  const tools = (list.result && list.result.tools) || [];
  const names = tools.map((t) => t.name);
  const listChars = JSON.stringify(tools).length;
  check('araç sayısı >= 38', tools.length >= 38, tools.length);
  check('araç adları benzersiz', new Set(names).size === names.length);
  check('hepsinde inputSchema var', tools.every((t) => t.inputSchema && t.inputSchema.type === 'object'));
  check('handler/run sızmadı', tools.every((t) => !('handler' in t) && !('run' in t)));
  const budget = tools.length * 396;
  check(`araç listesi küçük (${listChars} karakter < ${tools.length * 416})`, listChars < tools.length * 416, listChars);
  check(`araç listesi bütçesi (${listChars} karakter <= ${budget}, her açıklama <= 118)`, listChars <= budget && tools.every((t) => t.description.length <= 118), listChars);
  for (const n of ['audit_code', 'run_linters', 'route_task', 'plan_task', 'update_plan', 'log_devir', 'project_profile', 'project_status', 'get_domain_guidance', 'verify_code', 'scan_code', 'audit_security', 'audit_seo', 'audit_ui', 'bom_fix', 'run_tests', 'fs_read', 'fs_write', 'fs_edit', 'fs_glob', 'fs_grep', 'fs_list', 'shell_run', 'shell_jobs', 'shell_output', 'shell_stop', 'web_fetch', 'browser_navigate', 'browser_screenshot']) {
    check('araç var: ' + n, names.includes(n));
  }
  const unk = await rpc('nonexistent/method', {});
  check('bilinmeyen yöntem -32601', unk.error && unk.error.code === -32601);

  try {
  console.log('== yönlendirme ve proje hafızası ==');
  let r = await call('route_task', { task: 'PHP login sayfasındaki hatayı düzelt' });
  check('route_task fix-bug + developer', r.txt.includes('intent=fix-bug') && /Lead: (master-suite:(?:[a-z-]+:)?)?developer\b/.test(r.txt) && r.txt.includes('rules/code/php.md'), r.txt);
  check('route_task kartı kısa (<= 22 satır, < 1800 karakter)', r.txt.split('\n').length <= 22 && r.txt.length < 1800, r.txt.length);
  r = await call('route_task', { task: 'seo taraması yap https://example.com' });
  check('route_task seo-audit + seo-expert, URL devops tetiklemez', r.txt.includes('intent=seo-audit') && r.txt.includes('seo-expert') && !r.txt.includes('devops'), r.txt);
  r = await call('route_task', { task: 'Yeni bir e-ticaret projesi planla' });
  check('route_task plan-project -> PM modu', r.txt.includes('intent=plan-project') && r.txt.includes('Plan: PM'), r.txt);
  r = await call('route_task', { task: 'nasıl çalışır PDO prepared statement' });
  check('route_task explain -> alt ajan yok, araç yok, çapraz kural yok', r.txt.includes('intent=explain') && r.txt.includes('main (no sub-agent)') && !r.txt.includes('Cross:') && !r.txt.includes('Tools:'), r.txt);
  fs.mkdirSync(path.join(TMP, 'proj', 'app'), { recursive: true });
  fs.writeFileSync(path.join(TMP, 'proj', 'app', 'index.php'), '<?php\ndeclare(strict_types=1);\necho 1;\n');
  fs.writeFileSync(path.join(TMP, 'proj', 'composer.json'), JSON.stringify({ require: { 'laravel/framework': '^11' }, 'require-dev': { 'phpunit/phpunit': '^11' } }));
  r = await call('route_task', { task: 'bunu düzelt', paths: [path.join(TMP, 'proj', 'app')], format: 'json' });
  let card = {}; try { card = JSON.parse(r.txt); } catch { /* */ }
  check('route_task yoldan php alanını bulur', card.domains && card.domains[0] === 'php' && card.lead && card.lead.id === 'developer', r.txt.slice(0, 200));
  r = await call('project_profile', { project: path.join(TMP, 'proj'), write: true });
  let prof = {}; try { prof = JSON.parse(r.txt); } catch { /* */ }
  check('project_profile php + laravel + phpunit komutu', prof.domains && prof.domains.includes('php') && prof.frameworks.includes('laravel') && prof.commands.test.some((c) => c.includes('phpunit')), r.txt.slice(0, 300));
  check('project_profile docs/proje_profili.json yazar', fs.existsSync(path.join(TMP, 'proj', 'docs', 'proje_profili.json')));
  r = await call('route_task', { task: 'bunu düzelt', project: path.join(TMP, 'proj') });
  check('route_task profili kullanır (stack)', r.txt.includes('stack=php'), r.txt);
  r = await call('plan_task', { task: 'PHP login hatasını düzelt', project: path.join(TMP, 'proj'), write: true });
  check('plan_task bugfix şablonu + plan.md yazar', r.txt.includes('[bugfix]') && fs.existsSync(path.join(TMP, 'proj', 'docs', 'plan.md')) && /Kök neden/.test(fs.readFileSync(path.join(TMP, 'proj', 'docs', 'plan.md'), 'utf8')), r.txt);
  r = await call('plan_task', { task: 'Yeni e-ticaret projesi planla', project: path.join(TMP, 'proj') });
  check('plan_task proje şablonu kapıları içerir', r.txt.includes('[project]') && r.txt.includes('Kapı'), r.txt.slice(0, 300));
  r = await call('update_plan', { project: path.join(TMP, 'proj'), title: 'Elle plan', steps: ['bir', 'iki', 'üç'], currentStep: 2 });
  check('update_plan', fs.readFileSync(path.join(TMP, 'proj', 'docs', 'plan.md'), 'utf8').includes('2. [ ] ⏳ iki'), r.txt);
  r = await call('log_devir', { project: path.join(TMP, 'proj'), action: 'test kaydı', files: 'a.php', status: '✅ TAMAM' });
  check('log_devir', fs.readFileSync(path.join(TMP, 'proj', 'docs', 'devir.md'), 'utf8').includes('test kaydı'), r.txt);
  r = await call('project_status', { project: path.join(TMP, 'proj') });
  check('project_status plan+devir+profil', r.txt.includes('plan.md:') && r.txt.includes('devir.md:') && r.txt.includes('profil:'), r.txt);

  console.log('== get_domain_guidance ==');
  for (const d of ['php', 'python', 'typescript', 'net', 'mobile', 'backend', 'devops', 'html', 'seo', 'system', 'core']) {
    r = await call('get_domain_guidance', { domain: d });
    check('domain ' + d, r.txt.length > 200 && !r.txt.startsWith('Kural dosyası yok'), r.txt.slice(0, 80));
  }

  console.log('== fs ==');
  const f1 = path.join(TMP, 'alt', 'a.txt');
  r = await call('fs_write', { path: f1, content: String.fromCharCode(0xfeff) + 'merhaba çğıöşü\r\nikinci satır\r\nüçüncü' });
  check('fs_write BOMsuz yazar', fs.readFileSync(f1)[0] !== 0xef && r.txt.includes("BOM'suz"), r.txt);
  r = await call('fs_read', { path: f1 });
  check('fs_read Türkçe + satır numarası', r.txt.includes('çğıöşü') && r.txt.includes('CRLF') && /\s1\tmerhaba/.test(r.txt), r.txt);
  r = await call('fs_edit', { path: f1, old_string: 'ikinci satır\nüçüncü', new_string: 'ikinci\nDÖRDÜNCÜ' });
  check('fs_edit CRLF dosyada LF old_string', !r.isError && fs.readFileSync(f1, 'utf8') === 'merhaba çğıöşü\r\nikinci\r\nDÖRDÜNCÜ', r.txt);
  fs.writeFileSync(path.join(TMP, 'dup.txt'), 'x x x');
  r = await call('fs_edit', { path: path.join(TMP, 'dup.txt'), old_string: 'x', new_string: 'y' });
  check('fs_edit belirsiz eşleşmeyi reddeder', r.isError && r.txt.includes('3 kez'), r.txt);
  r = await call('fs_edit', { path: path.join(TMP, 'dup.txt'), old_string: 'x', new_string: '$&', replace_all: true });
  check('fs_edit replace_all + $ güvenli', fs.readFileSync(path.join(TMP, 'dup.txt'), 'utf8') === '$& $& $&', r.txt);
  r = await call('fs_write', { path: path.join(TMP, 'bad.json'), content: '{"a":' });
  check('fs_write bozuk JSON uyarır', r.txt.includes('UYARI'), r.txt);
  r = await call('fs_write', { path: path.join(TMP, 'ok.js'), content: 'const a = 1;\n' });
  check('fs_write js doğrular', r.txt.includes('node --check geçti'), r.txt);
  r = await call('fs_write', { path: path.join(TMP, 't.php'), content: '<?php\ndeclare(strict_types=1);\necho "ok";\n' });
  check('fs_write php -l', /No syntax errors/.test(r.txt), r.txt);
  r = await call('fs_glob', { pattern: '**/*.txt', path: TMP });
  check('fs_glob', r.txt.includes('a.txt'), r.txt);
  r = await call('fs_glob', { pattern: '*.{js,json}', path: TMP });
  check('fs_glob süslü parantez', r.txt.includes('ok.js') && r.txt.includes('bad.json'), r.txt);
  r = await call('fs_grep', { pattern: 'dörd', path: TMP, ignore_case: true });
  check('fs_grep TR + ignore_case', r.txt.includes('a.txt') && r.txt.includes('DÖRDÜNCÜ'), r.txt);
  r = await call('fs_list', { path: TMP, depth: 2 });
  check('fs_list', r.txt.includes('d alt/') && r.txt.includes('a.txt'), r.txt);
  const long = path.join(TMP, 'long.txt');
  fs.writeFileSync(long, Array.from({ length: 1000 }, (_, i) => `satır ${i + 1}`).join('\n'));
  r = await call('fs_read', { path: long });
  check('fs_read varsayılan 300 satır sınırı', r.txt.includes('satır 300') && !r.txt.includes('satır 301') && r.txt.includes('gösteriliyor'), r.txt.slice(-120));
  r = await call('fs_read', { path: path.join(TMP, 'nope.txt') });
  check('fs_read olmayan dosya hata döner', r.isError, r.txt);

  console.log('== araçlar (yeni adlar) ==');
  const bomFile = path.join(TMP, 'bom.php');
  fs.writeFileSync(bomFile, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('<?php echo 1;\n')]));
  r = await call('bom_fix', { path: bomFile });
  check('bom_fix tek dosyada BOM temizler', fs.readFileSync(bomFile)[0] === 0x3c, r.txt);
  r = await call('verify_code', { path: path.join(TMP, 'ok.js') });
  check('verify_code çalışır', r.txt.length > 0 && !/bulunamadı/.test(r.txt), r.txt);
  fs.writeFileSync(path.join(TMP, 'risky.php'), '<?php\n$q = "SELECT * FROM users WHERE id = " . $_GET["id"];\n$password = "supersecret123";\neval($_POST["x"]);\n');
  r = await call('scan_code', { path: path.join(TMP, 'risky.php') });
  check('scan_code riskli PHP bulgularını raporlar', /FAIL|WARN/.test(r.txt) && !/bulunamadı/.test(r.txt), r.txt);
  r = await call('audit_security', { path: path.join(TMP, 'risky.php') });
  check('audit_security çalışır', r.txt.length > 0 && !/bulunamadı/.test(r.txt), r.txt);
  fs.writeFileSync(path.join(TMP, 'p.html'), '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Test sayfası başlığı örnek</title></head><body><h1>A</h1><h3>B</h3></body></html>');
  r = await call('audit_seo', { target: path.join(TMP, 'p.html'), only: 'headings' });
  check('audit_seo başlık atlamasını bulur', /h3|H3|atla|skip|level|seviye/i.test(r.txt) && !/bulunamadı/.test(r.txt), r.txt);
  r = await call('audit_ui', { text: 'Sonuç olarak, günümüzde dijital dünyada kullanıcı deneyimi her zamankinden daha önemlidir.' });
  check('audit_ui içerik denetimi çalışır', r.txt.length > 0 && !/bulunamadı/.test(r.txt), r.txt);
  r = await call('run_tests', { language: 'node', path: TMP, mode: 'normal' });
  check('run_tests çalışır (hata mesajı vermeden döner)', r.txt.length > 0 && !/bulunamadı/.test(r.txt), r.txt.slice(0, 200));
  const AF = path.join(TMP, 'afx');
  fs.mkdirSync(path.join(AF, 'src'), { recursive: true });
  fs.mkdirSync(path.join(AF, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(AF, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(AF, 'src', 'Svc.cs'), 'public class S { public async void Fire() { var r = Task.Run(() => 1).Result; } }\n');
  fs.writeFileSync(path.join(AF, 'tests', 'MyTests.cs'), 'public class T { public async void X() { } }\n');
  fs.writeFileSync(path.join(AF, 'assets', 'core.wasm.js'), 'var a=' + 'x'.repeat(5000) + ';async void\n');
  fs.writeFileSync(path.join(AF, 'tests', 'creds.php'), '<?php\n$password = "fakepass123";\n');
  r = await call('audit_code', { path: AF });
  check('audit_code async void + blocking .Result bulur', r.txt.includes('csharp.async-void') && r.txt.includes('csharp.blocking-call'), r.txt);
  check('audit_code tests/ ve .wasm.js dosyalarını atlar (0 yanlış alarm)', !r.txt.includes('MyTests.cs') && !r.txt.includes('wasm.js') && !r.txt.includes('creds.php'), r.txt);
  r = await call('audit_code', { path: AF, includeTests: true });
  check('audit_code includeTests testleri de tarar', r.txt.includes('MyTests.cs'), r.txt);
  r = await call('scan_code', { path: AF });
  check('scan_code tests/ içindeki sahte parolada FAIL vermez', !/\[FAIL\]/.test(r.txt) && !r.txt.includes('wasm.js'), r.txt);
  r = await call('run_linters', { list: true });
  check('run_linters list kurulu/eksik gösterir', /ruff\s+(installed|missing)/.test(r.txt) && /phpstan/.test(r.txt), r.txt.slice(0, 200));
  r = await call('run_linters', { target: AF });
  check('run_linters eksik araçları SKIPPED ile atlar, çökmez', /External linters/.test(r.txt) && !r.isError, r.txt);

  console.log('== shell ==');
  r = await call('shell_run', { command: 'Write-Output "Türkçe çğıöşü İı"' });
  check('shell_run UTF-8', r.txt.includes('Türkçe çğıöşü İı') && r.txt.includes('çıkış kodu: 0'), r.txt);
  r = await call('shell_run', { command: 'exit 3' });
  check('shell_run çıkış kodu 3 + isError', r.isError && r.txt.includes('çıkış kodu: 3'), r.txt);
  const t0 = Date.now();
  r = await call('shell_run', { command: 'Start-Sleep -Seconds 20', timeout_ms: 2000 });
  check('shell_run zaman aşımı', r.isError && r.txt.includes('zaman aşımı') && Date.now() - t0 < 9000, `${Date.now() - t0}ms`);
  r = await call('shell_run', { command: 'rm -rf /' });
  check('shell_run yıkıcı komutu engeller', r.isError && r.txt.includes('Engellendi'), r.txt);
  r = await call('shell_run', { command: '1..4000 | ForEach-Object { "satir numara $_ ................" }' });
  const spillPath = (r.txt.match(/tamamı: ([^\s\]]+\.log)/) || [])[1];
  check('uzun çıktı kesilir (< 9500 karakter) ve dosyaya taşınır', r.txt.length < 9500 && spillPath && fs.existsSync(spillPath) && fs.readFileSync(spillPath, 'utf8').includes('satir numara 4000'), `${r.txt.length} ${spillPath}`);
  r = await call('shell_run', { command: '1..4 | ForEach-Object { "tick $_"; Start-Sleep -Milliseconds 700 }', background: true });
  const jobId = (r.txt.match(/job_\d+/) || [])[0];
  check('arka plan işi başlar', !!jobId, r.txt);
  await new Promise((res) => setTimeout(res, 1600));
  r = await call('shell_output', { job_id: jobId });
  const off = Number((r.txt.match(/next_offset: (\d+)/) || [])[1]);
  check('shell_output kısmi çıktı', r.txt.includes('tick 1') && off > 0, r.txt);
  await new Promise((res) => setTimeout(res, 2200));
  r = await call('shell_output', { job_id: jobId, offset: off });
  check('shell_output offset ile yalnız yeni çıktı', r.txt.includes('tick 4') && !r.txt.includes('tick 1'), r.txt);
  r = await call('shell_run', { command: 'Start-Sleep -Seconds 60', background: true });
  const j2 = (r.txt.match(/job_\d+/) || [])[0];
  await call('shell_stop', { job_id: j2 });
  await new Promise((res) => setTimeout(res, 1500));
  r = await call('shell_jobs');
  check('shell_stop işi sonlandırır', new RegExp(j2 + '.*bitti').test(r.txt), r.txt);

  console.log('== web_fetch ==');
  r = await call('web_fetch', { url: base });
  check('web_fetch HTML -> metin', r.txt.includes('Başlık: Test Sayfası') && r.txt.includes('# Merhaba Dünya') && r.txt.includes('Diğer sayfa (' + base + '/other)'), r.txt);
  r = await call('web_fetch', { url: base + '/json' });
  check('web_fetch JSON', r.txt.includes('{"ok":true}'), r.txt);
  r = await call('web_fetch', { url: 'file:///etc/passwd' });
  check('web_fetch file: reddedilir', r.isError, r.txt);

  if (!NOBROWSER) {
console.log('== browser ==');
  const first = await Promise.all([call('browser_navigate', { url: base.replace('http://', '') }), call('browser_get_text')]);
  check('ilk kullanımda eşzamanlı iki tarayıcı çağrısı (bare host:port -> http) başarılı', first.every((x) => !x.isError), first.map((x) => x.txt).join(' | '));
  r = await call('browser_navigate', { url: base });
  check('browser_navigate', !r.isError && r.txt.includes('Test Sayfası'), r.txt);
  r = await call('browser_read_page', { filter: 'interactive' });
  const refInput = (r.txt.match(/\[(ref_\d+)\] input\S* "Ara"/) || [])[1];
  const refBtn = (r.txt.match(/\[(ref_\d+)\] button "Gönder"/) || [])[1];
  check('browser_read_page ref üretir', !!refInput && !!refBtn, r.txt);
  await call('browser_type', { text: 'merhaba çğ', ref: refInput, clear: true });
  await call('browser_click', { ref: refBtn });
  r = await call('browser_get_text');
  check('tıklama + yazma sonucu sayfada', r.txt.includes('Tıklandı: merhaba çğ'), r.txt);
  r = await call('browser_eval', { script: 'Promise.resolve(21*2)' });
  check('browser_eval promise', r.txt === '42', r.txt);
  r = await call('browser_console', {});
  check('browser_console log yakalar', r.txt.includes('tiklandi-log'), r.txt);
  const shot = await rpc('tools/call', { name: 'browser_screenshot', arguments: {} });
  const img = ((shot.result || {}).content || []).find((c) => c.type === 'image');
  check('browser_screenshot PNG', img && img.mimeType === 'image/png', JSON.stringify(shot).slice(0, 200));
  r = await call('browser_close');
  check('browser_close', r.txt.includes('kapatıldı'), r.txt);

}
  } catch (e) {
    // an unresponsive server (dead) makes later assertions meaningless: report once instead of crashing on missing fixtures
    if (!dead) throw e;
    check('sunucu yanıt vermediği için sunucu grupları atlandı', false, e.message);
  }

  hookTests(check);
  componentTests(check);

  child.stdin.end();
  const exited = await Promise.race([new Promise((res) => child.on('exit', () => res(true))), new Promise((res) => setTimeout(() => res(false), 10000))]);
  if (!exited) child.kill();
  check('sunucu stdin kapanınca 10 sn içinde çıkar', exited);
  check('stderr temiz', stderr.trim() === '', stderr.slice(0, 300));

  web.close();
  cleanup();
  const secs = Math.round((Date.now() - t0) / 1000);
  if (secs > 150) console.log(`UYARI: self-test ${secs} sn sürdü (> 150 sn); yavaş bileşen testlerini kısaltın.`);
  console.log(`\nSONUÇ: ${pass} geçti, ${failCount} kaldı (${secs} sn)`);
  if (failCount) console.log('Kalanlar: ' + failures.join(' | '));
  process.exit(failCount ? 1 : 0);
})().catch((e) => { console.error('TEST ÇÖKTÜ', e); process.exit(2); });
