/**
 * Developer power-tools for master-suite MCP server:
 *  - ast_grep_search: AST-based structural code search & safe rewrite (@ast-grep/cli)
 *  - repomix_pack: Repository packer for AI context (repomix)
 *  - context7_docs: Live, version-accurate library documentation (Context7 API)
 *  - skills_discover: Search reusable agent skills (vercel-labs/skills)
 *  - rea_run: Reverse engineer binaries, JS/Electron apps, .NET assemblies, APKs, archives & websites (rea-agents)
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { promisify } = require('util');
const { execFile, execFileSync } = require('child_process');
const { text, fail, truncate, resolvePath } = require('./common');
const { readEnvFile, resolveMssqlConfig, runSqlcmd, parseSchemaTable } = require('./mssql_helper');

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

function resolveReaEntry() {
  const npmDir = process.env.APPDATA
    ? path.join(process.env.APPDATA, 'npm')
    : path.join(os.homedir(), 'AppData', 'Roaming', 'npm');
  const candidates = [
    path.join(npmDir, 'node_modules', 'rea-agents', 'scripts', 'rea.mjs'),
    '/usr/local/lib/node_modules/rea-agents/scripts/rea.mjs',
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function execRea(cliArgs, cwd) {
  const entry = resolveReaEntry();
  if (entry) {
    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, [entry, ...cliArgs.map(String)], {
        cwd: cwd || process.cwd(),
        encoding: 'utf8',
        timeout: 120000,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      });
      const out = [stdout, stderr].filter((s) => s && s.trim()).join('\n').trim();
      return { ok: true, output: out || '(çıktı yok)' };
    } catch (err) {
      const out = [err.stdout, err.stderr, err.message].filter((s) => s && String(s).trim()).join('\n').trim();
      return { ok: false, output: out || 'rea çalıştırılamadı.' };
    }
  }
  return execCli('rea', cliArgs, cwd);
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
      const cacheKey = `context7:${String(a.library || '').toLowerCase()}:${String(a.query || '').toLowerCase().slice(0, 120)}`;
      try {
        const cached = require('../brain/m3-memory/memory_logger').getResearchCache(cacheKey);
        if (cached && cached.hit && cached.row) {
          return text(truncate(`[research_cache HIT]\n${cached.row.summary}`));
        }
      } catch { /* non-fatal */ }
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
        const outText = `Kaynak: ${first.title || first.id} (${first.id})\n\n${body}`;
        try {
          const logger = require('../brain/m3-memory/memory_logger');
          logger.setResearchCache({ cacheKey, source: 'context7', query: `${a.library} ${a.query}`, summary: outText.slice(0, 2200), ttlHours: 168 });
          logger.logResearch({
            projectSlug: path.basename(process.cwd()).toLowerCase(),
            topic: `${a.library}: ${a.query}`,
            kind: 'library-doc',
            sources: String(first.id),
            summary: outText.slice(0, 1200),
          });
        } catch { /* non-fatal */ }
        return text(truncate(outText));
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
    name: 'rea_run',
    description: 'Reverse engineer binaries, JS/Electron, .NET, APKs & archives via REA CLI.',
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: S({
      command: str('REA subcommand'),
      target: str('File, dir, or URL'),
      args: { type: 'array', items: { type: 'string' } },
      cwd: str('Working dir'),
    }, ['command']),
    handler: async (a) => {
      const cmd = String(a.command || '').trim();
      if (!/^(?:[a-z0-9][a-z0-9-]*|--version|--help)$/i.test(cmd)) {
        return fail(`Geçersiz REA komutu: ${cmd}`);
      }
      const cliArgs = [cmd];
      if (a.target) {
        const t = String(a.target).trim();
        const isUrl = /^https?:\/\//i.test(t);
        cliArgs.push(isUrl || t === '-' ? t : resolvePath(t));
      }
      if (Array.isArray(a.args)) {
        for (const item of a.args) cliArgs.push(String(item));
      }
      const workDir = a.cwd ? resolvePath(a.cwd) : process.cwd();
      const r = await execRea(cliArgs, workDir);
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
        const colors = freq(/#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi, 12);
        const radii = freq(/border-radius\s*:\s*[^;}{]{1,30}/gi, 8);
        const dtcgTokens = {
          $schema: 'https://tr.designtokens.org/format/',
          color: colors.reduce((acc, hex, idx) => { acc[`palette-${idx + 1}`] = { $type: 'color', $value: hex }; return acc; }, {}),
          fontFamily: fonts.reduce((acc, f, idx) => { acc[`font-${idx + 1}`] = { $type: 'fontFamily', $value: f }; return acc; }, {}),
          radius: radii.reduce((acc, r, idx) => { acc[`radius-${idx + 1}`] = { $type: 'dimension', $value: r.split(':').slice(1).join(':').trim() }; return acc; }, {}),
        };
        const cssLines = [
          ':root {',
          ...colors.slice(0, 6).map((c, i) => `  --ms-dna-color-${i + 1}: ${c};`),
          ...(fonts[0] ? [`  --ms-dna-font-display: ${fonts[0]};`] : []),
          ...(fonts[1] ? [`  --ms-dna-font-body: ${fonts[1]};`] : []),
          ...Object.entries(cssVars).slice(0, 8).map(([k, v]) => `  ${k}: ${v};`),
          '}',
        ];
        const tokensCss = cssLines.join('\n');
        const designMdDraft = [
          `# DESIGN.md (Extracted from ${base.hostname})`,
          '',
          `- **Source:** ${base.href}`,
          `- **Theme Color:** ${themeColor || colors[0] || 'unspecified'}`,
          `- **Fonts:** ${fonts.slice(0, 3).join(' | ') || 'unspecified'}`,
          `- **Top Palette:** ${colors.slice(0, 6).join(', ') || 'unspecified'}`,
          `- **Radii:** ${radii.slice(0, 4).join(', ') || 'unspecified'}`,
        ].join('\n');
        const dna = {
          url: base.href,
          themeColor,
          colors,
          fonts,
          radii,
          cssVars,
          dtcgTokens,
          tokensCss,
          designMdDraft,
        };
        return text(truncate(JSON.stringify(dna, null, 2)));
      } catch (err) {
        return fail(`Design DNA çıkarılamadı: ${err.message}`);
      }
    },
  },
  {
    name: 'git_review',
    description: 'Compact read-only git status, diff --stat, and recent commits.',
    annotations: { readOnlyHint: true },
    inputSchema: S({ path: str('Repo directory (default ".")'), staged: bool('Inspect --staged diff stat') }),
    handler: async (a) => {
      const dir = resolvePath(a.path || '.');
      try {
        const st = execFileSync('git', ['status', '-sb'], { cwd: dir, encoding: 'utf8', timeout: 8000, windowsHide: true }).trim();
        const diffArgs = a.staged ? ['diff', '--staged', '--stat'] : ['diff', '--stat'];
        const df = execFileSync('git', diffArgs, { cwd: dir, encoding: 'utf8', timeout: 8000, windowsHide: true }).trim();
        const lg = execFileSync('git', ['log', '-n', '5', '--oneline'], { cwd: dir, encoding: 'utf8', timeout: 8000, windowsHide: true }).trim();
        return text(truncate(`STATUS:\n${st}\n\nDIFF STAT:\n${df || '(yok)'}\n\nRECENT COMMITS:\n${lg}`));
      } catch (err) {
        return fail(`Git özeti alınamadı: ${(err.stderr || err.message || '').toString().trim()}`);
      }
    },
  },
  {
    name: 'db_schema',
    description: 'Read-only SQLite/MySQL/Postgres/MSSQL table & column inspector (.env, appsettings.json, sqlite).',
    annotations: { readOnlyHint: true },
    inputSchema: S({ target: str('Project dir with .env / appsettings.json or .sqlite/.db file path'), table: str('Optional table name (or schema.table) for column details') }),
    handler: async (a) => {
      const target = resolvePath(a.target || '.');
      const isFile = fs.existsSync(target) && fs.statSync(target).isFile();
      if (isFile) {
        try {
          const py = `import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); cur=c.cursor(); t=sys.argv[2] if len(sys.argv)>2 and sys.argv[2] else ''; print('\\n'.join(r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")) if not t else '\\n'.join(f"{r[1]} {r[2]}" for r in cur.execute(f"PRAGMA table_info(\\"{t.replace('\\"','')}\\")")))`;
          const out = execFileSync('python', ['-c', py, target, a.table || ''], { encoding: 'utf8', timeout: 8000, windowsHide: true, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } }).trim();
          return text(truncate(out || '(tablo yok)'));
        } catch (err) {
          return fail(`SQLite şeması okunamadı: ${(err.stderr || err.message || '').toString().trim()}`);
        }
      }
      const env = readEnvFile(target);
      const pgUrl = env.DATABASE_URL || env.SUPABASE_DB_URL || process.env.DATABASE_URL || '';
      const conn = (env.DB_CONNECTION || '').toLowerCase();
      if (/^postgres(ql)?:\/\//i.test(pgUrl) || conn === 'pgsql' || conn === 'postgres') {
        const dsn = /^postgres(ql)?:\/\//i.test(pgUrl)
          ? pgUrl
          : (env.DB_HOST ? `postgresql://${encodeURIComponent(env.DB_USERNAME || env.PGUSER || 'postgres')}:${encodeURIComponent(env.DB_PASSWORD || env.PGPASSWORD || '')}@${env.DB_HOST}:${env.DB_PORT || '5432'}/${env.DB_DATABASE || env.PGDATABASE || 'postgres'}` : '');
        if (!dsn) return fail('PostgreSQL/Supabase bağlantısı bulunamadı (DATABASE_URL veya .env DB_*).');
        try {
          const { schema, table } = parseSchemaTable(a.table || '');
          const sql = !table
            ? "SELECT table_schema || '.' || table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_schema, table_name;"
            : `SELECT column_name || ' ' || data_type || ' ' || CASE WHEN is_nullable = 'NO' THEN 'NOT NULL' ELSE 'NULL' END FROM information_schema.columns WHERE table_name = '${table}'${schema ? ` AND table_schema = '${schema}'` : ''} ORDER BY ordinal_position;`;
          const out = execFileSync('psql', [dsn, '-v', 'ON_ERROR_STOP=1', '-t', '-A', '-P', 'pager=off', '-c', sql], { encoding: 'utf8', timeout: 10000, windowsHide: true }).trim();
          return text(truncate(out || '(tablo yok)'));
        } catch (err) {
          return fail(`PostgreSQL şeması okunamadı (psql kurulu mu?): ${(err.stderr || err.message || '').toString().trim()}`);
        }
      }
      const mssqlCfg = resolveMssqlConfig(target, env);
      if (mssqlCfg) {
        try {
          const { schema, table } = parseSchemaTable(a.table || '');
          const sql = !table
            ? "SET NOCOUNT ON; SELECT TABLE_SCHEMA + '.' + TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE IN ('BASE TABLE', 'VIEW') ORDER BY TABLE_SCHEMA, TABLE_NAME;"
            : `SET NOCOUNT ON; SELECT COLUMN_NAME + ' ' + DATA_TYPE + CASE WHEN CHARACTER_MAXIMUM_LENGTH IS NOT NULL THEN '(' + CASE WHEN CHARACTER_MAXIMUM_LENGTH = -1 THEN 'MAX' ELSE CAST(CHARACTER_MAXIMUM_LENGTH AS VARCHAR(16)) END + ')' ELSE '' END + ' ' + CASE WHEN IS_NULLABLE = 'NO' THEN 'NOT NULL' ELSE 'NULL' END FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '${table}'${schema ? ` AND TABLE_SCHEMA = '${schema}'` : ''} ORDER BY ORDINAL_POSITION;`;
          const out = runSqlcmd(mssqlCfg, sql, { noHeaders: true, timeout: 10000 });
          return text(truncate(out || '(tablo yok)'));
        } catch (err) {
          return fail(`MSSQL şeması okunamadı (sqlcmd kurulu mu?): ${(err.stderr || err.message || '').toString().trim()}`);
        }
      }
      const envFile = path.join(target, '.env');
      if (!fs.existsSync(envFile)) return fail(`.env bulunamadı: ${target}`);
      try {
        const phpCode = `
          $lines = file($argv[1], FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
          $e = [];
          foreach ($lines as $l) {
            $l = trim($l);
            if ($l === '' || $l[0] === '#' || strpos($l, '=') === false) continue;
            [$k, $v] = explode('=', $l, 2);
            $e[trim($k)] = trim($v, " \\t\\n\\r\\0\\x0B\\\"'");
          }
          $host = $e['DB_HOST'] ?? '127.0.0.1';
          $port = $e['DB_PORT'] ?? '3306';
          $db   = $e['DB_DATABASE'] ?? $e['DB_NAME'] ?? '';
          $user = $e['DB_USERNAME'] ?? $e['DB_USER'] ?? '';
          $pass = $e['DB_PASSWORD'] ?? $e['DB_PASS'] ?? '';
          if ($db === '') { fwrite(STDERR, 'DB_DATABASE/.env eksik'); exit(1); }
          $pdo = new PDO("mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4", $user, $pass, [PDO::ATTR_TIMEOUT => 3, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
          $tbl = $argv[2] ?? '';
          if ($tbl === '') {
            echo implode("\\n", $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN));
          } else {
            $safe = preg_replace('/[^a-zA-Z0-9_]/', '', $tbl);
            foreach ($pdo->query("DESCRIBE \`{$safe}\`")->fetchAll(PDO::FETCH_ASSOC) as $r) {
              echo "{$r['Field']} {$r['Type']} " . ($r['Null'] === 'NO' ? 'NOT NULL' : 'NULL') . "\\n";
            }
          }
        `;
        const out = execFileSync('php', ['-r', phpCode, envFile, a.table || ''], { encoding: 'utf8', timeout: 8000, windowsHide: true }).trim();
        return text(truncate(out || '(tablo yok)'));
      } catch (err) {
        return fail(`DB şeması okunamadı: ${(err.stderr || err.message || '').toString().trim()}`);
      }
    },
  },
];

module.exports = { tools };
