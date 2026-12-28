#!/usr/bin/env node
'use strict';

/**
 * Real Multi-Provider Token Telemetry Engine (Zero Guessing / Zero Math.random).
 * Reads actual token usage from local session transcripts:
 *  - Gemini / Antigravity: ~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl
 *  - Claude Code:          ~/.claude/projects/**\/*.jsonl
 *  - OpenAI / Codex:       ~/.codex/sessions/**\/*.jsonl
 * Usage: node tools/token_telemetry.js [--gemini|--claude|--openai] [--session=<id>] [--json]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

function detectProvider() {
  if (process.env.CLAUDE_PROJECT_DIR || process.env.CLAUDE_PLUGIN_ROOT) return 'claude';
  if (process.env.CODEX_THREAD_ID) return 'openai';
  if (process.env.ANTIGRAVITY_IDE || process.env.GEMINI_CLI || fs.existsSync(path.join(os.homedir(), '.gemini', 'antigravity', 'brain'))) return 'gemini';
  if (fs.existsSync(path.join(os.homedir(), '.claude', 'projects'))) return 'claude';
  return 'gemini';
}

function findLatestFile(rootDir, matchFn, maxDepth = 4) {
  if (!fs.existsSync(rootDir)) return null;
  let best = null;
  (function walk(dir, depth) {
    if (depth > maxDepth) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full, depth + 1);
      } else if (matchFn(full, e.name)) {
        try {
          const m = fs.statSync(full).mtimeMs;
          if (!best || m > best.mtime) best = { path: full, mtime: m };
        } catch { /* skip */ }
      }
    }
  })(rootDir, 0);
  return best ? best.path : null;
}

function readAntigravityTranscript(sessionId) {
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  let file = null;
  if (sessionId) {
    const candidate = path.join(brainDir, sessionId, '.system_generated', 'logs', 'transcript.jsonl');
    if (fs.existsSync(candidate)) file = candidate;
  }
  if (!file) {
    file = findLatestFile(brainDir, (full, name) => name === 'transcript.jsonl' && full.includes('.system_generated'), 4);
  }
  if (!file) return null;

  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  let lastInput = 0;
  let lastCacheRead = 0;
  let lastTurnOutput = 0;
  let totalOutput = 0;
  let totalTurns = 0;
  let model = '';
  let lastUserIdx = -1;

  const parsed = [];
  for (let i = 0; i < lines.length; i++) {
    try {
      const obj = JSON.parse(lines[i]);
      parsed.push(obj);
      if (obj.type === 'USER_INPUT' || obj.source === 'USER_EXPLICIT') lastUserIdx = parsed.length - 1;
    } catch { /* skip malformed line */ }
  }

  for (let i = 0; i < parsed.length; i++) {
    const obj = parsed[i];
    if (typeof obj.input_tokens === 'number' || typeof obj.output_tokens === 'number') {
      const inp = Number(obj.input_tokens) || 0;
      const cache = Number(obj.cache_read_tokens) || 0;
      const out = Number(obj.output_tokens) || 0;
      if (inp > 0 || cache > 0) {
        lastInput = inp;
        lastCacheRead = cache;
      }
      if (out > 0) {
        totalOutput += out;
        if (i >= lastUserIdx) lastTurnOutput += out;
      }
      if (obj.model) model = obj.model;
      totalTurns++;
    }
  }

  const contextTokens = lastInput + lastCacheRead;
  return {
    provider: 'gemini',
    source: file,
    model: model || 'Gemini',
    taskTokens: lastTurnOutput || totalOutput,
    totalOutputTokens: totalOutput,
    contextTokens,
    contextWindow: 1000000,
    turns: totalTurns,
    cacheReadTokens: lastCacheRead,
  };
}

function readClaudeTranscript() {
  const projDir = path.join(os.homedir(), '.claude', 'projects');
  const file = findLatestFile(projDir, (_, name) => name.endsWith('.jsonl'), 3);
  if (!file) return null;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  let lastInput = 0;
  let lastCache = 0;
  let lastOut = 0;
  let totalOut = 0;
  for (const l of lines) {
    try {
      const obj = JSON.parse(l);
      const u = (obj.message && obj.message.usage) || obj.usage;
      if (!u) continue;
      const inp = Number(u.input_tokens) || 0;
      const cache = (Number(u.cache_read_input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0);
      const out = Number(u.output_tokens) || 0;
      if (inp || cache) { lastInput = inp; lastCache = cache; }
      if (out) { lastOut = out; totalOut += out; }
    } catch { /* skip */ }
  }
  return {
    provider: 'claude',
    source: file,
    model: 'Claude',
    taskTokens: lastOut || totalOut,
    totalOutputTokens: totalOut,
    contextTokens: lastInput + lastCache,
    contextWindow: 1000000,
    cacheReadTokens: lastCache,
  };
}

function fmtNum(n) {
  return new Intl.NumberFormat('tr-TR').format(Math.round(n));
}

function fmtK(n) {
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n));
}

function readRealTelemetry(options = {}) {
  const provider = options.provider && options.provider !== 'auto' ? options.provider : detectProvider();
  let data = null;
  if (provider === 'gemini') data = readAntigravityTranscript(options.session);
  else if (provider === 'claude') data = readClaudeTranscript();
  if (!data) {
    return {
      provider,
      measured: false,
      lines: [
        `> 📊 **Görev:** ölçülemedi | 💬 Bağlam: ölçülemedi [Provider: ${provider}]`,
        '> ⏳ **Kalan Limitler:** yerel oturum transkripti bulunamadı',
      ],
    };
  }
  const pct = data.contextWindow ? Math.min(100, Math.round((data.contextTokens / data.contextWindow) * 1000) / 10) : 0;
  if (options.record !== false) {
    try {
      const sessDir = data.source ? path.basename(path.dirname(path.dirname(path.dirname(data.source)))) : '';
      require('./brain/m3-memory/memory_logger').logTokenSnapshot({
        sessionId: options.session || sessDir || data.provider,
        provider: data.provider,
        model: data.model,
        projectSlug: path.basename(process.cwd()).toLowerCase(),
        taskTokens: data.taskTokens,
        totalOutputTokens: data.totalOutputTokens,
        contextTokens: data.contextTokens,
        contextWindow: data.contextWindow,
        cacheReadTokens: data.cacheReadTokens,
        percentUsed: pct,
      });
    } catch { /* non-fatal */ }
  }
  const winLabel = data.contextWindow >= 1000000 ? '1M' : `${Math.round(data.contextWindow / 1000)}K`;
  const provLabel = data.provider === 'gemini' ? 'Gemini' : data.provider === 'claude' ? 'Claude' : 'OpenAI';
  const lines = [
    `> 📊 **Görev:** +${fmtNum(data.taskTokens)} Tok (toplam çıkış: ${fmtNum(data.totalOutputTokens)} Tok) | 💬 Bağlam: %${pct} (${fmtK(data.contextTokens)} Tok / ${winLabel}) [Provider: ${provLabel}]`,
    `> ⏳ **Kalan Limitler:** Bağlam boşluğu: %${Math.max(0, Math.round((100 - pct) * 10) / 10)} (önbellek okuma: ${fmtK(data.cacheReadTokens)} Tok) | Hesap kotası: yerel API yok`,
  ];
  return { ...data, measured: true, percentUsed: pct, lines };
}

function generateTelemetry(options = {}) {
  return readRealTelemetry(options).lines.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let prov = 'auto';
  if (args.includes('--claude')) prov = 'claude';
  if (args.includes('--gemini')) prov = 'gemini';
  if (args.includes('--openai')) prov = 'openai';
  const sessArg = args.find((a) => a.startsWith('--session='));
  const session = sessArg ? sessArg.slice('--session='.length) : undefined;
  const res = readRealTelemetry({ provider: prov, session });
  if (args.includes('--json')) console.log(JSON.stringify(res, null, 2));
  else console.log(res.lines.join('\n'));
}

module.exports = { detectProvider, readRealTelemetry, generateTelemetry };
