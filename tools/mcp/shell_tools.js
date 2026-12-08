/**
 * Shell tools: shell_run (foreground or background), shell_jobs, shell_output, shell_stop.
 * Windows default shell is PowerShell 7 (pwsh) with UTF-8 output; cmd and bash (Git Bash) are selectable.
 * Background jobs are killed when the MCP server exits. When MASTER_SUITE_ALLOWED_ROOTS is set, both cwd and command paths are sandbox-checked.
 * the danger guard below is a heuristic, the real protection is the client's permission prompt.
 */

'use strict';

const fs = require('fs');
const { spawn, spawnSync } = require('child_process');
const { StringDecoder } = require('string_decoder');
const { text, fail, truncate, resolvePath, allowedRoots, killTree, runProcess } = require('./common');

const IS_WIN = process.platform === 'win32';
const MAX_FOREGROUND = 4 * 1024 * 1024;
const MAXC = Number(process.env.MASTER_SUITE_MAX_CHARS) || 8000;
const JOB_BUFFER = 2 * 1024 * 1024;

// ---------- danger guard (heuristic; MASTER_SUITE_ALLOW_DANGEROUS=1 bypasses) ----------
// The command line is tokenized (quotes and backticks removed, split at ; & | newline), each statement's command word is
// identified (sudo/env/VAR=x skipped, shells and iex analysed recursively) and its arguments are judged. "dotnet format X:"
// or "echo mkfs" are therefore fine, while quoting, flag order, aliases or long flags do not hide "rm -rf /".
const WRAPPERS = new Set(['sudo', 'doas', 'nohup', 'time', 'exec', 'command', 'builtin', 'env', 'nice', 'call']);
const RM_NAMES = new Set(['rm', 'del', 'erase', 'rd', 'rmdir', 'ri', 'remove-item']);
const POSIX_SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish']);
const DISK_NAMES = new Set(['format-volume', 'clear-disk', 'initialize-disk', 'remove-partition', 'diskpart']);
const DANGEROUS_PATHS = new Set(['', '~', '$home', '$env:userprofile', '$env:homepath', '$env:homedrive', '$env:systemdrive', '$env:systemroot', '$env:windir', '$env:programfiles',
  '%userprofile%', '%homepath%', '%homedrive%', '%systemdrive%', '%systemroot%', '%windir%', '%programfiles%',
  '/etc', '/usr', '/bin', '/sbin', '/lib', '/lib64', '/var', '/boot', '/home', '/root', '/opt', '/sys', '/proc', '/dev', '/srv', '/mnt', '/system', '/applications', '/library', '/users']);

function tokenize(cmd) {
  const statements = [];
  let toks = [];
  let cur = '';
  let has = false;
  let quote = null;
  const endTok = () => { if (has) toks.push(cur); cur = ''; has = false; };
  const endStmt = () => { endTok(); if (toks.length) statements.push(toks); toks = []; };
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (quote) { if (c === quote) quote = null; else cur += c; continue; }
    if (c === '"' || c === "'") { quote = c; has = true; continue; }
    if (c === '`') { if (i + 1 < cmd.length) { cur += cmd[++i]; has = true; } continue; }
    if (c === '\n' || c === '\r') { endStmt(); continue; }
    if (c === ' ' || c === '\t') { endTok(); continue; }
    if (c === ';' || c === '|' || c === '&') { endStmt(); continue; }
    if ((c === '(' || c === '{') && !has) continue;
    cur += c; has = true;
  }
  endStmt();
  return statements;
}

const baseName = (t) => t.toLowerCase().replace(/^.*[\\/]/, '').replace(/\.(exe|com|cmd|bat)$/, '');

function normTarget(t) {
  return t.toLowerCase().replace(/\\/g, '/').replace(/\$\{(\w+)\}/g, '$$$1').replace(/\/{2,}/g, '/').replace(/[)}]+$/, '').replace(/(\/\*|\/\.|\/)+$/, '');
}

function dangerousTarget(t, recursive) {
  const s = normTarget(t);
  if (s === '*') return recursive;
  return DANGEROUS_PATHS.has(s) || /^[a-z]:$/.test(s) || /^[a-z]:\/(users|windows|windows\/system32|program files|program files \(x86\)|programdata)$/.test(s);
}

function rmDanger(args) {
  const recursive = args.some((a) => /^-[a-z]*r[a-z]*$/i.test(a) || a.toLowerCase() === '--recursive' || /^\/s$/i.test(a));
  const targets = args.filter((a) => !a.startsWith('-') && !/^\/[a-z]$/i.test(a));
  const bad = targets.find((t) => dangerousTarget(t, recursive));
  return bad ? `silme hedefi: ${bad}` : null;
}

function checkStatement(tokens, depth) {
  let i = 0;
  while (i < tokens.length) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) { i++; continue; }
    if (WRAPPERS.has(baseName(tokens[i]))) { i++; while (i < tokens.length && tokens[i].startsWith('-')) i++; continue; }
    break;
  }
  if (i >= tokens.length) return null;
  const name = baseName(tokens[i]);
  const args = tokens.slice(i + 1);
  if (RM_NAMES.has(name)) return rmDanger(args);
  if (name === 'format' && args.some((a) => /^[a-z]:[\\/]?$/i.test(a))) return 'format <sürücü>';
  if (/^mkfs(\.|$)/.test(name)) return 'mkfs';
  if (name === 'dd' && args.some((a) => /^of=(\/dev\/(sd|hd|nvme|disk|mmcblk|vd|xvd)|\\\\\.\\physicaldrive)/i.test(a))) return 'dd -> blok aygıt';
  if (DISK_NAMES.has(name)) return name;
  if (POSIX_SHELLS.has(name)) {
    const k = args.findIndex((a) => /^-[a-z]*c[a-z]*$/i.test(a));
    return k >= 0 && args[k + 1] !== undefined ? scan(args[k + 1], depth + 1) : null;
  }
  if (name === 'cmd') {
    const k = args.findIndex((a) => /^\/[ck]$/i.test(a));
    return k >= 0 ? scan(args.slice(k + 1).join(' '), depth + 1) : null;
  }
  if (name === 'powershell' || name === 'pwsh') {
    if (args.some((a) => a.toLowerCase() === '-ec' || (a.length >= 2 && /^-e/i.test(a) && 'encodedcommand'.startsWith(a.slice(1).toLowerCase())))) return '-EncodedCommand (denetlenemez)';
    const k = args.findIndex((a) => a.length >= 2 && /^-c/i.test(a) && 'command'.startsWith(a.slice(1).toLowerCase()));
    return k >= 0 ? scan(args.slice(k + 1).join(' '), depth + 1) : null;
  }
  if (name === 'iex' || name === 'invoke-expression') return scan(args.join(' '), depth + 1);
  return null;
}

function scan(cmd, depth) {
  if (depth > 4) return null;
  for (const st of tokenize(cmd)) {
    const r = checkStatement(st, depth);
    if (r) return r;
  }
  return null;
}

/** null when the command looks fine, otherwise a short reason. */
function dangerReason(command) {
  if (/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/.test(command)) return 'fork bomb';
  return scan(String(command), 0);
}

// ---------- shells ----------
let pwshChecked = null;
function powershellExe() {
  if (pwshChecked) return pwshChecked;
  const probe = spawnSync('pwsh', ['-NoLogo', '-NoProfile', '-Command', '1'], { stdio: 'ignore', timeout: 15000, windowsHide: true });
  pwshChecked = probe.status === 0 ? 'pwsh' : 'powershell.exe';
  return pwshChecked;
}

function bashExe() {
  const candidates = [process.env.MASTER_SUITE_BASH, 'C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files (x86)\\Git\\bin\\bash.exe'].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return 'bash';
}

function buildCommand(shell, command) {
  const kind = shell || (IS_WIN ? 'powershell' : 'bash');
  if (kind === 'powershell' || kind === 'pwsh') {
    const prefix = '[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false);$OutputEncoding=[Console]::OutputEncoding;$ProgressPreference="SilentlyContinue";';
    // pwsh -Command turns every failing native exit code into 1; the trailer restores the real one (robocopy, dotnet test ...)
    const trailer = '\n$__ok = $?; $__rc = $LASTEXITCODE; if (-not $__ok) { exit $(if ($__rc) { $__rc } else { 1 }) }';
    return { file: powershellExe(), args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', prefix + command + trailer], opts: {} };
  }
  if (kind === 'cmd') {
    // chcp must run BEFORE the interpreter that prints: the inner cmd starts after the code page switch and so emits UTF-8
    return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', `chcp 65001>nul & cmd /d /s /c "${command}"`], opts: { windowsVerbatimArguments: true } };
  }
  if (kind === 'bash') return { file: bashExe(), args: ['-c', command], opts: {} };
  throw new Error(`Bilinmeyen kabuk: ${kind} (powershell | cmd | bash)`);
}

const jobs = new Map();
let seq = 0;

function pushJob(job, chunk, decoder) {
  const s = decoder.write(chunk);
  job.buf += s;
  if (job.buf.length > JOB_BUFFER) {
    const drop = job.buf.length - JOB_BUFFER;
    job.buf = job.buf.slice(drop);
    job.dropped += drop;
  }
}

function describeJob(j) {
  const state = j.done ? `bitti (kod ${j.exitCode}${j.signal ? ', sinyal ' + j.signal : ''})` : 'çalışıyor';
  const age = Math.round((Date.now() - j.startedAt) / 1000);
  return `${j.id}  pid ${j.pid}  ${state}  ${age}s  [${j.shell}] ${j.command.slice(0, 100)}`;
}

/** When MASTER_SUITE_ALLOWED_ROOTS is active, reject parent traversal or absolute paths outside allowed roots. */
function sandboxReason(command) {
  if (!allowedRoots().length) return null;
  const cmd = String(command || '');
  if (/(?:^|[\s"'=(;])\.\.(?:[\\/]|$|[\s"';&|)])/.test(cmd)) return 'üst dizin kaçışı (..)';
  const winPaths = cmd.match(/[A-Za-z]:[\\/][^\s"';|&>)]+/g) || [];
  const posixPaths = cmd.match(/(?:^|[\s"'=])(\/(?:etc|root|home|var|usr|opt|mnt|Volumes|Users)\b[^\s"';|&>)]*)/g) || [];
  const candidates = [...winPaths, ...posixPaths.map((s) => s.trim().replace(/^["'=]/, ''))];
  for (const p of candidates) {
    try { resolvePath(p); } catch { return `izinli kökler dışında yol: ${p}`; }
  }
  return null;
}

const tools = [
  {
    name: 'shell_run',
    description: 'Run a shell command (pwsh on Windows; cmd/bash). background:true returns a job id.',
    annotations: { destructiveHint: true, openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command line to execute' },
        shell: { type: 'string', enum: ['powershell', 'cmd', 'bash'], description: 'Default: powershell on Windows' },
        cwd: { type: 'string', description: 'Working directory (default server cwd)' },
        timeout_ms: { type: 'number', description: 'Default 120000, max 600000' },
        background: { type: 'boolean', description: 'Return a job id (servers, watchers)' },
        env: { type: 'object', description: 'Extra environment variables', additionalProperties: { type: 'string' } }
      },
      required: ['command']
    },
    async handler({ command, shell, cwd, timeout_ms: timeoutMs = 120000, background = false, env }, signal) {
      if (!command || typeof command !== 'string') return fail('"command" zorunlu');
      if (process.env.MASTER_SUITE_ALLOW_DANGEROUS !== '1') {
        const why = dangerReason(command);
        if (why) return fail(`Engellendi: komut yıkıcı bir kalıba benziyor (${why}; sürücü kökü/ev dizini silme, format, mkfs, dd, -EncodedCommand...). Gerçekten gerekiyorsa kullanıcı MASTER_SUITE_ALLOW_DANGEROUS=1 ile izin vermelidir.`);
      }
      const sb = sandboxReason(command);
      if (sb) return fail(`Engellendi (MASTER_SUITE_ALLOWED_ROOTS): ${sb}`);
      const workDir = cwd ? resolvePath(cwd) : process.cwd();
      if (!fs.existsSync(workDir)) return fail(`cwd bulunamadı: ${workDir}`);
      const built = buildCommand(shell, command);
      const childEnv = { ...process.env, ...(env || {}), PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };

      if (background) {
        const child = spawn(built.file, built.args, { ...built.opts, cwd: workDir, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: !IS_WIN });
        const job = { id: `job_${++seq}`, pid: child.pid, command, shell: shell || (IS_WIN ? 'powershell' : 'bash'), cwd: workDir, startedAt: Date.now(), buf: '', dropped: 0, done: false, exitCode: null, signal: null, child };
        const so = new StringDecoder('utf8');
        const se = new StringDecoder('utf8');
        child.stdout.on('data', (d) => pushJob(job, d, so));
        child.stderr.on('data', (d) => pushJob(job, d, se));
        child.on('error', (err) => { job.buf += `\n[başlatma hatası] ${err.message}`; job.done = true; job.exitCode = -1; });
        child.on('close', (code, sig) => { job.done = true; job.exitCode = code; job.signal = sig; });
        jobs.set(job.id, job);
        return text(`Arka plan işi başlatıldı: ${job.id} (pid ${job.pid}). Çıktı için shell_output, durdurmak için shell_stop kullanın.`);
      }

      const limit = Math.min(600000, Math.max(1000, Math.floor(Number(timeoutMs) || 120000)));
      const r = await runProcess(built.file, built.args, { cwd: workDir, env: childEnv, timeoutMs: limit, signal, maxBuffer: MAX_FOREGROUND, spawnOpts: built.opts });
      if (r.aborted) return fail('İstek iptal edildi; süreç ağacı sonlandırıldı.');
      const hasErr = Boolean(r.stderr.trim());
      const errBudget = Math.max(200, Math.min(3000, Math.floor(MAXC * 0.25)));
      const outBudget = Math.max(400, MAXC - 300 - (hasErr ? errBudget : 0)); // stdout + stderr + status lines stay within MAXC
      const parts = [];
      if (r.stdout.trim()) parts.push(truncate(r.stdout.replace(/\s+$/, ''), outBudget, 'tail'));
      if (hasErr) parts.push('[stderr]\n' + truncate(r.stderr.replace(/\s+$/, ''), errBudget, 'tail'));
      if (r.error) parts.push(`[hata] ${r.error}`);
      if (r.timedOut) parts.push(`[zaman aşımı] ${limit} ms sonunda süreç ağacı sonlandırıldı.`);
      else if (r.orphaned) parts.push('[komut bitti; arka planda süreç kaldı, çıktı borusunu açık tuttuğu için beklenmedi (kalıcı iş için background:true kullanın)]');
      if (r.capped) parts.push('[çıktı 4 MB sınırında kesildi]');
      parts.push(`çıkış kodu: ${r.code}${r.signal ? ' (sinyal ' + r.signal + ')' : ''}`);
      const result = text(parts.join('\n'));
      if (r.code !== 0 || r.timedOut || r.error) result.isError = true;
      return result;
    }
  },
  {
    name: 'shell_jobs',
    description: 'List background jobs started with shell_run.',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    handler() {
      if (!jobs.size) return text('Arka plan işi yok.');
      return text([...jobs.values()].map(describeJob).join('\n'));
    }
  },
  {
    name: 'shell_output',
    description: 'Read a background job output; pass next_offset as offset for new output only.',
    annotations: { readOnlyHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        job_id: { type: 'string', description: 'Id such as job_1' },
        offset: { type: 'number', description: 'next_offset of the previous call' }
      },
      required: ['job_id']
    },
    handler({ job_id: id, offset = 0 }) {
      const j = jobs.get(id);
      if (!j) return fail(`İş bulunamadı: ${id}`);
      const from = Math.max(offset, j.dropped);
      const chunk = j.buf.slice(from - j.dropped);
      const next = j.dropped + j.buf.length;
      return text(`${describeJob(j)}\nnext_offset: ${next}${from > offset ? ' (eski çıktı tampondan düştü)' : ''}\n---\n${truncate(chunk, MAXC, 'tail')}`);
    }
  },
  {
    name: 'shell_stop',
    description: 'Stop a background job (kills the whole process tree).',
    annotations: { destructiveHint: true },
    inputSchema: {
      type: 'object',
      properties: { job_id: { type: 'string', description: 'Id such as job_1' } },
      required: ['job_id']
    },
    handler({ job_id: id }) {
      const j = jobs.get(id);
      if (!j) return fail(`İş bulunamadı: ${id}`);
      if (j.done) return text(`${id} zaten bitmiş (kod ${j.exitCode}).`);
      killTree(j.pid);
      return text(`${id} (pid ${j.pid}) sonlandırma sinyali gönderildi.`);
    }
  }
];

function cleanup() {
  for (const j of jobs.values()) if (!j.done) killTree(j.pid);
}
process.on('exit', cleanup);

module.exports = { tools, cleanup, dangerReason, sandboxReason };
