'use strict';

/**
 * Encoding helpers shared by tools/bom.js, tools/verify.js and tools/test.js (Node core only).
 * The ONE place that knows about: UTF-8 / UTF-16 / UTF-32 BOMs, the per-extension BOM policy, UTF-8 validity,
 * Windows-1254 ("Turkish ANSI") corruption, double-encoded UTF-8 ("mojibake") and minified-looking sources.
 *
 * Pure functions work on Buffers/strings; scanFile()/fixFile() are the thin fs wrappers.
 * Every fix is byte-conservative: a BOM strip is a slice (the rest of the file stays byte-identical),
 * text repairs only touch the matched sequences, so line endings are never rewritten.
 *
 * Safety rules (each one is a past incident):
 *  - a file that looks binary (NUL anywhere, control-character noise, mostly invalid high bytes) is NEVER rewritten
 *  - U+FEFF inside a source literal (C# TrimStart('<FEFF>'), JS /^<FEFF>/) is data, not a leftover: code files only
 *    get the raw character rewritten to its escape sequence, never deleted
 *  - single-byte "Turkish" repair needs Turkish evidence (Czech words ending in y-acute, Icelandic words with eth/thorn are valid UTF-8)
 *  - a Windows-1254 transcode needs a plausibly Turkish result (cp1251 Russian would become garbage)
 *  - lines that ARE mojibake detector tables (3+ distinct sequences, a run of the six legacy letters, or the marker
 *    `bom:ignore-mojibake`) are never reported or repaired
 */

const fs = require('fs');
const path = require('path');

const UTF8_BOM = Buffer.from([0xEF, 0xBB, 0xBF]);
const FEFF = String.fromCharCode(0xFEFF);
const FFFD = String.fromCharCode(0xFFFD);

/* ------------------------------------------------------------------ BOM policy per extension */

// 'forbid': a BOM is a defect (PHP "headers already sent", JSON.parse failures, shifted template output, shebang, mysql CLI) -> FAIL + stripped.
const BOM_FORBID = new Set([
  '.php', '.phtml', '.tpl', '.twig', '.eta', '.ejs', '.njk', '.hbs', '.json', '.jsonc', '.html', '.htm', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.vue', '.svelte',
  '.css', '.sql', '.py', '.yml', '.yaml', '.ini', '.md', '.txt', '.sh', '.bat', '.cmd'
]);
// 'require-if-non-ascii': Windows PowerShell 5.1 reads BOM-less non-ASCII scripts as ANSI -> WARN when the BOM is missing, never stripped.
const BOM_REQUIRE = new Set(['.ps1', '.psm1', '.psd1', '.ps1xml']);
// 'advise-if-non-ascii': Excel needs the BOM to read UTF-8 CSV -> INFO when missing, never stripped.
const BOM_ADVISE = new Set(['.csv']);
// 'tolerate': Visual Studio / .NET tooling writes and expects the BOM; the XML family allows it -> no row, never touched.
const BOM_TOLERATE = new Set([
  '.cs', '.vb', '.fs', '.csproj', '.vbproj', '.fsproj', '.sln', '.slnx', '.props', '.targets', '.xaml', '.resx', '.settings', '.config',
  '.xml', '.xsl', '.xslt', '.trx', '.datasource', '.svcinfo', '.user', '.vspscc', '.rc'
]);
// 'leave': the format defines its encoding (Registry Editor v5 files are UTF-16LE with BOM) -> never converted.
const BOM_LEAVE = new Set(['.reg']);

/** 'forbid' | 'require-if-non-ascii' | 'advise-if-non-ascii' | 'tolerate' | 'leave'. Unknown extensions: 'forbid' (the owner rule is BOM-free UTF-8). */
function bomPolicy(ext) {
  const e = String(ext || '').toLowerCase();
  if (BOM_LEAVE.has(e)) return 'leave';
  if (BOM_REQUIRE.has(e)) return 'require-if-non-ascii';
  if (BOM_ADVISE.has(e)) return 'advise-if-non-ascii';
  if (BOM_TOLERATE.has(e)) return 'tolerate';
  return 'forbid';
}

// Extensions where a BOM is a defect AND the editor hook / scanners act on it (tools/hook.js reads DEFAULT_SCAN_EXTS).
const BOM_STRICT_EXTS = new Set([
  '.php', '.phtml', '.json', '.jsonc', '.html', '.htm', '.tpl', '.twig', '.eta', '.ejs', '.njk', '.hbs', '.js', '.mjs', '.cjs', '.jsx',
  '.ts', '.tsx', '.vue', '.svelte', '.css', '.sql', '.py', '.yml', '.yaml', '.ini'
]);
// Default directory-scan set of bom.js: the strict set plus plain text/markdown.
const DEFAULT_SCAN_EXTS = [...BOM_STRICT_EXTS, '.txt', '.md'];
// Source types where a one-line, newline-free file almost certainly means "minified/corrupted".
const MINIFY_EXTS = new Set(['.php', '.js', '.css']);
// Plain-text types where a U+FEFF at a line start / after a BOM is concatenation debris and may be deleted.
const INNER_DELETE_EXTS = new Set(['.txt', '.md', '.csv']);
// Source types where U+FEFF inside a string / char / regex literal is rewritten to the escape sequence (same value, visible).
const INNER_ESCAPE_EXTS = new Set(['.cs', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.json', '.py', '.java', '.kt']);

const MOJIBAKE_MAX_BYTES = 64 * 1024 * 1024;

/* ------------------------------------------------------------------ BOM / UTF-8 validity */

/** null | 'utf8' | 'utf16le' | 'utf16be' | 'utf32le' | 'utf32be' (UTF-32 is tested before UTF-16: FF FE 00 00). */
function detectBom(buf) {
  if (buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return 'utf8';
  if (buf.length >= 4 && buf[0] === 0xFF && buf[1] === 0xFE && buf[2] === 0 && buf[3] === 0) return 'utf32le';
  if (buf.length >= 4 && buf[0] === 0 && buf[1] === 0 && buf[2] === 0xFE && buf[3] === 0xFF) return 'utf32be';
  if (buf.length >= 2 && buf[0] === 0xFF && buf[1] === 0xFE) return 'utf16le';
  if (buf.length >= 2 && buf[0] === 0xFE && buf[1] === 0xFF) return 'utf16be';
  return null;
}

function hasUtf8Bom(buf) { return detectBom(buf) === 'utf8'; }

/** Buffer without a leading UTF-8 BOM (a slice: no copy, rest byte-identical). */
function stripBom(buf) { return hasUtf8Bom(buf) ? buf.subarray(3) : buf; }

/** String without a leading U+FEFF. */
function stripBomText(text) { return text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text; }

/** First `n` bytes of a file (cheap BOM sniffing without reading the whole file). */
function readHead(file, n = 4) {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(n);
    const got = fs.readSync(fd, b, 0, n, 0);
    return b.subarray(0, got);
  } finally { fs.closeSync(fd); }
}

const UTF8_CHUNK = 16 * 1024 * 1024;
/**
 * Strict UTF-8 validity. Validated in 16 MB streaming chunks: a single decode() of a ~512 MB buffer throws a
 * RangeError (string too long) that used to be mistaken for "invalid UTF-8". Only a TypeError means invalid bytes.
 */
function isValidUtf8(buf) {
  const dec = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  try {
    if (buf.length <= UTF8_CHUNK) { dec.decode(buf); return true; }
    for (let i = 0; i < buf.length; i += UTF8_CHUNK) dec.decode(buf.subarray(i, Math.min(buf.length, i + UTF8_CHUNK)), { stream: true });
    dec.decode(); // flush: a sequence cut off at the very end is invalid
    return true;
  } catch (e) {
    if (e instanceof TypeError) return false;
    throw e;
  }
}

/**
 * Slow-path UTF-8 walk (RFC 3629: no overlongs, no surrogates, max U+10FFFF).
 * Returns { firstInvalid (byte offset or -1), invalid (count of bad bytes), multi (count of well-formed multi-byte sequences) }.
 */
function analyzeUtf8(buf, from = 0) {
  let i = from, multi = 0, invalid = 0, firstInvalid = -1;
  const n = buf.length;
  while (i < n) {
    const b = buf[i];
    if (b < 0x80) { i++; continue; }
    let need = 0;
    if (b >= 0xC2 && b <= 0xDF) need = 1;
    else if (b >= 0xE0 && b <= 0xEF) need = 2;
    else if (b >= 0xF0 && b <= 0xF4) need = 3;
    let valid = need > 0 && i + need < n;
    if (valid) {
      let lo = 0x80, hi = 0xBF;
      if (b === 0xE0) lo = 0xA0; else if (b === 0xED) hi = 0x9F; else if (b === 0xF0) lo = 0x90; else if (b === 0xF4) hi = 0x8F;
      const b1 = buf[i + 1];
      if (b1 < lo || b1 > hi) valid = false;
      else for (let k = 2; k <= need; k++) { const c = buf[i + k]; if (c < 0x80 || c > 0xBF) { valid = false; break; } }
    }
    if (valid) { multi++; i += need + 1; } else { invalid++; if (firstInvalid < 0) firstInvalid = i; i++; }
  }
  return { firstInvalid, invalid, multi };
}

function lineOf(buf, offset) {
  let line = 1;
  const end = Math.min(offset, buf.length);
  for (let i = 0; i < end; i++) if (buf[i] === 0x0A) line++;
  return line;
}

/**
 * Binary guard: a NUL anywhere, control-character noise (more than 0.5% of 0x01-0x08, 0x0E-0x1A, 0x1C-0x1F in the first
 * 64 KB) or a high-byte blob (more than 30% of the sample are bytes >= 0x80 that are not valid UTF-8). A file that
 * looks binary is reported as such and never rewritten (an all-high-byte blob used to be "repaired" as Windows-1254).
 */
function looksBinary(buf) {
  if (!buf.length) return false;
  if (buf.indexOf(0) !== -1) return true;
  const sample = buf.subarray(0, 65536);
  let ctrl = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if ((b >= 0x01 && b <= 0x08) || (b >= 0x0E && b <= 0x1A) || (b >= 0x1C && b <= 0x1F)) ctrl++;
  }
  if (ctrl / sample.length > 0.005) return true;
  let high = 0;
  for (let i = 0; i < sample.length; i++) if (sample[i] >= 0x80) high++;
  if (high / sample.length <= 0.3) return false;
  return analyzeUtf8(sample).invalid / sample.length > 0.3;
}

function plausibleCp(cp) {
  return (cp >= 0x20 && cp <= 0x7E) || (cp >= 0x09 && cp <= 0x0D) || (cp >= 0xA0 && cp <= 0x36F) || (cp >= 0x370 && cp <= 0x6FF) ||
    (cp >= 0x900 && cp <= 0xEFF) || (cp >= 0x1E00 && cp <= 0x1FFF) || (cp >= 0x2000 && cp <= 0x206F) || (cp >= 0x20A0 && cp <= 0x23FF) ||
    (cp >= 0x2500 && cp <= 0x27BF) || (cp >= 0x3000 && cp <= 0x30FF) || (cp >= 0x3400 && cp <= 0x4DBF) || (cp >= 0x4E00 && cp <= 0x9FFF) ||
    (cp >= 0xAC00 && cp <= 0xD7AF) || (cp >= 0xFF00 && cp <= 0xFFEF) || (cp >= 0x1F000 && cp <= 0x1FAFF) || (cp >= 0x20000 && cp <= 0x2FFFF);
}

/**
 * Is a BOM-marked UTF-16 buffer really text? Random bytes behind a FF FE "BOM" decode into code points of every plane;
 * text has no control characters (except tab / line breaks) and (almost) only code points of real scripts.
 */
function utf16Plausible(buf, little) {
  const n = Math.min(buf.length - 2, 1 << 20) & ~1;
  if (n <= 0) return true;
  const text = new TextDecoder(little ? 'utf-16le' : 'utf-16be', { fatal: false, ignoreBOM: true }).decode(buf.subarray(2, 2 + n));
  let total = 0, bad = 0, ctrl = 0, ok = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    total++;
    if (cp === 0xFFFD) { bad++; continue; }
    if (cp < 0x20 && cp !== 9 && cp !== 10 && cp !== 12 && cp !== 13) ctrl++;
    if (plausibleCp(cp)) ok++;
  }
  return total > 0 && ctrl === 0 && bad / total <= 0.01 && ok / total >= 0.95;
}

/* ------------------------------------------------------------------ inner U+FEFF */

function countInnerBoms(body) {
  let c = 0, at = body.indexOf(UTF8_BOM);
  while (at !== -1) { c++; at = body.indexOf(UTF8_BOM, at + 3); }
  return c;
}

/** Offsets of U+FEFF that follow a line break (or sit at the very start of the body): plain-text debris, safe to delete. */
function lineStartBoms(body) {
  const at = [];
  let i = body.indexOf(UTF8_BOM);
  while (i !== -1) {
    if (i === 0 || body[i - 1] === 0x0A) at.push(i);
    i = body.indexOf(UTF8_BOM, i + 3);
  }
  return at;
}

/** Is column `idx` of `line` inside a quoted literal or a /regex/ of the same line (and the literal can carry a U+FEFF escape)? */
function insideEscapable(line, idx, ext) {
  const before = line.slice(0, idx);
  if (ext === '.cs' && /@\s*"|\$@|@\$/.test(before)) return false; // verbatim strings do not process escapes
  if (ext === '.py' && /(^|[^A-Za-z0-9_])(?:[rR][bBfF]?|[bBfF][rR])['"]/.test(before)) return false; // raw strings neither
  for (const q of ['"', "'", '`']) {
    if (q === '`' && ext !== '.js' && ext !== '.mjs' && ext !== '.cjs' && ext !== '.ts' && ext !== '.tsx' && ext !== '.jsx') continue;
    let c = 0;
    for (let k = 0; k < before.length; k++) {
      if (before[k] === '\\') { k++; continue; }
      if (before[k] === q) c++;
    }
    if (c % 2 === 1) return true;
  }
  if (['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx'].includes(ext)) {
    const open = before.lastIndexOf('/');
    const close = line.indexOf('/', idx + 1);
    if (open !== -1 && close !== -1 && line[open + 1] !== '/' && line[open - 1] !== '/' && line[open + 1] !== '*') return true;
  }
  return false;
}

/** Rewrites raw U+FEFF characters inside literals to the escape sequence (same value). Returns { text, n }. */
function escapeInnerBoms(text, ext) {
  if (text.indexOf(FEFF) === -1) return { text, n: 0 };
  let n = 0;
  const BS = String.fromCharCode(92);
  const lines = text.split('\n').map((line) => {
    if (line.indexOf(FEFF) === -1) return line;
    let out = '';
    for (let i = 0; i < line.length; i++) {
      if (line[i] === FEFF && insideEscapable(line, i, ext)) { out += BS + 'uFEFF'; n++; } else out += line[i];
    }
    return out;
  });
  return { text: lines.join('\n'), n };
}

/** True for a newline-free source of meaningful size (existing MINIFY warning); *.min.js/css are exempt. */
function isMinifiedLooking(buf, ext, name = '') {
  if (!MINIFY_EXTS.has(ext) || buf.length <= 3000) return false;
  if (/\.min\.(js|css)$/i.test(name)) return false;
  return !buf.includes(0x0A) && !buf.includes(0x0D);
}

/* ------------------------------------------------------------------ mojibake */

// Windows-1252 code points above U+00FF that map into the 0x80-0x9F byte range.
const CP1252_BYTE = new Map([
  [0x20AC, 0x80], [0x201A, 0x82], [0x0192, 0x83], [0x201E, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87],
  [0x02C6, 0x88], [0x2030, 0x89], [0x0160, 0x8A], [0x2039, 0x8B], [0x0152, 0x8C], [0x017D, 0x8E], [0x2018, 0x91],
  [0x2019, 0x92], [0x201C, 0x93], [0x201D, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97], [0x02DC, 0x98],
  [0x2122, 0x99], [0x0161, 0x9A], [0x203A, 0x9B], [0x0153, 0x9C], [0x017E, 0x9E], [0x0178, 0x9F]
]);
const BYTE_CP1252 = new Map([...CP1252_BYTE].map(([cp, b]) => [b, cp]));

/** Byte a character would have in a Windows-1252/Latin-1 view, or -1. */
function charToByte(cp) {
  if (cp >= 0xA0 && cp <= 0xFF) return cp;
  if (cp >= 0x80 && cp <= 0x9F) return cp; // C1 controls survive a Latin-1 round trip
  const b = CP1252_BYTE.get(cp);
  return b === undefined ? -1 : b;
}

/**
 * Repairs UTF-8 that was decoded as Windows-1252/Latin-1 and saved again (the two bytes C3 BC of "ü" read as the
 * two characters U+00C3 U+00BC, and so on for every Turkish letter, curly quotes, emoji). A group is only rewritten
 * when its bytes form well-formed UTF-8 AND the result is plausible: 2-byte groups need a lead of U+00C2..U+00C5
 * (almost absent from real text), 3-byte groups must decode into punctuation/symbol/Vietnamese blocks, 4-byte groups
 * (emoji) always qualify. Up to 3 passes resolve repeated double-encoding.
 */
function fixDoubleEncoded(text) {
  let total = 0;
  const samples = [];
  for (let pass = 0; pass < 3; pass++) {
    const n = text.length;
    let last = 0, count = 0;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const c = text.charCodeAt(i);
      if (c < 0xC2 || c > 0xF4) continue;
      const need = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : 1;
      if (i + need >= n) continue;
      if (need === 1 && c > 0xC5) continue;
      const bytes = [c];
      let ok = true;
      for (let k = 1; k <= need; k++) {
        const b = charToByte(text.charCodeAt(i + k));
        if (b < 0x80 || b > 0xBF) { ok = false; break; }
        bytes.push(b);
      }
      if (!ok) continue;
      let cp;
      if (need === 1) cp = ((c & 0x1F) << 6) | (bytes[1] & 0x3F);
      else if (need === 2) cp = ((c & 0x0F) << 12) | ((bytes[1] & 0x3F) << 6) | (bytes[2] & 0x3F);
      else cp = ((c & 0x07) << 18) | ((bytes[1] & 0x3F) << 12) | ((bytes[2] & 0x3F) << 6) | (bytes[3] & 0x3F);
      if (need === 1 && cp < 0x80) continue;
      if (need === 2 && !((cp >= 0x2000 && cp <= 0x2BFF) || (cp >= 0x1E00 && cp <= 0x1EFF))) continue;
      if (need === 3 && (cp < 0x10000 || cp > 0x10FFFF)) continue;
      const repl = String.fromCodePoint(cp);
      parts.push(text.slice(last, i), repl);
      if (samples.length < 3) samples.push(`${text.slice(i, i + need + 1)}→${repl}`);
      last = i + need + 1;
      i += need;
      count++;
    }
    if (!count) break;
    parts.push(text.slice(last));
    text = parts.join('');
    total += count;
  }
  return { text, count: total, samples };
}

// Written with \x escapes on purpose: this very file must not look like mojibake to its own scanner.
const TR_FIX = { '\xDD': 'İ', '\xD0': 'Ğ', '\xDE': 'Ş', '\xFD': 'ı', '\xF0': 'ğ', '\xFE': 'ş' };
const TR_WORD_OK = /^[A-Za-zÇçÖöÜüĞğİıŞş\xDD\xD0\xDE\xFD\xF0\xFE]+$/;
const TR_BAD_LETTER = /[\xDD\xD0\xDE\xFD\xF0\xFE]/;

/**
 * Windows-1254 bytes shown through a Windows-1252 lens: U+00DD U+00D0 U+00DE U+00FD U+00F0 U+00FE stand for
 * the Turkish letters İ Ğ Ş ı ğ ş. Turkish itself has none of the six, but Icelandic/Czech do, so a word is only
 * rewritten when it is made exclusively of ASCII letters, Turkish letters and the six corrupted ones (>= 2 letters).
 * The caller decides whether the FILE is Turkish at all (turkishGate).
 */
function fixTurkishSingleByte(text) {
  let count = 0;
  const samples = [];
  const fixed = text.replace(/\p{L}+/gu, (tok) => {
    if (tok.length < 2 || !TR_BAD_LETTER.test(tok) || !TR_WORD_OK.test(tok)) return tok;
    const repl = tok.replace(/[\xDD\xD0\xDE\xFD\xF0\xFE]/g, (ch) => TR_FIX[ch]);
    count++;
    if (samples.length < 3) samples.push(`${tok}→${repl}`);
    return repl;
  });
  return { text: fixed, count, samples };
}

const TR_LETTERS = new Set('çÇöÖüÜğĞıİşŞ');
const TR_STOP = new RegExp('(?<![\\p{L}])(?:için|olarak|değil|veya|ancak|kadar|gibi|daha|çok|ile|bir|bu|ve)(?![\\p{L}])', 'giu');
const TR_HINT = /lang\s*=\s*["']?tr\b|charset\s*=\s*["']?(?:iso-8859-9|windows-1254)|Content-Language\s*:\s*tr\b/i;

/**
 * Does this text look Turkish enough for the single-byte repair? Evidence: lang=tr / a Turkish charset declaration, two
 * distinct Turkish function words, or genuine Turkish letters while no letter of another alphabet occurs.
 * Czech y-acute words and Icelandic eth/thorn words are valid UTF-8 and must stay untouched.
 */
function turkishGate(text, candidates) {
  if (candidates < 2) return { ok: false, reason: 'tek sözcük' };
  let foreign = false;
  let turkishLetters = false;
  for (const ch of text) {
    if (ch.charCodeAt(0) < 0x80 || !/\p{L}/u.test(ch)) continue;
    if (TR_LETTERS.has(ch) || TR_FIX[ch] !== undefined) { if (TR_LETTERS.has(ch)) turkishLetters = true; continue; }
    foreign = true;
    break;
  }
  const words = new Set();
  TR_STOP.lastIndex = 0;
  let m;
  while ((m = TR_STOP.exec(text)) && words.size < 2) words.add(m[0].toLocaleLowerCase('tr-TR'));
  const strong = TR_HINT.test(text) || words.size >= 2;
  if (strong || (!foreign && turkishLetters)) return { ok: true };
  return { ok: false, reason: foreign ? 'başka alfabeden harfler var, Türkçe kanıtı yok' : 'Türkçe kanıtı yok' };
}

// 2-char mojibake sequences (lead U+00C2..U+00C5 + a continuation glyph); 3 distinct ones on a line = a detector table.
const SEQ_CONT = '\\x80-\\xBF' + [...CP1252_BYTE.keys()].filter((cp) => cp > 0xFF).map((cp) => String.fromCharCode(cp)).join('');
const MOJI_SEQ = new RegExp('[\\xC2-\\xC5][' + SEQ_CONT + ']', 'g');
const MOJI_CANDIDATE = new RegExp('[\\xC2-\\xF4]');
const LEGACY_RUN = /[\xDD\xD0\xDE\xFD\xF0\xFE]{4,}/;
const IGNORE_MARK = 'bom:ignore-mojibake';
const LETTER = /\p{L}/u;

/**
 * A line that lists mojibake on purpose (a detector / test table): the marker, a run of the six legacy letters, or 3 distinct
 * sequences that stand ALONE (delimited by quotes, bars, commas, spaces ...). Sequences inside words are real corrupted text:
 * a Turkish sentence with three damaged letters must still be reported and repaired.
 */
function isDetectorLine(line) {
  if (line.indexOf(IGNORE_MARK) !== -1 || LEGACY_RUN.test(line)) return true;
  const seen = new Set();
  MOJI_SEQ.lastIndex = 0;
  let m;
  while ((m = MOJI_SEQ.exec(line))) {
    const before = m.index > 0 ? line[m.index - 1] : '';
    const after = line[m.index + 2] || '';
    if (before && LETTER.test(before)) continue;
    if (after && LETTER.test(after)) continue;
    seen.add(m[0]);
    if (seen.size >= 3) return true;
  }
  return false;
}

/**
 * Full text repair: double-encoded first (its lead letters include Ð/Þ), then Turkish single-byte words (only when the
 * text passes turkishGate; opts.gate === false skips the gate for callers that repair isolated JSON strings).
 * Detector-table lines (see isDetectorLine) and the line after a `bom:ignore-mojibake` comment are left alone.
 * -> { text, double, turkish, replacement, samples, ignoredLines, skippedTurkish }
 */
function repairText(text, opts = {}) {
  const useGate = opts.gate !== false;
  let replacement = 0;
  for (let i = text.indexOf(FFFD); i !== -1; i = text.indexOf(FFFD, i + 1)) replacement++;
  const none = { text, double: 0, turkish: 0, replacement, samples: [], ignoredLines: 0, skippedTurkish: 0 };
  if (!MOJI_CANDIDATE.test(text)) return none;
  if (text.indexOf(IGNORE_MARK + '-file') !== -1) return none;

  const lines = text.split('\n');
  const prot = lines.map((l, i) => isDetectorLine(l) || (i > 0 && lines[i - 1].indexOf(IGNORE_MARK) !== -1));
  const chunks = [];
  let ignored = 0;
  for (let i = 0; i < lines.length; i++) {
    const last = chunks[chunks.length - 1];
    if (prot[i]) { if (MOJI_CANDIDATE.test(lines[i])) ignored++; }
    if (last && last.prot === prot[i]) last.lines.push(lines[i]); else chunks.push({ prot: prot[i], lines: [lines[i]] });
  }
  for (const c of chunks) c.text = c.lines.join('\n');

  let dbl = 0;
  const samples = [];
  for (const c of chunks) {
    if (c.prot) continue;
    const a = fixDoubleEncoded(c.text);
    c.text = a.text; dbl += a.count; samples.push(...a.samples);
  }
  const tr = chunks.map((c) => (c.prot ? null : fixTurkishSingleByte(c.text)));
  const trCount = tr.reduce((a, r) => a + (r ? r.count : 0), 0);
  let turkish = 0, skippedTurkish = 0;
  if (trCount) {
    const gate = useGate ? turkishGate(chunks.map((c) => c.text).join('\n'), trCount) : { ok: true };
    if (gate.ok) {
      chunks.forEach((c, i) => { if (tr[i]) { c.text = tr[i].text; samples.push(...tr[i].samples); } });
      turkish = trCount;
    } else skippedTurkish = trCount;
  }
  const out = chunks.map((c) => c.text).join('\n');
  return { text: out, double: dbl, turkish, replacement, samples: samples.slice(0, 4), ignoredLines: ignored, skippedTurkish };
}

/** Deep mojibake repair of parsed JSON (keys and string values); other types pass through untouched. */
function repairObject(value) {
  if (typeof value === 'string') return repairText(value, { gate: false }).text;
  if (Array.isArray(value)) return value.map(repairObject);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[repairText(k, { gate: false }).text] = repairObject(v);
    return out;
  }
  return value;
}

/** Decodes a Windows-1254 (superset of ISO-8859-9 letters) byte buffer to a JS string. 0x8E/0x9E are undefined in cp1254. */
function decodeWindows1254(buf) {
  const map = { 0xD0: 'Ğ', 0xDD: 'İ', 0xDE: 'Ş', 0xF0: 'ğ', 0xFD: 'ı', 0xFE: 'ş' };
  let s = '';
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (b < 0x80) s += String.fromCharCode(b);
    else if (map[b]) s += map[b];
    else if (b <= 0x9F && b !== 0x8E && b !== 0x9E && BYTE_CP1252.has(b)) s += String.fromCharCode(BYTE_CP1252.get(b));
    else s += String.fromCharCode(b);
  }
  return s;
}

const UNDEFINED_1254 = [0x81, 0x8D, 0x8E, 0x8F, 0x90, 0x9D, 0x9E];
// Typographic punctuation / symbols that occur in real Turkish documents (quotes, dashes, ellipsis, euro, nbsp, guillemets ...).
const TYPO_CP = new Set([0x00A0, 0x00AB, 0x00BB, 0x00B0, 0x00B7, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2013, 0x2014, 0x2026, 0x2022, 0x20AC, 0x2122, 0x2020, 0x2021, 0x2030, 0x2039, 0x203A, 0x02C6, 0x02DC]);

/**
 * May this invalid-UTF-8 buffer be transcoded from Windows-1254? Only a pure single-byte file whose decoded text is
 * plausibly Turkish: no valid multi-byte sequence, no byte that is undefined in cp1254, at least one of Ğ ğ İ ı Ş ş and
 * at least 85% of the non-ASCII characters being Turkish letters or typographic punctuation (a cp1251 Russian file
 * decodes into Ï ð è â å ò ... and is refused).  -> { ok, reason, text }
 */
function transcodePlan(buf) {
  const a = analyzeUtf8(buf);
  if (a.invalid === 0) return { ok: false, reason: 'geçerli UTF-8' };
  if (a.multi > 0) return { ok: false, reason: 'karışık içerik: geçerli çok baytlı diziler de var' };
  for (const b of UNDEFINED_1254) if (buf.indexOf(b) !== -1) return { ok: false, reason: `Windows-1254'te tanımsız bayt 0x${b.toString(16).toUpperCase()} (başka kodlama olabilir)` };
  const text = decodeWindows1254(buf);
  let special = 0, turk = 0, other = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) continue;
    if (TR_LETTERS.has(ch)) { turk++; if ('ğĞıİşŞ'.indexOf(ch) !== -1) special++; } else if (TYPO_CP.has(cp)) turk++; else other++;
  }
  if (!special) return { ok: false, reason: 'Ğ ğ İ ı Ş ş harflerinden hiçbiri yok — Türkçe olduğu doğrulanamadı' };
  if (turk / (turk + other) < 0.85) return { ok: false, reason: 'Türkçe olmayan harfler baskın (başka bir kodlama: Rusça/Doğu Avrupa/İzlandaca olabilir)' };
  // Two letters decide nothing: Latin-1 Icelandic (thorn, a, eth) decodes into the Turkish-looking word with s-cedilla and g-breve.
  TR_STOP.lastIndex = 0;
  if (turk < 3 && !TR_STOP.test(text)) return { ok: false, reason: 'çok az Türkçe harf (<3) ve Türkçe sözcük yok — Türkçe olduğu doğrulanamadı' };
  return { ok: true, reason: '', text };
}

/* ------------------------------------------------------------------ analysis / fix */

/**
 * Inspects a buffer. Result keys:
 *   bom        null | 'utf8' | 'utf16le' | 'utf16be' | 'utf32le' | 'utf32be'
 *   binary     true when the content looks binary (NUL, control noise, high-byte blob, implausible "UTF-16"): analysis stops there
 *   invalid    null | { offset, line, count, multi }   invalid UTF-8 (after the BOM)
 *   innerBom   count of U+FEFF after the first position
 *   innerBomDefect  of those, the ones that are plain-text debris (txt/md/csv at a line start): deleted by --fix
 *   minified   newline-free source of meaningful size
 *   mojibake   null | { double, turkish, replacement, samples }   (only with opts.mojibake)
 *   mojibakeIgnored   detector-table lines that were skipped;  mojibakeMaybe   single-byte words left alone (not provably Turkish)
 *   mojibakeSkipped   'size' when the file is too large for the text pass
 *   transcode  for invalid UTF-8: transcodePlan() verdict (the same predicate fixBuffer uses)
 */
function analyzeBuffer(buf, opts = {}) {
  const { mojibake = false, ext = '', name = '' } = opts;
  const res = { bom: detectBom(buf), binary: false, invalid: null, innerBom: 0, innerBomDefect: 0, minified: false, mojibake: null, mojibakeIgnored: 0, mojibakeMaybe: 0, mojibakeSkipped: null, transcode: null };
  if (res.bom === 'utf16le' || res.bom === 'utf16be') {
    if (!utf16Plausible(buf, res.bom === 'utf16le')) { res.bom = null; res.binary = true; }
    return res;
  }
  if (res.bom && res.bom !== 'utf8') return res; // UTF-32: not analysed further
  if (looksBinary(buf)) { res.binary = true; return res; }
  const start = res.bom === 'utf8' ? 3 : 0;
  const body = start ? buf.subarray(3) : buf;
  res.innerBom = countInnerBoms(body);
  if (res.innerBom && INNER_DELETE_EXTS.has(ext)) res.innerBomDefect = lineStartBoms(body).length;
  if (!isValidUtf8(body)) {
    const a = analyzeUtf8(buf, start);
    res.invalid = { offset: a.firstInvalid, line: lineOf(buf, a.firstInvalid), count: a.invalid, multi: a.multi };
    const p = transcodePlan(body);
    res.transcode = { ok: p.ok, reason: p.reason };
  } else if (mojibake) {
    if (body.length > MOJIBAKE_MAX_BYTES) res.mojibakeSkipped = 'size';
    else {
      const r = repairText(body.toString('utf8'));
      if (r.double || r.turkish || r.replacement) res.mojibake = { double: r.double, turkish: r.turkish, replacement: r.replacement, samples: r.samples };
      res.mojibakeIgnored = r.ignoredLines;
      res.mojibakeMaybe = r.skippedTurkish;
    }
  }
  res.minified = isMinifiedLooking(buf, ext, name);
  return res;
}

/**
 * Computes the repaired buffer. opts: { mojibake, ext, forceAll }.
 *  - BOM: UTF-8 BOM removal and UTF-16 -> UTF-8 conversion only where bomPolicy(ext) is 'forbid' (no ext = 'forbid'; forceAll
 *    overrides the policy; .reg is never converted); UTF-16 only when the decoded text is plausible text.
 *  - inner U+FEFF: deleted only in .txt/.md/.csv at a line start; in code files (cs js ts json py java kt) a raw character
 *    inside a quoted / regex literal is rewritten to its U+FEFF escape; everywhere else untouched.
 *  - with mojibake: double-encoded + Turkish single-byte repair on valid UTF-8 (see repairText), and whole-file
 *    Windows-1254 -> UTF-8 transcoding when transcodePlan() approves.
 * A file that looks binary is returned unchanged. Returns { buf, actions: [{id, msg}], changed }.
 */
function fixBuffer(buf, opts = {}) {
  const { mojibake = false, ext = '', forceAll = false } = opts;
  const policy = forceAll ? 'forbid' : (ext ? bomPolicy(ext) : 'forbid');
  const same = (actions) => ({ buf, actions: actions || [], changed: false });
  if (policy === 'leave') return same();
  const actions = [];
  const bom = detectBom(buf);
  let head = Buffer.alloc(0);
  let body = buf;

  if (bom === 'utf16le' || bom === 'utf16be') {
    if (policy !== 'forbid' || !utf16Plausible(buf, bom === 'utf16le')) return same();
    try {
      const dec = new TextDecoder(bom === 'utf16le' ? 'utf-16le' : 'utf-16be', { fatal: true });
      body = Buffer.from(dec.decode(buf), 'utf8'); // decode() drops the BOM; the result carries none
      actions.push({ id: 'UTF16-FIX', msg: `${bom === 'utf16le' ? 'UTF-16LE' : 'UTF-16BE'} → UTF-8 (BOM'suz) dönüştürüldü` });
    } catch {
      return same();
    }
  } else if (bom === 'utf8') {
    if (policy === 'forbid') { body = buf.subarray(3); actions.push({ id: 'BOM-FIX', msg: 'UTF-8 BOM silindi' }); } else { head = buf.subarray(0, 3); body = buf.subarray(3); }
  } else if (bom) {
    return same(); // UTF-32: not repaired
  } else if (looksBinary(buf)) {
    return same();
  }

  if (ext && countInnerBoms(body)) {
    if (INNER_DELETE_EXTS.has(ext)) {
      const at = lineStartBoms(body);
      if (at.length) {
        const parts = [];
        let from = 0;
        for (const i of at) { parts.push(body.subarray(from, i)); from = i + 3; }
        parts.push(body.subarray(from));
        body = Buffer.concat(parts);
        actions.push({ id: 'BOM-FIX', msg: `${at.length} gömülü U+FEFF (satır başı) silindi` });
      }
    } else if (INNER_ESCAPE_EXTS.has(ext) && isValidUtf8(body) && body.length <= MOJIBAKE_MAX_BYTES) {
      const r = escapeInnerBoms(body.toString('utf8'), ext);
      if (r.n) { body = Buffer.from(r.text, 'utf8'); actions.push({ id: 'BOM-FIX', msg: `${r.n} gömülü U+FEFF literal içinde \\uFEFF kaçışına çevrildi (silinmedi)` }); }
    }
  }

  if (mojibake) {
    if (!isValidUtf8(body)) {
      const plan = transcodePlan(body);
      if (plan.ok) {
        body = Buffer.from(plan.text, 'utf8');
        actions.push({ id: 'MOJIBAKE-FIX', msg: `Windows-1254 → UTF-8 dönüştürüldü (${analyzeUtf8(buf).invalid} bayt)` });
      }
    } else if (body.length <= MOJIBAKE_MAX_BYTES) {
      const r = repairText(body.toString('utf8'));
      if (r.double || r.turkish) {
        body = Buffer.from(r.text, 'utf8');
        actions.push({ id: 'MOJIBAKE-FIX', msg: `${r.double} çift-kodlanmış + ${r.turkish} tek-bayt Türkçe sözcük onarıldı (${r.samples.join(', ')})` });
      }
    }
  }
  if (!actions.length) return same();
  return { buf: head.length ? Buffer.concat([head, body]) : body, actions, changed: true };
}

/** { file, size, ...analyzeBuffer() } — read-only. */
function scanFile(file, opts = {}) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  return Object.assign({ file, size: buf.length }, analyzeBuffer(buf, Object.assign({ ext, name: path.basename(file) }, opts)));
}

/** Applies fixBuffer() to a file in place (only writes when something changed). */
function fixFile(file, opts = {}) {
  const buf = fs.readFileSync(file);
  const r = fixBuffer(buf, Object.assign({ ext: path.extname(file).toLowerCase() }, opts));
  if (r.changed) fs.writeFileSync(file, r.buf);
  return r;
}

module.exports = {
  UTF8_BOM, BOM_STRICT_EXTS, DEFAULT_SCAN_EXTS, MINIFY_EXTS, BOM_FORBID, INNER_DELETE_EXTS, INNER_ESCAPE_EXTS,
  bomPolicy, detectBom, hasUtf8Bom, stripBom, stripBomText, readHead,
  isValidUtf8, analyzeUtf8, lineOf, isMinifiedLooking, looksBinary,
  fixDoubleEncoded, fixTurkishSingleByte, repairText, repairObject, decodeWindows1254, transcodePlan, turkishGate,
  analyzeBuffer, fixBuffer, scanFile, fixFile
};
