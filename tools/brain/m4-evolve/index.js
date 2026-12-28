'use strict';

/**
 * M4 — Araştırma, Skill Boşluk Tespiti, Scope-Drift ve Kalite/Eval Evrim Kapısı.
 */

const gap = require('../../brain_gap');
const evolve = require('../../brain_evolve');
const command = require('../../brain_command');
const bootstrap = require('./project_bootstrap');
const deficiency = require('./skill_deficiency');
const skillIndex = require('./skill_index');

module.exports = {
  id: 'M4',
  folder: 'tools/brain/m4-evolve',
  checkGap: gap.checkGap,
  appendQueueEntry: gap.appendQueueEntry,
  runVerifyGate: evolve.runVerifyGate,
  readQueueItems: evolve.readQueueItems,
  readApprovals: evolve.readApprovals,
  closeQueueItem: evolve.closeQueueItem,
  evaluateDevelopmentApproval: command.evaluateDevelopmentApproval,
  evaluateProjectDiscoveryGate: command.evaluateProjectDiscoveryGate,
  bootstrapProject: bootstrap.bootstrapProject,
  detectSkillDeficiency: deficiency.detectSkillDeficiency,
  buildUpgradePlan: deficiency.buildUpgradePlan,
  buildSkillIndex: skillIndex.buildIndex,
  searchSkillIndex: skillIndex.searchIndex,
  findOverlappingSkills: skillIndex.findOverlappingSkills,
};
