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

function registerAntigravity() {
  const cfgPath = path.join(os.homedir(), '.gemini', 'config', 'mcp_config.json');
  fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
  let cfg = { mcpServers: {} };
  if (fs.existsSync(cfgPath)) {
    try { cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, '')); } catch { /* reset */ }
  }
  if (!cfg.mcpServers || typeof cfg.mcpServers !== 'object') cfg.mcpServers = {};
  cfg.mcpServers['master-suite'] = {
    command: 'node',
    args: [SERVER],
    env: buildEnv(),
  };
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  console.log(`REGISTERED_ANTIGRAVITY: ${cfgPath}`);
}

function main() {
  const dry = process.argv.includes('--print');
  if (!dry) registerAntigravity();
  else {
    console.log(JSON.stringify({
      mcpServers: {
        'master-suite': { command: 'node', args: [SERVER], env: buildEnv() },
      },
    }, null, 2));
  }
}

main();
