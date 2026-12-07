/**
 * Vercel Labs agent-browser CLI wrapper for master-suite MCP server.
 * Uses the native Rust binary (agent-browser) for token-efficient snapshots (@e1, @e2) and CDP automation.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const { execFile, execFileSync } = require('child_process');
const { text, fail, image, truncate } = require('./common');

const execFileAsync = promisify(execFile);
const activeSessions = new Set();
let cachedBin = null;

function resolveAgentBrowserBin() {
  if (cachedBin && fs.existsSync(cachedBin)) return cachedBin;

  const ext = process.platform === 'win32' ? '.exe' : '';
  const binName = `agent-browser-${process.platform}-${process.arch}${ext}`;
  const candidates = [
    process.env.AGENT_BROWSER_BIN,
    process.env.APPDATA && path.join(process.env.APPDATA, 'npm', 'node_modules', 'agent-browser', 'bin', binName),
    path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules', 'agent-browser', 'bin', binName),
    `/usr/local/lib/node_modules/agent-browser/bin/${binName}`,
    `/usr/lib/node_modules/agent-browser/bin/${binName}`,
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) {
      cachedBin = c;
      return c;
    }
  }

  try {
    const npmRoot = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '-g'], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    }).trim();
    const p = path.join(npmRoot, 'agent-browser', 'bin', binName);
    if (fs.existsSync(p)) {
      cachedBin = p;
      return p;
    }
  } catch { /* fallback below */ }

  return process.platform === 'win32' ? 'agent-browser.cmd' : 'agent-browser';
}

async function runAgentBrowser(args, session) {
  const bin = resolveAgentBrowserBin();
  const fullArgs = [];
  const sess = session ? String(session).trim() : '';
  if (sess) {
    fullArgs.push('--session', sess);
    activeSessions.add(sess);
  } else {
    activeSessions.add('default');
  }
  fullArgs.push(...args.map(String));

  const isCmd = process.platform === 'win32' && bin.toLowerCase().endsWith('.cmd');
  const command = isCmd ? 'cmd.exe' : bin;
  const finalArgs = isCmd ? ['/d', '/s', '/c', bin, ...fullArgs] : fullArgs;

  try {
    const { stdout, stderr } = await execFileAsync(command, finalArgs, {
      encoding: 'utf8',
      timeout: 60000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    });
    const out = [stdout, stderr].filter((s) => s && s.trim()).join('\n').trim();
    return { ok: true, output: out || '(tamamlandı)' };
  } catch (err) {
    const out = [err.stdout, err.stderr, err.message].filter((s) => s && String(s).trim()).join('\n').trim();
    return { ok: false, output: out || 'agent-browser çalıştırılamadı.' };
  }
}

const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });
const bool = (description) => ({ type: 'boolean', description });
const num = (description) => ({ type: 'number', description });
const sessProp = { session: str('Optional named session id') };

const tools = [
  {
    name: 'agent_browser_open',
    description: 'Open a URL with vercel-labs/agent-browser (launches daemon if needed).',
    annotations: { openWorldHint: true },
    inputSchema: S({ url: str('Target URL to navigate to'), ...sessProp }, ['url']),
    handler: async (a) => {
      const r = await runAgentBrowser(['open', a.url], a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_snapshot',
    description: 'Get a token-efficient accessibility snapshot with @e1/@e2 element refs.',
    annotations: { readOnlyHint: true },
    inputSchema: S({
      interactive: bool('Include interactive elements only (-i)'),
      compact: bool('Compact tree output (-c)'),
      ...sessProp,
    }),
    handler: async (a) => {
      const args = ['snapshot'];
      if (a.interactive) args.push('-i');
      if (a.compact) args.push('-c');
      const r = await runAgentBrowser(args, a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_click',
    description: 'Click an element by snapshot ref (@e1) or CSS selector.',
    inputSchema: S({ target: str('Snapshot ref (e.g. @e1) or selector'), ...sessProp }, ['target']),
    handler: async (a) => {
      const r = await runAgentBrowser(['click', a.target], a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_fill',
    description: 'Clear and fill an input field by snapshot ref (@e1) or CSS selector.',
    inputSchema: S({ target: str('Snapshot ref (e.g. @e1) or selector'), value: str('Text to fill'), ...sessProp }, ['target', 'value']),
    handler: async (a) => {
      const r = await runAgentBrowser(['fill', a.target, a.value], a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_press',
    description: 'Press a keyboard key (e.g. Enter, Tab, Escape).',
    inputSchema: S({ key: str('Key name'), ...sessProp }, ['key']),
    handler: async (a) => {
      const r = await runAgentBrowser(['press', a.key], a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_get',
    description: 'Read page or element info (text, html, value, url, title).',
    annotations: { readOnlyHint: true },
    inputSchema: S({
      what: { type: 'string', enum: ['text', 'html', 'value', 'url', 'title'] },
      target: str('Snapshot ref (@e1) or selector (required for text/html/value)'),
      ...sessProp,
    }, ['what']),
    handler: async (a) => {
      const args = ['get', a.what];
      if (a.target) args.push(a.target);
      const r = await runAgentBrowser(args, a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_eval',
    description: 'Evaluate JavaScript in the active agent-browser page.',
    inputSchema: S({ script: str('JavaScript expression or function'), ...sessProp }, ['script']),
    handler: async (a) => {
      const r = await runAgentBrowser(['eval', a.script], a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_wait',
    description: 'Wait for milliseconds, a selector, or text to appear.',
    inputSchema: S({ target: str('Milliseconds (e.g. "1000") or CSS selector'), text: str('Wait for text (--text)'), ...sessProp }),
    handler: async (a) => {
      const args = ['wait'];
      if (a.text) args.push('--text', a.text);
      else if (a.target) args.push(a.target);
      else args.push('1000');
      const r = await runAgentBrowser(args, a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_screenshot',
    description: 'Capture a screenshot via agent-browser and return the PNG image.',
    annotations: { readOnlyHint: true },
    inputSchema: S({ fullPage: bool('Capture full scrollable page (--full)'), path: str('Optional output file path'), ...sessProp }),
    handler: async (a) => {
      const tempFile = !a.path;
      const outPath = a.path ? path.resolve(a.path) : path.join(os.tmpdir(), `agent-browser-${Date.now()}.png`);
      const args = ['screenshot', outPath];
      if (a.fullPage) args.push('--full');
      const r = await runAgentBrowser(args, a.session);
      if (!r.ok) return fail(truncate(r.output));
      try {
        const buf = fs.readFileSync(outPath);
        if (tempFile) {
          try { fs.unlinkSync(outPath); } catch { /* ignore */ }
        }
        return { content: [image(buf, 'image/png'), { type: 'text', text: tempFile ? 'Ekran görüntüsü alındı.' : `Kaydedildi: ${outPath}` }] };
      } catch (err) {
        return fail(`Ekran görüntüsü okunamadı: ${err.message}`);
      }
    },
  },
  {
    name: 'agent_browser_close',
    description: 'Close an active agent-browser session.',
    inputSchema: S({ ...sessProp }),
    handler: async (a) => {
      const r = await runAgentBrowser(['close'], a.session);
      activeSessions.delete(a.session ? String(a.session).trim() : 'default');
      return r.ok ? text(r.output) : fail(r.output);
    },
  },
  {
    name: 'agent_browser_run',
    description: 'Run any agent-browser subcommand (cookies, storage, network, tab, scroll, select, hover, back, reload...).',
    annotations: { openWorldHint: true },
    inputSchema: S({
      args: { type: 'array', items: { type: 'string' }, description: 'CLI arguments passed to agent-browser' },
      ...sessProp,
    }, ['args']),
    handler: async (a) => {
      if (!Array.isArray(a.args) || a.args.length === 0) return fail('"args" dizisi boş olamaz.');
      const r = await runAgentBrowser(a.args, a.session);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'agent_browser_smoke',
    description: 'One-shot live UI smoke test: checks title, <main>/<h1>, broken images, and 375px/1280px horizontal overflow.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ url: str('Target URL to smoke test') }, ['url']),
    handler: async (a) => {
      const sess = `smoke-${Date.now().toString(36)}`;
      try {
        const openR = await runAgentBrowser(['open', a.url], sess);
        if (!openR.ok) return fail(`Açılış başarısız: ${openR.output}`);

        const checkJs = `(() => {
          const imgs = [...document.querySelectorAll('img')];
          const broken = imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src') || 'no-src').slice(0, 5);
          const h1s = document.querySelectorAll('h1').length;
          const hasMain = !!document.querySelector('main');
          return JSON.stringify({
            title: document.title,
            h1s,
            hasMain,
            imgCount: imgs.length,
            broken,
            desktopOverflow: document.documentElement.scrollWidth > window.innerWidth
          });
        })()`;
        const dRes = await runAgentBrowser(['eval', checkJs], sess);
        await runAgentBrowser(['set', 'viewport', '375', '812'], sess);
        const mRes = await runAgentBrowser(['eval', 'JSON.stringify({mobileOverflow: document.documentElement.scrollWidth > window.innerWidth, sw: document.documentElement.scrollWidth, iw: window.innerWidth})'], sess);
        const errRes = await runAgentBrowser(['errors'], sess);

        const parseOut = (s) => {
          try {
            const cleaned = String(s).trim().replace(/^"(.*)"$/s, '$1').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
            return JSON.parse(cleaned);
          } catch { return null; }
        };
        const d = parseOut(dRes.output) || { raw: dRes.output };
        const m = parseOut(mRes.output) || { raw: mRes.output };
        const hasErr = errRes.ok && errRes.output && !/no errors|\(tamamlandı\)/i.test(errRes.output);
        const lines = [
          `URL: ${a.url}`,
          `Title: ${d.title || '-'} | <main>: ${d.hasMain ? 'OK' : 'EKSIK'} | <h1>: ${d.h1s ?? '?'}`,
          `Images: ${d.imgCount ?? '?'} (broken: ${Array.isArray(d.broken) ? d.broken.length : '?'})`,
          `Overflow: desktop=${Boolean(d.desktopOverflow)} | mobile(375px)=${Boolean(m.mobileOverflow)} (${m.sw || '?'}/${m.iw || '?'})`,
          `ConsoleErrors: ${hasErr ? errRes.output.slice(0, 300) : '0'}`,
        ];
        const failed = (Array.isArray(d.broken) && d.broken.length > 0) || d.desktopOverflow || m.mobileOverflow;
        return failed ? fail(lines.join('\n')) : text(lines.join('\n'));
      } finally {
        await runAgentBrowser(['close'], sess);
        activeSessions.delete(sess);
      }
    },
  },
];

function cleanup() {
  const bin = resolveAgentBrowserBin();
  const isCmd = process.platform === 'win32' && bin.toLowerCase().endsWith('.cmd');
  for (const sess of activeSessions) {
    const args = sess === 'default' ? ['close'] : ['--session', sess, 'close'];
    try {
      if (isCmd) execFileSync('cmd.exe', ['/d', '/s', '/c', bin, ...args], { timeout: 3000, windowsHide: true });
      else execFileSync(bin, args, { timeout: 3000, windowsHide: true });
    } catch { /* best effort */ }
  }
  activeSessions.clear();
}

module.exports = { tools, cleanup };
