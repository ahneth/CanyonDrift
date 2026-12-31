/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/loot.js | Author: Priya Nair (18) & Aria Vance-Sato (14) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-03) — Driver Rank Leveling, Stat Upgrades & Earned-Only Rare Item Drops (Common -> Mythic, Zero Loot Boxes, Zero P2W, Zero PII) */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'canyondrift_v010_profile';

  const RARITIES = Object.freeze([
    { id: 'common', name: 'Common', color: '#cbd5e1', mult: 1.0, weight: 50 },
    { id: 'rare',   name: 'Rare',   color: '#38bdf8', mult: 1.25, weight: 28 },
    { id: 'epic',   name: 'Epic',   color: '#c084fc', mult: 1.55, weight: 14 },
    { id: 'relic',  name: 'Relic',  color: '#f59e0b', mult: 1.95, weight: 6.5 },
    { id: 'mythic', name: 'Mythic', color: '#fb7185', mult: 2.5,  weight: 1.5 }
  ]);

  const SLOTS = Object.freeze(['turbo', 'tires', 'suspension', 'cannon']);

  const SLOT_LABELS = Object.freeze({
    turbo: 'Turbo Core',
    tires: 'Tires',
    suspension: 'Suspension Kit',
    cannon: 'Pulse Cannon'
  });

  const ITEM_CATALOG = Object.freeze({
    turbo: [
      { baseName: 'Scavenged Impeller', stat: 'torque', bonus: 6, secondary: 'fuelEff', secBonus: 3 },
      { baseName: 'Dust-Vortex Charger', stat: 'torque', bonus: 9, secondary: 'fuelEff', secBonus: 5 },
      { baseName: 'Solar-Arc Afterburner', stat: 'torque', bonus: 13, secondary: 'fuelEff', secBonus: 7 }
    ],
    tires: [
      { baseName: 'Chevron Mud-Claws', stat: 'grip', bonus: 7, secondary: 'armor', secBonus: 3 },
      { baseName: 'Kevlar Canyon Treads', stat: 'grip', bonus: 11, secondary: 'armor', secBonus: 5 },
      { baseName: 'Silt-Biter Slicks', stat: 'grip', bonus: 14, secondary: 'torque', secBonus: 5 }
    ],
    suspension: [
      { baseName: 'Twin-Coil Dampers', stat: 'grip', bonus: 6, secondary: 'armor', secBonus: 6 },
      { baseName: 'Baja Long-Travel Kit', stat: 'grip', bonus: 10, secondary: 'armor', secBonus: 9 },
      { baseName: 'Titan Hydraulic Struts', stat: 'armor', bonus: 13, secondary: 'grip', secBonus: 8 }
    ],
    cannon: [
      { baseName: 'Scrap-Rail Repeater', stat: 'cannon', bonus: 7, secondary: 'torque', secBonus: 2 },
      { baseName: 'Helios Pulse Autocannon', stat: 'cannon', bonus: 11, secondary: 'fuelEff', secBonus: 4 },
      { baseName: 'Relic Arc-Lance', stat: 'cannon', bonus: 15, secondary: 'armor', secBonus: 5 }
    ]
  });

  const UPGRADE_KEYS = Object.freeze(['torque', 'grip', 'armor', 'fuelEff', 'cannon']);
  const UPGRADE_LABELS = Object.freeze({
    torque: 'Torque & Speed',
    grip: 'Suspension Grip',
    armor: 'Armor & Ram Mass',
    fuelEff: 'Fuel Efficiency',
    cannon: 'Pulse Cannon'
  });

  function xpForNextRank(rank) {
    return Math.round(100 * Math.pow(Math.max(1, rank), 1.35));
  }

  function createDefaultProfile() {
    const starterTurbo = {
      uid: 'starter_turbo',
      slot: 'turbo',
      name: 'Stock Scavenged Impeller',
      rarity: 'common',
      rarityName: 'Common',
      color: '#cbd5e1',
      bonuses: { torque: 4, fuelEff: 2 }
    };
    const starterTires = {
      uid: 'starter_tires',
      slot: 'tires',
      name: 'Stock Chevron Mud-Claws',
      rarity: 'common',
      rarityName: 'Common',
      color: '#cbd5e1',
      bonuses: { grip: 4, armor: 2 }
    };
    const starterSusp = {
      uid: 'starter_susp',
      slot: 'suspension',
      name: 'Stock Twin-Coil Dampers',
      rarity: 'common',
      rarityName: 'Common',
      color: '#cbd5e1',
      bonuses: { grip: 3, armor: 3 }
    };
    const starterCannon = {
      uid: 'starter_cannon',
      slot: 'cannon',
      name: 'Stock Scrap-Rail Repeater',
      rarity: 'common',
      rarityName: 'Common',
      color: '#cbd5e1',
      bonuses: { cannon: 5 }
    };

    return {
      version: '0.1.0',
      rank: 1,
      xp: 0,
      skillPoints: 1,
      scrap: 40,
      water: 0,
      totalWrecks: 0,
      bestSector: 1,
      runsCompleted: 0,
      upgrades: { torque: 0, grip: 0, armor: 0, fuelEff: 0, cannon: 0 },
      equipped: {
        turbo: starterTurbo,
        tires: starterTires,
        suspension: starterSusp,
        cannon: starterCannon
      },
      inventory: [starterTurbo, starterTires, starterSusp, starterCannon]
    };
  }

  function loadProfile() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return createDefaultProfile();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.upgrades || !parsed.equipped) {
        return createDefaultProfile();
      }
      const def = createDefaultProfile();
      return {
        version: '0.1.0',
        rank: Math.max(1, Number(parsed.rank) || 1),
        xp: Math.max(0, Number(parsed.xp) || 0),
        skillPoints: Math.max(0, Number(parsed.skillPoints) || 0),
        scrap: Math.max(0, Number(parsed.scrap) || 0),
        water: Math.max(0, Number(parsed.water) || 0),
        totalWrecks: Math.max(0, Number(parsed.totalWrecks) || 0),
        bestSector: Math.max(1, Number(parsed.bestSector) || 1),
        runsCompleted: Math.max(0, Number(parsed.runsCompleted) || 0),
        upgrades: Object.assign({}, def.upgrades, parsed.upgrades),
        equipped: Object.assign({}, def.equipped, parsed.equipped),
        inventory: Array.isArray(parsed.inventory) && parsed.inventory.length ? parsed.inventory.slice(0, 48) : def.inventory
      };
    } catch (_err) {
      return createDefaultProfile();
    }
  }

  function saveProfile(profile) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      }
    } catch (_err) {
      // Ignore storage quota errors gracefully
    }
  }

  function rollRarity(minRarityIndex, luckBonus) {
    const startIdx = Math.max(0, Math.min(RARITIES.length - 1, minRarityIndex || 0));
    const pool = RARITIES.slice(startIdx).map(function (r, idx) {
      const boost = idx > 0 ? (1 + (luckBonus || 0) * 0.25 * idx) : 1;
      return { r: r, w: r.weight * boost };
    });
    const total = pool.reduce(function (s, p) { return s + p.w; }, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].w;
      if (roll <= 0) return pool[i].r;
    }
    return pool[pool.length - 1].r;
  }

  function generateEarnedItem(options) {
    const opts = options || {};
    const slot = opts.slot && SLOTS.indexOf(opts.slot) >= 0
      ? opts.slot
      : SLOTS[Math.floor(Math.random() * SLOTS.length)];
    const rarity = rollRarity(opts.minRarityIndex || 0, opts.luckBonus || 0);
    const templates = ITEM_CATALOG[slot];
    const tpl = templates[Math.floor(Math.random() * templates.length)];
    const sectorScale = 1 + Math.max(0, (opts.sector || 1) - 1) * 0.12;
    const primaryVal = Math.max(2, Math.round(tpl.bonus * rarity.mult * sectorScale));
    const secondaryVal = Math.max(1, Math.round(tpl.secBonus * rarity.mult * sectorScale));
    const bonuses = {};
    bonuses[tpl.stat] = primaryVal;
    bonuses[tpl.secondary] = secondaryVal;

    const uid = 'item_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36);
    return {
      uid: uid,
      slot: slot,
      name: rarity.name + ' ' + tpl.baseName,
      rarity: rarity.id,
      rarityName: rarity.name,
      color: rarity.color,
      bonuses: bonuses
    };
  }

  function addItemToInventory(profile, item) {
    if (!item) return;
    profile.inventory.unshift(item);
    if (profile.inventory.length > 48) {
      // Keep equipped items and newest drops
      const eqIds = new Set(SLOTS.map(function (s) { return profile.equipped[s] && profile.equipped[s].uid; }));
      profile.inventory = profile.inventory.filter(function (it, idx) {
        return idx < 44 || eqIds.has(it.uid);
      });
    }
    saveProfile(profile);
  }

  function equipItem(profile, uid) {
    const found = profile.inventory.find(function (it) { return it.uid === uid; });
    if (!found) return null;
    profile.equipped[found.slot] = found;
    saveProfile(profile);
    return found;
  }

  function upgradeCost(level) {
    return 25 + level * 20;
  }

  function applyUpgrade(profile, key) {
    if (UPGRADE_KEYS.indexOf(key) < 0) return { ok: false, reason: 'Invalid stat' };
    const lvl = profile.upgrades[key] || 0;
    if (lvl >= 12) return { ok: false, reason: 'Max level reached' };
    if (profile.skillPoints > 0) {
      profile.skillPoints -= 1;
      profile.upgrades[key] = lvl + 1;
      saveProfile(profile);
      return { ok: true, usedSkillPoint: true, level: profile.upgrades[key] };
    }
    const cost = upgradeCost(lvl);
    if (profile.scrap < cost) return { ok: false, reason: 'Need ' + cost + ' Scrap' };
    profile.scrap -= cost;
    profile.upgrades[key] = lvl + 1;
    saveProfile(profile);
    return { ok: true, usedSkillPoint: false, cost: cost, level: profile.upgrades[key] };
  }

  function grantXp(profile, amount) {
    const add = Math.max(0, Math.round(amount || 0));
    profile.xp += add;
    let leveledUp = false;
    while (profile.xp >= xpForNextRank(profile.rank)) {
      profile.xp -= xpForNextRank(profile.rank);
      profile.rank += 1;
      profile.skillPoints += 1;
      leveledUp = true;
    }
    saveProfile(profile);
    return { leveledUp: leveledUp, rank: profile.rank, xp: profile.xp, nextXp: xpForNextRank(profile.rank) };
  }

  function computeRigStats(profile) {
    const totals = {
      torque: (profile.upgrades.torque || 0) * 6,
      grip: (profile.upgrades.grip || 0) * 6,
      armor: (profile.upgrades.armor || 0) * 6,
      fuelEff: (profile.upgrades.fuelEff || 0) * 6,
      cannon: (profile.upgrades.cannon || 0) * 6
    };

    SLOTS.forEach(function (slot) {
      const item = profile.equipped[slot];
      if (item && item.bonuses) {
        Object.keys(item.bonuses).forEach(function (k) {
          if (typeof totals[k] === 'number') {
            totals[k] += Number(item.bonuses[k]) || 0;
          }
        });
      }
    });

    const accentColor = (profile.equipped.turbo && profile.equipped.turbo.color) || '#38bdf8';
    const cannonColor = (profile.equipped.cannon && profile.equipped.cannon.color) || '#f59e0b';

    return {
      totals: totals,
      maxSpeed: 34 + totals.torque * 0.28,
      accelForce: 28 + totals.torque * 0.35,
      turboBoost: 1.48 + totals.torque * 0.005,
      gripMult: 1.0 + totals.grip * 0.011,
      suspensionStiffness: 1.0 + totals.grip * 0.008,
      maxHull: 100 + totals.armor * 2.5,
      ramMass: 1.0 + totals.armor * 0.016,
      fuelDrainRate: Math.max(1.25, 3.15 - totals.fuelEff * 0.028),
      maxFuel: 100 + totals.fuelEff * 1.1,
      cannonDamage: 24 + totals.cannon * 0.95,
      cannonCooldown: Math.max(0.14, 0.38 - totals.cannon * 0.003),
      accentColor: accentColor,
      cannonColor: cannonColor
    };
  }

  global.CanyonLoot = {
    RARITIES: RARITIES,
    SLOTS: SLOTS,
    SLOT_LABELS: SLOT_LABELS,
    UPGRADE_KEYS: UPGRADE_KEYS,
    UPGRADE_LABELS: UPGRADE_LABELS,
    xpForNextRank: xpForNextRank,
    upgradeCost: upgradeCost,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    generateEarnedItem: generateEarnedItem,
    addItemToInventory: addItemToInventory,
    equipItem: equipItem,
    applyUpgrade: applyUpgrade,
    grantXp: grantXp,
    computeRigStats: computeRigStats
  };
})(window);
