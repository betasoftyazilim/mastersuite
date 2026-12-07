'use strict';
/** Optional per-machine binary locations: ~/.master-suite/paths.json, e.g. {"php":["C:/tools/php/php.exe"],"python":["..."]}. Never stored in the repository. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILE = path.join(os.homedir(), '.master-suite', 'paths.json');

function userPaths(tool) {
  try {
    const cfg = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
    return Array.isArray(cfg[tool]) ? cfg[tool].filter((p) => typeof p === 'string' && p) : [];
  } catch { return []; }
}

module.exports = { userPaths, FILE };
