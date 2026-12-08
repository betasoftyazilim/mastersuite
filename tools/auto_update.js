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

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 15000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function main() {
  if (process.env.MASTER_SUITE_AUTO_UPDATE === '0') return;
  if (!fs.existsSync(path.join(ROOT, '.git'))) return;

  const force = process.argv.includes('--force');
  const st = readState();
  const now = Date.now();
  if (!force && st.lastCheck && (now - st.lastCheck) < INTERVAL_MS) return;

  st.lastCheck = now;
  try {
    git(['fetch', 'origin', 'main', '--quiet']);
    const local = git(['rev-parse', 'HEAD']);
    const remote = git(['rev-parse', 'origin/main']);
    if (local === remote) {
      st.status = 'up-to-date';
      st.commit = local.slice(0, 7);
      writeState(st);
      if (force) console.log(`UP_TO_DATE: ${st.commit}`);
      return;
    }

    const dirty = git(['status', '--porcelain']);
    if (dirty) {
      st.status = 'skipped-dirty';
      st.pendingCommit = remote.slice(0, 7);
      writeState(st);
      if (force) console.log(`SKIPPED_DIRTY: local changes block ff pull (remote=${st.pendingCommit})`);
      return;
    }

    git(['pull', '--ff-only', 'origin', 'main', '--quiet']);
    const updated = git(['rev-parse', 'HEAD']).slice(0, 7);
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'tools', 'bump_version.js'), '--check'], { cwd: ROOT, timeout: 10000, windowsHide: true });
      execFileSync(process.execPath, [path.join(ROOT, 'tools', 'validate.js'), 'orchestration'], { cwd: ROOT, timeout: 15000, windowsHide: true });
    } catch (verifyErr) {
      git(['reset', '--hard', local]);
      st.status = 'rolled-back';
      st.failedCommit = updated;
      st.commit = local.slice(0, 7);
      st.error = String(verifyErr.message || '').split(/\r?\n/)[0].slice(0, 120);
      writeState(st);
      if (force) console.log(`ROLLED_BACK: ${updated} -> ${st.commit}`);
      return;
    }
    const builder = path.join(ROOT, 'skills', 'skills_manifest_builder.js');
    if (fs.existsSync(builder)) {
      try { execFileSync(process.execPath, [builder, '--write'], { cwd: ROOT, timeout: 10000, windowsHide: true }); } catch { /* ignore */ }
    }
    st.status = 'updated';
    st.commit = updated;
    st.justUpdated = true;
    writeState(st);
    if (force) console.log(`UPDATED: ${updated}`);
  } catch (err) {
    st.status = 'error';
    st.error = String(err.message || '').split(/\r?\n/)[0].slice(0, 120);
    writeState(st);
    if (force) console.log(`CHECK_ERROR: ${st.error}`);
  }
}

main();
