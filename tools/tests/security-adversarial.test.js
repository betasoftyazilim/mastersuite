'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MCP_SERVER = path.join(ROOT, 'tools', 'mcp_server.js');
const BUMP_SCRIPT = path.join(ROOT, 'tools', 'bump_version.js');

function rpcCall(messages, extraEnv = {}) {
  const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
  const r = spawnSync(process.execPath, [MCP_SERVER], {
    input,
    encoding: 'utf8',
    timeout: 15000,
    env: { ...process.env, MASTER_SUITE_AUTO_UPDATE: '0', ...extraEnv },
  });
  assert.equal(r.status, 0, `mcp_server exited ${r.status}: ${r.stderr}`);
  return r.stdout.trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
}

test('Version Management: plugin.json and package.json stay synchronized', () => {
  const r = spawnSync(process.execPath, [BUMP_SCRIPT, '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, `Version mismatch: ${r.stdout} ${r.stderr}`);
  assert.match(r.stdout, /VERSION_SYNC_OK:/);
});

test('Hybrid Memory: project-scoped lessons prioritize over global lessons', () => {
  const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-proj-mem-'));
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-home-mem-'));
  try {
    const env = { HOME: tmpHome, USERPROFILE: tmpHome };
    const r = rpcCall([
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'record_lesson',
          arguments: {
            category: 'sql',
            symptom: 'Deadlock on orders table',
            root_cause: 'Unindexed foreign key lock escalation',
            fix: 'Add composite index on (tenant_id, order_id)',
            scope: 'project',
            project_dir: tmpProj,
          },
        },
      },
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'recall_lessons',
          arguments: { query: 'deadlock orders', scope: 'all', project_dir: tmpProj },
        },
      },
    ], env);
    assert.ok(!r[0].result.isError, r[0].result.content[0].text);
    const recalled = r[1].result.content[0].text;
    assert.ok(recalled.includes('[sql · project]'), `Expected [sql · project] tag, got: ${recalled}`);
    assert.ok(recalled.includes('composite index'), `Expected project lesson fix, got: ${recalled}`);
    assert.ok(fs.existsSync(path.join(tmpProj, '.master-suite', 'lessons.json')));
  } finally {
    fs.rmSync(tmpProj, { recursive: true, force: true });
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('Adversarial Shell Guard: blocks encoded, chained, and disk-wiping evasion payloads', () => {
  const { dangerReason } = require(path.join(ROOT, 'tools', 'mcp', 'shell_tools.js'));
  const evasions = [
    'powershell -NoProfile -ec SQBuAHYAbwBrAGUALQBXAGUAYgBSAGUAcQB1AGUAcwB0AA==',
    'pwsh -EncodedCommand ZQBjAGgAbwAgAGgAaQA=',
    'iex "Remove-Item C:\\ -Recurse"',
    'cmd /c "rd /s /q C:\\"',
    'bash -c "rm -rf /"',
    'sudo rm -rf --no-preserve-root /',
    'env X=1 rm -rf /',
    'Clear-Disk -Number 0 -RemoveData',
    'mkfs.ext4 /dev/sda1',
    ':(){ :|:& };:',
  ];
  for (const payload of evasions) {
    assert.ok(dangerReason(payload), `Evasion payload was NOT blocked: ${payload}`);
  }
});

test('Adversarial SSRF Guard: blocks cloud metadata and non-HTTP schemes via web_fetch', () => {
  const r = rpcCall([
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'web_fetch', arguments: { url: 'http://169.254.169.254/latest/meta-data/' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'web_fetch', arguments: { url: 'http://[fe80::1]/' } } },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'web_fetch', arguments: { url: 'file:///etc/passwd' } } },
  ]);
  for (const resp of r) {
    assert.equal(resp.result.isError, true, `SSRF/scheme request should fail: ${JSON.stringify(resp)}`);
  }
});

test('Adversarial Path Sandbox: blocks traversal, mixed-slash, and null-byte escapes', () => {
  const { guardPath } = require(path.join(ROOT, 'tools', 'mcp', 'common.js'));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-sec-root-'));
  const prev = process.env.MASTER_SUITE_ALLOWED_ROOTS;
  process.env.MASTER_SUITE_ALLOWED_ROOTS = tmpRoot;
  try {
    for (const bad of [
      path.join(tmpRoot, '..', 'secret.txt'),
      `${tmpRoot}/../etc/passwd`,
      `${tmpRoot}\\sub\\..\\..\\outside.json`,
      path.join(tmpRoot, 'safe.txt\0.exe'),
    ]) {
      assert.throws(() => guardPath(bad), /dışında|null|izinli|geçersiz/i, `Path escape allowed: ${bad}`);
    }
  } finally {
    if (prev === undefined) delete process.env.MASTER_SUITE_ALLOWED_ROOTS;
    else process.env.MASTER_SUITE_ALLOWED_ROOTS = prev;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Auto-Update Rollback: reverts to previous commit when post-pull verification fails', () => {
  const { runUpdate } = require(path.join(ROOT, 'tools', 'auto_update.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-autoupdate-rb-'));
  const remoteDir = path.join(tmp, 'remote.git');
  const workDir = path.join(tmp, 'work');
  const cloneDir = path.join(tmp, 'clone');
  const stateFile = path.join(tmp, 'state.json');
  const prevEnv = process.env.MASTER_SUITE_AUTO_UPDATE;
  delete process.env.MASTER_SUITE_AUTO_UPDATE;
  try {
    const gitExec = (args, cwd) => {
      const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
      assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
      return (r.stdout || '').trim();
    };
    gitExec(['init', '--bare', '--initial-branch=main', remoteDir], tmp);
    gitExec(['clone', remoteDir, workDir], tmp);
    gitExec(['config', 'user.name', 'Test'], workDir);
    gitExec(['config', 'user.email', 'test@example.com'], workDir);
    fs.mkdirSync(path.join(workDir, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(workDir, 'tools'), { recursive: true });
    fs.writeFileSync(path.join(workDir, '.claude-plugin', 'plugin.json'), '{"version":"1.0.0"}\n');
    fs.writeFileSync(path.join(workDir, 'package.json'), '{"version":"1.0.0"}\n');
    fs.copyFileSync(BUMP_SCRIPT, path.join(workDir, 'tools', 'bump_version.js'));
    fs.writeFileSync(path.join(workDir, 'tools', 'validate.js'), 'process.exit(0);\n');
    gitExec(['add', '-A'], workDir);
    gitExec(['commit', '-m', 'good'], workDir);
    gitExec(['push', 'origin', 'main'], workDir);
    const goodSha = gitExec(['rev-parse', 'HEAD'], workDir).slice(0, 7);

    gitExec(['clone', remoteDir, cloneDir], tmp);
    // Push broken version mismatch commit to remote
    fs.writeFileSync(path.join(workDir, '.claude-plugin', 'plugin.json'), '{"version":"2.0.0"}\n');
    gitExec(['add', '-A'], workDir);
    gitExec(['commit', '-m', 'broken-mismatch'], workDir);
    gitExec(['push', 'origin', 'main'], workDir);

    const res = runUpdate(cloneDir, stateFile, true);
    assert.equal(res.status, 'rolled-back', `Expected rolled-back, got ${JSON.stringify(res)}`);
    assert.equal(res.commit, goodSha);
    assert.equal(gitExec(['rev-parse', 'HEAD'], cloneDir).slice(0, 7), goodSha);
  } finally {
    if (prevEnv !== undefined) process.env.MASTER_SUITE_AUTO_UPDATE = prevEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Shell Sandbox: blocks parent traversal and out-of-root paths when MASTER_SUITE_ALLOWED_ROOTS is set', () => {
  const { sandboxReason } = require(path.join(ROOT, 'tools', 'mcp', 'shell_tools.js'));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-shell-sb-'));
  const prev = process.env.MASTER_SUITE_ALLOWED_ROOTS;
  process.env.MASTER_SUITE_ALLOWED_ROOTS = tmpRoot;
  try {
    assert.ok(sandboxReason('cat ../secret.txt'));
    assert.ok(sandboxReason('type C:\\Windows\\System32\\drivers\\etc\\hosts'));
    assert.ok(sandboxReason('cat /etc/passwd'));
    assert.equal(sandboxReason(`type "${path.join(tmpRoot, 'ok.txt')}"`), null);
    assert.equal(sandboxReason('node --version'), null);
  } finally {
    if (prev === undefined) delete process.env.MASTER_SUITE_ALLOWED_ROOTS;
    else process.env.MASTER_SUITE_ALLOWED_ROOTS = prev;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Auto-Update Rollback: reverts to previous commit when post-pull verification fails', () => {
  const { runUpdate } = require(path.join(ROOT, 'tools', 'auto_update.js'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-autoupdate-rb-'));
  const remoteDir = path.join(tmp, 'remote.git');
  const workDir = path.join(tmp, 'work');
  const cloneDir = path.join(tmp, 'clone');
  const stateFile = path.join(tmp, 'state.json');
  const prevEnv = process.env.MASTER_SUITE_AUTO_UPDATE;
  delete process.env.MASTER_SUITE_AUTO_UPDATE;
  try {
    const gitExec = (args, cwd) => {
      const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
      assert.equal(r.status, 0, `git ${args.join(' ')} failed: ${r.stderr}`);
      return (r.stdout || '').trim();
    };
    gitExec(['init', '--bare', '--initial-branch=main', remoteDir], tmp);
    gitExec(['clone', remoteDir, workDir], tmp);
    gitExec(['config', 'user.name', 'Test'], workDir);
    gitExec(['config', 'user.email', 'test@example.com'], workDir);
    fs.mkdirSync(path.join(workDir, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(workDir, 'tools'), { recursive: true });
    fs.writeFileSync(path.join(workDir, '.claude-plugin', 'plugin.json'), '{"version":"1.0.0"}\n');
    fs.writeFileSync(path.join(workDir, 'package.json'), '{"version":"1.0.0"}\n');
    fs.copyFileSync(BUMP_SCRIPT, path.join(workDir, 'tools', 'bump_version.js'));
    fs.writeFileSync(path.join(workDir, 'tools', 'validate.js'), 'process.exit(0);\n');
    gitExec(['add', '-A'], workDir);
    gitExec(['commit', '-m', 'good'], workDir);
    gitExec(['push', 'origin', 'main'], workDir);
    const goodSha = gitExec(['rev-parse', 'HEAD'], workDir).slice(0, 7);

    gitExec(['clone', remoteDir, cloneDir], tmp);
    // Push broken version mismatch commit to remote
    fs.writeFileSync(path.join(workDir, '.claude-plugin', 'plugin.json'), '{"version":"2.0.0"}\n');
    gitExec(['add', '-A'], workDir);
    gitExec(['commit', '-m', 'broken-mismatch'], workDir);
    gitExec(['push', 'origin', 'main'], workDir);

    const res = runUpdate(cloneDir, stateFile, true);
    assert.equal(res.status, 'rolled-back', `Expected rolled-back, got ${JSON.stringify(res)}`);
    assert.equal(res.commit, goodSha);
    assert.equal(gitExec(['rev-parse', 'HEAD'], cloneDir).slice(0, 7), goodSha);
  } finally {
    if (prevEnv !== undefined) process.env.MASTER_SUITE_AUTO_UPDATE = prevEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
