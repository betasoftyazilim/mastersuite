'use strict';

/**
 * Single source of truth for "which file extension is which language and how is it verified fast", plus the
 * one toolchain resolver/runner (tools/verify.js and tools/test.js share it — no second table, no second
 * spawn helper). Kept as plain data so the dispatcher never spends reasoning on which compiler to call.
 *
 * Check kinds (interpreted by tools/verify.js):
 *   file      run `command(file)` once per matched file (parallel, output captured)
 *   project   find the nearest ancestor holding one of `projectMarkers`, run `command(root, marker)` once per root
 *   inline    in-process check implemented by verify.js (`fn`)
 *   frontend  in-process heuristic scan (tools/lib/frontend_identifiers.js)
 *   detect    only report which build system is present
 *   manual    nothing to run automatically — reported as MANUAL with `note`
 * A check may restrict itself to a subset of the language's extensions with `exts`. A project check may name a
 * `standalone` handler (implemented by verify.js) that runs a syntax-only check on files that have no project file above them.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { IGNORE_DIRS: BASE_IGNORE } = require('./common');
const { GENERATED_DIRS, WALK_IGNORE } = require('./filters');

const WIN = process.platform === 'win32';

// Directories that are build output in every ecosystem are pruned while walking. Ambiguous names (cache, storage, build, out,
// target, packages, coverage ...) are NOT pruned any more: `themes/admin/settings/cache/index.php` is real source. They are
// judged per file by isAmbiguousGenerated() (a project marker next to the folder, or a .gitignore holding "*" inside it).
const IGNORE_DIRS = new Set([...WALK_IGNORE, 'venv', '.venv', '.svelte-kit', '.turbo']);
const AMBIGUOUS_DIRS = new Set([...BASE_IGNORE, ...GENERATED_DIRS, 'out', 'coverage'].filter((n) => !IGNORE_DIRS.has(n)));
const PROJECT_MARKERS = ['package.json', 'composer.json', 'Cargo.toml', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts', 'go.mod', 'pyproject.toml', 'CMakeLists.txt', 'Makefile'];
const markerCache = new Map();

function hasProjectMarker(dir, solutionOnly) {
  const key = (solutionOnly ? 's|' : 'p|') + dir;
  if (markerCache.has(key)) return markerCache.get(key);
  let names = [];
  try { names = fs.readdirSync(dir); } catch { /* unreadable */ }
  const hit = names.some((n) => (!solutionOnly && PROJECT_MARKERS.includes(n)) || (solutionOnly ? /\.(sln|slnx)$/i : /\.(csproj|vbproj|fsproj|sln|slnx|vcxproj)$/i).test(n));
  markerCache.set(key, hit);
  return hit;
}

/**
 * Name of the ambiguous folder (cache, storage, build ...) that makes `file` generated output, or null.
 * `root` is the scan root: only folders BELOW it count. A folder is generated when its parent holds a project marker
 * (package.json, composer.json, *.csproj, Cargo.toml, build.gradle ...) or when it carries a .gitignore containing "*".
 */
function isAmbiguousGenerated(file, root) {
  const segs = path.relative(root, file).split(/[\\/]/).slice(0, -1);
  for (let i = 0; i < segs.length; i++) {
    if (!AMBIGUOUS_DIRS.has(segs[i].toLowerCase())) continue;
    const parent = path.join(root, ...segs.slice(0, i));
    // "packages" is a monorepo source folder as often as a legacy NuGet cache: only a solution file beside it proves the latter.
    if (hasProjectMarker(parent, segs[i].toLowerCase() === 'packages')) return segs[i].toLowerCase();
    try { if (/^\*\s*$/m.test(fs.readFileSync(path.join(root, ...segs.slice(0, i + 1), '.gitignore'), 'utf8'))) return segs[i].toLowerCase(); } catch { /* no .gitignore */ }
  }
  return null;
}

// Python syntax check that never writes __pycache__ (py_compile would). Prints the stock SyntaxError text.
const PY_SYNTAX_CHECK = [
  'import sys, tokenize, traceback',
  'p = sys.argv[1]',
  'try:',
  '    with tokenize.open(p) as f:',
  '        src = f.read()',
  "    compile(src, p, 'exec')",
  'except (SyntaxError, ValueError, UnicodeDecodeError) as e:',
  '    sys.stderr.write("".join(traceback.format_exception_only(type(e), e)))',
  '    sys.exit(1)'
].join('\n');

const TS_EXTS = ['.ts', '.tsx', '.mts', '.cts'];
const JS_EXTS = ['.js', '.jsx', '.mjs', '.cjs'];

/* ------------------------------------------------------------------ builds that must not write into the project */

const rmDir = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp dir: best effort */ } };

let dotnetMajorCache;
/** Major version of the installed dotnet SDK; null when it cannot be read, -1 when dotnet is not installed. */
function dotnetMajor() {
  if (dotnetMajorCache !== undefined) return dotnetMajorCache;
  if (!resolveTool('dotnet')) return (dotnetMajorCache = -1);
  const m = /^(\d+)\./.exec(runTool('dotnet', ['--version'], { timeout: 30000 }).output);
  return (dotnetMajorCache = m ? Number(m[1]) : null);
}

/**
 * MSBuild arguments that send bin/ obj/ and the restore output to a throw-away folder (.NET SDK 8+: UseArtifactsOutput +
 * ArtifactsPath, also valid for .sln/.slnx builds where a plain -o only produces warning NETSDK1194).
 * Returns { dir, args, cleanup }; call cleanup() when the build and any `--no-build` follow-up are done.
 */
function dotnetArtifacts() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-dotnet-'));
  return { dir, args: ['-nologo', '-v:q', '-p:UseArtifactsOutput=true', '-p:ArtifactsPath=' + dir, '-p:UseSharedCompilation=false'], cleanup: () => rmDir(dir) };
}

/** Project build command of the csharp check: never writes bin/obj into the project; an old SDK is SKIPPED, not run. */
function csharpBuild(root, marker) {
  const major = dotnetMajor();
  if (major === -1) return { cmd: 'dotnet', args: ['build', marker || '.'] }; // missing tool: the caller reports it
  if (!major || major < 8) return { skip: `dotnet SDK ${major || '?'} < 8: bin/obj yazmadan derleme yok (UseArtifactsOutput .NET 8+)` };
  const art = dotnetArtifacts();
  return { cmd: 'dotnet', args: ['build', marker || '.', ...art.args], cleanup: art.cleanup };
}

/** Cargo.lock in the crate/workspace folder or up to 3 ancestors, else null. */
function findCargoLock(root) {
  let dir = root;
  for (let i = 0; i < 4; i++) {
    if (exists(path.join(dir, 'Cargo.lock'))) return path.join(dir, 'Cargo.lock');
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** `cargo check` with the target folder in a throw-away dir; --locked needs (and so proves) an existing Cargo.lock. */
function rustBuild(root) {
  if (!findCargoLock(root)) return { skip: 'Cargo.lock yok (cargo check Cargo.lock yazar) — önce projede `cargo generate-lockfile` çalıştırın' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-cargo-'));
  return { cmd: 'cargo', args: ['check', '--locked'], env: { CARGO_TARGET_DIR: dir }, cleanup: () => rmDir(dir) };
}

/** `go build` that drops executables into a throw-away folder instead of the project directory. */
function goBuild() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-go-'));
  return { cmd: 'go', args: ['build', '-o', dir + path.sep, './...'], cleanup: () => rmDir(dir) };
}

/** Gradle settings root (settings.gradle[.kts] up to 6 levels up) else the folder itself. */
function gradleRoot(root) {
  let dir = root;
  for (let i = 0; i < 6; i++) {
    if (exists(path.join(dir, 'settings.gradle')) || exists(path.join(dir, 'settings.gradle.kts'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return root;
}

/** MANUAL text for a JVM/Kotlin project: the exact command, why it is not run (it writes target/, build/, .gradle/). */
function jvmNote(root, marker) {
  if (marker === 'pom.xml') return 'Maven derlemesi projeye yazar (target/) — otomatik çalıştırılmaz. Elle: `mvn -q compile`.';
  const top = gradleRoot(root);
  const wrapper = exists(path.join(top, WIN ? 'gradlew.bat' : 'gradlew')) ? path.join(top, WIN ? 'gradlew.bat' : 'gradlew') : 'gradle';
  let android = false;
  for (const dir of [...new Set([root, top])]) {
    for (const f of ['build.gradle', 'build.gradle.kts']) {
      try { if (/com\.android\./.test(fs.readFileSync(path.join(dir, f), 'utf8'))) android = true; } catch { /* no such file */ }
    }
  }
  if (android) return `Android modülü: \`${shortPath(wrapper)} :app:compileDebugJavaWithJavac\` (veya compileDebugKotlin) elle çalıştırın — Android SDK gerekir, build/ ve .gradle/ yazar; \`compileJava\` görevi Android'de yoktur.`;
  return `Gradle derlemesi projeye yazar (build/, .gradle/) — otomatik çalıştırılmaz. Elle: \`${shortPath(wrapper)} compileJava\` (Kotlin: compileKotlin).`;
}

const LANGUAGES = [
  {
    name: 'python', skill: 'python', exts: ['.py'],
    checks: [{ id: 'python', kind: 'file', command: (f) => ({ cmd: 'python', args: ['-c', PY_SYNTAX_CHECK, f] }) }]
  },
  {
    name: 'php', skill: 'php', exts: ['.php', '.phtml'],
    checks: [
      { id: 'php', kind: 'file', command: (f) => ({ cmd: 'php', args: ['-d', 'display_errors=1', '-d', 'log_errors=0', '-l', f] }) },
      { id: 'php/include', kind: 'inline', fn: 'phpIncludes' },
      { id: 'php/charset', kind: 'inline', fn: 'phpCharset' }
    ]
  },
  {
    name: 'javascript', skill: 'typescript', exts: ['.js', '.mjs', '.cjs'],
    checks: [{ id: 'javascript', kind: 'file', command: (f) => ({ cmd: 'node', args: ['--check', f] }) }]
  },
  {
    // Type-check once per tsconfig.json root; JS files only join in when a tsconfig exists above them.
    name: 'typescript', skill: 'typescript', exts: [...TS_EXTS, ...JS_EXTS],
    checks: [{
      id: 'typescript', kind: 'project', projectMarkers: ['tsconfig.json'], requiredExts: TS_EXTS, standalone: 'tscSyntax',
      localBin: 'tsc', args: ['--noEmit']
    }]
  },
  {
    name: 'frontend', skill: 'html', exts: ['.jsx', '.tsx', '.vue', '.svelte'],
    checks: [
      { id: 'frontend', kind: 'frontend' },
      {
        id: 'svelte-check', kind: 'project', exts: ['.svelte'], projectMarkers: ['svelte.config.js', 'svelte.config.ts', 'svelte.config.mjs', 'package.json'],
        localBin: 'svelte-check', args: ['--threshold', 'error'], optionalBin: true,
        note: 'svelte-check yüklü değil (node_modules/.bin) — projenin kendi svelte-check komutunu çalıştırın.'
      },
      {
        id: 'vue-tsc', kind: 'project', exts: ['.vue'], projectMarkers: ['tsconfig.json', 'package.json'],
        localBin: 'vue-tsc', args: ['--noEmit'], optionalBin: true,
        note: 'vue-tsc yüklü değil (node_modules/.bin) — projenin kendi vue-tsc / vite build kontrolünü çalıştırın.'
      }
    ]
  },
  {
    name: 'json', skill: 'backend', exts: ['.json', '.jsonc'],
    checks: [{ id: 'json', kind: 'inline', fn: 'jsonSyntax' }]
  },
  {
    name: 'csharp', skill: 'net', exts: ['.cs'],
    checks: [{ id: 'csharp', kind: 'project', standalone: 'csharpSyntax', projectMarkers: ['*.csproj', '*.sln', '*.slnx'], command: csharpBuild }]
  },
  {
    name: 'cpp', skill: 'polyglot', exts: ['.cpp', '.cc', '.cxx', '.h', '.hpp'],
    checks: [{
      id: 'cpp', kind: 'detect', projectMarkers: ['CMakeLists.txt', 'Makefile', '*.vcxproj'],
      note: 'C++ derleme sistemleri çok değişken olduğundan otomatik çalıştırılmaz; yalnız hangisinin var olduğu tespit edilir.'
    }]
  },
  {
    name: 'java', skill: 'polyglot', exts: ['.java'],
    // Maven/Gradle write target/ build/ .gradle/ into the project and Android modules have no compileJava task: detect + MANUAL.
    checks: [{ id: 'java', kind: 'detect', projectMarkers: ['pom.xml', 'build.gradle', 'build.gradle.kts'], note: jvmNote }]
  },
  {
    name: 'kotlin', skill: 'polyglot', exts: ['.kt', '.kts'],
    checks: [{ id: 'kotlin', kind: 'detect', projectMarkers: ['build.gradle.kts', 'build.gradle', 'pom.xml'], note: jvmNote }]
  },
  {
    name: 'go', skill: 'polyglot', exts: ['.go'],
    checks: [{ id: 'go', kind: 'project', standalone: 'goSyntax', projectMarkers: ['go.mod'], command: goBuild }]
  },
  {
    name: 'rust', skill: 'polyglot', exts: ['.rs'],
    checks: [{ id: 'rust', kind: 'project', standalone: 'rustSyntax', projectMarkers: ['Cargo.toml'], command: rustBuild }]
  },
  {
    name: 'sql', skill: 'backend', exts: ['.sql'],
    checks: [{ id: 'sql', kind: 'manual', note: 'SQL için genel bir "derleme" adımı yok — gerçek veri üzerinde EXPLAIN / EXPLAIN ANALYZE ile gözden geçirin.' }]
  }
];

/** All languages that claim this file's extension (a .tsx file is both typescript and frontend). */
function languagesFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return LANGUAGES.filter((l) => l.exts.includes(ext));
}

/** First matching language (kept for older callers). */
function findExtLanguage(filePath) { return languagesFor(filePath)[0] || null; }

/** The per-file syntax command builder of a language ('php', 'python', 'javascript'): f => { cmd, args }. */
function syntaxCommand(languageName) {
  const lang = LANGUAGES.find((l) => l.name === languageName);
  const check = lang && lang.checks.find((c) => c.kind === 'file');
  return check ? check.command : null;
}

/* ------------------------------------------------------------------ toolchain resolution */

// Canonical install locations (user rules, section 7) tried when the tool is not on PATH.
const FALLBACKS = {
  php: [
    'C:\\Prolocal\\bin\\php\\php-8.3.18-nts-Win32-vs16-x64\\php.exe',
    'C:\\Prolocal\\bin\\php\\php-8.4.5-nts-Win32-vs17-x64\\php.exe',
    '/opt/homebrew/bin/php'
  ],
  python: [
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Python', 'Python314', 'python.exe'),
    'C:\\Prolocal\\bin\\python\\python-3.14.7\\python.exe',
    '/opt/homebrew/bin/python3', '/usr/bin/python3'
  ]
};
const NAME_CANDIDATES = { python: WIN ? ['python', 'python3', 'py'] : ['python3', 'python'] };
const PROBE_ARGS = { php: ['-v'], go: ['version'] };
const PROBE_MUST_MATCH = { python: /Python \d/ }; // rejects the Microsoft Store "python.exe" stub

const resolved = new Map();

function exists(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }

function searchPath(name) {
  if (path.isAbsolute(name) || /[\\/]/.test(name)) return exists(name) ? path.resolve(name) : null;
  const dirs = (process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean);
  const exts = WIN ? (path.extname(name) ? [''] : ['.exe', '.com', '.cmd', '.bat']) : [''];
  for (const d of dirs) {
    for (const e of exts) {
      const p = path.join(d, name + e);
      if (exists(p)) return p;
    }
  }
  return null;
}

function plan(file, args) {
  if (WIN && /\.(cmd|bat)$/i.test(file)) {
    const q = (a) => (a === '' ? '""' : /[\s"^&|<>()%!]/.test(a) ? '"' + a.replace(/"/g, '\\"') + '"' : a);
    return { file: [file, ...args].map(q).join(' '), args: [], shell: true };
  }
  return { file, args, shell: false };
}

function probeOk(name, file) {
  const p = plan(file, PROBE_ARGS[name] || ['--version']);
  const r = spawnSync(p.file, p.args, { shell: p.shell, encoding: 'utf8', timeout: 20000, windowsHide: true });
  if (r.error || r.status !== 0) return false;
  const re = PROBE_MUST_MATCH[name];
  return re ? re.test((r.stdout || '') + (r.stderr || '')) : true;
}

/**
 * Absolute path of an executable, or null. Searches PATH (.exe before .cmd/.bat on Windows), then the canonical
 * install locations; python candidates (python/python3/py) are probed so the Windows Store stub is rejected.
 * Explicit paths are only checked for existence. 'node' is always the running interpreter.
 */
function resolveTool(name) {
  if (resolved.has(name)) return resolved.get(name);
  let found = null;
  if (name === 'node') found = process.execPath;
  else if (path.isAbsolute(name) || /[\\/]/.test(name)) found = searchPath(name);
  else {
    const names = NAME_CANDIDATES[name] || [name];
    const candidates = [];
    for (const n of names) { const p = searchPath(n); if (p) candidates.push(p); }
    for (const p of FALLBACKS[name] || []) if (exists(p)) candidates.push(p);
    for (const c of candidates) { if (probeOk(name, c)) { found = c; break; } }
  }
  resolved.set(name, found);
  return found;
}

/** node_modules/.bin/<name>(.cmd) under root, or null. */
function localBin(root, name) {
  const p = path.join(root, 'node_modules', '.bin', name + (WIN ? '.cmd' : ''));
  return exists(p) ? p : null;
}

const MAX_BUFFER = 64 * 1024 * 1024;
const MISSING = { missing: true, status: null, signal: null, stdout: '', stderr: '', output: '', error: null, timedOut: false, ms: 0 };

function shape(r, t0) {
  return {
    missing: false,
    status: r.status === undefined ? null : r.status,
    signal: r.signal || null,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
    output: ((r.stdout || '') + (r.stderr || '')).trim(),
    error: r.error || null,
    timedOut: Boolean(r.error && r.error.code === 'ETIMEDOUT') || Boolean(r.timedOut),
    ms: Date.now() - t0
  };
}

// Python tools get UTF-8 stdio and file names (Turkish paths in SyntaxError text) and must not drop __pycache__ into the project.
const TOOL_ENV = { PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' };
const toolEnv = (extra) => Object.assign({}, process.env, TOOL_ENV, extra || {});

/** Kills a process AND its descendants (a .cmd/.bat shim or npm leaves grandchildren that keep writing after a plain kill). */
function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (WIN) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }
  } catch { try { child.kill(); } catch { /* already gone */ } }
}

/** Synchronous run with captured output. opts: { cwd, timeout (ms), env (merged over process.env) }. cmd is a tool name or an explicit path. */
function runTool(cmd, args = [], opts = {}) {
  const file = resolveTool(cmd);
  if (!file) return Object.assign({}, MISSING);
  const p = plan(file, args);
  const t0 = Date.now();
  const r = spawnSync(p.file, p.args, {
    cwd: opts.cwd, env: toolEnv(opts.env), shell: p.shell, encoding: 'utf8',
    timeout: opts.timeout || 600000, maxBuffer: MAX_BUFFER, windowsHide: true
  });
  return shape(r, t0);
}

/** Async twin of runTool (used for the parallel per-file checks). Never rejects. */
function runToolAsync(cmd, args = [], opts = {}) {
  return new Promise((resolve) => {
    const file = resolveTool(cmd);
    if (!file) return resolve(Object.assign({}, MISSING));
    const p = plan(file, args);
    const t0 = Date.now();
    let child;
    try {
      child = spawn(p.file, p.args, { cwd: opts.cwd, env: toolEnv(opts.env), shell: p.shell, windowsHide: true, detached: !WIN });
    } catch (error) {
      return resolve(shape({ status: null, error }, t0));
    }
    const out = [], err = [];
    let size = 0, timedOut = false, done = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, opts.timeout || 600000);
    const take = (arr) => (c) => { size += c.length; if (size <= MAX_BUFFER) arr.push(c); };
    child.stdout.on('data', take(out));
    child.stderr.on('data', take(err));
    const finish = (r) => { if (done) return; done = true; clearTimeout(timer); resolve(shape(Object.assign({ timedOut }, r), t0)); };
    child.on('error', (error) => finish({ status: null, error }));
    child.on('close', (status, signal) => finish({ status, signal, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8') }));
  });
}

const CONCURRENCY = Math.max(2, Math.min(8, os.cpus().length));

/** Runs worker over items with at most `size` in flight; keeps result order. */
async function pool(items, worker, size = CONCURRENCY) {
  const results = new Array(items.length);
  let next = 0;
  const run = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
  return results;
}

/** A process that died from a crash (Windows STATUS_ACCESS_VIOLATION 0xC0000005, SIGSEGV ...) instead of reporting a result. */
function isCrash(r) {
  if (!r || r.missing || r.timedOut || r.error) return false;
  return Boolean(r.signal) || r.status === null || r.status < 0 || r.status >= 0xC0000000;
}

/** runToolAsync that repeats a crashed run (php.exe with a faulty php.ini extension dies intermittently on valid files). */
async function runToolRetry(cmd, args = [], opts = {}, tries = 3) {
  let r = await runToolAsync(cmd, args, opts);
  for (let i = 1; i < tries && isCrash(r); i++) r = await runToolAsync(cmd, args, opts);
  r.crashed = isCrash(r);
  return r;
}

/* ------------------------------------------------------------------ display helpers shared by the tools */

/** Path relative to cwd when it lives below it, otherwise unchanged (keeps report rows short). */
function shortPath(file, cwd = process.cwd()) {
  const r = path.relative(cwd, file);
  return !r || r.startsWith('..') || path.isAbsolute(r) ? file : r;
}

/** Token economy: keeps the first `head` and last `tail` lines of long output and truncates absurdly long lines. */
function clip(text, { head = 40, tail = 0 } = {}) {
  const lines = String(text || '').replace(/\r\n/g, '\n').trim().split('\n').map((l) => (l.length > 400 ? l.slice(0, 400) + ' …' : l));
  if (lines.length <= head + tail) return lines.join('\n');
  const parts = lines.slice(0, head);
  parts.push(`… (${lines.length - head - tail} satır kısaltıldı)`);
  if (tail) parts.push(...lines.slice(-tail));
  return parts.join('\n');
}

module.exports = {
  LANGUAGES, IGNORE_DIRS, PY_SYNTAX_CHECK, TS_EXTS, JS_EXTS, CONCURRENCY,
  languagesFor, findExtLanguage, syntaxCommand, isAmbiguousGenerated,
  resolveTool, localBin, runTool, runToolAsync, runToolRetry, killTree, isCrash, pool,
  dotnetMajor, dotnetArtifacts,
  shortPath, clip
};
