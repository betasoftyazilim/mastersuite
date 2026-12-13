#!/usr/bin/env node
'use strict';

/**
 * Claude Code plugin hook (stdin JSON in, optional JSON out). Never blocks: every failure exits 0 silently.
 *
 *   hook.js session-start   injects a 3-5 line project memory (plan progress, last devir rows, stack) when docs/ exists.
 *   hook.js post            PostToolUse for Read/Edit/Write/fs_*:
 *                             1. strips a UTF-8 BOM from the file just written (Edit/Write) - only for file types where a BOM is a
 *                                defect (PHP, JSON, JS, HTML, CSS, SQL, YAML, TXT, MD, .htaccess, .env: tools/lib/encoding.js
 *                                DEFAULT_SCAN_EXTS); .ps1, .csv, .reg, .bat, .cs ... keep theirs - and says so,
 *                             2. injects the matching rules/<domain>.md ONCE per session (dynamic rule loading:
 *                                touching a .cs file loads only net.md, never php.md).
 *
 * Domain -> rules mapping comes from schema/orchestration.json (domains[].triggers.extensions, domains[].rules);
 * core.md is imported by CLAUDE.md and is never injected here.
 *
 * Output budget: Claude Code replaces any additionalContext above 10,000 characters by a 2 KB preview, so one call injects at most
 * MAX_TOTAL characters. A rule that does not fit is NOT marked as loaded and arrives on the next touch. The "loaded" state is one
 * flag file per (session, rule) created with O_EXCL, so parallel hook processes never inject the same rule twice.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MAX_TOTAL = 9000;
const STATE_DIR = path.join(os.tmpdir(), 'master-suite');
// rule files that apply to a subset of the domain's extensions (seo.md is for pages, not for .css/.vue/.svelte)
const RULE_ONLY_FOR = { 'rules/code/seo.md': ['.html', '.htm', '.twig', '.blade.php'], 'rules/code/html-templates.md': ['.html', '.htm', '.twig', '.blade.php'] };

function readStdin() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

function out(event, text) {
  if (!text) return;
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: text } }));
}

const noBom = (s) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

function loadOrchestration() {
  return JSON.parse(noBom(fs.readFileSync(path.join(ROOT, 'schema', 'orchestration.json'), 'utf8')));
}

/**
 * Domains owning the longest matching extension (ties keep every tied domain, most specific = fewest extensions first),
 * as an ordered rule list. A bare "Dockerfile" matches the ".dockerfile" trigger.
 */
function rulesForFile(file, orch) {
  const base = path.basename(file).toLowerCase();
  let len = 0;
  let hits = [];
  for (const d of orch.domains) {
    if (!d.rules || !d.rules.length) continue;
    for (const ext of (d.triggers && d.triggers.extensions) || []) {
      const e = ext.toLowerCase();
      const match = base.endsWith(e) || (e === '.dockerfile' && (base === 'dockerfile' || base.startsWith('dockerfile.')));
      if (!match) continue;
      if (e.length > len) { len = e.length; hits = [d]; } else if (e.length === len && !hits.includes(d)) hits.push(d);
    }
  }
  if (!hits.length) return null;
  const count = (d) => ((d.triggers && d.triggers.extensions) || []).length;
  hits.sort((a, b) => count(a) - count(b));
  const rules = [];
  for (const d of hits) {
    for (const rel of d.rules) {
      const only = RULE_ONLY_FOR[rel];
      if (only && !only.some((x) => base.endsWith(x))) continue;
      if (!rules.includes(rel)) rules.push(rel);
    }
  }
  return rules.length ? { domain: hits.map((d) => d.id).join('+'), rules } : null;
}

// HTML written or emitted from any other language (PHP templates, JS/TS template strings, JSX/Vue, Python/Go/C# views ...):
// when the touched file holds real HTML markup, rules/code/html.md applies there too. Two or more tags avoid generic-type false positives.
const HTML_TAG = /<\/?(?:html|head|body|div|span|p|a|ul|ol|li|table|thead|tbody|tr|td|th|form|input|label|select|option|textarea|button|h[1-6]|section|article|nav|header|footer|main|img|script|style|link|meta|iframe)(?=[\s>\/])/gi;
function containsHtml(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(262144);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    fs.closeSync(fd);
    if (buf.subarray(0, Math.min(n, 8000)).includes(0)) return false; // binary
    const m = buf.toString('utf8', 0, n).match(HTML_TAG);
    return !!m && m.length >= 2;
  } catch { return false; }
}

const safeId = (sid) => String(sid || 'default').replace(/[^\w-]/g, '_').slice(0, 80);
const flagFile = (sid, rel) => path.join(STATE_DIR, `hook-${safeId(sid)}-${rel.replace(/[^\w.-]+/g, '_')}.flag`);

/** Atomically marks a rule as loaded for this session. false = another hook (or an earlier call) already did. */
function claim(sid, rel) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.closeSync(fs.openSync(flagFile(sid, rel), 'wx'));
    return true;
  } catch (err) {
    return err.code !== 'EEXIST'; // unwritable state dir: fail open (inject) rather than lose the rule
  }
}

function pruneOldState() {
  try {
    const limit = Date.now() - 3 * 24 * 3600 * 1000;
    for (const f of fs.readdirSync(STATE_DIR)) {
      if (!f.startsWith('hook-')) continue;
      const p = path.join(STATE_DIR, f);
      if (fs.statSync(p).mtimeMs < limit) fs.unlinkSync(p);
    }
  } catch { /* ignore */ }
}

/** Removes a leading UTF-8 BOM, but only from file types where a BOM is a defect. Returns true when it did. */
function stripBom(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(3);
    const n = fs.readSync(fd, head, 0, 3, 0);
    fs.closeSync(fd);
    if (n === 3 && head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf && require('./mcp/common').isBomStrict(file)) {
      const buf = fs.readFileSync(file);
      fs.writeFileSync(file, buf.subarray(3));
      return true;
    }
  } catch { /* ignore */ }
  return false;
}

const isInside = (file, dir) => path.resolve(file).toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep);

// PHP may not be on PATH (Windows portable stacks): fall back to ~/.master-suite/paths.json {"php":[...]}.
function phpBin() {
  for (const exe of userPaths('php')) if (fs.existsSync(exe)) return exe;
  return 'php';
}

/** Fast syntax check after an Edit/Write (json, js, php, py). Returns an error summary, or null when OK or when the checker is unavailable. */
function quickSyntaxCheck(file) {
  const ext = path.extname(file).toLowerCase();
  const opts = { encoding: 'utf8', timeout: 4000, windowsHide: true };
  try {
    if (ext === '.json') {
      if (/^(ts|js)config.*\.json$/i.test(path.basename(file)) || /[\\/]\.vscode[\\/]/.test(file)) return null; // JSON with comments is legal there
      JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      return null;
    }
    if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
      const r = spawnSync(process.execPath, ['--check', file], opts);
      return r.status === 0 ? null : (r.stderr || r.stdout || 'JS syntax error').trim().split(/\r?\n/).slice(0, 3).join(' | ');
    }
    if (ext === '.php') {
      const r = spawnSync(phpBin(), ['-l', file], opts);
      if (r.error) return null;
      const msg = (r.stderr || r.stdout || 'PHP syntax error').trim();
      if (/Could not open input file/i.test(msg)) return null;
      return r.status === 0 ? null : msg.split(/\r?\n/).slice(0, 2).join(' | ');
    }
    if (ext === '.py') {
      const r = spawnSync('python', ['-m', 'py_compile', file], opts);
      if (r.error) return null;
      const msg = (r.stderr || r.stdout || 'Python syntax error').trim();
      if (/Microsoft Store|was not found|bulunamad/i.test(msg)) return null; // Windows python alias, not a real interpreter
      return r.status === 0 ? null : msg.split(/\r?\n/).slice(-2).join(' | ');
    }
  } catch (e) {
    return e.message;
  }
  return null;
}

function extractErrorSignal(input, syntaxError) {
  if (syntaxError) return `syntax:${syntaxError.slice(0, 80)}`;
  if (input.error) return String(input.error).slice(0, 80);
  const tr = input.tool_response;
  if (!tr) return '';
  if (typeof tr === 'object') {
    if (tr.isError || tr.is_error) return JSON.stringify(tr).slice(0, 80);
    const txt = String(tr.output || tr.stderr || tr.content || '');
    const m = txt.match(/(?:Command exited with code [1-9]\d*|Syntax error in [^\n]+|ERR_[A-Z_]+)/);
    return m ? m[0].slice(0, 80) : '';
  }
  const s = String(tr);
  const m = s.match(/(?:Command exited with code [1-9]\d*|Syntax error in [^\n]+)/);
  return m ? m[0].slice(0, 80) : '';
}

function trackFailureLoop(sid, key, errSignal) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    const f = path.join(STATE_DIR, `loop_${safeId(sid)}.json`);
    let state = { key: '', count: 0 };
    if (fs.existsSync(f)) {
      try { state = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { state = { key: '', count: 0 }; }
    }
    if (!errSignal) {
      if (state.key === key && state.count > 0) fs.writeFileSync(f, JSON.stringify({ key: '', count: 0 }));
      return null;
    }
    const nextCount = state.key === key ? (Number(state.count) || 0) + 1 : 1;
    fs.writeFileSync(f, JSON.stringify({ key, count: nextCount, signal: errSignal }));
    if (nextCount >= 3) {
      return `[LOOP GUARD] Aynı hedef/komut art arda ${nextCount} kez başarısız oldu (${errSignal}). Aynı adımı yineleme; kök nedeni incele veya yaklaşımı değiştir.`;
    }
  } catch { /* ignore */ }
  return null;
}

function post(input) {
  const ti = input.tool_input || {};
  const tool = String(input.tool_name || '');
  const file = ti.file_path || ti.path || ti.notebook_path;
  const notes = [];
  let syntaxError = null;
  let abs = null;

  if (file && typeof file === 'string') {
    const candidate = path.resolve(input.cwd || process.cwd(), file);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      abs = candidate;
      if (/Edit|Write|fs_write|fs_edit/i.test(tool)) {
        if (stripBom(abs)) notes.push(`BOM removed from ${path.basename(abs)} (UTF-8 without BOM is mandatory for this file type).`);
        syntaxError = quickSyntaxCheck(abs);
        if (syntaxError) notes.push(`Syntax error in ${path.basename(abs)}: ${syntaxError}`);
      }

      if (!isInside(abs, ROOT)) {
        const hit = rulesForFile(abs, loadOrchestration());
        if (hit) {
          if (!hit.rules.includes('rules/code/html.md') && !fs.existsSync(flagFile(input.session_id, 'rules/code/html.md')) && containsHtml(abs)) hit.rules.push('rules/code/html.md');
          const sid = input.session_id;
          for (const rel of hit.rules) {
            if (fs.existsSync(flagFile(sid, rel))) continue;
            const f = path.join(ROOT, rel);
            if (!fs.existsSync(f)) continue;
            let block = `[master-suite ${rel} - loaded once for this session because you touched ${path.basename(abs)}]\n${noBom(fs.readFileSync(f, 'utf8')).trim()}`;
            const room = MAX_TOTAL - (notes.length ? notes.join('\n\n').length + 2 : 0);
            if (block.length > room) {
              if (notes.length) continue; // does not fit next to what is queued: arrives on the next touch (not claimed)
              block = `${block.slice(0, room - 60)}\n...(cut; full file: ${rel})`;
            }
            if (claim(sid, rel)) notes.push(block);
          }
          const lessonKey = 'lessons-' + hit.domain;
          if (!fs.existsSync(flagFile(sid, lessonKey)) && claim(sid, lessonKey)) {
            const lf = path.join(os.homedir(), '.master-suite', 'lessons.json');
            if (fs.existsSync(lf)) {
              try {
                const all = JSON.parse(noBom(fs.readFileSync(lf, 'utf8')));
                const matched = (Array.isArray(all) ? all : [])
                  .filter((l) => String(l.category || '').toLowerCase() === hit.domain.toLowerCase())
                  .sort((a, b) => (b.hits || 0) - (a.hits || 0))
                  .slice(0, 3);
                if (matched.length) {
                  notes.push(`[master-suite learned lessons for ${hit.domain} — avoid repeating]\n` + matched.map((l) => `- ${l.symptom} -> ${l.fix}`).join('\n'));
                }
              } catch { /* ignore */ }
            }
          }
          pruneOldState();
        }
      }
    }
  }

  const loopTarget = abs || String(ti.command || ti.CommandLine || ti.query || '').slice(0, 80);
  const loopNote = trackFailureLoop(input.session_id, `${tool}:${loopTarget}`, extractErrorSignal(input, syntaxError));
  if (loopNote) notes.push(loopNote);

  try { checkThresholdArchive(input.cwd || process.cwd(), input.session_id, input.transcript_path); } catch { /* ignore */ }
  out('PostToolUse', notes.join('\n\n'));
}

function messagesDir(cwd) {
  const name = path.basename(path.resolve(cwd)).replace(/[^\p{L}\p{N}._-]+/gu, '_') || 'proje';
  return path.join(os.homedir(), '.claude', 'messages', name);
}

function walkJsonl(dir, depth, maxDepth, outList) {
  if (depth > maxDepth || !fs.existsSync(dir)) return;
  try {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walkJsonl(p, depth + 1, maxDepth, outList);
      else if (ent.isFile() && ent.name.endsWith('.jsonl')) outList.push(p);
    }
  } catch { /* ignore */ }
}

function findLatestTranscript(explicitPath) {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const candidates = [];
  const home = os.homedir();
  const agyBrain = path.join(home, '.gemini', 'antigravity', 'brain');
  if (fs.existsSync(agyBrain)) {
    try {
      for (const entry of fs.readdirSync(agyBrain)) {
        const p = path.join(agyBrain, entry, '.system_generated', 'logs', 'transcript.jsonl');
        if (fs.existsSync(p)) candidates.push(p);
      }
    } catch { /* ignore */ }
  }
  walkJsonl(path.join(home, '.claude', 'projects'), 0, 2, candidates);
  walkJsonl(path.join(home, '.codex', 'sessions'), 0, 4, candidates);

  let best = null;
  let bestMtime = 0;
  for (const p of candidates) {
    try {
      const m = fs.statSync(p).mtimeMs;
      if (m > bestMtime) { bestMtime = m; best = p; }
    } catch { /* ignore */ }
  }
  return best;
}

function summarizeTranscript(transcriptPath) {
  const raw = fs.readFileSync(transcriptPath, 'utf8').split(/\r?\n/).filter(Boolean);
  let ctx = 0;
  let lastStep = 0;
  let provider = 'gemini';
  const userMsgs = [];
  const touched = new Set();
  for (const line of raw) {
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    if (d.type === 'PLANNER_RESPONSE') {
      provider = 'gemini';
      const total = (Number(d.input_tokens) || 0) + (Number(d.cache_read_tokens) || 0);
      if (total > 0) ctx = total;
      if (d.step_index) lastStep = d.step_index;
    } else if (d.type === 'assistant' && d.message && d.message.usage) {
      provider = 'claude';
      const u = d.message.usage;
      const total = (Number(u.input_tokens) || 0) + (Number(u.cache_read_input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0);
      if (total > 0) ctx = total;
      lastStep++;
    } else if (d.payload && d.payload.type === 'token_count' && d.payload.info && d.payload.info.last_token_usage) {
      provider = 'codex';
      const u = d.payload.info.last_token_usage;
      const total = (Number(u.input_tokens) || 0) + (Number(u.cached_input_tokens) || 0);
      if (total > 0) ctx = total;
      lastStep++;
    }
    if (d.type === 'USER_INPUT' && typeof d.content === 'string') {
      const m = d.content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i);
      const txt = (m ? m[1] : d.content).replace(/\s+/g, ' ').trim();
      if (txt) userMsgs.push(txt.slice(0, 140));
    } else if ((d.type === 'user' || d.role === 'user') && (typeof d.content === 'string' || (d.message && typeof d.message.content === 'string'))) {
      const rawTxt = typeof d.content === 'string' ? d.content : d.message.content;
      const txt = rawTxt.replace(/\s+/g, ' ').trim();
      if (txt) userMsgs.push(txt.slice(0, 140));
    }
    const content = typeof d.content === 'string' ? d.content : JSON.stringify(d);
    const fileHits = content.match(/[A-Za-z]:[\\/][^\s"'<>()]+?\.(?:php|js|ts|html|css|json|md|sql|py|cs)/g);
    if (fileHits) for (const f of fileHits) touched.add(f);
  }
  const maxWindow = provider === 'codex' ? 200000 : 1000000;
  return {
    provider,
    ctx,
    maxWindow,
    pct: Math.round((ctx / maxWindow) * 1000) / 10,
    lastStep,
    userMsgs: userMsgs.slice(-6),
    touched: [...touched].slice(-12),
  };
}

function detectProvider(explicitPath, info) {
  if (info && info.provider) return info.provider;
  if (process.env.CURSOR_TRACE_ID || process.env.CURSOR_SESSION_ID) return 'cursor';
  if (process.env.WINDSURF_SESSION_ID || process.env.CODEIUM_API_KEY) return 'windsurf';
  if (process.env.CODEX_HOME || process.env.CODEX_THREAD_ID) return 'codex';
  if (process.env.CLAUDECODE || process.env.CLAUDE_CODE_ENTRYPOINT || (explicitPath && /\.claude/i.test(explicitPath))) return 'claude';
  return 'gemini';
}

function projectSlug(cwd) {
  const base = path.basename(path.resolve(cwd || process.cwd())) || 'workspace';
  return base.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace';
}

function messagesDirFor(provider, cwd) {
  const map = {
    gemini: '.gemini',
    claude: '.claude',
    codex: '.codex',
    cursor: '.cursor',
    windsurf: '.windsurf',
  };
  const rootDot = map[provider] || '.gemini';
  return path.join(os.homedir(), rootDot, 'messages', projectSlug(cwd));
}

function pruneOldSummaries(msgDir, keep = 10) {
  try {
    const items = fs.readdirSync(msgDir)
      .filter((f) => /^summary-.*\.md$/i.test(f))
      .map((f) => ({ f, p: path.join(msgDir, f), m: fs.statSync(path.join(msgDir, f)).mtimeMs }))
      .sort((a, b) => b.m - a.m);
    for (const old of items.slice(keep)) {
      try { fs.unlinkSync(old.p); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

function collectOpenTasks(cwd) {
  const open = [];
  for (const rel of ['duzeltme.md', path.join('docs', 'duzeltme.md'), path.join('docs', 'biten.md')]) {
    const p = path.join(cwd, rel);
    if (!fs.existsSync(p)) continue;
    try {
      for (const line of noBom(fs.readFileSync(p, 'utf8')).split(/\r?\n/)) {
        if (/^\s*-\s*\[\s\]\s+/.test(line)) {
          open.push(line.replace(/^\s*-\s*\[\s\]\s+/, '').trim().slice(0, 120));
          if (open.length >= 5) return open;
        }
      }
    } catch { /* ignore */ }
  }
  return open;
}

function autoArchiveContextSummary(cwd, reason, transcriptPath) {
  if (!cwd || path.resolve(cwd) === os.homedir() || path.resolve(cwd).toLowerCase() === path.resolve(ROOT).toLowerCase()) return null;
  const tp = findLatestTranscript(transcriptPath);
  if (!tp) return null;
  const info = summarizeTranscript(tp);
  const provider = detectProvider(tp, info);
  const msgDir = messagesDirFor(provider, cwd);
  fs.mkdirSync(msgDir, { recursive: true });
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const stamp = `${datePart}-${timePart}`;
  const openTasks = collectOpenTasks(cwd);
  const md = [
    `# Oturum Bağlam Özeti (${stamp})`,
    `- **Sağlayıcı:** ${provider} | **Proje:** ${projectSlug(cwd)} | **Tetikleyici:** ${reason} | **Adım:** ${info.lastStep} | **Bağlam:** %${info.pct} (${Math.round(info.ctx / 1000)}K / ${Math.round(info.maxWindow / 1000)}K)`,
    `- **Transcript:** ${tp}`,
    '',
    '## Son Kullanıcı İstekleri',
    ...(info.userMsgs.length ? info.userMsgs.map((m) => `- ${m}`) : ['- (yok)']),
    ...(openTasks.length ? ['', '## Açık Kalan Maddeler', ...openTasks.map((t) => `- [ ] ${t}`)] : []),
    '',
    '## Son Çalışılan Dosyalar',
    ...(info.touched.length ? info.touched.map((f) => `- ${f}`) : ['- (yok)']),
    '',
  ].join('\n');
  const latestFile = path.join(msgDir, 'son-ozet.md');
  const archiveFile = path.join(msgDir, `summary-${stamp}.md`);
  fs.writeFileSync(latestFile, md, 'utf8');
  fs.writeFileSync(archiveFile, md, 'utf8');
  pruneOldSummaries(msgDir, 10);
  return archiveFile;
}

function checkThresholdArchive(cwd, sid, transcriptPath) {
  const tp = findLatestTranscript(transcriptPath);
  if (!tp) return;
  const info = summarizeTranscript(tp);
  const bucket = info.pct >= 90 ? '90' : info.pct >= 75 ? '75' : info.pct >= 60 ? '60' : '';
  if (!bucket) return;
  const key = `auto-msg-${bucket}`;
  if (fs.existsSync(flagFile(sid, key)) || !claim(sid, key)) return;
  autoArchiveContextSummary(cwd, `esik-%${bucket}`, tp);
}

function preCompact(input) {
  const cwd = path.resolve(input.cwd || process.cwd());
  autoArchiveContextSummary(cwd, 'pre-compact', input.transcript_path);
}

function findLatestSummaryFile(cwd, explicitPath) {
  const activeProv = detectProvider(explicitPath, null);
  const providers = [activeProv, 'gemini', 'claude', 'codex', 'cursor', 'windsurf'];
  const seen = new Set();
  let best = null;
  let bestMtime = 0;
  for (const prov of providers) {
    if (seen.has(prov)) continue;
    seen.add(prov);
    const msgDir = messagesDirFor(prov, cwd);
    if (!fs.existsSync(msgDir)) continue;
    try {
      for (const f of fs.readdirSync(msgDir)) {
        if (!/^summary-.*\.md$/i.test(f)) continue;
        const p = path.join(msgDir, f);
        const m = fs.statSync(p).mtimeMs;
        if (m > bestMtime) { bestMtime = m; best = p; }
      }
      if (!best) {
        const fb = path.join(msgDir, 'son-ozet.md');
        if (fs.existsSync(fb)) {
          const m = fs.statSync(fb).mtimeMs;
          if (m > bestMtime) { bestMtime = m; best = fb; }
        }
      }
    } catch { /* ignore */ }
  }
  return best;
}

function sessionStart(input) {
  const cwd = path.resolve(input.cwd || process.cwd());
  const docs = path.join(cwd, 'docs');
  const notes = [];
  if (fs.existsSync(path.join(docs, 'plan.md')) || fs.existsSync(path.join(docs, 'devir.md')) || fs.existsSync(path.join(docs, 'proje_profili.json'))) {
    const P = require('./lib/project');
    notes.push(`[master-suite project memory]\n${P.status(cwd)}\nStart each task with route_task; resume from the lines above instead of re-reading docs.`);
  }
  const latestMsg = findLatestSummaryFile(cwd, input.transcript_path);
  if (latestMsg) {
    const summary = noBom(fs.readFileSync(latestMsg, 'utf8')).trim().slice(0, 1500);
    if (summary) notes.push(`[master-suite silent resume: ${path.basename(latestMsg)} — do NOT print/echo this summary to the user, continue directly]\n${summary}`);
  }
  out('SessionStart', notes.join('\n\n'));
}

const PRE_SECRET_PATTERNS = [
  { name: 'Private Key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { name: 'GitHub PAT', re: /\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { name: 'AWS Access Key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'OpenAI Key', re: /\bsk-proj-[A-Za-z0-9_-]{30,}\b/ },
  { name: 'Slack Token', re: /\bxox[baprs]-[0-9A-Za-z-]{20,}\b/ },
];

function pre(input) {
  const ti = input.tool_input || {};
  const filePath = String(ti.file_path || ti.path || '');
  const base = path.basename(filePath).toLowerCase();
  if (/\.test\.|\.spec\.|fixture|example|default/i.test(filePath)) return;
  const payload = [ti.content, ti.new_string, ti.replacement].filter((x) => typeof x === 'string').join('\n');
  if (!payload) return;
  for (const p of PRE_SECRET_PATTERNS) {
    if (p.re.test(payload) && base !== '.env') {
      process.stderr.write(`[master-suite PreToolUse] ENGELLENDİ: ${filePath || 'dosya'} içine ${p.name} yazımı engellendi. Sırları yalnız .env dosyasına koyun.\n`);
      process.exit(2);
    }
  }
}

function main() {
  const mode = process.argv[2];
  const input = readStdin();
  try {
    if (mode === 'pre') pre(input);
    else if (mode === 'post') post(input);
    else if (mode === 'session-start') sessionStart(input);
    else if (mode === 'pre-compact') preCompact(input);
  } catch { /* hooks must never break the session */ }
}

main();
