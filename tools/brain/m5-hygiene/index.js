'use strict';

/**
 * M5 — Hafıza Hijyeni (Uyku Modu: Envanter, Kopya/Çelişki, Bayat/Downvote, Güvenli Arşiv).
 */

const hygiene = require('../../memory_hygiene');
const resolver = require('./resolve_conflict');

module.exports = {
  id: 'M5',
  folder: 'tools/brain/m5-hygiene',
  runHygiene: hygiene.runHygiene,
  resolveConflict: resolver.resolveConflict,
};
