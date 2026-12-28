/**
 * master-suite local MCP server — zero-dependency stdio JSON-RPC 2.0.
 *
 * Tool groups
 *  - Routing + project memory (in-process): route_task, plan_task, update_plan, project_profile, project_status, log_devir, get_domain_guidance
 *  - Checks (run tools/*.js asynchronously): verify_code, scan_code, audit_security, audit_seo, audit_ui (including uiux), bom_fix, run_tests
 *  - Environment (tools/mcp/*.js): fs_*, shell_*, web_fetch, browser_*
 *
 * Protocol robustness: every line is answered (non-objects and bad ids get -32600, batches get one array), arguments are validated
 * against each tool's inputSchema, notifications/cancelled aborts the running call (process trees are killed, no response is sent),
 * and a closing stdin lets in-flight calls finish (max 5 s) before the process exits.
 * Token policy: tool definitions are trimmed, results longer than MAX_CHARS are cut (head + tail) and the full
 * text is spilled to a log file whose path is returned (tools that bound their own output are exempt).
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');

const ROOT_DIR = path.resolve(__dirname, '..');
const TOOLS_DIR = __dirname;
const COMP_BIN = path.join(ROOT_DIR, 'companents', 'bin');
if (fs.existsSync(COMP_BIN)) {
  const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  process.env[pathKey] = COMP_BIN + path.delimiter + (process.env[pathKey] || '');
}
const AUTO_UPDATER = path.join(TOOLS_DIR, 'auto_update.js');
if (process.env.MASTER_SUITE_AUTO_UPDATE !== '0' && fs.existsSync(AUTO_UPDATER)) {
  try {
    const { spawn } = require('child_process');
    spawn(process.execPath, [AUTO_UPDATER], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch { /* non-blocking */ }
}
try {
  require('./brain/m2-hook-arch/host_sync').ensureSynced({ trigger: 'mcp-startup' });
} catch { /* non-blocking; never pollute stdout */ }
const SUPPORTED_PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_CHARS = Number(process.env.MASTER_SUITE_MAX_CHARS) || 8000;
const SPILL_DIR = path.join(os.tmpdir(), 'master-suite');
const DEFAULT_TOOL_TIMEOUT_MS = Number(process.env.MASTER_SUITE_TOOL_TIMEOUT_MS) || 120000; // verify/scan/audit wrappers (run_tests has its own)
const TEST_TIMEOUT_SEC = 900; // run_tests: test.js --timeout (the wrapper allows 30 s more)
const DRAIN_MS = 5000;

const O = require('./lib/orchestration');
const P = require('./lib/project');
const { stripOutputNoise } = require('./lib/output-filter');
const { spill, fail, guardPath, guardTarget, allowedRoots, stripBom, runProcess } = require('./mcp/common');

function readVersion() {
  try { return JSON.parse(stripBom(fs.readFileSync(path.join(ROOT_DIR, '.claude-plugin', 'plugin.json'), 'utf8'))).version || '0.0.0'; } catch { return '0.0.0'; }
}
const SERVER_VERSION = readVersion();

// a stray rejection or exception must never kill the connection (and with it the browser and background jobs)
process.on('unhandledRejection', (e) => { process.stderr.write(`[master-suite] işlenmeyen reddetme: ${e && e.stack ? e.stack : e}\n`); });
process.on('uncaughtException', (e) => { process.stderr.write(`[master-suite] beklenmeyen hata: ${e && e.stack ? e.stack : e}\n`); });
process.stdout.on('error', () => { /* client closed the pipe */ });

// ---------- helpers ----------
/** Runs tools/<script> with Node. Async (the server stays responsive), killed as a tree on timeout or cancel. */
async function runTool(script, args = [], stdinInput = null, opts = {}) {
  const file = path.join(TOOLS_DIR, script);
  if (!fs.existsSync(file)) return opts.reportErrors ? fail(`Hata: tools/${script} bulunamadı.`) : `Hata: tools/${script} bulunamadı.`;
  const timeoutMs = opts.timeoutMs || DEFAULT_TOOL_TIMEOUT_MS;
  const r = await runProcess(process.execPath, [file, ...args.map(String)], { cwd: process.cwd(), input: stdinInput || null, timeoutMs, signal: opts.signal, maxBuffer: 8 * 1024 * 1024 });
  const out = (r.stdout + (r.code === 0 ? '' : r.stderr ? '\n' + r.stderr : '')).trim();
  if (r.aborted) return fail('İstek iptal edildi.');
  if (r.timedOut) return fail(`Zaman aşımı: ${Math.round(timeoutMs / 1000)} sn sonunda süreç ağacı sonlandırıldı.${out ? '\nKısmi çıktı:\n' + out : ''}`);
  if (opts.reportErrors && (r.code !== 0 || r.error)) return fail(out || String(r.error || `çıkış kodu: ${r.code}`));
  return out || (r.error ? `Hata: ${r.error}` : r.code ? `çıkış kodu: ${r.code}` : '');
}

/** Cut long text to head + tail after stripping ANSI/progress noise; raw full text goes to a spill file. */
function compact(text, label) {
  const cleaned = stripOutputNoise(text);
  if (cleaned.length <= MAX_CHARS) return cleaned;
  const file = spill(label, text);
  const head = Math.floor(MAX_CHARS * 0.4);
  const tail = MAX_CHARS - head;
  return `${cleaned.slice(0, head)}\n[... ${cleaned.length - MAX_CHARS} chars cut; full text: ${file} (read it with fs_read offset/limit) ...]\n${cleaned.slice(cleaned.length - tail)}`;
}

const cut = (s, n) => {
  if (s.length <= n) return s;
  const k = s.slice(0, n);
  const i = Math.max(k.lastIndexOf('. '), k.lastIndexOf('; '), k.lastIndexOf(' — '), k.lastIndexOf(', '));
  return (i > n * 0.5 ? k.slice(0, i) : k.replace(/\s+\S*$/, '')).trim();
};
/** Token trim: shorter tool and property descriptions (names, types, enums stay intact). Keep decision-relevant notes <= 42 chars. */
function trimDef(t) {
  const schema = JSON.parse(JSON.stringify(t.inputSchema));
  for (const p of Object.values(schema.properties || {})) {
    if (p.description && p.description.length > 35) delete p.description;
    if (p.items && p.items.description && p.items.description.length > 35) delete p.items.description;
    if (p.additionalProperties && p.additionalProperties.description && p.additionalProperties.description.length > 35) delete p.additionalProperties.description;
  }
  const def = { name: t.name, description: cut(t.description, 118), inputSchema: schema };
  if (t.annotations) def.annotations = t.annotations;
  return def;
}

// ---------- argument validation (inputSchema is the contract; spec: servers MUST validate tool inputs) ----------
const TYPE_TR = { string: 'metin', number: 'sayı', integer: 'tamsayı', boolean: 'true/false', array: 'liste', object: 'nesne' };
function typeOk(v, t) {
  if (t === 'string') return typeof v === 'string';
  if (t === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (t === 'integer') return Number.isInteger(v);
  if (t === 'boolean') return typeof v === 'boolean';
  if (t === 'array') return Array.isArray(v);
  if (t === 'object') return v !== null && typeof v === 'object' && !Array.isArray(v);
  return true;
}
/** Returns { args } (nulls dropped; numeric/boolean strings coerced, models often stringify them) or { error }. */
function normalizeArgs(schema, input) {
  if (input === undefined || input === null) input = {};
  if (typeof input !== 'object' || Array.isArray(input)) return { error: 'arguments bir nesne olmalı' };
  const args = {};
  for (const [k, v] of Object.entries(input)) if (v !== null) args[k] = v;
  for (const k of schema.required || []) if (args[k] === undefined) return { error: `${k} zorunlu` };
  for (const [k, def] of Object.entries(schema.properties || {})) {
    let v = args[k];
    if (v === undefined) continue;
    if (def.type === 'number' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) v = args[k] = Number(v);
    if (def.type === 'boolean' && (v === 'true' || v === 'false')) v = args[k] = v === 'true';
    if (def.type && !typeOk(v, def.type)) return { error: `${k} ${TYPE_TR[def.type] || def.type} olmalı` };
    if (def.enum && !def.enum.includes(v)) return { error: `${k} şunlardan biri olmalı: ${def.enum.join(', ')}` };
    if (def.type === 'array' && def.items && def.items.type) {
      const bad = v.findIndex((x) => !typeOk(x, def.items.type));
      if (bad >= 0) return { error: `${k}[${bad}] ${TYPE_TR[def.items.type] || def.items.type} olmalı` };
    }
    if (def.type === 'object' && def.additionalProperties && def.additionalProperties.type) {
      const bad = Object.keys(v).find((x) => !typeOk(v[x], def.additionalProperties.type));
      if (bad) return { error: `${k}.${bad} ${TYPE_TR[def.additionalProperties.type] || def.additionalProperties.type} olmalı` };
    }
  }
  return { args };
}

/** Path-like value that goes to a CLI as a positional argument: a leading "-" would be parsed as a flag. */
function posArg(v, field) {
  const s = String(v);
  if (s.startsWith('-')) throw new Error(`Geçersiz argüman: ${field} "-" ile başlayamaz (bayrak sanılır); "./" ile başlatın`);
  return s;
}
const pathArg = (v, field = 'path') => guardPath(posArg(v, field));
/** Project dir: optional; with a sandbox the implicit cwd is checked too. */
const projArg = (v) => (v ? guardPath(posArg(v, 'project')) : (allowedRoots().length ? guardPath(process.cwd()) : v));

// ---------- built-in tools ----------
const S = (props, required = []) => ({ type: 'object', properties: props, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });
const RO = { readOnlyHint: true };
const RW = { destructiveHint: true };
const RULE_SUBDIRS = ['', 'code', 'design', 'devops', 'qa', 'project-manager'];
function resolveRuleFile(domain) {
  for (const sub of RULE_SUBDIRS) {
    const f = sub ? path.join(ROOT_DIR, 'rules', sub, `${domain}.md`) : path.join(ROOT_DIR, 'rules', `${domain}.md`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}
const DOMAINS = [
  'php', 'python', 'typescript', 'net', 'mobile', 'backend', 'devops', 'html', 'seo', 'ui-ux', 'system', 'core',
  'react', 'nextjs', 'vue', 'angular', 'laravel', 'django', 'rails',
  'docker', 'kubernetes', 'terraform', 'aws', 'graphql', 'rest',
  'jest', 'cypress', 'playwright', 'pytest', 'github-actions', 'gitlab-ci', 'clean-code', 'solid', 'supply-chain', 'sdd', 'mutation-testing',
];

const BUILTIN = [
  { name: 'route_task', description: 'FIRST CALL for any task: dispatch card (intent, agents, one rule file, tools, plan mode).', annotations: RO,
    inputSchema: S({ task: str('The task as the user wrote it'), paths: { type: 'array', items: { type: 'string' }, description: 'Files/dirs involved' }, project: str('Project dir (reads its profile)'), format: { type: 'string', enum: ['card', 'json'] } }),
    run: (a) => { const c = O.route({ task: a.task || '', paths: (a.paths || []).map((x) => guardPath(x)), project: projArg(a.project) || null }); return a.format === 'json' ? JSON.stringify(c, null, 2) : O.renderCard(c); } },
  { name: 'plan_task', description: 'Plan from the matching template; write:true saves docs/plan.md.', annotations: RW,
    inputSchema: S({ task: str('Task to plan'), paths: { type: 'array', items: { type: 'string' } }, project: str('Project dir (default cwd)'), template: str('Force a template id'), write: { type: 'boolean', description: 'Write docs/plan.md and a devir row' } }, ['task']),
    run: (a) => P.renderPlan(P.plan(a.task, { paths: (a.paths || []).map((x) => guardPath(x)), project: projArg(a.project) || null, template: a.template || null, write: Boolean(a.write) })) },
  { name: 'update_plan', description: 'Rewrite docs/plan.md with concrete steps.', annotations: RW,
    inputSchema: S({ project: str('Project dir'), title: str('Task title'), steps: { type: 'array', items: { type: 'string' } }, currentStep: { type: 'number', description: '1-based active step' } }, ['title', 'steps']),
    run: (a) => `Plan yazıldı: ${P.writePlan(projArg(a.project), a.title, a.steps, a.currentStep || 1)}` },
  { name: 'log_devir', description: 'Append a row to docs/devir.md; call after every finished task.', annotations: RW,
    inputSchema: S({ project: str('Project dir'), action: str('What was done'), files: str('Changed files'), status: str('e.g. ✅ TAMAM'), next: str('Next step') }, ['action']),
    run: (a) => P.logDevir(projArg(a.project), a.action, a.files || '', a.status || '✅ TAMAM', a.next || '') },
  { name: 'project_profile', description: 'Scan the stack once (commands, entry points); write:true saves docs/proje_profili.json.', annotations: RW,
    inputSchema: S({ project: str('Project dir (default cwd)'), write: { type: 'boolean' } }),
    run: (a) => { const dir = path.resolve(projArg(a.project) || process.cwd()); const p = P.scanProject(dir); if (a.write) P.writeProfile(dir, p); return JSON.stringify(p, null, 2); } },
  { name: 'project_status', description: 'Compact status from docs/plan.md, docs/devir.md, directives and profile.', annotations: RO,
    inputSchema: S({ project: str('Project dir (default cwd)') }), run: (a) => P.status(projArg(a.project)) },
  { name: 'get_domain_guidance', description: 'Return one rulebook (rules/<domain>.md); "core" is already loaded.', annotations: RO,
    inputSchema: S({ domain: str('Rulebook id') }, ['domain']),
    run: (a) => { if (!DOMAINS.includes(a.domain)) throw new Error(`Geçersiz argüman: domain şunlardan biri olmalı: ${DOMAINS.join(', ')}`); const f = resolveRuleFile(a.domain); return f ? fs.readFileSync(f, 'utf8') : `Kural dosyası yok: rules/${a.domain}.md`; } },
  { name: 'validate_agent_skill', description: 'Read-only Agent Skills reference validation; does not execute bundled scripts.', annotations: RO,
    inputSchema: S({ path: str('Skill directory or SKILL.md') }, ['path']), run: (a, signal) => runTool('agent-skills.js', ['validate', pathArg(a.path)], null, { signal, reportErrors: true }) },
  { name: 'verify_code', description: 'Compile/lint/type-check files (auto language) + BOM check; may build (bin/obj).', annotations: { destructiveHint: false, idempotentHint: true },
    inputSchema: S({ path: str('File or directory') }, ['path']), run: (a, signal) => runTool('verify.js', [pathArg(a.path)], null, { signal }) },
  { name: 'scan_code', description: 'Static scan: forbidden patterns, secrets, weak crypto, injection, deserialization.', annotations: RO,
    inputSchema: S({ path: str('File or directory'), only: str('Checks: forbidden,secrets,crypto,injection') }, ['path']),
    run: (a, signal) => runTool('scan.js', [pathArg(a.path), ...(a.only ? [`--only=${a.only}`] : [])], null, { signal }) },
  { name: 'audit_security', description: 'Static scan of a path and/or live HTTP security headers of a URL.', annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ path: str('File or directory'), url: str('https://... for live header checks') }),
    run: (a, signal) => { if (!a.path && !a.url) return 'Hata: path veya url gerekli.'; return runTool('security.js', [...(a.path ? [pathArg(a.path)] : []), ...(a.url ? [`--url=${a.url}`] : [])], null, { signal }); } },
  { name: 'audit_seo', description: 'SEO/GEO/AEO audit of a URL, file or directory; live:true adds PageSpeed.', annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ target: str('URL, file or directory'), only: str('Comma list of checks'), live: { type: 'boolean' } }, ['target']),
    run: (a, signal) => runTool('seo.js', [guardTarget(posArg(a.target, 'target')), ...(a.only ? [`--only=${a.only}`] : []), ...(a.live ? ['--live'] : [])], null, { signal }) },
  { name: 'design_guidance', description: 'Local design search, elements, archetypes, refs, brief, sources or audit.', annotations: RO,
    inputSchema: S({ mode: { type: 'string', enum: ['search', 'brief', 'sources', 'audit', 'elements', 'archetypes', 'references'] }, query: str('Query'), path: str('Target'), domain: { type: 'string', enum: ['all', 'colors', 'typography', 'ux', 'styles', 'landing', 'products', 'charts', 'app', 'motion'] }, surface: { type: 'string', enum: ['general', 'landing', 'directory', 'commerce', 'editorial', 'dashboard', 'forms', 'portfolio', 'docs', 'ai'] }, stack: str('Stack'), category: str('Category'), style: str('Theme'), id: str('Id'), limit: { type: 'number', minimum: 1, maximum: 30 } }, ['mode']),
    run: (a, signal) => {
      const argv = [a.mode];
      if (a.mode === 'audit') { if (!a.path) return fail('Hata: path gerekli.'); argv.push(pathArg(a.path)); }
      if (a.mode === 'search' || a.mode === 'brief') { if (!a.query) return fail('Hata: query gerekli.'); argv.push(posArg(a.query, 'query')); }
      if ((a.mode === 'elements' || a.mode === 'references') && a.query) argv.push(posArg(a.query, 'query'));
      if (a.domain) argv.push('--domain=' + a.domain);
      if (a.surface) argv.push('--surface=' + a.surface);
      if (a.stack) argv.push('--stack=' + a.stack);
      if (a.category) argv.push('--category=' + a.category);
      if (a.style) argv.push('--style=' + a.style);
      if (a.id) argv.push('--id=' + a.id);
      if (a.limit !== undefined) argv.push('--limit=' + a.limit);
      argv.push('--json');
      return runTool('design.js', argv, null, { signal, reportErrors: true });
    } },
  { name: 'audit_ui', description: 'UI audit: Bootstrap/color/content or uiux static gate.', annotations: RO,
    inputSchema: S({ path: str('File or directory'), text: str('Copy to check (instead of path)'), only: str('bootstrap,color,content,uiux') }),
    run: (a, signal) => {
      const checks = String(a.only || '').split(',').map((x) => x.trim().toLowerCase());
      if (checks.includes('uiux')) return runTool('uiux.js', [a.path ? pathArg(a.path) : guardPath('.')], null, { signal });
      return a.text ? runTool('ui.js', ['--stdin', '--only=content'], a.text, { signal }) : runTool('ui.js', [a.path ? pathArg(a.path) : guardPath('.'), ...(a.only ? [`--only=${a.only}`] : [])], null, { signal });
    } },
  { name: 'bom_fix', description: 'Find/strip UTF-8 BOMs; mojibake:true repairs Windows-1254. Run after writing PHP/JSON.', annotations: RW,
    inputSchema: S({ path: str('File or directory'), fix: { type: 'boolean', description: 'Default true' }, mojibake: { type: 'boolean' } }, ['path']),
    run: (a, signal) => runTool('bom.js', [...(a.fix === false ? [] : ['--fix']), ...(a.mojibake ? ['--mojibake'] : []), pathArg(a.path)], null, { signal }) },
  { name: 'run_tests', description: 'Run tests per language; normal = quick delta, full = complete regression.', annotations: RW,
    inputSchema: S({ language: str('net, php, node, ts, python, go, rust, html'), path: str('Project or file'), mode: { type: 'string', enum: ['normal', 'full'] } }, ['language', 'path']),
    run: (a, signal) => runTool('test.js', [posArg(a.language, 'language'), pathArg(a.path), `--mode=${a.mode || 'normal'}`, `--timeout=${TEST_TIMEOUT_SEC}`], null, { signal, timeoutMs: (TEST_TIMEOUT_SEC + 30) * 1000 }) },
  { name: 'audit_code', description: 'Compiler-free audit: C#/XAML, Android/iOS/Flutter, SQL migrations, PHP rules; quick:true adds the scan.', annotations: RO,
    inputSchema: S({ path: str('File or directory'), only: str('csharp,xaml,mobile,sql,php'), quick: { type: 'boolean' }, includeTests: { type: 'boolean', description: 'Also scan test files' } }, ['path']),
    run: (a, signal) => runTool('audit.js', [pathArg(a.path), ...(a.only ? [`--only=${a.only}`] : []), ...(a.quick ? ['--quick'] : []), ...(a.includeTests ? ['--include-tests'] : [])], null, { signal }) },
  { name: 'run_linters', description: 'Run installed external linters (ruff, phpstan, semgrep, ...); missing ones are skipped.', annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ target: str('Path or URL'), only: str('Comma list of linter ids'), list: { type: 'boolean', description: 'Show installed/missing + install cmds' } }),
    run: (a, signal) => a.list ? runTool('lint.js', ['--list'], null, { signal }) : (a.target ? runTool('lint.js', [guardTarget(posArg(a.target, 'target')), ...(a.only ? [`--only=${a.only}`] : [])], null, { signal }) : 'Hata: target veya list:true gerekli.') }
];

// ---------- tool modules (tools/mcp/*.js); one failing module must not take the server down ----------
const MODULE_HANDLERS = new Map();
const MODULE_TOOLS = [];
const CLEANUPS = [];
for (const mod of ['fs_tools', 'shell_tools', 'web_tools', 'browser_tools', 'agent_browser_tools', 'obscura_tools', 'dev_tools', 'integrations_tools', 'learn_tools']) {
  try {
    const m = require(path.join(TOOLS_DIR, 'mcp', mod));
    for (const t of m.tools) {
      const { handler, ...def } = t;
      MODULE_HANDLERS.set(t.name, handler);
      MODULE_TOOLS.push(def);
    }
    if (typeof m.cleanup === 'function') CLEANUPS.push(m.cleanup);
  } catch (err) {
    process.stderr.write(`[master-suite] ${mod} yüklenemedi: ${err.message}\n`);
  }
}
const BUILTIN_BY_NAME = new Map(BUILTIN.map((t) => [t.name, t]));
const LITE_META_TOOLS = [
  {
    name: 'tool_search',
    description: 'Search hidden MCP tools by keyword and return matching tool schemas.',
    annotations: RO,
    inputSchema: S({ query: str('Keyword or tool prefix') }, ['query']),
    run: (a) => {
      const q = String(a.query || '').toLowerCase();
      const hits = ALL_TOOLS.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)).slice(0, 12);
      return JSON.stringify(hits, null, 2);
    }
  },
  {
    name: 'tool_exec',
    description: 'Execute any master-suite tool discovered via tool_search by name and arguments.',
    annotations: RW,
    inputSchema: S({ name: str('Target tool name'), arguments: { type: 'object', description: 'Tool arguments object' } }, ['name']),
    run: (a, signal) => handleToolCall(posArg(a.name, 'name'), a.arguments || {}, signal)
  }
];
for (const mt of LITE_META_TOOLS) BUILTIN_BY_NAME.set(mt.name, mt);
const ALL_RAW_TOOLS = [...BUILTIN, ...MODULE_TOOLS];
const SCHEMA_BY_NAME = new Map([...ALL_RAW_TOOLS, ...LITE_META_TOOLS].map((t) => [t.name, t.inputSchema]));
const ALL_TOOLS = ALL_RAW_TOOLS.map(trimDef);
const LITE_CORE_NAMES = new Set(['route_task', 'plan_task', 'fs_read', 'fs_edit', 'fs_write', 'fs_grep', 'shell_run', 'verify_code', 'tool_search', 'tool_exec']);
const LITE_TOOLS = [...ALL_TOOLS, ...LITE_META_TOOLS.map(trimDef)].filter((t) => LITE_CORE_NAMES.has(t.name));
const LISTED_TOOLS = process.env.MASTER_SUITE_LITE === '1' ? LITE_TOOLS : ALL_TOOLS;
// tools that bound their own output (a max_chars/limit argument or a budgeted result) are not cut a second time
const EXEMPT_FROM_COMPACT = new Set(['fs_read', 'fs_grep', 'fs_glob', 'fs_list', 'get_domain_guidance', 'shell_run', 'shell_output', 'web_fetch', 'browser_read_page', 'browser_get_text', 'browser_eval', 'browser_network', 'obscura_fetch']);

async function handleToolCall(name, args, signal) {
  const schema = SCHEMA_BY_NAME.get(name);
  if (!schema) throw new Error(`Bilinmeyen araç: ${name}`);
  const norm = normalizeArgs(schema, args);
  if (norm.error) return fail(`Geçersiz argüman: ${norm.error}`);
  if (BUILTIN_BY_NAME.has(name)) return BUILTIN_BY_NAME.get(name).run(norm.args, signal);
  return MODULE_HANDLERS.get(name)(norm.args, signal);
}

function toContent(name, result) {
  let content;
  let isError = false;
  if (result && typeof result === 'object' && Array.isArray(result.content)) {
    content = result.content;
    isError = Boolean(result.isError);
  } else {
    const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
    content = [{ type: 'text', text: text === undefined ? '' : text }];
  }
  if (!EXEMPT_FROM_COMPACT.has(name)) content = content.map((c) => (c.type === 'text' ? { ...c, text: compact(c.text, name) } : c));
  return { content, ...(isError ? { isError: true } : {}) };
}

// ---------- JSON-RPC stdio transport (stdout is protocol only) ----------
const rl = readline.createInterface({ input: process.stdin, terminal: false });
const inflight = new Map(); // request id -> AbortController of a running tools/call
const active = new Set(); // promises of lines being processed (drained on stdin close)

const okResp = (id, result) => ({ jsonrpc: '2.0', id, result });
const errResp = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const validId = (id) => typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));

function send(payload) {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

/** Handles ONE message. Resolves the response object, or null when none is due (notification, cancelled call). Never rejects. */
async function handleMessage(msg) {
  if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) return errResp(null, -32600, 'Invalid Request');
  const { id, method, params } = msg;
  if (typeof method !== 'string') {
    if (id !== undefined && ('result' in msg || 'error' in msg)) return null; // a client reply to a server request: nothing to answer
    return errResp(validId(id) ? id : null, -32600, 'Invalid Request: method missing');
  }
  if (id === undefined) { // notification
    if (method === 'notifications/cancelled' && params && typeof params === 'object') {
      const ctrl = inflight.get(params.requestId) || inflight.get(String(params.requestId)) || inflight.get(Number(params.requestId));
      if (ctrl) ctrl.abort();
    }
    return null;
  }
  if (!validId(id)) return errResp(null, -32600, 'Invalid Request: id must be a string or number');
  try {
    switch (method) {
      case 'initialize': {
        const asked = params && typeof params === 'object' ? params.protocolVersion : undefined;
        return okResp(id, {
          protocolVersion: SUPPORTED_PROTOCOLS.includes(asked) ? asked : SUPPORTED_PROTOCOLS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'master-suite-mcp-server', version: SERVER_VERSION }
        });
      }
      case 'ping': return okResp(id, {});
      case 'tools/list': return okResp(id, { tools: LISTED_TOOLS });
      // not declared in capabilities, but answered empty so a probing client never sees an error
      case 'resources/list': return okResp(id, { resources: [] });
      case 'prompts/list': return okResp(id, { prompts: [] });
      case 'tools/call': {
        if (!params || typeof params !== 'object' || typeof params.name !== 'string') return errResp(id, -32602, 'Invalid params: name (string) required');
        const ctrl = new AbortController();
        inflight.set(id, ctrl);
        let result;
        try {
          result = toContent(params.name, await handleToolCall(params.name, params.arguments, ctrl.signal));
        } catch (err) {
          result = { content: [{ type: 'text', text: `Hata: ${err && err.message ? err.message : err}` }], isError: true };
        } finally {
          inflight.delete(id);
        }
        return ctrl.signal.aborted ? null : okResp(id, result); // spec: no response for a cancelled request
      }
      default:
        return errResp(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    return errResp(id, -32603, `Internal error: ${err && err.message ? err.message : err}`);
  }
}

async function handleLine(trimmed) {
  let msg;
  try { msg = JSON.parse(trimmed); } catch { send(errResp(null, -32700, 'Parse error')); return; }
  if (Array.isArray(msg)) { // JSON-RPC batch (2025-03-26): one array reply, or nothing when only notifications were sent
    if (!msg.length) { send(errResp(null, -32600, 'Invalid Request: empty batch')); return; }
    const replies = (await Promise.all(msg.map(handleMessage))).filter(Boolean);
    if (replies.length) send(replies);
    return;
  }
  const reply = await handleMessage(msg);
  if (reply) send(reply);
}

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  const p = handleLine(trimmed).catch((err) => { process.stderr.write(`[master-suite] satır işlenemedi: ${err && err.stack ? err.stack : err}\n`); });
  active.add(p);
  p.finally(() => active.delete(p));
});

rl.on('close', () => {
  let exiting = false;
  const done = () => {
    if (exiting) return;
    exiting = true;
    for (const fn of CLEANUPS) { try { fn(); } catch { /* best effort */ } }
    const bail = setTimeout(() => process.exit(0), 1000);
    bail.unref();
    process.stdout.write('', () => process.exit(0));
  };
  if (!active.size) { done(); return; }
  // the client closed stdin but sent requests: let them answer (bounded), then stop whatever still runs
  const timer = setTimeout(() => { for (const c of inflight.values()) c.abort(); done(); }, DRAIN_MS);
  Promise.allSettled([...active]).then(() => { clearTimeout(timer); done(); });
});

// old spill logs (> 1 day) are removed at start
try {
  for (const f of fs.readdirSync(SPILL_DIR)) {
    const p = path.join(SPILL_DIR, f);
    if (Date.now() - fs.statSync(p).mtimeMs > 86400000 && f.endsWith('.log')) fs.unlinkSync(p);
  }
} catch { /* no spill dir yet */ }
