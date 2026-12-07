#!/usr/bin/env node
'use strict';

/**
 * Fast, deterministic verification dispatcher.
 *
 * The calling agent should NOT spend reasoning on "which compiler/linter applies to which file": this script detects
 * every language under the given paths (tools/lib/language_map.js is the single table) and runs the right check for
 * each in one call, with literal compiler/linter output (max 12 lines per row) in the FAIL rows.
 *
 *   node tools/verify.js <file-or-dir> [more paths...] [--json] [--verbose] [--max-rows=N]
 *
 * Checks (what runs depends on what is found):
 *   php           php -l per file (parallel) + literal include/require targets that do not exist or differ in case
 *                 from the on-disk name (breaks on Linux) + `header('Content-Type: application/json')` without charset
 *   python        syntax compile per file (no __pycache__ written)
 *   javascript    node --check per file;  typescript: tsc --noEmit once per tsconfig.json root (local node_modules/.bin/tsc)
 *   json          JSON.parse per file (tsconfig/jsconfig/.jsonc are parsed leniently: comments, trailing commas)
 *   frontend      .svelte/.vue/.jsx/.tsx undefined-identifier heuristic (tools/lib/frontend_identifiers.js) — WARN rows
 *   csharp/java/go/rust   project build once per root (dotnet build / mvn|gradle / go build ./... / cargo check)
 *   cpp, sql      MANUAL (only the build system is detected / nothing to run)
 *   bom           FAIL for a UTF-8/UTF-16 BOM in PHP/JSON/template/web files; WARN for invalid UTF-8 and mojibake
 *                 (repair with: node tools/bom.js --fix [--mojibake] <file>)
 *
 * Single files without a project file (.csproj, go.mod, Cargo.toml, tsconfig.json ...) get a syntax-only check
 * (tsc: syntax diagnostics only; dotnet: throw-away project, parser errors only; gofmt -e; rustc: error-code-less
 * errors only). Missing tool or "needs a build project" is SKIPPED with a short reason, never FAIL.
 * Generated/vendor/minified/binary files (tools/lib/filters.js) are filtered out.
 *
 * Exit code: 0 = every check that ran passed (SKIPPED = tool missing and MANUAL are reported, never silently ignored),
 * 1 = at least one FAIL, 2 = usage error. Heuristic findings (frontend, include, charset, mojibake) are WARN.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { parseArgs, walk, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const L = require('./lib/language_map');
const enc = require('./lib/encoding');
const frontend = require('./lib/frontend_identifiers');
const { skipReason } = require('./lib/filters');

const USAGE = 'Kullanım: node tools/verify.js <dosya-veya-dizin> [...] [--json] [--verbose] [--max-rows=N]';
const CONCURRENCY = L.CONCURRENCY;
const FILE_TIMEOUT = 120000;
const PROJECT_TIMEOUT = 600000;
const MAX_ERROR_LINES = 12;
// Content-based "minified" filtering only makes sense for these (a minified .php is a defect, not a bundle).
const MINIFY_FILTER_EXTS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.css']);

const ext = (f) => path.extname(f).toLowerCase();

/* ------------------------------------------------------------------ small helpers */

const pool = L.pool;

const ERROR_LINE = /\berror\b|\bFAILED\b|\bpanicked\b|\bhata\b|Traceback|Exception/i;

/**
 * Failed-command output for a report row, at most `max` lines then "+N daha". Short outputs (a stock SyntaxError
 * is 4 lines) stay literal; long build logs collapse to their distinct error lines.
 */
function focus(output, max = MAX_ERROR_LINES) {
  const all = String(output || '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
  let base = all;
  if (all.length > max) {
    const errs = [...new Set(all.filter((l) => ERROR_LINE.test(l)).map((l) => l.trim()))];
    if (errs.length) base = errs;
  }
  const shown = base.slice(0, max).map((l) => (l.length > 300 ? l.slice(0, 300) + ' …' : l));
  if (base.length > max) shown.push(`+${base.length - max} daha`);
  return shown.join('\n');
}

/** Failure text of a run: no node/php boilerplate lines, and the checked file's absolute path shortened. */
function detail(r, file) {
  if (r.timedOut) return 'zaman aşımı';
  if (r.error) return String(r.error.message || r.error);
  let out = (r.output || `çıkış kodu ${r.status}`)
    .split('\n')
    .filter((l) => !/^\s+at .*node:internal|^Node\.js v\d|^Errors parsing /.test(l.trimEnd()))
    .map((l) => l.replace(/\s*\[[^\]]*\.(csproj|sln)\]\s*$/, ''))
    .join('\n');
  if (file) out = out.split(file).join(L.shortPath(file));
  return out;
}

function failList(ctx, id, items) {
  items.slice(0, ctx.maxRows).forEach((m) => ctx.rep.fail(id, m));
  if (items.length > ctx.maxRows) ctx.rep.fail(id, `+${items.length - ctx.maxRows} satır daha (--max-rows=N ile genişletin)`);
}
function warnList(ctx, id, items) {
  items.slice(0, ctx.maxRows).forEach((m) => ctx.rep.warn(id, m));
  if (items.length > ctx.maxRows) ctx.rep.warn(id, `+${items.length - ctx.maxRows} satır daha (--max-rows=N ile genişletin)`);
}

function matchesMarker(dir, marker) {
  if (marker.startsWith('*')) {
    try { return fs.readdirSync(dir).find((f) => f.endsWith(marker.slice(1))) || null; } catch { return null; }
  }
  return fs.existsSync(path.join(dir, marker)) ? marker : null;
}

/** Nearest ancestor of startDir that holds one of `markers` ('*.csproj' style wildcards allowed). */
function findMarkerRoot(startDir, markers) {
  let dir = startDir;
  for (let i = 0; i < 25; i++) {
    for (const marker of markers) {
      const hit = matchesMarker(dir, marker);
      if (hit) return { root: dir, marker: hit };
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** node_modules/.bin/<name> in the file's directory or any ancestor, else null. */
function localBinUp(startDir, name) {
  let dir = startDir;
  for (let i = 0; i < 25; i++) {
    const bin = L.localBin(dir, name);
    if (bin) return bin;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

const lineOfIndex = (text, index) => text.slice(0, index).split('\n').length;

/* ------------------------------------------------------------------ inline checks */

// tsconfig/jsconfig/.jsonc legitimately carry comments and trailing commas.
const LENIENT_JSON = /^(tsconfig|jsconfig)([.\-_].*)?\.json$|\.jsonc$|^\.?eslintrc(\.json)?$|^tslint\.json$/i;

function stripJsonc(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  let inStr = false;
  while (i < n) {
    const c = text[i];
    if (inStr) {
      out += c;
      if (c === '\\') { out += text[i + 1] || ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
    if (c === '/' && text[i + 1] === '*') { i += 2; while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++; i += 2; continue; }
    out += c;
    i++;
  }
  let res = '';
  inStr = false;
  for (let k = 0; k < out.length; k++) {
    const c = out[k];
    if (inStr) {
      res += c;
      if (c === '\\') { res += out[k + 1] || ''; k++; } else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; res += c; continue; }
    if (c === ',') {
      let j = k + 1;
      while (j < out.length && /\s/.test(out[j])) j++;
      if (out[j] === '}' || out[j] === ']') continue;
    }
    res += c;
  }
  return res;
}

function jsonSyntax(files, ctx) {
  const bad = [];
  for (const f of files) {
    let text;
    try { text = enc.stripBomText(fs.readFileSync(f, 'utf8')); } catch (e) { bad.push(`${L.shortPath(f)} — okunamadı: ${e.message}`); continue; }
    try { JSON.parse(LENIENT_JSON.test(path.basename(f)) ? stripJsonc(text) : text); } catch (e) { bad.push(`${L.shortPath(f)} — ${e.message}`); }
  }
  if (bad.length) failList(ctx, 'json', bad);
  else ctx.rep.pass('json', `${files.length} dosya geçerli JSON`);
}

/** Blanks PHP comments (string-aware) so commented-out includes are not reported. Same length as the input. */
function stripPhpComments(src) {
  const out = src.split('');
  const n = src.length;
  let i = 0;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === "'" || c === '"') { i++; while (i < n && src[i] !== c) { if (src[i] === '\\') i++; i++; } i++; continue; }
    if ((c === '/' && d === '/') || (c === '#' && d !== '[')) { while (i < n && src[i] !== '\n') { out[i] = ' '; i++; } continue; }
    if (c === '/' && d === '*') {
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] !== '\n') out[i] = ' '; i++; }
      if (i < n) { out[i] = ' '; out[i + 1] = ' '; }
      i += 2;
      continue;
    }
    i++;
  }
  return out.join('');
}

const dirCache = new Map();
function listDir(dir) {
  if (!dirCache.has(dir)) { try { dirCache.set(dir, fs.readdirSync(dir)); } catch { dirCache.set(dir, null); } }
  return dirCache.get(dir);
}

/** If `rel` resolves below `base` only through a different letter case, returns the on-disk spelling; else null. */
function caseMismatch(base, rel) {
  let cur = base;
  const real = [];
  for (const seg of rel.split(/[\\/]/).filter((s) => s && s !== '.')) {
    if (seg === '..') { cur = path.dirname(cur); real.push('..'); continue; }
    const names = listDir(cur);
    if (!names) return null;
    if (names.includes(seg)) { cur = path.join(cur, seg); real.push(seg); continue; }
    const hit = names.find((x) => x.toLowerCase() === seg.toLowerCase());
    if (!hit) return null;
    cur = path.join(cur, hit);
    real.push(hit);
  }
  const spelled = rel.split(/[\\/]/).filter((s) => s && s !== '.').join('/');
  const onDisk = real.join('/');
  return spelled !== onDisk ? onDisk : null;
}

const INCLUDE_RE = /\b(?:require|require_once|include|include_once)\b\s*\(?\s*(?:(__DIR__|dirname\s*\(\s*__FILE__\s*\))\s*\.\s*)?(['"])([^'"$\r\n]+?)\2/gi;

function phpIncludes(files, ctx) {
  const missing = [];
  const cased = [];
  for (const f of files) {
    let src;
    try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const text = stripPhpComments(src);
    const fileDir = path.dirname(f);
    const bases = [fileDir];
    const top = findProjectRoot(fileDir);
    for (let d = path.dirname(fileDir); d.length >= top.length && d !== path.dirname(d); d = path.dirname(d)) bases.push(d);
    bases.push(...ctx.roots);
    INCLUDE_RE.lastIndex = 0;
    let m;
    while ((m = INCLUDE_RE.exec(text))) {
      let rel = m[3];
      if (/:\/\//.test(rel) || !/\.\w{1,5}$/.test(rel)) continue;
      const anchored = Boolean(m[1]);
      if (!anchored && (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel))) continue;
      if (anchored) rel = rel.replace(/^[\\/]+/, '');
      const candidates = anchored ? [fileDir] : [...new Set(bases)];
      const hitBase = candidates.find((b) => fs.existsSync(path.join(b, rel)));
      const line = lineOfIndex(text, m.index);
      if (!hitBase) { missing.push(`${L.shortPath(f)}:${line} — içerilen dosya bulunamadı: ${m[3]}`); continue; }
      const onDisk = caseMismatch(hitBase, rel);
      if (onDisk) cased.push(`${L.shortPath(f)}:${line} — "${rel.replace(/\\/g, '/')}" diskte "${onDisk}" (Linux sunucuda büyük/küçük harf farkı kırar)`);
    }
  }
  if (missing.length) warnList(ctx, 'php/include', missing);
  if (cased.length) warnList(ctx, 'php/case', cased);
}

function phpCharset(files, ctx) {
  const hits = [];
  const re = /header\s*\(\s*['"]Content-Type:\s*application\/json['"]\s*[,)]/gi;
  for (const f of files) {
    let src;
    try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const text = stripPhpComments(src);
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) hits.push(`${L.shortPath(f)}:${lineOfIndex(text, m.index)} — Content-Type: application/json başlığında charset=utf-8 eksik`);
  }
  if (hits.length) warnList(ctx, 'php/charset', hits);
}

const INLINE = { jsonSyntax, phpIncludes, phpCharset };

/* ------------------------------------------------------------------ syntax-only checks for files without a project */

// Parser (syntax) diagnostics of tsc: TS1xxx plus the JSX structure errors.
const TSC_SYNTAX = /error TS(?:1\d{3}|17002|17008|17014|17015)\b/;
// Parser diagnostics of the C# compiler (semantic errors are ignored: a lone file has no references).
const CS_SYNTAX = new Set([1001, 1002, 1003, 1009, 1010, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1019, 1021, 1022, 1023, 1024, 1025, 1026,
  1027, 1028, 1031, 1032, 1033, 1034, 1035, 1037, 1038, 1039, 1040, 1041, 1043, 1044, 1056, 1073, 1513, 1514, 1515, 1517, 1518, 1519, 1520, 1525,
  1526, 1528, 1529, 1551, 1552, 1553, 1597, 1646, 1733]);

async function tscSyntax(ctx, check, files) {
  const tsFiles = files.filter((f) => check.requiredExts.includes(ext(f)));
  if (!tsFiles.length) return;
  const bad = [];
  let tool = null;
  for (const f of tsFiles) {
    const bin = localBinUp(path.dirname(f), 'tsc') || L.resolveTool('tsc');
    if (!bin) continue;
    tool = bin;
    const args = ['--noEmit', '--skipLibCheck', ...(ext(f) === '.tsx' ? ['--jsx', 'preserve'] : []), f];
    const r = L.runTool(bin, args, { cwd: path.dirname(f), timeout: FILE_TIMEOUT });
    const syntax = r.output.split('\n').filter((l) => TSC_SYNTAX.test(l));
    if (r.error || r.timedOut) bad.push(`${L.shortPath(f)}\n${detail(r)}`);
    else if (syntax.length) bad.push(`${L.shortPath(f)}\n${focus(syntax.join('\n'))}`);
  }
  if (!tool) { ctx.rep.skipped('typescript', `(${tsFiles.length} dosya) tsc yok (node_modules/.bin veya genel) ve tsconfig.json yok — sözdizimi modu atlandı`); return; }
  if (bad.length) failList(ctx, 'typescript', bad);
  else ctx.rep.pass('typescript', `${tsFiles.length} dosya sözdizimi geçerli (tsconfig.json yok: yalnız TS1xxx tanıları)`);
}

async function goSyntax(ctx, check, files) {
  if (!L.resolveTool('gofmt')) { ctx.rep.skipped('go', `(${files.length} dosya) go.mod yok ve gofmt bulunamadı — sözdizimi modu atlandı`); return; }
  await fileCheck(ctx, { id: 'go', command: (f) => ({ cmd: 'gofmt', args: ['-e', '-l', f] }) }, files);
}

async function rustSyntax(ctx, check, files) {
  if (!L.resolveTool('rustc')) { ctx.rep.skipped('rust', `(${files.length} dosya) Cargo.toml yok ve rustc bulunamadı — sözdizimi modu atlandı`); return; }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-rustc-'));
  const bad = [];
  try {
    for (const f of files) {
      const r = L.runTool('rustc', ['--edition', '2021', '--crate-type', 'lib', '--emit=metadata', '--out-dir', out, '-A', 'warnings', f], { cwd: path.dirname(f), timeout: FILE_TIMEOUT });
      if (r.status === 0) continue;
      // rustc syntax errors carry no E-code; semantic ones (unresolved imports, missing modules) do and need a real project.
      const syntax = r.output.split('\n').filter((l) => /^error(?!\[E\d{4}\])/.test(l) && !/^error: (aborting|could not compile)/.test(l));
      if (r.error || r.timedOut) bad.push(`${L.shortPath(f)}\n${detail(r)}`);
      else if (syntax.length) bad.push(`${L.shortPath(f)}\n${focus(detail(r, f))}`);
    }
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
  if (bad.length) failList(ctx, 'rust', bad);
  else ctx.rep.pass('rust', `${files.length} dosya sözdizimi geçerli (Cargo.toml yok: yalnız kod'suz rustc hataları)`);
}

async function csharpSyntax(ctx, check, files) {
  if (!L.resolveTool('dotnet')) { ctx.rep.skipped('csharp', `(${files.length} dosya) .csproj yok ve dotnet bulunamadı — sözdizimi modu atlandı`); return; }
  const major = (L.runTool('dotnet', ['--version']).output.match(/^(\d+)\./) || [])[1];
  if (!major) { ctx.rep.skipped('csharp', `(${files.length} dosya) .csproj yok ve dotnet sürümü okunamadı`); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-cs-'));
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  try {
    const items = files.slice(0, 300).map((f) => `<Compile Include="${esc(path.resolve(f))}" />`).join('');
    fs.writeFileSync(path.join(dir, 'syntax.csproj'),
      '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>' +
      `<TargetFramework>net${major}.0</TargetFramework><OutputType>Library</OutputType><EnableDefaultCompileItems>false</EnableDefaultCompileItems>` +
      '<ImplicitUsings>enable</ImplicitUsings><Nullable>disable</Nullable><LangVersion>latest</LangVersion><GenerateAssemblyInfo>false</GenerateAssemblyInfo>' +
      '<NuGetAudit>false</NuGetAudit><TreatWarningsAsErrors>false</TreatWarningsAsErrors>' +
      `</PropertyGroup><ItemGroup>${items}</ItemGroup></Project>`, 'utf8');
    const r = L.runTool('dotnet', ['build', path.join(dir, 'syntax.csproj'), '-nologo', '-v:q', '-p:UseSharedCompilation=false'], { cwd: dir, timeout: PROJECT_TIMEOUT });
    const errs = [...new Set(r.output.split('\n').map((l) => l.trim()).filter((l) => {
      const m = l.match(/error CS(\d{4})/);
      return m && CS_SYNTAX.has(Number(m[1]));
    }))];
    if (r.timedOut || (r.error && !errs.length)) ctx.rep.skipped('csharp', `(${files.length} dosya) sözdizimi derlemesi çalışmadı: ${detail(r).split('\n')[0]}`);
    else if (errs.length) {
      let text = errs.map((l) => l.replace(/\s*\[[^\]]*syntax\.csproj\]\s*$/, '')).join('\n');
      for (const f of files) text = text.split(path.resolve(f)).join(L.shortPath(f));
      failList(ctx, 'csharp', [`${files.length} dosya (.csproj yok, yalnız sözdizimi)\n${focus(text)}`]);
    }
    else ctx.rep.pass('csharp', `${files.length} dosya sözdizimi geçerli (.csproj yok: yalnız ayrıştırıcı hataları)`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const STANDALONE = { tscSyntax, goSyntax, rustSyntax, csharpSyntax };

/* ------------------------------------------------------------------ dispatch by check kind */

async function fileCheck(ctx, check, files) {
  const probe = check.command(files[0]);
  if (!L.resolveTool(probe.cmd)) {
    ctx.rep.skipped(check.id, `(${files.length} dosya) "${probe.cmd}" bulunamadı (PATH ve bilinen konumlar)`);
    return;
  }
  const results = await pool(files, (f) => { const c = check.command(f); return L.runToolRetry(c.cmd, c.args, { timeout: FILE_TIMEOUT }); }, CONCURRENCY);
  const bad = [];
  const crashed = [];
  results.forEach((r, i) => {
    if (r.status === 0) return;
    if (r.crashed) crashed.push(L.shortPath(files[i]));
    else bad.push(`${L.shortPath(files[i])}\n${focus(detail(r, files[i]))}`);
  });
  if (bad.length) failList(ctx, check.id, bad);
  // A tool that dies (php.exe 0xC0000005 from a faulty php.ini extension) says nothing about the file: 3 tries, then a WARN.
  if (crashed.length) {
    const code = results.find((r) => r.crashed).status;
    ctx.rep.warn(check.id, `${probe.cmd} ${crashed.length} dosyada 3 denemede de çöktü (çıkış kodu ${code}) — dosya hatası değil, php.ini eklentisi olabilir; "${probe.cmd} -n" ile deneyin: ${crashed.slice(0, 3).join(', ')}${crashed.length > 3 ? ` (+${crashed.length - 3})` : ''}`);
  }
  if (!bad.length && !crashed.length) ctx.rep.pass(check.id, `${files.length} dosya kontrol edildi`);
}

async function projectCheck(ctx, check, files) {
  const roots = new Map();
  const orphans = [];
  for (const f of files) {
    const hit = findMarkerRoot(path.dirname(f), check.projectMarkers);
    if (hit) { if (!roots.has(hit.root)) roots.set(hit.root, hit.marker); } else orphans.push(f);
  }

  if (orphans.length) {
    const relevant = check.requiredExts ? orphans.filter((f) => check.requiredExts.includes(ext(f))) : orphans;
    if (relevant.length && check.standalone) await STANDALONE[check.standalone](ctx, check, relevant);
    else if (relevant.length && !check.optionalBin) ctx.rep.skipped(check.id, `(${relevant.length} dosya) derleme projesi (${check.projectMarkers.join(', ')}) bulunamadı — tekil dosya için sözdizimi modu yok`);
  }

  let manual = false;
  for (const [root, marker] of roots) {
    let cmd, args, env, cleanup;
    if (check.command) {
      const built = check.command(root, marker);
      if (built.skip) { ctx.rep.skipped(check.id, `${L.shortPath(root)}: ${built.skip}`); continue; }
      ({ cmd, args, env, cleanup } = built);
    } else {
      const bin = localBinUp(root, check.localBin);
      if (!bin) {
        if (check.optionalBin) manual = true;
        else ctx.rep.skipped(check.id, `${L.shortPath(root)}: node_modules/.bin/${check.localBin} yok — önce "npm install" (otomatik çalıştırılmaz)`);
        continue;
      }
      cmd = bin; args = check.args;
    }
    if (!L.resolveTool(cmd)) { if (cleanup) cleanup(); ctx.rep.skipped(check.id, `"${cmd}" bulunamadı (kök: ${L.shortPath(root)})`); continue; }
    // Async runner: on a timeout the whole process tree dies (a plain kill leaves msbuild/npm children writing into the project).
    let r;
    try { r = await L.runToolAsync(cmd, args, { cwd: root, timeout: PROJECT_TIMEOUT, env }); } finally { if (cleanup) cleanup(); }
    const label = `${L.shortPath(root)} (${path.basename(cmd)} ${args.map((a) => (a.length > 48 ? a.slice(0, 16) + '…' : a)).join(' ')})`;
    if (r.status === 0) ctx.rep.pass(check.id, label);
    else ctx.rep.fail(check.id, `${label}\n${focus(detail(r, root))}`);
  }
  if (manual) ctx.rep.manual(check.id, check.note);
}

function detectCheck(ctx, check, files) {
  const hit = findMarkerRoot(path.dirname(files[0]), check.projectMarkers);
  const note = typeof check.note === 'function' ? check.note(hit ? hit.root : path.dirname(files[0]), hit ? hit.marker : null) : check.note;
  ctx.rep.manual(check.id, `(${files.length} dosya) ${hit ? `"${hit.marker}" bulundu (${L.shortPath(hit.root)}). ` : ''}${note}`);
}

async function runCheck(ctx, check, files) {
  try {
    switch (check.kind) {
      case 'file': await fileCheck(ctx, check, files); break;
      case 'project': await projectCheck(ctx, check, files); break;
      case 'inline': INLINE[check.fn](files, ctx); break;
      case 'frontend': frontend.addToReport(ctx.rep, files, { id: check.id, display: L.shortPath }); break;
      case 'detect': detectCheck(ctx, check, files); break;
      case 'manual': ctx.rep.manual(check.id, `(${files.length} dosya) ${check.note}`); break;
      default: break;
    }
  } catch (e) {
    ctx.rep.skipped(check.id, `kontrol çalıştırılamadı (iç hata): ${String(e && e.message ? e.message : e).split('\n')[0]}`);
  }
}

/** BOM (FAIL) and invalid UTF-8 / mojibake (WARN) over every web/source file found. */
function encodingCheck(ctx, files) {
  const strict = files.filter((f) => enc.BOM_STRICT_EXTS.has(ext(f)));
  if (!strict.length) return;
  const bom = [], utf8 = [], moji = [];
  for (const f of strict) {
    let buf;
    try { buf = fs.readFileSync(f); } catch { continue; }
    const a = enc.analyzeBuffer(buf, { ext: ext(f), name: path.basename(f), mojibake: true });
    const rel = L.shortPath(f);
    if (a.bom) bom.push(`${rel} — ${a.bom === 'utf8' ? 'UTF-8 BOM (EF BB BF)' : a.bom.toUpperCase() + ' BOM'} var → node tools/bom.js --fix "${rel}"`);
    if (a.innerBom) bom.push(`${rel} — ${a.innerBom} adet gömülü U+FEFF var → node tools/bom.js --fix "${rel}"`);
    if (a.invalid) utf8.push(`${rel}:${a.invalid.line} — geçersiz UTF-8 (${a.invalid.count} bayt) → node tools/bom.js --mojibake --fix "${rel}"`);
    if (a.mojibake && (a.mojibake.double || a.mojibake.turkish)) moji.push(`${rel} — bozuk karakter: ${a.mojibake.double + a.mojibake.turkish} yer (${a.mojibake.samples.join(', ')}) → node tools/bom.js --mojibake --fix "${rel}"`);
  }
  if (bom.length) failList(ctx, 'bom', bom);
  else ctx.rep.pass('bom', `${strict.length} dosya BOM'suz`);
  if (utf8.length) warnList(ctx, 'utf8', utf8);
  if (moji.length) warnList(ctx, 'mojibake', moji);
}

/** Collects files and drops generated/vendor/minified/binary ones (paths are judged relative to the given root). */
function collect(paths, rep) {
  const seen = new Set();
  const files = [];
  const dropped = new Map();
  const consider = (file, rel, explicit) => {
    if (seen.has(file)) return;
    seen.add(file);
    let content;
    if (MINIFY_FILTER_EXTS.has(ext(file))) {
      try { if (fs.statSync(file).size > 3000) content = fs.readFileSync(file, 'utf8'); } catch { /* unreadable: no content filter */ }
    }
    const why = skipReason(rel, content);
    if (!why) { files.push(file); return; }
    if (explicit) rep.skipped('filter', `${L.shortPath(file)} elendi (${why}): üretilmiş/vendor/minify/ikili dosya doğrulanmaz`);
    else dropped.set(why, (dropped.get(why) || 0) + 1);
  };
  for (const p of paths) {
    const abs = path.resolve(p);
    if (fs.statSync(abs).isDirectory()) for (const f of walk(abs, { ignore: L.IGNORE_DIRS, limit: 50000 })) consider(f, path.relative(abs, f), false);
    else consider(abs, path.basename(abs), true);
  }
  if (dropped.size) rep.info('filter', `${[...dropped.values()].reduce((a, b) => a + b, 0)} dosya elendi (${[...dropped].map(([k, v]) => `${k}: ${v}`).join(', ')})`);
  return files;
}

async function main() {
  const args = parseArgs();
  if (args.help) { console.log(USAGE); return 0; }
  if (!args._.length) { console.error(USAGE); return 2; }
  for (const p of args._) {
    if (!fs.existsSync(p)) { console.error(`Yol bulunamadı: ${p}`); return 2; }
  }

  const rep = makeReport('verify.js — hızlı doğrulama — ' + args._.map((p) => L.shortPath(path.resolve(p))).join(', '));
  const roots = args._.map((p) => { const abs = path.resolve(p); return fs.statSync(abs).isDirectory() ? abs : path.dirname(abs); });
  const ctx = { rep, roots, maxRows: Math.max(1, parseInt(args['max-rows'], 10) || 15) };
  const files = collect(args._, rep);

  const byLang = new Map();
  for (const f of files) for (const lang of L.languagesFor(f)) {
    if (!byLang.has(lang.name)) byLang.set(lang.name, []);
    byLang.get(lang.name).push(f);
  }

  for (const lang of L.LANGUAGES) {
    const matched = byLang.get(lang.name);
    if (!matched) continue;
    for (const check of lang.checks) {
      const subset = check.exts ? matched.filter((f) => check.exts.includes(ext(f))) : matched;
      if (subset.length) await runCheck(ctx, check, subset);
    }
  }
  try { encodingCheck(ctx, files); } catch (e) { rep.skipped('bom', `kodlama denetimi çalıştırılamadı: ${String(e.message).split('\n')[0]}`); }
  if (!byLang.size && !rep.rows().some((r) => r.status !== 'INFO')) rep.info('SCAN', 'Tanınan dil dosyası bulunamadı: ' + args._.join(', '));

  return emit(rep, args);
}

main().then(
  (code) => { process.exitCode = code; },
  (err) => { console.error('verify.js beklenmeyen hata: ' + String(err && err.message ? err.message : err).split('\n')[0]); process.exitCode = 2; }
);
