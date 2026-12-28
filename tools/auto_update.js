#!/usr/bin/env node
'use strict';

/**
 * Daily auto-updater for master-suite from https://github.com/betasoftyazilim/mastersuite (main).
 * Runs at most once every 24h unless --force is passed. Uses fast-forward pull only so local edits are never overwritten.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const STATE_DIR = path.join(os.homedir(), '.master-suite');
const STATE_FILE = path.join(STATE_DIR, 'update_state.json');
const INTERVAL_MS = 24 * 3600 * 1000;

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeState(st) {
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(st, null, 2), 'utf8');
  } catch { /* ignore */ }
}

function git(args, root = ROOT) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 15000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function main(root = ROOT, stateFile = STATE_FILE, forceArg = process.argv.includes('--force')) {
  if (process.env.MASTER_SUITE_AUTO_UPDATE === '0') return { status: 'disabled' };
  if (process.env.MASTER_SUITE_PIN_TAG) return { status: 'pinned', tag: process.env.MASTER_SUITE_PIN_TAG };
  if (!fs.existsSync(path.join(root, '.git'))) return { status: 'no-git' };

  const force = Boolean(forceArg);
  const st = (() => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } })();
  const now = Date.now();
  if (!force && st.lastCheck && (now - st.lastCheck) < INTERVAL_MS) return st;

  st.lastCheck = now;
  const write = () => {
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify(st, null, 2), 'utf8');
    } catch { /* ignore */ }
  };
  try {
    git(['fetch', 'origin', 'main', '--quiet'], root);
    const local = git(['rev-parse', 'HEAD'], root);
    const remote = git(['rev-parse', 'origin/main'], root);
    if (local === remote) {
      st.status = 'up-to-date';
      st.commit = local.slice(0, 7);
      write();
      if (force) console.log(`UP_TO_DATE: ${st.commit}`);
      return st;
    }

    const dirty = git(['status', '--porcelain'], root);
    if (dirty) {
      st.status = 'skipped-dirty';
      st.pendingCommit = remote.slice(0, 7);
      write();
      if (force) console.log(`SKIPPED_DIRTY: local changes block ff pull (remote=${st.pendingCommit})`);
      return st;
    }

    git(['pull', '--ff-only', 'origin', 'main', '--quiet'], root);
    const updated = git(['rev-parse', 'HEAD'], root).slice(0, 7);
    try {
      execFileSync(process.execPath, [path.join(root, 'tools', 'bump_version.js'), '--check'], { cwd: root, timeout: 10000, windowsHide: true });
      execFileSync(process.execPath, [path.join(root, 'tools', 'validate.js'), 'orchestration'], { cwd: root, timeout: 15000, windowsHide: true });
    } catch (verifyErr) {
      git(['reset', '--hard', local], root);
      st.status = 'rolled-back';
      st.failedCommit = updated;
      st.commit = local.slice(0, 7);
      st.error = String(verifyErr.message || '').split(/\r?\n/)[0].slice(0, 120);
      write();
      if (force) console.log(`ROLLED_BACK: ${updated} -> ${st.commit}`);
      return st;
    }
    const builder = path.join(root, 'skills', 'skills_manifest_builder.js');
    if (fs.existsSync(builder)) {
      try { execFileSync(process.execPath, [builder, '--write'], { cwd: root, timeout: 10000, windowsHide: true }); } catch { /* ignore */ }
    }
    try {
      require('./brain/m2-hook-arch/host_sync').syncHostConfig({ pluginRoot: root, apply: true, force: true, syncCopies: true, trigger: 'plugin-update' });
    } catch { /* ignore */ }
    st.status = 'updated';
    st.commit = updated;
    st.justUpdated = true;
    write();
    if (force) console.log(`UPDATED: ${updated}`);
    return st;
  } catch (err) {
    st.status = 'error';
    st.error = String(err.message || '').split(/\r?\n/)[0].slice(0, 120);
    write();
    if (force) console.log(`CHECK_ERROR: ${st.error}`);
    return st;
  }
}

if (require.main === module) main();
module.exports = { runUpdate: main };
