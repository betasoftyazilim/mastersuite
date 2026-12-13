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

module.exports = { stripOutputNoise };

