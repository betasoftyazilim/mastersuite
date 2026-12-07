/**
 * Filesystem tools: fs_read, fs_write, fs_edit, fs_glob, fs_grep, fs_list.
 * Writes are UTF-8; a BOM is removed only for source types where it is a defect (PHP, JSON, JS, HTML, CSS, SQL, YAML, TXT, MD,
 * .htaccess, .env ...) and kept elsewhere (.ps1, .csv, .reg, .bat, .cs ...). JSON / JS / PHP files are syntax-checked after writing.
 * Files that are not valid UTF-8 (Windows-1254 legacy PHP) are never rewritten by fs_edit; UTF-16 BOM files round-trip.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const enc = require('../lib/encoding');
const { text, fail, image, truncate, resolvePath, stripBom, isBomStrict } = require('./common');

const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const SKIP_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '__pycache__']);
const WELL_KNOWN_DOT = /^\.(htaccess|htpasswd|env(\..+)?|gitignore|gitattributes|editorconfig)$/i;
const MAX_READ_CHARS = 30000; // fs_read body cap (Claude Code itself spills results above 50k characters)
const MAX_READ_LINES = 2000;
const MAX_GLOB = 500;
const PHP_CANDIDATES = [
  'C:\\Prolocal\\bin\\php\\php-8.3.18-nts-Win32-vs16-x64\\php.exe',
  'C:\\Prolocal\\bin\\php\\php-8.4.5-nts-Win32-vs17-x64\\php.exe',
  'php'
];

function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

function rel(base, p) {
  return path.relative(base, p).replace(/\\/g, '/') || '.';
}

/** Decodes a file buffer. kind: utf8 | cp1254 (invalid UTF-8, assumed Windows-1254) | utf16le | utf16be | binary. text has no BOM. */
function decodeFile(buf) {
  const bom = enc.detectBom(buf);
  if (bom === 'utf16le' || bom === 'utf16be') {
    try { return { kind: bom, bom: true, text: new TextDecoder(bom === 'utf16le' ? 'utf-16le' : 'utf-16be', { fatal: true }).decode(buf) }; } catch { return { kind: 'binary' }; }
  }
  if ((bom && bom !== 'utf8') || isBinary(buf)) return { kind: 'binary' }; // UTF-32 or NUL bytes
  const body = bom === 'utf8' ? buf.subarray(3) : buf;
  if (enc.isValidUtf8(body)) return { kind: 'utf8', bom: bom === 'utf8', text: body.toString('utf8') };
  return { kind: 'cp1254', bom: false, text: enc.decodeWindows1254(body) };
}

/** Inverse of decodeFile for the kinds fs_edit may rewrite. */
function encodeFile(str, info, abs) {
  if (info.kind === 'utf16le') return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(str, 'utf16le')]);
  if (info.kind === 'utf16be') { const b = Buffer.from(str, 'utf16le'); b.swap16(); return Buffer.concat([Buffer.from([0xfe, 0xff]), b]); }
  const body = Buffer.from(stripBom(str), 'utf8');
  return info.bom && !isBomStrict(abs) ? Buffer.concat([enc.UTF8_BOM, body]) : body;
}

/** Removes // and block comments and trailing commas (tsconfig-style JSONC) without touching strings. */
function jsoncToJson(src) {
  const n = src.length;
  let out = '';
  for (let i = 0; i < n;) {
    const c = src[i];
    if (c === '"') { let j = i + 1; while (j < n && src[j] !== '"') j += src[j] === '\\' ? 2 : 1; out += src.slice(i, j + 1); i = j + 1; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    out += c; i++;
  }
  let res = '';
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    if (c === '"') { let j = i + 1; while (j < out.length && out[j] !== '"') j += out[j] === '\\' ? 2 : 1; res += out.slice(i, j + 1); i = j; continue; }
    if (c === ',') { let j = i + 1; while (j < out.length && /\s/.test(out[j])) j++; if (out[j] === '}' || out[j] === ']') continue; }
    res += c;
  }
  return res;
}

function isJsonc(abs) {
  const base = path.basename(abs).toLowerCase();
  return /^(tsconfig|jsconfig)[^/\\]*\.json$/.test(base) || base.startsWith('.eslintrc') || /[\\/]\.vscode[\\/]/.test(abs);
}

/** Syntax check after a write. Returns a one-line verdict (never throws). */
function verifyFile(abs) {
  const ext = path.extname(abs).toLowerCase();
  try {
    if (ext === '.json') {
      const src = stripBom(fs.readFileSync(abs, 'utf8'));
      const jsonc = isJsonc(abs);
      JSON.parse(jsonc ? jsoncToJson(src) : src);
      return jsonc ? 'Doğrulama: JSONC geçerli.' : 'Doğrulama: JSON geçerli.';
    }
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe', timeout: 20000 });
      return 'Doğrulama: node --check geçti.';
    }
    if (ext === '.php') {
      for (const php of PHP_CANDIDATES) {
        if (php !== 'php' && !fs.existsSync(php)) continue;
        try {
          const out = execFileSync(php, ['-l', abs], { stdio: 'pipe', timeout: 20000, encoding: 'utf8' });
          return 'Doğrulama: ' + out.trim().split(/\r?\n/)[0];
        } catch (err) {
          if (err.code === 'ENOENT') continue;
          return 'UYARI php -l: ' + String(err.stdout || err.stderr || err.message).trim().split(/\r?\n/)[0];
        }
      }
      return 'Doğrulama atlandı: php bulunamadı.';
    }
  } catch (err) {
    return 'UYARI doğrulama başarısız: ' + String(err.stderr || err.message).trim().split(/\r?\n/).slice(0, 3).join(' | ');
  }
  return '';
}

/** UTF-8 write. A leading U+FEFF in content is honoured only for file types where a BOM is legitimate. */
function writeUtf8(abs, content) {
  const wantsBom = content.charCodeAt(0) === 0xfeff;
  const body = Buffer.from(stripBom(content), 'utf8');
  fs.writeFileSync(abs, wantsBom && !isBomStrict(abs) ? Buffer.concat([enc.UTF8_BOM, body]) : body);
}

/** Translate a glob (supports **, *, ?, {a,b}, [abc]) to a RegExp over forward-slash relative paths. */
function globToRegExp(pattern) {
  let p = pattern.replace(/\\/g, '/');
  if (!p.includes('/')) p = '**/' + p; // bare pattern like "*.php" matches at any depth
  let re = '';
  let braceDepth = 0;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*') {
      if (p[i + 1] === '*') {
        if (p[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') { re += '(?:'; braceDepth++; }
    else if (c === '}' && braceDepth > 0) { re += ')'; braceDepth--; }
    else if (c === ',' && braceDepth > 0) re += '|';
    else if (c === '[') { const j = p.indexOf(']', i); if (j > i) { re += p.slice(i, j + 1); i = j; } else re += '\\['; }
    else re += c.replace(/[.+^$()|\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$', process.platform === 'win32' ? 'i' : '');
}

/** A glob whose last segment starts with a literal dot (".htaccess", ".eslintrc*") asks for dot-files explicitly. */
function explicitDot(glob) {
  return typeof glob === 'string' && glob.replace(/\\/g, '/').split('/').pop().startsWith('.');
}

/** Dot-dirs and dot-files are skipped unless includeHidden; well-known config dot-files (.htaccess, .env*, .gitignore ...) and explicit dot globs (hiddenFiles) always pass. */
function walkFiles(base, onFile, { includeHidden = false, hiddenFiles = false, limit = 200000 } = {}) {
  let count = 0;
  (function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (count >= limit) return;
      if (!includeHidden && e.name.startsWith('.') && e.name !== '.claude' && (e.isDirectory() || !(hiddenFiles || WELL_KNOWN_DOT.test(e.name)))) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); }
      else if (e.isFile()) { count++; onFile(full); }
    }
  })(base);
}

const tools = [
  {
    name: 'fs_read',
    description: 'Read a file with line numbers (offset/limit) or an image; warns on BOM / non-UTF-8.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute or cwd-relative file path' },
        offset: { type: 'number', description: '1-based first line (default 1)' },
        limit: { type: 'number', description: 'Max lines (default 300)' }
      },
      required: ['path']
    },
    handler({ path: p, offset = 1, limit = 300 }) {
      const abs = resolvePath(p);
      const st = fs.statSync(abs);
      if (st.isDirectory()) return fail(`Bu bir dizin, fs_list kullanın: ${abs}`);
      const ext = path.extname(abs).toLowerCase();
      if (IMAGE_TYPES[ext]) {
        if (st.size > 10 * 1024 * 1024) return fail('Görsel 10 MB sınırını aşıyor.');
        return { content: [image(fs.readFileSync(abs), IMAGE_TYPES[ext])] };
      }
      if (st.size > 20 * 1024 * 1024) return fail('Dosya 20 MB sınırını aşıyor; fs_grep veya shell_run kullanın.');
      const buf = fs.readFileSync(abs);
      const info = decodeFile(buf);
      if (info.kind === 'binary') return fail(`İkili dosya, metin olarak okunamaz: ${abs} (${st.size} bayt)`);
      const raw = info.text;
      const lines = raw.split(/\r?\n/);
      const start = Math.max(1, Math.floor(offset));
      const maxLines = Math.min(MAX_READ_LINES, Math.max(1, Math.floor(limit)));
      const rows = [];
      let used = 0;
      let end = start - 1;
      for (let n = start; n <= lines.length && rows.length < maxLines; n++) {
        const l = lines[n - 1];
        const row = `${String(n).padStart(6)}\t${l.length > 2000 ? l.slice(0, 2000) + '…' : l}`;
        if (rows.length && used + row.length + 1 > MAX_READ_CHARS) break;
        rows.push(row);
        used += row.length + 1;
        end = n;
      }
      const flags = [raw.includes('\r\n') ? 'CRLF' : 'LF'];
      if (info.kind === 'utf16le' || info.kind === 'utf16be') flags.push(`${info.kind === 'utf16le' ? 'UTF-16LE' : 'UTF-16BE'} (BOM)`);
      else if (info.kind === 'cp1254') flags.push('UYARI: UTF-8 değil (Windows-1254/ISO-8859-9 varsayıldı; fs_edit reddeder, bom_fix mojibake:true ile dönüştürün)');
      else flags.push(info.bom ? 'UYARI: UTF-8 BOM var' : 'BOM yok');
      const more = end < lines.length;
      return text(`${abs} — ${lines.length} satır, ${flags.join(', ')}${more || start > 1 ? `, ${start}-${end} gösteriliyor` : ''}\n${rows.join('\n')}${more ? `\n[devam: offset=${end + 1}]` : ''}`);
    }
  },
  {
    name: 'fs_write',
    description: 'Write a file as UTF-8 (BOM-free for source types); checks .json/.js/.php syntax.',
    annotations: { destructiveHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute or cwd-relative file path' },
        content: { type: 'string', description: 'Full file content' },
        verify: { type: 'boolean', description: 'Syntax-check json/js/php (default true)' }
      },
      required: ['path', 'content']
    },
    handler({ path: p, content, verify = true }) {
      const abs = resolvePath(p);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      const existed = fs.existsSync(abs);
      writeUtf8(abs, String(content));
      const head = fs.readFileSync(abs).subarray(0, 3);
      const bom = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf;
      const verdict = verify ? verifyFile(abs) : '';
      return text(`${existed ? 'Üzerine yazıldı' : 'Oluşturuldu'}: ${abs} (${fs.statSync(abs).size} bayt, UTF-8 ${bom ? (isBomStrict(abs) ? 'BOM VAR!' : "BOM'lu (bu dosya türünde korunur)") : "BOM'suz"})${verdict ? '\n' + verdict : ''}`);
    }
  },
  {
    name: 'fs_edit',
    description: 'Exact string replacement (unique unless replace_all); refuses non-UTF-8 files.',
    annotations: { destructiveHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File to edit' },
        old_string: { type: 'string', description: 'Exact text to replace' },
        new_string: { type: 'string', description: 'Replacement text' },
        replace_all: { type: 'boolean', description: 'Replace every occurrence (default false)' },
        verify: { type: 'boolean', description: 'Syntax-check json/js/php (default true)' }
      },
      required: ['path', 'old_string', 'new_string']
    },
    handler({ path: p, old_string: oldStr, new_string: newStr, replace_all: all = false, verify = true }) {
      const abs = resolvePath(p);
      if (oldStr === newStr) return fail('old_string ve new_string aynı.');
      if (oldStr === '') return fail('old_string boş olamaz (yeni dosya için fs_write kullanın).');
      const info = decodeFile(fs.readFileSync(abs));
      if (info.kind === 'binary') return fail(`İkili dosya düzenlenemez: ${abs}`);
      if (info.kind === 'cp1254') {
        return fail(`Dosya geçerli UTF-8 değil (Windows-1254/ISO-8859-9 olabilir); düzenleme Türkçe baytları kalıcı bozar, hiçbir şey yazılmadı. Önce dönüştürün: bom_fix {path, mojibake:true} veya node tools/bom.js --fix --mojibake "${abs}"`);
      }
      let s = info.text;
      let from = oldStr;
      let to = newStr;
      if (!s.includes(from) && s.includes('\r\n')) {
        from = from.replace(/\r?\n/g, '\r\n');
        to = to.replace(/\r?\n/g, '\r\n');
      }
      const count = s.split(from).length - 1;
      if (count === 0) return fail('old_string dosyada bulunamadı (boşluk/girinti ve satır sonlarını kontrol edin).');
      if (count > 1 && !all) return fail(`old_string ${count} kez geçiyor; daha fazla bağlam ekleyin veya replace_all:true verin.`);
      s = all ? s.split(from).join(to) : s.replace(from, () => to);
      fs.writeFileSync(abs, encodeFile(s, info, abs));
      const verdict = verify && info.kind === 'utf8' ? verifyFile(abs) : '';
      return text(`Düzenlendi: ${abs} (${all ? count : 1} değişiklik)${verdict ? '\n' + verdict : ''}`);
    }
  },
  {
    name: 'fs_glob',
    description: 'Find files by glob, newest first; skips node_modules/.git and dot-dirs unless include_hidden.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Glob such as "**/*.php" or "*.md"' },
        path: { type: 'string', description: 'Base directory (default cwd)' },
        limit: { type: 'number', description: 'Max results (default 200, max 500)' },
        include_hidden: { type: 'boolean', description: 'Include dot-dirs (default false)' }
      },
      required: ['pattern']
    },
    handler({ pattern, path: p = '.', limit = 200, include_hidden: includeHidden = false }) {
      const base = resolvePath(p);
      const re = globToRegExp(pattern);
      const hits = [];
      walkFiles(base, (f) => {
        if (re.test(rel(base, f))) { try { hits.push({ f, t: fs.statSync(f).mtimeMs }); } catch { /* vanished */ } }
      }, { includeHidden, hiddenFiles: explicitDot(pattern) });
      hits.sort((a, b) => b.t - a.t);
      const shown = hits.slice(0, Math.min(MAX_GLOB, Math.max(1, Math.floor(limit))));
      if (!shown.length) return text('Eşleşme yok.');
      return text(`${hits.length} dosya${hits.length > shown.length ? ` (ilk ${shown.length})` : ''} — kök: ${base}\n` + shown.map((h) => rel(base, h.f)).join('\n'));
    }
  },
  {
    name: 'fs_grep',
    description: 'JS-regex search; modes content, files, count. Skips binaries and files over 5 MB.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'JavaScript regular expression' },
        path: { type: 'string', description: 'File or directory (default cwd)' },
        glob: { type: 'string', description: 'File filter, e.g. "*.php"' },
        ignore_case: { type: 'boolean', description: 'Case-insensitive' },
        context: { type: 'number', description: 'Context lines (content mode)' },
        output_mode: { type: 'string', enum: ['content', 'files', 'count'], description: 'Default content' },
        max_results: { type: 'number', description: 'Max lines/files (default 100)' },
        include_hidden: { type: 'boolean', description: 'Include dot-dirs (default false)' }
      },
      required: ['pattern']
    },
    handler({ pattern, path: p = '.', glob, ignore_case: ic = false, context = 0, output_mode: mode = 'content', max_results: maxResults = 100, include_hidden: includeHidden = false }) {
      let re;
      try { re = new RegExp(pattern, ic ? 'i' : ''); } catch (err) { return fail('Geçersiz düzenli ifade: ' + err.message); }
      const target = resolvePath(p);
      const st = fs.statSync(target);
      const base = st.isDirectory() ? target : path.dirname(target);
      const globRe = glob ? globToRegExp(glob) : null;
      const files = [];
      if (st.isFile()) files.push(target);
      else walkFiles(target, (f) => { if (!globRe || globRe.test(rel(target, f))) files.push(f); }, { includeHidden, hiddenFiles: explicitDot(glob) });

      const out = [];
      const perFile = new Map();
      const legacy = new Set();
      let total = 0;
      let limited = false;
      const cap = Math.max(1, Math.floor(maxResults));
      scan: for (const f of files) {
        if (mode === 'files' && perFile.size >= cap) { limited = true; break; }
        let buf;
        try { if (fs.statSync(f).size > 5 * 1024 * 1024) continue; buf = fs.readFileSync(f); } catch { continue; }
        const info = decodeFile(buf);
        if (info.kind === 'binary') continue;
        const lines = info.text.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (!re.test(lines[i])) continue;
          total++;
          perFile.set(f, (perFile.get(f) || 0) + 1);
          if (info.kind === 'cp1254') legacy.add(f);
          if (mode === 'files') break;
          if (mode === 'content') {
            const a = Math.max(0, i - context);
            const b = Math.min(lines.length - 1, i + context);
            for (let k = a; k <= b; k++) out.push(`${rel(base, f)}${k === i ? ':' : '-'}${k + 1}${k === i ? ':' : '-'} ${lines[k].slice(0, 300)}`);
            if (context > 0) out.push('--');
            if (total >= cap) { limited = true; break scan; }
          }
        }
      }
      if (!total) return text('Eşleşme yok.');
      let body;
      if (mode === 'files') body = [...perFile.keys()].map((f) => rel(base, f)).join('\n') + (limited ? `\n[max_results=${cap} dosya sınırına ulaşıldı]` : '');
      else if (mode === 'count') body = [...perFile].map(([f, n]) => `${rel(base, f)}: ${n}`).join('\n');
      else body = out.join('\n') + (limited ? `\n[max_results=${cap} sınırına ulaşıldı]` : '');
      if (legacy.size) body += `\n[not: UTF-8 değil, Windows-1254 varsayıldı: ${[...legacy].slice(0, 5).map((f) => rel(base, f)).join(', ')}]`;
      return text(truncate(body));
    }
  },
  {
    name: 'fs_list',
    description: 'List a directory (type, size, name). depth up to 4.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory (default cwd)' },
        depth: { type: 'number', description: 'Recursion depth 1-4 (default 1)' },
        include_hidden: { type: 'boolean', description: 'Include dot entries (default false)' }
      }
    },
    handler({ path: p = '.', depth = 1, include_hidden: includeHidden = false }) {
      const base = resolvePath(p);
      const maxDepth = Math.min(4, Math.max(1, Math.floor(depth)));
      const rows = [];
      (function walk(dir, d) {
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (err) { rows.push(`${'  '.repeat(d - 1)}! ${path.basename(dir)} (${err.code})`); return; }
        entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name, 'tr'));
        for (const e of entries) {
          if (rows.length >= 200) return;
          if (!includeHidden && e.name.startsWith('.')) continue;
          const full = path.join(dir, e.name);
          const pad = '  '.repeat(d - 1);
          if (e.isDirectory()) {
            rows.push(`${pad}d ${e.name}/`);
            if (d < maxDepth && !SKIP_DIRS.has(e.name)) walk(full, d + 1);
          } else {
            let size = '';
            try { size = ` (${fs.statSync(full).size})`; } catch { /* ignore */ }
            rows.push(`${pad}f ${e.name}${size}`);
          }
        }
      })(base, 1);
      return text(`${base}\n${rows.join('\n')}${rows.length >= 200 ? '\n[200 girdi sınırı]' : ''}`);
    }
  }
];

module.exports = { tools, decodeFile, jsoncToJson };
