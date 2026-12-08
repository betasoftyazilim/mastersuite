'use strict';

/**
 * Project memory: docs triad (plan.md / devir.md / kullanici_talimatlari.md), plan generation from
 * orchestration plan templates, and a one-time stack profile (docs/proje_profili.json).
 * These files are the persistent memory that replaces re-reading and re-discovering a project.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { walk, findProjectRoot } = require('./common');
const O = require('./orchestration');

const pad2 = (n) => String(n).padStart(2, '0');
/** Local wall-clock time (devir.md / plan.md are read by people in the project's own time zone). */
const now = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const stamp = () => now().replace(/[- :]/g, '').replace(/^(\d{8})/, '$1-') + pad2(new Date().getSeconds());

/** Temp file + rename so a crash never leaves a half-written plan/profile; falls back to a direct write if rename is refused. */
function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  try { fs.renameSync(tmp, file); } catch { try { fs.unlinkSync(tmp); } catch { /* already gone */ } fs.writeFileSync(file, text, 'utf8'); }
}

function docsDir(projectRoot) {
  const root = path.resolve(projectRoot || process.cwd());
  const dir = path.join(root, 'docs');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function initDocs(projectRoot, projectName = 'Proje') {
  const dir = docsDir(projectRoot);
  const adrDir = path.join(dir, 'adr');
  const specsActiveDir = path.join(dir, 'specs', 'active');
  const specsArchivedDir = path.join(dir, 'specs', 'archived');
  const toolsDir = path.join(dir, 'tools');
  for (const sub of [adrDir, specsActiveDir, specsArchivedDir, toolsDir]) {
    fs.mkdirSync(sub, { recursive: true });
  }
  const argePath = path.join(dir, 'arge.md');
  const planPath = path.join(dir, 'plan.md');
  const devirPath = path.join(dir, 'devir.md');
  const talimatPath = path.join(dir, 'kullanici_talimatlari.md');
  if (!fs.existsSync(argePath)) {
    fs.writeFileSync(
      argePath,
      `# Proje Ar-Ge, Ürün Keşfi ve Mimari Taslak (${projectName})\n\n> Faz 0 (product-researcher): Onay Kapısı geçilmeden ürün kodu yazılmaz.\n\n## 1. Amaç, Hedef Kitle ve Kısıtlar\n- Henüz doldurulmadı\n\n## 2. Benzer Projeler, Rakip İncelemesi ve Fikir Zenginleştirme\n| Referans / Rakip | Güçlü Yönler | Zayıf Yönler | Bizim Farkımız |\n|---|---|---|---|\n\n## 3. Kapsam ve Sınırlar (MVP / Faz-2 / Faz-3)\n- MVP: ...\n- Faz-2 / Faz-3: ...\n- Kapsam Dışı: ...\n\n## 4. Varlık Envanteri ve Genişletilebilir Veri Şeması (ERD)\n- Varlıklar, ilişkiler, migration sırası ve gelecek uzantı noktaları.\n\n## 5. İşleyiş Akışları, Durum Geçişleri ve Pratiklik Denetimi\n- Rol bazlı akışlar, state machine ve en az tık / boş-hata durumu kontrolü.\n\n## 6. İhtimal (Edge-Case), Risk ve Varsayım Matrisi\n| Senaryo / Risk / Varsayım | Etki / Olasılık | Önlem / Sistem Davranışı |\n|---|---|---|\n\n## 7. Onay Kapısı Kontrol Listesi\n- [ ] Kapsam ve zenginleştirilmiş fikir önerileri onaylandı\n- [ ] Varlıklar, genişletilebilir ERD ve akışlar/state machine onaylandı\n- [ ] Riskler, varsayımlar, açık sorular ve kabul kriterleri (DoD) kapatıldı\n`,
      'utf8'
    );
  }
  if (!fs.existsSync(planPath)) {
    fs.writeFileSync(planPath, `# 📋 Proje Çalışma Planı (${projectName})\n\n> Koda dokunmadan önce bu plan güncellenir; adımlar atomiktir.\n\n## 🎯 Aktif Hedef\n- [ ] Henüz tanımlanmadı\n`, 'utf8');
  }
  if (!fs.existsSync(devirPath)) {
    fs.writeFileSync(devirPath, `# 🔄 Devir Kütüğü\n\n> Her işlem tarih/saatle buraya işlenir.\n\n| Tarih / Saat | Yapılan İşlem | Değiştirilen Dosyalar | Durum | Sonraki Adım |\n|---|---|---|---|---|\n| ${now()} | Dokümantasyon yapısı kuruldu | docs/ (arge.md, plan.md, devir.md, adr/, specs/, tools/) | ✅ TAMAM | Faz 0 Ar-Ge |\n`, 'utf8');
  }
  if (!fs.existsSync(talimatPath)) {
    fs.writeFileSync(talimatPath, `# 📌 Projeye Özel Kullanıcı Talimatları (${projectName})\n\n> Kalıcı kullanıcı emirleri buraya eklenir ve her oturumda okunur.\n\n- Tasarım değiştirilmeyecek (açıkça istenmedikçe).\n- Parola ve sunucu bilgileri değiştirilmeyecek.\n- Her işlem docs/devir.md'ye yazılacak; işe başlamadan docs/arge.md ve docs/plan.md hazırlanacak.\n`, 'utf8');
  }
  return { docsDir: dir, argePath, planPath, devirPath, talimatPath, adrDir, specsActiveDir, specsArchivedDir, toolsDir };
}

function writePlan(projectRoot, title, steps, currentStep = 1) {
  const dir = docsDir(projectRoot);
  const planPath = path.join(dir, 'plan.md');
  let md = `# 📋 Proje Çalışma Planı\n\n> **Güncellenme:** ${now()}\n\n## 🎯 Aktif Görev: ${title}\n\n## 🏗️ Adımlar\n`;
  steps.forEach((s, i) => {
    const n = i + 1;
    md += `${n}. ${n < currentStep ? '[x]' : n === currentStep ? '[ ] ⏳' : '[ ]'} ${s}\n`;
  });
  writeFileAtomic(planPath, md);
  return planPath;
}

/** A plan with open steps (other than the initDocs placeholder) is copied to plan.md.bak-<time> before a generated plan replaces it. */
function backupOpenPlan(projectRoot) {
  const planPath = path.join(docsDir(projectRoot), 'plan.md');
  let text;
  try { text = fs.readFileSync(planPath, 'utf8'); } catch { return null; }
  const open = text.split(/\r?\n/).some((l) => /^\s*(?:\d+\.|[-*])\s*\[ \]/.test(l) && !l.includes('Henüz tanımlanmadı'));
  if (!open) return null;
  const bak = `${planPath}.bak-${stamp()}`;
  fs.copyFileSync(planPath, bak);
  return bak;
}

function logDevir(projectRoot, action, filesChanged = '', status = '✅ TAMAM', nextStep = '') {
  const dir = docsDir(projectRoot);
  const devirPath = path.join(dir, 'devir.md');
  if (!fs.existsSync(devirPath)) initDocs(projectRoot);
  const cell = (s) => String(s || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ');
  fs.appendFileSync(devirPath, `| ${now()} | ${cell(action)} | ${cell(filesChanged)} | ${cell(status)} | ${cell(nextStep)} |\n`, 'utf8');
  return `Devir kaydı eklendi: ${action} (${status})`;
}

/** Builds (and optionally writes) a plan for a task. Returns { card, plan, written? }. */
function plan(task, { paths = [], project = null, template = null, write = false } = {}) {
  const card = O.route({ task, paths, project });
  const templates = O.load().templateById;
  if (template && !templates.has(template)) throw new Error(`Unknown plan template: ${template} (valid: ${[...templates.keys()].join(', ')})`);
  const built = O.buildPlan(card, template, task);
  const out = { card, plan: built };
  if (write) {
    initDocs(project || process.cwd(), path.basename(path.resolve(project || process.cwd())));
    const backup = backupOpenPlan(project || process.cwd());
    if (backup) out.backup = backup;
    out.written = writePlan(project || process.cwd(), built.title, built.lines, 1);
    logDevir(project || process.cwd(), `Plan oluşturuldu: ${built.title}`, 'docs/plan.md', '✅ TAMAM', 'Plan adımlarını sırayla uygula');
  }
  return out;
}

function renderPlan(p) {
  const L = [`PLAN [${p.plan.template}] mode=${p.plan.mode} — ${p.plan.title}`];
  p.plan.lines.forEach((l, i) => L.push(`${i + 1}. ${l}`));
  if (p.backup) L.push(`-> açık adımlı önceki plan yedeklendi: ${p.backup}`);
  if (p.written) L.push(`-> yazıldı: ${p.written}`);
  return L.join('\n');
}

/** Compact project status from the docs triad + profile. */
function status(projectRoot) {
  const dir = path.join(path.resolve(projectRoot || process.cwd()), 'docs');
  const L = [];
  const read = (n) => { try { return fs.readFileSync(path.join(dir, n), 'utf8').replace(/\r\n/g, '\n'); } catch { return null; } };
  const argeMd = read('arge.md');
  if (argeMd) {
    const checks = argeMd.split('\n').filter((l) => /^\s*-\s*\[[ xX]\]/.test(l));
    const checked = checks.filter((l) => /^\s*-\s*\[[xX]\]/.test(l)).length;
    const state = checks.length && checked === checks.length ? 'onaylandı' : 'onay bekliyor';
    L.push(`arge.md: ${state} (${checked}/${checks.length} onay maddesi)`);
  } else L.push('arge.md: yok');
  const planMd = read('plan.md');
  if (planMd) {
    const steps = planMd.split('\n').filter((l) => /^\d+\. \[/.test(l));
    const done = steps.filter((l) => /\[x\]/.test(l)).length;
    const active = steps.find((l) => l.includes('⏳')) || steps.find((l) => /\[ \]/.test(l)) || '-';
    L.push(`plan.md: ${done}/${steps.length} adım tamam | aktif: ${active.replace(/^\d+\.\s*/, '').slice(0, 110)}`);
  } else L.push('plan.md: yok');
  const devir = read('devir.md');
  if (devir) {
    const rows = devir.split('\n').filter((l) => /^\| \d{4}-/.test(l));
    L.push(`devir.md: ${rows.length} kayıt | son ${Math.min(3, rows.length)}:`);
    rows.slice(-3).forEach((r) => L.push('  ' + r.split('|').slice(1, 5).map((c) => c.trim()).join(' | ').slice(0, 150)));
  } else L.push('devir.md: yok');
  const talimat = read('kullanici_talimatlari.md');
  L.push(talimat ? `kullanici_talimatlari.md: ${talimat.split('\n').filter((l) => /^\s*-\s/.test(l)).length} madde` : 'kullanici_talimatlari.md: yok');
  const prof = O.readProfile(path.resolve(projectRoot || process.cwd()));
  L.push(prof ? `profil: ${prof.stack || (Array.isArray(prof.domains) ? prof.domains.join('+') : '') || 'unknown'} | tarama ${String(prof.scannedAt || '?').slice(0, 10)}` : 'profil: yok (project.js profile)');
  return L.join('\n');
}

// ---------------- stack profile ----------------
const MARKERS = ['composer.json', 'package.json', 'tsconfig.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'Cargo.toml', 'pom.xml', 'build.gradle', 'CMakeLists.txt', 'Dockerfile', 'docker-compose.yml', 'phpunit.xml', 'playwright.config.ts', 'artisan', '.env.example'];

function safeJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } }

/** Main language of a polyglot project, so the stack reads "go+docker" instead of the domain label "polyglot". */
const POLY_LANG = { '.go': 'go', '.rs': 'rust', '.java': 'java', '.cpp': 'cpp', '.cc': 'cpp', '.cxx': 'cpp', '.h': 'cpp', '.hpp': 'cpp' };

function scanProject(projectRoot) {
  const root = path.resolve(projectRoot || process.cwd());
  const o = O.load();
  const files = walk(root, { limit: 50000, maxBytes: 2 * 1024 * 1024 });
  const rel = (f) => path.relative(root, f).replace(/\\/g, '/');
  // solution/project choice: shallowest first, docs/ demos last
  const rank = (f) => [/(^|\/)docs\//i.test(rel(f)) ? 1 : 0, rel(f).split('/').length];
  const byRank = (a, b) => { const x = rank(a); const y = rank(b); return x[0] - y[0] || x[1] - y[1] || (a < b ? -1 : a > b ? 1 : 0); };
  const counts = new Map();
  const extCounts = {};
  for (const f of files) {
    const ext = path.extname(f).toLowerCase() || '(none)';
    extCounts[ext] = (extCounts[ext] || 0) + 1;
    for (const d of o.domains) {
      if (O.META_DOMAINS.has(d.id)) continue;
      if (d.triggers && (d.triggers.extensions || []).some((e) => !e.includes('*') && path.basename(f).toLowerCase().endsWith(e.toLowerCase()))) counts.set(d.id, (counts.get(d.id) || 0) + 1);
    }
  }
  const has = (n) => fs.existsSync(path.join(root, n));
  const frameworks = new Set();
  const commands = { verify: [], test: [], build: [] };
  const entryPoints = [];
  const db = new Set();

  const composer = safeJson(path.join(root, 'composer.json'));
  if (composer) {
    const req = Object.assign({}, composer.require, composer['require-dev']);
    for (const [k, name] of [['laravel/framework', 'laravel'], ['symfony/framework-bundle', 'symfony'], ['codeigniter4/framework', 'codeigniter4'], ['slim/slim', 'slim'], ['yiisoft/yii2', 'yii2'], ['phpunit/phpunit', 'phpunit'], ['pestphp/pest', 'pest']]) if (req[k]) frameworks.add(name);
    if (frameworks.has('pest')) commands.test.push('vendor/bin/pest'); else if (frameworks.has('phpunit') || has('phpunit.xml')) commands.test.push('vendor/bin/phpunit');
  }
  if (has('artisan')) frameworks.add('laravel');
  const pkg = safeJson(path.join(root, 'package.json'));
  if (pkg) {
    const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
    for (const k of ['react', 'vue', 'svelte', 'next', 'express', 'vite', 'vitest', 'jest', 'electron', 'tailwindcss', 'bootstrap', 'typescript', 'playwright', '@playwright/test']) if (deps[k]) frameworks.add(k.replace('@playwright/test', 'playwright'));
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : (has('bun.lockb') || has('bun.lock')) ? 'bun' : 'npm';
    for (const s of ['test', 'build', 'lint', 'typecheck']) if (pkg.scripts && pkg.scripts[s]) (s === 'build' ? commands.build : s === 'test' ? commands.test : commands.verify).push(`${pm} run ${s}`);
  }
  if (has('tsconfig.json') && !(pkg && pkg.scripts && pkg.scripts.typecheck)) commands.verify.push('npx tsc --noEmit');
  if (has('pyproject.toml') || has('requirements.txt')) {
    const txt = ['pyproject.toml', 'requirements.txt'].filter(has).map((n) => fs.readFileSync(path.join(root, n), 'utf8').toLowerCase()).join('\n');
    for (const k of ['django', 'fastapi', 'flask', 'pytest']) if (txt.includes(k)) frameworks.add(k);
    commands.test.push('pytest');
  }
  const csproj = files.filter((f) => /\.csproj$/i.test(f)).sort(byRank);
  if (csproj.length) {
    const body = csproj.slice(0, 12).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    if (/UseWPF/i.test(body)) frameworks.add('wpf');
    if (/Microsoft\.EntityFrameworkCore/i.test(body)) frameworks.add('efcore');
    if (/Microsoft\.EntityFrameworkCore\.SqlServer/i.test(body)) db.add('sqlserver');
    if (/Microsoft\.EntityFrameworkCore\.Sqlite/i.test(body)) db.add('sqlite');
    // dotnet build accepts .sln and .slnx (learn.microsoft.com/dotnet/core/tools/dotnet-build)
    const sln = files.filter((f) => /\.slnx?$/i.test(f)).sort(byRank)[0];
    commands.build.push('dotnet build ' + (sln ? rel(sln) : rel(csproj[0])));
    commands.test.push('dotnet test');
  }
  if (has('go.mod')) { commands.build.push('go build ./...'); commands.verify.push('go vet ./...'); commands.test.push('go test ./...'); }
  if (has('Cargo.toml')) { commands.build.push('cargo build'); commands.verify.push('cargo check', 'cargo clippy'); commands.test.push('cargo test'); }
  if (has('pom.xml')) { commands.build.push('mvn -q -DskipTests package'); commands.verify.push('mvn -q -DskipTests compile'); commands.test.push('mvn -q test'); }
  if (has('Dockerfile') || has('docker-compose.yml')) frameworks.add('docker');
  if (files.some((f) => /AndroidManifest\.xml$/i.test(f))) frameworks.add('android');
  // Gradle wrapper (developer.android.com/build/building-cmdline: ./gradlew assembleDebug | testDebugUnitTest | lint)
  const wrapper = files.map(rel).filter((r) => /(^|\/)gradlew(\.bat)?$/i.test(r)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (wrapper || has('build.gradle') || has('build.gradle.kts')) {
    const dir = wrapper && wrapper.includes('/') ? wrapper.slice(0, wrapper.lastIndexOf('/')) : '';
    const g = wrapper ? (dir ? `cd ${dir} && ` : '') + './gradlew' : 'gradle';
    const android = frameworks.has('android');
    commands.build.push(`${g} ${android ? 'assembleDebug' : 'build'}`);
    commands.test.push(`${g} ${android ? 'testDebugUnitTest' : 'test'}`);
    if (android) commands.verify.push(`${g} lint`);
  }
  for (const envName of ['.env', '.env.example']) {
    if (!has(envName)) continue;
    const m = fs.readFileSync(path.join(root, envName), 'utf8').match(/^DB_CONNECTION\s*=\s*(\w+)/m);
    if (m) db.add(m[1].toLowerCase());
  }
  if (files.some((f) => /\.(sqlite3?|db)$/i.test(f))) db.add('sqlite');
  const entries = new Set();
  for (const e of ['index.php', 'public/index.php', 'Program.cs', 'App.xaml', 'main.py', 'app.py', 'manage.py', 'src/main.ts', 'index.js', 'server.js', 'app.js', 'main.go', 'src/main.rs', 'MainActivity.kt', 'MainActivity.java']) {
    const hit = files.find((f) => rel(f) === e || rel(f).endsWith('/' + e));
    if (hit) entries.add(rel(hit));
    if (entries.size >= 5) break;
  }
  entryPoints.push(...entries);
  if (counts.get('php')) commands.verify.unshift('php -l <dosya> ; node tools/bom.js --fix <dosya>');
  commands.verify.push('node tools/verify.js <yol>');

  const domainsOrdered = [...counts].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  if (db.size && !domainsOrdered.includes('backend')) domainsOrdered.push('backend');
  const fw = [...frameworks];
  const stack = [domainsOrdered[0], ...fw.slice(0, 3)].filter(Boolean).join('+') || 'unknown';
  const markerStats = MARKERS.filter(has).map((n) => { try { return `${n}:${fs.statSync(path.join(root, n)).mtimeMs | 0}`; } catch { return n; } });
  return {
    schema: 1,
    name: path.basename(root),
    root,
    scannedAt: new Date().toISOString(),
    fingerprint: crypto.createHash('sha1').update(markerStats.join('|') + files.length).digest('hex').slice(0, 12),
    domains: domainsOrdered,
    stack,
    frameworks: fw,
    db: [...db],
    commands: { verify: [...new Set(commands.verify)], test: [...new Set(commands.test)], build: [...new Set(commands.build)] },
    entryPoints,
    files: Object.fromEntries(Object.entries(extCounts).sort((a, b) => b[1] - a[1]).slice(0, 8))
  };
}

function writeProfile(projectRoot, profile) {
  const dir = docsDir(projectRoot);
  const f = path.join(dir, 'proje_profili.json');
  fs.writeFileSync(f, JSON.stringify(profile, null, 2) + '\n', 'utf8');
  return f;
}

module.exports = { docsDir, initDocs, writePlan, logDevir, plan, renderPlan, status, scanProject, writeProfile, findProjectRoot };
