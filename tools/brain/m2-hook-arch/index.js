'use strict';

/**
 * M2 — Kanca, Sır Kalkanı, [BRAIN LEARN], PreCompact Devir ve H7 Mimari Kapısı.
 */

const path = require('path');
const command = require('../../brain_command');
const verifyMatrix = require('./verify_matrix');
const structure = require('./structure_check');
const hostSync = require('./host_sync');

module.exports = {
  id: 'M2',
  folder: 'tools/brain/m2-hook-arch',
  hookScript: path.resolve(__dirname, '..', '..', 'hook.js'),
  architectureScript: path.resolve(__dirname, '..', '..', 'architecture.js'),
  evaluateArchitectureGate: command.evaluateArchitectureGate,
  buildVerifyMatrix: verifyMatrix.buildVerifyMatrix,
  createCheckpoint: verifyMatrix.createCheckpoint,
  restoreCheckpoint: verifyMatrix.restoreCheckpoint,
  checkFolderStructure: structure.checkFolderStructure,
  PROJECT_PRIORITIES: structure.PROJECT_PRIORITIES,
  RECOMMENDED_TREES: structure.RECOMMENDED_TREES,
  hostSync,
  syncHostConfig: hostSync.syncHostConfig,
  ensureHostSynced: hostSync.ensureSynced,
};
