#!/usr/bin/env node
'use strict';

/**
 * Regression suite for the MCP server (tools/mcp_server.js, tools/mcp/*.js), the plugin hook (tools/hook.js + hooks/hooks.json)
 * and the self-test runner (tools/selftest.js).   node tools/tests/mcp.test.js [--browser]
 * Standalone: fixtures live under os.tmpdir() (ms-mcp-hook-test-*), nothing touches a real project. Groups run in parallel.
 * Fast by design (no real browser unless --browser: then one headless Edge/Chrome race check runs).
 * Escapes use String.fromCharCode / hex on purpose (some editors rewrite unicode escapes into raw characters).
 */

const { spawn, spawnSync } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const NODE = process.execPath;
const ROOT = path.resolve(__dirname, '..', '..');
const TOOLS = path.join(ROOT, 'tools');
const SERVER = path.join(TOOLS, 'mcp_server.js');
const HOOK = path.join(TOOLS, 'hook.js');
const IS_WIN = process.platform === 'win32';
const WITH_BROWSER = process.argv.includes('--browser');
const BOM_CHAR = String.fromCharCode(0xfeff);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- tiny harness
const results = [];
let pass = 0;
let failCount = 0;
const groupPromises = [];
const FAKE_CHILD = process.argv[2] === '--browser-fake'; // re-entry for the fake-browser scenario: no groups there
function group(name, fn) {
  if (FAKE_CHILD) return;
  const lines = [];
  const t = {
    check(label, cond, detail = '') {
      if (cond) { pass++; lines.push('  PASS ' + label); } else { failCount++; lines.push('  FAIL ' + label + (detail ? '  -> ' + String(detail).replace(/\s+/g, ' ').slice(0, 300) : '')); }
    },
    skip(label) { lines.push('  SKIP ' + label); }
  };
  const p = Promise.resolve().then(() => fn(t)).catch((e) => { failCount++; lines.push('  FAIL ' + name + ' (istisna)  -> ' + String(e && e.stack || e).slice(0, 400)); });
  groupPromises.push(p.then(() => { results.push({ name, lines }); }));
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-mcp-hook-test-'));
const STATE_DIR = path.join(os.tmpdir(), 'master-suite');
const hookSids = [];
function cleanup() {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ }
  try {
    for (const f of fs.readdirSync(STATE_DIR)) if (hookSids.some((s) => f.startsWith('hook-' + s))) fs.unlinkSync(path.join(STATE_DIR, f));
  } catch { /* none */ }
}
process.on('exit', cleanup);
const sub = (name) => { const d = path.join(TMP, name); fs.mkdirSync(d, { recursive: true }); return d; };

// ---------------------------------------------------------------- MCP client over stdio
class Server {
  constructor(env = {}, cwd = TMP) {
    this.child = spawn(NODE, [SERVER], { cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    this.msgs = [];
    this.waiters = [];
    this.stderr = '';
    this.badLines = [];
    this.seq = 0;
    this.exitCode = undefined;
    this.child.stderr.on('data', (d) => { this.stderr += d; });
    readline.createInterface({ input: this.child.stdout }).on('line', (l) => {
      let m;
      try { m = JSON.parse(l); } catch { this.badLines.push(l); return; }
      this.msgs.push(m);
      this.waiters = this.waiters.filter((w) => !w(m));
    });
    this.exited = new Promise((res) => this.child.on('exit', (c) => { this.exitCode = c; res(c); }));
  }

  write(x) { this.child.stdin.write((typeof x === 'string' ? x : JSON.stringify(x)) + '\n'); }

  waitFor(pred, ms = 40000) {
    const hit = this.msgs.find(pred);
    if (hit) return Promise.resolve(hit);
    return new Promise((res) => {
      const timer = setTimeout(() => { this.waiters = this.waiters.filter((w) => w !== waiter); res(null); }, ms);
      const waiter = (m) => { if (pred(m)) { clearTimeout(timer); res(m); return true; } return false; };
      this.waiters.push(waiter);
    });
  }

  rpc(method, params, ms) {
    const id = ++this.seq;
    this.write({ jsonrpc: '2.0', id, method, params });
    return this.waitFor((m) => !Array.isArray(m) && m.id === id, ms);
  }

  static toResult(r) {
    if (!r) return { timeout: true, isError: true, txt: '', content: [] };
    const res = r.result || {};
    const txt = (res.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    return { ...res, txt, error: r.error };
  }

  async call(name, args = {}, ms = 60000) { return Server.toResult(await this.rpc('tools/call', { name, arguments: args }, ms)); }

  /** Sends a tools/call without waiting; returns { id, done: Promise<result> }. */
  start(name, args = {}, ms = 60000) {
    const id = ++this.seq;
    this.write({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
    return { id, done: this.waitFor((m) => !Array.isArray(m) && m.id === id, ms).then(Server.toResult) };
  }

  async init() {
    const r = await this.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp.test', version: '1' } });
    this.write({ jsonrpc: '2.0', method: 'notifications/initialized' });
    return r;
  }

  async close() {
    this.child.stdin.end();
    const code = await Promise.race([this.exited, sleep(10000).then(() => 'timeout')]);
    if (code === 'timeout') this.child.kill();
    return code;
  }
}

const withServer = async (env, fn) => { const s = new Server(env); try { await s.init(); return await fn(s); } finally { await s.close(); } };

// ---------------------------------------------------------------- hook runner
function runHook(mode, payload) {
  const r = spawnSync(NODE, [HOOK, mode], { input: JSON.stringify(payload), encoding: 'utf8' });
  let json = null;
  try { json = JSON.parse(r.stdout); } catch { /* silent hook */ }
  return { code: r.status, out: r.stdout, ctx: json ? json.hookSpecificOutput.additionalContext : '' };
}
function runHookAsync(mode, payload) {
  return new Promise((resolve) => {
    const c = spawn(NODE, [HOOK, mode], { stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.on('close', (code) => { let ctx = ''; try { ctx = JSON.parse(out).hookSpecificOutput.additionalContext; } catch { /* silent */ } resolve({ code, out, ctx }); });
    c.stdin.end(JSON.stringify(payload));
  });
}

// ================================================================ protocol robustness
group('protocol', async (t) => {
  const s = new Server();
  await s.init(); // server is up (a loaded machine may start node slowly) before the garbage lines go in
  const base = s.msgs.length;
  const raw = ['null', '123', '"x"', '[]', '{"jsonrpc":"2.0","id":null,"method":"ping"}', '{"jsonrpc":"2.0","id":9}', '{bad json'];
  for (const l of raw) s.write(l);
  await s.waitFor(() => s.msgs.length >= base + raw.length, 20000);
  const got = s.msgs.slice(base);
  const codes = got.map((m) => m.error && m.error.code);
  t.check('7 geçersiz satır -> 7 yanıt (sessizce düşmez)', got.length === 7, JSON.stringify(got));
  t.check('null/sayı/metin/[]/id:null/metotsuz -> -32600, bozuk JSON -> -32700', codes.filter((c) => c === -32600).length === 6 && codes.filter((c) => c === -32700).length === 1, codes.join(','));
  t.check('metotsuz nesne kendi id\'siyle yanıtlanır', got.some((m) => m.id === 9 && m.error && m.error.code === -32600));
  t.check('süreç ayakta ve ping yanıtlıyor', (await s.rpc('ping', {})) && s.child.exitCode === null);
  s.write('[{"jsonrpc":"2.0","id":101,"method":"ping"},{"jsonrpc":"2.0","method":"notifications/initialized"},{"jsonrpc":"2.0","id":102,"method":"ping"}]');
  const batch = await s.waitFor((m) => Array.isArray(m) && m.length === 2);
  t.check('toplu istek (batch) tek dizi olarak yanıtlanır', batch && batch.map((x) => x.id).sort().join() === '101,102', JSON.stringify(batch));
  const before = s.msgs.length;
  s.write('[{"jsonrpc":"2.0","method":"notifications/initialized"}]');
  await sleep(400);
  t.check('yalnız bildirimli batch yanıt üretmez', s.msgs.length === before);
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8').replace(new RegExp('^' + BOM_CHAR), '')).version;
  const i1 = await s.rpc('initialize', { protocolVersion: '2025-11-25' });
  t.check('initialize 2025-11-25 eşlenir', i1.result.protocolVersion === '2025-11-25', JSON.stringify(i1));
  t.check('serverInfo.version eklenti sürümüyle aynı (' + ver + ')', i1.result.serverInfo.version === ver, i1.result.serverInfo.version);
  const i2 = await s.rpc('initialize', { protocolVersion: '1999-01-01' });
  t.check('bilinmeyen sürüm -> sunucunun en yenisi', i2.result.protocolVersion === '2025-11-25');
  const tc = await s.rpc('tools/call', { arguments: {} });
  t.check('tools/call adsız -> -32602', tc.error && tc.error.code === -32602);
  const nf = await s.rpc('no/such', {});
  t.check('bilinmeyen yöntem -32601', nf.error && nf.error.code === -32601);
  t.check('stdout kirlenmedi, stderr temiz', s.badLines.length === 0 && s.stderr.trim() === '', s.stderr + s.badLines.join('|'));
  await s.close();
});

// ================================================================ tools/list quality
group('tools/list', async (t) => {
  await withServer({}, async (s) => {
    const tools = (await s.rpc('tools/list', {})).result.tools;
    const by = (n) => tools.find((x) => x.name === n);
    const prop = (n, p) => (by(n).inputSchema.properties || {})[p] || {};
    const chars = JSON.stringify(tools).length;
    const budget = tools.length * 396;
    t.check(`araç listesi bütçesi (${chars} <= ${budget} karakter)`, chars <= budget, chars);
    t.check('her araç açıklaması <= 118 karakter (ortadan kesilmez)', tools.every((x) => x.description.length <= 118), tools.filter((x) => x.description.length > 118).map((x) => x.name).join());
    t.check('karar verdiren özellik açıklamaları korunur', !!prop('shell_run', 'timeout_ms').description && !!prop('shell_run', 'background').description && !!prop('fs_grep', 'glob').description && !!prop('fs_grep', 'context').description && !!prop('shell_output', 'offset').description && !!prop('browser_read_page', 'query').description);
    const wants = { shell_run: 'background:true', route_task: 'FIRST CALL', run_tests: 'full', bom_fix: 'mojibake', audit_seo: 'live:true', project_profile: 'write:true', browser_type: 'submit:true', audit_code: 'quick:true', fs_glob: 'include_hidden' };
    t.check('açıklamalar anahtar bayrakları söyler', Object.entries(wants).every(([n, w]) => by(n).description.includes(w)), Object.entries(wants).filter(([n, w]) => !by(n).description.includes(w)).map(([n]) => n).join());
    t.check('verify_code salt-okunur DEĞİL (build yazar), idempotent', by('verify_code').annotations.readOnlyHint === undefined && by('verify_code').annotations.idempotentHint === true && by('verify_code').annotations.destructiveHint === false);
    t.check('web_fetch salt-okunur DEĞİL (POST yapabilir)', by('web_fetch').annotations.readOnlyHint === undefined && by('web_fetch').annotations.openWorldHint === true);
    t.check('argümansız araçlar additionalProperties:false', by('shell_jobs').inputSchema.additionalProperties === false && by('browser_close').inputSchema.additionalProperties === false);
    t.check('fs_grep include_hidden var', !!prop('fs_grep', 'include_hidden').type);
  });
});

// ================================================================ argument validation
group('validation', async (t) => {
  await withServer({}, async (s) => {
    const bad = async (name, args, re, label) => { const r = await s.call(name, args); t.check(label, r.isError === true && re.test(r.txt), r.txt.slice(0, 160)); return r; };
    await bad('get_domain_guidance', { domain: '../README' }, /Geçersiz argüman/, 'get_domain_guidance enum dışı (../README) reddedilir');
    await bad('get_domain_guidance', { domain: 'nope' }, /Geçersiz argüman/, 'bilinmeyen domain isError');
    await bad('plan_task', { task: 5 }, /Geçersiz argüman: task metin olmalı/, 'plan_task task:5 -> anlaşılır hata');
    await bad('update_plan', { title: 't', steps: 'x' }, /Geçersiz argüman: steps liste olmalı/, 'update_plan steps:"x" -> anlaşılır hata');
    await bad('route_task', { task: 'x', paths: [1] }, /paths\[0\]/, 'dizi öğe türü denetlenir');
    await bad('fs_read', {}, /path zorunlu/, 'zorunlu alan eksik');
    const flag = await bad('scan_code', { path: '--help' }, /"-" ile başlayamaz/, 'scan_code path:"--help" bayrak sanılmaz');
    t.check('scan_code --help kullanım metni basılmadı', !/Usage:/.test(flag.txt));
    await bad('audit_code', { path: '--include-tests' }, /"-" ile başlayamaz/, 'audit_code path:"--include-tests" reddedilir');
    await bad('run_tests', { language: '--help', path: TMP }, /"-" ile başlayamaz/, 'run_tests language bayrak olamaz');
    const d = sub('valid');
    const ok = await s.call('fs_list', { path: d, depth: '1', include_hidden: 'false' });
    t.check('sayı/bool metin olarak gelirse çevrilir (depth:"1")', !ok.isError, ok.txt);
    const nul = await s.call('fs_list', { path: d, depth: null });
    t.check('null isteğe bağlı alan yok sayılır', !nul.isError, nul.txt);
    const unk = await s.call('no_such_tool', {});
    t.check('bilinmeyen araç isError', unk.isError === true && /Bilinmeyen araç/.test(unk.txt));
    const uiux = await s.call('audit_ui', { path: TMP, only: 'uiux' });
    t.check('audit_ui uiux kapısı uiux.js üzerinden çalışır', !uiux.isError && /UI\/UX cross-platform audit/.test(uiux.txt), uiux.txt.slice(0, 120));
  });
});

// ================================================================ async runner: stays responsive, cancel, timeout, drain
group('async', async (t) => {
  const hits = { open: 0, aborted: 0 };
  const slow = http.createServer((req, res) => {
    hits.open++;
    const timer = setTimeout(() => { try { res.end('<html><head><title>yavas</title></head><body>ok</body></html>'); } catch { /* closed */ } }, 4000);
    res.on('close', () => { clearTimeout(timer); if (!res.writableFinished) hits.aborted++; });
  });
  await new Promise((r) => slow.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${slow.address().port}/`;
  try {
    await withServer({}, async (s) => {
      const t0 = Date.now();
      const job = s.start('audit_security', { url });
      let jobDone = false;
      job.done.then(() => { jobDone = true; });
      await sleep(600);
      const p0 = Date.now();
      const ping = await s.rpc('ping', {}, 3000);
      t.check('uzun denetim sürerken ping hemen yanıtlanır (sunucu bloklanmaz)', ping && !jobDone && Date.now() - p0 < 2500, `${Date.now() - p0} ms, jobDone=${jobDone}`);
      const r = await job.done;
      t.check('denetim sonunda tam yanıt gelir', !r.timeout && r.txt.length > 0 && Date.now() - t0 >= 3500, r.txt.slice(0, 120));

      const before = hits.aborted;
      const c = s.start('audit_security', { url });
      await sleep(700);
      s.write({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: c.id, reason: 'test' } });
      let waited = 0;
      while (hits.aborted === before && waited < 3000) { await sleep(100); waited += 100; }
      t.check('notifications/cancelled alt süreci sonlandırır (bağlantı kapandı)', hits.aborted === before + 1, `aborted=${hits.aborted - before}`);
      await sleep(4500);
      t.check('iptal edilen istek için yanıt gönderilmez', !s.msgs.some((m) => !Array.isArray(m) && m.id === c.id));
      t.check('iptal sonrası sunucu sağlam', !!(await s.rpc('ping', {}, 3000)) && s.stderr.trim() === '', s.stderr);
    });
    await withServer({ MASTER_SUITE_TOOL_TIMEOUT_MS: '1500' }, async (s) => {
      const before = hits.aborted;
      const t0 = Date.now();
      const r = await s.call('audit_security', { url });
      t.check('araç zaman aşımı: isError + "Zaman aşımı" ve hızlı dönüş', r.isError === true && /Zaman aşımı/.test(r.txt) && Date.now() - t0 < 3900, `${Date.now() - t0} ms ${r.txt.slice(0, 100)}`);
      await sleep(600);
      t.check('zaman aşımında süreç ağacı öldürülür', hits.aborted === before + 1, `aborted=${hits.aborted - before}`);
    });
    const fast = http.createServer((req, res) => { setTimeout(() => res.end('merhaba-gecikmeli'), 700); });
    await new Promise((r) => fast.listen(0, '127.0.0.1', r));
    {
      const s = new Server();
      await s.init();
      const job = s.start('web_fetch', { url: `http://127.0.0.1:${fast.address().port}/` });
      s.child.stdin.end(); // client sends a request and closes stdin at once
      const code = await Promise.race([s.exited, sleep(15000).then(() => 'timeout')]);
      const r = await job.done;
      t.check('stdin kapanınca bekleyen istek yanıtlanır, sonra çıkış 0', code === 0 && r.txt.includes('merhaba-gecikmeli'), `exit=${code} ${r.txt.slice(0, 80)}`);
    }
    fast.close();
  } finally { slow.close(); }
});

// ================================================================ shell guard (pure)
group('shell guard', async (t) => {
  const { dangerReason } = require(path.join(TOOLS, 'mcp', 'shell_tools.js'));
  const blocked = [
    'rm -rf /', 'rm -rf /*', 'rm -rf ~/', 'rm -rf "/"', "rm -rf '/'", 'rm -r -f /', 'rm --recursive --force /', 'rm -rf $HOME/', 'rm -rf ${HOME}', 'rm -rf *',
    'sudo rm -rf --no-preserve-root /', 'env X=1 rm -rf /', 'echo hi; rm -rf /', 'bash -c "rm -rf /"', 'sh -c \'rm -rf /\'',
    'Remove-Item C:\\ -Recurse -Force', 'Remove-Item -Recurse -Force $env:USERPROFILE', 'Remove-Item -Recurse -Force C:\\Users', 'Remove-Item -Force -Recurse -Path "C:\\"', 'ri -r -fo C:\\',
    'rm -r -fo C:\\', 'rd /s /q C:\\Users', 'rd /s /q "C:\\"', 'rmdir /s /q c:/', 'del /f /s /q C:\\*', 'erase /s /q D:\\',
    'cmd /c "rd /s /q C:\\"', 'pwsh -NoProfile -Command "Remove-Item C:\\ -Recurse"', 'Get-Date; Remove-Item -Recurse -Force "C:\\"', 'iex "Remove-Item C:\\ -Recurse"',
    'Format-Volume -DriveLetter D -Force', 'Clear-Disk -Number 1 -RemoveData', 'diskpart', 'format C: /q', 'FORMAT d:', 'mkfs.ext4 /dev/sda1', 'mkfs -t ext4 /dev/sdb', 'dd if=/dev/zero of=/dev/sda bs=1M',
    ':(){ :|:& };:', 'pwsh -EncodedCommand AAAA', 'powershell -enc AAAA', 'powershell.exe -NoProfile -ec AAAA'
  ];
  const allowed = [
    'dotnet format C:\\Users\\x\\proj.sln --verify-no-changes', 'clang-format C:\\src\\a.cpp', 'echo mkfs notes', 'git commit -m "format C: and rm -rf /"', 'grep -r "rm -rf /" .', 'Write-Output "Remove-Item C:\\ -Recurse"',
    'rm -rf node_modules', 'rm -rf ./build', 'rm -rf /tmp/build', 'rm -f /tmp/x.log', 'rm file.txt', 'rm -rf /home/user/proj/out', 'Remove-Item -Recurse -Force .\\bin', 'Remove-Item C:\\Users\\me\\proj\\bin -Recurse',
    'del /q file.txt', 'rd /s /q build', 'Get-ChildItem C:\\ | Select-Object -First 3', 'dir C:\\Users', 'npm run format', 'dotnet build -c Release', 'pwsh -NoProfile -ExecutionPolicy Bypass -File build.ps1',
    'powershell -ExecutionPolicy Bypass -File x.ps1', 'bash -c "echo hello"', 'cmd /c dir', 'docker system prune -f'
  ];
  const wrongBlocked = blocked.filter((c) => !dangerReason(c));
  t.check(`yıkıcı komutların hepsi engellenir (${blocked.length})`, wrongBlocked.length === 0, 'kaçan: ' + wrongBlocked.join(' || '));
  const falseAlarm = allowed.filter((c) => dangerReason(c));
  t.check(`meşru komutlar engellenmez (${allowed.length})`, falseAlarm.length === 0, 'yanlış alarm: ' + falseAlarm.map((c) => c + ' => ' + dangerReason(c)).join(' || '));
});

// ================================================================ shell_run behaviour
group('shell_run', async (t) => {
  if (!IS_WIN) { t.skip('shell_run testleri PowerShell/cmd gerektirir (yalnız Windows)'); return; }
  const dir = sub('shell');
  await withServer({}, async (s) => {
    // 1. a descendant keeping the pipe open must not hold the call until it exits
    const kid = 'require("child_process").spawn(process.execPath,["-e","setTimeout(()=>{},7000)"],{detached:true,stdio:"inherit"}).unref();console.log("spawned")';
    fs.writeFileSync(path.join(dir, 'kid.js'), kid);
    let t0 = Date.now();
    let r = await s.call('shell_run', { command: `node kid.js`, cwd: dir, timeout_ms: 6000 });
    t.check('arka plan torunu borusunu tutsa da shell_run hemen döner (7 sn beklemez)', Date.now() - t0 < 6000 && r.txt.includes('spawned') && r.txt.includes('arka planda süreç kaldı') && !r.isError && r.txt.includes('çıkış kodu: 0'), `${Date.now() - t0} ms ${r.txt.slice(0, 200)}`);
    // 2. real timeout kills the tree and returns promptly
    t0 = Date.now();
    r = await s.call('shell_run', { command: 'Start-Sleep -Seconds 30', timeout_ms: 1500 });
    t.check('timeout_ms dolunca süreç ağacı öldürülür ve çağrı hemen döner', r.isError && r.txt.includes('zaman aşımı') && Date.now() - t0 < 6000, `${Date.now() - t0} ms ${r.txt.slice(0, 120)}`);
    // 3. cancellation kills the shell: its delayed side effect never happens
    const marker = path.join(dir, 'marker.txt');
    const job = s.start('shell_run', { command: `Start-Sleep -Seconds 4; Set-Content -Path '${marker}' -Value x` });
    await sleep(1200);
    s.write({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: job.id } });
    await sleep(5200);
    t.check('notifications/cancelled shell_run\'ı durdurur (yan etki oluşmaz) ve yanıt gelmez', !fs.existsSync(marker) && !s.msgs.some((m) => !Array.isArray(m) && m.id === job.id));
    // 4. long output: ONE spill note, bounded size
    r = await s.call('shell_run', { command: '1..3000 | ForEach-Object { "line-$_ xxxxxxxxxxxxxxxxxxxxxxxx" }' });
    const notes = (r.txt.match(/\[\.\.\. /g) || []).length;
    t.check('uzun stdout tek kez kısaltılır (tek not, <= 8400 karakter)', notes === 1 && r.txt.length <= 8400 && r.txt.includes('line-3000'), `notes=${notes} len=${r.txt.length}`);
    const spillPath = (r.txt.match(/tamamı: ([^\s\]]+\.log)/) || [])[1];
    t.check('spill dosyası tam çıktıyı tutar', spillPath && fs.existsSync(spillPath) && fs.readFileSync(spillPath, 'utf8').includes('line-1 '), spillPath);
    r = await s.call('shell_run', { command: '1..3000 | ForEach-Object { "out-$_ yyyyyyyyyyyyyyyyyyyyyyyy" }; 1..800 | ForEach-Object { [Console]::Error.WriteLine("err-$_ zzzzzzzzzzzzzzzzzzzzzzzz") }' });
    t.check('stdout+stderr birlikte sınırı aşmaz (<= 8400, <= 2 not)', r.txt.length <= 8400 && (r.txt.match(/\[\.\.\. /g) || []).length <= 2 && r.txt.includes('[stderr]'), `len=${r.txt.length}`);
    // 5. exit codes
    r = await s.call('shell_run', { command: 'cmd /c exit 3' });
    t.check('yerel komut çıkış kodu korunur (cmd /c exit 3 -> 3)', r.isError && r.txt.includes('çıkış kodu: 3'), r.txt);
    r = await s.call('shell_run', { command: 'Get-Item .\\yok_boyle_dosya_zzz' });
    t.check('başarısız cmdlet -> sıfır olmayan kod + isError', r.isError && !r.txt.includes('çıkış kodu: 0'), r.txt.slice(-120));
    r = await s.call('shell_run', { command: 'Write-Output ok' });
    t.check('başarılı komut -> kod 0, isError yok', !r.isError && r.txt.includes('çıkış kodu: 0'), r.txt);
    r = await s.call('shell_run', { command: 'exit 5' });
    t.check('açık exit 5 korunur', r.txt.includes('çıkış kodu: 5'), r.txt);
    // 6. cmd mode: UTF-8 output, operators and exit codes survive the nested form
    fs.mkdirSync(path.join(dir, 'yap' + String.fromCharCode(0x131)), { recursive: true });
    r = await s.call('shell_run', { shell: 'cmd', command: 'dir /b "' + dir + '"' });
    t.check('cmd: dizin adındaki ı doğru çıkar', r.txt.includes('yap' + String.fromCharCode(0x131)), r.txt);
    r = await s.call('shell_run', { shell: 'cmd', command: 'echo yap' + String.fromCharCode(0x131) + ' ' + String.fromCharCode(0x15f) + ' & echo ikinci' });
    t.check('cmd: echo UTF-8 + & operatörü', r.txt.includes('yap' + String.fromCharCode(0x131) + ' ' + String.fromCharCode(0x15f)) && r.txt.includes('ikinci'), r.txt);
    r = await s.call('shell_run', { shell: 'cmd', command: 'echo "q" | findstr q' });
    t.check('cmd: boru ve tırnak korunur', r.txt.includes('"q"') && r.txt.includes('çıkış kodu: 0'), r.txt);
    r = await s.call('shell_run', { shell: 'cmd', command: 'exit /b 7' });
    t.check('cmd: çıkış kodu 7 korunur', r.isError && r.txt.includes('çıkış kodu: 7'), r.txt);
    // 7. guard end to end
    r = await s.call('shell_run', { command: 'rm -rf /' });
    t.check('rm -rf / engellenir', r.isError && r.txt.includes('Engellendi'));
    r = await s.call('shell_run', { command: 'clang-format C:\\yok\\a.cpp' });
    t.check('clang-format C:\\... yanlış alarm vermez', !r.txt.includes('Engellendi'), r.txt.slice(0, 120));
    t.check('stderr temiz', s.stderr.trim() === '', s.stderr);
  });
});

// ================================================================ filesystem tools
group('fs', async (t) => {
  const dir = sub('fs');
  const P = (...a) => path.join(dir, ...a);
  await withServer({}, async (s) => {
    // non-UTF-8 (Windows-1254) file: read warns, edit refuses and changes nothing
    const legacy = Buffer.concat([Buffer.from('<?php\n$a = "'), Buffer.from([0xfe, 0xf0, 0xfd, 0xdd, 0xd0, 0xde, 0xfc, 0xf6, 0xe7]), Buffer.from('"; // TODO\n$b = 2;\n')]);
    fs.writeFileSync(P('legacy.php'), legacy);
    let r = await s.call('fs_read', { path: P('legacy.php') });
    t.check('fs_read Windows-1254 dosyayı UYARI ile doğru gösterir', r.txt.includes('UYARI: UTF-8 değil') && r.txt.includes(String.fromCharCode(0x15f, 0x11f, 0x131, 0x130, 0x11e, 0x15e, 0xfc, 0xf6, 0xe7)), r.txt.slice(0, 200));
    r = await s.call('fs_edit', { path: P('legacy.php'), old_string: 'TODO', new_string: 'DONE' });
    t.check('fs_edit geçersiz UTF-8 dosyayı reddeder ve hiçbir şey yazmaz', r.isError && /geçerli UTF-8 değil/.test(r.txt) && Buffer.compare(fs.readFileSync(P('legacy.php')), legacy) === 0, r.txt.slice(0, 160));
    r = await s.call('fs_grep', { pattern: String.fromCharCode(0x11f), path: dir, glob: 'legacy.php' });
    t.check('fs_grep Windows-1254 dosyada Türkçe harfi bulur ve not düşer', r.txt.includes('legacy.php:2:') && r.txt.includes('Windows-1254 varsayıldı'), r.txt);

    // UTF-16LE BOM file round trip
    const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('merhaba ' + String.fromCharCode(0x11f) + '\r\nsat' + String.fromCharCode(0x131) + 'r iki\r\n', 'utf16le')]);
    fs.writeFileSync(P('u16.reg'), u16);
    r = await s.call('fs_read', { path: P('u16.reg') });
    t.check('fs_read UTF-16LE BOM dosyayı okur (ikili saymaz)', !r.isError && r.txt.includes('UTF-16LE') && r.txt.includes('merhaba ' + String.fromCharCode(0x11f)), r.txt);
    r = await s.call('fs_edit', { path: P('u16.reg'), old_string: 'iki', new_string: 'DORT' });
    const after = fs.readFileSync(P('u16.reg'));
    t.check('fs_edit UTF-16LE dosyada kodlama + BOM korunur', !r.isError && after[0] === 0xff && after[1] === 0xfe && after.subarray(2).toString('utf16le').includes('sat' + String.fromCharCode(0x131) + 'r DORT\r\n'), r.txt);

    // BOM policy by file type
    const ps = Buffer.concat([BOM, Buffer.from('Write-Output "' + String.fromCharCode(0x15f, 0x11f, 0x131) + '"\r\n# eski\r\n')]);
    fs.writeFileSync(P('s.ps1'), ps);
    r = await s.call('fs_edit', { path: P('s.ps1'), old_string: 'eski', new_string: 'yeni' });
    t.check('fs_edit .ps1 BOM\'unu korur (PowerShell 5.1 için gerekli)', !r.isError && Buffer.compare(fs.readFileSync(P('s.ps1')).subarray(0, 3), BOM) === 0);
    fs.writeFileSync(P('b.php'), Buffer.concat([BOM, Buffer.from('<?php echo 1; // eski\n')]));
    r = await s.call('fs_edit', { path: P('b.php'), old_string: 'eski', new_string: 'yeni' });
    t.check('fs_edit .php BOM\'unu siler', !r.isError && fs.readFileSync(P('b.php'))[0] === 0x3c);
    r = await s.call('fs_write', { path: P('w.csv'), content: BOM_CHAR + 'ad;soyad\n' });
    t.check('fs_write .csv başındaki BOM\'u yazar (Excel UTF-8)', Buffer.compare(fs.readFileSync(P('w.csv')).subarray(0, 3), BOM) === 0, r.txt);
    r = await s.call('fs_write', { path: P('w.php'), content: BOM_CHAR + '<?php echo 1;\n' });
    t.check('fs_write .php başındaki BOM\'u siler', fs.readFileSync(P('w.php'))[0] === 0x3c && /BOM'suz/.test(r.txt), r.txt);
    r = await s.call('fs_write', { path: P('.htaccess'), content: BOM_CHAR + 'RewriteEngine On\nRewriteRule ^a$ b [L]\n' });
    t.check('fs_write .htaccess BOM\'suz (Apache 500 verir)', fs.readFileSync(P('.htaccess'))[0] === 0x52);

    // grep modes
    for (let i = 0; i < 10; i++) fs.writeFileSync(P(`m${i}.txt`), Array.from({ length: 30 }, () => 'needle here').join('\n'));
    fs.writeFileSync(P('big.txt'), Array.from({ length: 500 }, (_, i) => `needle ${i}`).join('\n'));
    r = await s.call('fs_grep', { pattern: 'needle', path: dir, glob: 'm*.txt', output_mode: 'files' });
    t.check('fs_grep files: 10 dosyanın hepsi (satır sınırı dosyaları düşürmez)', r.txt.split('\n').filter((l) => /^m\d\.txt$/.test(l)).length === 10, r.txt);
    r = await s.call('fs_grep', { pattern: 'needle', path: P('big.txt'), output_mode: 'count' });
    t.check('fs_grep count: 500 (sessiz 100 sınırı yok)', /big\.txt: 500/.test(r.txt), r.txt);
    r = await s.call('fs_grep', { pattern: 'needle', path: dir, glob: 'm*.txt', output_mode: 'files', max_results: 3 });
    t.check('fs_grep files max_results dosya sayısını sınırlar ve not düşer', r.txt.split('\n').filter((l) => /^m\d\.txt$/.test(l)).length === 3 && r.txt.includes('sınırına ulaşıldı'), r.txt);
    r = await s.call('fs_grep', { pattern: 'needle', path: P('big.txt') });
    t.check('fs_grep content: 100 satır + sınır notu', r.txt.split('\n').filter((l) => l.startsWith('big.txt:')).length === 100 && r.txt.includes('sınırına ulaşıldı'));

    // hidden files
    fs.mkdirSync(P('site', '.github'), { recursive: true });
    fs.writeFileSync(P('site', '.htaccess'), 'RewriteRule ^a$ b [L]\n');
    fs.writeFileSync(P('site', '.env'), 'APP_KEY=abc\n');
    fs.writeFileSync(P('site', '.github', 'ci.yml'), 'name: RewriteRule\n');
    fs.writeFileSync(P('site', 'index.php'), '<?php // RewriteRule\n');
    r = await s.call('fs_grep', { pattern: 'RewriteRule', path: P('site') });
    t.check('fs_grep .htaccess dosyasını görür, .github dizinini varsayılan görmez', r.txt.includes('.htaccess:1:') && r.txt.includes('index.php') && !r.txt.includes('ci.yml'), r.txt);
    r = await s.call('fs_grep', { pattern: 'RewriteRule', path: P('site'), include_hidden: true });
    t.check('fs_grep include_hidden:true .github içini de tarar', r.txt.includes('ci.yml'), r.txt);
    r = await s.call('fs_glob', { pattern: '.htaccess', path: P('site') });
    t.check('fs_glob ".htaccess" bulunur', r.txt.includes('.htaccess') && !r.txt.includes('Eşleşme yok'), r.txt);
    r = await s.call('fs_glob', { pattern: '.env*', path: P('site') });
    t.check('fs_glob ".env*" bulunur', r.txt.includes('.env'), r.txt);
    r = await s.call('fs_glob', { pattern: '**/*.yml', path: P('site') });
    t.check('fs_glob nokta-dizin içi varsayılan görünmez', r.txt.includes('Eşleşme yok'), r.txt);

    // read cap + paging
    fs.writeFileSync(P('wide.txt'), Array.from({ length: 300 }, (_, i) => `${i + 1}:` + 'w'.repeat(1990)).join('\n'));
    r = await s.call('fs_read', { path: P('wide.txt') });
    t.check('fs_read toplam gövde ~30000 karakterle sınırlı (+ devam: offset)', r.txt.length < 31500 && /devam: offset=\d+/.test(r.txt), `len=${r.txt.length}`);
    const next = Number((r.txt.match(/devam: offset=(\d+)/) || [])[1]);
    r = await s.call('fs_read', { path: P('wide.txt'), offset: next, limit: 100000 });
    t.check('fs_read devam ofsetiyle sayfalanır; limit 100000 kırpılır', r.txt.length < 31500 && r.txt.includes(`${next}\t${next}:`), `len=${r.txt.length}`);
  });
});

// separate group: many files (created lazily so the group above stays simple)
group('fs-glob-limit', async (t) => {
  const dir = sub('globs');
  for (let i = 0; i < 620; i++) fs.writeFileSync(path.join(dir, `${'n'.repeat(55)}${i}.cs`), '');
  await withServer({}, async (s) => {
    const r = await s.call('fs_glob', { pattern: '**/*.cs', path: dir, limit: 100000 });
    const listed = r.txt.split('\n').filter((l) => l.endsWith('.cs')).length;
    t.check('fs_glob limit 500 ile kırpılır (620 dosya var)', listed === 500 && r.txt.startsWith('620 dosya (ilk 500)'), `listed=${listed} ${r.txt.slice(0, 40)}`);
    t.check('fs_glob sonucu makul boyutta (<= 40000)', r.txt.length < 40000, r.txt.length);
  });
});

group('fs-verify', async (t) => {
  const dir = sub('verify');
  await withServer({}, async (s) => {
    let r = await s.call('fs_write', { path: path.join(dir, 'tsconfig.json'), content: '{\n // comment\n "compilerOptions": { "strict": true, /* x */ "target": "ES2020", },\n}\n' });
    t.check('fs_write tsconfig.json (yorum + sondaki virgül) yanlış uyarı vermez', !/UYARI/.test(r.txt) && /JSONC geçerli/.test(r.txt), r.txt);
    r = await s.call('fs_write', { path: path.join(dir, 'tsconfig.json'), content: '{ "a": ' });
    t.check('bozuk tsconfig.json yine uyarılır', /UYARI/.test(r.txt), r.txt);
    r = await s.call('fs_write', { path: path.join(dir, 'x.json'), content: '{ "a": 1, }' });
    t.check('sıradan .json\'da sondaki virgül hâlâ uyarılır', /UYARI/.test(r.txt), r.txt);
    r = await s.call('fs_write', { path: path.join(dir, 'ok.json'), content: '{ "a": "//not-comment" }' });
    t.check('dizge içindeki // yorum sanılmaz', /JSON geçerli/.test(r.txt), r.txt);
  });
});

// ================================================================ allowed roots
group('allowed roots', async (t) => {
  const base = sub('roots');
  const allowed = path.join(base, 'allowed');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(allowed, { recursive: true });
  fs.mkdirSync(path.join(outside, 'proj'), { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'TOPSECRET\n');
  fs.writeFileSync(path.join(outside, 'bom.php'), Buffer.concat([BOM, Buffer.from('<?php echo 1;\n')]));
  fs.writeFileSync(path.join(outside, 'risky.php'), '<?php\neval($_POST["x"]);\n');
  fs.writeFileSync(path.join(allowed, 'ok.txt'), 'icerde\n');
  const link = path.join(allowed, 'link');
  let linked = true;
  try { fs.symlinkSync(outside, link, 'junction'); } catch { linked = false; }
  await withServer({ MASTER_SUITE_ALLOWED_ROOTS: allowed }, async (s) => {
    let r = await s.call('fs_read', { path: path.join(allowed, 'ok.txt') });
    t.check('izinli kök içi okuma çalışır', !r.isError && r.txt.includes('icerde'), r.txt);
    const longForm = fs.realpathSync.native(path.join(allowed, 'ok.txt'));
    r = await s.call('fs_read', { path: longForm });
    t.check('8.3/uzun ad biçimi aynı izinli kökü gösterir', !r.isError && r.txt.includes('icerde'), r.txt);
    r = await s.call('fs_read', { path: path.join(outside, 'secret.txt') });
    t.check('kök dışı okuma reddedilir', r.isError && /izinli kökler/.test(r.txt), r.txt);
    if (!linked) { t.skip('junction oluşturulamadı: junction testleri atlandı'); }
    else {
      r = await s.call('fs_read', { path: path.join(link, 'secret.txt') });
      t.check('junction ile kaçış: fs_read reddedilir', r.isError && !r.txt.includes('TOPSECRET'), r.txt);
      r = await s.call('fs_write', { path: path.join(link, 'planted.txt'), content: 'x' });
      t.check('junction ile kaçış: fs_write reddedilir ve dosya oluşmaz', r.isError && !fs.existsSync(path.join(outside, 'planted.txt')), r.txt);
      r = await s.call('fs_list', { path: link });
      t.check('junction ile kaçış: fs_list reddedilir', r.isError, r.txt);
      r = await s.call('fs_grep', { pattern: 'TOPSECRET', path: link });
      t.check('junction ile kaçış: fs_grep reddedilir', r.isError && !r.txt.includes('TOPSECRET'), r.txt);
      r = await s.call('shell_run', { command: 'Get-Content secret.txt', cwd: link });
      t.check('shell_run cwd junction ile kaçamaz', r.isError && !r.txt.includes('TOPSECRET'), r.txt);
      r = await s.call('project_status', { project: link });
      t.check('project_status junction kaçışı reddedilir', r.isError && /izinli kökler/.test(r.txt), r.txt);
    }
    r = await s.call('bom_fix', { path: path.join(outside, 'bom.php') });
    t.check('bom_fix kök dışını reddeder ve BOM\'a dokunmaz', r.isError && fs.readFileSync(path.join(outside, 'bom.php'))[0] === 0xef, r.txt);
    r = await s.call('scan_code', { path: path.join(outside, 'risky.php') });
    t.check('scan_code kök dışını reddeder', r.isError && /izinli kökler/.test(r.txt), r.txt);
    r = await s.call('log_devir', { project: path.join(outside, 'proj'), action: 'x' });
    t.check('log_devir kök dışına docs/devir.md yazmaz', r.isError && !fs.existsSync(path.join(outside, 'proj', 'docs')), r.txt);
    r = await s.call('log_devir', { action: 'x' });
    t.check('log_devir proje verilmezse cwd de denetlenir (cwd kök dışı)', r.isError, r.txt);
    r = await s.call('browser_navigate', { url: 'file:///' + secretUrlPath(outside) });
    t.check('tarayıcı kök sınırı varken file: açmaz', r.isError && /ALLOWED_ROOTS/.test(r.txt), r.txt);
    r = await s.call('browser_tabs', { action: 'new', url: 'file:///' + secretUrlPath(outside) });
    t.check('browser_tabs new de file: açmaz', r.isError && /ALLOWED_ROOTS/.test(r.txt), r.txt);
  });
  function secretUrlPath(dir) { return path.join(dir, 'secret.txt').replace(/\\/g, '/'); }
});

// ================================================================ web_fetch
group('web_fetch', async (t) => {
  let streamed = 0;
  const win1254 = (s) => Buffer.from(s.split('').map((ch) => ({ 'ğ': 0xf0, 'ü': 0xfc, 'ş': 0xfe, 'ç': 0xe7, 'ö': 0xf6, 'ı': 0xfd, 'İ': 0xdd, 'Ş': 0xde, 'Ğ': 0xd0 }[ch] || ch.charCodeAt(0))));
  const srv = http.createServer((req, res) => {
    const u = req.url;
    const html = (b) => { res.setHeader('content-type', 'text/html'); res.end(b); };
    if (u === '/meta1254') html(Buffer.concat([Buffer.from('<meta charset="windows-1254"><title>'), win1254('ğüşçöıİŞĞ'), Buffer.from('</title><p>'), win1254('şçğ'), Buffer.from('</p>')]));
    else if (u === '/metaiso') html(Buffer.concat([Buffer.from('<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-9"><p>'), win1254('ğüşçöı'), Buffer.from('</p>')]));
    else if (u === '/entities') html('<p>a&mdash;b &ndash; &hellip; &rsquo; &euro; &gbreve; &scedil; &imath; &Idot; &raquo; &bull;</p>');
    else if (u === '/stream') {
      res.setHeader('content-type', 'text/plain');
      const chunk = Buffer.alloc(1 << 20, 97);
      const pump = () => { while (!res.destroyed) { streamed += chunk.length; if (!res.write(chunk)) { res.once('drain', pump); return; } } };
      res.on('close', () => { streamed = streamed || 1; });
      pump();
    } else if (u === '/post') { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { res.setHeader('content-type', 'text/plain'); res.end(`got ${req.method} ${b}`); }); }
    else if (u === '/redir') { res.statusCode = 302; res.setHeader('location', '/final'); res.end(); }
    else if (u === '/redir-ll') { res.statusCode = 302; res.setHeader('location', 'http://169.254.169.254/latest/meta-data'); res.end(); }
    else if (u === '/loop') { res.statusCode = 302; res.setHeader('location', '/loop'); res.end(); }
    else if (u === '/redir-post') { res.statusCode = 303; res.setHeader('location', '/final'); res.end(); }
    else if (u === '/final') { res.setHeader('content-type', 'text/plain'); res.end(`final ${req.method} auth=${req.headers.authorization || 'yok'}`); }
    else { res.statusCode = 404; res.end('yok'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await withServer({}, async (s) => {
      let r = await s.call('web_fetch', { url: base + '/meta1254' });
      t.check('<meta charset="windows-1254"> sayfası doğru çözülür', r.txt.includes('ğüşçöıİŞĞ') && r.txt.includes('şçğ'), r.txt);
      r = await s.call('web_fetch', { url: base + '/metaiso' });
      t.check('http-equiv iso-8859-9 doğru çözülür', r.txt.includes('ğüşçöı'), r.txt);
      r = await s.call('web_fetch', { url: base + '/entities' });
      t.check('yaygın adlandırılmış varlıklar çözülür', ['a—b', '–', '…', '’', '€', 'ğ', 'ş', 'ı', 'İ', '»', '•'].every((x) => r.txt.includes(x)) && !/&[a-z]+;/i.test(r.txt.split('\n').slice(2).join('\n')), r.txt);
      r = await s.call('web_fetch', { url: base + '/stream', max_chars: 600, timeout_ms: 20000 });
      await sleep(300);
      t.check('sonsuz gövde 5 MB\'ta kesilir (bellek şişmez)', /kesildi/.test(r.txt) && streamed < 40 * 1024 * 1024, `streamed=${Math.round(streamed / 1048576)} MB ${r.txt.slice(0, 120)}`);
      r = await s.call('web_fetch', { url: base + '/post', method: 'post', body: 'a=1' });
      t.check('POST gövdeyle gider', r.txt.includes('got POST a=1'), r.txt);
      r = await s.call('web_fetch', { url: base + '/redir', headers: { Authorization: 'Bearer x' } });
      t.check('yönlendirme izlenir (aynı kökende Authorization korunur)', r.txt.includes('final GET auth=Bearer x') && r.txt.includes('/final'), r.txt);
      r = await s.call('web_fetch', { url: base + '/redir-post', method: 'POST', body: 'zzz' });
      t.check('303 sonrası POST -> GET', r.txt.includes('final GET'), r.txt);
      r = await s.call('web_fetch', { url: base + '/loop' });
      t.check('yönlendirme döngüsü 5 sıçramada kesilir', r.isError && /Çok fazla yönlendirme/.test(r.txt), r.txt);
      r = await s.call('web_fetch', { url: base + '/redir-ll' });
      t.check('yönlendirme 169.254.169.254\'e çıkarsa engellenir', r.isError && /Engellendi/.test(r.txt), r.txt);
      r = await s.call('web_fetch', { url: 'http://169.254.169.254/latest/meta-data/' });
      t.check('doğrudan bulut metadata adresi engellenir', r.isError && /Engellendi/.test(r.txt), r.txt);
      r = await s.call('web_fetch', { url: 'http://[fd00:ec2::254]/' });
      t.check('IPv6 metadata adresi engellenir', r.isError && /Engellendi/.test(r.txt), r.txt);
      r = await s.call('web_fetch', { url: base + '/final' });
      t.check('loopback hâlâ serbest', !r.isError && r.txt.includes('final GET'), r.txt);
      r = await s.call('web_fetch', { url: base + '/final', method: 'GET /x' });
      t.check('geçersiz HTTP yöntemi reddedilir', r.isError && /Geçersiz HTTP yöntemi/.test(r.txt), r.txt);
      r = await s.call('web_fetch', { url: 'file:///etc/passwd' });
      t.check('file: reddedilir', r.isError);
    });
    await withServer({ MASTER_SUITE_ALLOW_LINK_LOCAL: '1' }, async (s) => {
      const r = await s.call('web_fetch', { url: 'http://169.254.169.254/', timeout_ms: 1000 });
      t.check('MASTER_SUITE_ALLOW_LINK_LOCAL=1 engeli kaldırır (ağ hatası olabilir, "Engellendi" olmaz)', !/Engellendi/.test(r.txt), r.txt.slice(0, 100));
    });
  } finally { srv.close(); }
});

// ================================================================ hook
group('hook', async (t) => {
  const dir = sub('hook');
  const SID = 'mcptest' + process.pid;
  hookSids.push(SID, SID + 'r');
  const write = (name, buf) => { const f = path.join(dir, name); fs.writeFileSync(f, buf || 'x\n'); return f; };
  const read = (sid, file, tool = 'Read') => runHook('post', { session_id: sid, tool_name: tool, cwd: dir, tool_input: { file_path: file } });

  // 1. nothing above Claude Code's 10,000 character cap, nothing lost
  const exts = ['a.html', 'a.css', 'a.vue', 'a.jsx', 'a.tsx', 'a.blade.php', 'a.php', 'a.ts', 'a.js', 'a.cs', 'a.py', 'a.sql', 'Dockerfile', 'a.yml'];
  const sizes = {};
  for (const e of exts) { const sid = SID + e.replace(/\W/g, ''); hookSids.push(sid); const f = write(e); for (let k = 0; k < 3; k++) { const r = read(sid, f); sizes[e] = Math.max(sizes[e] || 0, r.ctx.length); } }
  t.check('hiçbir enjeksiyon 10000 karakteri aşmaz', Math.max(...Object.values(sizes)) <= 10000, JSON.stringify(sizes));
  let sid = SID + 'html';
  hookSids.push(sid);
  let f = write('p1.html');
  let r1 = read(sid, f);
  const has = (ctx, rule) => ctx.includes('[master-suite ' + rule + ' '); // header marker: html.md itself mentions seo.md in its text
  t.check('.html ilk dokunuş html.md yükler', has(r1.ctx, 'rules/code/html.md') && !has(r1.ctx, 'rules/code/seo.md'), r1.ctx.slice(0, 80));
  let r2 = read(sid, write('p2.html'));
  t.check('seo.md sığmadığı için işaretlenmez, sonraki dokunuşta gelir', has(r2.ctx, 'rules/code/seo.md') && r2.ctx.length <= 10000 && !has(r2.ctx, 'rules/code/html.md'), r2.ctx.slice(0, 80));
  let r3 = read(sid, write('p3.html'));
  t.check('html ve seo yüklendikten sonra ui-ux kuralı gelir', has(r3.ctx, 'rules/design/ui-ux.md') && !has(r3.ctx, 'rules/code/html.md') && !has(r3.ctx, 'rules/code/seo.md'), r3.ctx.slice(0, 80));
  sid = SID + 'css';
  hookSids.push(sid);
  r1 = read(sid, write('s.css'));
  r2 = read(sid, write('s2.css'));
  t.check('.css html.md sonra ui-ux.md alır, seo.md hiç gelmez', has(r1.ctx, 'rules/code/html.md') && has(r2.ctx, 'rules/design/ui-ux.md') && !has(r1.ctx, 'rules/code/seo.md') && !has(r2.ctx, 'rules/code/seo.md'));
  sid = SID + 'tsx';
  hookSids.push(sid);
  r1 = read(sid, write('c.tsx'));
  t.check('.tsx typescript.md alır', r1.ctx.includes('rules/code/typescript.md') && r1.ctx.length <= 10000, r1.ctx.slice(0, 80));
  sid = SID + 'docker';
  hookSids.push(sid);
  r1 = read(sid, write('Dockerfile'));
  t.check('"Dockerfile" (uzantısız) devops.md alır', r1.ctx.includes('rules/devops/devops.md'), r1.out.slice(0, 80));
  r1 = read(SID + 'docker2', write('Dockerfile.prod'));
  hookSids.push(SID + 'docker2');
  t.check('"Dockerfile.prod" devops.md alır', r1.ctx.includes('rules/devops/devops.md'));
  t.check('.blade.php html kuralını alır (php.md değil)', read(SID + 'bl', write('v.blade.php')).ctx.includes('rules/code/html.md'));
  hookSids.push(SID + 'bl');

  // 2. BOM policy: only types where a BOM is a defect lose it
  const keep = ['t.ps1', 't.csv', 't.reg', 't.bat', 't.cmd', 't.inf', 't.vbs', 't.rc', 't.h', 't.cpp', 't.cs', 't.xaml', 't.resx', 't.sln', 't.csproj'];
  const strip = ['t.php', 't.json', 't.js', 't.ts', 't.html', 't.css', 't.md', 't.txt', 't.sql', 't.yml', 't.yaml', 't.py', 't.ini', '.htaccess', '.env'];
  const withBom = (name) => write(name, Buffer.concat([BOM, Buffer.from('x\n')]));
  const bomSid = SID + 'bom';
  hookSids.push(bomSid);
  const kept = keep.filter((n) => { const g = withBom(n); runHook('post', { session_id: bomSid, tool_name: 'Write', cwd: dir, tool_input: { file_path: g } }); return fs.readFileSync(g)[0] === 0xef; });
  t.check(`BOM korunan türler (${keep.length}): ps1 csv reg bat cmd inf vbs rc h cpp cs xaml resx sln csproj`, kept.length === keep.length, 'silinenler: ' + keep.filter((n) => !kept.includes(n)).join());
  const stripped = strip.filter((n) => { const g = withBom(n); const r = runHook('post', { session_id: bomSid, tool_name: 'Write', cwd: dir, tool_input: { file_path: g } }); return fs.readFileSync(g)[0] === 0x78 && /BOM removed/.test(r.ctx); });
  t.check(`BOM silinen türler (${strip.length}): php json js ts html css md txt sql yml yaml py ini .htaccess .env`, stripped.length === strip.length, 'silinmeyenler: ' + strip.filter((n) => !stripped.includes(n)).join());

  // 3. parallel hooks never inject a rule twice nor corrupt state
  let dup = 0;
  let missing = 0;
  for (let round = 0; round < 6; round++) {
    const psid = `${SID}r${round}`;
    hookSids.push(psid);
    const files = ['rp.php', 'rb.cs', 'rd.py'].map((n) => write(n));
    const jobs = [];
    for (let k = 0; k < 4; k++) for (const g of files) jobs.push(runHookAsync('post', { session_id: psid, tool_name: 'Read', cwd: dir, tool_input: { file_path: g } }));
    const outs = await Promise.all(jobs);
    for (const rule of ['rules/code/php.md', 'rules/code/net.md', 'rules/code/python.md']) {
      const n = outs.filter((o) => o.ctx.includes(`[master-suite ${rule} `)).length;
      if (n > 1) dup += n - 1;
      if (n < 1) missing++;
    }
  }
  t.check('paralel 12 hook x 6 tur: çift enjeksiyon yok', dup === 0, `tekrar=${dup}`);
  t.check('paralel hook: hiçbir kural kaybolmaz', missing === 0, `eksik=${missing}`);

  // 4. matcher is anchored and exact
  const hooks = JSON.parse(fs.readFileSync(path.join(ROOT, 'hooks', 'hooks.json'), 'utf8'));
  const matcher = hooks.hooks.PostToolUse[0].matcher;
  const re = new RegExp(matcher);
  const should = ['Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'mcp__plugin_master-suite_master-suite__fs_read', 'mcp__plugin_master-suite_master-suite__fs_write', 'mcp__plugin_master-suite_master-suite__fs_edit', 'mcp__master-suite__fs_edit'];
  const shouldNot = ['TodoWrite', 'NotebookRead', 'ReadMcpResourceTool', 'MemoryWrite', 'mcp__x__WriteFile', 'mcp__other__fs_read', 'WebFetch', 'mcp__plugin_master-suite_master-suite__fs_grep'];
  t.check('matcher: izlenen araçlar eşleşir', should.every((n) => re.test(n)), should.filter((n) => !re.test(n)).join());
  t.check('matcher: TodoWrite/NotebookRead/ReadMcpResourceTool/başka MCP eşleşmez (gereksiz node başlatılmaz)', shouldNot.every((n) => !re.test(n)), shouldNot.filter((n) => re.test(n)).join());
  r1 = runHook('post', null);
  t.check('geçersiz girdi sessiz, çıkış 0', r1.out === '' && r1.code === 0);
});

// ================================================================ browser launch (no real browser: spawn is faked)
group('browser', async (t) => {
  const bt = require(path.join(TOOLS, 'mcp', 'browser_tools.js'));
  const n = bt.normalizeUrl;
  const cases = [
    ['localhost:3000', 'http://localhost:3000'], ['127.0.0.1:8080/x', 'http://127.0.0.1:8080/x'], ['example.com', 'https://example.com'], ['example.com:8443/a', 'https://example.com:8443/a'],
    ['192.168.1.5:80', 'http://192.168.1.5:80'], ['site.test/page', 'http://site.test/page'], ['[::1]:5000', 'http://[::1]:5000'], ['http://x.com', 'http://x.com'], ['about:blank', 'about:blank'],
    ['file:///C:/x.html', 'file:///C:/x.html'], ['https://a.b/c?d=1', 'https://a.b/c?d=1'], ['data:text/html,hi', 'data:text/html,hi']
  ];
  const wrong = cases.filter(([i, o]) => n(i) !== o).map(([i, o]) => `${i} => ${n(i)} (beklenen ${o})`);
  t.check(`normalizeUrl (${cases.length} durum): host:port yerelde http, dışarıda https`, wrong.length === 0, wrong.join(' | '));

  const prof = sub('browser-fake');
  const c = spawnSync(NODE, [__filename, '--browser-fake', prof], { encoding: 'utf8', timeout: 80000 });
  let res = null;
  try { res = JSON.parse(c.stdout.trim().split('\n').pop()); } catch { /* reported below */ }
  t.check('sahte tarayıcı çocuk süreç tamamlandı', c.status === 0 && res, `status=${c.status} ${(c.stderr || '').slice(0, 200)} ${(c.stdout || '').slice(0, 200)}`);
  if (!res) return;
  t.check('iki eşzamanlı ilk çağrı TEK tarayıcı başlatır ve ikisi de başarılı', res.race.launches === 1 && res.race.ok, JSON.stringify(res.race));
  t.check('erken çıkan (devredilen) süreç: bir kez temizleyip yeniden dener', res.handoff.launches === 2 && res.handoff.ok, JSON.stringify(res.handoff));
  t.check('eski sürecin gecikmiş exit olayı sağlıklı tarayıcıyı sıfırlamaz', res.handoff.afterStale.ok && res.handoff.afterStale.launches === 2, JSON.stringify(res.handoff));
  t.check('browser_close izlenen yokken de hata vermez', /kapa/i.test(res.close), res.close);
});

// fake-browser child: loads browser_tools with child_process.spawn replaced, so launch logic runs without a real browser
async function browserFakeChild(tmp) {
  const cp = require('child_process');
  const EventEmitter = require('events');
  const realSpawn = cp.spawn;
  process.env.LOCALAPPDATA = tmp;
  process.env.MASTER_SUITE_BROWSER_PATH = process.execPath;
  let mode = 'race';
  let launches = 0;
  const procs = [];
  const srv = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url.startsWith('/json/list')) res.end(JSON.stringify([{ id: 'T1', type: 'page', title: 'x', url: 'about:blank', webSocketDebuggerUrl: 'ws://127.0.0.1:9/x' }]));
    else res.end('{}');
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  cp.spawn = function fakeSpawn(file, args) {
    const arg = (args || []).find((a) => typeof a === 'string' && a.startsWith('--user-data-dir='));
    if (file !== process.execPath || !arg) return realSpawn.apply(this, arguments);
    const k = ++launches;
    const ee = new EventEmitter();
    ee.pid = undefined;
    ee.kill = () => {};
    procs.push(ee);
    const profile = arg.slice('--user-data-dir='.length);
    if (mode === 'handoff' && k === 1) setTimeout(() => ee.emit('exit', 0, null), 300);
    else setTimeout(() => { try { fs.writeFileSync(path.join(profile, 'DevToolsActivePort'), port + '\n/devtools/browser/x'); } catch { /* profile gone */ } }, 250);
    return ee;
  };
  const bt = require(path.join(TOOLS, 'mcp', 'browser_tools.js'));
  const tool = (name) => bt.tools.find((x) => x.name === name).handler;
  const list = () => tool('browser_tabs')({ action: 'list' }).then((r) => ({ ok: !r.isError && /about:blank/.test(r.content[0].text), text: r.content[0].text.slice(0, 80) }), (e) => ({ ok: false, text: e.message }));
  const out = {};
  const [a, b] = await Promise.all([list(), list()]);
  out.race = { launches, ok: a.ok && b.ok, texts: [a.text, b.text] };
  await tool('browser_close')({});
  mode = 'handoff';
  launches = 0;
  procs.length = 0;
  const h = await list();
  out.handoff = { launches, ok: h.ok, text: h.text };
  procs[0].emit('exit', 0, null);
  const stale = await list();
  out.handoff.afterStale = { ok: stale.ok, launches };
  const close = await tool('browser_close')({});
  const again = await tool('browser_close')({});
  out.close = again.content[0].text + ' / ' + close.content[0].text;
  srv.close();
  console.log(JSON.stringify(out));
  process.exit(0);
}

// ================================================================ selftest runner robustness
group('selftest', async (t) => {
  // the fixtures run with a private temp dir (TEMP/TMP/TMPDIR), so leftovers of THIS run are countable even while other runs are active
  const priv = sub('selftest-tmp');
  const privEnv = { ...process.env, TEMP: priv, TMP: priv, TMPDIR: priv };
  // (a) a server that never answers must not hang the self-test
  const fa = sub('selftest-a');
  fs.copyFileSync(path.join(TOOLS, 'selftest.js'), path.join(fa, 'selftest.js'));
  fs.writeFileSync(path.join(fa, 'mcp_server.js'), 'process.stdin.resume();\n');
  let t0 = Date.now();
  let r = spawnSync(NODE, [path.join(fa, 'selftest.js'), '--no-browser'], { encoding: 'utf8', timeout: 60000, env: { ...privEnv, MS_SELFTEST_RPC_TIMEOUT_MS: '1500' } });
  t.check('yanıt vermeyen sunucuda self-test askıda kalmaz (zaman aşımı + sıfırdan farklı çıkış)', r.status !== null && r.status !== 0 && /RPC zaman aşımı/.test(r.stdout) && Date.now() - t0 < 45000, `status=${r.status} ${Date.now() - t0} ms ${(r.stdout || '').slice(0, 200)}`);
  const left = fs.readdirSync(priv).filter((x) => x.startsWith('ms-'));
  t.check('self-test geçici dizinlerini siler (ms-mcp-test-*, ms-mcp-hook-selftest-*)', left.length === 0, left.join());
  // (b) component-test failures carry their detail; big output is not a false failure
  const fb = sub('selftest-b');
  fs.mkdirSync(path.join(fb, 'tests'), { recursive: true });
  fs.copyFileSync(path.join(TOOLS, 'selftest.js'), path.join(fb, 'selftest.js'));
  fs.writeFileSync(path.join(fb, 'tests', 'a.test.js'), 'console.log("assertion mismatch: expected 1, got 2");process.exit(1);\n');
  fs.writeFileSync(path.join(fb, 'tests', 'b.test.js'), 'process.stdout.write("x".repeat(2*1024*1024)+"\\n");console.log("PASS ok");process.exit(0);\n');
  fs.writeFileSync(path.join(fb, 'tests', 'c.test.js'), 'process.exit(3);\n');
  fs.writeFileSync(path.join(fb, 'tests', 'd.test.js'), 'null.foo();\n');
  t0 = Date.now();
  r = spawnSync(NODE, [path.join(fb, 'selftest.js'), '--components-only'], { encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024, env: privEnv });
  const o = r.stdout || '';
  const line = (n) => (o.split('\n').find((l) => l.includes(`tests/${n}.test.js`)) || '');
  t.check('başarısız bileşen testi ayrıntıyı gösterir (assertion mismatch)', /FAIL/.test(line('a')) && line('a').includes('assertion mismatch'), line('a'));
  t.check('2 MB çıktılı geçen test sahte FAIL vermez (maxBuffer)', /PASS/.test(line('b')), line('b').slice(0, 160));
  t.check('çıkış kodu 3 gösterilir', /FAIL/.test(line('c')) && /çıkış 3/.test(line('c')), line('c'));
  t.check('çöken test hata satırını gösterir', /FAIL/.test(line('d')) && /TypeError/.test(line('d')), line('d'));
  t.check('--components-only çıkış 1 (hata var)', r.status === 1, `status=${r.status}`);
});

group('mssql', async (t) => {
  const helper = require(path.join(TOOLS, 'mcp', 'mssql_helper.js'));
  const u = helper.parseMssqlUrl('mssql://sa:P%40ss@127.0.0.1:1433/AppDb?trustServerCertificate=false');
  t.check('parseMssqlUrl ayrıştırma', u && u.server === '127.0.0.1,1433' && u.database === 'AppDb' && u.user === 'sa' && u.password === 'P@ss' && u.trustCert === false, JSON.stringify(u));

  const ado = helper.parseAdoNetConnString('Server=.\\SQLEXPRESS;Database=Shop;Integrated Security=True;TrustServerCertificate=True;');
  t.check('parseAdoNetConnString Windows Auth', ado && ado.server === '.\\SQLEXPRESS' && ado.database === 'Shop' && ado.trusted === true && ado.trustCert === true, JSON.stringify(ado));

  const dEnv = sub('mssql-env');
  fs.writeFileSync(path.join(dEnv, '.env'), 'DB_CONNECTION=sqlsrv\nDB_HOST=127.0.0.1\nDB_PORT=1433\nDB_DATABASE=TestDb\nDB_USERNAME=sa\nDB_PASSWORD=secret\n');
  const cEnv = helper.resolveMssqlConfig(dEnv);
  t.check('resolveMssqlConfig .env sqlsrv algılama', cEnv && cEnv.server === '127.0.0.1' && cEnv.database === 'TestDb' && cEnv.user === 'sa' && cEnv.trusted === false, JSON.stringify(cEnv));

  const dApp = sub('mssql-appsettings');
  fs.writeFileSync(path.join(dApp, 'appsettings.json'), JSON.stringify({ ConnectionStrings: { DefaultConnection: 'Server=localhost,1433;Database=NetDb;Trusted_Connection=True;' } }));
  const cApp = helper.resolveMssqlConfig(dApp);
  t.check('resolveMssqlConfig appsettings.json algılama', cApp && cApp.server === 'localhost,1433' && cApp.database === 'NetDb' && cApp.trusted === true, JSON.stringify(cApp));

  const args = helper.buildSqlcmdArgs(cEnv, 'SELECT 1;');
  t.check('buildSqlcmdArgs güvenlik bayrakları (-X1, -x, -b)', args.includes('-X1') && args.includes('-x') && args.includes('-b') && args.includes('-C'), args.join(' '));

  const st1 = helper.parseSchemaTable('[dbo].[Users]');
  const st2 = helper.parseSchemaTable("Users'; DROP TABLE x;--");
  t.check('parseSchemaTable sanitize', st1.schema === 'dbo' && st1.table === 'Users' && st2.table === 'UsersDROPTABLEx', JSON.stringify([st1, st2]));

  await withServer({}, async (s) => {
    const list = await s.rpc('tools/list', {});
    const dbQueryTool = (list.result.tools || []).find((x) => x.name === 'db_query');
    t.check('tools/list db_query enum içinde mssql var', Boolean(dbQueryTool && dbQueryTool.inputSchema.properties.engine.enum.includes('mssql')));

    const emptyDir = sub('mssql-empty');
    const rMut = await s.call('db_query', { engine: 'mssql', target: emptyDir, query: 'SELECT * INTO evil FROM users' });
    t.check('db_query SELECT INTO engellenir', rMut.isError && /salt-okunur/i.test(rMut.txt), rMut.txt);

    const rExec = await s.call('db_query', { engine: 'mssql', target: emptyDir, query: 'EXEC xp_cmdshell "whoami"' });
    t.check('db_query EXEC engellenir', rExec.isError && /salt-okunur/i.test(rExec.txt), rExec.txt);

    const rNoCfg = await s.call('db_query', { engine: 'mssql', target: emptyDir, query: 'SELECT 1' });
    t.check('db_query yapılandırmasız MSSQL net hata döner', rNoCfg.isError && /MSSQL\/SQL Server bağlantısı bulunamadı/.test(rNoCfg.txt), rNoCfg.txt);
  });
});

if (WITH_BROWSER) {
  group('real browser race', async (t) => {
    const prof = sub('real-browser');
    const s = new Server({ LOCALAPPDATA: prof });
    await s.init();
    const page = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end('<title>Yarış</title><h1>ok</h1>'); });
    await new Promise((r) => page.listen(0, '127.0.0.1', r));
    try {
      const base = `127.0.0.1:${page.address().port}`;
      const a = s.start('browser_navigate', { url: base });
      const b = s.start('browser_get_text', {});
      const [ra, rb] = await Promise.all([a.done, b.done]);
      t.check('gerçek tarayıcı: eşzamanlı iki ilk çağrı başarılı (bare host:port http)', !ra.isError && !rb.isError, ra.txt + ' | ' + rb.txt);
      const again = await s.call('browser_navigate', { url: 'http://' + base });
      t.check('gerçek tarayıcı: sonraki çağrı çalışır', !again.isError && again.txt.includes('Yarış'), again.txt);
      const close = await s.call('browser_close');
      t.check('gerçek tarayıcı: browser_close', /kapat/.test(close.txt), close.txt);
    } finally { page.close(); await s.close(); }
  });
}

// ================================================================ main
(async () => {
  if (FAKE_CHILD) { await browserFakeChild(process.argv[3]); return; }
  await Promise.all(groupPromises);
  const order = ['protocol', 'tools/list', 'validation', 'async', 'shell guard', 'shell_run', 'fs', 'fs-glob-limit', 'fs-verify', 'allowed roots', 'web_fetch', 'hook', 'browser', 'selftest', 'mssql', 'real browser race'];
  results.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  for (const g of results) { console.log(`== ${g.name} ==`); for (const l of g.lines) console.log(l); }
  console.log(`\nSONUÇ: ${pass} geçti, ${failCount} kaldı`);
  process.exit(failCount ? 1 : 0);
})();
