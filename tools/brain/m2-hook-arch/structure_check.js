#!/usr/bin/env node
'use strict';

/**
 * Folder-Tree Discipline Checker (tools/brain/m2-hook-arch/structure_check.js).
 * Enforces Owner Priority #3 automatically (no prompt reminder needed):
 *   1. Tasarım (Design)  2. Güvenlik (Security)  3. Derli Toplu Klasör Ağacı (Extensible Tree)
 * Flags flat-pile antipatterns (e.g., loose files dumped directly into themes/ or mixed code piles)
 * and suggests clean nested subfolder layouts. Zero dependencies; UTF-8 without BOM.
 *
 * Usage: node tools/brain/m2-hook-arch/structure_check.js [projectDir] [--json]
 */

const fs = require('fs');
const path = require('path');

const PROJECT_PRIORITIES = [
  { rank: 1, id: 'design', label: 'Tasarım', rule: 'Semantic HTML5, yerel Bootstrap 5.3, sıfır inline CSS/JS/SVG, yüksek kontrast, mobil uyum, görsel doğrulama.' },
  { rank: 2, id: 'security', label: 'Güvenlik', rule: 'OWASP Top 10 (CSRF/XSS/SQLi/IDOR), .env sır kalkanı, güvenli başlıklar, PII sızıntı koruması.' },
  { rank: 3, id: 'folder-tree', label: 'Klasör Ağacı', rule: 'Düz yığın yasak; modül ve tema yapıları alt klasörlerle (layouts/partials/pages/assets/css,js,img,config,lang) geliştirilebilir kurulur.' },
];

const RECOMMENDED_TREES = {
  theme: 'themes/<tema>/{layouts,partials,pages,components,assets/{css,js,img,fonts},lang,config}/',
  webApp: 'src/{modules,services,models,views,assets/{css,js,img}}/ + docs/{adr,specs/{active,archived}}/',
  api: 'src/{api,application,domain,infrastructure,config}/ + tests/',
};

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'vendor', 'bin', 'obj', 'target', '__pycache__']);
const MIXED_CODE_EXTS = new Set(['.php', '.html', '.htm', '.css', '.js', '.ts', '.tsx', '.jsx', '.py', '.cs', '.rs', '.sql']);

function checkFolderStructure(projectDir) {
  const root = path.resolve(projectDir || process.cwd());
  const warnings = [];
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return { status: 'skipped', root, warnings: [], recommended: RECOMMENDED_TREES };
  }

  // 1. Check themes/ (or theme/) for flat loose files instead of themes/<name>/{layouts,partials,assets/...}
  for (const dirName of ['themes', 'theme', 'temalar']) {
    const tDir = path.join(root, dirName);
    if (!fs.existsSync(tDir) || !fs.statSync(tDir).isDirectory()) continue;
    const entries = fs.readdirSync(tDir, { withFileTypes: true });
    const looseCode = entries.filter((e) => e.isFile() && MIXED_CODE_EXTS.has(path.extname(e.name).toLowerCase()));
    if (looseCode.length >= 2) {
      warnings.push({
        id: 'flat-theme-root',
        path: dirName,
        count: looseCode.length,
        msg: `${dirName}/ içinde düz yığılmış ${looseCode.length} dosya var; önerilen ağaç: ${RECOMMENDED_TREES.theme}`,
      });
    }
    for (const sub of entries.filter((e) => e.isDirectory() && !SKIP_DIRS.has(e.name))) {
      const subDir = path.join(tDir, sub.name);
      const subEntries = fs.readdirSync(subDir, { withFileTypes: true });
      const subCode = subEntries.filter((e) => e.isFile() && MIXED_CODE_EXTS.has(path.extname(e.name).toLowerCase()));
      const hasAssetsOrLayers = subEntries.some((e) => e.isDirectory() && /^(?:assets|layouts|partials|pages|components|css|js|views)$/i.test(e.name));
      if (subCode.length >= 4 && !hasAssetsOrLayers) {
        warnings.push({
          id: 'flat-theme-folder',
          path: `${dirName}/${sub.name}`,
          count: subCode.length,
          msg: `${dirName}/${sub.name}/ düz yapıda (${subCode.length} dosya); layouts/, partials/, assets/{css,js,img}/ alt klasörlerine böl.`,
        });
      }
    }
  }

  // 2. Check top-level src/ or root for mixed flat pile (>= 8 mixed code files, >= 3 extensions, 0 subdirs)
  for (const checkRel of ['.', 'src', 'app', 'components', 'modules']) {
    const d = path.resolve(root, checkRel);
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
    const entries = fs.readdirSync(d, { withFileTypes: true }).filter((e) => !SKIP_DIRS.has(e.name));
    const codeFiles = entries.filter((e) => e.isFile() && MIXED_CODE_EXTS.has(path.extname(e.name).toLowerCase()));
    const exts = new Set(codeFiles.map((e) => path.extname(e.name).toLowerCase()));
    const subdirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.'));
    if (codeFiles.length >= 8 && exts.size >= 3 && subdirs.length === 0) {
      warnings.push({
        id: 'flat-mixed-pile',
        path: checkRel === '.' ? 'root' : checkRel,
        count: codeFiles.length,
        msg: `${checkRel === '.' ? 'Kök dizin' : checkRel + '/'} düz yığın (${codeFiles.length} karışık dosya, alt klasör yok); önerilen ağaç: ${RECOMMENDED_TREES.webApp}`,
      });
    }
  }

  return {
    status: warnings.length ? 'warn' : 'ok',
    root,
    warnings,
    recommended: RECOMMENDED_TREES,
  };
}

function main() {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith('--')) || process.cwd();
  const res = checkFolderStructure(target);
  if (args.includes('--json')) {
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  console.log(`STRUCTURE_CHECK [${res.status}] warnings=${res.warnings.length} root=${res.root}`);
  for (const w of res.warnings) console.log(`  - [${w.id}] ${w.msg}`);
}

if (require.main === module) main();

module.exports = { PROJECT_PRIORITIES, RECOMMENDED_TREES, checkFolderStructure };
