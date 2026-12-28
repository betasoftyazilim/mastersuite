#!/usr/bin/env node
'use strict';

/**
 * Integration tests for Obscura (v0.2.9, standard render build) MCP tools.
 * Runs standalone: node tools/tests/obscura.test.js
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.join(ROOT, 'tools', 'mcp_server.js');
const obscura = require(path.join(ROOT, 'tools', 'mcp', 'obscura_tools.js'));

const tool = (name) => obscura.tools.find((t) => t.name === name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;

function check(label, ok, detail) {
  if (ok) {
    pass++;
    console.log(`PASS ${label}`);
  } else {
    fail++;
    console.log(`FAIL ${label}${detail !== undefined ? ' -> ' + String(detail).slice(0, 260) : ''}`);
  }
}

function startFixtureServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      if (req.url === '/broken') {
        res.end('<!doctype html><html><head><title>Broken</title></head><body><main><h1>Broken</h1><img src="/missing.png"></main></body></html>');
        return;
      }
      if (req.url === '/overflow') {
        res.end('<!doctype html><html><head><title>Wide</title></head><body style="margin:0"><main><h1>Wide</h1><div style="width:2400px;height:40px">wide</div></main></body></html>');
        return;
      }
      if (req.url === '/missing.png') {
        res.statusCode = 404;
        res.end('not found');
        return;
      }
      res.end('<!doctype html><html><head><title>Obscura Test</title></head><body><main><h1>Obscura Test</h1><div id="js"></div></main><script>document.getElementById("js").textContent="RENDERED_BY_V8";</script></body></html>');
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function listServerTools() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SERVER], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, MASTER_SUITE_AUTO_UPDATE: '0' },
    });
    let out = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('mcp_server timeout')); }, 15000);
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const line = out.trim().split(/\r?\n/).filter(Boolean).pop();
        const msg = JSON.parse(line);
        resolve((msg.result && msg.result.tools) || []);
      } catch (e) {
        reject(new Error(`Invalid JSON-RPC output: ${out.slice(0, 200)}`));
      }
    });
    child.stdin.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) + '\n');
  });
}

(async () => {
  const srv = await startFixtureServer();
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    // 1. Binary resolution
    const bin = obscura.resolveObscuraBin();
    check('resolveObscuraBin kurulu obscura.exe yolunu bulur', bin.toLowerCase().endsWith('obscura.exe') && fs.existsSync(bin), bin);

    // 2. obscura_status
    const st = await tool('obscura_status').handler({});
    check('obscura_status sürüm ve yol döner', !st.isError && /0\.2\.9/.test(st.content[0].text) && /CDP: kapalı/.test(st.content[0].text), st.content[0].text);

    // 3. obscura_fetch dump=text (V8 JS render)
    const ft = await tool('obscura_fetch').handler({ url: baseUrl + '/', dump: 'text' });
    check('obscura_fetch dump=text V8 JS render çıktısını döner', !ft.isError && ft.content[0].text.includes('RENDERED_BY_V8'), ft.content[0].text);

    // 4. obscura_fetch eval
    const fe = await tool('obscura_fetch').handler({ url: baseUrl + '/', eval: 'JSON.stringify({t:document.title,js:document.getElementById("js").textContent})' });
    check('obscura_fetch eval JS sonucunu döner', !fe.isError && fe.content[0].text.includes('RENDERED_BY_V8') && fe.content[0].text.includes('Obscura Test'), fe.content[0].text);

    // 5. obscura_fetch screenshot (PNG signature)
    const fsShot = await tool('obscura_fetch').handler({ url: baseUrl + '/', screenshot: true });
    const imgItem = (fsShot.content || []).find((c) => c.type === 'image');
    const pngBuf = imgItem ? Buffer.from(imgItem.data, 'base64') : Buffer.alloc(0);
    check('obscura_fetch screenshot geçerli PNG döner', !fsShot.isError && imgItem && imgItem.mimeType === 'image/png' && pngBuf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', pngBuf.subarray(0, 8).toString('hex'));

    // 6. obscura_smoke healthy page
    const smOk = await tool('obscura_smoke').handler({ url: baseUrl + '/' });
    check('obscura_smoke sağlıklı sayfada başarılı döner', !smOk.isError && /<main>: OK/.test(smOk.content[0].text) && /broken: 0/.test(smOk.content[0].text) && /Overflow: false/.test(smOk.content[0].text), smOk.content[0].text);

    // 7. obscura_smoke broken image
    const smBroken = await tool('obscura_smoke').handler({ url: baseUrl + '/broken' });
    check('obscura_smoke kırık görselde isError döner', smBroken.isError === true && /broken: 1/.test(smBroken.content[0].text), smBroken.content[0].text);

    // 8. obscura_smoke overflow
    const smWide = await tool('obscura_smoke').handler({ url: baseUrl + '/overflow' });
    check('obscura_smoke yatay taşmada isError döner', smWide.isError === true && /Overflow: true/.test(smWide.content[0].text), smWide.content[0].text);

    // 9. obscura_cdp_start + HTTP /json/version + browser WS + obscura_cdp_stop
    const cdpStart = await tool('obscura_cdp_start').handler({});
    check('obscura_cdp_start yerel CDP sunucusunu başlatır', !cdpStart.isError && /http:\/\/127\.0\.0\.1:\d+/.test(cdpStart.content[0].text) && /ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser/.test(cdpStart.content[0].text), cdpStart.content[0].text);
    const httpMatch = cdpStart.content[0].text.match(/http=(http:\/\/127\.0\.0\.1:\d+)/);
    const wsMatch = cdpStart.content[0].text.match(/ws=(ws:\/\/127\.0\.0\.1:\d+\/\S+)/);
    if (httpMatch && wsMatch) {
      const verRes = await fetch(httpMatch[1] + '/json/version');
      const verJson = await verRes.json();
      check('CDP /json/version yanıt verir', verRes.ok && Boolean(verJson.webSocketDebuggerUrl), JSON.stringify(verJson).slice(0, 120));

      const ws = new WebSocket(wsMatch[1]);
      await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('WS hata')); });
      const targetResp = await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('WS timeout')), 5000);
        ws.onmessage = (ev) => {
          const msg = JSON.parse(String(ev.data));
          if (msg.id === 1) { clearTimeout(t); res(msg); }
        };
        ws.send(JSON.stringify({ id: 1, method: 'Target.createTarget', params: { url: 'about:blank' } }));
      });
      ws.close();
      check('CDP browser WS Target.createTarget yanıt verir', Boolean(targetResp.result && targetResp.result.targetId), JSON.stringify(targetResp));
    }
    const cdpStop = await tool('obscura_cdp_stop').handler({});
    check('obscura_cdp_stop CDP sunucusunu kapatır', !cdpStop.isError && /kapatıldı/.test(cdpStop.content[0].text), cdpStop.content[0].text);
    await sleep(200);

    // 10. MASTER_SUITE_ALLOWED_ROOTS enforcement
    const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'obscura-root-'));
    const prevRoots = process.env.MASTER_SUITE_ALLOWED_ROOTS;
    process.env.MASTER_SUITE_ALLOWED_ROOTS = sandboxRoot;
    try {
      const rFile = await tool('obscura_fetch').handler({ url: 'file:///C:/Windows/win.ini' });
      check('ALLOWED_ROOTS etkinken file:// reddedilir', rFile.isError === true && /ALLOWED_ROOTS/.test(rFile.content[0].text), rFile.content[0].text);
      const rOut = await tool('obscura_fetch').handler({ url: baseUrl + '/', screenshot_path: path.join(os.tmpdir(), 'obscura-outside-denied.png') });
      check('ALLOWED_ROOTS etkinken kök dışı screenshot_path reddedilir', rOut.isError === true && /izinli kökler/.test(rOut.content[0].text), rOut.content[0].text);
    } finally {
      if (prevRoots === undefined) delete process.env.MASTER_SUITE_ALLOWED_ROOTS;
      else process.env.MASTER_SUITE_ALLOWED_ROOTS = prevRoots;
      try { fs.rmSync(sandboxRoot, { recursive: true, force: true }); } catch { /* ignore */ }
    }

    // 11. Live MCP server registration
    const registered = await listServerTools();
    const names = new Set(registered.map((t) => t.name));
    const expected = ['obscura_status', 'obscura_fetch', 'obscura_smoke', 'obscura_cdp_start', 'obscura_cdp_stop'];
    const missing = expected.filter((n) => !names.has(n));
    check('mcp_server tools/list 5 obscura_* aracını içerir', missing.length === 0, `eksik: ${missing.join(', ')}`);
  } finally {
    obscura.cleanup();
    srv.close();
  }

  console.log(`\nSONUÇ: ${pass} geçti, ${fail} kaldı`);
  assert.strictEqual(fail, 0, `${fail} test başarısız oldu`);
})().catch((err) => {
  obscura.cleanup();
  console.error('FAIL fatal:', err.message);
  process.exit(1);
});
