'use strict';

/**
 * M3 — Hibrit Hafıza, Kullanıcı Direktifleri, Jaccard Dedup ve ≥2 Oturum Terfi Motoru.
 */

const brain = require('../../lib/brain');
const db = require('./brain_db');
const logger = require('./memory_logger');
const queue = require('./task_queue');

module.exports = {
  id: 'M3',
  folder: 'tools/brain/m3-memory',
  ...brain,
  db,
  logger,
  queue,
};
