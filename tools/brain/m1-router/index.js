'use strict';

/**
 * M1 — Refleks & Yönlendirme Motoru (Türkçe fold, 25 niyet, 19 domain, tek kart).
 */

const orchestration = require('../../lib/orchestration');

module.exports = {
  id: 'M1',
  folder: 'tools/brain/m1-router',
  route: orchestration.route,
  renderCard: orchestration.renderCard,
};
