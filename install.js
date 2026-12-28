#!/usr/bin/env node
'use strict';

/**
 * Universal zero-dependency installer for master-suite.
 * Registers master-suite MCP server in Antigravity (~/.gemini/config/mcp_config.json)
 * or prints ready-to-paste MCP config for Claude Code, Cursor, Windsurf, and Codex.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = __dirname;
const SERVER = path.join(ROOT, 'tools', 'mcp_server.js');
const COMP_CACHE = path.join(ROOT, 'companents', 'cache');

function buildEnv() {
  return {
    MASTER_SUITE_MAX_CHARS: '4000',
    NPM_CONFIG_CACHE: path.join(COMP_CACHE, 'npm'),
    COMPOSER_CACHE_DIR: path.join(COMP_CACHE, 'composer'),
    PIP_CACHE_DIR: path.join(COMP_CACHE, 'pip'),
    CARGO_TARGET_DIR: path.join(COMP_CACHE, 'cargo-target'),
  };
}

function registerAntigravity(force = true) {
  const hostSync = require(path.join(ROOT, 'tools', 'brain', 'm2-hook-arch', 'host_sync.js'));
  const res = hostSync.syncHostConfig({ pluginRoot: ROOT, apply: true, force, syncCopies: true, trigger: 'install' });
  console.log(`REGISTERED_ANTIGRAVITY: status=${res.status} repaired=[${res.repaired.join(',')}]`);
  return res;
}

function main() {
  if (process.argv.includes('--print')) {
    console.log(JSON.stringify({
      mcpServers: {
        'master-suite': { command: 'node', args: [SERVER], env: buildEnv() },
      },
    }, null, 2));
    return;
  }
  if (process.argv.includes('--check')) {
    const hostSync = require(path.join(ROOT, 'tools', 'brain', 'm2-hook-arch', 'host_sync.js'));
    const res = hostSync.syncHostConfig({ pluginRoot: ROOT, apply: false, trigger: 'install-check' });
    console.log(`CHECK_ANTIGRAVITY: status=${res.status} drifted=[${res.drifted.join(',')}]`);
    process.exit(res.ok ? 0 : 1);
  }
  const res = registerAntigravity(true);
  process.exit(res.ok ? 0 : 1);
}

main();
