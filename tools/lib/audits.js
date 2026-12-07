'use strict';

/**
 * Language-deep audit rules (C#, XAML, Android/iOS/Flutter, SQL migrations, PHP house rules).
 * Each audit is { id, test(file) -> bool, run(file, text, add) } where add(severity, rule, line, message).
 * Severities: FAIL = definite defect, WARN = advisory/likely, INFO = hint (hidden in compact output).
 * Heuristic, regex based, millisecond fast, no compilation. Comments and string literals are blanked first
 * so they cannot trigger findings (blank() preserves length AND every newline, so line numbers stay exact).
 */

const fs = require('fs');
const path = require('path');

/**
 * Replaces comments and string/char literals with spaces, keeping every newline (output length === input length).
 * opts: line (line-comment markers), block (/* *\/), strings, verbatim (C# @"..." and @$"..."), multiline (quotes may span
 * lines: PHP/SQL), raw (3+ quote raw strings: C# Kotlin Swift Dart), preproc (C# '#region' style lines), hash ('php': # comment
 * but not #[attribute]; 'sql': # comment only at line start or before whitespace), heredoc (PHP <<<ID), phpTags (blank the HTML
 * outside <?php ... ?>), backslash (false: no backslash escapes, T-SQL), onString(start, bodyStart, bodyEnd) literal collector.
 */
function blank(text, { line = ['//'], block = true, strings = true, verbatim = false, multiline = false, raw = false, preproc = false, hash = null, heredoc = false, phpTags = false, backslash = true, onString = null } = {}) {
  let out = '';
  let i = 0;
  let inPhp = !phpTags;
  const n = text.length;
  const keepNl = (s) => s.replace(/[^\n]/g, ' ');
  const onlyWsBefore = (k) => /^[ \t\r]*$/.test(text.slice(text.lastIndexOf('\n', k - 1) + 1, k));
  while (i < n) {
    if (!inPhp) {
      let idx = text.indexOf('<?', i);
      while (idx !== -1 && text.startsWith('<?xml', idx)) idx = text.indexOf('<?', idx + 2);
      if (idx === -1) { out += keepNl(text.slice(i)); i = n; break; }
      const tag = text.startsWith('<?php', idx) ? '<?php' : text.startsWith('<?=', idx) ? '<?=' : '<?';
      out += keepNl(text.slice(i, idx)) + tag; i = idx + tag.length; inPhp = true; continue;
    }
    const c = text[i];
    if (phpTags && c === '?' && text[i + 1] === '>') { out += '?>'; i += 2; inPhp = false; continue; }
    let isLine = line.some((l) => text.startsWith(l, i));
    if (!isLine && c === '#') {
      if (preproc && onlyWsBefore(i)) isLine = true;
      else if (hash === 'php' && text[i + 1] !== '[') isLine = true;
      else if (hash === 'sql' && (onlyWsBefore(i) || /\s/.test(text[i + 1] || ' '))) isLine = true;
    }
    if (isLine) {
      const e = text.indexOf('\n', i);
      let end = e === -1 ? n : e;
      if (phpTags) { const q = text.indexOf('?>', i); if (q !== -1 && q < end) end = q; }
      out += ' '.repeat(end - i); i = end; continue;
    }
    if (block && c === '/' && text[i + 1] === '*') {
      const e = text.indexOf('*/', i + 2);
      const end = e === -1 ? n : e + 2;
      out += keepNl(text.slice(i, end)); i = end; continue;
    }
    if (heredoc && c === '<' && text.startsWith('<<<', i)) {
      const hm = /^<<<[ \t]*(['"]?)([A-Za-z_]\w*)\1\r?\n/.exec(text.slice(i, i + 160));
      if (hm) {
        const bodyStart = i + hm[0].length;
        const cm = new RegExp('^[ \\t]*' + hm[2] + '\\b', 'm').exec(text.slice(bodyStart));
        const bodyEnd = cm ? bodyStart + cm.index : n;
        if (onString) onString(i, bodyStart, bodyEnd);
        out += hm[0] + keepNl(text.slice(bodyStart, bodyEnd)); i = bodyEnd; continue;
      }
    }
    if (strings && (c === '"' || c === "'" || c === '`')) {
      if (raw && c !== '`' && text.startsWith(c + c + c, i)) {
        let q = 3;
        while (text[i + q] === c) q++;
        const close = c.repeat(q);
        const e = text.indexOf(close, i + q);
        const bodyEnd = e === -1 ? n : e;
        if (onString) onString(i, i + q, bodyEnd);
        out += close + keepNl(text.slice(i + q, bodyEnd)) + (e === -1 ? '' : close);
        i = e === -1 ? n : e + q; continue;
      }
      const isVerbatim = verbatim && c === '"' && (text[i - 1] === '@' || (text[i - 1] === '$' && text[i - 2] === '@'));
      let j = i + 1;
      let closed = false;
      while (j < n) {
        const d = text[j];
        if (isVerbatim) {
          if (d === '"') { if (text[j + 1] === '"') { j += 2; continue; } closed = true; break; }
          j++; continue;
        }
        if (d === '\\' && backslash) { j += 2; continue; }
        if (d === c) { closed = true; break; }
        if (d === '\n' && c !== '`' && !multiline) break;
        j++;
      }
      if (j > n) j = n;
      if (onString && closed) onString(i, i + 1, j);
      if (!closed) { out += c + keepNl(text.slice(i + 1, j)); i = j; continue; } // single-line string cut at the newline: keep the newline
      out += c + keepNl(text.slice(i + 1, j)) + c; i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}

const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;
const rxAll = (re, text) => { re.lastIndex = 0; const out = []; let m; while ((m = re.exec(text))) { out.push(m); if (m[0] === '') re.lastIndex++; } return out; };

/** Index of the bracket that closes the one at `open` (blanked text), or text length when unbalanced. */
function matchClose(t, open, o, c) {
  let d = 0;
  for (let k = open; k < t.length; k++) {
    if (t[k] === o) d++;
    else if (t[k] === c) { d--; if (d === 0) return k; }
  }
  return t.length;
}
const matchBrace = (t, open) => matchClose(t, open, '{', '}');
const matchParen = (t, open) => matchClose(t, open, '(', ')');
/** Index of the '(' that belongs to the ')' at `close`, or -1. */
function openParenOf(t, close) {
  let d = 0;
  for (let k = close; k >= 0; k--) {
    if (t[k] === ')') d++;
    else if (t[k] === '(') { d--; if (d === 0) return k; }
  }
  return -1;
}
/** [start, end] of the innermost {...} block that contains idx. */
function enclosingBlock(t, idx) {
  let d = 0;
  for (let k = idx - 1; k >= 0; k--) {
    if (t[k] === '}') d++;
    else if (t[k] === '{') { if (d === 0) return [k, matchBrace(t, k)]; d--; }
  }
  return [0, t.length];
}
/** Splits on commas that are not nested in (), [], {} -> [[startOffset, text], ...]. */
function splitTopPos(s) {
  const parts = [];
  let d = 0;
  let start = 0;
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (ch === '(' || ch === '[' || ch === '{') d++;
    else if (ch === ')' || ch === ']' || ch === '}') d--;
    else if (ch === ',' && d === 0) { parts.push([start, s.slice(start, k)]); start = k + 1; }
  }
  parts.push([start, s.slice(start)]);
  return parts;
}
const splitTop = (s) => splitTopPos(s).map((x) => x[1]);

// ---------------------------------------------------------------- C#
const csharp = {
  id: 'csharp',
  test: (f) => /\.cs$/i.test(f),
  run(file, raw, add) {
    const t = blank(raw, { verbatim: true, raw: true, preproc: true });
    const hasAsync = /\b(async|await|Task<?)/.test(t);
    /** Text of the statement that precedes idx (from the previous ; { or }). */
    const stmtHead = (idx) => t.slice(Math.max(t.lastIndexOf(';', idx - 1), t.lastIndexOf('{', idx - 1), t.lastIndexOf('}', idx - 1)) + 1, idx);
    for (const m of rxAll(/\b(?:\w+Async|Task\.(?:Run|WhenAll|WhenAny|Delay)|ContinueWith|StartNew)\s*(?:<[^>]*>)?\s*\([^;]*?\)\s*\.(Result\b|Wait\s*\(\s*\))/g, t)) {
      add('WARN', 'csharp.blocking-call', lineOf(t, m.index), 'blocking .Result/.Wait() on an async call freezes the UI thread and can deadlock; use await');
    }
    for (const m of rxAll(/\.GetAwaiter\(\)\.GetResult\(\)/g, t)) {
      let k = m.index - 1;
      while (k >= 0 && /\s/.test(t[k])) k--;
      const open = t[k] === ')' ? openParenOf(t, k) : -1;
      if (open > 0 && /\bTask\.Run(?:<[^>]*>)?\s*$/.test(t.slice(Math.max(0, open - 40), open))) add('INFO', 'csharp.blocking-call', lineOf(t, m.index), 'blocks on Task.Run(...).GetAwaiter().GetResult() (deadlock-safe wrapper); prefer await when the caller can be async');
      else add('WARN', 'csharp.blocking-call', lineOf(t, m.index), 'GetAwaiter().GetResult() blocks the calling thread; use await');
    }
    if (hasAsync) {
      for (const m of rxAll(/\b(\w+)\.(Result)\b(?!\s*[=(])/g, t)) {
        const ln = t.split('\n')[lineOf(t, m.index) - 1];
        if (/\bTask\b|\bvar\b.*Async|\b\w+Task\b/.test(ln) || /await/.test(ln) === false && /Task/.test(ln)) add('INFO', 'csharp.maybe-blocking-result', lineOf(t, m.index), `${m[1]}.Result may block on a Task`);
      }
    }
    for (const m of rxAll(/\basync\s+void\s+(\w+)\s*(?:<[^>]*>)?\s*\(([^)]*)\)/g, t)) {
      const params = m[2];
      if (/EventArgs\b/.test(params)) continue; // event handler, also qualified names and EventHandler<T> payloads
      const ps = splitTop(params);
      if (ps.length === 2 && /^(?:\[[^\]]*\]\s*)?object\??\s+\w+$/.test(ps[0].trim())) continue; // (object? sender, X x) handler shape
      if (/\boverride\s+$/.test(t.slice(Math.max(0, m.index - 40), m.index))) continue; // the base member fixes the void signature
      add('WARN', 'csharp.async-void', lineOf(t, m.index), `async void ${m[1]} crashes the process on exception; return Task`);
    }
    for (const m of rxAll(/\bcatch\s*(\([^)]*\))?\s*\{\s*\}/g, t)) add('WARN', 'csharp.empty-catch', lineOf(t, m.index), 'empty catch swallows the error; log or rethrow');
    const seenHttp = new Set();
    for (const m of rxAll(/\bnew\s+HttpClient\s*\(/g, t)) {
      const head = stmtHead(m.index);
      const key = m.index - head.length;
      if (seenHttp.has(key)) continue;
      seenHttp.add(key);
      const ln = t.split('\n')[lineOf(t, m.index) - 1];
      if (/\b(static|readonly|private|public)\b.*=\s*new\s+HttpClient/.test(ln) || /\busing\b/.test(head) || /^\s*(this\.)?_?\w+\s*=(?!=)/.test(head)) continue; // field/property initializer, using, or assignment to a field
      add('WARN', 'csharp.httpclient-new', lineOf(t, m.index), 'new HttpClient() per call exhausts sockets; reuse one instance or IHttpClientFactory');
    }
    for (const m of rxAll(/\bnew\s+(StreamReader|StreamWriter|FileStream|BinaryReader|BinaryWriter|SqlConnection|SqliteConnection|SerialPort|SmtpClient)\s*\(/g, t)) {
      const start = t.lastIndexOf('\n', m.index) + 1;
      const head = t.slice(start, m.index);
      const shead = stmtHead(m.index);
      if (/\busing\b/.test(shead)) continue;
      if (/(this\.|_\w+\s*=|\w+\s*=\s*$)/.test(head) && /\b_\w+|this\./.test(head)) continue;
      const v = /\b(\w+)\s*=\s*$/.exec(shead);
      if (v) { // the object is disposed, returned or handed over later in the same code
        const name = v[1];
        const rest = t.slice(m.index, m.index + 6000);
        const owned = [
          '\\busing\\s*\\(\\s*' + name + '\\s*\\)',
          '\\b' + name + '\\s*\\??\\.\\s*(?:Dispose|DisposeAsync|Close)\\s*\\(',
          '\\breturn\\s+' + name + '\\b',
          '\\bnew\\s+[\\w.<>]+\\s*\\([^;]*\\b' + name + '\\b',
          '(?:\\bthis\\.\\w+|\\b_\\w+)\\s*=\\s*' + name + '\\b'
        ];
        if (owned.some((p) => new RegExp(p).test(rest))) continue;
      }
      add('WARN', 'csharp.missing-using', lineOf(t, m.index), `new ${m[1]}(...) is IDisposable; wrap in using`);
    }
    for (const m of rxAll(/\b(string)\s+(\w+)\s*=/g, t)) {
      const end = enclosingBlock(t, m.index)[1];
      const re = new RegExp(`\\b(for|foreach|while)\\s*\\([^{]*\\)\\s*\\{[^{}]*\\b${m[2]}\\s*\\+=`, 'g');
      const hit = re.exec(t.slice(m.index, end)); // only the scope of the declaration, not a same-named variable elsewhere
      if (hit) add('WARN', 'csharp.string-concat-loop', lineOf(t, m.index + hit.index), `string "${m[2]}" grows with += inside a loop; use StringBuilder`);
    }
    if (/\bclass\s+\w+[^{;]*?:\s*[^{;]*\b(?:Window|UserControl|Page|ViewModelBase|ObservableObject|BindableBase)\b|\bclass\s+\w*ViewModel\b/.test(t)) {
      for (const m of rxAll(/\bThread\.Sleep\s*\(/g, t)) add('WARN', 'csharp.thread-sleep-ui', lineOf(t, m.index), 'Thread.Sleep in UI code freezes the interface; use await Task.Delay');
    }
    if (/\bDbContext\b|_context\b|\bdb\./.test(t)) {
      for (const m of rxAll(/\b(_context|_db|db|context)\.\w+(?:\s*\.\s*(?:Where|Select|OrderBy|Include)\s*\([^;]*?\))*\s*\.\s*(ToListAsync|ToList|FirstOrDefaultAsync|FirstOrDefault|AnyAsync|CountAsync)\s*\(/g, t)) {
        const stmt = m[0];
        if (!/AsNoTracking|AsNoTrackingWithIdentityResolution|\.Select\s*\(/.test(stmt) && !/SaveChanges/.test(t.slice(m.index, m.index + 600))) add('INFO', 'csharp.ef-no-tracking', lineOf(t, m.index), 'read-only EF query without .AsNoTracking() allocates change-tracker entries');
      }
    }
  }
};

// ---------------------------------------------------------------- XAML
const HARSH = { '#ff0000': '#dc2626', '#0000ff': '#2563eb', '#00ff00': '#059669', '#ffff00': '#d97706' };
const XAML_TAG = '<(\\/?)([A-Za-z_][\\w.:-]*)((?:"[^"]*"|\'[^\']*\'|[^>"\'])*?)(\\/?)>';
const xaml = {
  id: 'xaml',
  test: (f) => /\.xaml$/i.test(f),
  run(file, text, add) {
    const t = text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
    const lines = t.split('\n');
    lines.forEach((l, i) => {
      for (const m of l.matchAll(/#(?:[fF]{2})?(f{2}0{4}|0{4}f{2}|0{2}f{2}0{2}|f{4}0{2})\b/gi)) {
        const hex = ('#' + m[1]).toLowerCase();
        if (HARSH[hex]) add('INFO', 'xaml.harsh-color', i + 1, `pure ${hex} looks harsh; use ${HARSH[hex]}`);
      }
    });
    // x:Name duplicates are a compile error, but every template/style is its own name scope
    const scopes = [new Map()];
    const scopeRe = /<(\/?)(ControlTemplate|DataTemplate|HierarchicalDataTemplate|ItemsPanelTemplate|FrameworkTemplate|Style)(?=[\s/>])([^>]*?)(\/?)>|\bx:Name\s*=\s*"([^"]+)"/g;
    let sm;
    while ((sm = scopeRe.exec(t))) {
      if (sm[2]) {
        if (sm[1]) { if (scopes.length > 1) scopes.pop(); } else if (!sm[4]) scopes.push(new Map());
        continue;
      }
      const ln = lineOf(t, sm.index);
      const names = scopes[scopes.length - 1];
      if (names.has(sm[5])) add('FAIL', 'xaml.duplicate-name', ln, `x:Name "${sm[5]}" already declared on line ${names.get(sm[5])} in the same name scope`);
      else names.set(sm[5], ln);
    }
    // virtualizing controls inside StackPanel / ScrollViewer lose virtualization, unless an element between them
    // and the panel (or the control itself) has a fixed Height/MaxHeight; a horizontal StackPanel does not matter
    const stack = [];
    const tagRe = new RegExp(XAML_TAG, 'g');
    const FIXED_H = /(?:^|\s)(?:MaxHeight\s*=|Height\s*=\s*"\s*\d)/;
    let m;
    while ((m = tagRe.exec(t))) {
      const [, closing, tag, attrs, selfClose] = m;
      if (closing) { for (let k = stack.length - 1; k >= 0; k--) if (stack[k].tag === tag) { stack.length = k; break; } continue; }
      if (/^(DataGrid|ListView|ListBox|TreeView)$/.test(tag)) {
        let si = -1;
        for (let k = stack.length - 1; k >= 0; k--) {
          const s = stack[k];
          if (s.tag === 'ScrollViewer' || (s.tag === 'StackPanel' && !/\bOrientation\s*=\s*"Horizontal"/i.test(s.attrs))) { si = k; break; }
        }
        if (si >= 0 && ![attrs, ...stack.slice(si + 1).map((s) => s.attrs)].some((a) => FIXED_H.test(a))) {
          add('WARN', 'xaml.no-virtualization', lineOf(t, m.index), `${tag} inside ${stack[si].tag} without fixed height loses UI virtualization; host it in a Grid row with Height="*"`);
        }
        if (/(?:VirtualizingStackPanel|VirtualizingPanel)\.IsVirtualizing\s*=\s*"False"|CanContentScroll\s*=\s*"False"|Enable(?:Row|Column)Virtualization\s*=\s*"False"/i.test(attrs)) add('WARN', 'xaml.virtualization-off', lineOf(t, m.index), `${tag} has virtualization disabled`);
      }
      if (!selfClose) stack.push({ tag, attrs });
    }
    // DataGrid conventions (house rule): column reorder stays on + contiguous DisplayIndex (each grid on its own)
    const checkGrid = (index, attrs, content) => {
      if (/\bCanUserReorderColumns\s*=\s*"False"/i.test(attrs)) add('WARN', 'xaml.datagrid-reorder', lineOf(t, index), 'DataGrid has CanUserReorderColumns="False" (house rule: column reorder enabled)');
      const idx = [...content.matchAll(/DisplayIndex\s*=\s*"(\d+)"/g)].map((x) => Number(x[1]));
      if (idx.length) {
        const sorted = [...idx].sort((a, b) => a - b);
        const dup = new Set(idx).size !== idx.length;
        const gap = sorted.some((v, k) => v !== k);
        if (dup || gap) add('WARN', 'xaml.displayindex', lineOf(t, index), `DataGrid DisplayIndex values [${idx.join(',')}] must be unique and contiguous 0..N-1`);
      }
    };
    const dgRe = /<(\/?)DataGrid(?![\w.:-])((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
    const dgStack = [];
    let g;
    while ((g = dgRe.exec(t))) {
      if (!g[1]) {
        if (g[3]) checkGrid(g.index, g[2], '');
        else dgStack.push({ index: g.index, attrs: g[2], from: g.index + g[0].length, nested: [] });
      } else {
        const o = dgStack.pop();
        if (!o) continue;
        let content = '';
        let pos = o.from;
        for (const [a, b] of o.nested) { content += t.slice(pos, a); pos = b; }
        content += t.slice(pos, g.index);
        if (dgStack.length) dgStack[dgStack.length - 1].nested.push([o.index, g.index + g[0].length]);
        checkGrid(o.index, o.attrs, content);
      }
    }
    for (const w of rxAll(/<(TextBox|ComboBox|Button|Border|Grid)\b[^>]*\b(?:Width|Height)\s*=\s*"(\d{3,4})"/g, t)) {
      if (Number(w[2]) >= 500) add('INFO', 'xaml.fixed-size', lineOf(t, w.index), `fixed ${w[2]}px size on <${w[1]}> breaks high-DPI/resize; prefer star sizing`);
    }
  }
};

// ---------------------------------------------------------------- Mobile (Android / iOS / Flutter)
const DANGEROUS_PERMS = ['READ_SMS', 'SEND_SMS', 'RECEIVE_SMS', 'READ_CONTACTS', 'WRITE_CONTACTS', 'RECORD_AUDIO', 'ACCESS_FINE_LOCATION', 'ACCESS_BACKGROUND_LOCATION', 'CAMERA', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'MANAGE_EXTERNAL_STORAGE', 'SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES', 'READ_CALL_LOG', 'READ_PHONE_STATE'];

/** Module that owns a manifest: library or app (nearest build.gradle) and its literal targetSdk (nearest build/variables.gradle), or null. */
function moduleOf(manifest) {
  let dir = path.dirname(manifest);
  let isLib = null;
  let sdk = null;
  for (let k = 0; k < 5 && (isLib === null || sdk === null); k++) {
    for (const f of ['build.gradle', 'build.gradle.kts', 'variables.gradle']) {
      const p = path.join(dir, f);
      if (!fs.existsSync(p)) continue;
      const s = fs.readFileSync(p, 'utf8');
      if (f !== 'variables.gradle' && isLib === null) isLib = /com\.android\.library|\bandroid\.library\b/.test(s);
      const m = /\btargetSdk(?:Version)?\s*(?:=|:)?\s*(\d+)/.exec(s);
      if (m && sdk === null) sdk = Number(m[1]);
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return { isLib: Boolean(isLib), targetSdk: sdk };
}

const mobile = {
  id: 'mobile',
  test: (f) => /(AndroidManifest\.xml|(build|variables)\.gradle(\.kts)?|\.kt|Info\.plist|\.swift|pubspec\.yaml|\.dart)$/i.test(f),
  run(file, raw, add) {
    const base = path.basename(file);
    if (/AndroidManifest\.xml$/i.test(file)) {
      if (/[\\/]src[\\/](debug|androidTest|test)[\\/]/i.test(file)) return; // debug/test source sets are meant to be debuggable and cleartext
      const t = raw.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
      if (/android:debuggable\s*=\s*"true"/.test(t)) add('FAIL', 'mobile.debuggable', lineOf(t, t.search(/android:debuggable/)), 'android:debuggable="true" in the manifest ships a debuggable app');
      const app = /<application\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/.exec(t);
      const appAttrs = app ? app[1].replace(/\/\s*$/, '') : '';
      const hasRules = /android:(dataExtractionRules|fullBackupContent)\s*=/.test(t);
      if (/android:allowBackup\s*=\s*"true"/.test(t)) {
        if (!hasRules) add('WARN', 'mobile.allow-backup', lineOf(t, t.search(/android:allowBackup/)), 'allowBackup="true" lets adb/cloud backups extract app data; add android:dataExtractionRules');
      } else if (app && /\S/.test(appAttrs) && !/android:allowBackup\s*=/.test(appAttrs) && !hasRules && (() => { const mod = moduleOf(file); return !mod.isLib && mod.targetSdk >= 31; })()) {
        add('WARN', 'mobile.allow-backup', lineOf(t, app.index), 'allowBackup is not set (defaults to true) and there is no android:dataExtractionRules; app data can be backed up');
      }
      if (/usesCleartextTraffic\s*=\s*"true"/.test(t) && !/android:networkSecurityConfig\s*=/.test(t)) add('WARN', 'mobile.cleartext', lineOf(t, t.search(/usesCleartextTraffic/)), 'cleartext HTTP traffic is allowed; use HTTPS or a network security config');
      for (const m of rxAll(/<uses-permission[^>]*android:name\s*=\s*"android\.permission\.(\w+)"/g, t)) {
        if (DANGEROUS_PERMS.includes(m[1])) add('INFO', 'mobile.dangerous-permission', lineOf(t, m.index), `dangerous permission ${m[1]}: request at runtime with rationale`);
      }
      for (const m of rxAll(/<(activity|service|receiver|provider)(?![\w-])((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g, t)) {
        if (!/android:exported\s*=\s*"true"/.test(m[2]) || /android:permission\s*=/.test(m[2])) continue;
        const close = m[3] ? -1 : t.indexOf(`</${m[1]}>`, m.index + m[0].length);
        const body = close === -1 ? '' : t.slice(m.index + m[0].length, close);
        if (/android\.intent\.action\.MAIN/.test(body) && /android\.intent\.category\.(?:LEANBACK_)?LAUNCHER/.test(body)) continue; // the launcher entry must be exported
        const actions = [...body.matchAll(/<action\b[^>]*android:name\s*=\s*"([^"]+)"/g)].map((x) => x[1]);
        if (m[1] === 'activity' && actions.length && actions.every((a) => a === 'android.intent.action.VIEW') && /android\.intent\.category\.BROWSABLE/.test(body)) {
          add('INFO', 'mobile.exported', lineOf(t, m.index), 'exported deep-link activity (VIEW + BROWSABLE) is public by design; validate the incoming URI and extras');
        } else add('WARN', 'mobile.exported', lineOf(t, m.index), `exported ${m[1]} without android:permission can be started by any app`);
      }
      return;
    }
    if (/(build|variables)\.gradle(\.kts)?$/i.test(base)) {
      const t = blank(raw, { strings: false });
      const isLib = /com\.android\.library|\bandroid\.library\b/.test(t);
      for (const m of rxAll(/["']([\w.\-]+:[\w.\-]+:[^"']*(?:\+|latest\.(?:release|integration)))["']/g, t)) add('WARN', 'mobile.dynamic-version', lineOf(t, m.index), `dynamic dependency version "${m[1]}" makes builds non-reproducible`);
      for (const m of rxAll(/(storePassword|keyPassword)\s*(=)?\s*["'][^"']+["']/g, t)) add('FAIL', 'mobile.signing-secret', lineOf(t, m.index), `${m[1]} hard-coded in Gradle; read it from local.properties or the environment`);
      if (!isLib) {
        for (const m of rxAll(/\b(targetSdk(?:Version)?)\s*(=)?\s*(\d+)/g, t)) {
          const v = Number(m[3]);
          if (v < 35) add('WARN', 'mobile.old-target-sdk', lineOf(t, m.index), `${m[1]} ${v} is below 35: the app is unavailable to new users on newer Android; new apps and updates must target 36 (Google Play, since 2026-08-31)`);
          else if (v < 36) add('WARN', 'mobile.old-target-sdk', lineOf(t, m.index), `${m[1]} ${v}: Google Play requires 36 for new apps and updates since 2026-08-31 (extension to 2026-11-01); 35 only keeps an existing app available`);
        }
        for (const rm of rxAll(/(?:\brelease|\b(?:getByName|named|create|maybeCreate)\s*\(\s*["']release["']\s*\))\s*\{/g, t)) {
          const open = rm.index + rm[0].length - 1;
          const body = t.slice(open, matchBrace(t, open));
          const mm = /\b(?:is)?[mM]inifyEnabled\s*(?:=\s*)?false\b/.exec(body);
          if (mm) add('INFO', 'mobile.no-minify', lineOf(t, open + mm.index), 'release build has minifyEnabled false (no R8 shrinking/obfuscation)');
          const sg = /\bsigningConfig\s*(?:=\s*)?signingConfigs(?:\.debug\b|\.getByName\s*\(\s*["']debug["']\s*\)|\[\s*["']debug["']\s*\])/.exec(body);
          if (sg) add('WARN', 'mobile.release-debug-signing', lineOf(t, open + sg.index), 'release build is signed with the debug key; Google Play rejects it and the key is public');
        }
      }
      if (/jcenter\s*\(\s*\)/.test(t)) add('WARN', 'mobile.jcenter', lineOf(t, t.search(/jcenter/)), 'jcenter() is deprecated and read-only');
      return;
    }
    if (/\.kt$/i.test(file)) {
      const t = blank(raw, { raw: true });
      for (const m of rxAll(/\bGlobalScope\s*\.\s*(launch|async)\b/g, t)) add('WARN', 'mobile.globalscope', lineOf(t, m.index), 'GlobalScope coroutines outlive their owner; use viewModelScope/lifecycleScope');
      for (const m of rxAll(/\blaunchWhen(Started|Resumed|Created)\b/g, t)) add('WARN', 'mobile.launchwhen', lineOf(t, m.index), 'launchWhen* keeps upstream flows active in the background; use repeatOnLifecycle');
      for (const m of rxAll(/\brunBlocking\s*[({]/g, t)) add('WARN', 'mobile.runblocking', lineOf(t, m.index), 'runBlocking blocks the calling (main) thread');
      for (const cm of rxAll(/\bcompanion\s+object(?:\s+\w+)?\s*\{/g, t)) {
        const open = cm.index + cm[0].length - 1;
        const body = t.slice(open, matchBrace(t, open));
        for (const d of rxAll(/\b(?:val|var)\s+\w+\s*:\s*(?:[\w.]+\.)?(Context|Activity|View|Fragment)\b/g, body)) add('WARN', 'mobile.static-context', lineOf(t, open + d.index), `${d[1]} reference in a companion object leaks the Activity`);
      }
      if (/@Composable/.test(t)) {
        const bodies = []; // bodies of @Composable functions
        for (const cm of rxAll(/@Composable\b(?:\s*@\w+(?:\([^)]*\))?)*\s*(?:(?:public|private|internal|protected|inline|open|override|operator|suspend|tailrec|external|actual|expect)\s+)*fun\b/g, t)) {
          const p = t.indexOf('(', cm.index + cm[0].length);
          if (p === -1) continue;
          const close = matchParen(t, p);
          const bm = /^[^{=;]*([{=])/.exec(t.slice(close + 1));
          if (bm && bm[1] === '{') { const open = close + 1 + bm[0].length - 1; bodies.push([open, matchBrace(t, open)]); }
        }
        const remembered = rxAll(/\b(?:remember|rememberSaveable|derivedStateOf|produceState)\s*(?:\([^)]*\))?\s*\{/g, t).map((r) => { const open = r.index + r[0].length - 1; return [open, matchBrace(t, open)]; });
        const within = (ranges, p) => ranges.some(([a, b]) => p > a && p < b);
        for (const m of rxAll(/\bmutableStateOf\s*\(/g, t)) {
          const ls = t.lastIndexOf('\n', m.index) + 1;
          const ln = t.slice(ls, t.indexOf('\n', m.index) === -1 ? t.length : t.indexOf('\n', m.index));
          if (!within(bodies, m.index) || within(remembered, m.index)) continue;
          if (!/remember|rememberSaveable|MutableStateFlow|\bclass\b/.test(ln) && /^\s{4,}/.test(ln)) add('WARN', 'mobile.compose-no-remember', lineOf(t, m.index), 'mutableStateOf inside a composable without remember resets on every recomposition');
        }
        for (const m of rxAll(/\bLazy(Column|Row|VerticalGrid)\b[\s\S]{0,300}?\bitems\s*\(([^)]*)\)/g, t)) if (!/key\s*=/.test(m[2])) add('INFO', 'mobile.compose-items-key', lineOf(t, m.index), 'LazyColumn items() without key= loses item state on reorder');
      }
      return;
    }
    if (/Info\.plist$/i.test(file)) {
      if (/NSAllowsArbitraryLoads<\/key>\s*<true\s*\/>/.test(raw)) add('WARN', 'mobile.ats-off', lineOf(raw, raw.search(/NSAllowsArbitraryLoads/)), 'App Transport Security is disabled globally (NSAllowsArbitraryLoads)');
      return;
    }
    if (/\.swift$/i.test(file)) {
      const t = blank(raw, { raw: true });
      for (const m of rxAll(/\btry!/g, t)) add('WARN', 'mobile.swift-try-bang', lineOf(t, m.index), 'try! crashes on error; handle with do/catch');
      for (const m of rxAll(/DispatchQueue\.main\.sync\b/g, t)) add('WARN', 'mobile.swift-main-sync', lineOf(t, m.index), 'DispatchQueue.main.sync deadlocks when called on the main thread');
      for (const m of rxAll(/\bas!\s/g, t)) add('INFO', 'mobile.swift-force-cast', lineOf(t, m.index), 'forced cast as! crashes on type mismatch');
      return;
    }
    if (/\.dart$/i.test(file)) {
      const t = blank(raw, { raw: true });
      for (const m of rxAll(/await\b[^;]*;\s*\n\s*setState\s*\(/g, t)) add('WARN', 'mobile.flutter-setstate-await', lineOf(t, m.index), 'setState after await without a mounted check can throw on a disposed widget');
    }
  }
};

// ---------------------------------------------------------------- SQL migrations
/** PostgreSQL-looking SQL (squawk and CREATE INDEX CONCURRENTLY apply only there). */
const isPostgresSql = (raw, file) => /postgres|\bpg_|\bpg\b|CONCURRENTLY|SERIAL\b|::\w+/i.test(raw) || /postgres|pgsql/i.test(file || '');
/** Name of the migration function (up/down/Up/Down/upgrade/downgrade...) that encloses idx, or null. */
function migrationFnAt(raw, idx) {
  const re = /\b(?:function|def|void|Task(?:<[^>]*>)?|async)\s+(\w+)\s*\(|\b(up|down|upgrade|downgrade|rollback|revert)\s*(?:[:=]\s*(?:async\s*)?(?:function\b|\()|\()|\bexports\.(up|down)\b/g;
  let name = null;
  let m;
  while ((m = re.exec(raw)) && m.index < idx) name = m[1] || m[2] || m[3];
  return name;
}
const CODE_LANGS = { '.php': { line: ['//'], hash: 'php', multiline: true, heredoc: true, phpTags: true }, '.cs': { verbatim: true, raw: true, preproc: true }, '.py': { line: ['#'], raw: true, block: false }, '.js': {}, '.ts': {} };

const sql = {
  id: 'sql',
  test: (f) => /\.sql$/i.test(f) || /[\\/]migrations?[\\/]/i.test(f) && /\.(php|cs|py|js|ts|sql)$/i.test(f),
  run(file, raw, add) {
    const isDownFile = /(^|[._-])(down|rollback|revert)([._-]|\.)/i.test(path.basename(file));
    const isSqlFile = /\.sql$/i.test(file);
    let pg = isPostgresSql(raw, file);

    /** Splits SQL text into statements and applies the rules; baseLine = line of text[0]. */
    const analyse = (src, baseLine, isDown, partial) => {
      const tsql = /\[dbo\]|^\s*GO\s*$|\bNVARCHAR\b|\bNOCOUNT\b|@@\w+/im.test(src);
      const unticked = src.replace(/`([^`\n]*)`/g, (m) => ' ' + m.slice(1, -1) + ' '); // MySQL identifiers keep their length
      const blanked = blank(unticked, { line: ['--'], hash: 'sql', multiline: true, backslash: !tsql });
      const t = blanked.replace(/^[ \t]*GO\b[ \t]*\d*[ \t]*$/gim, (g) => ';' + ' '.repeat(g.length - 1)); // T-SQL batch separator
      const stmts = [];
      let start = 0;
      for (let i = 0; i < t.length; i++) if (t[i] === ';') { stmts.push([start, t.slice(start, i)]); start = i + 1; }
      stmts.push([start, t.slice(start)]);
      for (const [pos, s] of stmts) {
        const stmt = s.replace(/\s+/g, ' ').trim();
        if (!stmt) continue;
        const ln = baseLine + lineOf(t, pos + s.search(/\S/)) - 1;
        const filtered = /\bWHERE\b/i.test(stmt) || /\bUSING\b/i.test(stmt) || /\bJOIN\b/i.test(stmt);
        if (/^(UPDATE|DELETE)\b/i.test(stmt) && !filtered && !partial) add('FAIL', 'sql.no-where', ln, `${stmt.split(' ')[0].toUpperCase()} without WHERE modifies every row`);
        if (!isDown && /^(DROP\s+(TABLE|DATABASE|SCHEMA|COLUMN)|TRUNCATE\b|ALTER\s+TABLE\s+\S+\s+DROP\s+COLUMN)/i.test(stmt)) add('WARN', 'sql.destructive', ln, 'destructive statement; confirm backup and a Down migration');
        const am = /^ALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?\S+\s+(.*)$/i.exec(stmt);
        if (am && splitTop(am[1]).some((cl) => {
          const c = cl.trim();
          return /^ADD\s+(?:COLUMN\s+)?(?!CONSTRAINT\b|INDEX\b|KEY\b|PRIMARY\b|FOREIGN\b|UNIQUE\b|CHECK\b|FULLTEXT\b|SPATIAL\b)\S+\s+\S/i.test(c) && /(?<!\bIS\s)\bNOT\s+NULL\b/i.test(c) && !/\bDEFAULT\b/i.test(c) && !/\b(AUTO_INCREMENT|SERIAL|BIGSERIAL|GENERATED|IDENTITY)\b/i.test(c);
        })) add('WARN', 'sql.add-notnull-no-default', ln, 'ADD COLUMN NOT NULL without DEFAULT fails on a non-empty table in PostgreSQL/SQL Server (MySQL fills an implicit default); add a DEFAULT');
        if (/ALTER\s+TABLE\s+\S+\s+(?:ALTER\s+COLUMN\s+\S+\s+(?:(?:SET\s+DATA\s+)?TYPE\b|(?!SET\b|DROP\b|ADD\b|RESTART\b|RESET\b)[A-Za-z]\w*)|MODIFY(?:\s+COLUMN)?\b)/i.test(stmt)) add('WARN', 'sql.rewrite-table', ln, 'column type change may rewrite the table (engine and type dependent) and hold a lock on large tables');
        if (pg && /^CREATE\s+(UNIQUE\s+)?INDEX\b/i.test(stmt) && !/\bCONCURRENTLY\b/i.test(stmt)) add('WARN', 'sql.index-lock', ln, 'CREATE INDEX without CONCURRENTLY blocks writes on PostgreSQL');
        if (rxAll(/\bSELECT\s+\*/gi, stmt).some((sm) => !/\bEXISTS\s*\(\s*$/i.test(stmt.slice(0, sm.index)))) add('WARN', 'sql.select-star', ln, 'SELECT * is banned in production queries; list the columns');
        if (/\b(CHARSET|CHARACTER\s+SET)\s*=?\s*(latin1|utf8mb3|utf8)\b(?!mb4)/i.test(stmt) || /\bCOLLATE\s*=?\s*(utf8_\w+|latin1_\w+)\b/i.test(stmt)) add('WARN', 'sql.charset', ln, 'use utf8mb4 with utf8mb4_turkish_ci for Turkish data');
      }
    };

    if (isSqlFile) { analyse(raw, 1, isDownFile, false); return; }
    // PHP / C# / Python / JS / TS migrations: the SQL lives inside string literals (blank() would erase it)
    const opts = CODE_LANGS[path.extname(file).toLowerCase()];
    if (!opts) return;
    const lits = [];
    blank(raw, { ...opts, onString: (s, b, e) => lits.push([s, b, e]) });
    const sqls = lits.filter(([, b, e]) => /^\s*(UPDATE|DELETE|ALTER|DROP|TRUNCATE|CREATE|SELECT|INSERT)\b/i.test(raw.slice(b, e)));
    if (!sqls.length) return;
    pg = isPostgresSql(sqls.map(([, b, e]) => raw.slice(b, e)).join('\n'), file);
    for (const [s, b, e] of sqls) {
      const body = raw.slice(b, e);
      const partial = /\$\{|\{\$|\$[A-Za-z_]|\{\w+\}|%s|\+\s*$/.test(body) || /^\s*(?:\.(?!\d)|\+)/.test(raw.slice(e + 1, e + 12)); // statement assembled by concatenation/interpolation
      analyse(body, lineOf(raw, b), isDownFile || /^(down|rollback|revert|downgrade)$/i.test(migrationFnAt(raw, s) || ''), partial);
    }
  }
};

// ---------------------------------------------------------------- PHP house rules (complements scan.js)
const php = {
  id: 'php',
  test: (f) => /\.php$/i.test(f) && !/\.(phtml|blade\.php)$/i.test(f),
  run(file, raw, add) {
    const head = (raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw).slice(0, 400);
    const isTemplate = /<(html|!doctype|div|body)\b/i.test(raw.slice(0, 600)) && !/^<\?php\s*\n?\s*declare/.test(head);
    const t = blank(raw, { line: ['//'], hash: 'php', multiline: true, heredoc: true, phpTags: true });
    if (!isTemplate && /^<\?php/.test(head) && !/declare\s*\(\s*strict_types\s*=\s*1\s*\)/.test(head) && raw.length > 120) add('WARN', 'php.strict-types', 1, 'declare(strict_types=1); must follow <?php on line 1');
    // implicit nullable: Type $x = null (functions, methods, closures, arrow fns, promoted constructor properties, union types)
    for (const fm of rxAll(/(?<![$\w>:])(?:function|fn)\b\s*&?\s*\w*\s*\(/g, t)) {
      const open = fm.index + fm[0].length - 1;
      const close = matchParen(t, open);
      const params = t.slice(open + 1, close);
      for (const [off, p] of splitTopPos(params)) {
        const ps = p.replace(/#\[(?:[^\[\]]|\[[^\]]*\])*\]\s*/g, '');
        const pm = /^\s*(?:(?:public|protected|private|readonly|final)\s+)*([A-Za-z_\\(][\w\\|&()\s]*?)\s*(?:&\s*)?(?:\.\.\.)?\s*\$\w+\s*=\s*null\b/i.exec(ps);
        if (!pm) continue;
        if (pm[1].split('|').some((x) => /^\s*\(?\s*(mixed|null)\s*\)?\s*$/i.test(x))) continue;
        add('WARN', 'php.implicit-nullable', lineOf(t, open + 1 + off + (p.length - p.trimStart().length)), `implicit nullable parameter "${p.trim().replace(/\s+/g, ' ')}" is deprecated in PHP 8.4; use ?Type`);
      }
    }
    for (const m of rxAll(/header\s*\(\s*(['"])Content-Type:\s*application\/json(?=[\s;'"])(?![^'"]*charset)[^'"]*\1/gi, raw)) add('WARN', 'php.json-charset', lineOf(raw, m.index), 'JSON Content-Type without charset=utf-8');
    for (const m of rxAll(/\bjson_encode\s*\(([^;]*?)\)\s*;/g, t)) if (!/JSON_UNESCAPED_UNICODE/.test(m[1]) && /echo|return|print/.test(t.slice(Math.max(0, m.index - 20), m.index))) add('INFO', 'php.json-unicode', lineOf(t, m.index), 'json_encode without JSON_UNESCAPED_UNICODE escapes Turkish letters');
    for (const m of rxAll(/new\s+PDO\s*\(\s*(['"])([^'"]+)\1/g, raw)) if (/^mysql:/i.test(m[2]) && !/charset=utf8mb4/i.test(m[2])) add('WARN', 'php.pdo-charset', lineOf(raw, m.index), 'MySQL PDO DSN without charset=utf8mb4');
    for (const m of rxAll(/\b(strtoupper|strtolower|ucfirst|ucwords)\s*\(/g, t)) add('INFO', 'php.turkish-case', lineOf(t, m.index), `${m[1]}() corrupts Turkish i/İ/ı/I; use mb_convert_case(..., "UTF-8")`);
    if (/\?>\s*$/.test(raw) && !/<\/?(html|div|body|p|span|script)\b/i.test(raw.slice(-300)) && !isTemplate) add('WARN', 'php.closing-tag', lineOf(raw, raw.lastIndexOf('?>')), 'trailing ?> can leak whitespace and break headers; remove it');
  }
};

const { rust } = require('./rust_audit');
const AUDITS = [csharp, xaml, mobile, sql, php, rust];
module.exports = { AUDITS, blank, lineOf, isPostgresSql };
