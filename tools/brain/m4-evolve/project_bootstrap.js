#!/usr/bin/env node
'use strict';

/**
 * Deterministic Phase-0 Project Bootstrapper (tools/brain/m4-evolve/project_bootstrap.js).
 * After the user approves documentation ("Dökümantasyon yazayım mı?" -> evet), creates:
 *   - docs/arge.md (6-section blueprint: Scope/MVP, Entities/ERD, Flows, Risk Matrix, Task Tree, Skill Map)
 *   - docs/proje_profili.json (M1-readable domains[], stack, commands)
 *   - docs/adr/ (architecture decision record folder)
 * Never overwrites existing files unless force=true. Zero LLM tokens, UTF-8 without BOM.
 *
 * Usage: node tools/brain/m4-evolve/project_bootstrap.js --name="Rehber Yazılımı" --project=<dir> [--domains=php,html] [--stack=php8+mysql] [--force] [--json]
 */

const fs = require('fs');
const path = require('path');
const O = require('../../lib/orchestration');

function parseFlags(argv) {
  const f = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) f[a.slice(2, eq)] = a.slice(eq + 1);
      else {
        const key = a.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('--') && ['name', 'project', 'domains', 'stack', 'summary'].includes(key)) {
          f[key] = next;
          i++;
        } else f[key] = true;
      }
    } else f._.push(a);
  }
  return f;
}

function inferDomains(name, explicitDomains) {
  if (explicitDomains && explicitDomains.length) return explicitDomains.filter(Boolean);
  const card = O.route({ task: `${name} proje mimarisi ve geliştirme` });
  const nonMeta = (card.domains || []).filter((d) => !['qa', 'project-manager'].includes(d));
  return nonMeta.length ? nonMeta : ['backend', 'html'];
}

function inferSkillMap(domains) {
  const rows = [];
  for (const d of domains) {
    const card = O.route({ task: `${d} yeni modül geliştirme` });
    rows.push(`| \`${d}\` | ${card.lead ? card.lead.id : 'main'} | ${card.modules.length ? card.modules.map((m) => `\`skills/${m}\``).join(', ') : '-'} | ${card.verify[0] || '-'} |`);
  }
  return rows.join('\n');
}

function bootstrapProject({ projectDir, name = 'Yeni Proje', summary = '', domains = null, stack = '', force = false } = {}) {
  const target = path.resolve(projectDir || process.cwd());
  const docsDir = path.join(target, 'docs');
  const adrDir = path.join(docsDir, 'adr');
  fs.mkdirSync(adrDir, { recursive: true });

  const resolvedDomains = inferDomains(name, domains);
  const resolvedStack = stack || resolvedDomains.join(' + ');
  const stamp = new Date().toISOString().slice(0, 10);

  const argePath = path.join(docsDir, 'arge.md');
  const profilePath = path.join(docsDir, 'proje_profili.json');
  const created = [];
  const skipped = [];

  if (!fs.existsSync(argePath) || force) {
    const argeMd = [
      `# ${name} — AR-GE ve Teknik Keşif Belgesi`,
      '',
      `- **Tarih:** ${stamp} | **Durum:** Taslak — Onay Bekliyor (\`await-project-start\`)`,
      `- **Özet:** ${summary || `${name} için Faz-0 teknik kapsam, mimari ve skill haritası.`}`,
      `- **Önerilen Teknoloji / Domainler:** ${resolvedDomains.join(', ')} (${resolvedStack})`,
      '',
      '## 0. Sabit Öncelik Sırası (Talimat Beklemeden Uygulanır)',
      '1. **Tasarım:** Semantic HTML5, yerel Bootstrap 5.3, sıfır inline CSS/JS/SVG, mobil uyum ve görsel doğrulama.',
      '2. **Güvenlik:** OWASP Top 10 (CSRF/XSS/SQLi/IDOR), `.env` sır kalkanı, güvenli başlıklar ve PII koruması.',
      '3. **Derli Toplu Klasör Ağacı:** Düz yığın yasak; tema/modüller alt klasörlerle kurulur (`themes/<tema>/{layouts,partials,pages,components,assets/{css,js,img,fonts},lang,config}/`, `src/{modules,services,models,views}/`).',
      '',
      '## 1. Kapsam, MVP ve Faz Sınırları',
      '- **MVP (Faz 1):** Temel veri modeli, kimlik doğrulama, ana CRUD ve arama/filtre akışları.',
      '- **Faz 2:** Rol/yetki genişlemesi, toplu işlemler, dışa aktarma (CSV/PDF) ve raporlama.',
      '- **Faz 3:** API/webhook entegrasyonları, çoklu şube/kiracı ve gelişmiş otomasyon.',
      '- **Kapsam Dışı:** Açık talep olmadan eklenen tasarım veya altyapı değişiklikleri.',
      '',
      '## 2. Benzer Proje Araştırması (product-researcher)',
      '- [ ] 3–5 gerçek rakip/örnek ürün (`web_search` / `web_fetch`) ile karşılaştırma eklenecek.',
      '- [ ] Kaçınılacak tuzaklar ve sektörel pratik standartlar not edilecek.',
      '',
      '## 3. Varlık Envanteri ve Genişletilebilir ERD',
      '| Varlık | Temel Alanlar | Kısıtlar / İndeksler | Faz-2 Genişleme Noktası |',
      '|---|---|---|---|',
      '| `users` | `id`, `email`, `role`, `created_at` | `UNIQUE(email)` | tenant/şube ilişkisi |',
      '| `items` | `id`, `owner_id`, `title`, `status`, `updated_at` | `INDEX(status, owner_id)` | etiket/kategori tablosu |',
      '| `audit_logs` | `id`, `actor_id`, `action`, `payload`, `created_at` | `INDEX(created_at)` | dış rapor aktarımı |',
      '',
      '## 4. Rol Bazlı Akışlar ve Durum Makinesi',
      '- **Roller:** Yönetici, Operatör, Salt-okunur Kullanıcı.',
      '- **Durum Akışı:** `Taslak -> Aktif -> Arşiv` (geri alınabilir; kalıcı silme açık onayla).',
      '- **UX Kapısı:** En az tıklama, akıllı varsayılanlar, boş/yükleniyor/hata durumları ve mobil uyum.',
      '',
      '## 5. Risk, Uç Durum ve Varsayım Matrisi',
      '| Risk / Uç Durum | Etki | Önlem |',
      '|---|---|---|',
      '| Eksik/boş girdi veya Türkçe karakter | Orta | UTF-8 BOM\'suz + sunucu tarafı doğrulama |',
      '| Yetkisiz erişim / sır sızıntısı | Kritik | `M2` sır kalkanı + rol kontrolü + `.env` |',
      '| Mimari katman/döngü ihlali | Yüksek | `H7` `architecture.js` + `docs/adr/` |',
      '',
      '## 6. Görev Ağacı ve M1 Skill Haritası',
      '| Domain | Lider Ajan | Önerilen Skill | Doğrulama |',
      '|---|---|---|---|',
      inferSkillMap(resolvedDomains),
      '',
      '## Onay Kapısı',
      '- [ ] Kullanıcı bu belgeyi inceleyip **"Evet, projeye başla"** onayını verdi.',
      '',
    ].join('\n');
    fs.writeFileSync(argePath, argeMd, 'utf8');
    created.push(argePath);
  } else {
    skipped.push(argePath);
  }

  if (!fs.existsSync(profilePath) || force) {
    const profileObj = {
      name,
      generatedAt: new Date().toISOString(),
      stack: resolvedStack,
      domains: resolvedDomains,
      commands: {
        verify: 'node tools/verify.js <yol>',
        bom: 'node tools/bom.js --fix <yol>',
      },
      entryPoints: [],
    };
    fs.writeFileSync(profilePath, JSON.stringify(profileObj, null, 2), 'utf8');
    created.push(profilePath);
  } else {
    skipped.push(profilePath);
  }

  try {
    const logger = require('../m3-memory/memory_logger');
    const slug = path.basename(target).toLowerCase().replace(/[^a-z0-9._-]+/g, '-') || 'workspace';
    logger.logProjectProfile({
      projectSlug: slug,
      projectDir: target,
      name,
      stack: resolvedStack,
      domains: resolvedDomains,
      hasArge: fs.existsSync(argePath),
    });
    logger.logAdr({
      id: `adr-${slug}-001`,
      projectSlug: slug,
      title: `${name} — Başlangıç Mimari ve Öncelik Kararı`,
      decision: `Stack: ${resolvedStack} | Domains: ${resolvedDomains.join(', ')} | Öncelik: 1) Tasarım 2) Güvenlik 3) Alt-klasörlü ağaç`,
      why: 'Faz-0 proje keşif onayıyla düz yığın önleyen genişletilebilir mimari standardı.',
      status: 'accepted',
    });
    logger.logResearch({
      id: `res-${slug}-arge`,
      projectSlug: slug,
      topic: `${name} — Faz-0 AR-GE ve Keşif`,
      kind: 'project-discovery',
      sources: 'product-researcher,docs/arge.md',
      summary: summary || `${name} için Faz-0 teknik kapsam ve skill haritası (${resolvedStack})`,
      decisions: `Domains: ${resolvedDomains.join(', ')}`,
      artifactPath: argePath,
    });
  } catch { /* non-fatal */ }

  return {
    status: created.length ? 'bootstrapped' : 'already-exists',
    projectDir: target,
    argePath,
    profilePath,
    adrDir,
    domains: resolvedDomains,
    created,
    skipped,
    nextQuestion: 'Dökümantasyon hazır (docs/arge.md + docs/proje_profili.json). Projeye başlayayım mı?',
  };
}

function main() {
  const args = parseFlags(process.argv.slice(2));
  const domains = args.domains ? String(args.domains).split(',').map((s) => s.trim()).filter(Boolean) : null;
  const res = bootstrapProject({
    projectDir: args.project || process.cwd(),
    name: typeof args.name === 'string' ? args.name : (args._.join(' ') || 'Yeni Proje'),
    summary: typeof args.summary === 'string' ? args.summary : '',
    domains,
    stack: typeof args.stack === 'string' ? args.stack : '',
    force: Boolean(args.force),
  });
  console.log(args.json ? JSON.stringify(res, null, 2) : `PROJECT_BOOTSTRAP [${res.status}] created=${res.created.length} skipped=${res.skipped.length}\n  → ${res.nextQuestion}`);
}

if (require.main === module) main();

module.exports = { bootstrapProject, inferDomains };
