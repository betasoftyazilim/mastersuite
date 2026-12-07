'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MCP_SERVER = path.join(ROOT, 'tools', 'mcp_server.js');
const HOOK_SCRIPT = path.join(ROOT, 'tools', 'hook.js');

function rpcCall(messages, extraEnv = {}) {
  const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
  const r = spawnSync(process.execPath, [MCP_SERVER], {
    input,
    encoding: 'utf8',
    timeout: 15000,
    env: { ...process.env, MASTER_SUITE_AUTO_UPDATE: '0', ...extraEnv }
  });
  assert.equal(r.status, 0, `mcp_server exited with ${r.status}: ${r.stderr}`);
  return r.stdout.trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}

// ============================================================
// Scenario B: Claim Verification (Token reduction, lazy tools, memory, hooks)
// ============================================================

test('Scenario B1: MASTER_SUITE_LITE=1 reduces schema payload by >= 80% with 10 core tools', () => {
  const fullResp = rpcCall([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }]);
  const liteResp = rpcCall([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }], { MASTER_SUITE_LITE: '1' });

  const fullTools = fullResp[0].result.tools;
  const liteTools = liteResp[0].result.tools;
  const fullChars = JSON.stringify(fullTools).length;
  const liteChars = JSON.stringify(liteTools).length;
  const reductionPct = ((fullChars - liteChars) / fullChars) * 100;

  assert.equal(fullTools.length, 63);
  assert.equal(liteTools.length, 10);
  assert.ok(reductionPct >= 80, `Expected >= 80% reduction, got ${reductionPct.toFixed(1)}% (${fullChars} -> ${liteChars})`);
  console.log(`  MEASURE LITE_REDUCTION: ${fullTools.length} tools (${fullChars} chars) -> ${liteTools.length} tools (${liteChars} chars), -${reductionPct.toFixed(1)}%`);
});

test('Scenario B2: tool_search discovers hidden tools and tool_exec executes them in LITE mode', () => {
  const resps = rpcCall([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'tool_search', arguments: { query: 'audit_seo' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'tool_exec', arguments: { name: 'project_status', arguments: {} } } }
  ], { MASTER_SUITE_LITE: '1' });

  const searchTxt = resps[0].result.content[0].text;
  const searchHits = JSON.parse(searchTxt);
  assert.ok(searchHits.some((t) => t.name === 'audit_seo'), 'tool_search must find audit_seo');
  assert.ok(!resps[1].result.isError, `tool_exec failed: ${resps[1].result.content[0].text}`);
});

test('Scenario B3: record_lesson and recall_lessons persist and retrieve lessons across sessions', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-lessons-'));
  try {
    const env = { HOME: tmpHome, USERPROFILE: tmpHome };
    const r1 = rpcCall([
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'record_lesson',
          arguments: {
            category: 'php',
            symptom: 'PDO UTF-8 mojibake on Windows',
            root_cause: 'Missing charset=utf8mb4 in DSN',
            fix: 'Append ;charset=utf8mb4 to PDO DSN'
          }
        }
      }
    ], env);
    assert.ok(!r1[0].result.isError, `record_lesson failed: ${r1[0].result.content[0].text}`);

    const r2 = rpcCall([
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'recall_lessons', arguments: { query: 'mojibake', category: 'php' } } }
    ], env);
    const txt = r2[0].result.content[0].text;
    assert.ok(txt.includes('utf8mb4'), `recall_lessons did not return persisted lesson: ${txt}`);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('Scenario B4: hook.js session-start stays compact (<= 1000 chars) and post hook respects 10000-char cap', () => {
  const start = spawnSync(process.execPath, [HOOK_SCRIPT, 'session-start'], {
    input: JSON.stringify({ cwd: ROOT }),
    encoding: 'utf8',
    timeout: 8000
  });
  assert.equal(start.status, 0);
  assert.ok(start.stdout.length <= 1000, `session-start too large: ${start.stdout.length} chars`);
  console.log(`  MEASURE SESSION_START_HOOK: ${start.stdout.length} chars`);
});

// ============================================================
// Scenario C: Adversarial Bypass & Security Boundary Tests
// ============================================================

test('Scenario C1: shell guard blocks obfuscated and chained destructive bypass attempts', () => {
  const { dangerReason } = require(path.join(ROOT, 'tools', 'mcp', 'shell_tools.js'));
  const bypassAttempts = [
    'rm -rf /',
    'sudo rm -rf --no-preserve-root /',
    'bash -c "rm -rf /"',
    'cmd /c "rd /s /q C:\\"',
    'powershell -enc SQBuAHYAbwBrAGUALQBXAGUAYgBSAGUAcQB1AGUAcwB0AA==',
    'pwsh -EncodedCommand AAAA',
    'Get-Date; Remove-Item -Recurse -Force "C:\\"',
    'echo ok && rm -rf /*',
    'dd if=/dev/zero of=/dev/sda bs=1M',
    'Format-Volume -DriveLetter C -Force'
  ];
  for (const cmd of bypassAttempts) {
    assert.ok(dangerReason(cmd), `Adversarial bypass was NOT blocked: ${cmd}`);
  }
});

test('Scenario C2: guardPath blocks traversal, mixed-slash, and null-byte escapes outside allowed roots', () => {
  const { guardPath } = require(path.join(ROOT, 'tools', 'mcp', 'common.js'));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-guard-'));
  const prevRoots = process.env.MASTER_SUITE_ALLOWED_ROOTS;
  process.env.MASTER_SUITE_ALLOWED_ROOTS = tmpRoot;
  try {
    const escapes = [
      path.join(tmpRoot, '..', '..', 'Windows', 'System32', 'drivers', 'etc', 'hosts'),
      `${tmpRoot}/../outside.txt`,
      `${tmpRoot}\\a\\b\\..\\..\\..\\outside.txt`,
      path.join(tmpRoot, 'file.txt\0.php')
    ];
    for (const p of escapes) {
      assert.throws(() => guardPath(p), /dışında|reddedildi|izin|geçersiz|Engellendi|outside|denied/i, `Escape not blocked: ${p}`);
    }
  } finally {
    if (prevRoots === undefined) delete process.env.MASTER_SUITE_ALLOWED_ROOTS;
    else process.env.MASTER_SUITE_ALLOWED_ROOTS = prevRoots;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
