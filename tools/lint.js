#!/usr/bin/env node
'use strict';

/**
 * External-linter adapter: runs the industry-standard CLIs that are installed (never installs anything),
 * normalises their output into the common report and prints an install hint for the ones that are missing.
 *
 *   node tools/lint.js <path> [--only=ruff,phpstan,...] [--list] [--dialect=mysql] [--url=https://...]
 *                      [--max=10] [--json] [--verbose]
 *
 * Adapters: actionlint, hadolint, shellcheck, yamllint, markdownlint-cli2, spectral, kubeconform, tflint, eslint, ruff, golangci-lint, clippy, phpstan, php-cs-fixer, rector, composer-audit, semgrep, gitleaks, trivy,
 * biome, htmlhint, sqlfluff, squawk, swiftlint, detekt, dotnet-format, dotnet-package-audit, xamlstyler, axe, lighthouse.
 * Missing tools are SKIPPED (never FAIL). Secrets are never echoed (gitleaks runs with --redact, its temp report is deleted).
 * Opt-in only (--only=<id>): lighthouse (slow) and dotnet-format (the .NET design-time build writes bin/ and obj/ into the project).
 * Linters must not leave files in the analysed folder: ruff/php-cs-fixer run without cache, clippy builds into a temp target dir.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { makeReport } = require('./lib/report');
const { parseArgs, walk, emit } = require('./lib/common');
const { skipReason, isTestPath, WALK_IGNORE } = require('./lib/filters');
const { isPostgresSql } = require('./lib/audits');

const WIN = process.platform === 'win32';
const WALK_LIMIT = 6000;
const j = (s) => { try { return JSON.parse(s); } catch { return null; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const rel = (base, f) => path.relative(base, f).replace(/\\/g, '/') || path.basename(f);
const readSafe = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } };
const reportText = (c, stdout) => (fs.existsSync(c.reportFile) ? fs.readFileSync(c.reportFile, 'utf8') : stdout);
const BUNDLED_BIN = path.join(__dirname, 'bin');

/** line-oriented fallback: "file:line:col: severity: message" */
function lineParse(out, ctx, level = 'warn') {
  const rows = [];
  for (const l of out.split(/\r?\n/)) {
    const m = l.match(/^(.+?)[:(](\d+)(?:[:,]\d+)?\)?:?\s*(?:(error|warning|warn|info)\b[:\s]*)?(.*)$/i);
    if (m && /[\\/.]/.test(m[1])) rows.push({ sev: /error/i.test(m[3] || '') ? 'fail' : level, file: m[1], line: m[2], msg: m[4].trim() });
  }
  return rows;
}

function levelSeverity(level) {
  const value = String(level || '').toLowerCase();
  return /error|critical/.test(value) ? 'fail' : /info/.test(value) ? 'info' : 'warn';
}

function parseActionlint(out) {
  const rows = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^(.*):(\d+):(\d+):\s*(.+)$/);
    if (!m) continue;
    const rule = (m[4].match(/\[([^\]]+)\]\s*$/) || [])[1];
    const message = rule ? m[4].slice(0, m[4].lastIndexOf('[')).trim() : m[4].trim();
    rows.push({ sev: 'warn', file: m[1], line: m[2], msg: (rule ? rule + ': ' : '') + message });
  }
  return rows;
}

function parseHadolint(out) {
  return arr(j(out)).map((r) => ({ sev: levelSeverity(r.level), file: r.file, line: r.line, msg: (r.code ? r.code + ': ' : '') + r.message }));
}

function parseShellcheck(out) {
  const data = j(out) || {};
  return arr(data.comments).map((r) => ({ sev: levelSeverity(r.level), file: r.file, line: r.line, msg: 'SC' + r.code + ': ' + r.message }));
}

function parseYamllint(out) {
  const rows = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^(.*):(\d+):(\d+):\s*\[(error|warning|info)\]\s*(.*?)\s+\(([^)]+)\)\s*$/i);
    if (m) rows.push({ sev: levelSeverity(m[4]), file: m[1], line: m[2], msg: m[6] + ': ' + m[5] });
  }
  return rows;
}

function parseMarkdownlint(out) {
  const rows = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^(.*):(\d+)(?::(\d+))?\s+(error|warning)\s+(MD\d+(?:\/[^ ]+)?)\s+(.+)$/i);
    if (m) rows.push({ sev: levelSeverity(m[4]), file: m[1], line: m[2], msg: m[5] + ': ' + m[6] });
  }
  return rows;
}

function parseSpectral(out) {
  const severity = (value) => ({ 0: 'fail', 1: 'warn', 2: 'info', 3: 'info' }[Number(value)] || levelSeverity(value));
  return arr(j(out)).map((r) => ({
    sev: severity(r.severity),
    file: r.source || (Array.isArray(r.path) ? r.path.join('.') : r.path),
    line: r.range && r.range.start && r.range.start.line !== undefined ? Number(r.range.start.line) + 1 : 1,
    msg: `${r.code || 'spectral'}: ${r.message || 'rule violation'}`
  }));
}

function parseKubeconform(out) {
  const data = j(out);
  if (!data) return [];
  const resources = arr(data.resources);
  return resources.filter((r) => String(r.status || '').toUpperCase() !== 'VALID').map((r) => ({
    sev: /INVALID|ERROR/i.test(r.status || '') ? 'fail' : 'info',
    file: r.filename,
    line: 1,
    msg: `${r.kind || 'manifest'} ${r.status || 'UNKNOWN'}${r.msg ? `: ${r.msg}` : ''}`
  }));
}

function parseTflint(out) {
  const data = j(out) || {};
  const rows = arr(data.issues).map((r) => ({
    sev: /error/i.test(r.rule && r.rule.severity) ? 'fail' : 'warn',
    file: r.range && r.range.filename,
    line: r.range && r.range.start && r.range.start.line,
    msg: `${r.rule && (r.rule.name || r.rule) || 'tflint'}: ${r.message || 'rule violation'}`
  }));
  return rows.concat(arr(data.errors).map((r) => ({ sev: 'fail', file: r.filename || 'terraform', line: r.line || 1, msg: r.message || String(r) })));
}

function parseEslint(out) {
  const rows = [];
  for (const f of arr(j(out))) for (const m of arr(f.messages)) rows.push({
    sev: m.fatal || Number(m.severity) === 2 ? 'fail' : Number(m.severity) === 1 ? 'warn' : 'info',
    file: f.filePath,
    line: m.line || 1,
    msg: `${m.ruleId || 'eslint'}: ${m.message || 'lint error'}`
  });
  return rows;
}

function parseDotnetPackageAudit(out) {
  const raw = String(out || '').trim();
  let data = j(raw);
  if (!data) {
    const start = raw.search(/[\[{]/);
    if (start >= 0) {
      for (let end = raw.length; end > start; end--) {
        const candidate = j(raw.slice(start, end));
        if (candidate) { data = candidate; break; }
      }
    }
  }
  const rows = [];
  const severity = (value) => /critical|high/i.test(String(value)) ? 'fail' : /moderate|medium/i.test(String(value)) ? 'warn' : 'info';
  const walkPackageGraph = (node, project = 'dotnet') => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((x) => walkPackageGraph(x, project)); return; }
    const currentProject = node.path && /\.(?:csproj|fsproj|vbproj|slnx?|props)$/i.test(String(node.path)) ? node.path : project;
    const id = node.id || node.name || node.packageId;
    if (id && Array.isArray(node.vulnerabilities)) for (const v of node.vulnerabilities) rows.push({
      sev: severity(v.severity || v.advisorySeverity), file: currentProject, line: 1,
      msg: `${id}@${node.resolvedVersion || node.version || 'unknown'}: ${v.severity || 'vulnerability'}${v.advisoryUrl || v.url ? ` (${v.advisoryUrl || v.url})` : ''}`
    });
    for (const [key, value] of Object.entries(node)) if (key !== 'vulnerabilities') walkPackageGraph(value, currentProject);
  };
  walkPackageGraph(data);
  return rows;
}

function findUp(start, names) {
  let dir = path.resolve(start);
  try { if (!fs.statSync(dir).isDirectory()) dir = path.dirname(dir); } catch { dir = path.dirname(dir); }
  while (true) {
    if (names.some((name) => fs.existsSync(path.join(dir, name)))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function hasEslintConfig(cwd) {
  const configDir = findUp(cwd, ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts', 'eslint.config.cts', '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml', '.eslintrc.yaml']);
  if (configDir) return true;
  const packageDir = findUp(cwd, ['package.json']);
  if (!packageDir) return false;
  try { return Boolean(JSON.parse(readSafe(path.join(packageDir, 'package.json'))).eslintConfig); } catch { return false; }
}

function looksLikeApiSpec(f) {
  if (!/\.(json|ya?ml)$/i.test(f)) return false;
  const s = readSafe(f).slice(0, 120000);
  return /(^|[\s"'])openapi\s*[:"]|(^|[\s"'])asyncapi\s*[:"]|(^|[\s"'])swagger\s*[:"]/im.test(s);
}

function looksLikeKubernetes(f) {
  if (!/\.ya?ml$/i.test(f)) return false;
  const s = readSafe(f).slice(0, 120000);
  return /^\s*apiVersion\s*:/m.test(s) && /^\s*kind\s*:/m.test(s);
}
/** sqlfluff needs a dialect; guess it from the .sql content (ansi when nothing stands out). */
function inferSqlDialect(files) {
  const score = { tsql: 0, mysql: 0, postgres: 0 };
  for (const f of files.slice(0, 40)) {
    const s = readSafe(f).slice(0, 200000);
    if (/\[dbo\]|^\s*GO\s*$|\bNVARCHAR\b|\bNOCOUNT\b|@@\w+|\bGETDATE\s*\(|\bIDENTITY\s*\(\s*\d/im.test(s)) score.tsql++;
    if (/`\w+`|\bAUTO_INCREMENT\b|\bENGINE\s*=|\bUNSIGNED\b|\bLONGTEXT\b/i.test(s)) score.mysql++;
    if (isPostgresSql(s, f)) score.postgres++;
  }
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : 'ansi';
}

/** The solution to analyse: the shallowest .slnx/.sln (then .csproj) that is not a docs/sample/reference copy. */
function pickSolution(files, cwd) {
  const sample = /(^|\/)(docs?|samples?|examples?|referans|reference)(\/|$)/i;
  const pick = (re) => files.map((f) => ({ f, r: rel(cwd, f) })).filter((x) => re.test(x.f) && !sample.test(x.r))
    .sort((a, b) => a.r.split('/').length - b.r.split('/').length || a.r.localeCompare(b.r))[0];
  const hit = pick(/\.(slnx|sln)$/i) || pick(/\.csproj$/i);
  return hit ? hit.f : null;
}

const ADAPTERS = [
  { id: 'spectral', exts: ['.json', '.yml', '.yaml'], exe: 'spectral', local: ['node_modules/.bin/spectral'], install: 'npm i -D @stoplight/spectral-cli', perFile: true,
    fileMatch: looksLikeApiSpec, detect: ({ files }) => files.length > 0, args: (t) => ['lint', t, '--format', 'json', '--quiet'], parse: (o) => parseSpectral(o) },
  { id: 'kubeconform', exts: ['.yml', '.yaml'], exe: 'kubeconform', install: 'https://github.com/yannh/kubeconform/releases (or: go install github.com/yannh/kubeconform/cmd/kubeconform@latest)', perFile: true,
    fileMatch: looksLikeKubernetes, detect: ({ files }) => files.length > 0, args: (t) => ['-strict', '-summary', '-output', 'json', t], parse: (o) => parseKubeconform(o) },
  { id: 'tflint', exts: ['.tf'], exe: 'tflint', install: 'https://github.com/terraform-linters/tflint/releases (or: scoop install tflint)', cwdIsDir: true,
    args: () => ['--recursive', '--format', 'json'], parse: (o) => parseTflint(o) },
  { id: 'eslint', exts: ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx'], exe: 'eslint', local: ['node_modules/.bin/eslint'], install: 'npm i -D eslint',
    detect: ({ cwd, files }) => files.length > 0 && hasEslintConfig(cwd), args: (t) => ['--format', 'json', t], parse: (o) => parseEslint(o) },
  { id: 'actionlint', exts: ['.yml', '.yaml'], exe: 'actionlint', install: 'go install github.com/rhysd/actionlint/cmd/actionlint@latest', perFile: true,
    extraFiles: ({ cwd }) => { const d = path.join(cwd, '.github', 'workflows'); return fs.existsSync(d) ? walk(d, { exts: ['.yml', '.yaml'], hidden: true, limit: 200 }) : []; },
    fileMatch: (f) => /[\\/]\.github[\\/]workflows[\\/][^\\/]+\.ya?ml$/i.test(f),
    detect: ({ files }) => files.length > 0,
    args: (t) => [t], parse: (o, e) => parseActionlint(o + '\n' + e) },
  { id: 'hadolint', markers: ['Dockerfile'], exe: 'hadolint', install: 'https://github.com/hadolint/hadolint/releases (Windows: scoop install hadolint)', perFile: true,
    fileMatch: (f) => /[\\/]Dockerfile$/i.test(f),
    detect: ({ files }) => files.length > 0,
    args: (t) => ['--format', 'json', t], parse: (o) => parseHadolint(o) },
  { id: 'shellcheck', exts: ['.sh', '.bash'], exe: 'shellcheck', install: 'https://github.com/koalaman/shellcheck/releases', args: (t) => ['-f', 'json1', t], parse: (o) => parseShellcheck(o) },
  { id: 'yamllint', exts: ['.yml', '.yaml'], exe: 'yamllint', install: 'pip install yamllint', args: (t) => ['-f', 'parsable', t], parse: (o, e) => parseYamllint(o + '\n' + e) },
  { id: 'markdownlint-cli2', exts: ['.md', '.markdown'], exe: 'markdownlint-cli2', local: ['node_modules/.bin/markdownlint-cli2'], install: 'npm i -D markdownlint-cli2', args: (t) => [t], parse: (o, e) => parseMarkdownlint(o + '\n' + e) },
  { id: 'ruff', exts: ['.py'], exe: 'ruff', install: 'pip install ruff', args: (t) => ['check', '--output-format=json', '--no-cache', t], parse: (o) => arr(j(o)).map((r) => ({ sev: 'warn', file: r.filename, line: r.location && r.location.row, msg: `${r.code} ${r.message}` })) },
  { id: 'golangci-lint', exts: ['.go'], exe: 'golangci-lint', install: 'go install github.com/golangci/golangci-lint/cmd/golangci-lint@latest', cwdIsDir: true, tmpReport: true,
    args: (t, c) => ['run', `--output.json.path=${c.reportFile}`], // v2; v1 only knows --out-format json
    retry: { when: /unknown flag: --output\.json/i, args: () => ['run', '--out-format', 'json'] },
    parse: (o, e, c) => ((j(reportText(c, o)) || {}).Issues || []).map((i) => ({ sev: 'warn', file: i.Pos && i.Pos.Filename, line: i.Pos && i.Pos.Line, msg: `${i.FromLinter}: ${i.Text}` })) },
  { id: 'clippy', markers: ['Cargo.toml'], exe: 'cargo', install: 'rustup component add clippy', cwdIsDir: true,
    skip: (c) => (fs.existsSync(path.join(c.cwd, 'Cargo.lock')) ? null : 'Cargo.lock missing (clippy would write it into the project); run cargo generate-lockfile first'),
    args: (t, c) => ['clippy', '-q', '--message-format=short', '--locked', '--target-dir', c.targetDir], parse: (o, e) => lineParse(`${o}\n${e}`) },
  { id: 'phpstan', exts: ['.php'], exe: 'phpstan', local: ['vendor/bin/phpstan'], install: 'composer require --dev phpstan/phpstan', cwdIsDir: true, args: (t) => ['analyse', '--no-progress', '--error-format=json', t], parse: (o) => { const d = j(o); const rows = []; if (d && d.files) for (const [f, v] of Object.entries(d.files)) for (const m of v.messages || []) rows.push({ sev: 'warn', file: f, line: m.line, msg: m.message }); return rows; } },
  { id: 'php-cs-fixer', exts: ['.php'], exe: 'php-cs-fixer', local: ['vendor/bin/php-cs-fixer'], install: 'composer require --dev friendsofphp/php-cs-fixer', args: (t) => ['fix', '--dry-run', '--format=json', '--using-cache=no', '--no-interaction', t], parse: (o) => ((j(o) || {}).files || []).map((f) => ({ sev: 'warn', file: f.name, line: 1, msg: 'PSR-12 formatting differs' })) },
  { id: 'rector', exts: ['.php'], exe: 'rector', local: ['vendor/bin/rector'], install: 'composer require --dev rector/rector', cwdIsDir: true, args: () => ['process', '--dry-run', '--output-format=json', '--no-progress-bar'], parse: (o) => ((j(o) || {}).file_diffs || []).map((f) => ({ sev: 'info', file: f.file, line: 1, msg: `upgrade available: ${(f.applied_rectors || []).slice(0, 2).join(', ')}` })) },
  { id: 'composer-audit', markers: ['composer.lock'], exe: 'composer', install: 'https://getcomposer.org (queries the advisory database online)', cwdIsDir: true, args: () => ['audit', '--locked', '--format=json', '--no-interaction'], parse: (o) => { const d = j(o); const rows = []; for (const [pkg, list] of Object.entries((d && d.advisories) || {})) for (const a of list) rows.push({ sev: 'fail', file: 'composer.lock', line: 1, msg: `${pkg}: ${a.title} (${a.cve || a.advisoryId})` }); return rows; } },
  { id: 'semgrep', exts: ['.php', '.py', '.js', '.ts', '.cs', '.java', '.go', '.rb', '.kt', '.swift'], exe: 'semgrep', install: 'pip install semgrep (rules fetched online; SEMGREP_CONFIG=auto re-enables metrics)', args: (t) => { const cfg = process.env.SEMGREP_CONFIG || 'p/default'; return ['scan', '--config', cfg, ...(cfg === 'auto' ? [] : ['--metrics=off']), '--json', '--quiet', t]; }, parse: (o) => ((j(o) || {}).results || []).map((r) => ({ sev: /ERROR/.test(r.extra && r.extra.severity) ? 'fail' : 'warn', file: r.path, line: r.start && r.start.line, msg: `${r.check_id.split('.').pop()}: ${(r.extra && r.extra.message || '').slice(0, 120)}` })) },
  { id: 'gitleaks', exts: null, exe: 'gitleaks', install: 'https://github.com/gitleaks/gitleaks/releases', tmpReport: true,
    args: (t, c) => ['dir', '--no-banner', '--redact', '--report-format', 'json', '--report-path', c.reportFile, t], // detect/protect are deprecated since 8.19
    retry: { when: /unknown command/i, args: (t, c) => ['detect', '--no-git', '--no-banner', '--redact', '--source', t, '--report-format', 'json', '--report-path', c.reportFile] },
    parse: (o, e, c) => arr(j(fs.existsSync(c.reportFile) ? fs.readFileSync(c.reportFile, 'utf8') : '[]')).map((r) => ({ sev: isTestPath(rel(c.cwd, path.resolve(c.cwd, r.File || ''))) ? 'info' : 'fail', file: r.File, line: r.StartLine, msg: `${r.RuleID}: ${r.Description}` })) },
  { id: 'trivy', markers: ['composer.lock', 'package-lock.json', 'yarn.lock', 'packages.lock.json', 'requirements.txt', 'go.sum', 'Cargo.lock', 'pom.xml', 'Gemfile.lock'], exe: 'trivy', install: 'https://github.com/aquasecurity/trivy', args: (t) => ['fs', '--scanners', 'vuln', '--format', 'json', '--quiet', t], parse: (o) => { const rows = []; for (const r of (j(o) || {}).Results || []) for (const v of r.Vulnerabilities || []) rows.push({ sev: /CRITICAL|HIGH/.test(v.Severity) ? 'fail' : 'warn', file: r.Target, line: 1, msg: `${v.VulnerabilityID} ${v.PkgName}@${v.InstalledVersion} (${v.Severity})` }); return rows; } },
  { id: 'biome', exts: ['.js', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.json'], exe: 'biome', local: ['node_modules/.bin/biome'], install: 'npm i -D @biomejs/biome', args: (t) => ['lint', '--max-diagnostics=50', t], parse: (o, e) => lineParse(`${o}\n${e}`) },
  { id: 'htmlhint', exts: ['.html', '.htm'], exe: 'htmlhint', local: ['node_modules/.bin/htmlhint'], install: 'npm i -D htmlhint', args: (t) => ['--format', 'json', '--ignore', '**/vendor/**,**/bin/**,**/obj/**,**/build/**,**/dist/**', t], parse: (o) => { const rows = []; for (const f of arr(j(o))) for (const m of f.messages || []) rows.push({ sev: m.type === 'error' ? 'fail' : 'warn', file: f.file, line: m.line, msg: `${m.rule && m.rule.id}: ${m.message}` }); return rows; } },
  { id: 'sqlfluff', exts: ['.sql'], exe: 'sqlfluff', install: 'pip install sqlfluff', prep: (c) => { if (!c.dialect) c.dialect = inferSqlDialect(c.files); }, args: (t, c) => ['lint', '--format', 'json', '--dialect', c.dialect || 'ansi', t], parse: (o) => { const rows = []; for (const f of arr(j(o))) for (const v of f.violations || []) rows.push({ sev: 'warn', file: f.filepath, line: v.start_line_no || v.line_no, msg: `${v.code}: ${v.description}` }); return rows; } },
  { id: 'squawk', exts: ['.sql'], exe: 'squawk', install: 'npm i -g squawk-cli (PostgreSQL migrations only)', files: true,
    prep: (c) => { if (!/^(postgres|postgresql|pg)$/i.test(c.dialect || '')) c.files = c.files.filter((f) => isPostgresSql(readSafe(f).slice(0, 200000), f)); },
    skip: (c) => (c.files.length ? null : 'no PostgreSQL .sql files (squawk is PostgreSQL-only; --dialect=postgres forces it)'),
    args: (t, c) => ['--reporter', 'json', ...c.files],
    parse: (o) => arr(j(o)).map((r) => { const cur = r.message !== undefined; const text = cur ? r.message : arr(r.messages).map((m) => (typeof m === 'string' ? m : Object.values(m)[0])).join(' '); return { sev: 'warn', file: r.file, line: (r.line || 0) + (cur ? 1 : 0), msg: `${r.rule_name}: ${String(text).slice(0, 120)}` }; }) }, // current squawk: message string, 0-based line
  { id: 'swiftlint', exts: ['.swift'], exe: 'swiftlint', install: 'brew install swiftlint', args: (t) => ['lint', '--quiet', '--reporter', 'json', t], parse: (o) => arr(j(o)).map((r) => ({ sev: r.severity === 'Error' ? 'fail' : 'warn', file: r.file, line: r.line, msg: `${r.rule_id}: ${r.reason}` })) },
  { id: 'detekt', exts: ['.kt'], exe: 'detekt', exes: ['detekt', 'detekt-cli'], install: 'https://github.com/detekt/detekt/releases (detekt-cli)', args: (t) => ['--input', t], parse: (o, e) => lineParse(`${o}\n${e}`) },
  { id: 'dotnet-format', explicit: true, cleanMsg: 'no dotnet format style, whitespace or analyzer changes', exts: ['.cs'], exe: 'dotnet', install: 'install the .NET SDK (opt-in: --only=dotnet-format; the design-time build writes bin/ and obj/ into the project)', cwdIsDir: true, solution: true, args: (t, c) => ['format', '--verify-no-changes', '--no-restore', '--severity', 'warn', '--verbosity', 'quiet', ...(c.solution ? [c.solution] : [])], parse: (o, e) => lineParse(`${o}\n${e}`) },
  { id: 'dotnet-package-audit', exts: ['.csproj', '.fsproj', '.vbproj', '.sln', '.slnx'], exe: 'dotnet', install: 'install the .NET SDK 9.0.300+ (or .NET 10; uses dotnet package list --vulnerable)', cwdIsDir: true,
    detect: ({ cwd, files }) => files.some((f) => /\.(?:csproj|fsproj|vbproj|slnx?|props)$/i.test(f)) || Boolean(findUp(cwd, ['Directory.Build.props', 'Directory.Packages.props'])),
    args: () => ['package', 'list', '--include-transitive', '--vulnerable', '--format', 'json', '--output-version', '1', '--no-restore'],
    retry: { when: /unknown command|unrecognized command|no executable found|invalid command/i, args: () => ['list', 'package', '--include-transitive', '--vulnerable', '--format', 'json', '--output-version', '1', '--no-restore'] },
    parse: (o, e) => parseDotnetPackageAudit(o || e) },
  { id: 'xamlstyler', exts: ['.xaml'], exe: 'xstyler', install: 'dotnet tool install -g XamlStyler.Console', perFile: true, args: (t) => ['--file', t, '--passive'], parse: (o, e, c) => (c.code !== 0 ? [{ sev: 'info', file: c.file, line: 1, msg: 'XAML needs formatting (run xstyler without --passive)' }] : []) },
  { id: 'axe', url: true, exe: 'axe', install: 'npm i -g @axe-core/cli', args: (t) => [t, '--stdout'], parse: (o) => { const d = j(o); const rows = []; const list = Array.isArray(d) ? d : (d && d.violations ? [d] : []); for (const p of list) for (const v of p.violations || []) rows.push({ sev: /critical|serious/.test(v.impact) ? 'fail' : 'warn', file: p.url || 'page', line: 1, msg: `${v.id} (${v.impact}): ${v.help}` }); return rows; } },
  { id: 'lighthouse', url: true, explicit: true, exe: 'lighthouse', install: 'npm i -g lighthouse', timeout: 240000, args: (t) => [t, '--output=json', '--quiet', '--chrome-flags=--headless', '--only-categories=performance,seo,accessibility'], parse: (o) => { const d = j(o); const rows = []; if (d && d.categories) for (const c of Object.values(d.categories)) rows.push({ sev: c.score < 0.5 ? 'fail' : c.score < 0.9 ? 'warn' : 'info', file: d.finalUrl || 'page', line: 1, msg: `${c.title}: ${Math.round(c.score * 100)}` }); return rows; } }
];

/** Suffixes that decide which adapters apply (so unrelated files never use up the walk limit). */
const lintExts = () => [...new Set([...ADAPTERS.flatMap((a) => a.exts || []), '.sln', '.slnx', '.csproj'])];
/** Marker files (composer.lock, pom.xml ...) are found by a second, name-filtered walk so .txt/.xml/.lock files do not eat the main limit. */
const markerNames = () => new Set(ADAPTERS.flatMap((a) => a.markers || []));

/** Executable for a spec. On Windows only runnable entries count (.exe/.com/.cmd/.bat): the extensionless npm/composer shims are sh scripts. */
function which(spec, cwd) {
  for (const l of spec.local || []) {
    const p = path.join(cwd, ...l.split('/'));
    for (const cand of WIN ? [p + '.bat', p + '.cmd', p + '.exe'] : [p]) if (fs.existsSync(cand)) return cand;
  }
  for (const exe of spec.exes || [spec.exe]) {
    const r = spawnSync(WIN ? 'where' : 'which', [exe], { encoding: 'utf8', timeout: 8000 });
    if (r.status !== 0) continue;
    const lines = r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!WIN) { if (lines[0]) return lines[0]; continue; }
    const rank = (p) => { const e = path.extname(p).toLowerCase(); return e === '.exe' ? 0 : e === '.com' ? 1 : (e === '.cmd' || e === '.bat') ? 2 : 9; };
    const runnable = lines.filter((p) => rank(p) < 9);
    if (!runnable.length) continue;
    const firstDir = path.dirname(runnable[0]).toLowerCase();
    const best = runnable.filter((p) => path.dirname(p).toLowerCase() === firstDir).sort((a, b) => rank(a) - rank(b))[0];
    if (best) return best;
  }
  const compBin = path.resolve(__dirname, '..', 'companents', 'bin');
  for (const dir of [compBin, BUNDLED_BIN]) {
    for (const exe of spec.exes || [spec.exe]) {
      const base = path.join(dir, exe);
      for (const cand of WIN ? [base + '.exe', base + '.com', base + '.cmd', base + '.bat'] : [base]) {
        if (fs.existsSync(cand)) return cand;
      }
    }
  }
  return null;
}

/** After a timeout the shell is dead but its grandchildren (the real linter, chrome ...) live on: kill them by parent pid. */
function killChildren(pid, args = []) {
  if (!WIN || !Number.isInteger(pid)) return;
  const tree = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  const marker = args.map(String).find((a) => path.isAbsolute(a));
  if (tree.status === 0 && !marker) return;
  const escaped = marker ? marker.replace(/'/g, "''") : '';
  const ps = marker
    ? `$needle='${escaped}'; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($needle) } | ForEach-Object { taskkill.exe /PID $_.ProcessId /T /F | Out-Null }`
    : `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${pid}' | ForEach-Object { taskkill.exe /PID $_.ProcessId /T /F | Out-Null }`;
  spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 20000, windowsHide: true });
}

function run(exe, args, cwd, timeout) {
  const shell = WIN && /\.(cmd|bat)$/i.test(exe);
  const q = (x) => (/[\s&|<>^()]/.test(x) || x === '' ? `"${x.replace(/"/g, '\\"')}"` : x);
  const opts = { cwd, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024, windowsHide: true };
  const r = shell ? spawnSync([exe, ...args].map(q).join(' '), { ...opts, shell: true }) : spawnSync(exe, args, opts);
  if (r.error && r.error.code === 'ETIMEDOUT') killChildren(r.pid, args);
  return { code: r.status === null ? -1 : r.status, out: r.stdout || '', err: r.stderr || '', error: r.error };
}

/** Runs one adapter over its targets; returns { rows, broke }. Temp report files are always deleted. */
function runAdapter(a, exe, ctx, runs, cwd) {
  const rows = [];
  let broke = null;
  const timeout = a.timeout || 120000;
  try {
    for (const t of runs) {
      if (a.tmpReport) fs.rmSync(ctx.reportFile, { force: true });
      let r = run(exe, a.args(t, ctx), cwd, timeout);
      if (a.retry && !r.error && a.retry.when.test(`${r.err}\n${r.out}`)) {
        if (a.tmpReport) fs.rmSync(ctx.reportFile, { force: true });
        r = run(exe, a.retry.args(t, ctx), cwd, timeout);
      }
      if (r.error && r.error.code === 'ETIMEDOUT') { broke = 'timed out'; break; }
      if (r.error) { broke = r.error.message; break; }
      const parsed = a.parse(r.out, r.err, { ...ctx, code: r.code, file: a.perFile ? rel(cwd, t) : undefined });
      if (!parsed.length && r.code !== 0 && !a.perFile) { broke = `exit ${r.code}, output not understood: ${(r.err || r.out).split('\n').find((l) => l.trim()) || '(empty)'}`.slice(0, 200); break; }
      rows.push(...parsed);
    }
  } finally {
    if (a.tmpReport) fs.rmSync(ctx.reportFile, { force: true });
  }
  return { rows, broke };
}

function lint(target, opts = {}) {
  const report = makeReport('External linters');
  const isUrl = /^https?:\/\//i.test(target);
  const abs = isUrl ? target : path.resolve(target);
  if (!isUrl && !fs.existsSync(abs)) { report.fail('lint.target', `path not found: ${target}`); return report; }
  const isDir = !isUrl && fs.statSync(abs).isDirectory();
  const cwd = isUrl ? process.cwd() : (isDir ? abs : path.dirname(abs));
  const only = opts.only ? new Set(String(opts.only).split(',').map((s) => s.trim())) : null;
  const max = Number(opts.max) || 10;
  const keep = (f) => !skipReason(f, undefined, { skipTests: false, root: cwd, explicit: !isDir });
  const all = isUrl ? [] : walk(abs, { limit: WALK_LIMIT, exts: lintExts(), ignore: WALK_IGNORE });
  const files = all.filter(keep);
  if (all.length >= WALK_LIMIT) report.warn('lint.truncated', `file list truncated at ${WALK_LIMIT} files; lint a subfolder to cover the rest`);
  const names = markerNames();
  const markers = isUrl ? [] : walk(abs, { limit: WALK_LIMIT, exts: [...new Set([...names].map((m) => path.extname(m).toLowerCase()))], ignore: WALK_IGNORE }).filter((f) => names.has(path.basename(f)) && keep(f));
  const extSet = new Set(files.map((f) => path.extname(f).toLowerCase()));
  const present = (n) => fs.existsSync(path.join(cwd, n)) || files.some((f) => path.basename(f) === n) || markers.some((f) => path.basename(f) === n);
  const hash = crypto.createHash('sha1').update(cwd).digest('hex').slice(0, 10);

  const missing = [];
  for (const a of ADAPTERS) {
    if (only ? !only.has(a.id) : a.explicit) continue;
    const extraFiles = a.extraFiles ? a.extraFiles({ cwd, isDir }) : [];
    const candidates = a.fileMatch ? [...files, ...markers, ...extraFiles] : files;
    const candidateFiles = a.fileMatch ? [...new Set(candidates.filter(a.fileMatch))] : files;
    const applies = a.url ? isUrl : (!isUrl && (a.detect ? a.detect({ cwd, isDir, files: candidateFiles }) : ((a.exts === null) || (a.exts && a.exts.some((e) => extSet.has(e))) || (a.markers && a.markers.some(present)))));
    if (!applies) continue;
    const exe = which(a, cwd);
    if (!exe) { missing.push(a.id); continue; }
    const ctx = {
      cwd, dialect: opts.dialect,
      reportFile: path.join(os.tmpdir(), `ms-lint-${a.id}-${process.pid}.json`),
      targetDir: path.join(os.tmpdir(), `ms-lint-${a.id}-${hash}`),
      files: candidateFiles.filter((f) => (a.exts || []).includes(path.extname(f).toLowerCase())).slice(0, 200)
    };
    if (a.prep) a.prep(ctx);
    const why = a.skip && a.skip(ctx);
    if (why) { report.skipped(`lint.${a.id}`, why); continue; }
    if (a.solution) {
      ctx.solution = pickSolution(files, cwd);
      if (!ctx.solution) { report.skipped(`lint.${a.id}`, 'no .sln/.csproj in the target'); continue; }
    }
    const runs = a.perFile ? candidateFiles.slice(0, 25) : [isUrl ? target : (a.cwdIsDir ? (isDir ? '.' : abs) : abs)];
    const { rows, broke } = runAdapter(a, exe, ctx, runs, cwd);
    if (broke) { report.warn(`lint.${a.id}`, broke); continue; }
    if (!rows.length) { report.pass(`lint.${a.id}`, a.cleanMsg || 'clean'); continue; }
    rows.slice(0, max).forEach((r) => report[r.sev === 'fail' ? 'fail' : r.sev === 'info' ? 'info' : 'warn'](`lint.${a.id}`, `${r.file ? rel(cwd, path.resolve(cwd, r.file)) : '-'}:${r.line || 0} — ${String(r.msg).slice(0, 180)}`));
    if (rows.length > max) report.warn(`lint.${a.id}`, `+${rows.length - max} more`);
  }
  if (missing.length) report.skipped('lint.missing', `not installed: ${missing.join(', ')} (install commands: node tools/lint.js --list)`);
  if (!report.rows().length) report.skipped('lint', 'no linter applies to this target');
  return report;
}

function main() {
  const args = parseArgs();
  if (args.list) {
    const cwd = process.cwd();
    for (const a of ADAPTERS) console.log(`${a.id.padEnd(15)} ${which(a, cwd) ? 'installed' : 'missing  '}  ${a.install}`);
    return;
  }
  const target = args.url || args._[0];
  if (!target) { console.error('Usage: node tools/lint.js <path|url> [--only=a,b] [--list] [--dialect=mysql] [--json]'); process.exit(2); }
  if (!/^https?:\/\//i.test(target) && !fs.existsSync(path.resolve(target))) { console.error(`Hata: path not found: ${target}`); process.exit(2); }
  process.exit(emit(lint(target, args), args));
}

if (require.main === module) main();

module.exports = { lint, ADAPTERS, which, inferSqlDialect, pickSolution, parseSpectral, parseKubeconform, parseTflint, parseEslint, parseDotnetPackageAudit };
