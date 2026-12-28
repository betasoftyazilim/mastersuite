/**
 * Obscura (v0.2.9, standard render build — no stealth) headless browser & CDP tools.
 * Zero external dependencies. Uses the bundled binary under companents/obscura/obscura.exe
 * (override with MASTER_SUITE_OBSCURA_BIN). Stealth/anti-bot flags are intentionally never exposed.
 */

'use strict';

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { text, fail, image, truncate, guardPath, allowedRoots, killTree, runProcess } = require('./common');

const ROOT = path.resolve(__dirname, '..', '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cdpState = { proc: null, port: null, host: '127.0.0.1', wsUrl: null, readyFile: null, allowPrivateNetwork: true };

function resolveObscuraBin() {
  const candidates = [
    process.env.MASTER_SUITE_OBSCURA_BIN,
    path.join(ROOT, 'companents', 'obscura', 'obscura.exe'),
    path.join(ROOT, 'companents', 'bin', 'obscura.exe'),
    path.join(ROOT, 'companents', 'bin', 'obscura.cmd'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'obscura';
}

function isLocalUrl(urlStr) {
  try {
    const h = new URL(urlStr).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || h.endsWith('.test')
      || /^(10|127)\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
  } catch {
    return false;
  }
}

function normalizeUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u;
  const host = u.split(/[/?#]/)[0];
  const local = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[::1\]|[^:/]+\.(local|test))(:\d+)?$/i.test(host);
  return `${local ? 'http' : 'https'}://${u}`;
}

function confineUrl(url) {
  if (!url) throw new Error('url parametresi zorunlu');
  let parsed;
  try { parsed = new URL(url); } catch { throw new Error(`Geçersiz URL: ${url}`); }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'about:' && parsed.protocol !== 'data:') {
    if (allowedRoots().length) {
      throw new Error(`MASTER_SUITE_ALLOWED_ROOTS etkinken yalnız http/https açılabilir: ${url}`);
    }
  }
  if (allowedRoots().length && parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`MASTER_SUITE_ALLOWED_ROOTS etkinken yalnız http/https açılabilir: ${url}`);
  }
  return url;
}

/** Ensures loopback/private requests are not hijacked by HTTP_PROXY/HTTPS_PROXY inside sandboxed environments. */
function buildObscuraEnv(stripProxyForLocal) {
  const env = { ...process.env };
  const existing = env.NO_PROXY || env.no_proxy || '';
  const merged = [...new Set([...existing.split(',').map((s) => s.trim()).filter(Boolean), '127.0.0.1', 'localhost', '::1'])].join(',');
  env.NO_PROXY = merged;
  env.no_proxy = merged;
  if (stripProxyForLocal) {
    for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete env[k];
  }
  return env;
}

function spawnSpec(bin, args) {
  if (process.platform === 'win32' && bin.toLowerCase().endsWith('.cmd')) {
    return { file: 'cmd.exe', args: ['/d', '/s', '/c', bin, ...args] };
  }
  return { file: bin, args };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

function removeQuietly(filePath) {
  if (!filePath) return;
  try { fs.unlinkSync(filePath); } catch { /* ignore */ }
}

function stopCdp() {
  const p = cdpState.proc;
  const rf = cdpState.readyFile;
  cdpState.proc = null;
  cdpState.port = null;
  cdpState.wsUrl = null;
  cdpState.readyFile = null;
  if (p && p.pid) killTree(p.pid);
  removeQuietly(rf);
  return Boolean(p);
}

async function waitForReady(readyFile, port, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!cdpState.proc) return null;
    if (fs.existsSync(readyFile)) {
      try {
        const raw = fs.readFileSync(readyFile, 'utf8').trim();
        if (raw) {
          const info = JSON.parse(raw);
          const actualPort = Number(info.port) || port;
          const wsPath = info.websocket_path || '/devtools/browser';
          return { port: actualPort, host: info.host || '127.0.0.1', wsUrl: `ws://${info.host || '127.0.0.1'}:${actualPort}${wsPath}` };
        }
      } catch { /* still writing */ }
    }
    await sleep(120);
  }
  return null;
}

function parseEvalWithScreenshot(rawStdout) {
  const trimmed = String(rawStdout || '').trim();
  if (!trimmed) return null;
  try {
    const obj = JSON.parse(trimmed);
    if (obj && typeof obj === 'object' && 'evaluation' in obj) return obj;
  } catch { /* plain text output */ }
  return null;
}

function parseJsonStringOrRaw(val) {
  if (val && typeof val === 'object') return val;
  if (typeof val !== 'string') return null;
  try { return JSON.parse(val); } catch { return null; }
}

const tools = [
  {
    name: 'obscura_status',
    description: 'Check installed Obscura binary path, version, and local CDP server status.',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const bin = resolveObscuraBin();
      const exists = bin === 'obscura' ? null : fs.existsSync(bin);
      const spec = spawnSpec(bin, ['--version']);
      const r = await runProcess(spec.file, spec.args, { timeoutMs: 10000, env: buildObscuraEnv(false) });
      const version = (r.stdout || r.stderr || '').trim() || '(okunamadı)';
      const lines = [
        `Binary: ${bin}${exists === null ? ' (PATH)' : exists ? ' (mevcut)' : ' (bulunamadı)'}`,
        `Version: ${version}`,
        cdpState.proc && cdpState.port
          ? `CDP: çalışıyor | pid=${cdpState.proc.pid} | http=http://${cdpState.host}:${cdpState.port} | ws=${cdpState.wsUrl}`
          : 'CDP: kapalı',
      ];
      return r.code === 0 ? text(lines.join('\n')) : fail(lines.join('\n') + `\nHata: ${r.error || r.stderr}`);
    },
  },
  {
    name: 'obscura_fetch',
    description: 'Headless V8 render via Obscura: dump text/html/links/assets, eval JS, or capture PNG.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Target URL' },
        dump: { type: 'string', enum: ['text', 'html', 'links', 'assets', 'markdown', 'original'] },
        eval: { type: 'string', description: 'JS expression to evaluate' },
        screenshot: { type: 'boolean', description: 'Return PNG image' },
        screenshot_path: { type: 'string', description: 'Optional PNG output path' },
        wait_until: { type: 'string', description: 'e.g. load, networkidle0' },
        timeout_sec: { type: 'number', description: 'Default 15, max 60' },
        allow_private_network: { type: 'boolean', description: 'Allow localhost/LAN' },
      },
      required: ['url'],
    },
    async handler(args, signal) {
      let url;
      try { url = confineUrl(normalizeUrl(args.url)); } catch (err) { return fail(err.message); }
      const timeoutSec = Math.max(1, Math.min(60, Number(args.timeout_sec) || 15));
      const allowPrivate = args.allow_private_network !== false;
      const wantShot = Boolean(args.screenshot || args.screenshot_path);
      const isTempShot = wantShot && !args.screenshot_path;
      let shotPath = null;
      if (wantShot) {
        try {
          shotPath = isTempShot
            ? path.join(os.tmpdir(), `obscura-shot-${Date.now()}-${process.pid}.png`)
            : path.resolve(guardPath(String(args.screenshot_path)));
        } catch (err) {
          return fail(err.message);
        }
      }

      const cli = ['fetch', url, '--timeout', String(timeoutSec), '--quiet'];
      if (allowPrivate) cli.push('--allow-private-network');
      if (args.wait_until) cli.push('--wait-until', String(args.wait_until));
      if (args.eval) cli.push('-e', String(args.eval));
      else if (args.dump) cli.push('--dump', String(args.dump));
      else if (!wantShot) cli.push('--dump', 'text');
      if (shotPath) cli.push('-s', shotPath);

      const bin = resolveObscuraBin();
      const spec = spawnSpec(bin, cli);
      const env = buildObscuraEnv(isLocalUrl(url));
      const r = await runProcess(spec.file, spec.args, { timeoutMs: (timeoutSec + 10) * 1000, env, signal });

      if (r.aborted) { if (isTempShot) removeQuietly(shotPath); return fail('Obscura işlemi iptal edildi.'); }
      if (r.timedOut) { if (isTempShot) removeQuietly(shotPath); return fail(`Obscura zaman aşımı (${timeoutSec} sn).`); }
      if (r.code !== 0) {
        if (isTempShot) removeQuietly(shotPath);
        return fail(`Obscura hata (kod ${r.code}): ${(r.stderr || r.stdout || r.error || '').trim().slice(0, 800)}`);
      }

      const content = [];
      let outText = (r.stdout || '').trim();
      if (wantShot && shotPath) {
        // Obscura 0.2.9 suppresses --dump text when -s is passed; if both dump and screenshot were asked without eval, report clearly.
        if (!outText && args.dump && !args.eval) {
          outText = `(PNG alındı; Obscura -s modunda --dump çıktısı bastırılır — metin için screenshot olmadan çağırın)`;
        }
        try {
          const buf = fs.readFileSync(shotPath);
          if (isTempShot) removeQuietly(shotPath);
          content.push({ type: 'text', text: truncate(outText || `Kaydedildi: ${shotPath} (${buf.length} byte)`) });
          content.push(image(buf, 'image/png'));
          return { content };
        } catch (err) {
          if (isTempShot) removeQuietly(shotPath);
          return fail(`Ekran görüntüsü okunamadı: ${err.message}`);
        }
      }

      return text(truncate(outText || '(boş çıktı)'));
    },
  },
  {
    name: 'obscura_smoke',
    description: 'Fast Obscura UI smoke test: title, <main>, <h1>, broken images, horizontal overflow.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Target URL' },
        timeout_sec: { type: 'number', description: 'Default 15, max 60' },
        screenshot: { type: 'boolean', description: 'Include PNG image' },
      },
      required: ['url'],
    },
    async handler(args, signal) {
      let url;
      try { url = confineUrl(normalizeUrl(args.url)); } catch (err) { return fail(err.message); }
      const timeoutSec = Math.max(1, Math.min(60, Number(args.timeout_sec) || 15));
      const wantShot = Boolean(args.screenshot);
      const shotPath = wantShot ? path.join(os.tmpdir(), `obscura-smoke-${Date.now()}-${process.pid}.png`) : null;

      const checkExpr = `JSON.stringify((() => {
        const imgs = [...document.querySelectorAll('img')];
        const broken = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute('src') || 'no-src').slice(0, 5);
        return {
          title: document.title || '',
          hasMain: Boolean(document.querySelector('main')),
          h1s: document.querySelectorAll('h1').length,
          imgCount: imgs.length,
          broken,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overflow: document.documentElement.scrollWidth > window.innerWidth
        };
      })())`;

      const cli = ['fetch', url, '--allow-private-network', '--timeout', String(timeoutSec), '--quiet', '-e', checkExpr];
      if (shotPath) cli.push('-s', shotPath);

      const bin = resolveObscuraBin();
      const spec = spawnSpec(bin, cli);
      const r = await runProcess(spec.file, spec.args, { timeoutMs: (timeoutSec + 10) * 1000, env: buildObscuraEnv(isLocalUrl(url)), signal });
      if (r.aborted) { removeQuietly(shotPath); return fail('Obscura smoke testi iptal edildi.'); }
      if (r.timedOut) { removeQuietly(shotPath); return fail(`Obscura smoke zaman aşımı (${timeoutSec} sn).`); }
      if (r.code !== 0) {
        removeQuietly(shotPath);
        return fail(`Obscura smoke hata (kod ${r.code}): ${(r.stderr || r.stdout || r.error || '').trim().slice(0, 800)}`);
      }

      const wrapper = parseEvalWithScreenshot(r.stdout);
      const rawData = wrapper ? wrapper.evaluation : (r.stdout || '').trim();
      const data = parseJsonStringOrRaw(rawData);
      if (!data) {
        removeQuietly(shotPath);
        return fail(`Smoke JSON ayrıştırılamadı: ${String(rawData).slice(0, 300)}`);
      }

      const brokenList = Array.isArray(data.broken) ? data.broken : [];
      const overflow = Boolean(data.overflow);
      const lines = [
        `URL: ${url}`,
        `Title: ${data.title || '-'} | <main>: ${data.hasMain ? 'OK' : 'EKSIK'} | <h1>: ${data.h1s ?? '?'}`,
        `Images: ${data.imgCount ?? '?'} (broken: ${brokenList.length}${brokenList.length ? ' -> ' + brokenList.join(', ') : ''})`,
        `Overflow: ${overflow} (${data.scrollWidth ?? '?'}/${data.innerWidth ?? '?'})`,
      ];
      const failed = brokenList.length > 0 || overflow;
      const content = [{ type: 'text', text: lines.join('\n') }];
      if (wantShot && shotPath) {
        try {
          content.push(image(fs.readFileSync(shotPath), 'image/png'));
        } catch (err) {
          content[0].text += `\nEkran görüntüsü okunamadı: ${err.message}`;
        } finally {
          removeQuietly(shotPath);
        }
      }
      return failed ? { content, isError: true } : { content };
    },
  },
  {
    name: 'obscura_cdp_start',
    description: 'Start local Obscura CDP server on 127.0.0.1 for Playwright/Puppeteer/raw CDP.',
    annotations: { destructiveHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        port: { type: 'number', description: 'Optional port (auto if omitted)' },
        allow_private_network: { type: 'boolean', description: 'Allow localhost/LAN' },
      },
    },
    async handler(args) {
      if (cdpState.proc && cdpState.port) {
        return text(`Obscura CDP zaten çalışıyor | pid=${cdpState.proc.pid} | http=http://${cdpState.host}:${cdpState.port} | ws=${cdpState.wsUrl}`);
      }
      let port;
      try {
        port = args.port ? Math.max(1, Math.min(65535, Number(args.port))) : await freePort();
      } catch (err) {
        return fail(`Boş port seçilemedi: ${err.message}`);
      }
      const allowPrivate = args.allow_private_network !== false;
      const readyFile = path.join(os.tmpdir(), `obscura-cdp-ready-${Date.now()}-${process.pid}.json`);
      const cli = ['serve', '--host', '127.0.0.1', '--port', String(port), '--ready-file', readyFile, '--quiet'];
      if (allowPrivate) cli.push('--allow-private-network');

      const bin = resolveObscuraBin();
      const spec = spawnSpec(bin, cli);
      const proc = spawn(spec.file, spec.args, { stdio: 'ignore', windowsHide: true, env: buildObscuraEnv(allowPrivate) });
      cdpState.proc = proc;
      cdpState.readyFile = readyFile;
      cdpState.allowPrivateNetwork = allowPrivate;

      proc.on('exit', () => {
        if (cdpState.proc === proc) {
          cdpState.proc = null;
          cdpState.port = null;
          cdpState.wsUrl = null;
          removeQuietly(cdpState.readyFile);
          cdpState.readyFile = null;
        }
      });
      proc.on('error', () => {
        if (cdpState.proc === proc) stopCdp();
      });

      const ready = await waitForReady(readyFile, port, 10000);
      if (!ready) {
        stopCdp();
        return fail(`Obscura CDP sunucusu 10 sn içinde hazır olmadı (port ${port}).`);
      }
      cdpState.port = ready.port;
      cdpState.host = ready.host;
      cdpState.wsUrl = ready.wsUrl;
      return text(`Obscura CDP başlatıldı | pid=${proc.pid} | http=http://${ready.host}:${ready.port} | ws=${ready.wsUrl}`);
    },
  },
  {
    name: 'obscura_cdp_stop',
    description: 'Stop the managed local Obscura CDP server.',
    annotations: { destructiveHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const wasRunning = stopCdp();
      return text(wasRunning ? 'Obscura CDP sunucusu kapatıldı.' : 'Obscura CDP sunucusu zaten kapalı.');
    },
  },
];

process.on('exit', stopCdp);

module.exports = { tools, cleanup: stopCdp, resolveObscuraBin, normalizeUrl };
