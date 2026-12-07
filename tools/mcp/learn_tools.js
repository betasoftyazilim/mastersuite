/**
 * Self-improving error memory for master-suite (global across all projects).
 * Stores compact lessons in ~/.master-suite/lessons.json and retrieves only top matches (low token cost).
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { text, fail } = require('./common');

const STORE_DIR = path.join(os.homedir(), '.master-suite');
const STORE_FILE = path.join(STORE_DIR, 'lessons.json');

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

function loadLessons() {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
      fs.writeFileSync(STORE_FILE, JSON.stringify(SEED_LESSONS, null, 2), 'utf8');
      return [...SEED_LESSONS];
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLessons(list) {
  fs.mkdirSync(STORE_DIR, { recursive: true });
  fs.writeFileSync(STORE_FILE, JSON.stringify(list, null, 2), 'utf8');
  const promoted = list.filter((l) => (Number(l.hits) || 1) >= 2);
  if (promoted.length) {
    const md = '# Promoted Guardrail Rules (Auto-generated from recurring mistakes)\n\n'
      + promoted.map((l) => `- **[${l.category}]** ${l.symptom} -> ${l.fix} (hits: ${l.hits})`).join('\n') + '\n';
    fs.writeFileSync(path.join(STORE_DIR, 'promoted_rules.md'), md, 'utf8');
  }
}

const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });

const tools = [
  {
    name: 'record_lesson',
    description: 'Record a verified bug root-cause & fix into global ~/.master-suite/lessons.json so it never repeats.',
    annotations: { destructiveHint: true },
    inputSchema: S({
      category: str('Domain (php, js, network, auth, sql, ui, devops...)'),
      symptom: str('Short observable error or symptom'),
      root_cause: str('Verified root cause'),
      fix: str('Exact verified fix'),
    }, ['category', 'symptom', 'root_cause', 'fix']),
    handler: async (a) => {
      const list = loadLessons();
      const norm = (s) => String(s || '').trim().toLowerCase();
      const existing = list.find((l) => norm(l.category) === norm(a.category) && norm(l.symptom) === norm(a.symptom));
      const now = new Date().toISOString();
      if (existing) {
        existing.root_cause = String(a.root_cause).trim();
        existing.fix = String(a.fix).trim();
        existing.hits = (Number(existing.hits) || 1) + 1;
        existing.updated_at = now;
        saveLessons(list);
        return text(`Ders güncellendi (${existing.id}, tekrar=${existing.hits}): ${existing.fix}`);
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
      saveLessons(list);
      return text(`Yeni ders kaydedildi (${id}, toplam=${list.length}).`);
    },
  },
  {
    name: 'recall_lessons',
    description: 'Search top matching past bug lessons before debugging (progressive, max 5 compact entries).',
    annotations: { readOnlyHint: true },
    inputSchema: S({ query: str('Keywords (e.g. "oauth", "session", "http3", "bom")') }, ['query']),
    handler: async (a) => {
      const list = loadLessons();
      const words = String(a.query || '').toLowerCase().split(/\s+/).filter(Boolean);
      const scored = list
        .map((l) => {
          const hay = `${l.category} ${l.symptom} ${l.root_cause} ${l.fix}`.toLowerCase();
          const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
          return { l, score };
        })
        .filter((x) => !words.length || x.score > 0)
        .sort((x, y) => y.score - x.score || (y.l.hits || 0) - (x.l.hits || 0))
        .slice(0, 5);
      if (!scored.length) return text('Eşleşen geçmiş ders yok.');
      return text(scored.map(({ l }) => `[${l.category}] ${l.symptom}\n  Neden: ${l.root_cause}\n  Çözüm: ${l.fix}`).join('\n\n'));
    },
  },
];

module.exports = { tools, loadLessons };
