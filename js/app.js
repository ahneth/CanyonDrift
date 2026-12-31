/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/app.js | Author: Kai Lindqvist (17), Victor Lin (03) & Priya Nair (18) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-01..04) — Main WebGL2 Loop, Survival Combat, Input Controller & Adaptive Software-Renderer Pacing */
(function (global) {
  'use strict';

  function boot() {
    const THREE = global.THREE;
    const Realism = global.CanyonRealism;
    const Physics = global.CanyonPhysics;
    const WorldApi = global.CanyonWorld;
    const Loot = global.CanyonLoot;
    const AudioApi = global.CanyonAudio;
    const UIApi = global.CanyonUI;
    const canvas = document.getElementById('canyonCanvas');
    if (!THREE || !Realism || !Physics || !WorldApi || !Loot || !AudioApi || !UIApi || !canvas) {
      return;
    }

    // Pure WebGL2 Renderer (hasWebGL2=true, has2d=false)
    const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      context: gl || undefined,
      antialias: true,
      powerPreference: 'high-performance'
    });
    const profileGpu = Realism.detectRendererProfile(renderer);
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, profileGpu.isSoftware ? 1.0 : 2.0));
    renderer.setSize(global.innerWidth, global.innerHeight, false);
    if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (THREE.ACESFilmicToneMapping) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, global.innerWidth / Math.max(1, global.innerHeight), 0.25, 680);

    // Dusk Sunset Lighting Rig + Procedural HDRI PMREM Sky
    const skyRig = Realism.createSunsetSkyAndPMREM(THREE, renderer, scene, profileGpu);
    const hemiLight = new THREE.HemisphereLight(0xf6a97a, 0x3b241d, 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffb878, 2.35);
    sunLight.position.set(-95, 52, -110);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = profileGpu.shadowMapSize;
    sunLight.shadow.mapSize.height = profileGpu.shadowMapSize;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 340;
    const dShadow = 88;
    sunLight.shadow.camera.left = -dShadow;
    sunLight.shadow.camera.right = dShadow;
    sunLight.shadow.camera.top = dShadow;
    sunLight.shadow.camera.bottom = -dShadow;
    sunLight.shadow.bias = -0.0006;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // World, Particles, Profile & Audio
    const world = WorldApi.createCanyonWorld(THREE, scene, Realism, profileGpu);
    const particles = Realism.createParticleSystem(THREE, scene, profileGpu.particleCap);
    const audio = AudioApi.createAudioEngine();
    const playerProfile = Loot.loadProfile();
    let rigStats = Loot.computeRigStats(playerProfile);

    // Game State
    const phys = Physics.createVehiclePhysics();
    const state = {
      running: true,
      paused: false,
      gameOver: false,
      ultraRealism: true,
      fuel: rigStats.maxFuel,
      hull: rigStats.maxHull,
      cannonCooldown: 0,
      lowFuelBeepTimer: 0,
      runWrecks: 0,
      runScrap: 0,
      runXp: 0,
      runDrops: 0,
      sectorIndex: 0,
      sectorLabel: WorldApi.SECTOR_NAMES[0],
      surfaceLabel: 'DRY GRAVEL',
      elapsedSec: 0,
      frameCount: 0
    };

    // Pulse Cannon Projectiles
    const projectiles = [];
    const projGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const projMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // Input State
    const input = {
      up: false,
      down: false,
      left: false,
      right: false,
      drift: false,
      turbo: false,
      fire: false,
      hasFuel: true
    };

    function flushInputs() {
      input.up = false;
      input.down = false;
      input.left = false;
      input.right = false;
      input.drift = false;
      input.turbo = false;
      input.fire = false;
    }

    function syncRigVisuals() {
      rigStats = Loot.computeRigStats(playerProfile);
      world.playerRig.accentMat.color.set(rigStats.accentColor);
      world.playerRig.accentMat.emissive.set(rigStats.accentColor);
      world.playerRig.rimMat.color.set(rigStats.accentColor);
      world.playerRig.cannonMat.color.set(rigStats.cannonColor);
      world.playerRig.cannonMat.emissive.set(rigStats.cannonColor);
    }

    function resetRun() {
      syncRigVisuals();
      const p0 = world.curve.getPointAt(0);
      const t0 = world.curve.getTangentAt(0).normalize();
      phys.x = p0.x;
      phys.z = p0.z;
      phys.vx = 0;
      phys.vz = 0;
      phys.yaw = Math.atan2(t0.x, t0.z);
      phys.yawRate = 0;
      phys.speed = 0;
      phys.forwardSpeed = 0;
      phys.lateralSpeed = 0;
      phys.pitch = 0;
      phys.roll = 0;
      phys.heave = 0;

      state.fuel = rigStats.maxFuel;
      state.hull = rigStats.maxHull;
      state.gameOver = false;
      state.paused = false;
      state.runWrecks = 0;
      state.runScrap = 0;
      state.runXp = 0;
      state.runDrops = 0;
      state.sectorIndex = 0;
      state.sectorLabel = WorldApi.SECTOR_NAMES[0];
      ui.hideGameOver();
      ui.setGarageOpen(false);
    }

    const ui = UIApi.createUI({
      onUpgrade: function (key) {
        const res = Loot.applyUpgrade(playerProfile, key);
        if (res.ok) {
          syncRigVisuals();
          state.fuel = Math.min(rigStats.maxFuel, state.fuel + 8);
          state.hull = Math.min(rigStats.maxHull, state.hull + 10);
          ui.renderGarage(playerProfile, Loot);
          ui.showToast('Upgraded ' + Loot.UPGRADE_LABELS[key] + ' to Lv ' + res.level);
        } else {
          ui.showToast(res.reason);
        }
      },
      onEquip: function (uid) {
        const eq = Loot.equipItem(playerProfile, uid);
        if (eq) {
          syncRigVisuals();
          ui.renderGarage(playerProfile, Loot);
          ui.showToast('Installed ' + eq.name);
        }
      }
    });

    resetRun();

    // Button Controls
    const btnGarage = document.getElementById('btnGarage');
    const btnCloseGarage = document.getElementById('btnCloseGarage');
    const btnUltra = document.getElementById('btnUltraRealism');
    const btnAudio = document.getElementById('btnAudioMute');
    const btnRestart = document.getElementById('btnRestartRun');
    const btnGameOverGarage = document.getElementById('btnGameOverGarage');

    if (btnGarage) {
      btnGarage.addEventListener('click', function () {
        state.paused = !state.paused;
        ui.setGarageOpen(state.paused, playerProfile, Loot);
        if (state.paused) flushInputs();
      });
    }
    if (btnCloseGarage) {
      btnCloseGarage.addEventListener('click', function () {
        state.paused = false;
        ui.setGarageOpen(false);
      });
    }
    if (btnUltra) {
      btnUltra.addEventListener('click', function () {
        state.ultraRealism = !state.ultraRealism;
        btnUltra.setAttribute('aria-pressed', state.ultraRealism ? 'true' : 'false');
        btnUltra.setAttribute('aria-label', state.ultraRealism ? 'Disable ultra realistic graphics' : 'Enable ultra realistic graphics');
        world.playerRig.headlights.group.visible = state.ultraRealism;
        ui.showToast(state.ultraRealism ? 'Ultra Realism ON' : 'Performance Mode ON');
      });
    }
    if (btnAudio) {
      btnAudio.addEventListener('click', function () {
        const nextMuted = !audio.isMuted();
        audio.setMuted(nextMuted);
        btnAudio.setAttribute('aria-pressed', nextMuted ? 'true' : 'false');
        btnAudio.setAttribute('aria-label', nextMuted ? 'Unmute sound' : 'Mute sound');
        btnAudio.textContent = nextMuted ? 'Audio: Off' : 'Audio: On';
        ui.showToast(nextMuted ? 'Sound muted' : 'Sound on');
      });
    }
    if (btnRestart) {
      btnRestart.addEventListener('click', function () {
        resetRun();
        ui.showToast('New Relic Run Launched');
      });
    }
    if (btnGameOverGarage) {
      btnGameOverGarage.addEventListener('click', function () {
        ui.hideGameOver();
        state.paused = true;
        ui.setGarageOpen(true, playerProfile, Loot);
      });
    }

    // Keyboard Input (WASD / Arrows / Space Drift / Shift Turbo / F Fire / G Garage)
    const keyMap = {
      KeyW: 'up', ArrowUp: 'up',
      KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      Space: 'drift',
      ShiftLeft: 'turbo', ShiftRight: 'turbo',
      KeyF: 'fire'
    };

    global.addEventListener('keydown', function (ev) {
      if (ev.code === 'KeyG' && !state.gameOver) {
        state.paused = !state.paused;
        ui.setGarageOpen(state.paused, playerProfile, Loot);
        if (state.paused) flushInputs();
        return;
      }
      if (ev.code === 'Escape' && state.paused) {
        state.paused = false;
        ui.setGarageOpen(false);
        return;
      }
      const mapped = keyMap[ev.code];
      if (mapped) {
        if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
        input[mapped] = true;
      }
    });

    global.addEventListener('keyup', function (ev) {
      const mapped = keyMap[ev.code];
      if (mapped) input[mapped] = false;
    });

    global.addEventListener('blur', flushInputs);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushInputs();
    });

    // Mobile Touch Controls (>=44x44px hit targets)
    function bindHoldButton(id, field) {
      const btn = document.getElementById(id);
      if (!btn) return;
      const onDown = function (ev) { ev.preventDefault(); input[field] = true; btn.classList.add('is-active'); };
      const onUp = function (ev) { ev.preventDefault(); input[field] = false; btn.classList.remove('is-active'); };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointerleave', onUp);
      btn.addEventListener('pointercancel', onUp);
    }
    bindHoldButton('btnTouchLeft', 'left');
    bindHoldButton('btnTouchRight', 'right');
    bindHoldButton('btnTouchGas', 'up');
    bindHoldButton('btnTouchBrake', 'down');
    bindHoldButton('btnTouchDrift', 'drift');
    bindHoldButton('btnTouchTurbo', 'turbo');
    bindHoldButton('btnTouchFire', 'fire');

    // Pulse Cannon Fire
    function firePulseCannon() {
      if (state.cannonCooldown > 0 || state.paused || state.gameOver) return;
      state.cannonCooldown = rigStats.cannonCooldown;
      const fwdX = Math.sin(phys.yaw);
      const fwdZ = Math.cos(phys.yaw);
      const mesh = new THREE.Mesh(projGeo, projMat);
      mesh.position.set(phys.x + fwdX * 2.4, 1.85, phys.z + fwdZ * 2.4);
      scene.add(mesh);
      projectiles.push({
        mesh: mesh,
        x: mesh.position.x,
        y: 1.85,
        z: mesh.position.z,
        vx: fwdX * (82 + phys.speed),
        vz: fwdZ * (82 + phys.speed),
        life: 1.35,
        damage: rigStats.cannonDamage
      });
      audio.playCannon();
      particles.burst(mesh.position.x, 1.85, mesh.position.z, 'spark', 4);
    }

    function shatterEnemy(enemy) {
      enemy.alive = false;
      enemy.mesh.visible = false;
      enemy.respawnTimer = enemy.kind === 'convoy' ? 28 : 16;
      particles.burst(enemy.x, 1.4, enemy.z, 'spark', 18);
      particles.burst(enemy.x, 1.6, enemy.z, 'debris', 16);
      audio.playImpact(true);

      const isConvoy = enemy.kind === 'convoy';
      const scrapGain = isConvoy ? 55 : 22;
      const waterGain = isConvoy ? 14 : 5;
      const xpGain = isConvoy ? 85 : 35;

      playerProfile.scrap += scrapGain;
      playerProfile.water += waterGain;
      playerProfile.totalWrecks += 1;
      state.runWrecks += 1;
      state.runScrap += scrapGain;
      state.runXp += xpGain;
      const lvRes = Loot.grantXp(playerProfile, xpGain);

      // Spawn collectible Fuel Cell + Relic Loot Crate from wreckage
      world.spawnPickup(enemy.x + 1.4, enemy.z + 1.0, 'fuel', { respawnable: false });
      if (isConvoy || Math.random() < 0.65) {
        world.spawnPickup(enemy.x - 1.4, enemy.z - 1.0, 'relic', {
          respawnable: false,
          minRarityIndex: isConvoy ? 2 : 0
        });
      }

      if (lvRes.leveledUp) {
        ui.showToast('RANK UP! Driver Rank ' + lvRes.rank + ' (+1 Skill Pt)');
      } else {
        ui.showToast((isConvoy ? 'CONVOY SHATTERED! +' : 'RAIDER WRECKED! +') + scrapGain + ' Scrap');
      }
    }

    function triggerGameOver(reason) {
      if (state.gameOver) return;
      state.gameOver = true;
      flushInputs();
      playerProfile.runsCompleted += 1;
      if (state.sectorIndex + 1 > playerProfile.bestSector) {
        playerProfile.bestSector = state.sectorIndex + 1;
      }
      Loot.saveProfile(playerProfile);
      ui.showGameOver({
        reason: reason,
        sectorLabel: state.sectorLabel,
        wrecks: state.runWrecks,
        scrapEarned: state.runScrap,
        xpEarned: state.runXp,
        dropsEarned: state.runDrops
      });
    }

    function stepSimulation(dt) {
      state.elapsedSec += dt;
      state.frameCount += 1;
      if (state.cannonCooldown > 0) state.cannonCooldown = Math.max(0, state.cannonCooldown - dt);

      const trackInfo = world.getNearestTrackInfo(phys.x, phys.z);
      state.sectorIndex = trackInfo.sectorIndex;
      state.sectorLabel = trackInfo.sectorName;

      // Soft canyon wall containment if player leaves road shoulder too far
      const maxCorridor = world.roadHalfWidth + 5.5;
      if (trackInfo.distFromCenter > maxCorridor) {
        const pushX = (trackInfo.point.x - phys.x) / Math.max(0.001, trackInfo.distFromCenter);
        const pushZ = (trackInfo.point.z - phys.z) / Math.max(0.001, trackInfo.distFromCenter);
        phys.x = trackInfo.point.x - pushX * maxCorridor;
        phys.z = trackInfo.point.z - pushZ * maxCorridor;
        phys.vx = phys.vx * 0.6 + pushX * 5.0;
        phys.vz = phys.vz * 0.6 + pushZ * 5.0;
        state.hull = Math.max(0, state.hull - 3.5);
        particles.burst(phys.x, 0.9, phys.z, 'spark', 6);
        audio.playImpact(false);
      }

      input.hasFuel = state.fuel > 0.1;
      const bumpWave = Math.sin(phys.x * 0.45 + phys.z * 0.35);
      const surf = Physics.stepVehicle(phys, input, rigStats, trackInfo.surface, bumpWave, dt);
      state.surfaceLabel = surf.label;

      // Constant relentless Fuel drain (accelerated when using Turbo)
      const drainMult = phys.isTurbo ? 1.85 : (input.up ? 1.0 : 0.62);
      state.fuel = Math.max(0, state.fuel - rigStats.fuelDrainRate * drainMult * dt);
      if (state.fuel <= 0) {
        triggerGameOver('fuel');
        return;
      }
      if (state.fuel < 22) {
        state.lowFuelBeepTimer -= dt;
        if (state.lowFuelBeepTimer <= 0) {
          state.lowFuelBeepTimer = 1.6;
          audio.playLowFuel();
        }
      }

      // Pulse Cannon Fire
      if (input.fire) firePulseCannon();

      // Update Player 3D Rig & 4-Wheel Spring-Damper Visuals
      world.playerRig.root.position.set(phys.x, 0.02, phys.z);
      world.playerRig.root.rotation.y = phys.yaw;
      world.playerRig.chassisGroup.position.y = phys.heave;
      world.playerRig.chassisGroup.rotation.x = phys.pitch;
      world.playerRig.chassisGroup.rotation.z = phys.roll;

      for (let w = 0; w < 4; w++) {
        const wh = world.playerRig.wheels[w];
        wh.pivot.position.y = wh.baseY + phys.wheelCompression[w] * 0.55;
        if (w < 2) wh.pivot.rotation.y = phys.steerAngle;
        wh.spinMesh.rotation.x = phys.wheelSpin;
      }

      // Rear-tire dust / mud / water particles
      if (phys.speed > 5 && state.frameCount % (profileGpu.isSoftware ? 4 : 2) === 0) {
        const backX = phys.x - Math.sin(phys.yaw) * 1.9;
        const backZ = phys.z - Math.cos(phys.yaw) * 1.9;
        particles.burst(backX, 0.35, backZ, surf.particle, phys.isDrifting ? 3 : 1);
      }

      // Update Destructible Wooden Barricades
      for (let b = 0; b < world.barricades.length; b++) {
        const bar = world.barricades[b];
        if (!bar.intact) {
          bar.respawnTimer -= dt;
          if (bar.respawnTimer <= 0) {
            bar.intact = true;
            bar.mesh.visible = true;
          }
          continue;
        }
        const dx = bar.x - phys.x;
        const dz = bar.z - phys.z;
        if (dx * dx + dz * dz < 8.5) {
          bar.intact = false;
          bar.mesh.visible = false;
          bar.respawnTimer = 22;
          particles.burst(bar.x, 1.0, bar.z, 'debris', 14);
          audio.playImpact(false);
          playerProfile.scrap += 6;
          state.runScrap += 6;
          state.runXp += 8;
          Loot.grantXp(playerProfile, 8);
          state.hull = Math.max(0, state.hull - Math.max(1.5, 4.5 / rigStats.ramMass));
          ui.showToast('Barricade Smashed! +6 Scrap');
        }
      }

      // Update AI Raider Escorts & Armored Convoy Truck
      for (let e = 0; e < world.enemies.length; e++) {
        const en = world.enemies[e];
        if (!en.alive) {
          en.respawnTimer -= dt;
          if (en.respawnTimer <= 0) {
            en.alive = true;
            en.hp = en.maxHp;
            en.mesh.visible = true;
          }
          continue;
        }
        en.t = (en.t + (en.cruiseSpeed / 940) * dt) % 1;
        const tp = world.curve.getPointAt(en.t);
        const tt = world.curve.getTangentAt(en.t).normalize();
        const targetX = tp.x - tt.z * en.laneOffset;
        const targetZ = tp.z + tt.x * en.laneOffset;

        // Blend knockback velocity back toward patrol lane
        en.vx *= Math.pow(0.9, dt * 60);
        en.vz *= Math.pow(0.9, dt * 60);
        en.x += (targetX - en.x) * Math.min(1, dt * 3.5) + en.vx * dt;
        en.z += (targetZ - en.z) * Math.min(1, dt * 3.5) + en.vz * dt;
        en.yaw = Math.atan2(tt.x, tt.z);
        en.mesh.position.set(en.x, 0.02, en.z);
        en.mesh.rotation.y = en.yaw;

        // Physical Ramming Collision with Player
        const dx = en.x - phys.x;
        const dz = en.z - phys.z;
        const minDist = en.radius + 2.05;
        if (dx * dx + dz * dz < minDist * minDist) {
          const hit = Physics.resolveRamCollision(phys, rigStats.ramMass, en, en.mass);
          en.hp -= hit.damageToTarget;
          state.hull = Math.max(0, state.hull - hit.damageToPlayer);
          particles.burst(hit.contactX, 1.1, hit.contactZ, 'spark', 12);
          audio.playImpact(true);
          if (en.hp <= 0) {
            shatterEnemy(en);
          } else {
            ui.showToast('RAM HIT! ' + en.name + ' (' + Math.max(0, Math.round(en.hp)) + ' HP)');
          }
          if (state.hull <= 0) {
            triggerGameOver('hull');
            return;
          }
        }
      }

      // Update Pulse Cannon Projectiles
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const pr = projectiles[i];
        pr.life -= dt;
        pr.x += pr.vx * dt;
        pr.z += pr.vz * dt;
        pr.mesh.position.set(pr.x, pr.y, pr.z);
        let hitSomething = false;

        for (let e = 0; e < world.enemies.length; e++) {
          const en = world.enemies[e];
          if (!en.alive) continue;
          const dx = en.x - pr.x;
          const dz = en.z - pr.z;
          if (dx * dx + dz * dz < (en.radius + 1.1) * (en.radius + 1.1)) {
            en.hp -= pr.damage;
            particles.burst(pr.x, pr.y, pr.z, 'spark', 8);
            audio.playImpact(false);
            hitSomething = true;
            if (en.hp <= 0) shatterEnemy(en);
            break;
          }
        }

        if (hitSomething || pr.life <= 0) {
          scene.remove(pr.mesh);
          projectiles.splice(i, 1);
        }
      }

      // Update Pickups (Glowing Fuel Cells & Relic Loot Crates)
      for (let p = world.pickups.length - 1; p >= 0; p--) {
        const pk = world.pickups[p];
        if (!pk.active) {
          if (pk.respawnable) {
            pk.respawnTimer -= dt;
            if (pk.respawnTimer <= 0) {
              pk.active = true;
              pk.mesh.visible = true;
            }
          }
          continue;
        }
        pk.box.rotation.y += dt * 1.9;
        pk.box.position.y = 0.72 + Math.sin(state.elapsedSec * 3.2 + p) * 0.16;

        const dx = pk.x - phys.x;
        const dz = pk.z - phys.z;
        if (dx * dx + dz * dz < 11.5) {
          pk.active = false;
          pk.mesh.visible = false;
          if (pk.respawnable) pk.respawnTimer = 24;
          else {
            scene.remove(pk.mesh);
            world.pickups.splice(p, 1);
          }

          if (pk.type === 'fuel') {
            state.fuel = Math.min(rigStats.maxFuel, state.fuel + 34);
            state.hull = Math.min(rigStats.maxHull, state.hull + 8);
            playerProfile.scrap += 8;
            state.runScrap += 8;
            state.runXp += 12;
            Loot.grantXp(playerProfile, 12);
            audio.playPickup(false);
            ui.showToast('+34% Fuel Cell & +8 Scrap');
          } else {
            const drop = Loot.generateEarnedItem({
              minRarityIndex: pk.minRarityIndex || 0,
              sector: state.sectorIndex + 1,
              luckBonus: playerProfile.rank * 0.08
            });
            Loot.addItemToInventory(playerProfile, drop);
            state.runDrops += 1;
            state.runXp += 25;
            Loot.grantXp(playerProfile, 25);
            audio.playPickup(true);
            ui.showToast('LOOT: ' + drop.name + ' (' + drop.rarityName + ')');
          }
        }
      }

      // Third-person chase camera with smooth lag & speed FOV kick
      const camDist = phys.isTurbo ? 11.8 : 10.4;
      const camHeight = 4.35;
      const targetCamX = phys.x - Math.sin(phys.yaw) * camDist;
      const targetCamZ = phys.z - Math.cos(phys.yaw) * camDist;
      camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 6.5);
      camera.position.y += (camHeight - camera.position.y) * Math.min(1, dt * 6.5);
      camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 6.5);
      camera.lookAt(
        phys.x + Math.sin(phys.yaw) * 7.5,
        1.45,
        phys.z + Math.cos(phys.yaw) * 7.5
      );
      const targetFov = 62 + Math.min(14, (phys.speed / 35) * 9) + (phys.isTurbo ? 6 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }

      // Keep sun shadow frustum centered on player rig
      sunLight.position.set(phys.x - 75, 52, phys.z - 85);
      sunLight.target.position.set(phys.x, 0, phys.z);
      skyRig.skyDome.position.set(phys.x, 0, phys.z);

      particles.update(dt);
      audio.updateEngine(phys.speed / Math.max(1, rigStats.maxSpeed), phys.isTurbo, phys.isDrifting);
    }

    function renderFrame() {
      world.creekReflection.update(renderer, scene, camera, 0.075, world.waterMeshes, state.ultraRealism, state.elapsedSec);
      renderer.render(scene, camera);
      ui.updateHUD({
        fuel: state.fuel,
        maxFuel: rigStats.maxFuel,
        hull: state.hull,
        maxHull: rigStats.maxHull,
        speedKmh: phys.speed * 3.6,
        surfaceLabel: state.surfaceLabel,
        profile: playerProfile,
        nextXp: Loot.xpForNextRank(playerProfile.rank),
        sectorLabel: state.sectorLabel,
        ultraRealism: state.ultraRealism,
        isTurbo: phys.isTurbo
      });
    }

    // Main loop with software-renderer pacing so headless Chromium never starves IPC/screenshots
    let lastTs = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      if (!state.paused && !state.gameOver) {
        stepSimulation(dt);
      }
      renderFrame();

      if (profileGpu.isSoftware) {
        setTimeout(function () {
          tick(performance.now());
        }, 60);
      } else {
        global.requestAnimationFrame(tick);
      }
    }

    // Initial synchronous render before loop start
    stepSimulation(0.016);
    renderFrame();
    if (profileGpu.isSoftware) {
      setTimeout(function () { tick(performance.now()); }, 60);
    } else {
      global.requestAnimationFrame(tick);
    }

    global.addEventListener('resize', function () {
      const w = global.innerWidth;
      const h = Math.max(1, global.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });

    // Deterministic QA Inspection Hook (Zero PII)
    global.CanyonDriftDebug = {
      getSnapshot: function () {
        const ctx = renderer.getContext();
        return {
          version: global.CanyonDriftVersion.version,
          build: global.CanyonDriftVersion.build,
          hasWebGL2: Boolean(ctx && typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext),
          has2d: false,
          isSoftware: profileGpu.isSoftware,
          renderer: profileGpu.renderer,
          ultraRealism: state.ultraRealism,
          fuel: Number(state.fuel.toFixed(2)),
          hull: Number(state.hull.toFixed(2)),
          speedKmh: Number((phys.speed * 3.6).toFixed(1)),
          surface: phys.surface,
          sector: state.sectorLabel,
          rank: playerProfile.rank,
          scrap: playerProfile.scrap,
          inventoryCount: playerProfile.inventory.length,
          enemyCount: world.enemies.length,
          frameCount: state.frameCount
        };
      },
      fireTestCannon: firePulseCannon,
      triggerTestDrop: function () {
        const drop = Loot.generateEarnedItem({ minRarityIndex: 1, sector: state.sectorIndex + 1 });
        Loot.addItemToInventory(playerProfile, drop);
        ui.showToast('LOOT: ' + drop.name + ' (' + drop.rarityName + ')');
        return drop;
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
