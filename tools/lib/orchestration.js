'use strict';

/**
 * Shared engine for route.js, project.js (plan templates) and validate.js (orchestration integrity).
 * Everything here is deterministic and costs zero model tokens; the model only reads the compact card.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const META_DOMAINS = new Set(['qa', 'project-manager']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', 'bin', 'obj', '.git', '__pycache__', 'target', 'vendor', 'release', '.idea', '.vs', 'storage', 'cache']);

let cached = null;
function load() {
  if (cached) return cached;
  const o = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema', 'orchestration.json'), 'utf8'));
  const hidden = (k, v) => Object.defineProperty(o, k, { value: v, enumerable: false });
  hidden('agentById', new Map(o.agents.map((a) => [a.id, a])));
  hidden('domainById', new Map(o.domains.map((d) => [d.id, d])));
  hidden('templateById', new Map(o.planTemplates.map((t) => [t.id, t])));
  hidden('intentById', new Map(o.intents.map((i) => [i.id, i])));
  cached = o;
  return o;
}

/** Plugin subagents are dispatched under their scoped name plugin-name:agent-name (code.claude.com/docs/en/sub-agents). */
let pluginName = null;
function pluginId() {
  if (!pluginName) {
    try { pluginName = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'plugin.json'), 'utf8')).name; } catch { /* default below */ }
    pluginName = pluginName || 'master-suite';
  }
  return pluginName;
}
/** Scoped name includes the domain folder of agents/<dir>/<id>.md: plugin:dir:id (as listed by the Agent tool). */
function agentRef(id, o) {
  if (id === 'main' || String(id).includes(':')) return id;
  const m = o && o.agentById && o.agentById.get(id) && /^agents\/([^/]+)\/[^/]+\.md$/.exec(o.agentById.get(id).path || '');
  return m ? `${pluginId()}:${m[1]}:${id}` : `${pluginId()}:${id}`;
}

/** Turkish-aware lowercase + diacritic fold so "Şema", "ŞEMA" and "sema" all match; NFC first so decomposed (macOS/clipboard) text folds too. */
function fold(s) {
  return String(s || '').normalize('NFC')
    .replace(/İ/g, 'i').replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
}
/** Word tokens; a sentence-final "." (or a trailing "/" or "-") is not part of the word, so "fix." == "fix". */
function tokenize(folded) {
  return (folded.match(/\.?[a-z0-9][a-z0-9+#./-]*/g) || []).map((t) => t.replace(/[./-]+$/, ''));
}

/** Prefix matching (Turkish suffixes) must not fire on unrelated words that merely start with a keyword. */
const NOT_PREFIX = {
  compose: /^composer/, sema: /^semant/, rest: /^rest(?:art|or|ric|aur)/, react: /^reacti/, express: /^expressi/,
  java: /^javascript/, sqli: /^sqlit/, secret: /^secreta/, form: /^form(?:at|al|er|ul)/, plan: /^plan(?:et|t)/,
  profil: /^profil(?:e|es|i|ler|leri|in|ini|inde|ine)$/
};

/**
 * One keyword vs the folded task text. Short words must match a whole token; longer ones match a token prefix
 * (Turkish suffixes) unless NOT_PREFIX vetoes the token. strictDot: a prefix that is followed by "." is a file
 * name ("index.php", "route.php"), not the word, so it does not count (intent scoring); domain aliases pass false
 * so "Alpine.js" / "node.js" still name their stack.
 */
function hit(kw, folded, tokens, strictDot = false) {
  if (/[^a-z0-9]/.test(kw)) {
    for (let i = folded.indexOf(kw); i >= 0; i = folded.indexOf(kw, i + 1)) if (i === 0 || !/[a-z0-9]/.test(folded[i - 1])) return true;
    return false;
  }
  if (kw.length <= 3) return tokens.includes(kw);
  const veto = NOT_PREFIX[kw];
  return tokens.some((t) => {
    if (kw === 'error' || kw === 'exception') { if (t.endsWith(kw) && t !== 'terror') return true; } // NullReferenceException, UnicodeDecodeError
    return t.startsWith(kw) && !(strictDot && t[kw.length] === '.') && !(veto && veto.test(t));
  });
}

function scoreIntents(task) {
  const o = load();
  const folded = fold(task).replace(/\bhttps?:\/\//g, ' '); // the scheme word must not fire the "https" deploy keyword
  const tokens = tokenize(folded);
  const scored = o.intents.map((it, idx) => {
    let hits = it.keywords.filter((k) => hit(k, folded, tokens, true));
    // A web art-direction command must not hijack professional API/database work.
    if (it.id === 'premium-web-design') {
      const explicit = /^\/?profesyonel$/.test(folded.trim()) || /^\/profesyonel(?:\s|$)/.test(folded.trim()) || folded.includes('premium-web-art-director');
      const webContext = /\b(?:html|css|web|site|sayfa|frontend|arayuz)[a-z]*\b/.test(folded);
      const visualDesign = /\btasarim[a-z]*\b/.test(folded) && !/\b(?:api|veritabani|database|sql|backend|mimari|architecture)[a-z]*\b/.test(folded);
      if (!explicit && !webContext && !visualDesign) hits = [];
    }
    // a phrase ("urun aciklamasi") is stronger evidence than one bare word
    return { intent: it, idx, score: hits.reduce((n, k) => n + k.trim().split(/\s+/).length, 0), hits };
  });
  // equal evidence: the symptom (fix-bug) beats a topical intent, then declaration order
  const rank = (s) => (s.intent.id === 'fix-bug' ? -1 : s.idx);
  scored.sort((a, b) => b.score - a.score || rank(a) - rank(b));
  return scored;
}

const cmdRegexCache = new Map();
/** "/net" must not match "/network" or "src/net": whole-word, not preceded by an alphanumeric. */
function commandRegExp(c) {
  let re = cmdRegexCache.get(c);
  if (!re) { re = new RegExp('(^|[^a-z0-9])' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])'); cmdRegexCache.set(c, re); }
  return re;
}
const FILE_TOKEN = /^[a-z0-9_./+-]*\.[a-z0-9]{1,6}$|^(?:dockerfile|makefile|\.htaccess)$/;

function scoreDomainsFromText(task) {
  const o = load();
  const folded = fold(task).replace(/https?:\/\/\S+/g, ' url '); // a URL must not trigger domain aliases (https -> devops)
  const tokens = tokenize(folded);
  const fileTokens = tokens.filter((t) => FILE_TOKEN.test(t)); // login.php, Program.cs, main.py, Dockerfile name their domain
  const out = [];
  for (const d of o.domains) {
    let score = 0;
    for (const a of d.aliases) if (hit(a, folded, tokens)) score++;
    for (const c of d.commands) if (commandRegExp(c).test(folded)) score += 2;
    if (fileTokens.some((t) => fileMatchesDomain(d, t))) score += 2;
    if (score) out.push({ id: d.id, score });
  }
  // Responsive web work is not native app development merely because it says mobile/mobil.
  const webContext = out.some((d) => d.id === 'html');
  const nativeMobile = /\b(?:android|ios|apk|kotlin|swift|swiftui|flutter|jetpack|composable)\b|\/mobile(?:\s|$)|\.(?:kt|kts|swift|gradle)\b/.test(folded);
  const scoped = webContext && !nativeMobile ? out.filter((d) => d.id !== 'mobile') : out;
  return scoped.sort((a, b) => b.score - a.score);
}

const globCache = new Map();
/** Lower-case globs are case-insensitive; a glob with capitals ("*Test.php") is case-sensitive so Latest.php is not a test. */
function globToRegExp(glob) {
  let re = globCache.get(glob);
  if (!re) {
    re = new RegExp('^' + glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', /[A-Z]/.test(glob) ? '' : 'i');
    globCache.set(glob, re);
  }
  return re;
}

/** Path keywords that also occur inside unrelated names: composer.json is not "compose", docker-compose.yml is not Jetpack Compose. */
const PATH_KEYWORD_VETO = { compose: /composer|docker[-_]compose/g };

function fileMatchesDomain(domain, filePath) {
  const t = domain.triggers;
  if (!t) return false;
  const norm = filePath.replace(/\\/g, '/');
  const baseOrig = norm.slice(norm.lastIndexOf('/') + 1);
  const base = baseOrig.toLowerCase();
  for (const e of t.extensions || []) {
    if (e.includes('*')) { if (globToRegExp(e).test(/[A-Z]/.test(e) ? baseOrig : base)) return true; }
    else if (base.endsWith(e.toLowerCase())) return true;
  }
  const tail = norm.split('/').slice(-3).join('/').toLowerCase();
  return (t.keywords || []).some((k) => {
    const kl = k.toLowerCase();
    const veto = PATH_KEYWORD_VETO[kl];
    return (veto ? tail.replace(veto, ' ') : tail).includes(kl);
  });
}

/** A path that does not exist yet (new file) still votes by its name when it looks like a file. */
function looksLikeFile(p) {
  return /\.[A-Za-z0-9]{1,8}$/.test(p) || /^(?:dockerfile|makefile)$/i.test(path.basename(p));
}

function collectFiles(inputPaths, limit = 20000) {
  const files = [];
  const stack = [];
  for (const p of inputPaths) {
    const abs = path.resolve(p);
    let st = null;
    try { st = fs.statSync(abs); } catch { /* not on disk (yet) */ }
    if (!st) { if (looksLikeFile(p)) files.push(abs); continue; }
    if (st.isDirectory()) stack.push(abs); else files.push(abs);
  }
  while (stack.length && files.length < limit) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.isDirectory()) { if (!IGNORE_DIRS.has(e.name) && !e.name.startsWith('.')) stack.push(path.join(dir, e.name)); }
      else if (files.length < limit) files.push(path.join(dir, e.name));
    }
  }
  return files;
}

function domainsFromPaths(inputPaths) {
  const o = load();
  const counts = new Map();
  for (const f of collectFiles(inputPaths)) {
    for (const d of o.domains) if (fileMatchesDomain(d, f)) counts.set(d.id, (counts.get(d.id) || 0) + 1);
  }
  return [...counts].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n);
}

function readProfile(projectDir) {
  if (!projectDir) return null;
  try {
    let text = fs.readFileSync(path.join(projectDir, 'docs', 'proje_profili.json'), 'utf8');
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    const p = JSON.parse(text);
    return p && typeof p === 'object' && !Array.isArray(p) ? p : null;
  } catch { return null; }
}

function modelFor(agentId) {
  const o = load();
  const a = o.agentById.get(agentId);
  if (!a) return null;
  return o.tokenPolicy.tierModels[a.tier] || null;
}

// ---------------- command templates ----------------
/** Tools that take several paths in one run; every other tool gets the first path only. */
const MULTI_PATH = new Set(['verify', 'bom', 'scan', 'audit', 'security', 'ui']);
const quote = (p) => (/[\s&;|()<>^$`'"!*?#[\]{}]/.test(p) ? `"${p.replace(/"/g, '\\"')}"` : p);
/** tools/test.js runners by domain; polyglot is decided by file extension. */
const TEST_LANG = { php: 'php', net: 'net', typescript: 'ts', python: 'python', html: 'html' };
const EXT_LANG = { '.go': 'go', '.rs': 'rust' };

function testLang(domainIds, primary, paths) {
  for (const id of [primary, ...domainIds]) {
    if (TEST_LANG[id]) return TEST_LANG[id];
    if (id === 'polyglot') for (const p of paths) { const l = EXT_LANG[path.extname(p).toLowerCase()]; if (l) return l; }
  }
  return null;
}

/** Fills <yol>/<dosya>/<hedef> (quoted when needed; every path for multi-path tools) and <dil> (test.js language). */
function fill(cmd, paths, lang) {
  let out = lang ? cmd.replace(/<dil>/g, () => lang) : cmd;
  if (paths && paths.length) {
    const script = (out.match(/\btools\/([\w-]+)\.js/) || [])[1];
    const text = (MULTI_PATH.has(script) ? paths : paths.slice(0, 1)).map(quote).join(' ');
    out = out.replace(/<yol>|<dosya>|<hedef>/g, () => text);
  }
  return out;
}
const scriptOf = (cmd) => (String(cmd).match(/\btools\/([\w-]+)\.js/) || [])[1] || cmd;

/**
 * route({ task, paths, project }) -> structured dispatch card.
 */
function route({ task = '', paths = [], project = null } = {}) {
  const o = load();
  const scored = scoreIntents(task);
  const top = scored[0];
  let intent = top.score > 0 ? top.intent : null;
  let confidence = top.score >= 2 ? 'high' : top.score === 1 ? 'medium' : 'low';
  if (top.score > 0 && scored[1].score === top.score) confidence = 'low'; // a tie is not evidence
  const fromPaths = domainsFromPaths(paths);
  const fromText = scoreDomainsFromText(task);

  if (!intent) intent = o.intentById.get(paths.length ? 'new-feature' : task.trim() ? 'explain' : 'status');

  const profile = readProfile(project || process.cwd());
  let domainIds = [];
  const push = (id) => { if (id && o.domainById.has(id) && !domainIds.includes(id)) domainIds.push(id); };
  fromPaths.forEach((d) => push(d.id));
  fromText.forEach((d) => push(d.id));
  let domainSource = domainIds.length ? (fromPaths.length ? 'paths' : 'text') : '';
  if (!domainIds.length) { (intent.domains || []).forEach(push); if (domainIds.length) domainSource = 'intent'; }
  if (profile && Array.isArray(profile.domains) && !domainIds.some((d) => !META_DOMAINS.has(d))) {
    profile.domains.slice(0, 2).forEach(push);
    domainSource = domainSource ? domainSource + '+profile' : 'profile';
  }
  // the intent's own domains come first (a SEO or DB task on a mixed directory is not a PHP task)
  const nonMeta = domainIds.filter((d) => !META_DOMAINS.has(d));
  const preferred = nonMeta.filter((d) => (intent.domains || []).includes(d));
  const primary = preferred[0] || nonMeta[0] || domainIds[0] || null;
  const primaryDomain = primary ? o.domainById.get(primary) : null;

  // lead agent: with no detected domain the main session works and the lean verifier only supports
  let leadId = null;
  if (intent.lead === '@domain') leadId = primaryDomain ? primaryDomain.agent : null;
  else if (intent.lead !== 'main') leadId = intent.lead;
  if (intent.leadByDomain) leadId = intent.leadByDomain[primary] || intent.leadByDomain.default || leadId;
  if (leadId && !o.agentById.has(leadId)) leadId = null;
  const supportIds = (intent.support || []).filter((id) => o.agentById.has(id) && id !== leadId);

  // plan mode: widen when many domains are involved
  let plan = { mode: intent.plan.mode, template: intent.plan.template || null };
  if (nonMeta.length >= 3 && plan.mode !== 'pm') plan = { mode: 'pm', template: plan.template || 'project' };

  // modules to read (skills/-relative)
  const modules = [...(intent.modules || [])];
  if (!modules.length && primaryDomain && intent.lead !== 'main') {
    let m = primaryDomain.module;
    if (primaryDomain.moduleByExt && paths[0]) m = primaryDomain.moduleByExt[path.extname(paths[0]).toLowerCase()] || m;
    if (m) modules.push(m);
  }
  // Automatically apply web art direction to normal HTML/UI implementation requests.
  // Keep bugfix, SEO-only, backend and native UI requests on their existing routes.
  const webSurface = primary === 'html' || (primary === 'ui-ux' && !domainIds.some((id) => ['net', 'mobile'].includes(id)));
  const taskText = fold(task);
  const metadataOnly = /\b(?:seo|meta|canonical|sitemap|robots|json-ld)[a-z]*\b/.test(taskText) && !/\b(?:tasarla|tasarim|yeniden|redesign|layout|stil|gorsel|theme|tema)[a-z]*\b/.test(taskText);
  if (webSurface && !metadataOnly && ['ui-build', 'new-feature'].includes(intent.id)) {
    const artDirector = 'code/html/premium-web-art-director/SKILL.md';
    if (!modules.includes(artDirector)) modules.unshift(artDirector);
  }
  if (intent.protocols) {
    const addProtocol = (key) => { const m = `qa/protocols/${key}normaltest.md`; if (!modules.includes(m)) modules.push(m); };
    for (const id of domainIds) {
      const d = o.domainById.get(id);
      if (!d) continue;
      if (d.protocol) addProtocol(d.protocol);
      else if (d.moduleByExt) { // polyglot: the protocol is named after the language module (go.md -> gonormaltest.md)
        for (const p of paths) {
          const m = d.moduleByExt[path.extname(p).toLowerCase()];
          const key = m ? path.basename(m, '.md') : null;
          if (key && fs.existsSync(path.join(ROOT, 'skills', 'qa', 'protocols', `${key}normaltest.md`))) addProtocol(key);
        }
      }
    }
  }

  // rules to read (never the whole folder): the intent's own domains first, at most 2 files then
  const rules = [];
  const hints = intent.ruleHints || [];
  const ruleCap = preferred.length ? 2 : 3;
  for (const id of preferred.length ? preferred : (nonMeta.length ? nonMeta : domainIds)) {
    const d = o.domainById.get(id);
    if (!d || !d.rules.length) continue;
    const picked = hints.length ? d.rules.filter((r) => hints.some((h) => r.includes(h))) : [];
    rules.push(...(picked.length ? picked : [d.rules[0]]));
    if (rules.length >= ruleCap) break;
  }

  // Shared design rules apply only to web design/review routes.
  if (webSurface && !metadataOnly && modules.some(m => m === 'code/html/premium-web-art-director/SKILL.md' || m.startsWith('code/html/design/') || (intent.id === 'ui-ux-audit' && m === 'design/ui-ux/SKILL.md'))) {
    if (!rules.includes('rules/design/design.md')) rules.push('rules/design/design.md');
    if (intent.id === 'ui-ux-audit' && !modules.includes('code/html/design/review.md')) modules.push('code/html/design/review.md');
  }

  // tools and verification
  const lead = leadId ? o.agentById.get(leadId) : null;
  const verifier = lead || (intent.lead === '@domain' ? o.agentById.get('zero-error-verifier') : null);
  const lang = testLang(domainIds, primary, paths);
  const tools = [];
  for (const t of intent.tools || []) {
    const c = fill(t, paths, lang);
    if (/<dil>/.test(c) && nonMeta.length) continue; // tools/test.js has no runner for this domain: the protocol module covers it
    if (!tools.includes(c)) tools.push(c);
  }
  if (!tools.length && leadId && primaryDomain && primaryDomain.tools[0]) tools.push(fill(`node ${primaryDomain.tools[0]} <yol>`, paths));
  // verification = the primary domain's own tools (never another language's compile commands); only real
  // `node tools/x.js` commands, never project.js (it is not a verifier), test.js only with a resolved language
  let verify = [];
  if (verifier && !/audit$/.test(intent.id)) {
    const domainTools = primaryDomain ? primaryDomain.tools.filter((t) => t !== 'tools/project.js' && t !== 'tools/design.js') : [];
    const templates = domainTools.length
      ? [...(primary === 'php' ? ['node tools/bom.js --fix <yol>'] : []), ...domainTools.map((t) => (t === 'tools/test.js' ? 'node tools/test.js <dil> <yol>' : `node ${t} <yol>`))]
      : (lead && lead.id !== 'project-manager' ? lead : o.agentById.get('zero-error-verifier')).runs;
    verify = [...new Set(templates
      .filter((t) => /^node tools\/[\w-]+\.js(\s|$)/.test(t) && !/^node tools\/project\.js\b/.test(t) && !/[|[]/.test(t))
      .map((t) => fill(t, paths, lang))
      .filter((c) => !(/<dil>/.test(c) && /^node tools\/test\.js\b/.test(c))))].slice(0, 4);
  }

  // cross-boundary rules that apply: specific rules first, the generic multi-domain rule only as a fallback; none on lean cards
  let crossRules = [];
  if (intent.tokenMode !== 'lean') {
    const applies = (r) => {
      const min = r.minMatch || 0;
      if (!min) return false; // global reminders live in workflow, not on every card
      const count = r.domains ? r.domains.filter((d) => domainIds.includes(d)).length : domainIds.length;
      return count >= min;
    };
    const pmOnly = (r) => leadId === 'project-manager' && r.domains && r.domains.length === 1 && r.domains[0] === 'project-manager'; // the Plan line already says it
    const specific = o.routing_rules.filter((r) => r.domains && applies(r) && !pmOnly(r));
    crossRules = specific.length ? specific : o.routing_rules.filter((r) => !r.domains && applies(r));
    crossRules = crossRules.slice(0, 2);
  }

  const complexityScore = Math.min(10,
    (nonMeta.length * 2) +
    (paths.length >= 4 ? 2 : paths.length >= 2 ? 1 : 0) +
    (['new-feature', 'refactor', 'security-audit', 'ui-ux-audit'].includes(intent.id) ? 2 : 1) +
    (task.length > 120 ? 1 : 0)
  );
  const swarmRecommended = complexityScore >= 5 || nonMeta.length >= 2 || paths.length >= 4;
  const parallelRoles = [...new Set([leadId, ...supportIds].filter(Boolean))];

  // Engine 1 <-> Engine 3 + Command Brain bridge: attach top <=3 lessons & <=3 directives (cache-stable order, zero seed side effects)
  let lessons = [];
  let directives = [];
  try {
    const brain = require('./brain');
    lessons = brain.selectLessonsForContext({
      domain: primary || '',
      domains: domainIds,
      query: task,
      projectDir: project || process.cwd(),
      limit: 3,
      noSeed: true,
    }).map((x) => ({
      id: x.lesson.id,
      category: x.lesson.category,
      scope: x.lesson._scope || 'global',
      symptom: x.lesson.symptom,
      fix: x.lesson.fix,
    }));
    directives = brain.selectDirectivesForContext({
      domains: domainIds,
      query: task,
      projectDir: project || process.cwd(),
      limit: 3,
    }).map((d) => ({
      id: d.id,
      scope: d._scope,
      category: d.category,
      text: d.text,
    }));
  } catch { /* optional memory lookup must never break routing */ }

  const gapHint = confidence === 'low' && task.trim().length >= 6 && intent.id !== 'status'
    ? `node tools/brain_gap.js --check "${task.trim().replace(/"/g, '').slice(0, 60)}"`
    : null;

  return {
    task: task.trim().slice(0, 160),
    intent: { id: intent.id, title: intent.title, hits: top.score > 0 ? top.hits : [], confidence },
    domains: domainIds,
    domainSource,
    primary,
    stack: profile && profile.stack ? profile.stack : null,
    lead: leadId ? { id: leadId, type: agentRef(leadId, o), model: modelFor(leadId), tier: o.agentById.get(leadId).tier } : null,
    support: supportIds.map((id) => ({ id, type: agentRef(id, o), model: modelFor(id) })),
    complexity: {
      score: complexityScore,
      level: complexityScore >= 7 ? 'high' : complexityScore >= 4 ? 'medium' : 'low',
      swarmRecommended,
      parallelRoles
    },
    skill: primary ? `${pluginId()}:${primary}` : null,
    modules,
    rules,
    tools,
    verify,
    plan,
    tokenMode: intent.tokenMode,
    crossRules: crossRules.map((r) => ({ condition: r.condition, action: r.action })),
    gates: o.qualityGates.map((g) => g.id),
    profileUsed: Boolean(profile),
    directives,
    lessons,
    gapHint
  };
}

/** Compact text card (<= tokenPolicy.caps.cardLines). Agents are shown under their dispatchable scoped name. */
function renderCard(c) {
  const o = load();
  const L = [];
  const dom = c.domains.length ? c.domains.join(',') : '-';
  const ref = (a) => `${a.type || a.id}${a.model ? ' [' + a.model + ']' : ''}`;
  L.push(`ROUTE intent=${c.intent.id} (${c.intent.confidence}) | domains=${dom}${c.domainSource ? ' [' + c.domainSource + ']' : ''}${c.stack ? ' | stack=' + c.stack : ''}`);
  L.push(`Lead: ${c.lead ? ref(c.lead) : 'main (no sub-agent)'}${c.support.length ? ' | Support: ' + c.support.map(ref).join(', ') : ''}`);
  if (c.modules.length) L.push('Read: skills/' + c.modules.join(', skills/') + ' (file only; do not load the hub skill)');
  L.push(`Rules: ${c.rules.length ? c.rules.join(', ') : '-'} (+ always-on rules/core.md; nothing else)`);
  const tools = c.tools.filter((t) => !(c.plan.mode === 'pm' && /\bplan_task\b/.test(t))); // the Plan line already names plan_task
  if (tools.length) L.push(`Tools: ${tools.join(' | ')}`);
  const listed = new Set(c.tools.map(scriptOf));
  const verify = c.verify.filter((v) => !listed.has(scriptOf(v))).slice(0, 3); // card shows what Tools: does not already run
  if (verify.length && c.plan.mode !== 'pm') L.push(`Verify: ${verify.join(' ; ')}`);
  if (c.plan.mode === 'none') L.push('Plan: none - act directly, verify, no plan/devir files.');
  else if (c.plan.mode === 'inline') L.push(`Plan: inline [${c.plan.template}] - run plan_task for the numbered list (keep it in chat).`);
  else L.push(`Plan: PM [${c.plan.template}] - dispatch project-manager: plan_task {write:true} -> docs/plan.md, then follow it.`);
  for (const r of c.crossRules) L.push(`Cross: ${r.action.length > 170 ? r.action.slice(0, r.action.lastIndexOf(';', 170) > 60 ? r.action.lastIndexOf(';', 170) : 170) + ' ...' : r.action}`);
  L.push(`Gates: ${c.gates.join(', ')} | mode=${c.tokenMode}`);
  if (c.complexity && c.complexity.swarmRecommended) L.push(`Swarm: recommended (score=${c.complexity.score}/10, roles=${c.complexity.parallelRoles.join('+') || 'lead'})`);
  if (Array.isArray(c.directives) && c.directives.length) {
    const dCap = Math.max(0, Math.min(2, o.tokenPolicy.caps.cardLines - L.length - 1));
    for (const d of c.directives.slice(0, dCap)) {
      L.push(`Directive [${d.scope}/${d.category}]: ${String(d.text || '').slice(0, 95)}`);
    }
  }
  if (Array.isArray(c.lessons) && c.lessons.length) {
    const cap = Math.max(0, o.tokenPolicy.caps.cardLines - L.length - (c.gapHint || c.intent.confidence === 'low' ? 1 : 0));
    const shown = c.lessons.slice(0, Math.min(3, cap));
    for (const l of shown) {
      L.push(`Lesson [${l.category}${l.scope === 'project' ? '·proj' : ''}]: ${String(l.symptom || '').slice(0, 60)} -> ${String(l.fix || '').slice(0, 80)}`);
    }
  }
  if (c.intent.confidence === 'low') L.push(`Note: low confidence - state intent in one line${c.gapHint ? `; check skill gap: ${c.gapHint}` : ''}.`);
  return L.slice(0, o.tokenPolicy.caps.cardLines).join('\n');
}

/** Expand a plan template for a card. Returns { title, template, phases:[{id,title,owner,steps,gate}], lines:[...] }. Line owners are scoped agent names. */
function buildPlan(card, templateId, taskTitle) {
  const o = load();
  const tpl = o.templateById.get(templateId || card.plan.template || 'feature');
  if (!tpl) throw new Error('Unknown plan template: ' + templateId);
  const verifyText = card.verify.join(' ; ');
  const leadId = card.lead ? card.lead.id : 'main';
  const phases = tpl.phases.map((ph) => {
    const owner = ph.owner === '@lead' ? leadId : ph.owner;
    return { id: ph.id, title: ph.title, owner, steps: ph.steps.map((s) => s.replace('{verify}', () => verifyText || 'node tools/verify.js <yol>')), gate: ph.gate };
  });
  const withGates = card.plan.mode === 'pm';
  const lines = [];
  for (const ph of phases) {
    for (const s of ph.steps) lines.push(`[${agentRef(ph.owner, o)}] ${ph.title}: ${s}`);
    if (withGates) lines.push(`✔ Kapı (${ph.title}): ${ph.gate}`);
  }
  return { title: (taskTitle || card.task || tpl.title).slice(0, 90), template: tpl.id, mode: card.plan.mode, phases, lines };
}

module.exports = { ROOT, META_DOMAINS, load, fold, tokenize, hit, scoreIntents, scoreDomainsFromText, domainsFromPaths, fileMatchesDomain, collectFiles, readProfile, route, renderCard, buildPlan, modelFor, fill, agentRef };
