/**
 * Developer power-tools for master-suite MCP server:
 *  - ast_grep_search: AST-based structural code search & safe rewrite (@ast-grep/cli)
 *  - repomix_pack: Repository packer for AI context (repomix)
 *  - context7_docs: Live, version-accurate library documentation (Context7 API)
 *  - skills_discover: Search reusable agent skills (vercel-labs/skills)
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const { execFile } = require('child_process');
const { text, fail, truncate, resolvePath } = require('./common');

const execFileAsync = promisify(execFile);

function resolveGlobalCmd(name) {
  const npmDir = process.env.APPDATA
    ? path.join(process.env.APPDATA, 'npm')
    : path.join(os.homedir(), 'AppData', 'Roaming', 'npm');
  if (process.platform === 'win32') {
    const cmdPath = path.join(npmDir, `${name}.cmd`);
    if (fs.existsSync(cmdPath)) return cmdPath;
    return `${name}.cmd`;
  }
  return name;
}

async function execCli(binName, args, cwd) {
  const bin = resolveGlobalCmd(binName);
  const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
  const command = isCmd ? 'cmd.exe' : bin;
  const finalArgs = isCmd ? ['/d', '/s', '/c', bin, ...args.map(String)] : args.map(String);

  try {
    const { stdout, stderr } = await execFileAsync(command, finalArgs, {
      cwd: cwd || process.cwd(),
      encoding: 'utf8',
      timeout: 90000,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    const out = [stdout, stderr].filter((s) => s && s.trim()).join('\n').trim();
    return { ok: true, output: out || '(çıktı yok)' };
  } catch (err) {
    // ast-grep returns exit code 1 when no matches are found
    if (binName === 'ast-grep' && err.code === 1 && !err.stderr) {
      return { ok: true, output: 'Eşleşme bulunamadı.' };
    }
    const out = [err.stdout, err.stderr, err.message].filter((s) => s && String(s).trim()).join('\n').trim();
    return { ok: false, output: out || `${binName} çalıştırılamadı.` };
  }
}

const S = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) });
const str = (description) => ({ type: 'string', description });
const bool = (description) => ({ type: 'boolean', description });

const tools = [
  {
    name: 'ast_grep_search',
    description: 'Structural AST code search & optional rewrite via ast-grep (understands syntax, not raw regex).',
    annotations: { readOnlyHint: true },
    inputSchema: S({
      pattern: str('AST pattern (e.g. "console.log($$$ARGS)")'),
      path: str('Target file or directory (default ".")'),
      lang: str('Language id (php, js, ts, tsx, py, cs, go, rust, html, css...)'),
      rewrite: str('Optional replacement AST pattern'),
      apply: bool('Apply rewrite in-place (--update-all). Default false (dry preview).'),
    }, ['pattern']),
    handler: async (a) => {
      const target = resolvePath(a.path || '.');
      const args = ['run', '--pattern', a.pattern];
      if (a.lang) args.push('--lang', a.lang);
      if (a.rewrite) {
        args.push('--rewrite', a.rewrite);
        if (a.apply) args.push('--update-all');
      }
      args.push(target);
      const r = await execCli('ast-grep', args, fs.statSync(target).isDirectory() ? target : path.dirname(target));
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'repomix_pack',
    description: 'Pack a local directory or remote GitHub repo into an AI-friendly file via repomix.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({
      target: str('Local directory path or GitHub URL/slug (default ".")'),
      style: { type: 'string', enum: ['xml', 'markdown', 'plain'] },
      compress: bool('Extract structural signatures only (--compress) to save tokens'),
      include: str('Comma-separated include globs (e.g. "app/**/*.php")'),
      ignore: str('Comma-separated ignore globs'),
      output: str('Optional output file path (default temp file)'),
    }),
    handler: async (a) => {
      const target = a.target || '.';
      const isRemote = /^(https?:\/\/|[\w-]+\/[\w.-]+$)/.test(target) && !fs.existsSync(target);
      const outPath = a.output
        ? resolvePath(a.output)
        : path.join(os.tmpdir(), 'master-suite', `repomix-${Date.now()}.${a.style === 'markdown' ? 'md' : a.style === 'plain' ? 'txt' : 'xml'}`);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });

      const args = isRemote ? ['--remote', target] : [resolvePath(target)];
      args.push('--style', a.style || 'markdown', '--output', outPath, '--quiet');
      if (a.compress) args.push('--compress');
      if (a.include) args.push('--include', a.include);
      if (a.ignore) args.push('--ignore', a.ignore);

      const r = await execCli('repomix', args, isRemote ? process.cwd() : resolvePath(target));
      if (!r.ok) return fail(truncate(r.output));

      try {
        const stat = fs.statSync(outPath);
        const preview = fs.readFileSync(outPath, 'utf8').slice(0, 3500);
        return text(`Repomix paketi hazır: ${outPath} (${stat.size} bayt)\n\n${preview}${stat.size > 3500 ? '\n[... devamı dosyada; fs_read ile okuyabilirsiniz ...]' : ''}`);
      } catch (err) {
        return fail(`Repomix çıktısı okunamadı: ${err.message}`);
      }
    },
  },
  {
    name: 'context7_docs',
    description: 'Fetch live, version-accurate library documentation and code snippets via Context7.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({
      library: str('Library or framework name (e.g. "react", "laravel", "bootstrap", "nextjs")'),
      query: str('Topic or API question (e.g. "useState", "middleware", "modal")'),
    }, ['library', 'query']),
    handler: async (a) => {
      try {
        const searchUrl = `https://context7.com/api/v2/libs/search?libraryName=${encodeURIComponent(a.library)}&query=${encodeURIComponent(a.query)}`;
        const sRes = await fetch(searchUrl, { signal: AbortSignal.timeout(15000) });
        if (!sRes.ok) return fail(`Context7 arama hatası: HTTP ${sRes.status}`);
        const sJson = await sRes.json();
        const first = (sJson.results || [])[0];
        if (!first || !first.id) return fail(`Kütüphane bulunamadı: ${a.library}`);

        const ctxUrl = `https://context7.com/api/v2/context?libraryId=${encodeURIComponent(first.id)}&query=${encodeURIComponent(a.query)}`;
        const cRes = await fetch(ctxUrl, { signal: AbortSignal.timeout(20000) });
        if (!cRes.ok) return fail(`Context7 doküman hatası: HTTP ${cRes.status}`);
        const body = await cRes.text();
        return text(truncate(`Kaynak: ${first.title || first.id} (${first.id})\n\n${body}`));
      } catch (err) {
        return fail(`Context7 isteği başarısız: ${err.message}`);
      }
    },
  },
  {
    name: 'skills_discover',
    description: 'Search reusable agent skills from the skills.sh ecosystem (vercel-labs/skills).',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ query: str('Keyword to search (e.g. "react", "seo", "testing")') }, ['query']),
    handler: async (a) => {
      const r = await execCli('skills', ['find', a.query]);
      return r.ok ? text(truncate(r.output)) : fail(truncate(r.output));
    },
  },
  {
    name: 'design_dna_extract',
    description: 'Extract Design DNA tokens (palette, fonts, CSS variables, radii) from a reference URL.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({ url: str('Reference https:// URL to extract design tokens from') }, ['url']),
    handler: async (a) => {
      let base;
      try { base = new URL(a.url); } catch { return fail(`Geçersiz URL: ${a.url}`); }
      try {
        const res = await fetch(base.href, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'master-suite-design-dna/1.0' } });
        if (!res.ok) return fail(`Sayfa alınamadı: HTTP ${res.status}`);
        const html = await res.text();
        const cssLinks = [...html.matchAll(/<link\b[^>]+rel=["'][^"']*stylesheet[^"']*["'][^>]+href=["']([^"']+)["']/gi)]
          .map((m) => { try { return new URL(m[1], base).href; } catch { return null; } })
          .filter(Boolean)
          .slice(0, 4);
        const cssTexts = await Promise.all(cssLinks.map(async (u) => {
          try {
            const cr = await fetch(u, { signal: AbortSignal.timeout(8000) });
            return cr.ok ? (await cr.text()).slice(0, 120000) : '';
          } catch { return ''; }
        }));
        const allCss = cssTexts.join('\n');
        const freq = (re, limit = 12) => {
          const m = new Map();
          for (const hit of allCss.matchAll(re)) {
            const k = hit[0].toLowerCase();
            m.set(k, (m.get(k) || 0) + 1);
          }
          return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, limit).map(([v]) => v);
        };
        const cssVars = [...allCss.matchAll(/--([a-z0-9-]+)\s*:\s*([^;}{]{1,60})/gi)]
          .slice(0, 20)
          .reduce((acc, m) => { acc['--' + m[1]] = m[2].trim(); return acc; }, {});
        const fonts = [...new Set([...allCss.matchAll(/font-family\s*:\s*([^;}{]{1,80})/gi)].map((m) => m[1].trim()))].slice(0, 8);
        const themeColor = (html.match(/<meta\b[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i) || [])[1] || null;
        const dna = {
          url: base.href,
          themeColor,
          colors: freq(/#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi, 12),
          fonts,
          radii: freq(/border-radius\s*:\s*[^;}{]{1,30}/gi, 8),
          cssVars,
        };
        return text(truncate(JSON.stringify(dna, null, 2)));
      } catch (err) {
        return fail(`Design DNA çıkarılamadı: ${err.message}`);
      }
    },
  },
];

module.exports = { tools };
