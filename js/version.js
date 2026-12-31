/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/version.js | Author: Victor Lin (03) & Kai Lindqvist (17) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-01..04) | Directive: FD-P0-20261230-02 | Motto: "Make money, Legally, NEVER HARM ANY HUMAN" */
(function (global) {
  'use strict';

  const CANYON_DRIFT_VERSION = Object.freeze({
    product: 'CANYON DRIFT: RELIC RUN',
    version: '0.1.0',
    build: '20261230_2345',
    sprint: 'Sprint 001',
    directive: 'FD-P0-20261230-02',
    releasedAt: '2026-12-30 23:45 HKT',
    renderer: 'WebGL2',
    standardBrowserOnly: true,
    zeroLootBoxes: true,
    zeroP2W: true,
    zeroPii: true,
    marginalCogsUsd: '0.000000',
    changelog: Object.freeze([
      'v0.1.0 (20261230_2345, Sprint 001): Playable Vertical Slice — Post-apocalyptic dusk canyon switchback world, 4-wheel spring-damper physics & surface grip, relentless Fuel/Hull survival loop, AI Raider Escorts & Armored Convoy Truck combat, Driver Rank leveling, earned-only Common-to-Mythic gear drops, and Ultra-Realistic procedural WebGL2 PBR pipeline with adaptive software scaling.'
    ])
  });

  global.CanyonDriftVersion = CANYON_DRIFT_VERSION;
})(window);
