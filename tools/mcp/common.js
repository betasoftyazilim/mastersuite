/**
 * Shared helpers for the master-suite MCP tool modules.
 * Zero dependencies. Every module exports { tools: [{ name, description, inputSchema, annotations?, handler }] }.
 *
 * Sandbox note: MASTER_SUITE_ALLOWED_ROOTS confines the fs_* tools, the path/project/target arguments of the check tools
 * and shell_run's cwd (real paths are compared, so junctions and symlinks cannot escape). It does NOT confine what a
 * shell_run command or a browser page does; treat both as unsandboxed. The browser refuses non-http(s) URLs while roots are set.
 */

'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const { StringDecoder } = require('string_decoder');

const IS_WIN = process.platform === 'win32';

// Token economy: tool output is capped at MAX_TEXT characters; the full text is spilled to a log file.
const MAX_TEXT = Number(process.env.MASTER_SUITE_MAX_CHARS) || 8000;

let spillSeq = 0;
/** Writes text to <tmp>/master-suite/<label>-<ts>-<pid>-<n>.log (never overwrites) and returns the path. */
function spill(label, content) {
  const dir = path.join(os.tmpdir(), 'master-suite');
  const file = path.join(dir, `${String(label).replace(/[^\w.-]+/g, '_')}-${Date.now()}-${process.pid}-${++spillSeq}.log`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, String(content), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  } catch { return '(spill yazılamadı)'; }
  return file;
}

function text(s) {
  return { content: [{ type: 'text', text: String(s) }] };
}

function fail(s) {
  return { content: [{ type: 'text', text: String(s) }], isError: true };
}

function image(buf, mimeType) {
  return { type: 'image', data: Buffer.from(buf).toString('base64'), mimeType };
}

function truncate(s, max = MAX_TEXT, keep = 'head') {
  s = String(s);
  if (s.length <= max) return s;
  const dropped = s.length - max;
  const note = `[... ${dropped} karakter kısaltıldı; tamamı: ${spill('cut', s)} ...]`;
  if (keep === 'tail') return `${note}\n` + s.slice(dropped);
  return s.slice(0, max) + `\n${note}`;
}

/** Real path of the longest existing ancestor + the not-yet-existing tail (junctions/symlinks resolved). */
function canonical(abs) {
  let cur = abs;
  const tail = [];
  for (;;) {
    try {
      const real = fs.realpathSync.native(cur);
      return tail.length ? path.join(real, ...tail.reverse()) : real;
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return abs;
      tail.push(path.basename(cur));
      cur = parent;
    }
  }
}

/** Optional sandbox: MASTER_SUITE_ALLOWED_ROOTS="C:\\a;C:\\b" limits the filesystem tools to those roots. */
function allowedRoots() {
  const raw = process.env.MASTER_SUITE_ALLOWED_ROOTS || '';
  return raw.split(path.delimiter).map((s) => s.trim()).filter(Boolean).map((s) => canonical(path.resolve(s)));
}

function resolvePath(p) {
  if (!p || typeof p !== 'string') throw new Error('"path" parametresi zorunlu');
  if (p.includes('\0')) throw new Error('Geçersiz yol: null bayt içeremez');
  const expanded = p === '~' || p.startsWith('~/') || p.startsWith('~\\') ? path.join(os.homedir(), p.slice(1)) : p;
  const abs = path.resolve(expanded);
  const roots = allowedRoots();
  if (!roots.length) return abs;
  const real = canonical(abs);
  const inside = roots.some((r) => {
    const rel = path.relative(r, real);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  });
  if (!inside) throw new Error(`Yol izinli kökler dışında: ${abs} (MASTER_SUITE_ALLOWED_ROOTS)`);
  return real;
}

/** Path argument of a check tool: untouched without a sandbox, otherwise resolved and confined like fs_*. */
function guardPath(p) {
  if (typeof p === 'string' && p.includes('\0')) throw new Error('Geçersiz yol: null bayt içeremez');
  return typeof p === 'string' && p && allowedRoots().length ? resolvePath(p) : p;
}

/** Same for an argument that may also be a URL (audit_seo target). */
function guardTarget(t) {
  return typeof t === 'string' && /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : guardPath(t);
}

function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

let strictExts = null;
const STRICT_NAMES = new Set(['.htaccess', '.htpasswd', '.env']);
/** True when a UTF-8 BOM is a defect for this file type (PHP, JSON, JS, HTML, CSS, SQL, YAML, TXT, MD ...). */
function isBomStrict(file) {
  const base = path.basename(String(file)).toLowerCase();
  if (STRICT_NAMES.has(base) || base.startsWith('.env.')) return true;
  if (!strictExts) strictExts = new Set(require('../lib/encoding').DEFAULT_SCAN_EXTS);
  return strictExts.has(path.extname(base));
}

/** Kills a process and all its descendants (taskkill /T on Windows, process group elsewhere). */
function killTree(pid) {
  if (!pid) return;
  try {
    if (IS_WIN) {
      const r = spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      if (r.error || r.status !== 0) {
        try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
      }
    } else {
      try { process.kill(-pid, 'SIGKILL'); } catch { process.kill(pid, 'SIGKILL'); }
    }
  } catch { /* already gone */ }
}

/**
 * Async child runner. Output is capped, a timeout or abort kills the whole tree and resolves at once, and a pipe held open
 * by an orphaned descendant never delays the result (resolves shortly after the child exits).
 * Resolves { stdout, stderr, code, signal, timedOut, aborted, capped, orphaned, error }.
 */
function runProcess(file, args, opts = {}) {
  const { cwd, env, input, timeoutMs = 120000, maxBuffer = 8 * 1024 * 1024, signal, graceMs = 300, spawnOpts = {} } = opts;
  return new Promise((resolve) => {
    const res = { stdout: '', stderr: '', code: null, signal: null, timedOut: false, aborted: false, capped: false, orphaned: false, error: null };
    if (signal && signal.aborted) { res.aborted = true; resolve(res); return; }
    let child;
    try {
      child = spawn(file, args, { ...spawnOpts, cwd, env, stdio: [input === undefined || input === null ? 'ignore' : 'pipe', 'pipe', 'pipe'], windowsHide: true, detached: !IS_WIN });
    } catch (err) { res.error = err.message; res.code = -1; resolve(res); return; }
    const dec = { stdout: new StringDecoder('utf8'), stderr: new StringDecoder('utf8') };
    let size = 0;
    let settled = false;
    let exitAt = 0;
    let timer = null;
    let grace = null;
    const onAbort = () => { res.aborted = true; killTree(child.pid); finish(); };
    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(grace);
      if (signal) signal.removeEventListener('abort', onAbort);
      res.stdout += dec.stdout.end();
      res.stderr += dec.stderr.end();
      for (const s of [child.stdout, child.stderr]) { try { s.destroy(); } catch { /* closed */ } }
      resolve(res);
    }
    const arm = () => {
      clearTimeout(grace);
      if (Date.now() - exitAt > 2000) { res.orphaned = true; finish(); return; }
      grace = setTimeout(() => { res.orphaned = true; finish(); }, graceMs);
    };
    const take = (key) => (d) => {
      size += d.length;
      if (size <= maxBuffer) res[key] += dec[key].write(d); else res.capped = true;
      if (exitAt) arm();
    };
    child.stdout.on('data', take('stdout'));
    child.stderr.on('data', take('stderr'));
    child.on('error', (err) => { res.error = err.message; if (res.code === null) res.code = -1; finish(); });
    child.on('exit', (code, sig) => { res.code = code; res.signal = sig; exitAt = Date.now(); arm(); });
    child.on('close', (code, sig) => { if (res.code === null) res.code = code; if (!res.signal) res.signal = sig; finish(); });
    timer = setTimeout(() => { res.timedOut = true; killTree(child.pid); finish(); }, timeoutMs);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    if (input !== undefined && input !== null) {
      child.stdin.on('error', () => { /* child closed stdin early */ });
      child.stdin.end(input);
    }
  });
}

module.exports = { MAX_TEXT, IS_WIN, spill, text, fail, image, truncate, resolvePath, guardPath, guardTarget, allowedRoots, stripBom, isBomStrict, killTree, runProcess };
