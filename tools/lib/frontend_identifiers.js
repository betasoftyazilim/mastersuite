#!/usr/bin/env node
'use strict';

/**
 * Heuristic scanner for the "undefined identifier in a template/JSX expression" bug class: a function or
 * variable referenced from markup that was never declared (never imported, never defined in <script>), which
 * bundlers do not catch and which only throws at runtime once that branch renders — freezing whatever was
 * on screen a moment earlier ("stuck UI").
 *
 * Supports .svelte ({...} mustaches), .vue (<template>: {{ }}, :bind, @event, v-*), .jsx and .tsx (JSX
 * expression containers and component tag names).
 *
 * This is a tokenizer + regex heuristic, NOT a parser. Declarations are over-approximated on purpose (any
 * binding anywhere in the file counts), so it errs towards missing a bug rather than inventing one; findings are
 * therefore reported as WARN ("look at this line"), never FAIL.
 *
 * Library:  scanSource(src, ext) / scanFile(file) -> [{ name, count, line }]
 *           addToReport(report, files, { id, display }) -> adds one WARN row per file with findings
 * CLI:      node tools/lib/frontend_identifiers.js <file-or-dir> [--json] [--verbose]
 */

const fs = require('fs');
const path = require('path');

const EXTS = ['.svelte', '.vue', '.jsx', '.tsx'];

const GLOBALS = new Set([
  // language keywords / literals
  'typeof', 'instanceof', 'new', 'void', 'in', 'of', 'if', 'else', 'for', 'while', 'do', 'return', 'async', 'await',
  'function', 'let', 'const', 'var', 'class', 'extends', 'super', 'import', 'export', 'from', 'as', 'default', 'try',
  'catch', 'finally', 'throw', 'switch', 'case', 'break', 'continue', 'yield', 'static', 'get', 'set', 'delete', 'this',
  'null', 'undefined', 'true', 'false', 'NaN', 'Infinity', 'arguments', 'satisfies', 'keyof', 'readonly', 'enum',
  'interface', 'type', 'namespace', 'declare', 'is', 'infer', 'public', 'private', 'protected', 'abstract', 'implements',
  // built-ins
  'console', 'window', 'document', 'Math', 'JSON', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Promise', 'Date',
  'RegExp', 'Error', 'TypeError', 'RangeError', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'Proxy', 'Reflect',
  'BigInt', 'Intl', 'Function', 'globalThis', 'structuredClone', 'queueMicrotask',
  'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI',
  'escape', 'unescape', 'atob', 'btoa',
  // browser / node
  'fetch', 'alert', 'confirm', 'prompt', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'screen',
  'performance', 'crypto', 'self', 'top', 'parent', 'XMLHttpRequest', 'FormData', 'URL', 'URLSearchParams', 'Blob', 'File',
  'FileReader', 'Image', 'Audio', 'Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'AbortController', 'Headers',
  'Request', 'Response', 'WebSocket', 'Worker', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver',
  'getComputedStyle', 'matchMedia', 'process', 'Buffer', 'require', 'module', 'exports', '__dirname', '__filename',
  'Uint8Array', 'Int32Array', 'Float32Array', 'ArrayBuffer', 'DataView', 'TextEncoder', 'TextDecoder',
  // TypeScript primitives / utility types (used in annotations inside JSX expressions)
  'string', 'number', 'boolean', 'any', 'unknown', 'never', 'object', 'symbol', 'bigint', 'Record', 'Partial', 'Required',
  'Readonly', 'Pick', 'Omit', 'Exclude', 'Extract', 'NonNullable', 'ReturnType', 'Parameters', 'InstanceType', 'Awaited',
  'HTMLElement', 'Element', 'Node', 'JSX',
  // compiler magic: Svelte 5 runes
  '$state', '$derived', '$effect', '$props', '$bindable', '$inspect', '$host'
]);
const GLOBAL_PATTERNS = [/^(HTML|SVG)\w*Element$/, /^\$\$/];

/* ------------------------------------------------------------------ Unicode identifiers */

// ECMAScript IdentifierStart / IdentifierPart: Turkish names such as ürün, sayaç, başlık are legal in JS/TS, Vue and Svelte.
// (ASCII-only classes split "ürün" into the bogus names "r" and "n".)
const ZW = String.fromCharCode(0x200c, 0x200d);
const ID = '[\\p{ID_Start}_$][\\p{ID_Continue}$' + ZW + ']*';
const BEFORE_ID = '(?<![\\p{ID_Continue}$])'; // identifier-aware stand-in for \b
const idRe = () => new RegExp(ID, 'gu');
const RE_START = /[\p{ID_Start}_$]/u;
const RE_PART = new RegExp('[\\p{ID_Continue}$' + ZW + ']', 'u');
const RE_ID_FULL = new RegExp('^' + ID + '$', 'u');
const RE_DECL = new RegExp('\\b(?:let|const|var|function\\*?|class|interface|type|enum|namespace)\\s+(' + ID + ')', 'gu');
const RE_ASSIGN = new RegExp(BEFORE_ID + '(' + ID + ')\\s*=(?![=>])', 'gu');
const RE_ARROW = new RegExp(BEFORE_ID + '(' + ID + ')\\s*=>', 'gu');
const RE_FN_BEFORE = new RegExp('\\bfunction\\*?\\s*[\\p{ID_Continue}$]*\\s*$', 'u');
const RE_WORD_BEFORE = new RegExp('(' + ID + ')\\s*$', 'u');
const RE_JSX_COMPONENT = new RegExp('^[\\p{Lu}_$][\\p{ID_Continue}$]*(\\.[\\p{ID_Continue}$:-]+)*$', 'u');
const RE_JSX_MEMBER = new RegExp('^[\\p{Ll}_$][\\p{ID_Continue}$]*\\.', 'u');
/** Length (UTF-16 units) of the identifier-start / identifier-part character at s[i], or 0. */
const charLen = (re) => (s, i) => {
  const cp = s.codePointAt(i);
  if (cp === undefined) return 0;
  const ch = String.fromCodePoint(cp);
  return re.test(ch) ? ch.length : 0;
};
const startLen = charLen(RE_START);
const partLen = charLen(RE_PART);

/* ------------------------------------------------------------------ tokenizer-level masking */

const REGEX_PREV = new Set(['', '(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
const REGEX_WORDS = new Set(['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await']);
const JSX_PREV = new Set(['', '(', ',', '=', ':', '[', '?', '{', '}', '&', '|', '!', ';', '>']);
const JSX_WORDS = new Set(['return', 'yield', 'await', 'case', 'else', 'default']);

/**
 * Same-length copy of src in which string/comment/regex/template text is blanked (newlines kept, so offsets map
 * back to line numbers). `${...}` parts of template literals stay (they are code). With { jsx: true } JSX
 * structure (tags, attribute names/strings, text children) is blanked too, leaving only {expression} containers and
 * component tag names, which are also collected separately in `use` (the regions that are USES of identifiers).
 */
function maskSource(src, { jsx = false } = {}) {
  const n = src.length;
  const out = src.split('');
  const use = jsx ? src.split('').map((ch) => (ch === '\n' || ch === '\r' ? ch : ' ')) : null;
  let i = 0;
  let prev = '';
  let prevWord = '';

  const blank = (a, b) => {
    for (let k = a; k < b && k < n; k++) { const ch = out[k]; if (ch !== '\n' && ch !== '\r') out[k] = ' '; }
  };
  const isWs = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r';
  const value = () => { prev = ')'; prevWord = ''; };

  function skipString(q) {
    const s = i;
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === q) { i++; break; }
      if (c === '\n') break;
      i++;
    }
    blank(s, i);
  }

  function skipTemplate() {
    let textStart = i;
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { i++; blank(textStart, i); return; }
      if (c === '$' && src[i + 1] === '{') {
        blank(textStart, i + 2);
        i += 2;
        prev = '{'; prevWord = '';
        code(true);
        textStart = i;
        continue;
      }
      i++;
    }
    blank(textStart, i);
  }

  function skipRegex() {
    const s = i;
    i++;
    let inClass = false;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '\n') break;
      if (inClass) { if (c === ']') inClass = false; }
      else if (c === '[') inClass = true;
      else if (c === '/') {
        i++;
        while (i < n && /[a-z]/i.test(src[i])) i++;
        blank(s, i);
        return true;
      }
      i++;
    }
    i = s + 1;
    return false;
  }

  const regexAllowed = () => REGEX_PREV.has(prev) || (RE_START.test(prev) && REGEX_WORDS.has(prevWord));
  const jsxAllowed = () => {
    const nx = src[i + 1];
    if (!(nx === '>' || startLen(src, i + 1) > 0)) return false;
    return JSX_PREV.has(prev) || (RE_START.test(prev) && JSX_WORDS.has(prevWord));
  };

  function skipJsxWs() {
    for (;;) {
      while (i < n && isWs(src[i])) i++;
      if (src[i] === '/' && src[i + 1] === '*') {
        const s = i; i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i = Math.min(n, i + 2); blank(s, i); continue;
      }
      if (src[i] === '/' && src[i + 1] === '/') {
        const s = i; while (i < n && src[i] !== '\n') i++; blank(s, i); continue;
      }
      return;
    }
  }

  function container() {
    const s = i;
    out[i] = ' ';
    i++;
    prev = '{'; prevWord = '';
    code(true);
    if (out[i - 1] === '}') out[i - 1] = ' ';
    if (use) for (let k = s; k < i && k < n; k++) use[k] = out[k];
    value();
  }

  function jsxChildren() {
    for (;;) {
      const s = i;
      while (i < n && src[i] !== '<' && src[i] !== '{') i++;
      blank(s, i);
      if (i >= n) throw new Error('jsx');
      if (src[i] === '{') { container(); continue; }
      if (src[i + 1] === '/') {
        const cs = i;
        while (i < n && src[i] !== '>') i++;
        if (i >= n) throw new Error('jsx');
        i++;
        blank(cs, i);
        return;
      }
      jsxElement();
    }
  }

  function jsxElement() {
    const startI = i;
    i++;
    if (src[i] === '>') { i++; blank(startI, i); jsxChildren(); return; }
    const nameStart = i;
    while (i < n) {
      const k = partLen(src, i) || ('.:-'.indexOf(src[i]) !== -1 ? 1 : 0);
      if (!k) break;
      i += k;
    }
    const name = src.slice(nameStart, i);
    if (!name) throw new Error('jsx');
    blank(startI, i);
    // <Component> / <Foo.Bar> / <motion.div>: the head is a real identifier use; <div>, <my-element> are not.
    let head = '';
    if (RE_JSX_COMPONENT.test(name)) head = name.split('.')[0];
    else if (RE_JSX_MEMBER.test(name)) head = name.split('.')[0];
    if (head) for (let k = nameStart; k < nameStart + head.length; k++) { out[k] = src[k]; if (use) use[k] = src[k]; }
    for (;;) {
      skipJsxWs();
      if (i >= n) throw new Error('jsx');
      const c = src[i];
      if (c === '/' && src[i + 1] === '>') { blank(i, i + 2); i += 2; return; }
      if (c === '>') { blank(i, i + 1); i++; break; }
      if (c === '{') { container(); continue; }
      const as = i;
      while (i < n && !/[\s=\/>{]/.test(src[i])) i++;
      if (i === as) throw new Error('jsx');
      blank(as, i);
      skipJsxWs();
      if (src[i] === '=') {
        blank(i, i + 1); i++;
        skipJsxWs();
        const q = src[i];
        if (q === '"' || q === "'") {
          const s = i; i++;
          while (i < n && src[i] !== q) i++;
          if (i >= n) throw new Error('jsx');
          i++; blank(s, i);
        } else if (q === '{') container();
        else if (q === '<') jsxElement();
        else throw new Error('jsx');
      }
    }
    jsxChildren();
  }

  function code(stopAtBrace) {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      const d = src[i + 1];
      if (c === '/' && d === '/') { const s = i; while (i < n && src[i] !== '\n') i++; blank(s, i); continue; }
      if (c === '/' && d === '*') {
        const s = i; i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
        i = Math.min(n, i + 2); blank(s, i); continue;
      }
      if (c === '"' || c === "'") { skipString(c); value(); continue; }
      if (c === '`') { skipTemplate(); value(); continue; }
      if (c === '/' && regexAllowed()) {
        if (skipRegex()) value(); else { prev = '/'; prevWord = ''; }
        continue;
      }
      if (jsx && c === '<' && jsxAllowed()) {
        const save = i;
        try { jsxElement(); value(); continue; } catch {
          const end = Math.min(n, i + 1);
          for (let k = save; k < end; k++) { out[k] = src[k]; if (use) use[k] = src[k] === '\n' || src[k] === '\r' ? src[k] : ' '; }
          i = save + 1; prev = '<'; prevWord = '';
          continue;
        }
      }
      if (c === '{') depth++;
      else if (c === '}') {
        if (stopAtBrace && depth === 0) { i++; return; }
        depth--;
      }
      if (isWs(c)) { i++; continue; }
      const sl = startLen(src, i);
      if (sl) {
        const s = i;
        i += sl;
        for (let pl = partLen(src, i); i < n && pl; pl = partLen(src, i)) i += pl;
        prevWord = src.slice(s, i); prev = prevWord[prevWord.length - 1];
        continue;
      }
      if (/[0-9]/.test(c)) {
        i++;
        while (i < n && /[\w.]/.test(src[i])) i++;
        prev = '0'; prevWord = '';
        continue;
      }
      prev = c; prevWord = '';
      i++;
    }
  }

  try { code(false); } catch { /* malformed input: return whatever was masked so far */ }
  return { code: out.join(''), use: use ? use.join('') : null };
}

/* ------------------------------------------------------------------ declarations / uses */

/** Index of the bracket closing the one at `open`, or -1. Input must already be masked. */
function balanced(text, open) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const o = text[open], cl = pairs[o];
  let depth = 0;
  for (let k = open; k < text.length; k++) {
    if (text[k] === o) depth++;
    else if (text[k] === cl) { depth--; if (depth === 0) return k; }
  }
  return -1;
}

const NOT_METHOD = new Set(['if', 'for', 'while', 'switch', 'with', 'return', 'typeof', 'await', 'yield', 'in', 'of', 'new', 'catch', 'function', 'case', 'else', 'do', 'void', 'delete', 'throw']);

/**
 * Names declared anywhere in (masked) code. Deliberately over-approximate: bindings of let/const/var, functions,
 * classes, TS type names, imports, destructuring patterns, parameters, assignment targets (`$: x = ...`).
 */
function collectDeclared(code) {
  const declared = new Set();
  const add = (name) => { if (name && RE_ID_FULL.test(name)) declared.add(name); };
  const addAll = (text) => { for (const m of text.matchAll(idRe())) add(m[0]); };

  for (const m of code.matchAll(RE_DECL)) add(m[1]);
  for (const m of code.matchAll(RE_ASSIGN)) add(m[1]);
  for (const m of code.matchAll(RE_ARROW)) add(m[1]);

  for (const m of code.matchAll(/\b(?:let|const|var)\s*([\[{])/g)) {
    const open = m.index + m[0].length - 1;
    const end = balanced(code, open);
    if (end > open) addAll(code.slice(open, end + 1));
  }
  for (const m of code.matchAll(/\bimport\b([^;]*?)\bfrom\b/g)) addAll(m[1]);

  for (let p = code.indexOf('('); p !== -1; p = code.indexOf('(', p + 1)) {
    const end = balanced(code, p);
    if (end < 0) continue;
    const before = code.slice(Math.max(0, p - 60), p);
    const after = code.slice(end + 1, end + 80);
    const arrow = /^\s*(?::\s*[^;{}=]*?)?\s*=>/.test(after);
    const fn = RE_FN_BEFORE.test(before) || /\bcatch\s*$/.test(before);
    let method = false;
    const wm = before.match(RE_WORD_BEFORE);
    if (wm && !NOT_METHOD.has(wm[1]) && /^\s*(?::\s*[^;{}=]*?)?\s*\{/.test(after)) method = true;
    if (arrow || fn || method) addAll(code.slice(p + 1, end));
  }
  return declared;
}

/** Candidate identifier uses in (masked) text: skips properties (`.x`), object-literal keys, number-literal tails. */
function usedIdentifiers(text) {
  const local = collectDeclared(text);
  const found = [];
  const re = idRe();
  let m;
  while ((m = re.exec(text))) {
    const name = m[0];
    const idx = m.index;
    const prevCh = idx > 0 ? [...text.slice(Math.max(0, idx - 2), idx)].pop() : '';
    if (prevCh && RE_PART.test(prevCh)) continue;
    let p = idx - 1;
    while (p >= 0 && /\s/.test(text[p])) p--;
    const pc = p >= 0 ? text[p] : '';
    if (pc === '.' && !(text[p - 1] === '.' && text[p - 2] === '.')) continue;
    let q = idx + name.length;
    while (q < text.length && /\s/.test(text[q])) q++;
    if (text[q] === ':' && text[q + 1] !== ':' && (pc === '{' || pc === ',')) continue;
    if (local.has(name)) continue;
    found.push({ name, index: idx });
  }
  return found;
}

function lineStarts(src) {
  const starts = [0];
  for (let k = 0; k < src.length; k++) if (src.charCodeAt(k) === 10) starts.push(k + 1);
  return starts;
}
function lineAt(starts, index) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= index) lo = mid; else hi = mid - 1; }
  return lo + 1;
}

/** Group raw uses into findings, dropping declared names / globals. */
function summarize(uses, declared, src, extraSkip) {
  const starts = lineStarts(src);
  const map = new Map();
  for (const u of uses) {
    const name = u.name;
    if (declared.has(name) || GLOBALS.has(name) || GLOBAL_PATTERNS.some((re) => re.test(name))) continue;
    if (extraSkip && extraSkip(name)) continue;
    const cur = map.get(name);
    if (cur) cur.count++;
    else map.set(name, { name, count: 1, line: lineAt(starts, u.index) });
  }
  return [...map.values()].sort((a, b) => a.line - b.line);
}

/** Blank matches of `re` (same length, newlines kept) so offsets keep pointing into the original source. */
function blankOut(src, re) { return src.replace(re, (m) => m.replace(/[^\n\r]/g, ' ')); }

/* ------------------------------------------------------------------ per-framework scanners */

function scanJsx(src) {
  const { code, use } = maskSource(src, { jsx: true });
  return summarize(usedIdentifiers(use), collectDeclared(code), src);
}

function scriptBlocks(src) {
  const blocks = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(src))) blocks.push({ attrs: m[1], body: m[2] });
  return blocks;
}

/** Contents of top-level {...} groups with their start offsets (best effort, string-unaware like the original). */
function mustaches(template) {
  const list = [];
  let depth = 0, start = -1;
  for (let k = 0; k < template.length; k++) {
    const c = template[k];
    if (c === '{') { if (depth === 0) start = k + 1; depth++; }
    else if (c === '}' && depth > 0) { depth--; if (depth === 0 && start !== -1) { list.push({ text: template.slice(start, k), offset: start }); start = -1; } }
  }
  return list;
}

function scanSvelte(src) {
  const scripts = scriptBlocks(src);
  let template = blankOut(src, /<script\b[\s\S]*?<\/script>/gi);
  template = blankOut(template, /<style\b[\s\S]*?<\/style>/gi);
  template = blankOut(template, /<!--[\s\S]*?-->/g);

  const declared = new Set();
  for (const s of scripts) for (const n of collectDeclared(maskSource(s.body).code)) declared.add(n);
  for (const n of Array.from(declared)) declared.add('$' + n); // $store auto-subscriptions
  const bind = (text) => { for (const x of text.matchAll(idRe())) declared.add(x[0]); };

  const uses = [];
  for (const it of mustaches(template)) {
    let t = it.text.trim();
    if (/^[#/:@]/.test(t)) {
      // block syntax: declare what the block binds, then scan only the expression part
      let m;
      if ((m = t.match(/^#each\s+[\s\S]*?\bas\s+([\s\S]+?)(?:\s*\(|$)/))) bind(m[1]);
      if ((m = t.match(/^#await\b[\s\S]*?\bthen\s+([\s\S]+)$/)) || (m = t.match(/^:(?:then|catch)\s+([\s\S]+)$/))) bind(m[1]);
      if ((m = t.match(new RegExp('^@const\\s+(' + ID + ')', 'u')))) declared.add(m[1]);
      if ((m = t.match(new RegExp('^#snippet\\s+(' + ID + ')\\s*\\(([^)]*)\\)', 'u')))) { declared.add(m[1]); bind(m[2]); }
      if (/^[#/]snippet\b/.test(t) || /^:(?:then|catch)\b/.test(t)) continue;
      t = t.replace(/^[#/:@][A-Za-z]+\s*/, '').replace(/\bthen\b[\s\S]*$/, ' ');
    }
    const base = it.text.indexOf(t);
    for (const u of usedIdentifiers(maskSource(t).code)) uses.push({ name: u.name, index: it.offset + Math.max(base, 0) + u.index });
  }
  return summarize(uses, declared, src);
}

function scanVue(src) {
  const scripts = scriptBlocks(src);
  const tm = src.match(/<template\b[^>]*>([\s\S]*)<\/template>/i);
  if (!tm) return [];
  const tStart = tm.index + tm[0].indexOf(tm[1]);
  // same length as src (offsets stay valid): everything outside the template is blanked
  const template = src.slice(0, tStart).replace(/[^\n\r]/g, ' ') + blankOut(tm[1], /<!--[\s\S]*?-->/g);

  const declared = new Set();
  const setup = scripts.some((s) => /\bsetup\b/.test(s.attrs));
  for (const s of scripts) {
    const masked = maskSource(s.body).code;
    if (!setup) { for (const x of masked.matchAll(idRe())) declared.add(x[0]); continue; } // Options API: members are object keys
    for (const n of collectDeclared(masked)) declared.add(n);
    // defineProps/defineModel keys are template variables as well
    for (const d of masked.matchAll(/\b(?:defineProps|defineModel)\b/g)) {
      const chunk = masked.slice(d.index, d.index + 600);
      const cut = chunk.search(/;|\n\s*\n/);
      for (const x of (cut > 0 ? chunk.slice(0, cut) : chunk).matchAll(idRe())) declared.add(x[0]);
    }
  }

  const uses = [];
  const push = (text, offset) => {
    for (const u of usedIdentifiers(maskSource(text).code)) uses.push({ name: u.name, index: offset + u.index });
  };
  const bind = (pattern) => { for (const x of pattern.matchAll(idRe())) declared.add(x[0]); };

  for (const m of template.matchAll(/\{\{([\s\S]*?)\}\}/g)) push(m[1], m.index + 2);

  const attrRe = /(?:^|\s)(:[^\s=]+|@[^\s=]+|v-[^\s=]+|#[^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = attrRe.exec(template))) {
    const attr = m[1];
    const val = m[2] !== undefined ? m[2] : m[3];
    const valOffset = m.index + m[0].length - val.length - 1;
    if (attr === 'v-for') {
      const fm = val.match(/^\s*([\s\S]+?)\s+(?:in|of)\s+([\s\S]+)$/);
      if (fm) { bind(fm[1]); push(fm[2], valOffset + val.indexOf(fm[2], fm[1].length)); }
    } else if (attr.startsWith('#') || attr.startsWith('v-slot')) bind(val);
    else push(val, valOffset);
  }
  return summarize(uses, declared, src, (name) => name.startsWith('$')); // $event, $slots, $attrs, $emit ... are instance globals
}

/** Findings for one source string. ext: '.svelte' | '.vue' | '.jsx' | '.tsx'. */
function scanSource(src, ext) {
  if (src.charCodeAt(0) === 0xFEFF) src = src.slice(1);
  if (ext === '.svelte') return scanSvelte(src);
  if (ext === '.vue') return scanVue(src);
  if (ext === '.jsx' || ext === '.tsx') return scanJsx(src);
  return [];
}

function scanFile(file) {
  return scanSource(fs.readFileSync(file, 'utf8'), path.extname(file).toLowerCase());
}

/**
 * Adds results to a tools/lib/report.js report: one WARN row per file with findings, otherwise one PASS row.
 * opts: { id: row id (default 'UNDEFINED-ID'), display: file -> label }. Returns the number of flagged files.
 */
function addToReport(rep, files, opts = {}) {
  const id = opts.id || 'UNDEFINED-ID';
  const display = opts.display || ((f) => f);
  let flagged = 0;
  for (const f of files) {
    let res;
    try { res = scanFile(f); } catch (e) { rep.warn(id, `${display(f)} — taranamadı: ${e.message}`); flagged++; continue; }
    if (!res.length) continue;
    flagged++;
    const shown = res.slice(0, 12).map((r) => `${r.name}@${r.line}${r.count > 1 ? ` (${r.count}x)` : ''}`).join(', ');
    rep.warn(id, `${display(f)} — olası tanımsız tanımlayıcı (sezgisel, elle doğrulayın): ${shown}${res.length > 12 ? `, +${res.length - 12} daha` : ''}`);
  }
  if (!flagged) rep.pass(id, `${files.length} dosya tarandı, olası tanımsız tanımlayıcı yok`);
  return flagged;
}

module.exports = { EXTS, GLOBALS, maskSource, collectDeclared, usedIdentifiers, scanSource, scanFile, addToReport };

/* ------------------------------------------------------------------ CLI */

if (require.main === module) {
  const { parseArgs, walk, emit } = require('./common');
  const { makeReport } = require('./report');
  const args = parseArgs();
  if (!args._.length) {
    console.error('Kullanım: node tools/lib/frontend_identifiers.js <dosya|dizin> [...] [--json] [--verbose]\nDesteklenen uzantılar: ' + EXTS.join(' '));
    process.exit(2);
  }
  const files = [];
  for (const p of args._) {
    if (!fs.existsSync(p)) { console.error('Yol bulunamadı: ' + p); process.exit(2); }
    for (const f of walk(p, { exts: EXTS, limit: 50000 })) if (EXTS.includes(path.extname(f).toLowerCase())) files.push(f);
  }
  const rep = makeReport('FRONTEND TANIMSIZ TANIMLAYICI TARAMASI (sezgisel) — ' + args._.join(', '));
  addToReport(rep, files, { display: (f) => { const r = path.relative(process.cwd(), f); return !r || r.startsWith('..') || path.isAbsolute(r) ? f : r; } });
  process.exitCode = emit(rep, args);
}
