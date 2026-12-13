/**
 * Self-improving error memory for master-suite (hybrid: global ~/.master-suite/lessons.json + project .master-suite/lessons.json).
 * Retrieves only top matches (low token cost).
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { text } = require('./common');

function globalStoreDir() {
  return path.join(os.homedir(), '.master-suite');
}

function projectStoreDir(projectDir) {
  return path.join(projectDir ? path.resolve(projectDir) : process.cwd(), '.master-suite');
}

const SEED_LESSONS = [
  {
    id: 'http3-quic-idle-stall',
    category: 'network',
    symptom: 'Sayfa gecislerinde bir kac dakika bekledikten sonra sekme donup takiliyor',
    root_cause: 'Nginx/Plesk Alt-Svc h3=:443 basligi tarayiciyi UDP/QUIC protokolune geciriyor ve NAT/firewall idle timeout sonrasi baglanti dusuyor',
    fix: 'plesk bin http3_pref --disable -nginx ile HTTP/3 kapatilir ve Alt-Svc: clear gonderilir',
    hits: 1,
  },
  {
    id: 'php-session-status-after-close',
    category: 'php',
    symptom: 'Oturum acik olmasina ragmen header veya sayfa kullanici menusunu misafir gibi gosteriyor',
    root_cause: 'session_write_close() sonrasi session_status() PHP_SESSION_NONE doner ve cache public basligi tarayicida eski sayfayi tutar',
    fix: 'Headerda $_SESSION user_id/admin_id kontrol et ve girisli kullanicida Cache-Control: private, no-cache, must-revalidate gonder',
    hits: 1,
  },
  {
    id: 'oauth-www-redirect-mismatch',
    category: 'auth',
    symptom: 'Google OAuth Hata 400: redirect_uri_mismatch',
    root_cause: 'Site www olmadan acildiginda callback URLsi wwwsuz uretiliyor ancak Console kaydi www ile tanimli',
    fix: 'Sunucuda non-www -> www 301 yonlendirmesi aktif edilip redirect_uri tek kanonik hosta sabitlenir',
    hits: 1,
  },
];

function loadLessons(scope = 'global', projectDir = null) {
  if (scope === 'project') {
    const file = path.join(projectStoreDir(projectDir), 'lessons.json');
    try {
      if (!fs.existsSync(file)) return [];
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      return Array.isArray(parsed) ? parsed.map((l) => ({ ...l, _scope: 'project' })) : [];
    } catch {
      return [];
    }
  }
  const dir = globalStoreDir();
  const file = path.join(dir, 'lessons.json');
  try {
    if (!fs.existsSync(file)) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(SEED_LESSONS, null, 2), 'utf8');
      return SEED_LESSONS.map((l) => ({ ...l, _scope: 'global' }));
    }
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((l) => ({ ...l, _scope: 'global' })) : [];
  } catch {
    return [];
  }
}

function saveLessons(list, scope = 'global', projectDir = null) {
  const dir = scope === 'project' ? projectStoreDir(projectDir) : globalStoreDir();
  const file = path.join(dir, 'lessons.json');
  const clean = list.map(({ _scope, ...rest }) => rest);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(clean, null, 2), 'utf8');
  const promoted = clean.filter((l) => (Number(l.hits) || 1) >= 2);
  if (promoted.length) {
    const md = '# Promoted Guardrail Rules (Auto-generated from recurring mistakes)\n\n'
      + promoted.map((l) => `- **[${l.category}]** ${l.symptom} -> ${l.fix} (hits: ${l.hits})`).join('\n') + '\n';
    fs.writeFileSync(path.join(dir, 'promoted_rules.md'), md, 'utf8');
  }
}

const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });

function normalizeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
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
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function scoreLesson(lesson, queryWords, queryTrigrams) {
  const cat = normalizeText(lesson.category);
  const sym = normalizeText(lesson.symptom);
  const root = normalizeText(lesson.root_cause);
  const fix = normalizeText(lesson.fix);
  const hay = `${cat} ${sym} ${root} ${fix}`;

  let fieldScore = 0;
  for (const w of queryWords) {
    if (sym.includes(w)) fieldScore += 2.0;
    else if (cat.includes(w)) fieldScore += 1.8;
    else if (root.includes(w)) fieldScore += 1.4;
    else if (fix.includes(w)) fieldScore += 1.2;
  }

  const simScore = queryTrigrams.size ? jaccard(queryTrigrams, trigrams(hay)) * 3.0 : 0;
  const hitBoost = Math.log1p(Number(lesson.hits) || 1) * 0.4;
  const scopeBoost = lesson._scope === 'project' ? 0.5 : 0;
  const total = fieldScore + simScore + (fieldScore > 0 || simScore >= 0.45 ? hitBoost + scopeBoost : 0);
  return { total, matched: fieldScore > 0 || simScore >= 0.45 };
}

const tools = [
  {
    name: 'record_lesson',
    description: 'Record verified bug root-cause & fix into project or global memory.',
    annotations: { destructiveHint: true },
    inputSchema: S({
      category: str('Domain (php, js, network, auth, sql...)'),
      symptom: str('Short observable error or symptom'),
      root_cause: str('Verified root cause'),
      fix: str('Exact verified fix'),
      scope: { type: 'string', enum: ['global', 'project'], description: 'global or project' },
      project_dir: str('Optional project path'),
    }, ['category', 'symptom', 'root_cause', 'fix']),
    handler: async (a) => {
      const scope = a.scope === 'project' ? 'project' : 'global';
      const list = loadLessons(scope, a.project_dir);
      const norm = (s) => String(s || '').trim().toLowerCase();
      const existing = list.find((l) => norm(l.category) === norm(a.category) && norm(l.symptom) === norm(a.symptom));
      const now = new Date().toISOString();
      if (existing) {
        existing.root_cause = String(a.root_cause).trim();
        existing.fix = String(a.fix).trim();
        existing.hits = (Number(existing.hits) || 1) + 1;
        existing.updated_at = now;
        saveLessons(list, scope, a.project_dir);
        return text(`Ders güncellendi [${scope}] (${existing.id}, tekrar=${existing.hits}): ${existing.fix}`);
      }
      const id = `${norm(a.category).replace(/[^\w]+/g, '-')}-${Date.now().toString(36)}`;
      list.push({
        id,
        category: String(a.category).trim(),
        symptom: String(a.symptom).trim(),
        root_cause: String(a.root_cause).trim(),
        fix: String(a.fix).trim(),
        hits: 1,
        updated_at: now,
      });
      saveLessons(list, scope, a.project_dir);
      return text(`Yeni ders kaydedildi [${scope}] (${id}, toplam=${list.length}).`);
    },
  },
  {
    name: 'recall_lessons',
    description: 'Search top matching lessons across project and global memory (max 5).',
    annotations: { readOnlyHint: true },
    inputSchema: S({
      query: str('Keywords (oauth, session, bom)'),
      scope: { type: 'string', enum: ['all', 'project', 'global'], description: 'all, project, or global' },
      project_dir: str('Optional project path'),
    }, ['query']),
    handler: async (a) => {
      const scope = a.scope || 'all';
      const list = scope === 'project'
        ? loadLessons('project', a.project_dir)
        : scope === 'global'
          ? loadLessons('global')
          : [...loadLessons('project', a.project_dir), ...loadLessons('global')];
      const queryNorm = normalizeText(a.query || '');
      const words = queryNorm.split(/\s+/).filter(Boolean);
      const qTrigrams = trigrams(queryNorm);
      const scored = list
        .map((l) => {
          const { total, matched } = scoreLesson(l, words, qTrigrams);
          return { l, score: total, matched };
        })
        .filter((x) => !words.length || x.matched)
        .sort((x, y) => y.score - x.score || (y.l.hits || 0) - (x.l.hits || 0))
        .slice(0, 5);
      if (!scored.length) return text('Eşleşen geçmiş ders yok.');
      return text(scored.map(({ l, score }) => `[${l.category}${l._scope === 'project' ? ' · project' : ''} | skor=${score.toFixed(2)} | tekrar=${l.hits || 1}] ${l.symptom}\n  Neden: ${l.root_cause}\n  Çözüm: ${l.fix}`).join('\n\n'));
    },
  },
];

module.exports = { tools, loadLessons };
