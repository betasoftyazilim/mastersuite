/**
 * Browser tools driven over the Chrome DevTools Protocol (Edge or Chrome, headless by default).
 * Zero dependencies: uses Node's built-in WebSocket and fetch. The browser runs with its own profile
 * (%LOCALAPPDATA%\master-suite\browser-profile), so the user's real cookies and sessions are never touched.
 *
 * Env: MASTER_SUITE_BROWSER_PATH (exe), MASTER_SUITE_BROWSER_HEADLESS=0 (visible window).
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { text, fail, image, truncate, allowedRoots } = require('./common');

const state = { proc: null, port: null, sessions: new Map(), current: null };
let launching = null; // in-flight launch shared by concurrent first calls (a second spawn on the same profile would hand off and die)
const opening = new Map(); // targetId -> in-flight openSession
const killed = new WeakSet(); // processes we closed on purpose (never retried)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const env = process.env;
  const candidates = [
    env.MASTER_SUITE_BROWSER_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/microsoft-edge'
  ].filter(Boolean);
  return candidates.find((c) => fs.existsSync(c)) || null;
}

function profileDir() {
  return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'master-suite', 'browser-profile');
}

/** Kills every process whose command line mentions our private profile dir (leftover or hand-off instances). Resolves to the count (POSIX: 0/1). */
function killProfileProcesses(profile) {
  return new Promise((resolve) => {
    let cmd;
    let args;
    if (process.platform === 'win32') {
      const lit = profile.replace(/'/g, "''");
      cmd = 'powershell.exe';
      args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
        `$n=0; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.ProcessId -ne ${process.pid} -and $_.ProcessId -ne $PID -and $_.CommandLine.Contains('${lit}') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $n++ }; $n`];
    } else {
      cmd = 'pkill';
      args = ['-f', '--', 'user-data-dir=' + profile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')];
    }
    let child;
    try { child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }); } catch { resolve(0); return; }
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } resolve(0); }, 15000);
    child.on('error', () => { clearTimeout(timer); resolve(0); });
    child.on('close', (code) => { clearTimeout(timer); resolve(process.platform === 'win32' ? parseInt(out.trim().split(/\s+/).pop(), 10) || 0 : (code === 0 ? 1 : 0)); });
  });
}

function resetState() {
  state.proc = null; state.port = null; state.sessions.clear(); state.current = null;
}

async function launch() {
  const exe = findBrowser();
  if (!exe) throw new Error('Edge/Chrome bulunamadı. MASTER_SUITE_BROWSER_PATH ortam değişkenini tarayıcı exe yoluna ayarlayın.');
  const profile = profileDir();
  fs.mkdirSync(profile, { recursive: true });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let spawnError = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try { fs.unlinkSync(portFile); } catch { /* none */ }
    const args = [
      '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--disable-sync', '--window-size=1280,800', 'about:blank'
    ];
    if (process.env.MASTER_SUITE_BROWSER_HEADLESS !== '0') args.unshift('--headless=new');
    const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: true });
    let exited = false;
    // only the process that is still current may reset the shared state (a stale exit must not wipe a healthy browser)
    proc.on('exit', () => { exited = true; if (state.proc === proc) resetState(); });
    proc.on('error', (err) => { exited = true; spawnError = err.message; if (state.proc === proc) state.proc = null; });
    state.proc = proc;
    for (let i = 0; i < 100 && !exited; i++) {
      await sleep(200);
      if (exited) break;
      try {
        const port = Number(fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0]);
        if (port) { state.port = port; return; }
      } catch { /* not yet */ }
    }
    if (!exited) { killBrowser(); throw new Error('Tarayıcı hata ayıklama portu 20 sn içinde açılmadı.'); }
    if (killed.has(proc)) throw new Error('Tarayıcı başlatılırken kapatıldı.');
    // exited at once: most likely it handed over to a leftover instance of the same profile; clear leftovers and retry once
    if (attempt === 0 && !spawnError) { await killProfileProcesses(profile); await sleep(500); }
    else break;
  }
  throw new Error(`Tarayıcı başlatılamadı (süreç erken sonlandı${spawnError ? ': ' + spawnError : ''}).`);
}

/** Concurrent first calls share ONE launch. */
async function ensureBrowser() {
  if (state.proc && state.port) return;
  if (!launching) launching = launch().finally(() => { launching = null; });
  return launching;
}

function killBrowser() {
  const p = state.proc;
  if (p) killed.add(p);
  resetState();
  if (p && p.pid) {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else { try { p.kill('SIGKILL'); } catch { /* gone */ } }
  }
}

async function httpJson(pathname, method = 'GET') {
  const res = await fetch(`http://127.0.0.1:${state.port}${pathname}`, { method });
  const body = await res.text();
  try { return JSON.parse(body); } catch { return body; }
}

class Session {
  constructor(targetId, wsUrl) {
    this.targetId = targetId;
    this.wsUrl = wsUrl;
    this.seq = 0;
    this.pending = new Map();
    this.console = [];
    this.network = new Map();
    this.loadWaiters = [];
    this.notes = []; // auto-accepted dialogs, reported by the next tool result
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('Tarayıcı WebSocket bağlantısı kurulamadı'));
    });
    this.ws.onmessage = (ev) => this.onMessage(String(ev.data));
    this.ws.onclose = () => {
      for (const p of this.pending.values()) p.reject(new Error('Bağlantı kapandı'));
      this.pending.clear();
      if (state.sessions.get(this.targetId) === this) state.sessions.delete(this.targetId);
      if (state.current === this.targetId) state.current = null;
    };
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((m) => this.send(m)));
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP zaman aşımı: ${method}`)); }, 30000);
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
      try { this.ws.send(JSON.stringify({ id, method, params })); } catch (err) { clearTimeout(timer); this.pending.delete(id); reject(err); }
    });
  }

  onMessage(data) {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (m.id) {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.reject(new Error(`${m.error.message}${m.error.data ? ' — ' + m.error.data : ''}`));
      else p.resolve(m.result || {});
      return;
    }
    const e = m.params || {};
    switch (m.method) {
      case 'Runtime.consoleAPICalled':
        this.pushConsole(e.type, (e.args || []).map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type)).join(' '));
        break;
      case 'Runtime.exceptionThrown':
        this.pushConsole('error', (e.exceptionDetails && (e.exceptionDetails.exception && e.exceptionDetails.exception.description || e.exceptionDetails.text)) || 'exception');
        break;
      case 'Network.requestWillBeSent':
        this.network.set(e.requestId, { id: e.requestId, method: e.request.method, url: e.request.url, type: e.type, status: null });
        if (this.network.size > 500) this.network.delete(this.network.keys().next().value);
        break;
      case 'Network.responseReceived': {
        const r = this.network.get(e.requestId);
        if (r) { r.status = e.response.status; r.mime = e.response.mimeType; }
        break;
      }
      case 'Network.loadingFailed': {
        const r = this.network.get(e.requestId);
        if (r) r.status = `FAILED ${e.errorText}`;
        break;
      }
      case 'Page.loadEventFired':
        for (const w of this.loadWaiters.splice(0)) w();
        break;
      case 'Page.javascriptDialogOpening':
        this.pushConsole('dialog', `${e.type}: ${e.message}`);
        this.notes.push(`${e.type}: ${String(e.message).slice(0, 200)}`);
        this.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
        break;
      default:
    }
  }

  pushConsole(type, msg) {
    this.console.push({ type, msg: String(msg).slice(0, 2000), t: new Date().toISOString().slice(11, 19) });
    if (this.console.length > 500) this.console.shift();
  }

  waitLoad(ms = 30000) {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.loadWaiters.push(() => { clearTimeout(timer); resolve(); });
    });
  }

  async evaluate(expression, { awaitPromise = true } = {}) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error((d.exception && (d.exception.description || d.exception.value)) || d.text || 'JS hatası');
    }
    return r.result ? r.result.value : undefined;
  }

  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

/** One session per tab; concurrent callers share the same in-flight connect. */
function openSession(targetId) {
  if (state.sessions.has(targetId)) return Promise.resolve(state.sessions.get(targetId));
  if (opening.has(targetId)) return opening.get(targetId);
  const p = (async () => {
    const list = await httpJson('/json/list');
    const t = list.find((x) => x.id === targetId && x.type === 'page');
    if (!t) throw new Error(`Sekme bulunamadı: ${targetId}`);
    const s = new Session(t.id, t.webSocketDebuggerUrl);
    await s.connect();
    state.sessions.set(t.id, s);
    return s;
  })().finally(() => { opening.delete(targetId); });
  opening.set(targetId, p);
  return p;
}

async function current(tabId) {
  await ensureBrowser();
  if (tabId) return state.sessions.get(tabId) || openSession(tabId);
  if (state.current && state.sessions.has(state.current)) return state.sessions.get(state.current);
  const list = await httpJson('/json/list');
  const page = list.find((x) => x.type === 'page');
  const t = page || await httpJson('/json/new?about:blank', 'PUT');
  const s = state.sessions.get(t.id) || await openSession(t.id);
  state.current = t.id;
  return s;
}

async function pageInfo(s) {
  const info = await s.evaluate('({url: location.href, title: document.title})');
  return `${info.title || '(başlıksız)'} — ${info.url}`;
}

// Injected helper: element registry (ref ids survive between calls until the page navigates).
const REGISTRY_BODY = `
  if (!window.__ms) {
    window.__ms = { seq: 0, ids: new WeakMap(), els: new Map() };
    window.__ms.ref = (el) => {
      let id = window.__ms.ids.get(el);
      if (!id) { id = ++window.__ms.seq; window.__ms.ids.set(el, id); window.__ms.els.set(id, new WeakRef(el)); }
      return id;
    };
    window.__ms.get = (id) => { const w = window.__ms.els.get(Number(id)); return w ? w.deref() : null; };
  }`;
const REGISTRY = `(() => {${REGISTRY_BODY}
  return true;
})()`;

const INTERACTIVE = 'a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=switch],[onclick],[contenteditable=""],[contenteditable="true"]';

function readPageScript(filter, query) {
  return `(() => {
    ${REGISTRY_BODY}
    const FILTER = ${JSON.stringify(filter)}, QUERY = ${JSON.stringify((query || '').toLowerCase())};
    const SEL = ${JSON.stringify(INTERACTIVE)};
    const visible = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const nameOf = (el) => {
      const t = (v) => (v || '').replace(/\\s+/g, ' ').trim();
      let n = el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('title') || '';
      if (!n && el.labels && el.labels[0]) n = el.labels[0].innerText;
      if (!n) n = el.getAttribute('placeholder') || '';
      if (!n && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' && el.tagName !== 'SELECT') n = el.innerText;
      if (!n) n = el.value || el.getAttribute('name') || '';
      return t(n).slice(0, 100);
    };
    const flags = (el) => [el.disabled && 'disabled', el.checked && 'checked', el.selected && 'selected', el.required && 'required'].filter(Boolean).join(',');
    const lines = [];
    const push = (depth, el, kind) => {
      const tag = el.tagName.toLowerCase();
      const type = el.getAttribute('type');
      const role = el.getAttribute('role');
      const parts = [kind === 'i' ? '[ref_' + window.__ms.ref(el) + ']' : '', tag + (type ? '[' + type + ']' : '') + (role ? '{' + role + '}' : ''), JSON.stringify(nameOf(el))];
      if (tag === 'a' && el.href) parts.push('-> ' + el.href);
      if ((tag === 'input' || tag === 'textarea' || tag === 'select') && el.value && type !== 'password') parts.push('value=' + JSON.stringify(String(el.value).slice(0, 60)));
      const fl = flags(el); if (fl) parts.push('(' + fl + ')');
      const line = '  '.repeat(Math.min(depth, 8)) + parts.filter(Boolean).join(' ');
      if (!QUERY || line.toLowerCase().includes(QUERY)) lines.push(line);
    };
    const SKIP = new Set(['SCRIPT','STYLE','NOSCRIPT','SVG','TEMPLATE','HEAD','META','LINK','PATH']);
    const walk = (el, depth) => {
      if (SKIP.has(el.tagName.toUpperCase()) || !visible(el)) return;
      const tag = el.tagName.toLowerCase();
      const interactive = el.matches(SEL);
      if (interactive) push(depth, el, 'i');
      else if (FILTER === 'all') {
        if (/^h[1-6]$/.test(tag)) push(depth, el, 'h');
        else if (['nav','main','header','footer','aside','form','table','ul','ol'].includes(tag)) push(depth, el, 'l');
        else if (tag === 'img') push(depth, el, 'm');
        else if (['p','li','td','th','label','span','div','b','strong','em'].includes(tag)) {
          const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\\s+/g, ' ').trim();
          if (own) { const line = '  '.repeat(Math.min(depth, 8)) + own.slice(0, 160); if (!QUERY || line.toLowerCase().includes(QUERY)) lines.push(line); }
        }
      }
      for (const c of el.children) walk(c, interactive ? depth + 1 : depth + (FILTER === 'all' ? 1 : 0));
    };
    walk(document.body, 0);
    return { url: location.href, title: document.title, scroll: Math.round(scrollY) + '/' + document.documentElement.scrollHeight, lines };
  })()`;
}

async function elementPoint(s, { ref, selector, x, y }) {
  if (typeof x === 'number' && typeof y === 'number') return { x, y };
  if (ref === undefined && !selector) throw new Error('ref, selector veya x/y verin');
  await s.evaluate(REGISTRY);
  const num = ref !== undefined ? Number(String(ref).replace(/^ref_/, '')) : null;
  const expr = `(() => {
    const el = ${ref !== undefined ? `window.__ms.get(${num})` : `document.querySelector(${JSON.stringify(selector)})`};
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, tag: el.tagName.toLowerCase() };
  })()`;
  const p = await s.evaluate(expr);
  if (!p) throw new Error('Öğe bulunamadı' + (ref !== undefined ? ' (ref sayfa değişince geçersiz olur; browser_read_page ile yenileyin)' : ''));
  return p;
}

const KEYS = {
  Enter: { code: 'Enter', vk: 13, text: '\r' }, Tab: { code: 'Tab', vk: 9 }, Escape: { code: 'Escape', vk: 27 },
  Backspace: { code: 'Backspace', vk: 8 }, Delete: { code: 'Delete', vk: 46 }, Space: { code: 'Space', vk: 32, text: ' ' },
  ArrowUp: { code: 'ArrowUp', vk: 38 }, ArrowDown: { code: 'ArrowDown', vk: 40 }, ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowRight: { code: 'ArrowRight', vk: 39 },
  Home: { code: 'Home', vk: 36 }, End: { code: 'End', vk: 35 }, PageUp: { code: 'PageUp', vk: 33 }, PageDown: { code: 'PageDown', vk: 34 }
};

const SCHEME_AS_IS = /^(about|data|blob|chrome|edge|file|javascript|view-source|mailto|tel):/i;

/** URL typed without a scheme: local/private hosts (with or without a port) get http://, everything else https://. */
function normalizeUrl(input) {
  const u = String(input).trim();
  if (SCHEME_AS_IS.test(u) || /^[a-z][a-z0-9+.-]*:\/\//i.test(u)) return u;
  const m = /^(\[[0-9a-f:.]+\]|[^:/?#\s]+)(?::\d+)?(?=[/?#]|$)/i.exec(u);
  const host = m ? m[1].toLowerCase() : '';
  const local = host === 'localhost' || host === '[::1]' || /\.(localhost|local|test|internal|lan)$/.test(host) ||
    /^(127|10)\.\d+\.\d+\.\d+$/.test(host) || /^192\.168\.\d+\.\d+$/.test(host) || /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
  return (local ? 'http://' : 'https://') + u;
}

/** With MASTER_SUITE_ALLOWED_ROOTS set the browser must not read local files (file:, data:, javascript:). */
function confineUrl(target) {
  if (allowedRoots().length && !/^(https?:\/\/|about:blank$)/i.test(target)) throw new Error('MASTER_SUITE_ALLOWED_ROOTS ayarlıyken tarayıcı yalnızca http(s) adreslerini açar.');
}

const PRESETS = { mobile: { width: 375, height: 812, mobile: true }, tablet: { width: 768, height: 1024, mobile: true }, desktop: null };

const tabIdProp = { tab_id: { type: 'string', description: 'Tab id from browser_tabs (default: current tab)' } };

const tools = [
  {
    name: 'browser_navigate',
    description: 'Open a URL in the local headless browser (starts on first use) or "back"/"forward".',
    annotations: { openWorldHint: true },
    inputSchema: { type: 'object', properties: { url: { type: 'string', description: 'URL, or "back" / "forward"' }, ...tabIdProp }, required: ['url'] },
    async handler({ url, tab_id: tabId }) {
      const target = url === 'back' || url === 'forward' ? null : normalizeUrl(url);
      if (target) confineUrl(target);
      const s = await current(tabId);
      if (!target) {
        const h = await s.send('Page.getNavigationHistory');
        const idx = h.currentIndex + (url === 'back' ? -1 : 1);
        if (idx < 0 || idx >= h.entries.length) return fail(`Geçmişte ${url} yok.`);
        const wait = s.waitLoad(15000);
        await s.send('Page.navigateToHistoryEntry', { entryId: h.entries[idx].id });
        await wait;
      } else {
        const wait = s.waitLoad();
        const r = await s.send('Page.navigate', { url: target });
        if (r.errorText) return fail(`Gezinme hatası: ${r.errorText} (${target})`);
        if (r.loaderId) await wait;
      }
      return text(await pageInfo(s));
    }
  },
  {
    name: 'browser_read_page',
    description: 'Page outline: "interactive" (default) gives [ref_N] ids for click/type; "all" adds text.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        filter: { type: 'string', enum: ['interactive', 'all'] },
        query: { type: 'string', description: 'Only lines containing this text' },
        max_chars: { type: 'number', description: 'Default 8000' },
        ...tabIdProp
      }
    },
    async handler({ filter = 'interactive', query, max_chars: maxChars = 8000, tab_id: tabId }) {
      const s = await current(tabId);
      const r = await s.evaluate(readPageScript(filter, query));
      const body = r.lines.length ? r.lines.join('\n') : '(eşleşen öğe yok)';
      return text(`${r.title || '(başlıksız)'} — ${r.url} — kaydırma ${r.scroll}\n${truncate(body, maxChars)}`);
    }
  },
  {
    name: 'browser_get_text',
    description: 'Visible text of the page (document.body.innerText).',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: { max_chars: { type: 'number', description: 'Default 8000' }, ...tabIdProp } },
    async handler({ max_chars: maxChars = 8000, tab_id: tabId }) {
      const s = await current(tabId);
      const t = await s.evaluate('document.body ? document.body.innerText : ""');
      return text(`${await pageInfo(s)}\n\n${truncate(t, maxChars)}`);
    }
  },
  {
    name: 'browser_click',
    description: 'Click by ref, CSS selector or x/y; scrolls into view first.',
    annotations: { destructiveHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        ref: { type: 'string', description: 'e.g. "ref_5" or "5"' },
        selector: { type: 'string', description: 'CSS selector (first match)' },
        x: { type: 'number' }, y: { type: 'number' },
        double: { type: 'boolean', description: 'Double click' },
        button: { type: 'string', enum: ['left', 'right', 'middle'] },
        ...tabIdProp
      }
    },
    async handler({ ref, selector, x, y, double = false, button = 'left', tab_id: tabId }) {
      const s = await current(tabId);
      const pt = await elementPoint(s, { ref, selector, x, y });
      const clicks = double ? 2 : 1;
      await s.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y });
      for (let c = 1; c <= clicks; c++) {
        await s.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button, clickCount: c });
        await s.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button, clickCount: c });
      }
      await sleep(400);
      return text(`Tıklandı (${Math.round(pt.x)}, ${Math.round(pt.y)}${pt.tag ? ' ' + pt.tag : ''}). ${await pageInfo(s)}`);
    }
  },
  {
    name: 'browser_type',
    description: 'Type into an element (focuses it); clear:true replaces content, submit:true presses Enter.',
    annotations: { destructiveHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        ref: { type: 'string' }, selector: { type: 'string' },
        clear: { type: 'boolean' }, submit: { type: 'boolean' },
        ...tabIdProp
      },
      required: ['text']
    },
    async handler({ text: value, ref, selector, clear = false, submit = false, tab_id: tabId }) {
      const s = await current(tabId);
      if (ref !== undefined || selector) {
        const pt = await elementPoint(s, { ref, selector });
        await s.evaluate(`(() => {
          const el = ${ref !== undefined ? `window.__ms.get(${Number(String(ref).replace(/^ref_/, ''))})` : `document.querySelector(${JSON.stringify(selector)})`};
          el.focus();
          ${clear ? "if (el.select) el.select(); else { const r = document.createRange(); r.selectNodeContents(el); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } document.execCommand('delete');" : ''}
        })()`);
        void pt;
      }
      await s.send('Input.insertText', { text: value });
      if (submit) {
        const k = KEYS.Enter;
        await s.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: k.code, windowsVirtualKeyCode: k.vk, text: k.text });
        await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: k.code, windowsVirtualKeyCode: k.vk });
        await sleep(500);
      }
      return text(`Yazıldı (${value.length} karakter${submit ? ', Enter' : ''}). ${await pageInfo(s)}`);
    }
  },
  {
    name: 'browser_key',
    description: 'Press a key: Enter, Tab, Escape, Backspace, Delete, Space, Arrow*, Home, End, PageUp, PageDown.',
    annotations: { destructiveHint: true },
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, repeat: { type: 'number', description: 'Times to press (default 1)' }, ...tabIdProp }, required: ['key'] },
    async handler({ key, repeat = 1, tab_id: tabId }) {
      const k = KEYS[key];
      if (!k) return fail(`Desteklenmeyen tuş: ${key}. Seçenekler: ${Object.keys(KEYS).join(', ')}`);
      const s = await current(tabId);
      for (let i = 0; i < Math.min(50, Math.max(1, repeat)); i++) {
        await s.send('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', key: key === 'Space' ? ' ' : key, code: k.code, windowsVirtualKeyCode: k.vk, text: k.text });
        await s.send('Input.dispatchKeyEvent', { type: 'keyUp', key: key === 'Space' ? ' ' : key, code: k.code, windowsVirtualKeyCode: k.vk });
      }
      await sleep(250);
      return text(`${key} ×${repeat}. ${await pageInfo(s)}`);
    }
  },
  {
    name: 'browser_screenshot',
    description: 'Screenshot of the viewport (or full page). Returns an image.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        full_page: { type: 'boolean', description: 'Capture the whole scrollable page (height capped at 16000 px)' },
        format: { type: 'string', enum: ['png', 'jpeg'] },
        quality: { type: 'number', description: 'JPEG quality 1-100 (default 80)' },
        ...tabIdProp
      }
    },
    async handler({ full_page: full = false, format = 'png', quality = 80, tab_id: tabId }) {
      const s = await current(tabId);
      const params = { format };
      if (format === 'jpeg') params.quality = quality;
      if (full) {
        const m = await s.send('Page.getLayoutMetrics');
        const size = m.cssContentSize || m.contentSize;
        params.captureBeyondViewport = true;
        params.clip = { x: 0, y: 0, width: Math.ceil(size.width), height: Math.min(16000, Math.ceil(size.height)), scale: 1 };
      }
      const r = await s.send('Page.captureScreenshot', params);
      return { content: [{ type: 'text', text: await pageInfo(s) }, image(Buffer.from(r.data, 'base64'), format === 'jpeg' ? 'image/jpeg' : 'image/png')] };
    }
  },
  {
    name: 'browser_eval',
    description: 'Evaluate JavaScript in the page (promises awaited, JSON result).',
    annotations: { destructiveHint: true, openWorldHint: true },
    inputSchema: { type: 'object', properties: { script: { type: 'string', description: 'JS expression; the last expression value is returned' }, ...tabIdProp }, required: ['script'] },
    async handler({ script, tab_id: tabId }) {
      const s = await current(tabId);
      const v = await s.evaluate(script);
      return text(truncate(v === undefined ? 'undefined' : typeof v === 'string' ? v : JSON.stringify(v, null, 2)));
    }
  },
  {
    name: 'browser_console',
    description: 'Console messages and uncaught exceptions captured since the tab was attached.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Default 50' }, only_errors: { type: 'boolean' }, pattern: { type: 'string' }, clear: { type: 'boolean' }, ...tabIdProp }
    },
    async handler({ limit = 50, only_errors: onlyErrors = false, pattern, clear = false, tab_id: tabId }) {
      const s = await current(tabId);
      let rows = s.console;
      if (onlyErrors) rows = rows.filter((r) => r.type === 'error');
      if (pattern) rows = rows.filter((r) => r.msg.includes(pattern));
      const out = rows.slice(-limit).map((r) => `${r.t} [${r.type}] ${r.msg}`).join('\n') || '(konsol boş)';
      if (clear) s.console.length = 0;
      return text(out);
    }
  },
  {
    name: 'browser_network',
    description: 'Network requests since the tab was attached; request_id fetches a response body.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Default 50' }, url_pattern: { type: 'string' }, request_id: { type: 'string' }, ...tabIdProp }
    },
    async handler({ limit = 50, url_pattern: pattern, request_id: requestId, tab_id: tabId }) {
      const s = await current(tabId);
      if (requestId) {
        const r = await s.send('Network.getResponseBody', { requestId });
        return text(truncate(r.base64Encoded ? `(base64, ${r.body.length} karakter)` : r.body));
      }
      let rows = [...s.network.values()];
      if (pattern) rows = rows.filter((r) => r.url.includes(pattern));
      return text(rows.slice(-limit).map((r) => `${r.id}  ${r.status === null ? '...' : r.status}  ${r.method} ${r.url.slice(0, 200)}`).join('\n') || '(istek yok)');
    }
  },
  {
    name: 'browser_tabs',
    description: 'List, open, select or close tabs of the local browser.',
    annotations: { destructiveHint: true },
    inputSchema: {
      type: 'object',
      properties: { action: { type: 'string', enum: ['list', 'new', 'select', 'close'] }, tab_id: { type: 'string' }, url: { type: 'string', description: 'For "new"' } },
      required: ['action']
    },
    async handler({ action, tab_id: tabId, url }) {
      if (action === 'new' && url) confineUrl(normalizeUrl(url));
      await ensureBrowser();
      if (action === 'list') {
        const list = (await httpJson('/json/list')).filter((t) => t.type === 'page');
        return text(list.map((t) => `${t.id}${t.id === state.current ? ' *' : ''}  ${t.title || '(başlıksız)'} — ${t.url}`).join('\n') || '(sekme yok)');
      }
      if (action === 'new') {
        const t = await httpJson('/json/new?about:blank', 'PUT');
        const s = await openSession(t.id);
        state.current = t.id;
        if (url) {
          const wait = s.waitLoad();
          const r = await s.send('Page.navigate', { url: normalizeUrl(url) });
          if (r.loaderId) await wait;
        }
        return text(`Yeni sekme: ${t.id} — ${await pageInfo(s)}`);
      }
      if (!tabId) return fail('tab_id gerekli');
      if (action === 'select') {
        await httpJson(`/json/activate/${tabId}`);
        if (!state.sessions.has(tabId)) await openSession(tabId);
        state.current = tabId;
        return text(`Seçili sekme: ${tabId}`);
      }
      if (action === 'close') {
        const s = state.sessions.get(tabId);
        if (s) { s.close(); state.sessions.delete(tabId); }
        await httpJson(`/json/close/${tabId}`);
        if (state.current === tabId) state.current = null;
        return text(`Kapatıldı: ${tabId}`);
      }
      return fail(`Bilinmeyen eylem: ${action}`);
    }
  },
  {
    name: 'browser_resize',
    description: 'Emulate a viewport: preset mobile/tablet/desktop(reset) or width+height.',
    annotations: { destructiveHint: true },
    inputSchema: { type: 'object', properties: { preset: { type: 'string', enum: ['mobile', 'tablet', 'desktop'] }, width: { type: 'number' }, height: { type: 'number' }, ...tabIdProp } },
    async handler({ preset, width, height, tab_id: tabId }) {
      const s = await current(tabId);
      if (preset === 'desktop') {
        await s.send('Emulation.clearDeviceMetricsOverride');
        return text('Görünüm sıfırlandı (desktop).');
      }
      const p = preset ? PRESETS[preset] : { width, height, mobile: Number(width) < 768 };
      if (!p || !p.width || !p.height) return fail('preset veya width+height verin');
      await s.send('Emulation.setDeviceMetricsOverride', { width: p.width, height: p.height, deviceScaleFactor: 1, mobile: Boolean(p.mobile) });
      return text(`Görünüm: ${p.width}x${p.height}${p.mobile ? ' (mobil)' : ''}`);
    }
  },
  {
    name: 'browser_close',
    description: 'Close the local browser and all its tabs.',
    annotations: { destructiveHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const was = Boolean(state.proc);
      killBrowser();
      // nothing tracked: a leftover instance may still hold the private profile (crashed server, hand-off) - clear it
      const left = was ? 0 : await killProfileProcesses(profileDir());
      return text(was ? 'Tarayıcı kapatıldı.' : left ? `Tarayıcı bu oturumda açık değildi; profilin ${left} artık süreci temizlendi.` : 'Tarayıcı zaten kapalı.');
    }
  }
];

// every result also reports JS dialogs (alert/confirm/prompt) that were auto-accepted since the last call
for (const t of tools) {
  const inner = t.handler;
  t.handler = async (args) => {
    const r = await inner(args);
    const notes = [];
    for (const s of state.sessions.values()) while (s.notes.length) notes.push(s.notes.shift());
    if (notes.length && r && Array.isArray(r.content)) {
      const extra = `[otomatik kabul edilen JS diyaloğu: ${notes.join(' | ')}]`;
      const first = r.content.find((c) => c.type === 'text');
      if (first) first.text += '\n' + extra; else r.content.push({ type: 'text', text: extra });
    }
    return r;
  };
}

process.on('exit', killBrowser);

module.exports = { tools, cleanup: killBrowser, normalizeUrl };
