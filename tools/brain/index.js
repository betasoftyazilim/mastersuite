'use strict';

/**
 * Master-Suite Command Brain — unified modular entrypoint for M0..M6 engines.
 * Root CLI paths (tools/brain_command.js, tools/brain_handoff.js, etc.) remain stable for MCP and hooks.
 */

const command = require('../brain_command');
const dispatcher = require('./dispatch');
const m0 = require('./m0-token-handoff');
const m1 = require('./m1-router');
const m2 = require('./m2-hook-arch');
const m3 = require('./m3-memory');
const m4 = require('./m4-evolve');
const m5 = require('./m5-hygiene');
const m6 = require('./m6-observability');

module.exports = {
  id: 'command-brain',
  dispatch: dispatcher.dispatch,
  evaluateResultGate: m6.evaluateResultGate,
  runPipeline: command.runPipeline,
  decide: command.decide,
  pulse: command.pulse,
  motors: { m0, m1, m2, m3, m4, m5, m6 },
};
