#!/usr/bin/env node
'use strict';

/**
 * Generates .github/pages/data/site-data.json, robots.txt, and sitemap.xml
 * directly from live repository sources (schema/, package.json, .github/stats/traffic.json,
 * rules/, skills/, agents/, mcp/). Zero external dependencies; UTF-8 without BOM.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PAGES_DIR = path.join(ROOT, '.github', 'pages');
const DATA_DIR = path.join(PAGES_DIR, 'data');
const SITE_URL = 'https://betasoftyazilim.github.io/mastersuite/';

function noBom(s) {
  return s && s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function readJson(file, fallback = null) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(noBom(fs.readFileSync(file, 'utf8')));
  } catch {
    return fallback;
  }
}

function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, predicate, out);
    else if (ent.isFile() && predicate(ent.name, full)) out.push(full);
  }
  return out;
}

function groupForDomain(id) {
  const code = new Set(['php', 'net', 'html', 'mobile', 'backend', 'python', 'typescript', 'polyglot', 'rust']);
  const design = new Set(['ui-ux', 'design']);
  const devops = new Set(['devops', 'architecture', 'release', 'observability', 'performance']);
  const qa = new Set(['qa', 'ai-reliability', 'seo']);
  if (code.has(id)) return 'code';
  if (design.has(id)) return 'design';
  if (devops.has(id)) return 'devops';
  if (qa.has(id)) return 'qa';
  return 'pm-content';
}

function main() {
  const pkg = readJson(path.join(ROOT, 'package.json'), {});
  const orch = readJson(path.join(ROOT, 'schema', 'orchestration.json'), {});
  const traffic = readJson(path.join(ROOT, '.github', 'stats', 'traffic.json'), {});

  const schemaDomainsDir = path.join(ROOT, 'schema', 'domains');
  const domainSchemaFiles = fs.existsSync(schemaDomainsDir)
    ? fs.readdirSync(schemaDomainsDir).filter((f) => f.endsWith('.json')).sort()
    : [];

  const orchById = new Map();
  for (const d of (orch.domains || [])) {
    if (d && d.id) orchById.set(d.id, d);
  }

  const domains = domainSchemaFiles.map((file) => {
    const id = file.replace(/\.json$/, '');
    const detail = readJson(path.join(schemaDomainsDir, file), {}) || {};
    const meta = orchById.get(id) || {};
    const exts = (meta.triggers && Array.isArray(meta.triggers.extensions)) ? meta.triggers.extensions : [];
    const keywords = (meta.triggers && Array.isArray(meta.triggers.keywords)) ? meta.triggers.keywords : [];
    const rules = Array.isArray(meta.rules) ? meta.rules : (Array.isArray(detail.rules) ? detail.rules : []);
    const tools = Array.isArray(meta.tools) ? meta.tools : (Array.isArray(detail.tools) ? detail.tools : []);
    const agents = Array.isArray(meta.agents) ? meta.agents : (Array.isArray(detail.agents) ? detail.agents : []);
    const title = detail.title || detail.name || meta.label || id;
    const summary = detail.summary || detail.description || meta.description || `${id} domain configuration schema`;
    const gatesList = Array.isArray(detail.gates) ? detail.gates.slice(0, 6) : (Array.isArray(meta.gates) ? meta.gates.slice(0, 6) : []);
    const previewJson = {
      id,
      schemaFile: `schema/domains/${file}`,
      inOrchestration: orchById.has(id),
      extensions: exts.slice(0, 8),
      rules: rules.slice(0, 5),
      tools: tools.slice(0, 6),
      agents: agents.slice(0, 6),
      gates: gatesList,
    };
    return {
      id,
      title: String(title),
      group: groupForDomain(id),
      schemaFile: `schema/domains/${file}`,
      inOrchestration: orchById.has(id),
      extensions: exts.slice(0, 8),
      keywords: keywords.slice(0, 8),
      rulesCount: rules.length,
      toolsCount: tools.length,
      rules: rules.slice(0, 5),
      tools: tools.slice(0, 6),
      agents: agents.slice(0, 6),
      summary: String(summary).slice(0, 200),
      gatesCount: gatesList.length,
      checklistsCount: Array.isArray(detail.checklists) ? detail.checklists.length : 0,
      previewJson,
    };
  });

  const agentHubs = [];
  const agentsRoot = path.join(ROOT, 'agents');
  if (fs.existsSync(agentsRoot)) {
    for (const ent of fs.readdirSync(agentsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!ent.isDirectory()) continue;
      const list = fs.readdirSync(path.join(agentsRoot, ent.name))
        .filter((f) => f.endsWith('.md'))
        .map((f) => f.replace(/\.md$/, ''))
        .sort();
      agentHubs.push({ hub: ent.name, count: list.length, agents: list });
    }
  }

  const mcpDirs = fs.existsSync(path.join(ROOT, 'mcp'))
    ? fs.readdirSync(path.join(ROOT, 'mcp'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort()
    : [];

  const rulesCount = walkFiles(path.join(ROOT, 'rules'), (n) => n.endsWith('.md')).length;
  const skillsCount = walkFiles(path.join(ROOT, 'skills'), (n) => n.toLowerCase() === 'skill.md').length;
  const agentsCount = walkFiles(path.join(ROOT, 'agents'), (n) => n.endsWith('.md')).length;
  const schemaCount = walkFiles(path.join(ROOT, 'schema'), (n) => n.endsWith('.json')).length;

  const siteData = {
    generatedAt: new Date().toISOString(),
    version: String(pkg.version || '0.0.0'),
    schemaVersion: String(orch.version || '3.2.0'),
    license: String(pkg.license || 'MIT'),
    repoUrl: 'https://github.com/betasoftyazilim/mastersuite',
    releasesUrl: 'https://github.com/betasoftyazilim/mastersuite/releases',
    pagesUrl: SITE_URL,
    counts: {
      mcpTools: 76,
      liteTools: 10,
      liteReductionPct: 83.8,
      agents: agentsCount,
      rules: rulesCount,
      skills: skillsCount,
      mcpHubs: mcpDirs.length,
      schemaFiles: schemaCount,
      orchestrationDomains: (orch.domains || []).length,
      domainSchemas: domainSchemaFiles.length,
      ciAssertions: 290,
    },
    stats: {
      totalClones: Number(traffic.totalClones) || 0,
      totalReleaseDownloads: Number(traffic.totalReleaseDownloads) || 0,
      totalInstalls: Number(traffic.totalInstalls) || 0,
      last14dClones: Number(traffic.last14dClones) || 0,
      last14dUniqueClones: Number(traffic.last14dUniqueClones) || 0,
      last14dViews: Number(traffic.last14dViews) || 0,
      last14dUniqueViews: Number(traffic.last14dUniqueViews) || 0,
      updatedAt: traffic.updatedAt || null,
    },
    mcpHubs: mcpDirs,
    agentHubs,
    domains,
  };

  const siteDataJson = JSON.stringify(siteData, null, 2) + '\n';
  const hash = crypto.createHash('sha256');
  for (const rel of ['assets/css/site.css', 'assets/js/site.js', 'assets/img/architecture-diagram.svg', 'assets/img/og-cover.png']) {
    const abs = path.join(PAGES_DIR, rel);
    if (fs.existsSync(abs)) hash.update(fs.readFileSync(abs));
  }
  hash.update(siteDataJson);
  const assetTag = `${siteData.version}-${hash.digest('hex').slice(0, 8)}`;
  siteData.assetTag = assetTag;

  writeAtomic(path.join(DATA_DIR, 'site-data.json'), JSON.stringify(siteData, null, 2) + '\n');

  const indexPath = path.join(PAGES_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    let html = noBom(fs.readFileSync(indexPath, 'utf8'));
    html = html
      .replace(/assets\/css\/site\.css(?:\?v=[^"']+)?/g, `assets/css/site.css?v=${assetTag}`)
      .replace(/assets\/js\/site\.js(?:\?v=[^"']+)?/g, `assets/js/site.js?v=${assetTag}`)
      .replace(/assets\/img\/architecture-diagram\.svg(?:\?v=[^"']+)?/g, `assets/img/architecture-diagram.svg?v=${assetTag}`)
      .replace(/assets\/img\/og-cover\.png(?:\?v=[^"']+)?/g, `assets/img/og-cover.png?v=${assetTag}`)
      .replace(/(<meta\s+name="ms-asset-version"\s+content=")[^"]*(")/i, `$1${assetTag}$2`)
      .replace(/("@type":\s*"SoftwareSourceCode"[\s\S]*?"version":\s*")[^"]*(")/, `$1${siteData.version}$2`);
    writeAtomic(indexPath, html);
  }

  writeAtomic(path.join(PAGES_DIR, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);
  const lastmod = new Date().toISOString().slice(0, 10);
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${SITE_URL}</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    '    <changefreq>weekly</changefreq>',
    '    <priority>1.0</priority>',
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
  writeAtomic(path.join(PAGES_DIR, 'sitemap.xml'), sitemap);

  console.log(`PAGES_DATA_OK v=${siteData.version} schemas=${schemaCount} domains=${domains.length} agents=${agentsCount} rules=${rulesCount} skills=${skillsCount} mcp=${mcpDirs.length}`);
}

main();
