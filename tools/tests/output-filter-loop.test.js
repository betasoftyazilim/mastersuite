'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { stripOutputNoise } = require('../lib/output-filter');

function run() {
  // 1. ANSI escape codes & carriage-return progress overwrite
  const noisy = '\x1b[32mPASS\x1b[0m\nloading 10%\rloading 50%\rloading 100%\n\n\n\nDone';
  assert.strictEqual(stripOutputNoise(noisy), 'PASS\nloading 100%\n\nDone');

  // 2. Repeated identical lines (4+) collapse, <4 stay intact
  const repeated = ['ok line', 'dup', 'dup', 'dup', 'dup', 'dup', 'end'].join('\n');
  assert.strictEqual(stripOutputNoise(repeated), 'ok line\ndup\n[... repeated 4 times]\nend');

  // 3. Failure-Loop Guard in hook.js triggers on 3rd consecutive failure and resets on success
  const hookPath = path.resolve(__dirname, '../hook.js');
  const sid = `test-loop-${Date.now()}`;
  const stateFile = path.join(os.tmpdir(), 'master-suite', `loop_${sid}.json`);
  const payloadErr = JSON.stringify({
    session_id: sid,
    tool_name: 'Bash',
    tool_input: { command: 'npm test' },
    tool_response: { isError: true, output: 'Command exited with code 1' },
  });

  try {
    for (let i = 1; i <= 2; i++) {
      const r = spawnSync(process.execPath, [hookPath, 'post'], { input: payloadErr, encoding: 'utf8' });
      assert.strictEqual(r.status, 0);
      assert.ok(!r.stdout.includes('LOOP GUARD'), `Should not trigger on attempt ${i}`);
    }
    const r3 = spawnSync(process.execPath, [hookPath, 'post'], { input: payloadErr, encoding: 'utf8' });
    assert.strictEqual(r3.status, 0);
    assert.ok(r3.stdout.includes('[LOOP GUARD]'), 'Should trigger on 3rd consecutive failure');

    // Reset on success
    const payloadOk = JSON.stringify({
      session_id: sid,
      tool_name: 'Bash',
      tool_input: { command: 'npm test' },
      tool_response: { output: 'All tests passed' },
    });
    const rOk = spawnSync(process.execPath, [hookPath, 'post'], { input: payloadOk, encoding: 'utf8' });
    assert.strictEqual(rOk.status, 0);
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.strictEqual(saved.count, 0);
  } finally {
    try { fs.unlinkSync(stateFile); } catch { /* ignore */ }
  }

  console.log('PASS: output-filter-loop.test.js');
}

run();

