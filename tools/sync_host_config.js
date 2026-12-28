#!/usr/bin/env node
'use strict';

/**
 * CLI entry point for AI Host Update Shield (tools/sync_host_config.js).
 * Usage:
 *   node tools/sync_host_config.js [--check | --apply] [--force] [--json]
 * Exit: 0 = in-sync or repaired, 1 = drift detected (with --check) or repair failed.
 */

const hostSync = require('./brain/m2-hook-arch/host_sync');

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const force = args.includes('--force');
  const syncCopies = args.includes('--sync-copies') || force;
  const asJson = args.includes('--json');

  const res = hostSync.syncHostConfig({
    apply: !checkOnly,
    force,
    syncCopies,
    trigger: checkOnly ? 'cli-check' : 'cli-apply',
  });

  if (asJson) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    const rep = res.repaired.length ? res.repaired.join(',') : 'yok';
    const drf = res.drifted.length ? res.drifted.join(',') : 'yok';
    console.log(`HOST_SYNC status=${res.status} appUpdate=${res.appUpdateDetected} fp=${res.hostFingerprint} drifted=[${drf}] repaired=[${rep}]`);
  }

  process.exit(res.ok ? 0 : 1);
}

main();
