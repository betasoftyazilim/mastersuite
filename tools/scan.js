#!/usr/bin/env node
'use strict';

/**
 * scan.js — ONE static scanner for forbidden anti-patterns, hardcoded secrets, weak crypto, command/SQL/code
 * injection and insecure deserialization (merges the old scan_forbidden_patterns.js + security_secret_scan.js).
 * The pattern table, severity rules and safe-example notes live in lib/patterns.js; this file is the engine:
 * a per-language comment/string lexer, light taint tracking, false-positive limiters, capping and the CLI.
 *
 * Usage:
 *   node tools/scan.js <file-or-dir> [more paths...] [--only forbidden,secrets,crypto,injection,deserialization]
 *                      [--max-per-file=25] [--max-total=200] [--json] [--verbose]
 * Exit: 0 = no FAIL (WARN is advisory), 1 = at least one FAIL, 2 = usage error.
 *
 * Not here on purpose: BOM / Turkish-mojibake checks (tools/bom.js). Binary files, vendor/node_modules and
 * minified bundles are skipped. Suppress a line with a comment `scan:ignore` or `scan:ignore=ID,category`.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, walk, isBinary, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const PAT = require('./lib/patterns');
const F = require('./lib/filters');

const VALUE_FLAGS = ['only', 'max-per-rule', 'max-per-file', 'max-total', 'url'];
const DEFAULT_PER_RULE = 10;
const DEFAULT_TOTAL = 100;
const MAX_FILE_BYTES = 5 * 1024 * 1024;       // size policy (>1 MB = generated) lives in filters.looksMinified
const QUICK_CATEGORIES = ['forbidden', 'secrets'];

/** Lets `--only a,b` (space form) work next to common.parseArgs' `--only=a,b` form. */
function argvWithValues(argv, names = VALUE_FLAGS) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && !a.includes('=') && names.includes(a.slice(2)) && i + 1 < argv.length && !argv[i + 1].startsWith('--')) out.push(a + '=' + argv[++i]);
    else out.push(a);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ lexer
const BLOCK_C = [['/*', '*/']];
const LEXERS = {
  js: { line: ['//'], block: BLOCK_C, strings: ['"', "'", '`'], multi: ['`'], regex: true, template: true },
  php: { line: ['//', '#'], block: BLOCK_C, strings: ['"', "'"], multi: ['"', "'"], php: true },
  cs: { line: ['//'], block: BLOCK_C, strings: ['"'], chars: true, verbatim: true },
  java: { line: ['//'], block: BLOCK_C, strings: ['"'], chars: true },
  c: { line: ['//'], block: BLOCK_C, strings: ['"'], chars: true },
  go: { line: ['//'], block: BLOCK_C, strings: ['"', '`'], multi: ['`'], chars: true },
  rs: { line: ['//'], block: BLOCK_C, strings: ['"'], multi: ['"'], chars: true },
  py: { line: ['#'], strings: ['"', "'"], triple: true },
  rb: { line: ['#'], strings: ['"', "'", '`'], multi: ['"', "'", '`'] },
  sql: { line: ['--'], block: BLOCK_C, strings: ["'", '"', '`'], multi: ["'", '"', '`'], doubled: true },
  sh: { line: ['#'], afterSpace: true, strings: ['"', "'"], multi: ['"', "'"] },
  html: { htmlComments: true },
  conf: { lineStart: ['#', ';'] }
};
const CHAR_LITERAL = /^'(?:\\[^'\n]{1,8}|[^'\\\n])'/;
const REGEX_AFTER_WORD = /^(?:return|typeof|case|do|else|in|of|void|delete|throw|new|yield|await)$/;
const REGEX_AFTER_PUNCT = '(,=:[!&|?{};+-*%<>~^';

/** src with the given [start,end) ranges blanked to spaces (newlines kept). ranges = flat [a0,b0,a1,b1,...], ascending. */
function applyBlanks(src, ranges) {
  if (!ranges.length) return src;
  let out = '', last = 0;
  for (let k = 0; k < ranges.length; k += 2) {
    const a = Math.max(ranges[k], last), b = ranges[k + 1];
    if (b <= a) continue;
    out += src.slice(last, a);
    const seg = src.slice(a, b);
    out += seg.indexOf('\n') < 0 && seg.indexOf('\r') < 0 ? ' '.repeat(b - a) : seg.replace(/[^\r\n]/g, ' ');
    last = b;
  }
  return out + src.slice(last);
}

/**
 * Returns { text, code } — same length and line structure as src.
 *   text: comments blanked, string contents kept     code: comments AND string/regex contents blanked
 */
function maskSource(src, lang) {
  const cfg = LEXERS[lang];
  if (!cfg) return { text: src, code: src };
  const n = src.length;
  const T = [], C = [];                                          // blank ranges for the text / code masks
  const blank = (list, a, b) => { if (b > a) list.push(a, Math.min(b, n)); };
  const blankBoth = (a, b) => { blank(T, a, b); blank(C, a, b); };
  const finish = () => ({ text: applyBlanks(src, T), code: applyBlanks(src, C) });

  if (cfg.htmlComments) {
    const re = /<!--[\s\S]*?-->/g; let m;
    while ((m = re.exec(src))) blankBoth(m.index, m.index + m[0].length);
    return finish();
  }
  if (cfg.lineStart) {
    const re = /^[ \t]*[#;].*$/gm; let m;
    while ((m = re.exec(src))) blankBoth(m.index, m.index + m[0].length);
    return finish();
  }

  function scanQuoted(i, q, o) {
    let j = i + 1;
    while (j < n) {
      const ch = src[j];
      if (ch === '\\' && !o.noBackslash) { j += 2; continue; }
      if (ch === q) { if (o.doubled && src[j + 1] === q) { j += 2; continue; } return j + 1; }
      if (ch === '\n' && !o.multiline) return j;
      j++;
    }
    return n;
  }
  function scanTemplate(i) {
    let j = i + 1;
    while (j < n) {
      const ch = src[j];
      if (ch === '\\') { j += 2; continue; }
      if (ch === '`') return j + 1;
      if (ch === '$' && src[j + 1] === '{') { j = skipBraces(j + 2); continue; }
      j++;
    }
    return n;
  }
  function skipBraces(j) {
    let depth = 1;
    while (j < n && depth > 0) {
      const ch = src[j];
      if (ch === '`') { j = scanTemplate(j); continue; }
      if (ch === '"' || ch === "'") { j = scanQuoted(j, ch, {}); continue; }
      if (ch === '{') depth++; else if (ch === '}') depth--;
      j++;
    }
    return j;
  }

  // first characters that can start anything other than a plain token (everything else is skipped on a fast path)
  const special = new Uint8Array(128);
  const mark = (s) => { if (s) special[s.charCodeAt(0)] = 1; };
  (cfg.line || []).forEach(mark);
  (cfg.block || []).forEach(([o]) => mark(o));
  (cfg.strings || []).forEach(mark);
  if (cfg.php) { mark('?'); mark('<'); }
  if (cfg.chars) mark("'");
  if (cfg.regex) mark('/');
  if (cfg.triple || cfg.verbatim) { mark('"'); mark("'"); }
  const isIdent = (v) => (v >= 97 && v <= 122) || (v >= 65 && v <= 90) || (v >= 48 && v <= 57) || v === 95 || v === 36 || v >= 128;

  let i = 0, inPhp = !cfg.php, prevSig = '', prevWord = '';
  while (i < n) {
    if (cfg.php && !inPhp) {                                 // inline HTML between ?> and <?php
      const re = /<\?(?:php\b|=)?/g; re.lastIndex = i;
      const m = re.exec(src);
      const j = m ? m.index : n;
      blank(C, i, j);
      const hc = /<!--[\s\S]*?-->/g; const seg = src.slice(i, j); let h;
      while ((h = hc.exec(seg))) blank(T, i + h.index, i + h.index + h[0].length);
      if (!m) break;
      blank(C, j, j + m[0].length);
      i = j + m[0].length; inPhp = true; continue;
    }
    const v = src.charCodeAt(i);
    if (v <= 32) { i++; continue; }
    if (isIdent(v)) {
      let j = i + 1;
      while (j < n && isIdent(src.charCodeAt(j))) j++;
      if (cfg.regex) prevWord = src.slice(i, j);
      prevSig = 'a'; i = j; continue;
    }
    const c = src[i];
    if (!special[v]) { prevSig = c; prevWord = ''; i++; continue; }
    if (cfg.php && c === '?' && src[i + 1] === '>') { blank(C, i, i + 2); inPhp = false; i += 2; continue; }

    let handled = false;
    for (const lc of cfg.line || []) {
      if (!src.startsWith(lc, i)) continue;
      if (cfg.php && lc === '#' && src[i + 1] === '[') continue;                    // PHP 8 attribute
      if (cfg.afterSpace && i > 0 && !/[\s;]/.test(src[i - 1])) continue;          // sh: `a#b` is not a comment
      let end = src.indexOf('\n', i); if (end < 0) end = n;
      if (cfg.php) { const q = src.indexOf('?>', i); if (q >= 0 && q < end) end = q; }
      blankBoth(i, end); i = end; handled = true; break;
    }
    if (handled) continue;
    for (const [o, cl] of cfg.block || []) {
      if (!src.startsWith(o, i)) continue;
      const e = src.indexOf(cl, i + o.length);
      const end = e < 0 ? n : e + cl.length;
      blankBoth(i, end); i = end; handled = true; break;
    }
    if (handled) continue;

    if (cfg.php && c === '<' && src.startsWith('<<<', i)) {                          // heredoc / nowdoc
      const hm = /^<<<[ \t]*(['"]?)(\w+)\1\r?\n/.exec(src.slice(i, i + 80));
      if (hm) {
        const endRe = new RegExp('^[ \\t]*' + hm[2] + '\\b', 'm');
        const rest = src.slice(i + hm[0].length); const em = endRe.exec(rest);
        const end = em ? i + hm[0].length + em.index : n;
        blank(C, i + hm[0].length, end); i = end; prevSig = '"'; continue;
      }
    }
    if (cfg.triple && (src.startsWith('"""', i) || src.startsWith("'''", i))) {
      const q3 = src.substr(i, 3); const e = src.indexOf(q3, i + 3);
      const end = e < 0 ? n : e + 3;
      blank(C, i + 3, e < 0 ? n : e); i = end; prevSig = '"'; continue;
    }
    if (cfg.verbatim && src.startsWith('"""', i)) {
      const e = src.indexOf('"""', i + 3); const end = e < 0 ? n : e + 3;
      blank(C, i + 3, e < 0 ? n : e); i = end; prevSig = '"'; continue;
    }
    if ((cfg.strings || []).includes(c)) {
      let end;
      if (c === '`' && cfg.template) end = scanTemplate(i);
      else {
        const verb = cfg.verbatim && c === '"' && (src[i - 1] === '@' || (src[i - 1] === '$' && src[i - 2] === '@'));
        end = scanQuoted(i, c, { multiline: verb || (cfg.multi || []).includes(c), doubled: verb || cfg.doubled, noBackslash: verb });
      }
      blank(C, i + 1, src[end - 1] === c && end - 1 > i ? end - 1 : end);
      prevSig = c; i = end; continue;
    }
    if (cfg.chars && c === "'") {
      const m = CHAR_LITERAL.exec(src.slice(i, i + 12));
      if (m) { blank(C, i + 1, i + m[0].length - 1); i += m[0].length; prevSig = "'"; continue; }
      i++; continue;
    }
    if (cfg.regex && c === '/') {
      const ok = !prevSig || REGEX_AFTER_PUNCT.includes(prevSig) || (prevSig === 'a' && REGEX_AFTER_WORD.test(prevWord));
      if (ok) {                                                                     // regex literal
        let j = i + 1, inClass = false, closed = false;
        while (j < n && src[j] !== '\n') {
          const ch = src[j];
          if (ch === '\\') { j += 2; continue; }
          if (ch === '[') inClass = true; else if (ch === ']') inClass = false;
          else if (ch === '/' && !inClass) { closed = true; j++; break; }
          j++;
        }
        if (closed) { while (j < n && src.charCodeAt(j) >= 97 && src.charCodeAt(j) <= 122) j++; blankBoth(i, j); i = j; prevSig = 'a'; prevWord = ''; continue; }
      }
    }
    prevSig = c; prevWord = ''; i++;
  }
  return finish();
}

// ------------------------------------------------------------------------------------------------ engine
function langFor(file) {
  const base = path.basename(file).toLowerCase();
  if (/^\.env(?:\.|$)/.test(base)) return 'conf';
  return PAT.LANG_BY_EXT[path.extname(base)] || null;
}

function lineStarts(src) {
  const s = [0];
  for (let i = 0; i < src.length; i++) if (src.charCodeAt(i) === 10) s.push(i + 1);
  return s;
}
function lineOf(starts, idx) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
  return lo + 1;
}

/** Light taint tracking: request-input sources per language + (PHP) variables assigned from them. */
function makeTainter(src, lang) {
  const srcRe = PAT.TAINT_SOURCES[lang] || null;
  let varRe = null;
  if (lang === 'php') {
    const assigns = []; let m;
    const ar = /\$(\w+)\s*\.?=(?!=)\s*([^;\n]*)/g;
    while ((m = ar.exec(src))) assigns.push([m[1], m[2]]);
    const fr = /foreach\s*\(\s*(\$_(?:GET|POST|REQUEST|COOKIE)\b[^)]*?)\s+as\s+(?:\$(\w+)\s*=>\s*)?\$(\w+)/g;
    const vars = new Set();
    while ((m = fr.exec(src))) { if (m[2]) vars.add(m[2]); vars.add(m[3]); }
    const dirty = (rhs) => {
      const t = rhs.replace(PAT.PHP_SAFE_WRAPPERS, '');
      return srcRe.test(t) || (varRe && varRe.test(t));
    };
    for (let pass = 0; pass < 5; pass++) {
      varRe = vars.size ? new RegExp('\\$(?:' + [...vars].join('|') + ')\\b') : null;
      let grew = false;
      for (const [v, rhs] of assigns) if (!vars.has(v) && dirty(rhs)) { vars.add(v); grew = true; }
      if (!grew) break;
    }
    varRe = vars.size ? new RegExp('\\$(?:' + [...vars].join('|') + ')\\b') : null;
  }
  return (text) => {
    if (!srcRe) return false;
    const t = lang === 'php' ? text.replace(PAT.PHP_SAFE_WRAPPERS, '') : text;
    return srcRe.test(t) || Boolean(varRe && varRe.test(t));
  };
}

const IGNORE_RE = /scan:ignore(?:=([\w,-]+))?/;
const IGNORE_FILE_RE = /scan:ignore-file/;

/**
 * Pure scan of one text. label decides the language unless opts.lang is given.
 * Returns findings: { file, line, id, categories, severity, msg, snippet }.
 */
function scanText(label, content, opts = {}) {
  const lang = opts.lang || langFor(label) || 'text';
  const pats = PAT.patternsFor(lang, opts.only);
  if (!pats.length) return [];
  const src = content.replace(/^\uFEFF/, '');
  if (IGNORE_FILE_RE.test(src.slice(0, 1500))) return [];
  let startsMemo = null, linesMemo = null;                  // only paid for when something actually matches
  const getStarts = () => startsMemo || (startsMemo = lineStarts(src));
  const getLines = () => linesMemo || (linesMemo = src.split('\n'));
  let masks = null;
  const mask = (kind) => (kind === 'raw' ? src : (masks || (masks = maskSource(src, lang)))[kind === 'code' ? 'code' : 'text']);
  let tainted = null;
  const taint = (t) => (tainted || (tainted = makeTainter(src, lang)))(t);
  const norm = label.replace(/\\/g, '/');
  const out = [];
  const seen = new Set();

  for (const p of pats) {
    if (p.requires && !p.requires.test(src)) continue;
    if (p.skipFiles && p.skipFiles.test(norm)) continue;
    const res = Array.isArray(p.re) ? p.re : [p.re];
    if (p.mask !== 'raw' && !masks) {                       // cheap native pre-check: no raw candidate -> never pay for lexing
      let candidate = false;
      for (const r of res) { r.lastIndex = 0; candidate = r.test(src); r.lastIndex = 0; if (candidate) break; }
      if (!candidate) continue;
    }
    const text = mask(p.mask);
    for (const r of res) {
      r.lastIndex = 0;
      let m;
      while ((m = r.exec(text))) {
        if (m[0].length === 0) { r.lastIndex++; continue; }
        const starts = getStarts(), lines = getLines();
        const line = lineOf(starts, m.index);
        const key = p.id + ':' + line;
        if (seen.has(key)) continue;
        const lineText = (lines[line - 1] || '').replace(/\r$/, '');
        if (p.context && !p.context.test(lineText)) continue;
        if (suppressed(lines, line, p)) continue;
        const end = m.index + m[0].length;
        const t2 = mask('text');
        let eol = t2.indexOf('\n', end); if (eol < 0) eol = t2.length;
        const args = t2.slice(end, eol).replace(/\r$/, '');
        const ctx = {
          match: m, value: m[p.valueGroup] || '', line, lineText, file: label,
          before: text.slice(starts[line - 1], m.index), after: args, args, region: m[0] + args, tainted: taint
        };
        if (p.redact && PAT.isObviouslyFake(ctx.value || m[0])) continue;            // placeholders / demo values: never reported
        if (p.skip && p.skip(ctx)) continue;
        let severity = p.escalate && p.escalate(ctx) ? 'FAIL' : p.severity;
        let id = p.id;
        if (opts.testPath && p.categories.includes('secrets')) { severity = 'INFO'; id += '.test-fixture'; }   // fake secrets in tests/fixtures: never FAIL
        seen.add(key);
        out.push({ file: label, line, id, categories: p.categories, severity, msg: p.msg, snippet: snippetOf(lineText, p, ctx.value) });
      }
    }
  }
  return out;
}

function suppressed(lines, line, p) {
  for (const ln of [line, line - 1]) {
    const m = IGNORE_RE.exec(lines[ln - 1] || '');
    if (!m) continue;
    if (!m[1]) return true;
    const list = m[1].split(',');
    if (list.includes(p.id) || p.categories.some((c) => list.includes(c))) return true;
  }
  return false;
}

function snippetOf(lineText, p, value) {
  let s = lineText.trim();
  if (p.redact && value) s = s.split(value).join(value.slice(0, 3) + '***');
  return s.length > 90 ? s.slice(0, 87) + '...' : s;
}

/** Path used by filters.js (generated/vendored dirs, test dirs): relative to cwd, else to the scan root, else the basename. */
function relForFilter(file, root) {
  const r = path.relative(process.cwd(), file);
  if (r && !r.startsWith('..') && !path.isAbsolute(r)) return r;
  const q = path.relative(root, file);
  return q && !q.startsWith('..') && !path.isAbsolute(q) ? q : path.basename(file);
}

/** --quick = forbidden + secrets only (intersected with --only when both are given). */
function effectiveOnly(opts) {
  let only = opts.only && opts.only.length ? opts.only : null;
  if (opts.quick) {
    only = (only || PAT.CATEGORIES).filter((c) => QUICK_CATEGORIES.includes(c));
    if (!only.length) only = QUICK_CATEGORIES.slice();
  }
  return only;
}

/**
 * Candidate files with their filter path. Generated/vendored/binary files are dropped here by lib/filters.js
 * (unless opts.includeGenerated); directory walks never even enter generated directories.
 */
function collectFiles(targets, opts = {}) {
  const entries = new Map(), missing = [], skipped = {};
  const consider = (file, root) => {
    const rel = relForFilter(file, root);
    const why = F.skipReason(rel, undefined, { includeGenerated: opts.includeGenerated });
    if (why) { skipped[why] = (skipped[why] || 0) + 1; return; }
    entries.set(file, { file, rel });
  };
  for (const t of targets) {
    const abs = path.resolve(t);
    let st;
    try { st = fs.statSync(abs); } catch { missing.push(t); continue; }
    if (st.isFile()) { consider(abs, path.dirname(abs)); continue; }
    const ignore = opts.includeGenerated ? new Set(['.git', '.svn', '.hg']) : F.GENERATED_DIRS;
    for (const f of walk(abs, { hidden: true, limit: 20000, maxBytes: MAX_FILE_BYTES, ignore })) if (langFor(f)) consider(f, abs);
  }
  return { entries: [...entries.values()].sort((a, b) => (a.file < b.file ? -1 : 1)), missing, skipped };
}

/**
 * Scans files/dirs; every file is read exactly once. Returns
 * { files, scanned, skipped:{binary,generated,minified,large,unreadable}, missing, findings }.
 * opts: { only, quick, includeGenerated, includeTests }
 */
function scanPaths(targets, opts = {}) {
  const { entries, missing, skipped: s0 } = collectFiles(targets, opts);
  const skipped = Object.assign({ binary: 0, generated: 0, minified: 0, large: 0, unreadable: 0 }, s0);
  const only = effectiveOnly(opts);
  const findings = [];
  let scanned = 0;
  for (const { file, rel } of entries) {
    let buf;
    try { buf = fs.readFileSync(file); } catch { skipped.unreadable++; continue; }         // one read per file, no extra stat
    if (buf.length > MAX_FILE_BYTES) { skipped.large++; continue; }
    if (isBinary(buf)) { skipped.binary++; continue; }
    const content = buf.toString('utf8');
    const why = F.skipReason(rel, content, { includeGenerated: opts.includeGenerated });   // content-based: minified / >1 MB
    if (why) { skipped[why] = (skipped[why] || 0) + 1; continue; }
    scanned++;
    findings.push(...scanText(file, content, { only, testPath: !opts.includeTests && F.isTestPath(rel) }));
  }
  return { files: entries.map((e) => e.file), scanned, skipped, missing, findings };
}

// ------------------------------------------------------------------------------------------------ reporting
function displayPath(file) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(file)) return file;
  const rel = path.relative(process.cwd(), file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : file;
}

const SEV_RANK = { FAIL: 0, WARN: 1, INFO: 2 };
const SEV_ROW = { FAIL: 'fail', WARN: 'warn', INFO: 'info' };
const worst = (list) => list.reduce((w, f) => (SEV_RANK[f.severity] < SEV_RANK[w] ? f.severity : w), 'INFO');

/**
 * At most `perRule` findings per (rule, file) - the rest collapse into one "+N daha" row - then `total` overall
 * (FAIL first). 0 = unlimited. Returns { shown, notes:[{severity,id,msg}] }.
 */
function capFindings(findings, { perRule = DEFAULT_PER_RULE, total = DEFAULT_TOTAL } = {}) {
  const groups = new Map();
  for (const f of findings) {
    const k = f.file + '\u0000' + f.id;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  let shown = [];
  const notes = [];
  for (const list of groups.values()) {
    list.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.line - b.line);
    if (perRule > 0 && list.length > perRule) {
      const rest = list.slice(perRule);
      shown.push(...list.slice(0, perRule));
      notes.push({ severity: worst(rest), id: list[0].id, msg: `${displayPath(list[0].file)}: +${rest.length} daha (${list[0].id})` });
    } else shown.push(...list);
  }
  shown.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.line - b.line);
  if (total > 0 && shown.length > total) {
    const rest = shown.slice(total);
    shown = shown.slice(0, total);
    notes.push({ severity: worst(rest), id: 'CAP', msg: `+${rest.length} daha (toplam sınır ${total}; --max-total=0 hepsini gösterir)` });
  }
  return { shown, notes };
}

function formatFinding(f) {
  return `${displayPath(f.file)}:${f.line} — ${f.msg}${f.snippet ? ' :: ' + f.snippet : ''}`;
}

/** Adds scan rows to an existing report (used by scan() and tools/security.js). opts: { only, perRule, total }. */
function addToReport(rep, result, opts = {}) {
  const cats = opts.only && opts.only.length ? opts.only : PAT.CATEGORIES;
  for (const m of result.missing || []) rep.fail('SCAN-PATH', 'Path not found: ' + m);
  if (!result.scanned && !(result.missing || []).length) {
    const skippedAll = Object.values(result.skipped || {}).reduce((a, b) => a + b, 0);
    if (skippedAll) rep.info('SCAN', `Nothing to scan: ${skippedAll} file(s) skipped as generated/vendor/minified/binary (--include-generated scans them)`);
    else rep.warn('SCAN', 'No scannable files found');
  }
  const { shown, notes } = capFindings(result.findings, { perRule: opts.perRule, total: opts.total });
  for (const f of shown) rep[SEV_ROW[f.severity]](f.id, formatFinding(f));
  for (const n of notes) rep[SEV_ROW[n.severity]](n.id, n.msg);
  if (result.scanned) {
    for (const c of cats) {
      if (!result.findings.some((f) => f.severity !== 'INFO' && f.categories.includes(c))) rep.pass('CLEAN-' + c.toUpperCase(), `${result.scanned} file(s): no ${c} findings`);
    }
  }
  const sk = result.skipped || {};
  rep.info('FILES', `${result.scanned} scanned; skipped ${sk.generated || 0} generated/vendor, ${sk.minified || 0} minified, ${sk.binary || 0} binary, ${sk.large || 0} oversize, ${sk.unreadable || 0} unreadable`);
  return rep;
}

function parseOnly(value) {
  if (value === undefined) return { only: null };
  if (value === true) return { error: '--only needs a value: ' + PAT.CATEGORIES.join(',') };
  const only = String(value).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const bad = only.filter((c) => !PAT.CATEGORIES.includes(c));
  return bad.length ? { error: `Unknown category: ${bad.join(', ')} (valid: ${PAT.CATEGORIES.join(',')})` } : { only };
}

/** Flags shared by scan.js and security.js -> scan options. */
function optsFromArgs(args) {
  const num = (v, d) => (v === undefined || v === true || Number.isNaN(Number(v)) ? d : Math.max(0, Number(v)));
  return {
    quick: Boolean(args.quick), includeGenerated: Boolean(args['include-generated']), includeTests: Boolean(args['include-tests']),
    perRule: num(args['max-per-rule'] !== undefined ? args['max-per-rule'] : args['max-per-file'], DEFAULT_PER_RULE),
    total: num(args['max-total'], DEFAULT_TOTAL)
  };
}

/**
 * Library entry point: scan(paths, opts) -> report object (tools/lib/report.js makeReport).
 * opts: { only:[categories], quick, includeGenerated, includeTests, perRule, total, title }.
 */
function scan(targets, opts = {}) {
  const t = Array.isArray(targets) ? targets : [targets];
  const result = scanPaths(t, opts);
  const only = effectiveOnly(opts);
  const rep = makeReport(opts.title || `SCAN [${(only || PAT.CATEGORIES).join(',')}${opts.quick ? ',quick' : ''}] — ${t.join(', ')} (${result.files.length} file(s))`);
  addToReport(rep, result, Object.assign({}, opts, { only }));
  return rep;
}

const USAGE = 'Usage: node tools/scan.js <file-or-dir> [more paths...] [--only forbidden,secrets,crypto,injection,deserialization] [--quick] [--include-generated] [--include-tests] [--max-per-rule=10] [--max-total=100] [--json] [--verbose]';

function run(argv = process.argv.slice(2)) {
  const args = parseArgs(argvWithValues(argv));
  if (args.help || args.h) { console.log(USAGE); return 0; }
  const targets = args._;
  const po = parseOnly(args.only);
  if (!targets.length || po.error) { console.error((po.error ? 'ERROR: ' + po.error + '\n' : '') + USAGE); return 2; }
  if (args.quick && po.only && !po.only.some((c) => QUICK_CATEGORIES.includes(c))) { console.error('ERROR: --quick covers only ' + QUICK_CATEGORIES.join(',') + '\n' + USAGE); return 2; }
  if (targets.every((t) => !fs.existsSync(t))) { console.error('ERROR: path not found: ' + targets.join(', ')); return 2; }
  return emit(scan(targets, Object.assign({ only: po.only }, optsFromArgs(args))), args);
}

module.exports = {
  argvWithValues, relForFilter, maskSource, langFor, scanText, scanPaths, collectFiles, capFindings, addToReport, formatFinding, parseOnly, optsFromArgs,
  scan, run, effectiveOnly, CATEGORIES: PAT.CATEGORIES, QUICK_CATEGORIES
};

if (require.main === module) process.exitCode = run();
