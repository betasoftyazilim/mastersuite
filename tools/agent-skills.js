#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
function main(args) {
  const [action, ...paths] = args;
  if (!['validate', 'read-properties', 'to-prompt'].includes(action) || !paths.length || (action !== 'to-prompt' && paths.length !== 1)) {
    console.error('Kullanım: suite skills validate|read-properties <skill> veya skills to-prompt <skill...>');
    return 2;
  }
  const python = path.join(__dirname, '..', '.agentskills-venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (!fs.existsSync(python)) {
    console.error('skills-ref eksik. skills/qa/meta/skill-creator.md kurulum bölümünü izleyin.');
    return 1;
  }
  const result = spawnSync(python, ['-m', 'skills_ref.cli', action, ...paths.map(p => path.resolve(p))], {
    encoding: 'utf8', timeout: 30000, windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' }
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) console.error(result.error.message);
  return Number.isInteger(result.status) ? result.status : 1;
}
module.exports = { main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
