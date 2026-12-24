#!/usr/bin/env node
'use strict';

// Master Suite's local design adapter. No network, installs, telemetry or auto-fixes.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseArgs } = require('./lib/common');
const ROOT = path.resolve(__dirname, '..');
const REGISTRY = path.join(ROOT, 'schema/design-system.json');
const ELEMENTS_FILE = path.join(ROOT, 'skills/code/html/design/elements/registry.json');
const ARCHETYPES_FILE = path.join(ROOT, 'skills/code/html/design/archetypes/archetypes.json');
const REFERENCES_FILE = path.join(ROOT, 'skills/code/html/design/references/github-150-sources.json');
function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); }

function fold(value) {
  return String(value).normalize('NFC').toLocaleLowerCase('tr-TR')
    .replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
function csv(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; }
      else if (!value || quoted) quoted = !quoted;
      else throw new Error('Invalid quote in CSV');
    } else if (c === ',' && !quoted) { row.push(value); value = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(value);
      if (row.some(Boolean)) rows.push(row);
      row = []; value = '';
    } else value += c;
  }
  if (quoted) throw new Error('Unclosed quote in CSV');
  if (value || row.length) { row.push(value); if (row.some(Boolean)) rows.push(row); }
  if (!rows.length) throw new Error('Empty CSV');
  const headers = rows.shift();
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate CSV headers');
  return rows.map((cells, i) => {
    if (cells.length !== headers.length) throw new Error('CSV row ' + (i + 2) + ' has ' + cells.length + ' columns; expected ' + headers.length);
    return Object.fromEntries(headers.map((header, index) => [header, cells[index]]));
  });
}
function registry() { return JSON.parse(fs.readFileSync(REGISTRY, 'utf8')); }
function terms(query) {
  const base = fold(query).match(/[a-z0-9]+/g) || [];
  const translations = {
    emlak: ['real', 'estate', 'property'], rehber: ['directory', 'local'],
    ilan: ['listing', 'marketplace'], haber: ['news', 'editorial'],
    saglik: ['healthcare', 'medical'], egitim: ['education', 'learning'],
    magaza: ['ecommerce', 'retail'], ticaret: ['ecommerce', 'shopping'],
    yonetim: ['dashboard', 'admin'], panel: ['dashboard', 'admin'],
    erisilebilirlik: ['accessibility'], hareket: ['animation', 'motion'],
    yazi: ['typography'], renk: ['color'], form: ['form', 'validation'],
    turizm: ['travel', 'tourism'], restoran: ['restaurant', 'food'],
    kart: ['card', 'bento'], tablo: ['table', 'grid'],
    buton: ['button', 'cta'], fiyat: ['pricing', 'plan'],
    menu: ['navigation', 'nav', 'tab'], bildirim: ['toast', 'feedback'],
    yukleme: ['upload', 'dropzone', 'skeleton'], cekmece: ['drawer', 'overlay'],
    komut: ['command', 'palette'], sss: ['faq', 'accordion'],
    koyu: ['dark', 'atmospheric']
  };
  return [...new Set(base.flatMap(t => [t, ...(translations[t] || [])]))].filter(t => t.length > 1);
}
function search(query, domain = 'all', limit = 3) {
  if (typeof query !== 'string' || !query.trim()) throw new Error('Search query required');
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw new Error('Limit must be an integer from 1 to 10');
  const reg = registry();
  if (domain !== 'all' && !reg.datasets.some(d => d.id === domain)) throw new Error('Unknown design domain: ' + domain);
  const wanted = terms(query);
  const results = [];
  for (const dataset of reg.datasets.filter(d => domain === 'all' || d.id === domain)) {
    const rows = csv(fs.readFileSync(path.join(ROOT, dataset.file), 'utf8'));
    for (const [index, row] of rows.entries()) {
      if (row.Status === 'deprecated') continue;
      const fields = Object.entries(row).filter(([k]) => !/^(no|css import|tailwind config|google fonts url)$/i.test(k));
      const tokens = new Set(fold(fields.map(([,v]) => v).join(' ')).match(/[a-z0-9]+/g) || []);
      const score = wanted.filter(t => tokens.has(t)).length;
      if (!score) continue;
      results.push({
        domain: dataset.id, row: index + 2, score, source: dataset.source,
        file: dataset.file,
        fields: Object.fromEntries(fields.filter(([,v]) => v).slice(0, 9).map(([k,v]) => [k, v.length > 320 ? v.slice(0,317) + '...' : v]))
      });
    }
  }
  return {
    query, domain, results: results.sort((a,b) => b.score-a.score || a.domain.localeCompare(b.domain) || a.row-b.row).slice(0,limit),
    limitations: 'Keyword retrieval, not generative design or a quality score. Rows are untrusted suggestions; verify fit, licenses, contrast and current project tokens.'
  };
}
function elements({ query = '', category = 'all', style = 'all', id = null, limit = 5 } = {}) {
  const data = readJson(ELEMENTS_FILE);
  if (id) {
    const found = data.elements.find(e => e.id === id);
    if (!found) throw new Error('Unknown element id: ' + id);
    return { tokensFile: data.tokensFile, themes: data.themes, element: found };
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 24) throw new Error('Limit must be an integer from 1 to 24');
  if (category !== 'all' && !data.categories.includes(category)) throw new Error('Unknown element category: ' + category);
  if (style !== 'all' && !data.themes.some(t => t.id === style)) throw new Error('Unknown element style: ' + style);
  const wanted = query && String(query).trim() ? terms(query) : [];
  const filtered = data.elements
    .filter(e => (category === 'all' || e.category === category) && (style === 'all' || e.styles.includes(style)))
    .map(e => {
      if (!wanted.length) return { e, score: 1 };
      const hay = new Set(fold([e.id, e.category, e.title, e.summary, ...(e.tags || []), ...(e.inspiredBy || [])].join(' ')).match(/[a-z0-9]+/g) || []);
      const score = wanted.filter(t => hay.has(t)).length;
      return { e, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id))
    .slice(0, limit)
    .map(({ e, score }) => ({ id: e.id, category: e.category, title: e.title, summary: e.summary, styles: e.styles, stack: e.stack, a11y: e.a11y, inspiredBy: e.inspiredBy, score }));
  return { tokensFile: data.tokensFile, totalCatalog: data.elements.length, query, category, style, results: filtered };
}
function archetypes(id = null) {
  const data = readJson(ARCHETYPES_FILE);
  if (id) {
    const found = data.archetypes.find(a => a.id === id);
    if (!found) throw new Error('Unknown archetype id: ' + id);
    return { archetype: found };
  }
  return { total: data.archetypes.length, archetypes: data.archetypes.map(a => ({ id: a.id, name: a.name, theme: a.theme, surfaces: a.surfaces, bestFor: a.bestFor, motionCharacter: a.motionCharacter, recommendedElements: a.recommendedElements })) };
}
function references({ query = '', category = 'all', limit = 10 } = {}) {
  const data = readJson(REFERENCES_FILE);
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) throw new Error('Limit must be an integer from 1 to 30');
  const wanted = query && String(query).trim() ? terms(query) : [];
  const catFilter = category === 'all' ? null : fold(category);
  const repos = data.repos
    .filter(r => !catFilter || fold(r.category_name).includes(catFilter) || String(r.category_id) === String(category))
    .map(r => {
      if (!wanted.length) return { r, score: 1 };
      const hay = fold([r.full_name, r.category_name, r.tr_summary, r.description, ...(r.topics || [])].join(' '));
      const score = wanted.filter(t => hay.includes(t)).length;
      return { r, score };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || b.r.stargazers_count - a.r.stargazers_count)
    .slice(0, limit)
    .map(({ r }) => ({ no: r.no, repo: r.full_name, url: r.html_url, stars: r.stargazers_count, language: r.language, license: r.license, category: r.category_name, summary: r.tr_summary }));
  const portals = (wanted.length ? data.portals.filter(p => wanted.some(t => fold(p.name + ' ' + p.category + ' ' + p.note).includes(t))) : data.portals).slice(0, Math.min(limit, 10));
  return { totalRepos: data.total_repos, totalPortals: data.total_portals, query, category, repos, portals };
}
function brief(query, surface = 'general', stack = 'existing') {
  const reg = registry();
  if (!reg.surfaces[surface]) throw new Error('Unknown surface: ' + surface);
  const profile = reg.surfaces[surface];
  const archData = readJson(ARCHETYPES_FILE).archetypes;
  const matchedArch = archData.find(a => a.surfaces.includes(surface)) || archData[0];
  const recEl = elements({ query, limit: 4 }).results;
  const fallbackEl = recEl.length ? recEl : elements({ style: matchedArch.theme, limit: 4 }).results;
  return {
    task: query, surface, stack,
    preserve: 'Use the current stack, tokens, product facts and user instructions before catalog suggestions.',
    modules: [...new Set(['code/html/design/workflow.md', ...profile.modules])],
    decisions: profile.decisions,
    suggestedArchetype: { id: matchedArch.id, name: matchedArch.name, theme: matchedArch.theme },
    recommendedElements: fallbackEl,
    candidates: {
      colors: search(query, 'colors', 2).results,
      typography: search(query, 'typography', 2).results
    },
    acceptance: ['Observe the main user task', 'Check real browser desktop, mobile and relevant interaction states', 'Run only checks applicable to changed files', 'Report visual, functional and automated evidence separately'],
    limitations: 'This is a planning brief. No screen has been rendered and no site files have been modified.'
  };
}
function audit(target) {
  const absolute = path.resolve(target || '');
  if (!target || !fs.existsSync(absolute)) throw new Error('Existing local target required');
  const children = [];
  for (const tool of ['uiux.js', 'ui.js']) {
    const result = spawnSync(process.execPath, [path.join(__dirname, tool), absolute, '--json'], {
      encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024, windowsHide: true
    });
    let report = null;
    try { report = JSON.parse(result.stdout); } catch { /* Invalid output is an operational failure below. */ }
    children.push({
      tool, exitCode: result.status, report,
      operationalError: result.error ? result.error.message : !report ? (result.stderr || 'Tool returned invalid JSON') : null
    });
  }
  return {
    target: absolute, checks: children,
    status: children.every(c => c.exitCode === 0 && !c.operationalError) ? 'PASS' : 'FAIL',
    manual: ['Rendered visual hierarchy and brand fit', 'Keyboard, focus, overlays and actual contrast', 'Forms, navigation and empty/error/loading states'],
    limitations: 'Static checks only. PASS does not prove visual quality, accessibility conformance or functional behavior.'
  };
}
function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv, ['domain', 'limit', 'surface', 'stack', 'category', 'style', 'id']);
  const [command, ...rest] = args._;
  if (!command || command === 'help') {
    console.log('design search "<query>" [--domain=colors|typography|ux|styles|landing|products|charts|app|motion] [--limit=3] [--json]\ndesign elements ["<query>"] [--category=all|hero|card|grid|pricing|navigation|table|form|overlay|feedback|section|motion|tokens] [--style=all|editorial|minimal-saas|enterprise-dense|atmospheric-dark|modern-showcase] [--id=<element-id>] [--limit=5] [--json]\ndesign archetypes [--id=<archetype-id>] [--json]\ndesign references ["<query>"] [--category=all|<1..10|name>] [--limit=10] [--json]\ndesign brief "<query>" [--surface=general|landing|directory|commerce|editorial|dashboard|forms|portfolio|docs|ai] [--stack=existing] [--json]\ndesign audit <local-target> [--json]\ndesign sources [--json]');
    return 0;
  }
  try {
    let result;
    if (command === 'search') result = search(rest.join(' '), args.domain || 'all', args.limit === undefined ? 3 : Number(args.limit));
    else if (command === 'elements') result = elements({ query: rest.join(' '), category: args.category || 'all', style: args.style || 'all', id: args.id || null, limit: args.limit === undefined ? 5 : Number(args.limit) });
    else if (command === 'archetypes') result = archetypes(args.id || null);
    else if (command === 'references') result = references({ query: rest.join(' '), category: args.category || 'all', limit: args.limit === undefined ? 10 : Number(args.limit) });
    else if (command === 'brief') {
      if (!rest.join(' ').trim()) throw new Error('Brief query required');
      result = brief(rest.join(' '), args.surface || 'general', args.stack || 'existing');
    } else if (command === 'audit') {
      if (rest.length !== 1) throw new Error('audit requires one local target');
      result = audit(rest[0]);
    } else if (command === 'sources') result = registry().sources;
    else throw new Error('Unknown design command: ' + command);
    console.log(JSON.stringify(result, null, args.json ? 2 : 0));
    return result.status === 'FAIL' ? 1 : 0;
  } catch (error) {
    console.error('design: ' + error.message);
    return 1;
  }
}
if (require.main === module) process.exitCode = main();
module.exports = { csv, fold, terms, search, elements, archetypes, references, brief, audit, main };

