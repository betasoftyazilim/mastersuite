#!/usr/bin/env node
'use strict';

/**
 * Cumulative GitHub traffic & release downloads counter.
 * Stores date-keyed daily clones/views under .github/stats/ so data survives GitHub's 14-day window,
 * and writes Shields.io endpoint JSON badges for README.md.
 *
 * Usage:
 *   node tools/traffic_stats.js --sync   # Fetch from GitHub API (env tokens or local gh CLI), merge, write JSON
 *   node tools/traffic_stats.js --check  # Validate JSON files and totals consistency
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const STATS_DIR = path.join(ROOT, '.github', 'stats');
const TRAFFIC_FILE = path.join(STATS_DIR, 'traffic.json');
const CLONES_BADGE_FILE = path.join(STATS_DIR, 'clones-badge.json');
const TOTAL_BADGE_FILE = path.join(STATS_DIR, 'total-downloads-badge.json');
const REPO = process.env.GITHUB_REPOSITORY || 'betasoftyazilim/mastersuite';

function noBom(s) {
  return s && s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function readJsonOrNull(file) {
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(noBom(fs.readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function dayKey(ts) {
  return String(ts || '').slice(0, 10);
}

function mergeDaily(existing, incoming) {
  const map = new Map();
  if (existing && typeof existing === 'object') {
    for (const [k, v] of Object.entries(existing)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object') continue;
      map.set(k, {
        count: Math.max(0, Number(v.count) || 0),
        uniques: Math.max(0, Number(v.uniques) || 0),
      });
    }
  }
  if (Array.isArray(incoming)) {
    for (const row of incoming) {
      const k = dayKey(row && row.timestamp);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const prev = map.get(k) || { count: 0, uniques: 0 };
      map.set(k, {
        count: Math.max(prev.count, Number(row.count) || 0),
        uniques: Math.max(prev.uniques, Number(row.uniques) || 0),
      });
    }
  }
  const sorted = {};
  for (const k of [...map.keys()].sort()) sorted[k] = map.get(k);
  return sorted;
}

function sumDaily(dailyObj) {
  let count = 0;
  let uniquesSum = 0;
  if (dailyObj && typeof dailyObj === 'object') {
    for (const v of Object.values(dailyObj)) {
      if (!v || typeof v !== 'object') continue;
      count += Math.max(0, Number(v.count) || 0);
      uniquesSum += Math.max(0, Number(v.uniques) || 0);
    }
  }
  return { count, uniquesSum };
}

function computeTotals(dailyClones, totalReleaseDownloads) {
  const totalClones = sumDaily(dailyClones).count;
  const releases = Math.max(0, Number(totalReleaseDownloads) || 0);
  return {
    totalClones,
    totalReleaseDownloads: releases,
    totalInstalls: totalClones + releases,
  };
}

function buildBadges(totals) {
  return {
    clonesBadge: {
      schemaVersion: 1,
      label: 'clones',
      message: `${totals.totalClones} total`,
      color: 'blue',
    },
    totalBadge: {
      schemaVersion: 1,
      label: 'total installs',
      message: String(totals.totalInstalls),
      color: 'brightgreen',
    },
  };
}

async function fetchJsonWithToken(url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'master-suite-traffic-counter',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (res.status === 401 || res.status === 403) return { skipped: true, status: res.status, data: null };
  if (!res.ok) return { skipped: false, status: res.status, data: null, error: `HTTP ${res.status}` };
  return { skipped: false, status: res.status, data: await res.json() };
}

function fetchViaGh(endpoint, paginate = false) {
  const args = ['api', endpoint];
  if (paginate) args.push('--paginate', '--slurp');
  const r = spawnSync('gh', args, { encoding: 'utf8', timeout: 20000, windowsHide: true });
  if (r.error || r.status !== 0) {
    const errText = String(r.stderr || r.stdout || (r.error && r.error.message) || '');
    const isAuth = /\b(401|403|HTTP 403|HTTP 401|Must have push access)\b/i.test(errText);
    return { skipped: isAuth, data: null, error: isAuth ? '' : errText.trim().slice(0, 120) };
  }
  try {
    return { skipped: false, data: JSON.parse(r.stdout) };
  } catch (e) {
    return { skipped: false, data: null, error: e.message };
  }
}

async function fetchTrafficEndpoint(repo, suffix, trafficToken, fallbackToken) {
  const url = `https://api.github.com/repos/${repo}/${suffix}`;
  if (trafficToken) return fetchJsonWithToken(url, trafficToken);
  if (fallbackToken) return fetchJsonWithToken(url, fallbackToken);
  return fetchViaGh(`repos/${repo}/${suffix}`, false);
}

async function fetchAllReleases(repo, token) {
  if (token) {
    const all = [];
    for (let page = 1; page <= 20; page++) {
      const url = `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`;
      const res = await fetchJsonWithToken(url, token);
      if (!res.data || !Array.isArray(res.data)) return res;
      all.push(...res.data);
      if (res.data.length < 100) break;
    }
    return { skipped: false, data: all };
  }
  const ghRes = fetchViaGh(`repos/${repo}/releases?per_page=100`, true);
  if (!ghRes.data) return ghRes;
  const flat = Array.isArray(ghRes.data) && Array.isArray(ghRes.data[0])
    ? ghRes.data.flat()
    : (Array.isArray(ghRes.data) ? ghRes.data : []);
  return { skipped: false, data: flat };
}

function sumReleaseAssets(releases) {
  if (!Array.isArray(releases)) return { releaseCount: 0, totalDownloads: 0 };
  let totalDownloads = 0;
  for (const rel of releases) {
    const assets = rel && Array.isArray(rel.assets) ? rel.assets : [];
    for (const a of assets) totalDownloads += Math.max(0, Number(a && a.download_count) || 0);
  }
  return { releaseCount: releases.length, totalDownloads };
}

async function syncStats(opts = {}) {
  const repo = opts.repo || REPO;
  const trafficToken = opts.trafficToken !== undefined ? opts.trafficToken : (process.env.TRAFFIC_TOKEN || '');
  const ghToken = opts.githubToken !== undefined ? opts.githubToken : (process.env.GITHUB_TOKEN || '');
  const releaseToken = trafficToken || ghToken;
  const statsDir = opts.statsDir || STATS_DIR;
  const trafficFile = path.join(statsDir, 'traffic.json');
  const clonesBadgeFile = path.join(statsDir, 'clones-badge.json');
  const totalBadgeFile = path.join(statsDir, 'total-downloads-badge.json');

  const prev = readJsonOrNull(trafficFile) || {};
  let dailyClones = mergeDaily(prev.dailyClones, []);
  let dailyViews = mergeDaily(prev.dailyViews, []);
  let last14dClones = Number(prev.last14dClones) || 0;
  let last14dUniqueClones = Number(prev.last14dUniqueClones) || 0;
  let last14dViews = Number(prev.last14dViews) || 0;
  let last14dUniqueViews = Number(prev.last14dUniqueViews) || 0;
  let totalReleaseDownloads = Number(prev.totalReleaseDownloads) || 0;
  let releaseCount = Number(prev.releaseCount) || 0;
  let trafficSkipped = false;

  const clonesRes = await fetchTrafficEndpoint(repo, 'traffic/clones', trafficToken, ghToken);
  if (clonesRes && clonesRes.data) {
    dailyClones = mergeDaily(dailyClones, clonesRes.data.clones);
    last14dClones = Math.max(0, Number(clonesRes.data.count) || 0);
    last14dUniqueClones = Math.max(0, Number(clonesRes.data.uniques) || 0);
  } else if (clonesRes && clonesRes.skipped) {
    trafficSkipped = true;
  }

  const viewsRes = await fetchTrafficEndpoint(repo, 'traffic/views', trafficToken, ghToken);
  if (viewsRes && viewsRes.data) {
    dailyViews = mergeDaily(dailyViews, viewsRes.data.views);
    last14dViews = Math.max(0, Number(viewsRes.data.count) || 0);
    last14dUniqueViews = Math.max(0, Number(viewsRes.data.uniques) || 0);
  } else if (viewsRes && viewsRes.skipped) {
    trafficSkipped = true;
  }

  const relRes = await fetchAllReleases(repo, releaseToken);
  if (relRes && relRes.data) {
    const agg = sumReleaseAssets(relRes.data);
    releaseCount = agg.releaseCount;
    totalReleaseDownloads = agg.totalDownloads;
  }

  const totals = computeTotals(dailyClones, totalReleaseDownloads);
  const nextTraffic = {
    schemaVersion: 1,
    repo,
    updatedAt: new Date().toISOString(),
    totalClones: totals.totalClones,
    totalReleaseDownloads: totals.totalReleaseDownloads,
    totalInstalls: totals.totalInstalls,
    releaseCount,
    last14dClones,
    last14dUniqueClones,
    last14dViews,
    last14dUniqueViews,
    dailyClones,
    dailyViews,
  };
  const { clonesBadge, totalBadge } = buildBadges(totals);

  writeJsonAtomic(trafficFile, nextTraffic);
  writeJsonAtomic(clonesBadgeFile, clonesBadge);
  writeJsonAtomic(totalBadgeFile, totalBadge);

  return { ok: true, trafficSkipped, ...totals, releaseCount };
}

function checkStats(statsDir = STATS_DIR) {
  const trafficFile = path.join(statsDir, 'traffic.json');
  const clonesBadgeFile = path.join(statsDir, 'clones-badge.json');
  const totalBadgeFile = path.join(statsDir, 'total-downloads-badge.json');
  const errors = [];

  const traffic = readJsonOrNull(trafficFile);
  const clonesBadge = readJsonOrNull(clonesBadgeFile);
  const totalBadge = readJsonOrNull(totalBadgeFile);
  if (!traffic) errors.push('missing or invalid traffic.json');
  if (!clonesBadge) errors.push('missing or invalid clones-badge.json');
  if (!totalBadge) errors.push('missing or invalid total-downloads-badge.json');

  if (traffic) {
    const expected = computeTotals(traffic.dailyClones, traffic.totalReleaseDownloads);
    if (traffic.totalClones !== expected.totalClones) {
      errors.push(`totalClones mismatch: file=${traffic.totalClones} sum=${expected.totalClones}`);
    }
    if (traffic.totalInstalls !== expected.totalInstalls) {
      errors.push(`totalInstalls mismatch: file=${traffic.totalInstalls} expected=${expected.totalInstalls}`);
    }
    if (clonesBadge && clonesBadge.message !== `${expected.totalClones} total`) {
      errors.push(`clones-badge mismatch: ${clonesBadge.message}`);
    }
    if (totalBadge && totalBadge.message !== String(expected.totalInstalls)) {
      errors.push(`total-downloads-badge mismatch: ${totalBadge.message}`);
    }
  }
  return { ok: errors.length === 0, errors, traffic };
}

async function main() {
  if (process.argv.includes('--check')) {
    const res = checkStats();
    if (!res.ok) {
      console.error(`TRAFFIC_CHECK_FAIL: ${res.errors.join('; ')}`);
      process.exit(1);
    }
    const t = res.traffic;
    console.log(`TRAFFIC_CHECK_OK clones=${t.totalClones} releases=${t.totalReleaseDownloads} total=${t.totalInstalls}`);
    return;
  }
  const res = await syncStats();
  if (res.trafficSkipped) {
    console.log('TRAFFIC_NOTE: TRAFFIC_TOKEN missing or lacking push/admin access; preserved existing clone history and synced release downloads.');
  }
  console.log(`TRAFFIC_SYNC_OK clones=${res.totalClones} releases=${res.totalReleaseDownloads} total=${res.totalInstalls}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`TRAFFIC_ERROR: ${err && err.message || err}`);
    process.exit(1);
  });
}

module.exports = { mergeDaily, computeTotals, buildBadges, syncStats, checkStats };
