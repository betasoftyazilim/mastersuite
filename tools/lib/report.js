'use strict';

/**
 * Canonical report builder — the ONE implementation every tool in this plugin uses,
 * instead of each tool copy-pasting its own makeReport() (which is exactly the kind of
 * drift that made master-suite's duplicate scripts fall out of sync with each other).
 *
 * JSON output conforms to schema/tool-report.schema.json — validate any tool's --json
 * output against it with tools/validate_schema.js if you change this file.
 */

const STATUSES = ['PASS', 'FAIL', 'WARN', 'SKIPPED', 'MANUAL', 'INFO'];

function makeReport(title) {
  const rows = [];
  const counts = { pass: 0, fail: 0, warn: 0, skipped: 0, manual: 0 };

  const record = (status, id, msg) => {
    rows.push({ status, id, msg });
    const key = status.toLowerCase();
    if (key in counts) counts[key]++;
  };

  const api = {
    pass: (id, msg) => record('PASS', id, msg),
    fail: (id, msg) => record('FAIL', id, msg),
    warn: (id, msg) => record('WARN', id, msg),
    skipped: (id, msg) => record('SKIPPED', id, msg),
    manual: (id, msg) => record('MANUAL', id, msg),
    info: (id, msg) => record('INFO', id, msg),
    rows: () => rows.slice(),
    summary: () => ({
      pass: counts.pass,
      fail: counts.fail,
      warn: counts.warn,
      skipped: counts.skipped,
      manual: counts.manual,
      total: rows.length
    }),
    // Token economy: by default only the rows that need attention are printed (FAIL, WARN, MANUAL,
    // SKIPPED) and PASS rows collapse into the summary count. Pass { verbose: true } (or set
    // MASTER_SUITE_VERBOSE=1) to list every row. --json always carries every row.
    toText: (opts = {}) => {
      const verbose = opts.verbose || process.env.MASTER_SUITE_VERBOSE === '1';
      const L = [`# ${title}`];
      for (const r of rows) {
        if (verbose || (r.status !== 'PASS' && r.status !== 'INFO')) L.push(`- [${r.status}] ${r.id} — ${r.msg}`);
      }
      const s = api.summary();
      L.push(`SONUÇ: PASS=${s.pass}  FAIL=${s.fail}  WARN=${s.warn}` + (s.skipped ? `  SKIPPED=${s.skipped}` : '') + (s.manual ? `  MANUAL=${s.manual}` : ''));
      return L.join('\n');
    },
    toJson: () => ({ summary: api.summary(), rows: api.rows(), text: api.toText() }),
    print: (opts) => { console.log(api.toText(opts)); return api.summary().fail === 0 ? 0 : 1; },
    printJson: () => { console.log(JSON.stringify(api.toJson(), null, 2)); return api.summary().fail === 0 ? 0 : 1; }
  };
  return api;
}

module.exports = { makeReport, STATUSES };
