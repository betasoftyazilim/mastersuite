#!/usr/bin/env node
'use strict';

/**
 * test.js — ONE table-driven multi-language test runner (replaces tools/test/test_runner.js + run_*_test.js).
 *
 *   node tools/test.js <lang> <file-or-dir> [--mode=normal|full] [--timeout=<sec>] [--json] [--verbose]
 *
 *   net | csharp | dotnet   dotnet build (normal) / Release build with warnings-as-errors + dotnet test (full)
 *   php                     php -l + BOM scan (normal) / + Pest or PHPUnit from vendor/bin (full)
 *   node | js               node --check + BOM scan (normal) / + npm test or node --test (full)
 *   ts | typescript         node profile + tsc --noEmit when a tsconfig.json with a local tsc exists
 *   python | py             syntax compile + BOM scan (normal) / + pytest -v (full)
 *   go | golang             go vet + go test (normal) / go vet + go test -race -v (full)
 *   rust | rs               cargo check --quiet + cargo test (normal) / cargo test --all-features (full)
 *   html | frontend         undefined-identifier scan (.svelte/.vue/.jsx/.tsx) + BOM scan (normal) / + tools/seo.js (full)
 *   seo                     like html, but tools/seo.js runs in both modes
 *
 * Every command is captured (never inherited) and becomes ONE report row: PASS, FAIL (last ~60 lines of output) or
 * SKIPPED (tool not installed). A failing command stops the remaining commands. Exit code: 0 = no FAIL,
 * 1 = at least one FAIL, 2 = usage error.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseArgs, walk, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const L = require('./lib/language_map');
const enc = require('./lib/encoding');
const frontend = require('./lib/frontend_identifiers');
const { skipReason } = require('./lib/filters');

const TAIL_LINES = 60;
const MAX_ROWS = 10;

const USAGE = `Kullanım: node tools/test.js <dil> <dosya_veya_dizin> [--mode=normal|full] [--timeout=<sn>] [--json] [--verbose]
Diller: net|csharp|dotnet  php  node|js  ts|typescript  python|py  go|golang  rust|rs  html|frontend  seo
Modlar: normal (varsayılan) = hızlı cerrahi kontrol; full = tam regresyon / test süiti
Çıkış kodu: 0 = FAIL yok, 1 = FAIL var, 2 = kullanım hatası.`;

const ext = (f) => path.extname(f).toLowerCase();

/* ------------------------------------------------------------------ helpers */

/** Nearest ancestor-or-self directory of `start` containing one of `names`; returns the full path of the hit or null. */
function findUp(start, names) {
  let dir = start;
  for (;;) {
    for (const n of names) { const p = path.join(dir, n); if (fs.existsSync(p)) return p; }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** First file of `dir` whose name ends with one of `suffixes` (in that order of preference), or null. */
function findInDir(dir, suffixes) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { /* unreadable dir */ }
  for (const s of suffixes) { const hit = names.find((f) => f.endsWith(s)); if (hit) return path.join(dir, hit); }
  return null;
}

/** The only .csproj below `dir` (4 levels, build output skipped), or null when there is none or several. */
function onlyCsprojBelow(dir, depth = 4) {
  const found = [];
  const visit = (d, left) => {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isFile() && e.name.endsWith('.csproj')) found.push(path.join(d, e.name));
      else if (e.isDirectory() && left > 0 && !L.IGNORE_DIRS.has(e.name.toLowerCase()) && !e.name.startsWith('.')) visit(path.join(d, e.name), left - 1);
    }
  };
  visit(dir, depth);
  return found.length === 1 ? found[0] : null;
}

/**
 * The build entry point for a target. A file belongs to its nearest .csproj. A folder builds through the nearest solution
 * (.slnx/.sln in the folder or an ancestor, .NET 10's default format first), else its nearest .csproj, else the single .csproj below it.
 */
function nearestCsproj(start, isDir) {
  const walkUp = (suffixes) => {
    let dir = start;
    for (;;) {
      const hit = findInDir(dir, suffixes);
      if (hit) return hit;
      const parent = path.dirname(dir);
      if (parent === dir) return null;
      dir = parent;
    }
  };
  if (isDir) return walkUp(['.slnx', '.sln']) || walkUp(['.csproj']) || onlyCsprojBelow(start);
  return walkUp(['.csproj']);
}

/** Source files of the target (the file itself, or the directory walked) minus generated/vendor/minified/binary ones. */
function targetFiles(c, exts) {
  if (!c.isDir) return exts.includes(ext(c.target)) && !skipReason(path.basename(c.target)) ? [c.target] : [];
  return walk(c.target, { exts, ignore: L.IGNORE_DIRS, limit: 20000 }).filter((f) => !skipReason(path.relative(c.target, f)) && !L.isAmbiguousGenerated(f, c.target));
}

/**
 * In-process step: runs a per-file syntax command over the target's files (parallel, captured; the same pool and crash retry
 * as verify.js). A run that crashed 3 times (php.exe 0xC0000005 from a faulty php.ini extension) is a WARN, not a bogus FAIL.
 */
function lintStep(id, languageName, exts) {
  const build = L.syntaxCommand(languageName);
  return {
    id, blocking: true,
    async run(rep, c) {
      const files = targetFiles(c, exts);
      if (!files.length) { rep.info(id, `kontrol edilecek ${exts.join('/')} dosyası yok`); return; }
      const probe = build(files[0]);
      if (!L.resolveTool(probe.cmd)) { rep.skipped(id, `"${probe.cmd}" bulunamadı (${files.length} dosya atlandı)`); return; }
      const results = await L.pool(files, (f) => { const cmd = build(f); return L.runToolRetry(cmd.cmd, cmd.args, { timeout: c.timeout }); });
      const bad = [];
      const crashed = [];
      results.forEach((r, i) => {
        if (r.status === 0) return;
        if (r.crashed) { crashed.push(L.shortPath(files[i])); return; }
        const text = r.timedOut ? 'zaman aşımı' : r.error ? String(r.error.message) : (r.output || `çıkış kodu ${r.status}`);
        bad.push(`${L.shortPath(files[i])}\n${L.clip(text, { head: 0, tail: 12 })}`);
      });
      if (crashed.length) rep.warn(id, `${probe.cmd} ${crashed.length} dosyada 3 denemede de çöktü (çıkış kodu ${results.find((r) => r.crashed).status}) — dosya hatası değil, php.ini eklentisi olabilir; "${probe.cmd} -n" ile deneyin: ${crashed.slice(0, 3).join(', ')}${crashed.length > 3 ? ` (+${crashed.length - 3})` : ''}`);
      if (!bad.length) { if (!crashed.length) rep.pass(id, `${files.length} dosya sözdizimi geçerli`); return; }
      bad.slice(0, MAX_ROWS).forEach((m) => rep.fail(id, m));
      if (bad.length > MAX_ROWS) rep.fail(id, `+${bad.length - MAX_ROWS} dosya daha`);
    }
  };
}

/** In-process step: BOM scan (PHP/JSON/template/web sources). */
const bomStep = {
  id: 'bom',
  run(rep, c) {
    const files = targetFiles(c, [...enc.BOM_STRICT_EXTS]);
    const bad = [];
    for (const f of files) {
      let bom = null;
      try { bom = enc.detectBom(enc.readHead(f)); } catch { /* unreadable */ }
      if (bom) bad.push(`${L.shortPath(f)} — ${bom === 'utf8' ? 'UTF-8' : bom.toUpperCase()} BOM var → node tools/bom.js --fix "${L.shortPath(f)}"`);
    }
    if (!bad.length) { rep.pass('bom', `${files.length} dosya BOM'suz`); return; }
    bad.slice(0, MAX_ROWS).forEach((m) => rep.fail('bom', m));
    if (bad.length > MAX_ROWS) rep.fail('bom', `+${bad.length - MAX_ROWS} dosya daha`);
  }
};

const frontendStep = {
  id: 'frontend',
  run(rep, c) {
    const files = targetFiles(c, frontend.EXTS);
    if (!files.length) { rep.info('frontend', 'taranacak .svelte/.vue/.jsx/.tsx dosyası yok'); return; }
    frontend.addToReport(rep, files, { id: 'frontend', display: L.shortPath });
  }
};

function seoStep(c) {
  const seo = path.join(__dirname, 'seo.js');
  if (!fs.existsSync(seo)) return { id: 'seo', skipped: 'tools/seo.js henüz yok' };
  return { id: 'seo', cmd: 'node', args: [seo, c.target], cwd: c.dir, label: `node tools/seo.js ${L.shortPath(c.target)}` };
}

/* ------------------------------------------------------------------ the table */

const PROFILES = {
  dotnet: {
    title: '.NET',
    steps(c) {
      const csproj = nearestCsproj(c.isDir ? c.target : c.dir, c.isDir);
      if (!csproj) return [{ id: 'csproj', fail: `İlişkili .csproj/.sln/.slnx bulunamadı: ${c.target}` }];
      const major = L.dotnetMajor();
      if (major !== -1 && (!major || major < 8)) return [{ id: 'dotnet-build', skipped: `dotnet SDK ${major || '?'} < 8: bin/obj yazmadan derleme yok (UseArtifactsOutput .NET 8+)` }];
      // bin/ obj/ and the restore output go to a throw-away folder; `dotnet test --no-build` must see the same ArtifactsPath.
      const art = L.dotnetArtifacts();
      const where = ['-p:UseArtifactsOutput=true', '-p:ArtifactsPath=' + art.dir];
      const steps = c.mode === 'full'
        ? [
          { id: 'dotnet-build', cmd: 'dotnet', args: ['build', csproj, '-c', 'Release', '/p:TreatWarningsAsErrors=true', ...art.args] },
          { id: 'dotnet-test', cmd: 'dotnet', args: ['test', csproj, '-c', 'Release', '--no-build', '-nologo', ...where] }
        ]
        : [{ id: 'dotnet-build', cmd: 'dotnet', args: ['build', csproj, ...art.args] }];
      steps.cleanup = art.cleanup;
      return steps;
    }
  },

  php: {
    title: 'PHP',
    steps(c) {
      const steps = [lintStep('php-lint', 'php', ['.php']), bomStep];
      if (c.mode === 'full') {
        const root = path.dirname(findUp(c.dir, ['composer.json']) || path.join(c.dir, 'composer.json'));
        const win = process.platform === 'win32';
        const bin = ['pest', 'phpunit'].flatMap((n) => [c.dir, root].map((b) => path.join(b, 'vendor', 'bin', win ? n + '.bat' : n))).find((p) => fs.existsSync(p));
        if (!bin) steps.push({ id: 'phpunit', skipped: 'Pest veya PHPUnit bulunamadı (vendor/bin)' });
        // --do-not-cache-result / --no-coverage: PHPUnit (and Pest, which forwards them) must not drop result-cache files into the project.
        else if (win) steps.push({ id: path.basename(bin).replace(/\.bat$/, ''), cmd: bin, args: ['--do-not-cache-result', '--no-coverage'], cwd: path.dirname(path.dirname(path.dirname(bin))) });
        else steps.push({ id: path.basename(bin), cmd: 'php', args: [bin, '--do-not-cache-result', '--no-coverage'], cwd: path.dirname(path.dirname(path.dirname(bin))) });
      }
      return steps;
    }
  },

  node: {
    title: 'Node.js',
    steps(c) {
      const steps = [lintStep('node-check', 'javascript', ['.js', '.mjs', '.cjs']), bomStep];
      if (c.mode === 'full') {
        const pkg = findUp(c.dir, ['package.json']);
        if (pkg) steps.push({ id: 'npm-test', cmd: 'npm', args: ['test'], cwd: path.dirname(pkg) });
        else steps.push({ id: 'node-test', cmd: 'node', args: ['--test'], cwd: c.dir });
      }
      return steps;
    }
  },

  typescript: {
    title: 'TypeScript',
    steps(c) {
      const steps = PROFILES.node.steps(c);
      const tsconfig = findUp(c.dir, ['tsconfig.json']);
      if (tsconfig) {
        const root = path.dirname(tsconfig);
        let dir = root;
        let bin = null;
        for (;;) { bin = L.localBin(dir, 'tsc'); if (bin || path.dirname(dir) === dir) break; dir = path.dirname(dir); }
        steps.splice(1, 0, bin ? { id: 'tsc', cmd: bin, args: ['--noEmit'], cwd: root } : { id: 'tsc', skipped: 'node_modules/.bin/tsc yok — önce "npm install"' });
      }
      return steps;
    }
  },

  python: {
    title: 'Python',
    steps(c) {
      const steps = [lintStep('py-syntax', 'python', ['.py']), bomStep];
      if (c.mode === 'full') {
        // -p no:cacheprovider: no .pytest_cache in the project (__pycache__ is already off through PYTHONDONTWRITEBYTECODE).
        steps.push({ id: 'pytest', cmd: 'python', args: ['-m', 'pytest', '-v', '-p', 'no:cacheprovider'], cwd: c.dir, skipIf: /No module named pytest/, skipReason: 'pytest kurulu değil' });
      }
      return steps;
    }
  },

  go: {
    title: 'Go',
    steps(c) {
      const mod = findUp(c.dir, ['go.mod']);
      const cwd = mod ? path.dirname(mod) : c.dir;
      return [
        { id: 'go-vet', cmd: 'go', args: ['vet', './...'], cwd },
        c.mode === 'full'
          ? { id: 'go-test', cmd: 'go', args: ['test', '-race', '-v', './...'], cwd }
          : { id: 'go-test', cmd: 'go', args: ['test', './...'], cwd }
      ];
    }
  },

  rust: {
    title: 'Rust',
    steps(c) {
      const manifest = findUp(c.dir, ['Cargo.toml']);
      const cwd = manifest ? path.dirname(manifest) : c.dir;
      // target/ goes to a throw-away folder instead of the crate.
      const target = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-cargo-'));
      const env = { CARGO_TARGET_DIR: target };
      const steps = [
        { id: 'cargo-check', cmd: 'cargo', args: ['check', '--quiet'], cwd, env },
        c.mode === 'full'
          ? { id: 'cargo-test', cmd: 'cargo', args: ['test', '--all-features'], cwd, env }
          : { id: 'cargo-test', cmd: 'cargo', args: ['test'], cwd, env }
      ];
      steps.cleanup = () => { try { fs.rmSync(target, { recursive: true, force: true }); } catch { /* temp dir */ } };
      return steps;
    }
  },

  html: {
    title: 'HTML / Frontend',
    steps(c) {
      const steps = [frontendStep, bomStep];
      if (c.mode === 'full') steps.push(seoStep(c));
      return steps;
    }
  },

  seo: {
    title: 'SEO',
    steps(c) { return [frontendStep, bomStep, seoStep(c)]; }
  }
};

const ALIASES = {
  net: 'dotnet', csharp: 'dotnet', dotnet: 'dotnet',
  php: 'php',
  node: 'node', js: 'node',
  ts: 'typescript', typescript: 'typescript',
  python: 'python', py: 'python',
  go: 'go', golang: 'go',
  rust: 'rust', rs: 'rust',
  html: 'html', frontend: 'html',
  seo: 'seo'
};

/* ------------------------------------------------------------------ execution */

async function execute(profile, ctx, rep) {
  const steps = profile.steps(ctx);
  try { await executeSteps(steps, ctx, rep); } finally { if (steps.cleanup) steps.cleanup(); }
}

async function executeSteps(steps, ctx, rep) {
  const missing = new Map();
  let stopped = false;
  let notRun = 0;

  for (const step of steps) {
    if (stopped) { notRun++; continue; }
    if (step.skipped) { rep.skipped(step.id, step.skipped); continue; }
    if (step.fail) { rep.fail(step.id, step.fail); stopped = true; continue; }
    if (step.run) {
      const before = rep.summary().fail;
      try { await step.run(rep, ctx); } catch (e) { rep.skipped(step.id, `adım çalıştırılamadı (iç hata): ${String(e && e.message ? e.message : e).split('\n')[0]}`); }
      if (step.blocking && rep.summary().fail > before) stopped = true;
      continue;
    }

    const tool = step.tool || step.cmd;
    if (missing.has(tool)) { missing.get(tool).push(step.id); continue; }
    // Async runner: a timeout kills the whole process tree (npm/cmd.exe grandchildren used to survive and keep writing).
    const r = await L.runToolAsync(step.cmd, step.args, { cwd: step.cwd, timeout: ctx.timeout, env: step.env });
    if (r.missing) { missing.set(tool, [step.id]); continue; }
    const label = step.label || `${path.basename(step.cmd)} ${step.args.map((a) => (/[\\/]/.test(a) ? L.shortPath(a) : a)).join(' ')}`.trim();
    const secs = (r.ms / 1000).toFixed(1);
    if (r.status === 0) { rep.pass(step.id, `${label} (${secs}s)`); continue; }
    if (step.skipIf && step.skipIf.test(r.output)) { rep.skipped(step.id, `${label}: ${step.skipReason || 'atlandı'}`); continue; }
    const why = r.timedOut ? 'zaman aşımı' : r.error ? String(r.error.message) : `çıkış kodu ${r.status}`;
    rep.fail(step.id, `${label} — ${why} (${secs}s)\n${L.clip(r.output, { head: 0, tail: TAIL_LINES })}`);
    stopped = true;
  }

  for (const [tool, ids] of missing) rep.skipped(ids.join('+'), `"${tool}" bulunamadı (PATH ve bilinen konumlar) — ${ids.length} adım atlandı`);
  if (notRun) rep.info('STOP', `${notRun} adım çalıştırılmadı (önceki adım başarısız)`);
}

async function main() {
  const args = parseArgs();
  const langArg = String(args._[0] || '').toLowerCase().replace(/^-+/, '');
  if (args.help || langArg === 'help') { console.log(USAGE); return 0; }
  if (!langArg || !args._[1]) { console.error(USAGE); return 2; }

  const key = ALIASES[langArg];
  if (!key) { console.error(`Desteklenmeyen dil: '${langArg}'. Kullanılabilir: ${Object.keys(ALIASES).join(', ')}`); return 2; }
  const mode = String(typeof args.mode === 'string' ? args.mode : (['normal', 'full'].includes(args._[2]) ? args._[2] : 'normal')).toLowerCase();
  if (mode !== 'normal' && mode !== 'full') { console.error(`Geçersiz mod: '${mode}' (normal|full)`); return 2; }
  const target = path.resolve(args._[1]);
  if (!fs.existsSync(target)) { console.error(`Hedef bulunamadı: ${target}`); return 2; }

  const isDir = fs.statSync(target).isDirectory();
  const timeoutSec = parseInt(args.timeout, 10);
  const ctx = { target, isDir, dir: isDir ? target : path.dirname(target), mode, timeout: (timeoutSec > 0 ? timeoutSec : 900) * 1000 };
  const profile = PROFILES[key];
  const rep = makeReport(`Test koşucusu — ${profile.title} (${mode}) — ${L.shortPath(target)}`);
  await execute(profile, ctx, rep);
  return emit(rep, args);
}

module.exports = { PROFILES, ALIASES };

if (require.main === module) {
  main().then(
    (code) => { process.exitCode = code; },
    (e) => { console.error('test.js beklenmeyen hata: ' + String(e && e.message ? e.message : e).split('\n')[0]); process.exitCode = 2; }
  );
}
