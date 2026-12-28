'use strict';

/**
 * AI Host Update Shield (tools/brain/m2-hook-arch/host_sync.js).
 * Detects AI desktop/CLI app updates (Antigravity, Claude Code, Codex) and
 * non-destructively re-applies ONLY master-suite's hooks, MCP entry, plugin enabled flags,
 * and ~/.master-suite defaults without touching userSettings or other plugins/servers.
 * Zero external dependencies; UTF-8 without BOM.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

function noBom(s) {
  return s && s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function readJsonSafe(file) {
  if (!fs.existsSync(file)) return { exists: false, valid: false, data: null, raw: '' };
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(noBom(raw));
    if (data && typeof data === 'object') return { exists: true, valid: true, data, raw };
    return { exists: true, valid: false, data: null, raw };
  } catch {
    let raw = '';
    try { raw = fs.readFileSync(file, 'utf8'); } catch { /* ignore */ }
    return { exists: true, valid: false, data: null, raw };
  }
}

function writeJsonAtomic(file, data, { backupCorrupt = false } = {}) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  if (backupCorrupt && fs.existsSync(file)) {
    const cur = readJsonSafe(file);
    if (!cur.valid) {
      const bak = `${file}.corrupt-${Date.now()}.bak`;
      try { fs.copyFileSync(file, bak); } catch { /* ignore */ }
    }
  }
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function stableStringify(val) {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return '[' + val.map(stableStringify).join(',') + ']';
  const keys = Object.keys(val).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(val[k])).join(',') + '}';
}

function deepEqualJson(a, b) {
  return stableStringify(a) === stableStringify(b);
}

function buildAntigravityHookEntry(pluginRoot = ROOT) {
  const hookPath = path.join(pluginRoot, 'tools', 'hook.js');
  return {
    enabled: true,
    SessionStart: [
      { type: 'command', command: `node "${hookPath}" session-start --antigravity`, timeout: 10 },
    ],
    PreToolUse: [
      {
        matcher: 'write_file|edit_file|replace_file_content|multi_replace_file_content|write_to_file|call_mcp_tool|mcp__.*fs_(write|edit)',
        hooks: [{ type: 'command', command: `node "${hookPath}" pre --antigravity`, timeout: 5 }],
      },
    ],
    PostToolUse: [
      {
        matcher: 'read_file|view_file|write_file|edit_file|replace_file_content|multi_replace_file_content|write_to_file|run_command|call_mcp_tool|mcp__.*fs_(read|write|edit)',
        hooks: [{ type: 'command', command: `node "${hookPath}" post --antigravity`, timeout: 10 }],
      },
    ],
    PreInvocation: [
      { type: 'command', command: `node "${hookPath}" pre-invocation --antigravity`, timeout: 5 },
    ],
  };
}

function buildMcpServerEntry(pluginRoot = ROOT, existingEnv = {}) {
  const compCache = path.join(pluginRoot, 'companents', 'cache');
  const prev = existingEnv && typeof existingEnv === 'object' ? { ...existingEnv } : {};
  return {
    command: 'node',
    args: [path.join(pluginRoot, 'tools', 'mcp_server.js')],
    env: {
      ...prev,
      MASTER_SUITE_MAX_CHARS: prev.MASTER_SUITE_MAX_CHARS || '4000',
      NPM_CONFIG_CACHE: path.join(compCache, 'npm'),
      COMPOSER_CACHE_DIR: path.join(compCache, 'composer'),
      PIP_CACHE_DIR: path.join(compCache, 'pip'),
      CARGO_TARGET_DIR: path.join(compCache, 'cargo-target'),
    },
  };
}

function normalizeSkillEntryPath(p) {
  return String(p || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function collectNestedSkillDirs(skillsDir, rel = '', depth = 0, out = []) {
  const full = rel ? path.join(skillsDir, rel) : skillsDir;
  if (!fs.existsSync(full)) return out;
  let hasSkillMd = false;
  const subdirs = [];
  for (const ent of fs.readdirSync(full, { withFileTypes: true })) {
    if (ent.isFile() && ent.name.toLowerCase() === 'skill.md') hasSkillMd = true;
    else if (ent.isDirectory()) subdirs.push(ent.name);
  }
  if (hasSkillMd && depth >= 2) out.push(`skills/${rel.replace(/\\/g, '/')}`);
  subdirs.sort();
  for (const name of subdirs) {
    collectNestedSkillDirs(skillsDir, rel ? `${rel}/${name}` : name, depth + 1, out);
  }
  return out;
}

function buildAntigravitySkillEntries(homeDir, pluginRoot = ROOT) {
  const skillsDir = path.join(pluginRoot, 'skills');
  const nestedRels = collectNestedSkillDirs(skillsDir).sort();
  const normHome = path.resolve(homeDir).replace(/\\/g, '/').replace(/\/+$/, '');
  const normRoot = path.resolve(pluginRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  const underHome = normRoot.toLowerCase().startsWith(normHome.toLowerCase() + '/');
  return nestedRels.map((rel) => (underHome ? `~/${normRoot.slice(normHome.length + 1)}/${rel}` : `${normRoot}/${rel}`));
}

function buildTopLevelHubNorms(homeDir, pluginRoot = ROOT) {
  const skillsDir = path.join(pluginRoot, 'skills');
  if (!fs.existsSync(skillsDir)) return new Set();
  const normHome = path.resolve(homeDir).replace(/\\/g, '/').replace(/\/+$/, '');
  const normRoot = path.resolve(pluginRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  const underHome = normRoot.toLowerCase().startsWith(normHome.toLowerCase() + '/');
  const hubNorms = new Set();
  for (const ent of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const rel = `skills/${ent.name}`;
    hubNorms.add(normalizeSkillEntryPath(`${normRoot}/${rel}`));
    if (underHome) hubNorms.add(normalizeSkillEntryPath(`~/${normRoot.slice(normHome.length + 1)}/${rel}`));
  }
  return hubNorms;
}

function readPluginVersion(pluginRoot = ROOT) {
  const p = path.join(pluginRoot, '.claude-plugin', 'plugin.json');
  const res = readJsonSafe(p);
  return res.valid && res.data.version ? String(res.data.version) : '0.0.0';
}

function computeHostFingerprint({ homeDir = os.homedir(), pluginRoot = ROOT } = {}) {
  const parts = [];
  parts.push(`plugin:${readPluginVersion(pluginRoot)}`);

  const hooksFile = path.join(homeDir, '.gemini', 'config', 'hooks.json');
  if (fs.existsSync(hooksFile)) {
    try {
      const txt = fs.readFileSync(hooksFile, 'utf8');
      const vers = [...new Set(txt.match(/app-[0-9]+(?:\.[0-9]+)+/g) || [])].sort();
      parts.push(`agy-hooks-apps:${vers.join(',')}`);
    } catch { parts.push('agy-hooks-apps:'); }
  }

  const installIdFile = path.join(homeDir, '.gemini', 'antigravity', 'installation_id');
  if (fs.existsSync(installIdFile)) {
    try { parts.push(`agy-install:${fs.readFileSync(installIdFile, 'utf8').trim().slice(0, 64)}`); } catch { /* ignore */ }
  }

  const syncStateFile = path.join(homeDir, '.gemini', 'config', 'remote_plugin_sync_state.json');
  if (fs.existsSync(syncStateFile)) {
    try {
      const st = fs.statSync(syncStateFile);
      parts.push(`agy-sync:${Math.round(st.mtimeMs)}:${st.size}`);
    } catch { /* ignore */ }
  }

  const codexToml = path.join(homeDir, '.codex', 'config.toml');
  if (fs.existsSync(codexToml)) {
    try {
      const txt = fs.readFileSync(codexToml, 'utf8');
      const m = txt.match(/CODEX_APP_VERSION\s*=\s*"([^"]+)"/);
      parts.push(`codex-ver:${m ? m[1] : ''}`);
    } catch { /* ignore */ }
  }

  const hash = crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16);
  return { hash, signals: parts };
}

function defaultMasterSuiteHome(homeDir) {
  if (process.env.MASTER_SUITE_HOME) return path.resolve(process.env.MASTER_SUITE_HOME);
  return path.join(homeDir, '.master-suite');
}

function isIsolatedTmpEnv(explicitHomeDir) {
  if (explicitHomeDir) return false;
  if (process.env.MASTER_SUITE_AUTO_SYNC === '0') return true;
  if (process.env.MASTER_SUITE_AUTO_UPDATE === '0') return true;
  if (process.env.MASTER_SUITE_ALLOWED_ROOTS) return true;
  if (process.env.MASTER_SUITE_HOME) return true;
  const tmp = os.tmpdir().toLowerCase();
  return os.homedir().toLowerCase().startsWith(tmp);
}

const SYNC_DIRS = ['.claude-plugin', 'agents', 'hooks', 'mcp', 'rules', 'schema', 'skills', 'tools'];
const SYNC_ROOT_FILES = ['.mcp.json', 'AGENTS.md', 'CATALOG.md', 'CHANGELOG.md', 'GEMINI.md', 'MASTERSUITE.md', 'README.md', 'install.js', 'package.json'];

function writeTextAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

function ensureCodexPluginEnabled(codexTomlFile, apply) {
  if (!fs.existsSync(codexTomlFile)) return { drifted: false, repaired: false };
  const raw = fs.readFileSync(codexTomlFile, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);
  const headerRe = /^\[plugins\."master-suite@local-marketplace"\]\s*$/;
  const sectionRe = /^\[[^\]]+\]\s*$/;
  const startIdx = lines.findIndex((l) => headerRe.test(l));

  if (startIdx === -1) {
    if (!apply) return { drifted: true, repaired: false };
    const sep = raw.endsWith('\n') || raw.length === 0 ? '' : eol;
    const prefix = raw.endsWith('\n\n') || raw.endsWith('\r\n\r\n') || raw.length === 0 ? '' : eol;
    const next = `${raw}${sep}${prefix}[plugins."master-suite@local-marketplace"]${eol}enabled = true${eol}`;
    writeTextAtomic(codexTomlFile, next);
    return { drifted: true, repaired: true };
  }

  let endIdx = lines.length;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (sectionRe.test(lines[i])) {
      endIdx = i;
      break;
    }
  }

  let enabledIdx = -1;
  for (let i = startIdx + 1; i < endIdx; i++) {
    if (/^\s*enabled\s*=\s*true\s*(?:#.*)?$/.test(lines[i])) {
      return { drifted: false, repaired: false };
    }
    if (/^\s*enabled\s*=/.test(lines[i])) {
      enabledIdx = i;
      break;
    }
  }

  if (!apply) return { drifted: true, repaired: false };
  const nextLines = [...lines];
  if (enabledIdx !== -1) nextLines[enabledIdx] = 'enabled = true';
  else nextLines.splice(startIdx + 1, 0, 'enabled = true');
  writeTextAtomic(codexTomlFile, nextLines.join(eol));
  return { drifted: true, repaired: true };
}

function fileSizeSafe(p) {
  try { return fs.statSync(p).size; } catch { return -1; }
}

function dirLooksSynced(targetDir, pluginRoot, pluginVersion) {
  if (!fs.existsSync(path.join(targetDir, 'tools', 'brain', 'index.js'))) return false;
  if (!fs.existsSync(path.join(targetDir, 'tools', 'sync_host_config.js'))) return false;
  const targetVer = readPluginVersion(targetDir);
  if (targetVer !== pluginVersion) return false;
  if (fileSizeSafe(path.join(targetDir, 'tools', 'hook.js')) !== fileSizeSafe(path.join(pluginRoot, 'tools', 'hook.js'))) return false;
  if (fileSizeSafe(path.join(targetDir, 'tools', 'brain', 'm2-hook-arch', 'host_sync.js')) !== fileSizeSafe(path.join(pluginRoot, 'tools', 'brain', 'm2-hook-arch', 'host_sync.js'))) return false;
  return true;
}

function copyPluginTree(pluginRoot, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const dir of SYNC_DIRS) {
    const src = path.join(pluginRoot, dir);
    if (!fs.existsSync(src)) continue;
    fs.cpSync(src, path.join(targetDir, dir), { recursive: true, force: true });
  }
  for (const f of SYNC_ROOT_FILES) {
    const src = path.join(pluginRoot, f);
    if (!fs.existsSync(src)) continue;
    fs.copyFileSync(src, path.join(targetDir, f));
  }
}

function syncMarketplaceCopies({ homeDir = os.homedir(), pluginRoot = ROOT, pluginVersion = readPluginVersion(pluginRoot), apply = true, forceCopies = false } = {}) {
  const drifted = [];
  const repaired = [];
  const now = new Date().toISOString();

  // Target 1: ~/.claude/plugins/master-suite (only if already exists and distinct from pluginRoot)
  const claudeCopyDir = path.join(homeDir, '.claude', 'plugins', 'master-suite');
  if (fs.existsSync(claudeCopyDir) && path.resolve(claudeCopyDir).toLowerCase() !== path.resolve(pluginRoot).toLowerCase()) {
    const synced = !forceCopies && dirLooksSynced(claudeCopyDir, pluginRoot, pluginVersion);
    if (!synced) {
      drifted.push('claude-plugin-copy');
      if (apply) {
        copyPluginTree(pluginRoot, claudeCopyDir);
        repaired.push('claude-plugin-copy');
      }
    }
  }

  // Target 2: ~/.claude/plugins/installed_plugins.json -> cache/local-marketplace/master-suite/<version>
  const installedFile = path.join(homeDir, '.claude', 'plugins', 'installed_plugins.json');
  if (fs.existsSync(installedFile)) {
    const cur = readJsonSafe(installedFile);
    if (cur.valid && !Array.isArray(cur.data)) {
      const container = cur.data.plugins && typeof cur.data.plugins === 'object' ? cur.data.plugins : cur.data;
      const entries = container['master-suite@local-marketplace'];
      if (Array.isArray(entries) && entries[0] && typeof entries[0] === 'object') {
        const cacheTargetDir = path.join(homeDir, '.claude', 'plugins', 'cache', 'local-marketplace', 'master-suite', pluginVersion);
        const curInstall = entries[0].installPath ? path.resolve(String(entries[0].installPath)).toLowerCase() : '';
        const targetNorm = path.resolve(cacheTargetDir).toLowerCase();
        const synced = !forceCopies
          && entries[0].version === pluginVersion
          && curInstall === targetNorm
          && dirLooksSynced(cacheTargetDir, pluginRoot, pluginVersion);
        if (!synced) {
          drifted.push('claude-plugin-cache');
          if (apply) {
            copyPluginTree(pluginRoot, cacheTargetDir);
            entries[0].version = pluginVersion;
            entries[0].installPath = cacheTargetDir;
            entries[0].lastUpdated = now;
            writeJsonAtomic(installedFile, cur.data);
            repaired.push('claude-plugin-cache');
          }
        }
      }
    }
  }

  return { drifted, repaired };
}

function syncHostConfig(opts = {}) {
  const homeDir = path.resolve(opts.homeDir || os.homedir());
  const pluginRoot = path.resolve(opts.pluginRoot || ROOT);
  const msHome = path.resolve(opts.masterSuiteHome || defaultMasterSuiteHome(homeDir));
  const apply = opts.apply !== false;
  const force = Boolean(opts.force);
  const syncCopies = Boolean(opts.syncCopies || force);
  const createMissingDirs = Boolean(opts.createMissingDirs);
  const logEvent = opts.logEvent !== false;
  const trigger = String(opts.trigger || 'manual');

  const pluginVersion = readPluginVersion(pluginRoot);
  const fp = computeHostFingerprint({ homeDir, pluginRoot });
  const stateFile = path.join(msHome, 'host-sync-state.json');
  const snapshotFile = path.join(msHome, 'defaults-snapshot.json');
  const prevState = readJsonSafe(stateFile).data || {};
  const appUpdateDetected = Boolean(
    prevState.hostFingerprint
    && prevState.hostFingerprint !== fp.hash
  );

  const repaired = [];
  const drifted = [];
  const skipped = [];

  const geminiRoot = path.join(homeDir, '.gemini');
  const geminiCfgDir = path.join(geminiRoot, 'config');
  const hasGemini = fs.existsSync(geminiRoot) || createMissingDirs;

  // 1. ~/.gemini/config/hooks.json (preserve all other top-level hooks)
  if (hasGemini) {
    const hooksFile = path.join(geminiCfgDir, 'hooks.json');
    const cur = readJsonSafe(hooksFile);
    const desiredHook = buildAntigravityHookEntry(pluginRoot);
    const base = cur.valid && !Array.isArray(cur.data) ? cur.data : {};
    const matches = cur.valid && !Array.isArray(cur.data) && deepEqualJson(base['master-suite'], desiredHook);
    if (!matches) {
      drifted.push('antigravity-hooks');
      if (apply) {
        const next = { ...base, 'master-suite': desiredHook };
        writeJsonAtomic(hooksFile, next, { backupCorrupt: true });
        repaired.push('antigravity-hooks');
      }
    }
  } else {
    skipped.push('antigravity-hooks');
  }

  // 2. ~/.gemini/config/mcp_config.json (preserve all other mcpServers & custom user env keys)
  if (hasGemini) {
    const mcpFile = path.join(geminiCfgDir, 'mcp_config.json');
    const cur = readJsonSafe(mcpFile);
    const base = cur.valid && !Array.isArray(cur.data) ? cur.data : {};
    const servers = base.mcpServers && typeof base.mcpServers === 'object' && !Array.isArray(base.mcpServers)
      ? base.mcpServers
      : {};
    const existingMs = servers['master-suite'] && typeof servers['master-suite'] === 'object'
      ? servers['master-suite']
      : {};
    const desiredMcp = buildMcpServerEntry(pluginRoot, existingMs.env);
    const matches = cur.valid && deepEqualJson(existingMs, desiredMcp);
    if (!matches) {
      drifted.push('antigravity-mcp');
      if (apply) {
        const next = { ...base, mcpServers: { ...servers, 'master-suite': desiredMcp } };
        writeJsonAtomic(mcpFile, next, { backupCorrupt: true });
        repaired.push('antigravity-mcp');
      }
    }
  } else {
    skipped.push('antigravity-mcp');
  }

  // 2b. ~/.gemini/config/skills.json (register nested skill hubs without touching folder tree)
  if (hasGemini) {
    const skillsFile = path.join(geminiCfgDir, 'skills.json');
    const desiredPaths = buildAntigravitySkillEntries(homeDir, pluginRoot);
    if (desiredPaths.length > 0) {
      const cur = readJsonSafe(skillsFile);
      const base = cur.valid && !Array.isArray(cur.data) ? cur.data : {};
      const existingEntries = Array.isArray(base.entries) ? base.entries : [];
      const hubNorms = buildTopLevelHubNorms(homeDir, pluginRoot);
      const filteredEntries = existingEntries.filter((e) => !hubNorms.has(normalizeSkillEntryPath(e && e.path)));
      const removedShadow = filteredEntries.length !== existingEntries.length;
      const existingNorm = new Set(filteredEntries.map((e) => normalizeSkillEntryPath(e && e.path)));
      const missing = desiredPaths.filter((p) => !existingNorm.has(normalizeSkillEntryPath(p)));
      if (!cur.valid || removedShadow || missing.length > 0) {
        drifted.push('antigravity-skills');
        if (apply) {
          const nextEntries = [...filteredEntries, ...missing.map((p) => ({ path: p }))];
          const next = { ...base, entries: nextEntries };
          writeJsonAtomic(skillsFile, next, { backupCorrupt: true });
          repaired.push('antigravity-skills');
        }
      }
    }
  } else {
    skipped.push('antigravity-skills');
  }

  // 3. ~/.gemini/config/config.json (ONLY touch plugins["master-suite"].enabled; NEVER touch userSettings)
  const agyConfigFile = path.join(geminiCfgDir, 'config.json');
  if (fs.existsSync(agyConfigFile)) {
    const cur = readJsonSafe(agyConfigFile);
    if (cur.valid && !Array.isArray(cur.data)) {
      const plugins = cur.data.plugins && typeof cur.data.plugins === 'object' && !Array.isArray(cur.data.plugins)
        ? cur.data.plugins
        : null;
      const msEntry = plugins && plugins['master-suite'];
      const isEnabled = Boolean(msEntry && typeof msEntry === 'object' && msEntry.enabled === true);
      if (!isEnabled) {
        drifted.push('antigravity-plugin-enabled');
        if (apply) {
          const next = {
            ...cur.data,
            plugins: {
              ...(plugins || {}),
              'master-suite': { ...(msEntry && typeof msEntry === 'object' ? msEntry : {}), enabled: true },
            },
          };
          writeJsonAtomic(agyConfigFile, next);
          repaired.push('antigravity-plugin-enabled');
        }
      }
    } else {
      skipped.push('antigravity-plugin-enabled:corrupt-json');
    }
  }

  // 4. ~/.claude/settings.json (ONLY touch enabledPlugins["master-suite@local-marketplace"])
  const claudeSettingsFile = path.join(homeDir, '.claude', 'settings.json');
  if (fs.existsSync(claudeSettingsFile)) {
    const cur = readJsonSafe(claudeSettingsFile);
    if (cur.valid && !Array.isArray(cur.data)) {
      const enabledPlugins = cur.data.enabledPlugins && typeof cur.data.enabledPlugins === 'object' && !Array.isArray(cur.data.enabledPlugins)
        ? cur.data.enabledPlugins
        : null;
      const isEnabled = Boolean(enabledPlugins && enabledPlugins['master-suite@local-marketplace'] === true);
      if (!isEnabled) {
        drifted.push('claude-plugin-enabled');
        if (apply) {
          const next = {
            ...cur.data,
            enabledPlugins: {
              ...(enabledPlugins || {}),
              'master-suite@local-marketplace': true,
            },
          };
          writeJsonAtomic(claudeSettingsFile, next);
          repaired.push('claude-plugin-enabled');
        }
      }
    } else {
      skipped.push('claude-plugin-enabled:corrupt-json');
    }
  }

  // 4b. ~/.codex/config.toml (ONLY touch [plugins."master-suite@local-marketplace"] enabled = true)
  const codexTomlFile = path.join(homeDir, '.codex', 'config.toml');
  if (fs.existsSync(codexTomlFile)) {
    const cRes = ensureCodexPluginEnabled(codexTomlFile, apply);
    if (cRes.drifted) drifted.push('codex-plugin-enabled');
    if (cRes.repaired) repaired.push('codex-plugin-enabled');
  }

  // 4c. Optional Claude/Codex local plugin copy + marketplace cache sync (explicit --sync-copies or force)
  if (syncCopies) {
    const copyRes = syncMarketplaceCopies({ homeDir, pluginRoot, pluginVersion, apply, forceCopies: Boolean(opts.forceCopies) });
    for (const d of copyRes.drifted) drifted.push(d);
    for (const r of copyRes.repaired) repaired.push(r);
  }

  // 5. ~/.master-suite defaults (directives.json, lessons.json, brain.db, defaults-snapshot.json)
  const snap = readJsonSafe(snapshotFile).data || {};
  const directivesFile = path.join(msHome, 'directives.json');
  const dirState = readJsonSafe(directivesFile);
  if (!dirState.valid || !Array.isArray(dirState.data)) {
    drifted.push('master-suite-directives');
    if (apply) {
      const fallbackDirs = Array.isArray(snap.directives) ? snap.directives : [];
      writeJsonAtomic(directivesFile, fallbackDirs, { backupCorrupt: true });
      repaired.push('master-suite-directives');
    }
  }

  const lessonsFile = path.join(msHome, 'lessons.json');
  const lesState = readJsonSafe(lessonsFile);
  if (!lesState.valid || !Array.isArray(lesState.data)) {
    drifted.push('master-suite-lessons');
    if (apply) {
      let seedLessons = [];
      try { seedLessons = require('../../lib/brain').SEED_LESSONS || []; } catch { seedLessons = []; }
      const fallbackLessons = Array.isArray(snap.lessons) && snap.lessons.length ? snap.lessons : seedLessons;
      writeJsonAtomic(lessonsFile, fallbackLessons, { backupCorrupt: true });
      repaired.push('master-suite-lessons');
    }
  }

  const brainDbFile = path.join(msHome, 'brain.db');
  if (!fs.existsSync(brainDbFile)) {
    drifted.push('master-suite-brain-db');
    if (apply) {
      try {
        const dbMod = require('../m3-memory/brain_db');
        const opened = dbMod.openDb(brainDbFile);
        if (opened && opened.db) {
          opened.db.close();
          repaired.push('master-suite-brain-db');
        }
      } catch {
        skipped.push('master-suite-brain-db:sqlite-unavailable');
      }
    }
  }

  const now = new Date().toISOString();
  const shouldWriteState = apply && (
    force
    || !prevState.hostFingerprint
    || appUpdateDetected
    || repaired.length > 0
  );

  if (apply && (force || !fs.existsSync(snapshotFile) || repaired.length > 0 || appUpdateDetected)) {
    const latestDirs = readJsonSafe(directivesFile);
    const latestLes = readJsonSafe(lessonsFile);
    const snapshotData = {
      schemaVersion: 1,
      pluginVersion,
      pluginRoot,
      updatedAt: now,
      antigravityHook: buildAntigravityHookEntry(pluginRoot),
      antigravityMcp: buildMcpServerEntry(pluginRoot),
      directives: latestDirs.valid && Array.isArray(latestDirs.data) ? latestDirs.data : [],
      lessonsCount: latestLes.valid && Array.isArray(latestLes.data) ? latestLes.data.length : 0,
    };
    writeJsonAtomic(snapshotFile, snapshotData);
  }

  if (shouldWriteState) {
    const nextState = {
      pluginVersion,
      hostFingerprint: fp.hash,
      signals: fp.signals,
      lastCheckAt: now,
      lastRepairAt: repaired.length ? now : (prevState.lastRepairAt || ''),
      appUpdateDetected,
      lastTrigger: trigger,
      repaired,
    };
    writeJsonAtomic(stateFile, nextState);
  }

  if (apply && repaired.length > 0 && logEvent) {
    try {
      require('../m3-memory/memory_logger').logEvent({
        eventType: 'host_sync',
        source: 'M2',
        status: appUpdateDetected ? 'app-update-repaired' : 'repaired',
        detail: `trigger=${trigger} fp=${fp.hash} repaired=${repaired.join(',')}`,
      }, path.join(msHome, 'brain.db'));
    } catch { /* non-fatal */ }
  }

  const status = drifted.length === 0
    ? 'in-sync'
    : (apply ? (repaired.length === drifted.length ? 'repaired' : 'partial') : 'drift-detected');

  return {
    ok: apply ? (drifted.length === repaired.length) : (drifted.length === 0),
    status,
    pluginVersion,
    hostFingerprint: fp.hash,
    appUpdateDetected,
    drifted,
    repaired,
    skipped,
    trigger,
    homeDir,
    masterSuiteHome: msHome,
  };
}

function ensureSynced(opts = {}) {
  if (isIsolatedTmpEnv(opts.homeDir)) {
    return { ok: true, status: 'skipped-isolated', skipped: true, repaired: [], drifted: [] };
  }
  try {
    return syncHostConfig({ ...opts, apply: true, force: false });
  } catch (err) {
    return { ok: false, status: 'error', error: String(err && err.message || err), repaired: [], drifted: [] };
  }
}

module.exports = {
  buildAntigravityHookEntry,
  buildAntigravitySkillEntries,
  buildMcpServerEntry,
  computeHostFingerprint,
  ensureCodexPluginEnabled,
  syncMarketplaceCopies,
  syncHostConfig,
  ensureSynced,
};
