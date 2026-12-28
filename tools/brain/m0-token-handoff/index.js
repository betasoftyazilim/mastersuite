'use strict';

/**
 * M0 — Min-Token Kapısı, Yeni Bağlam Devri ve 10-Bağlam Konsolidasyon / Temizleme Motoru.
 */

const command = require('../../brain_command');
const handoff = require('../../brain_handoff');
const rollover = require('./rollover');

module.exports = {
  id: 'M0',
  folder: 'tools/brain/m0-token-handoff',
  evaluateTokenBudget: command.evaluateTokenBudget,
  buildHandoffNote: handoff.buildHandoffNote,
  runHandoff: handoff.runHandoff,
  runRollover: rollover.runRollover,
  buildMasterSummary: rollover.buildMasterSummary,
  DEFAULT_MAX_CONTEXTS: rollover.DEFAULT_MAX_CONTEXTS,
};
