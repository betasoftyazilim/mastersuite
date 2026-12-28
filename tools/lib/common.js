'use strict';

/**
 * Shared, dependency-free helpers for every tool in tools/ (Node core only).
 * One implementation of: argument parsing, project-root discovery, file walking, text reading,
 * HTTP fetching and report emission — so tools stop carrying their own drifting copies.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');

const IGNORE_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'bin', 'obj', '.git', '.svn', '.hg', '.idea', '.vs', '__pycache__', 'target', 'release', 'storage', 'cache', '.next', '.venv']);
const ROOT_MARKERS = ['composer.json', 'package.json', '.git', 'artisan', 'pyproject.toml', 'Cargo.toml', 'go.mod', path.join('public', 'index.php')];

/**
 * --key=value, --flag, --no-flag, positional. Returns { _: [...], key: value|true|false }.
 * valueFlags names the flags that take a value, so "--paths a,b" works like "--paths=a,b"; a following token that
 * starts with "--" (or no token) leaves the flag boolean true. Without valueFlags nothing changes.
 */
function parseArgs(argv = process.argv.slice(2), valueFlags = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, ...r] = a.slice(2).split('=');
      if (k.startsWith('no-') && !r.length) out[k.slice(3)] = false;
      else if (!r.length && valueFlags.includes(k) && i + 1 < argv.length && !String(argv[i + 1]).startsWith('--')) out[k] = argv[++i];
      else out[k] = r.length ? r.join('=') : true;
    } else out._.push(a);
  }
  return out;
}

/** Walks up from startDir to the nearest project marker; falls back to startDir. */
function findProjectRoot(startDir) {
  let dir = path.resolve(startDir || process.cwd());
  const origin = dir;
  while (true) {
    if (ROOT_MARKERS.some((m) => fs.existsSync(path.join(dir, m)))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return origin;
    dir = parent;
  }
}

function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); }

/** UTF-8 text without a leading BOM. */
function readText(file) { return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); }

function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

/**
 * Collects files under root (or [root] itself when it is a file).
 * opts: { exts:['.php'], ignore:Set, limit:5000, hidden:false, maxBytes }
 * When the limit cuts the walk short the returned array carries a non-enumerable `truncated = true`,
 * so a caller can warn that it saw only part of the tree instead of silently reporting a subset.
 */
function walk(root, opts = {}) {
  const { exts = null, ignore = IGNORE_DIRS, limit = 5000, hidden = false, maxBytes = 5 * 1024 * 1024 } = opts;
  const abs = path.resolve(root);
  let st;
  try { st = fs.statSync(abs); } catch { return []; }
  if (st.isFile()) return [abs];
  const out = [];
  const stack = [abs];
  let truncated = false;
  while (stack.length) {
    if (out.length >= limit) { truncated = true; break; }
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!hidden && e.name.startsWith('.') && e.name !== '.htaccess') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!ignore.has(e.name)) stack.push(p); continue; }
      if (!e.isFile()) continue;
      if (exts && !exts.includes(path.extname(e.name).toLowerCase())) continue;
      try { if (fs.statSync(p).size > maxBytes) continue; } catch { continue; }
      if (out.length >= limit) { truncated = true; break; }
      out.push(p);
    }
    if (truncated) break;
  }
  out.sort();
  if (truncated) {
    Object.defineProperty(out, 'truncated', { value: true, enumerable: false });
  }
  return out;
}

/** HTTP(S) GET/HEAD with redirect following. Resolves { status, headers, body, url }. */
function fetchUrl(target, opts = {}, redirects = 0) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(target); } catch { return reject(new Error('Invalid URL: ' + target)); }
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, {
      method: opts.method || 'GET',
      headers: Object.assign({
        'User-Agent': 'master-suite-tools/3.0 (+audit)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }, opts.headers || {}),
      timeout: opts.timeout || 20000
    }, (res) => {
      const loc = res.headers.location;
      if (res.statusCode >= 300 && res.statusCode < 400 && loc && redirects < 6) {
        res.resume();
        return resolve(fetchUrl(new URL(loc, u).toString(), opts, redirects + 1));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => { size += c.length; if (size <= (opts.maxBytes || 5 * 1024 * 1024)) chunks.push(c); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8'), url: u.toString() }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (opts.body) req.write(opts.body);
    req.end();
  });
}

/** URL or local file -> { html, status, finalUrl, headers }. */
async function loadHtml(target) {
  if (/^https?:\/\//i.test(target)) {
    const r = await fetchUrl(target);
    return { html: r.body, status: r.status, finalUrl: r.url, headers: r.headers };
  }
  const p = path.resolve(target);
  return { html: readText(p), status: 200, finalUrl: 'file://' + p, headers: {} };
}

/**
 * Prints a tools/lib/report.js report as text or (--json) JSON and returns the exit code
 * (0 = no FAIL, 1 = at least one FAIL). Usage: process.exit(emit(report, args)).
 */
function emit(report, args = {}) {
  const s = report.summary();
  const exitCode = s.fail === 0 ? 0 : 1;
  try {
    const rawTarget = (Array.isArray(args._) && args._[0]) || process.argv.slice(2).find((a) => !a.startsWith('-')) || '';
    const isTempNoHome = !process.env.MASTER_SUITE_HOME && rawTarget && path.resolve(rawTarget).toLowerCase().startsWith(os.tmpdir().toLowerCase());
    if (!isTempNoHome) {
      require('../brain/m3-memory/memory_logger').logVerificationRun({
        toolName: path.basename(process.argv[1] || 'tool', '.js'),
        target: String(rawTarget).slice(0, 180),
        exitCode,
        passCount: s.pass,
        failCount: s.fail,
        warnCount: s.warn,
        skippedCount: s.skipped || 0,
        projectSlug: path.basename(process.cwd()).toLowerCase(),
      });
    }
  } catch { /* non-fatal: never break stdout or tool exit */ }
  if (args.json) { console.log(JSON.stringify(report.toJson(), null, 2)); return exitCode; }
  console.log(report.toText({ verbose: Boolean(args.verbose) }));
  return exitCode;
}

module.exports = { IGNORE_DIRS, parseArgs, findProjectRoot, ensureDir, readText, isBinary, walk, fetchUrl, loadHtml, emit };
