/**
 * Shared deterministic brain core for master-suite (6-engine architecture).
 * Single source of truth for hybrid memory (global + project), domain aliases,
 * Jaccard similarity, multi-session promotion, cache-stable sorting and hygiene checks.
 * Zero external dependencies; UTF-8 without BOM.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const SEED_LESSONS = [
  {
    id: 'http3-quic-idle-stall',
    category: 'network',
    symptom: 'Sayfa gecislerinde bir kac dakika bekledikten sonra sekme donup takiliyor',
    root_cause: 'Nginx/Plesk Alt-Svc h3=:443 basligi tarayiciyi UDP/QUIC protokolune geciriyor ve NAT/firewall idle timeout sonrasi baglanti dusuyor',
    fix: 'plesk bin http3_pref --disable -nginx ile HTTP/3 kapatilir ve Alt-Svc: clear gonderilir',
    hits: 1,
    sessions: ['seed'],
    downvotes: 0,
    archived: false,
  },
  {
    id: 'php-session-status-after-close',
    category: 'php',
    symptom: 'Oturum acik olmasina ragmen header veya sayfa kullanici menusunu misafir gibi gosteriyor',
    root_cause: 'session_write_close() sonrasi session_status() PHP_SESSION_NONE doner ve cache public basligi tarayicida eski sayfayi tutar',
    fix: 'Headerda $_SESSION user_id/admin_id kontrol et ve girisli kullanicida Cache-Control: private, no-cache, must-revalidate gonder',
    hits: 1,
    sessions: ['seed'],
    downvotes: 0,
    archived: false,
  },
  {
    id: 'oauth-www-redirect-mismatch',
    category: 'auth',
    symptom: 'Google OAuth Hata 400: redirect_uri_mismatch',
    root_cause: 'Site www olmadan acildiginda callback URLsi wwwsuz uretiliyor ancak Console kaydi www ile tanimli',
    fix: 'Sunucuda non-www -> www 301 yonlendirmesi aktif edilip redirect_uri tek kanonik hosta sabitlenir',
    hits: 1,
    sessions: ['seed'],
    downvotes: 0,
    archived: false,
  },
];

// Domain aliases: maps orchestration domain ids to lesson category equivalents
const DOMAIN_ALIASES = {
  php: ['php', 'wordpress-php8', 'wordpress', 'laravel', 'symfony', 'auth', 'session', 'bom'],
  net: ['net', 'dotnet', 'csharp', 'cs', 'wpf', 'xaml', 'efcore', 'aspnet'],
  html: ['html', 'css', 'bootstrap', 'seo', 'ui', 'ui-ux', 'frontend', 'web', 'dom', 'a11y', 'bom'],
  'ui-ux': ['ui-ux', 'ui', 'ux', 'design', 'a11y', 'css', 'html', 'bootstrap'],
  backend: ['backend', 'api', 'sql', 'db', 'database', 'mysql', 'postgres', 'auth', 'oauth', 'security', 'network', 'rest', 'graphql'],
  typescript: ['typescript', 'ts', 'javascript', 'js', 'node', 'nodejs', 'react', 'vue', 'angular', 'nextjs'],
  python: ['python', 'py', 'django', 'flask', 'fastapi', 'pytest'],
  rust: ['rust', 'cargo', 'rs'],
  mobile: ['mobile', 'android', 'kotlin', 'swift', 'ios', 'flutter'],
  devops: ['devops', 'docker', 'kubernetes', 'k8s', 'nginx', 'plesk', 'network', 'zpanel-os-updates', 'isolation-permissions', 'ci', 'deploy', 'ssl', 'tls'],
  polyglot: ['polyglot', 'go', 'java', 'cpp', 'c'],
  qa: ['qa', 'test', 'testing', 'playwright', 'cypress', 'jest', 'pytest'],
  content: ['content', 'seo', 'copywriting'],
  security: ['security', 'auth', 'oauth', 'csrf', 'xss', 'sqli', 'secret', 'isolation-permissions'],
  architecture: ['architecture', 'design', 'backend', 'solid'],
  release: ['release', 'devops', 'ci', 'deploy'],
  observability: ['observability', 'telemetry', 'logging', 'metrics'],
  performance: ['performance', 'network', 'cache', 'sql'],
  'ai-reliability': ['ai-reliability', 'reliability', 'qa', 'hallucination'],
  'project-manager': ['project-manager', 'pm', 'plan', 'handoff'],
};

const REVERSE_ALIAS = new Map();
for (const [dom, list] of Object.entries(DOMAIN_ALIASES)) {
  for (const a of list) {
    if (!REVERSE_ALIAS.has(a)) REVERSE_ALIAS.set(a, new Set());
    REVERSE_ALIAS.get(a).add(dom);
  }
}

const noBom = (s) => (s && s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

function globalStoreDir() {
  return process.env.MASTER_SUITE_HOME
    ? path.resolve(process.env.MASTER_SUITE_HOME)
    : path.join(os.homedir(), '.master-suite');
}

function projectStoreDir(projectDir) {
  return path.join(projectDir ? path.resolve(projectDir) : process.cwd(), '.master-suite');
}

function currentSessionId(explicit) {
  if (explicit && String(explicit).trim()) return String(explicit).trim().slice(0, 64);
  const env = process.env.MASTER_SUITE_SESSION_ID
    || process.env.CLAUDE_SESSION_ID
    || process.env.CODEX_THREAD_ID
    || process.env.GEMINI_SESSION_ID;
  if (env && String(env).trim()) return String(env).trim().slice(0, 64);
  return `day-${new Date().toISOString().slice(0, 10)}`;
}

function normalizeText(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function trigrams(text) {
  const s = ` ${normalizeText(text)} `;
  const set = new Set();
  for (let i = 0; i <= s.length - 3; i++) {
    set.add(s.slice(i, i + 3));
  }
  return set;
}

function jaccard(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function distinctSessions(lesson) {
  if (Array.isArray(lesson.sessions) && lesson.sessions.length) {
    return [...new Set(lesson.sessions.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  // Legacy records written before sessions[] existed count as 1 unverified session
  return ['legacy'];
}

function shouldPromote(lesson) {
  if (!lesson || lesson.archived) return false;
  if ((Number(lesson.downvotes) || 0) > 0) return false;
  return distinctSessions(lesson).length >= 2;
}

function isSuppressed(lesson) {
  if (!lesson) return true;
  if (lesson.archived) return true;
  if ((Number(lesson.downvotes) || 0) >= 2) return true;
  return false;
}

function isStale(lesson, maxAgeDays = 90, nowMs = Date.now()) {
  if (!lesson || lesson.archived) return false;
  const raw = lesson.last_used_at || lesson.updated_at || lesson.created_at;
  if (!raw) return false;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return false;
  const ageDays = (nowMs - ts) / (24 * 3600 * 1000);
  return ageDays >= maxAgeDays && (Number(lesson.hits) || 1) <= 1 && distinctSessions(lesson).length < 2;
}

function normalizeLesson(raw, scope) {
  const obj = { ...raw };
  obj.id = String(obj.id || `${normalizeText(obj.category || 'genel').replace(/\s+/g, '-')}-${Date.now().toString(36)}`);
  obj.category = String(obj.category || 'genel').trim();
  obj.symptom = String(obj.symptom || '').trim();
  obj.root_cause = String(obj.root_cause || '').trim();
  obj.fix = String(obj.fix || '').trim();
  obj.hits = Math.max(1, Number(obj.hits) || 1);
  obj.downvotes = Math.max(0, Number(obj.downvotes) || 0);
  obj.archived = Boolean(obj.archived);
  obj.used_count = Math.max(0, Number(obj.used_count) || 0);
  if (Array.isArray(obj.sessions)) {
    obj.sessions = [...new Set(obj.sessions.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  if (scope) obj._scope = scope;
  return obj;
}

function loadLessons(scope = 'global', projectDir = null, opts = {}) {
  if (scope === 'project') {
    const file = path.join(projectStoreDir(projectDir), 'lessons.json');
    try {
      if (!fs.existsSync(file)) return [];
      const parsed = JSON.parse(noBom(fs.readFileSync(file, 'utf8')));
      return Array.isArray(parsed) ? parsed.map((l) => normalizeLesson(l, 'project')) : [];
    } catch {
      return [];
    }
  }
  const dir = globalStoreDir();
  const file = path.join(dir, 'lessons.json');
  try {
    if (!fs.existsSync(file)) {
      if (opts.noSeed) return [];
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(SEED_LESSONS, null, 2), 'utf8');
      return SEED_LESSONS.map((l) => normalizeLesson(l, 'global'));
    }
    const parsed = JSON.parse(noBom(fs.readFileSync(file, 'utf8')));
    return Array.isArray(parsed) ? parsed.map((l) => normalizeLesson(l, 'global')) : [];
  } catch {
    return [];
  }
}

function writePromotedRules(dir, clean) {
  const promoted = clean
    .filter(shouldPromote)
    .sort((a, b) => a.id.localeCompare(b.id));
  const outFile = path.join(dir, 'promoted_rules.md');
  if (!promoted.length) {
    if (fs.existsSync(outFile)) {
      fs.writeFileSync(outFile, '# Promoted Guardrail Rules\n\n_(Henüz ≥2 farklı oturumda doğrulanmış kural yok.)_\n', 'utf8');
    }
    return;
  }
  const md = '# Promoted Guardrail Rules (Auto-generated from multi-session verified lessons)\n\n'
    + promoted.map((l) => `- **[${l.category}]** ${l.symptom} -> ${l.fix} (hits: ${l.hits}, sessions: ${distinctSessions(l).length})`).join('\n') + '\n';
  fs.writeFileSync(outFile, md, 'utf8');
}

function saveLessons(list, scope = 'global', projectDir = null) {
  const dir = scope === 'project' ? projectStoreDir(projectDir) : globalStoreDir();
  const file = path.join(dir, 'lessons.json');
  const clean = list.map((l) => {
    const { _scope, ...rest } = l;
    return rest;
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(clean, null, 2), 'utf8');
  writePromotedRules(dir, clean);
  try {
    const logger = require('../brain/m3-memory/memory_logger');
    for (const l of clean) logger.logLesson(l, scope, scope === 'project' ? (projectDir || '') : '');
  } catch { /* non-fatal: JSON remains source of truth */ }
}

function categoryTokensForDomains(domains) {
  const set = new Set();
  for (const raw of domains || []) {
    for (const part of String(raw || '').toLowerCase().split(/[+,]/)) {
      const d = part.trim();
      if (!d) continue;
      set.add(d);
      const aliases = DOMAIN_ALIASES[d];
      if (aliases) for (const a of aliases) set.add(a);
      const rev = REVERSE_ALIAS.get(d);
      if (rev) {
        for (const parent of rev) {
          set.add(parent);
          const parentAliases = DOMAIN_ALIASES[parent];
          if (parentAliases) for (const a of parentAliases) set.add(a);
        }
      }
    }
  }
  return set;
}

function domainMatches(lessonCategory, candidateDomains) {
  const cat = normalizeText(lessonCategory).replace(/\s+/g, '-');
  if (!cat) return false;
  const allowed = categoryTokensForDomains(candidateDomains);
  if (!allowed.size) return false;
  if (allowed.has(cat)) return true;
  for (const a of allowed) {
    if (cat === normalizeText(a).replace(/\s+/g, '-')) return true;
  }
  return false;
}

function scoreLesson(lesson, queryWords, queryTrigrams) {
  const cat = normalizeText(lesson.category);
  const sym = normalizeText(lesson.symptom);
  const root = normalizeText(lesson.root_cause);
  const fix = normalizeText(lesson.fix);
  const hay = `${cat} ${sym} ${root} ${fix}`;

  let fieldScore = 0;
  for (const w of queryWords) {
    if (w.length < 2) continue;
    if (sym.includes(w)) fieldScore += 2.0;
    else if (cat.includes(w)) fieldScore += 1.8;
    else if (root.includes(w)) fieldScore += 1.4;
    else if (fix.includes(w)) fieldScore += 1.2;
  }

  const simScore = queryTrigrams && queryTrigrams.size ? jaccard(queryTrigrams, trigrams(hay)) * 3.0 : 0;
  const hitBoost = Math.log1p(Number(lesson.hits) || 1) * 0.4;
  const sessionBoost = Math.min(2, distinctSessions(lesson).length - 1) * 0.35;
  const scopeBoost = lesson._scope === 'project' ? 0.5 : 0;
  const downvotePenalty = (Number(lesson.downvotes) || 0) * 1.1;
  const matched = !queryWords.length || fieldScore > 0 || simScore >= 0.45;
  const raw = fieldScore + simScore + (matched ? hitBoost + sessionBoost + scopeBoost : 0) - downvotePenalty;
  return { total: raw, matched: matched && raw > 0 };
}

function compareStable(a, b) {
  if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
  const hitsDiff = (Number(b.lesson.hits) || 0) - (Number(a.lesson.hits) || 0);
  if (hitsDiff !== 0) return hitsDiff;
  // Cache-stable tiebreaker (byte-stable prefix for prompt caching)
  return String(a.lesson.id || '').localeCompare(String(b.lesson.id || ''));
}

function loadCombinedLessons(projectDir = null, opts = {}) {
  const proj = loadLessons('project', projectDir);
  const glob = loadLessons('global', null, opts);
  const seenKey = new Set();
  const seenId = new Set();
  const merged = [];
  for (const l of [...proj, ...glob]) {
    const key = `${normalizeText(l.category)}::${normalizeText(l.symptom)}`;
    if (seenId.has(l.id) || seenKey.has(key)) continue;
    seenId.add(l.id);
    seenKey.add(key);
    merged.push(l);
  }
  return merged;
}

/**
 * Selects top lessons for a hook or route_task card.
 * Enforces: global+project merge, domain aliases, archived/downvoted filtering,
 * strict cap (default 3) and cache-stable id tiebreaker ordering.
 */
function selectLessonsForContext({ domain = '', domains = [], query = '', projectDir = null, limit = 3, noSeed = false } = {}) {
  const domList = [...(Array.isArray(domains) ? domains : []), ...(domain ? [domain] : [])].filter(Boolean);
  const all = loadCombinedLessons(projectDir, { noSeed }).filter((l) => !isSuppressed(l));
  const queryNorm = normalizeText(query);
  const queryWords = queryNorm ? queryNorm.split(/\s+/).filter((w) => w.length >= 2) : [];
  const qTrigrams = queryNorm ? trigrams(queryNorm) : new Set();

  const candidates = [];
  for (const l of all) {
    const domHit = domList.length ? domainMatches(l.category, domList) : false;
    const scored = scoreLesson(l, queryWords, qTrigrams);
    if (!domHit && !(queryWords.length && scored.matched)) continue;
    const domBonus = domHit ? 1.5 : 0;
    const total = (domHit && !queryWords.length ? (Math.log1p(l.hits) * 0.4 + distinctSessions(l).length * 0.35 + (l._scope === 'project' ? 0.5 : 0) - l.downvotes * 1.1) : scored.total) + domBonus;
    if (total <= 0) continue;
    candidates.push({ lesson: l, score: total, domHit });
  }

  // Filter strictly: return domain hits first, sorted stably; then sort final slice by id for byte-stable cache prefix
  const picked = candidates.sort(compareStable).slice(0, Math.max(1, limit));
  return picked.sort((a, b) => String(a.lesson.id || '').localeCompare(String(b.lesson.id || '')));
}

function findDuplicateLesson(list, category, symptom, threshold = 0.72) {
  const normCat = normalizeText(category);
  const normSym = normalizeText(symptom);
  const exact = list.find((l) => normalizeText(l.category) === normCat && normalizeText(l.symptom) === normSym);
  if (exact) return { match: exact, similarity: 1, exact: true };

  const targetTri = trigrams(normSym);
  let best = null;
  let bestSim = 0;
  for (const l of list) {
    if (l.archived) continue;
    if (normalizeText(l.category) !== normCat) continue;
    const sim = jaccard(targetTri, trigrams(l.symptom));
    if (sim >= threshold && sim > bestSim) {
      best = l;
      bestSim = sim;
    }
  }
  return best ? { match: best, similarity: bestSim, exact: false } : null;
}

function touchLessonUsage(ids, projectDir = null) {
  if (!ids || !ids.length) return;
  const idSet = new Set(ids);
  const now = new Date().toISOString();
  for (const scope of ['project', 'global']) {
    const file = scope === 'project'
      ? path.join(projectStoreDir(projectDir), 'lessons.json')
      : path.join(globalStoreDir(), 'lessons.json');
    if (!fs.existsSync(file)) continue;
    const list = loadLessons(scope, projectDir, { noSeed: true });
    let changed = false;
    for (const l of list) {
      if (idSet.has(l.id)) {
        l.last_used_at = now;
        l.used_count = (Number(l.used_count) || 0) + 1;
        changed = true;
      }
    }
    if (changed) saveLessons(list, scope, projectDir);
  }
}

function mergeLessons(targetList, incomingList) {
  const out = targetList.map((l) => ({ ...l }));
  let added = 0;
  let merged = 0;
  for (const raw of incomingList) {
    const inc = normalizeLesson(raw);
    const byId = out.find((x) => x.id === inc.id);
    const byKey = !byId ? out.find((x) => normalizeText(x.category) === normalizeText(inc.category) && normalizeText(x.symptom) === normalizeText(inc.symptom)) : null;
    const hit = byId || byKey;
    if (!hit) {
      const { _scope, ...clean } = inc;
      out.push(clean);
      added++;
      continue;
    }
    const mergedSessions = [...new Set([...distinctSessions(hit), ...distinctSessions(inc)])].filter((s) => s !== 'legacy' || distinctSessions(hit).length === 1 && distinctSessions(inc).length === 1);
    hit.sessions = mergedSessions.length ? mergedSessions : distinctSessions(hit);
    hit.hits = Math.max(Number(hit.hits) || 1, Number(inc.hits) || 1);
    hit.used_count = Math.max(Number(hit.used_count) || 0, Number(inc.used_count) || 0);
    hit.downvotes = Math.max(Number(hit.downvotes) || 0, Number(inc.downvotes) || 0);
    if ((inc.updated_at || '') > (hit.updated_at || '')) {
      hit.root_cause = inc.root_cause || hit.root_cause;
      hit.fix = inc.fix || hit.fix;
      hit.updated_at = inc.updated_at;
    }
    merged++;
  }
  return { list: out, added, merged };
}

// ---------- Command Brain: persistent user directives (global + project) ----------
function directivesFile(scope = 'global', projectDir = null) {
  return path.join(scope === 'project' ? projectStoreDir(projectDir) : globalStoreDir(), 'directives.json');
}

function loadDirectives(scope = 'global', projectDir = null) {
  const file = directivesFile(scope, projectDir);
  try {
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(noBom(fs.readFileSync(file, 'utf8')));
    return Array.isArray(parsed)
      ? parsed.map((d) => ({
          ...d,
          id: String(d.id || 'dir-unknown'),
          text: String(d.text || '').trim(),
          category: String(d.category || 'global').trim(),
          active: d.active !== false,
          weight: Math.max(1, Number(d.weight) || 1),
          _scope: scope,
        }))
      : [];
  } catch {
    return [];
  }
}

function saveDirectives(list, scope = 'global', projectDir = null) {
  const dir = scope === 'project' ? projectStoreDir(projectDir) : globalStoreDir();
  const clean = list.map((d) => {
    const { _scope, ...rest } = d;
    return rest;
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'directives.json'), JSON.stringify(clean, null, 2), 'utf8');
  try {
    const logger = require('../brain/m3-memory/memory_logger');
    const slug = scope === 'project'
      ? (path.basename(path.resolve(projectDir || process.cwd())).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace')
      : '';
    for (const d of clean) {
      logger.logDirective(d, scope, scope === 'project' ? (projectDir || '') : '');
      if (scope === 'project') {
        logger.logProjectInstruction({
          id: d.id,
          projectSlug: slug,
          text: d.text,
          priority: 2,
          weight: d.weight,
          active: d.active !== false,
          source: d.source || 'project-directive',
        });
      }
    }
  } catch { /* non-fatal: JSON remains source of truth */ }
}

function addDirective({ text, category = 'global', scope = 'global', projectDir = null, source = 'user', weight = 1 }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) throw new Error('Direktif metni boş olamaz.');
  const targetScope = scope === 'project' ? 'project' : 'global';
  const list = loadDirectives(targetScope, projectDir);
  const normText = normalizeText(cleanText);
  const targetTri = trigrams(normText);
  const existing = list.find((d) => normalizeText(d.text) === normText || jaccard(targetTri, trigrams(d.text)) >= 0.8);
  const now = new Date().toISOString();
  if (existing) {
    existing.active = true;
    existing.weight = Math.max(Number(existing.weight) || 1, Number(weight) || 1) + 1;
    existing.updated_at = now;
    if (category && category !== 'global') existing.category = String(category).trim();
    saveDirectives(list, targetScope, projectDir);
    return { added: false, directive: existing, scope: targetScope };
  }
  const id = `dir-${normalizeText(category).replace(/\s+/g, '-') || 'genel'}-${Date.now().toString(36)}`;
  const item = {
    id,
    text: cleanText.slice(0, 260),
    category: String(category || 'global').trim(),
    source: String(source || 'user').trim(),
    weight: Math.max(1, Number(weight) || 1),
    active: true,
    created_at: now,
    updated_at: now,
  };
  list.push(item);
  saveDirectives(list, targetScope, projectDir);
  return { added: true, directive: item, scope: targetScope };
}

function selectDirectivesForContext({ domains = [], query = '', projectDir = null, limit = 3 } = {}) {
  const proj = loadDirectives('project', projectDir).filter((d) => d.active);
  const glob = loadDirectives('global').filter((d) => d.active);
  const seen = new Set();
  const combined = [];
  for (const d of [...proj, ...glob]) {
    const k = normalizeText(d.text);
    if (seen.has(k)) continue;
    seen.add(k);
    combined.push(d);
  }
  const qNorm = normalizeText(query);
  const qWords = qNorm.split(/\s+/).filter((w) => w.length >= 2);

  const scored = combined.map((d) => {
    const catNorm = normalizeText(d.category);
    const isGlobalRule = catNorm === 'global' || catNorm === 'genel' || catNorm === 'core';
    const domHit = domains.length ? domainMatches(d.category, domains) : false;
    const textNorm = normalizeText(d.text);
    const wordHit = qWords.some((w) => textNorm.includes(w));
    const relevant = isGlobalRule || domHit || wordHit || (!domains.length && !qWords.length);
    const score = (relevant ? 1 : 0) + (d._scope === 'project' ? 0.6 : 0) + (domHit ? 1.2 : 0) + (wordHit ? 0.8 : 0) + Math.min(2, d.weight * 0.2);
    return { directive: d, score, relevant };
  }).filter((x) => x.relevant);

  return scored
    .sort((a, b) => (Math.abs(b.score - a.score) > 0.001 ? b.score - a.score : String(a.directive.id).localeCompare(String(b.directive.id))))
    .slice(0, Math.max(1, limit))
    .sort((a, b) => String(a.directive.id).localeCompare(String(b.directive.id)))
    .map((x) => x.directive);
}

/** Checks whether text contains project-specific IP, local path or DSN data that must not leak to global memory. */
function findGlobalLeakRisk(text) {
  const s = String(text || '');
  const patterns = [
    { name: 'private-ip', re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/ },
    { name: 'public-ipv4', re: /\b(?!127\.0\.0\.1\b|0\.0\.0\.0\b)(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-5])\.(?:\d{1,3}\.){2}\d{1,3}\b/ },
    { name: 'local-win-path', re: /[A-Za-z]:\\Users\\[^\\\s]+\\/i },
    { name: 'db-dsn', re: /\b(?:mysql|postgres(?:ql)?|mongodb(?:\+srv)?|sqlsrv):\/\/[^\s]+/i },
    { name: 'password-literal', re: /\b(?:password|passwd|parola)\s*[:=]\s*['"]?[^\s'"]{4,}/i },
  ];
  const hits = patterns.filter((p) => p.re.test(s)).map((p) => p.name);
  return hits;
}

module.exports = {
  SEED_LESSONS,
  DOMAIN_ALIASES,
  noBom,
  globalStoreDir,
  projectStoreDir,
  currentSessionId,
  normalizeText,
  trigrams,
  jaccard,
  distinctSessions,
  shouldPromote,
  isSuppressed,
  isStale,
  findGlobalLeakRisk,
  normalizeLesson,
  loadLessons,
  saveLessons,
  writePromotedRules,
  loadCombinedLessons,
  domainMatches,
  scoreLesson,
  compareStable,
  selectLessonsForContext,
  findDuplicateLesson,
  touchLessonUsage,
  mergeLessons,
  loadDirectives,
  saveDirectives,
  addDirective,
  selectDirectivesForContext,
};
