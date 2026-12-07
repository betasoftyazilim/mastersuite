#!/usr/bin/env node
'use strict';

/**
 * bom.js — encoding hygiene: UTF-8 BOM, UTF-16/32 BOM, invalid UTF-8, Turkish mojibake, minified-looking sources,
 * optional cache cleanup. Replaces bom_utf8_scan / ensure_utf8_nobom / clean_bom_and_cache / turkish_data_integrity.
 *
 *   node tools/bom.js [--fix] [--mojibake] [--force-all] [--cache[=dir] [--cache-force]] [--ext=php,json,...] [--json] [--verbose] <file-or-dir> [...]
 *
 *   <file>        a single file is always processed (no extension filter) — the post-edit hook form `bom.js --fix <file>`
 *   <dir>         scanned recursively; --ext limits extensions (default: php json html js css sql py ts vue ... txt md ps1;
 *                 `--ext=all` = every text file)
 *   --fix         writes UTF-8 WITHOUT BOM where a BOM is a defect, everything else in the file stays byte-identical (line
 *                 endings preserved); also converts BOM-marked UTF-16 text files and removes U+FEFF debris at line starts of
 *                 .txt/.md/.csv. A U+FEFF inside a code literal (C# '<U+FEFF>', JS /^<U+FEFF>/) is data: --fix only rewrites it
 *                 to the U+FEFF escape, never deletes it. Binary-looking files are never rewritten.
 *   --mojibake    detects Windows-1254/ISO-8859-9 corruption (U+00DD U+00D0 U+00DE U+00FD U+00F0 U+00FE inside Turkish
 *                 words), double-encoded UTF-8 (C3 BC read as two characters, ...) and invalid UTF-8; with --fix repairs
 *                 the unambiguous cases (see lib/encoding.js): single-byte words only in text that is provably Turkish,
 *                 Windows-1254 transcoding only when the result is plausibly Turkish, detector tables (3+ mojibake sequences
 *                 on a line, or a `bom:ignore-mojibake` comment) never touched.
 *   --force-all   ignore the per-extension BOM policy below (every file is judged by "no BOM"; .reg is converted too)
 *   --cache[=dir] empties a cache directory (default storage/cache). Only with --fix (without it the files are just listed); the
 *                 directory must be below the scan root (real path, junctions/symlinks are not followed or removed) and be
 *                 named like a cache (cache caches tmp temp log logs views compiled .cache; --cache-force overrides the name check);
 *                 keeps .gitignore/.gitkeep/.htaccess
 *
 * BOM policy by extension (lib/encoding.js bomPolicy):
 *   forbid     php phtml tpl twig json jsonc html htm js mjs cjs jsx ts tsx vue svelte css sql py yml yaml ini md txt sh bat cmd (and
 *              unknown types): a BOM is a defect -> FAIL, stripped by --fix
 *   require    ps1 psm1 psd1 ps1xml: Windows PowerShell 5.1 reads BOM-less non-ASCII scripts as ANSI -> WARN when the BOM is missing;
 *              a BOM is never stripped (csv: INFO, Excel needs it)
 *   tolerate   cs vb fs csproj vbproj fsproj sln slnx props targets xaml resx settings config xml xsl xslt trx datasource svcinfo user
 *              vspscc rc: Visual Studio / XML tooling owns the BOM -> no row, never touched
 *   leave      reg: UTF-16LE with BOM by definition -> never converted
 *
 * Exit code: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error. The reusable logic lives in tools/lib/encoding.js.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, walk, findProjectRoot, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const enc = require('./lib/encoding');
const { shortPath, IGNORE_DIRS, isAmbiguousGenerated } = require('./lib/language_map');
const { skipReason } = require('./lib/filters');

// Default directory-scan set: where a BOM is a defect (hook.js shares it) plus the PowerShell family (missing-BOM warning).
const SCAN_EXTS = [...enc.DEFAULT_SCAN_EXTS, '.ps1', '.psm1', '.psd1'];
const DIR_MAX_BYTES = 20 * 1024 * 1024; // directory scans report (not silently skip) larger files
const FILE_MAX_BYTES = 1024 * 1024 * 1024; // above this only the BOM head is looked at

const USAGE = [
  'Kullanım: node tools/bom.js [--fix] [--mojibake] [--force-all] [--cache[=dizin] [--cache-force]] [--ext=php,json,...] [--json] [--verbose] <dosya-veya-dizin> [...]',
  '  --fix       BOM silinir, dosya BOM\'suz UTF-8 yazılır (satır sonları ve geri kalan bayt\'lar aynen korunur); ikili görünen dosya yazılmaz',
  '  --mojibake  bozuk Türkçe karakter / çift kodlama / geçersiz UTF-8 denetimi (--fix ile güvenli olanlar onarılır)',
  '  --force-all uzantı BOM politikasını yok say (.cs/.ps1/.xml/.reg dahil her dosya "BOM\'suz" kuralına tabi)',
  '  --cache     önbellek dizinini boşaltır (yalnız --fix ile; varsayılan storage/cache; kök altında, cache/tmp/logs/views/compiled adlı olmalı)',
  '  --ext       dizin taramasında uzantılar (varsayılan: ' + SCAN_EXTS.map((e) => e.slice(1)).join(',') + '; "all" = hepsi)',
  'BOM politikası: yasak (web/kod/metin) FAIL+silinir | ps1 BOM\'suz+Türkçe WARN, silinmez | cs/csproj/sln/xml/resx... dokunulmaz | reg dokunulmaz.',
  'Çıkış kodu: 0 = FAIL yok, 1 = FAIL var, 2 = kullanım hatası.'
].join('\n');

const CACHE_KEEP = new Set(['.gitignore', '.gitkeep', '.htaccess']);
const CACHE_NAME = /^(cache|caches|tmp|temp|logs?|views|compiled|\.cache)$/i;

/** Resolves --ext into a list of '.ext' strings, or null for "every extension". */
function parseExts(value) {
  if (typeof value !== 'string' || !value.trim()) return SCAN_EXTS;
  const parts = value.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (parts.includes('all') || parts.includes('*')) return null;
  return parts.map((e) => '.' + e.replace(/^\./, ''));
}

/**
 * Files to process: explicit files as given, directories walked (extension filter applies to directories only).
 * Generated/vendor/minified-by-name/binary files (tools/lib/filters.js) are dropped — judged by the path relative to the
 * given root, so a project that merely lives under a folder called "build" is not affected; ambiguous folders (cache,
 * storage, build ...) only count as generated next to a project marker. Binary files are never written.
 * Without a report the filtered list is returned silently; with one, explicit drops become SKIPPED and directory drops one
 * INFO row (files over 20 MB are listed there too, not skipped silently).
 */
function collectFiles(paths, exts, rep) {
  const files = new Set();
  const dropped = new Map();
  for (const p of paths) {
    const abs = path.resolve(p);
    const explicit = fs.statSync(abs).isFile();
    const list = explicit ? [abs] : walk(abs, { exts: exts || undefined, ignore: IGNORE_DIRS, limit: 100000, maxBytes: Number.MAX_SAFE_INTEGER });
    for (const f of list) {
      const rel = explicit ? path.basename(f) : path.relative(abs, f);
      let why = skipReason(rel);
      if (!why && !explicit) {
        const amb = isAmbiguousGenerated(f, abs);
        if (amb) why = `üretilmiş klasör ${amb}/`;
        else { try { if (fs.statSync(f).size > DIR_MAX_BYTES) why = '>20 MB'; } catch { /* vanished */ } }
      }
      if (!why) files.add(f);
      else if (explicit && rep) rep.skipped('filter', `${shortPath(f)} elendi (${why}): üretilmiş/vendor/ikili dosya işlenmez`);
      else dropped.set(why, (dropped.get(why) || 0) + 1);
    }
  }
  if (rep && dropped.size) rep.info('filter', `${[...dropped.values()].reduce((a, b) => a + b, 0)} dosya elendi (${[...dropped].map(([k, v]) => `${k}: ${v}`).join(', ')})`);
  return [...files];
}

function hasNonAscii(buf) {
  for (let i = 0; i < buf.length; i++) if (buf[i] > 0x7f) return true;
  return false;
}

/**
 * Analyzes (and with opts.fix repairs) one file, adding rows to `rep`.
 * Returns { fixed, binary } — `fixed` is true when the file was rewritten, `binary` when it looked binary and was left alone.
 */
function processFile(file, opts, rep) {
  const rel = shortPath(file);
  const ext = path.extname(file).toLowerCase();
  const policy = opts.forceAll ? 'forbid' : enc.bomPolicy(ext);
  let buf;
  try {
    if (fs.statSync(file).size > FILE_MAX_BYTES) {
      const head = enc.detectBom(enc.readHead(file));
      if (head === 'utf8' && policy === 'forbid') rep.fail('BOM', `${rel} — UTF-8 BOM (EF BB BF) var (dosya >1 GB: yalnız başlık denetlendi, otomatik onarılmaz)`);
      else rep.info('SIZE', `${rel} — dosya >1 GB: içerik denetlenmedi`);
      return { fixed: false, binary: false };
    }
    buf = fs.readFileSync(file);
  } catch (e) { rep.fail('IO', `${rel} — okunamadı: ${e.message}`); return { fixed: false, binary: false }; }
  if (policy === 'leave') return { fixed: false, binary: false }; // .reg: UTF-16LE with BOM is the format

  const base = { ext, name: path.basename(file), mojibake: Boolean(opts.mojibake) };
  let a = enc.analyzeBuffer(buf, base);
  let fixed = false;

  if (opts.fix) {
    const fx = enc.fixBuffer(buf, { mojibake: Boolean(opts.mojibake), ext, forceAll: Boolean(opts.forceAll) });
    if (fx.changed) {
      try { fs.writeFileSync(file, fx.buf); } catch (e) { rep.fail('IO', `${rel} — yazılamadı: ${e.message}`); return { fixed: false, binary: false }; }
      for (const act of fx.actions) rep.pass(act.id, `${rel} — ${act.msg}`);
      fixed = true;
      buf = fx.buf;
      a = enc.analyzeBuffer(buf, base);
    }
  }

  if (a.binary) {
    if (enc.BOM_STRICT_EXTS.has(ext)) rep.warn('NUL', `${rel} — ikili içerik (NUL baytı / kontrol karakteri / BOM'suz UTF-16 olabilir), işlenmedi`);
    return { fixed, binary: true };
  }

  const hint = opts.fix ? '' : ' (--fix ile onarılır)';
  if (policy === 'forbid') {
    if (a.bom === 'utf8') rep.fail('BOM', `${rel} — UTF-8 BOM (EF BB BF) var${hint}`);
    else if (a.bom === 'utf16le' || a.bom === 'utf16be') rep.fail('UTF16-BOM', `${rel} — ${a.bom === 'utf16le' ? 'UTF-16LE' : 'UTF-16BE'} BOM'lu dosya, UTF-8 olmalı${hint}`);
    else if (a.bom) rep.fail('UTF32-BOM', `${rel} — ${a.bom === 'utf32le' ? 'UTF-32LE' : 'UTF-32BE'} BOM'lu dosya, UTF-8 olmalı (otomatik onarılmaz)`);
  } else if ((policy === 'require-if-non-ascii' || policy === 'advise-if-non-ascii') && !a.bom && !a.invalid && hasNonAscii(buf)) {
    if (policy === 'require-if-non-ascii') rep.warn('BOM-MISSING', `${rel} — BOM'suz UTF-8 + ASCII dışı karakter: Windows PowerShell 5.1 betiği ANSI sanır (ç ğ ş bozulur). BOM eklenmez/silinmez; betiğe BOM ekleyin veya yalnız PowerShell 7+ kullanın`);
    else rep.info('BOM-MISSING', `${rel} — BOM'suz UTF-8 CSV: Excel Türkçe karakterleri ANSI okuyabilir (BOM önerilir, otomatik eklenmez)`);
  }
  if (a.innerBomDefect) rep.fail('BOM-INNER', `${rel} — ${a.innerBomDefect} adet satır başında gömülü U+FEFF var${hint}`);
  const innerRest = a.innerBom - a.innerBomDefect;
  if (innerRest > 0) {
    const fixable = enc.INNER_ESCAPE_EXTS.has(ext);
    rep.warn('BOM-INNER', `${rel} — gövdede ${innerRest} adet U+FEFF var; kasıtlı olabilir (örn. TrimStart/regex) ve silinmez. Kaçış dizisine çevirin: \\uFEFF${fixable && !opts.fix ? ' (--fix yalnız tırnak/regex içindekini çevirir)' : ''}`);
  }
  if (a.invalid) {
    const where = `${rel}:${a.invalid.line}`;
    let how;
    if (a.transcode && a.transcode.ok) how = opts.mojibake ? (opts.fix ? '' : " (--fix ile Windows-1254 → UTF-8 çevrilir)") : " (--mojibake --fix ile Windows-1254 → UTF-8 çevrilir)";
    else how = ` (otomatik dönüştürülmez: ${a.transcode ? a.transcode.reason : 'bilinmiyor'})`;
    rep.fail('UTF8-INVALID', `${where} — geçersiz UTF-8 (bayt ${a.invalid.offset}, toplam ${a.invalid.count} geçersiz bayt)${how}`);
  }
  if (a.mojibake) {
    const m = a.mojibake;
    if (m.double || m.turkish) {
      rep.fail('MOJIBAKE', `${rel} — bozuk karakter: ${m.double} çift-kodlanmış + ${m.turkish} tek-bayt Türkçe sözcük (${m.samples.join(', ')})${opts.fix ? '' : ' (--mojibake --fix ile onarılır)'}`);
    }
    if (m.replacement) rep.warn('REPLACEMENT-CHAR', `${rel} — ${m.replacement} adet U+FFFD (veri kaybı; otomatik onarılamaz)`);
  }
  if (a.mojibakeIgnored) rep.info('MOJIBAKE-IGNORED', `${rel} — ${a.mojibakeIgnored} satır bozuk-karakter dedektör tablosu/işaretli satır olarak atlandı`);
  if (a.mojibakeMaybe) rep.info('MOJIBAKE-MAYBE', `${rel} — ${a.mojibakeMaybe} tek-bayt sözcük (ý ð þ ...) eşleşti ama metnin Türkçe olduğu kanıtlanamadı (başka dil olabilir): onarılmaz`);
  if (a.mojibakeSkipped) rep.info('MOJIBAKE-SIZE', `${rel} — dosya >64 MB: bozuk-karakter taraması atlandı`);
  if (a.minified) rep.warn('MINIFY', `${rel} — satır sonu içermiyor (${buf.length} bayt), bozuk/minify olabilir`);
  return { fixed, binary: false };
}

/**
 * Empties a cache directory (regular files only). Safe by construction: needs --fix to delete (opts.fix; otherwise the files
 * are listed), the directory must live strictly below `root` by its REAL path, its name must look like a cache (opts.force
 * overrides), and links / junctions are neither followed nor removed.
 */
function cleanCache(cacheArg, root, rep, opts = {}) {
  const rel = typeof cacheArg === 'string' && cacheArg ? cacheArg : path.join('storage', 'cache');
  const dir = path.resolve(root, rel);
  const inside = path.relative(root, dir);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) {
    rep.fail('CACHE', `${dir} — güvenlik: önbellek dizini tarama kökünün (${root}) altında olmalı`);
    return 0;
  }
  if (!opts.force && !inside.split(/[\\/]/).some((seg) => CACHE_NAME.test(seg))) {
    rep.fail('CACHE', `${dir} — güvenlik: dizin adı önbellek gibi değil (cache, caches, tmp, temp, log(s), views, compiled, .cache); gerçekten isteniyorsa --cache-force`);
    return 0;
  }
  let st;
  try { st = fs.lstatSync(dir); } catch { rep.warn('CACHE', `önbellek dizini yok: ${dir}`); return 0; }
  if (st.isSymbolicLink()) { rep.fail('CACHE', `${dir} bir bağlantı/junction — izlenmez`); return 0; }
  if (!st.isDirectory()) { rep.fail('CACHE', `${dir} bir dizin değil`); return 0; }
  try {
    const realRoot = fs.realpathSync(root);
    const realDir = fs.realpathSync(dir);
    const r = path.relative(realRoot, realDir);
    if (!r || r.startsWith('..') || path.isAbsolute(r)) { rep.fail('CACHE', `${dir} gerçek yolu (${realDir}) tarama kökünün dışına çıkıyor — güvenlik: silinmedi`); return 0; }
  } catch (e) { rep.fail('CACHE', `${dir} gerçek yolu çözülemedi: ${e.message}`); return 0; }

  const victims = [];
  let links = 0;
  for (const name of fs.readdirSync(dir)) {
    if (CACHE_KEEP.has(name)) continue;
    const fp = path.join(dir, name);
    let ls;
    try { ls = fs.lstatSync(fp); } catch { continue; }
    if (ls.isSymbolicLink()) { links++; continue; }
    if (ls.isFile()) victims.push(fp);
  }
  const names = victims.map((v) => path.basename(v));
  const shown = names.length > 50 ? `${names.slice(0, 50).join(', ')} (+${names.length - 50})` : names.join(', ');
  if (!opts.fix) {
    rep.info('CACHE', `${dir} → ${victims.length} dosya silinecekti${links ? `, ${links} bağlantı atlanacak` : ''} — silmek için --fix ekleyin${shown ? ': ' + shown : ''}`);
    return 0;
  }
  let n = 0;
  for (const fp of victims) { try { fs.unlinkSync(fp); n++; } catch { /* in use: leave it */ } }
  rep.info('CACHE', `${dir} → ${n} dosya silindi${links ? `, ${links} bağlantı dokunulmadı` : ''}${names.length > 50 ? ': ' + shown : ''}`);
  return n;
}

function main() {
  const args = parseArgs();
  if (args.help || args.h) { console.log(USAGE); return 0; }
  if (!args._.length) { console.error(USAGE); return 2; }

  for (const p of args._) {
    if (!fs.existsSync(p)) { console.error(`Yol bulunamadı: ${p}`); return 2; }
  }
  const opts = { fix: Boolean(args.fix), mojibake: Boolean(args.mojibake), forceAll: Boolean(args['force-all']) };
  const exts = parseExts(args.ext);
  const rep = makeReport('BOM / UTF-8 TARAMASI — ' + args._.map((p) => shortPath(path.resolve(p))).join(', '));
  const files = collectFiles(args._, exts, rep);
  const fixedFiles = [];
  let binary = 0;
  for (const f of files) {
    const r = processFile(f, opts, rep);
    if (r.fixed) fixedFiles.push(shortPath(f));
    if (r.binary) binary++;
  }
  rep.pass('SCAN', `${files.length} dosya tarandı` + (fixedFiles.length ? `, ${fixedFiles.length} dosya düzeltildi` : ''));
  if (binary) rep.info('BINARY', `${binary} dosya ikili görünüyor (NUL/kontrol karakteri/yüksek bayt yoğunluğu): işlenmedi, yazılmadı`);

  let cleared = 0;
  if (args.cache !== undefined && args.cache !== false) {
    const first = path.resolve(args._[0]);
    const root = fs.statSync(first).isDirectory() ? first : findProjectRoot(path.dirname(first));
    cleared = cleanCache(args.cache, root, rep, { fix: opts.fix, force: Boolean(args['cache-force']) });
  }

  const code = emit(rep, args);
  if (!args.json) {
    if (fixedFiles.length) console.log(`✅ Düzeltildi (${fixedFiles.length}): ${fixedFiles.slice(0, 10).join(', ')}${fixedFiles.length > 10 ? ` +${fixedFiles.length - 10}` : ''}`);
    if (cleared) console.log(`✅ Önbellek temizlendi: ${cleared} dosya`);
  }
  return code;
}

module.exports = { parseExts, collectFiles, processFile, cleanCache, SCAN_EXTS };

if (require.main === module) {
  try { process.exitCode = main(); } catch (e) { console.error('bom.js beklenmeyen hata: ' + String(e && e.message ? e.message : e).split('\n')[0]); process.exitCode = 2; }
}
