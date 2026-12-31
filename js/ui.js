/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/ui.js | Author: Elena Park (16) & Aria Vance-Sato (14) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-03, CD-001-04) — Minimal Corner HUD, 1-Tap Garage / Level-Up Modal & Safe-DOM Toast (Safe-DOM Only, 0 OWASP Sinks) */
(function (global) {
  'use strict';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createUI(callbacks) {
    const cb = callbacks || {};
    const fuelFill = document.getElementById('hudFuelFill');
    const fuelVal = document.getElementById('hudFuelVal');
    const hullFill = document.getElementById('hudHullFill');
    const hullVal = document.getElementById('hudHullVal');
    const speedVal = document.getElementById('hudSpeedVal');
    const surfaceBadge = document.getElementById('hudSurfaceBadge');
    const scrapVal = document.getElementById('hudScrapVal');
    const waterVal = document.getElementById('hudWaterVal');
    const rankVal = document.getElementById('hudRankVal');
    const xpVal = document.getElementById('hudXpVal');
    const sectorVal = document.getElementById('hudSectorVal');
    const toastEl = document.getElementById('cdToast');
    const blurOverlay = document.getElementById('cdMotionBlur');

    const garageModal = document.getElementById('modalGarage');
    const garageStatsBox = document.getElementById('garageStatsList');
    const garageEquipBox = document.getElementById('garageEquipList');
    const garageInvBox = document.getElementById('garageInventoryList');
    const garageHeaderMeta = document.getElementById('garageHeaderMeta');

    const gameOverModal = document.getElementById('modalGameOver');
    const gameOverTitle = document.getElementById('gameOverTitle');
    const gameOverReason = document.getElementById('gameOverReason');
    const gameOverSummary = document.getElementById('gameOverSummary');

    let toastTimer = null;
    let lastToastMsg = '';
    let dedupCount = 0;

    function showToast(message) {
      if (!toastEl || !message) return;
      if (toastEl.classList.contains('is-visible') && lastToastMsg === message) {
        dedupCount += 1;
        toastEl.setAttribute('data-dedup-count', String(dedupCount));
        toastEl.textContent = message + ' (x' + dedupCount + ')';
      } else {
        lastToastMsg = message;
        dedupCount = 1;
        toastEl.setAttribute('data-dedup-count', '1');
        toastEl.textContent = message;
      }
      toastEl.classList.add('is-visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove('is-visible');
      }, 2400);
    }

    function updateHUD(state) {
      const fuelPct = Math.max(0, Math.min(100, (state.fuel / Math.max(1, state.maxFuel)) * 100));
      const hullPct = Math.max(0, Math.min(100, (state.hull / Math.max(1, state.maxHull)) * 100));
      if (fuelFill) {
        fuelFill.style.width = fuelPct.toFixed(1) + '%';
        fuelFill.classList.toggle('is-critical', fuelPct < 22);
      }
      if (fuelVal) fuelVal.textContent = Math.round(fuelPct) + '%';
      if (hullFill) {
        hullFill.style.width = hullPct.toFixed(1) + '%';
        hullFill.classList.toggle('is-critical', hullPct < 28);
      }
      if (hullVal) hullVal.textContent = Math.round(hullPct) + '%';
      if (speedVal) speedVal.textContent = Math.round(state.speedKmh) + ' km/h';
      if (surfaceBadge) surfaceBadge.textContent = state.surfaceLabel;
      if (scrapVal) scrapVal.textContent = String(state.profile.scrap);
      if (waterVal) waterVal.textContent = String(state.profile.water);
      if (rankVal) rankVal.textContent = 'R' + state.profile.rank + (state.profile.skillPoints > 0 ? ' (+' + state.profile.skillPoints + ')' : '');
      if (xpVal) xpVal.textContent = state.profile.xp + '/' + state.nextXp + ' XP';
      if (sectorVal) sectorVal.textContent = state.sectorLabel;

      if (blurOverlay) {
        const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const blurAmt = reduced || !state.ultraRealism
          ? 0
          : Math.max(0, Math.min(1, (state.speedKmh - 80) / 90)) * (state.isTurbo ? 0.85 : 0.45);
        blurOverlay.style.opacity = blurAmt.toFixed(2);
      }
    }

    function renderGarage(profile, lootApi) {
      if (!garageModal) return;
      const stats = lootApi.computeRigStats(profile);
      if (garageHeaderMeta) {
        garageHeaderMeta.textContent = 'Rank ' + profile.rank + ' • Skill Pts: ' + profile.skillPoints + ' • Scrap: ' + profile.scrap + ' • Water: ' + profile.water;
      }

      if (garageStatsBox) {
        const frag = document.createDocumentFragment();
        lootApi.UPGRADE_KEYS.forEach(function (key) {
          const lvl = profile.upgrades[key] || 0;
          const cost = lootApi.upgradeCost(lvl);
          const row = el('div', 'garage-row');
          const info = el('div', 'garage-row-info');
          info.appendChild(el('strong', '', lootApi.UPGRADE_LABELS[key] + ' (Lv ' + lvl + '/12)'));
          info.appendChild(el('span', 'garage-sub', 'Total Score: ' + stats.totals[key]));
          const btn = el('button', 'cd-btn cd-btn-sm', profile.skillPoints > 0 ? 'Upgrade (1 SP)' : ('Upgrade (' + cost + ' Scrap)'));
          btn.type = 'button';
          btn.disabled = lvl >= 12 || (profile.skillPoints === 0 && profile.scrap < cost);
          btn.addEventListener('click', function () {
            if (cb.onUpgrade) cb.onUpgrade(key);
          });
          row.appendChild(info);
          row.appendChild(btn);
          frag.appendChild(row);
        });
        garageStatsBox.replaceChildren(frag);
      }

      if (garageEquipBox) {
        const frag = document.createDocumentFragment();
        lootApi.SLOTS.forEach(function (slot) {
          const item = profile.equipped[slot];
          const card = el('div', 'equip-card');
          card.style.borderLeftColor = (item && item.color) || '#cbd5e1';
          card.appendChild(el('span', 'equip-slot', lootApi.SLOT_LABELS[slot]));
          card.appendChild(el('strong', 'equip-name', item ? item.name : 'None'));
          const bStr = item && item.bonuses
            ? Object.keys(item.bonuses).map(function (k) { return '+' + item.bonuses[k] + ' ' + k.toUpperCase(); }).join(' • ')
            : '';
          card.appendChild(el('span', 'equip-stats', (item ? item.rarityName + ' • ' : '') + bStr));
          frag.appendChild(card);
        });
        garageEquipBox.replaceChildren(frag);
      }

      if (garageInvBox) {
        const frag = document.createDocumentFragment();
        const equippedUids = new Set(lootApi.SLOTS.map(function (s) { return profile.equipped[s] && profile.equipped[s].uid; }));
        profile.inventory.slice(0, 16).forEach(function (item) {
          const isEq = equippedUids.has(item.uid);
          const row = el('div', 'inv-row');
          row.style.borderLeftColor = item.color || '#cbd5e1';
          const info = el('div', 'garage-row-info');
          info.appendChild(el('strong', '', item.name));
          const bStr = item.bonuses
            ? Object.keys(item.bonuses).map(function (k) { return '+' + item.bonuses[k] + ' ' + k.toUpperCase(); }).join(' • ')
            : '';
          info.appendChild(el('span', 'garage-sub', lootApi.SLOT_LABELS[item.slot] + ' • ' + item.rarityName + ' • ' + bStr));
          const btn = el('button', 'cd-btn cd-btn-sm', isEq ? 'Installed' : 'Install');
          btn.type = 'button';
          btn.disabled = isEq;
          btn.addEventListener('click', function () {
            if (cb.onEquip) cb.onEquip(item.uid);
          });
          row.appendChild(info);
          row.appendChild(btn);
          frag.appendChild(row);
        });
        garageInvBox.replaceChildren(frag);
      }
    }

    function setGarageOpen(open, profile, lootApi) {
      if (!garageModal) return;
      if (open && profile && lootApi) {
        renderGarage(profile, lootApi);
      }
      garageModal.hidden = !open;
      garageModal.setAttribute('aria-hidden', open ? 'false' : 'true');
    }

    function showGameOver(summary) {
      if (!gameOverModal) return;
      if (gameOverTitle) gameOverTitle.textContent = summary.reason === 'fuel' ? 'TANK DRY — STRANDED' : 'RIG WRECKED';
      if (gameOverReason) {
        gameOverReason.textContent = summary.reason === 'fuel'
          ? 'Your fuel hit 0% in the canyon wasteland. Scavenge raiders and beacons faster.'
          : 'Hull integrity collapsed under canyon fire. Upgrade Armor & Suspension in the Garage.';
      }
      if (gameOverSummary) {
        const frag = document.createDocumentFragment();
        const items = [
          'Sector Reached: ' + summary.sectorLabel,
          'Raiders / Convoys Wrecked: ' + summary.wrecks,
          'Scrap Scavenged: +' + summary.scrapEarned,
          'XP Gained: +' + summary.xpEarned,
          'Relic Drops Earned: ' + summary.dropsEarned
        ];
        items.forEach(function (txt) {
          frag.appendChild(el('li', '', txt));
        });
        gameOverSummary.replaceChildren(frag);
      }
      gameOverModal.hidden = false;
      gameOverModal.setAttribute('aria-hidden', 'false');
    }

    function hideGameOver() {
      if (!gameOverModal) return;
      gameOverModal.hidden = true;
      gameOverModal.setAttribute('aria-hidden', 'true');
    }

    return {
      showToast: showToast,
      updateHUD: updateHUD,
      renderGarage: renderGarage,
      setGarageOpen: setGarageOpen,
      showGameOver: showGameOver,
      hideGameOver: hideGameOver
    };
  }

  global.CanyonUI = {
    createUI: createUI
  };
})(window);
