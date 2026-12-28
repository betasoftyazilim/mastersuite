'use strict';

/**
 * Strips ANSI/VT100 escape sequences, carriage-return progress overwrites,
 * consecutive identical noise lines (4+), and excessive blank lines from tool output
 * before context compaction or spill.
 */
function stripOutputNoise(text) {
  if (typeof text !== 'string' || !text) return text || '';

  let out = text
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');

  const rawLines = out.split(/\r?\n/);
  const collapsed = [];
  let prev = null;
  let repeatCount = 0;

  const flushRepeats = () => {
    if (repeatCount >= 4) {
      collapsed.push(`[... repeated ${repeatCount} times]`);
    } else if (repeatCount > 0) {
      for (let i = 0; i < repeatCount; i++) collapsed.push(prev);
    }
    repeatCount = 0;
  };

  for (const rawLine of rawLines) {
    const line = rawLine.includes('\r') ? rawLine.split('\r').pop() : rawLine;
    if (line === prev && line.trim() !== '') {
      repeatCount++;
      continue;
    }
    flushRepeats();
    collapsed.push(line);
    prev = line;
  }
  flushRepeats();

  return collapsed.join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Applies M0 shared character budget after stripping noise (head 45% + tail 55%). */
function applyBudget(text, maxChars = 6000) {
  const cleaned = stripOutputNoise(text);
  const cap = Math.max(200, Number(maxChars) || 6000);
  if (cleaned.length <= cap) return { text: cleaned, truncated: false, originalChars: String(text || '').length, outputChars: cleaned.length };
  const headLen = Math.floor(cap * 0.45);
  const tailLen = cap - headLen - 48;
  const marker = `\n[... M0 bütçe kesintisi: ${cleaned.length - cap} krk ...]\n`;
  const trimmed = cleaned.slice(0, headLen) + marker + cleaned.slice(cleaned.length - Math.max(60, tailLen));
  return { text: trimmed, truncated: true, originalChars: String(text || '').length, outputChars: trimmed.length };
}

module.exports = { stripOutputNoise, applyBudget };

