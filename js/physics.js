/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/physics.js | Author: Victor Lin (03) & Kai Lindqvist (17) | Sprint: APPROVED_SPRINT_20261230_001 (CD-001-02) — 4-Wheel Spring-Damper Suspension, Weight Transfer, Surface Friction & Rigid-Body Ramming Impulse */
(function (global) {
  'use strict';

  const SURFACE_PROPS = Object.freeze({
    gravel: { label: 'DRY GRAVEL', grip: 1.00, drag: 0.985, bumpAmp: 0.08, particle: 'dust' },
    mud:    { label: 'DAMP MUD',   grip: 0.68, drag: 0.968, bumpAmp: 0.14, particle: 'mud' },
    creek:  { label: 'SHALLOW CREEK', grip: 0.78, drag: 0.972, bumpAmp: 0.05, particle: 'water' }
  });

  function createVehiclePhysics() {
    return {
      x: 0,
      y: 0.65,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      yawRate: 0,
      speed: 0,
      forwardSpeed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      pitch: 0,
      roll: 0,
      pitchVel: 0,
      rollVel: 0,
      heave: 0,
      heaveVel: 0,
      wheelCompression: [0, 0, 0, 0], // FL, FR, RL, RR
      wheelSpin: 0,
      surface: 'gravel',
      isDrifting: false,
      isTurbo: false,
      lastAccel: 0,
      lastLatAccel: 0
    };
  }

  function stepVehicle(phys, input, stats, surfaceKey, terrainBump, dt) {
    const surf = SURFACE_PROPS[surfaceKey] || SURFACE_PROPS.gravel;
    phys.surface = surfaceKey in SURFACE_PROPS ? surfaceKey : 'gravel';

    const fwdX = Math.sin(phys.yaw);
    const fwdZ = Math.cos(phys.yaw);
    const rightX = Math.cos(phys.yaw);
    const rightZ = -Math.sin(phys.yaw);

    const prevFwd = phys.forwardSpeed;
    const prevLat = phys.lateralSpeed;

    let fwdVel = phys.vx * fwdX + phys.vz * fwdZ;
    let latVel = phys.vx * rightX + phys.vz * rightZ;

    const throttle = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const driftHeld = Boolean(input.drift);
    const turboActive = Boolean(input.turbo) && throttle > 0 && input.hasFuel;
    phys.isTurbo = turboActive;

    // Smooth steering angle
    const targetSteer = steerInput * (driftHeld ? 0.52 : 0.42);
    phys.steerAngle += (targetSteer - phys.steerAngle) * Math.min(1, dt * 11);

    // Engine thrust & braking
    const boostMult = turboActive ? stats.turboBoost : 1.0;
    const maxSpd = stats.maxSpeed * (turboActive ? 1.32 : 1.0) * (phys.surface === 'mud' ? 0.84 : 1.0);
    let driveForce = 0;
    if (throttle > 0) {
      driveForce = stats.accelForce * boostMult * (1 - Math.max(0, fwdVel) / (maxSpd * 1.15));
    } else if (throttle < 0) {
      driveForce = fwdVel > 1.5 ? -stats.accelForce * 1.55 : -stats.accelForce * 0.62;
    }

    fwdVel += driveForce * dt;

    // Rolling resistance & aerodynamic drag
    const dragFactor = Math.pow(surf.drag, dt * 60);
    fwdVel *= dragFactor;
    if (Math.abs(fwdVel) < 0.08 && throttle === 0) fwdVel = 0;
    fwdVel = Math.max(-14, Math.min(maxSpd * 1.12, fwdVel));

    // Steering & drift angular dynamics
    const speedFactor = Math.min(1, Math.abs(fwdVel) / 7.5);
    const dirSign = fwdVel >= -0.2 ? 1 : -1;
    const turnAuthority = (driftHeld ? 2.65 : 2.15) * surf.grip * stats.gripMult;
    const targetYawRate = phys.steerAngle * turnAuthority * speedFactor * dirSign;
    phys.yawRate += (targetYawRate - phys.yawRate) * Math.min(1, dt * 10);
    phys.yaw += phys.yawRate * dt;

    // Surface-dependent lateral tire friction (drifting lowers lateral grip)
    const latGrip = (driftHeld ? 2.6 : 7.8) * surf.grip * stats.gripMult;
    latVel += -latVel * Math.min(1, latGrip * dt);

    // Drift kick-out for tactile tail slide
    if (driftHeld && Math.abs(fwdVel) > 10 && Math.abs(steerInput) > 0.1) {
      latVel -= steerInput * 5.2 * dt;
    }
    phys.isDrifting = Math.abs(latVel) > 3.6 && Math.abs(fwdVel) > 8;

    // Reconstruct world velocity
    const nFwdX = Math.sin(phys.yaw);
    const nFwdZ = Math.cos(phys.yaw);
    const nRightX = Math.cos(phys.yaw);
    const nRightZ = -Math.sin(phys.yaw);

    phys.vx = nFwdX * fwdVel + nRightX * latVel;
    phys.vz = nFwdZ * fwdVel + nRightZ * latVel;
    phys.x += phys.vx * dt;
    phys.z += phys.vz * dt;

    phys.forwardSpeed = fwdVel;
    phys.lateralSpeed = latVel;
    phys.speed = Math.sqrt(phys.vx * phys.vx + phys.vz * phys.vz);
    phys.wheelSpin += fwdVel * dt * 1.65;

    // Longitudinal & lateral weight transfer -> 4-wheel spring-damper pitch & roll
    const lonAccel = (fwdVel - prevFwd) / Math.max(0.008, dt);
    const latAccel = (latVel - prevLat) / Math.max(0.008, dt) + phys.yawRate * fwdVel;
    phys.lastAccel = lonAccel;
    phys.lastLatAccel = latAccel;

    const kSpring = 42 * stats.suspensionStiffness;
    const kDamp = 8.4;

    // Weight shifts back on acceleration (nose pitches up), forward on braking (nose dives)
    const targetPitch = Math.max(-0.14, Math.min(0.14, -lonAccel * 0.0038 + (turboActive ? -0.045 : 0)));
    const targetRoll = Math.max(-0.18, Math.min(0.18, latAccel * 0.0046));
    const bumpTarget = (terrainBump || 0) * surf.bumpAmp * Math.min(1, phys.speed / 12);

    phys.pitchVel += ((targetPitch - phys.pitch) * kSpring - phys.pitchVel * kDamp) * dt;
    phys.pitch += phys.pitchVel * dt;

    phys.rollVel += ((targetRoll - phys.roll) * kSpring - phys.rollVel * kDamp) * dt;
    phys.roll += phys.rollVel * dt;

    phys.heaveVel += ((bumpTarget - phys.heave) * (kSpring * 1.15) - phys.heaveVel * (kDamp * 0.95)) * dt;
    phys.heave += phys.heaveVel * dt;

    // Individual 4-wheel suspension compression (FL, FR, RL, RR)
    const cFL = Math.max(-0.22, Math.min(0.24, phys.heave + phys.pitch * 1.3 - phys.roll * 1.1));
    const cFR = Math.max(-0.22, Math.min(0.24, phys.heave + phys.pitch * 1.3 + phys.roll * 1.1));
    const cRL = Math.max(-0.22, Math.min(0.24, phys.heave - phys.pitch * 1.3 - phys.roll * 1.1));
    const cRR = Math.max(-0.22, Math.min(0.24, phys.heave - phys.pitch * 1.3 + phys.roll * 1.1));
    phys.wheelCompression[0] = cFL;
    phys.wheelCompression[1] = cFR;
    phys.wheelCompression[2] = cRL;
    phys.wheelCompression[3] = cRR;

    return surf;
  }

  function resolveRamCollision(playerPhys, playerMass, targetObj, targetMass) {
    const dx = targetObj.x - playerPhys.x;
    const dz = targetObj.z - playerPhys.z;
    const dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;

    const rvx = (targetObj.vx || 0) - playerPhys.vx;
    const rvz = (targetObj.vz || 0) - playerPhys.vz;
    const relAlongNormal = rvx * nx + rvz * nz;

    const restitution = 0.45;
    const invM1 = 1 / Math.max(0.5, playerMass);
    const invM2 = 1 / Math.max(0.5, targetMass);
    const impulseMag = relAlongNormal < 0
      ? (-(1 + restitution) * relAlongNormal) / (invM1 + invM2)
      : 6.5;

    playerPhys.vx -= impulseMag * invM1 * nx * 0.55;
    playerPhys.vz -= impulseMag * invM1 * nz * 0.55;
    targetObj.vx = (targetObj.vx || 0) + impulseMag * invM2 * nx * 1.35;
    targetObj.vz = (targetObj.vz || 0) + impulseMag * invM2 * nz * 1.35;

    // Separate overlap immediately
    const push = 0.65;
    playerPhys.x -= nx * push * 0.4;
    playerPhys.z -= nz * push * 0.4;
    targetObj.x += nx * push * 0.6;
    targetObj.z += nz * push * 0.6;

    const impactSpeed = Math.abs(relAlongNormal) + Math.min(18, playerPhys.speed * 0.6);
    const damageToTarget = Math.max(18, Math.round(impactSpeed * 2.1 * playerMass));
    const damageToPlayer = Math.max(4, Math.round((impactSpeed * 0.55 * targetMass) / Math.max(1, playerMass)));

    return {
      impactSpeed: impactSpeed,
      damageToTarget: damageToTarget,
      damageToPlayer: damageToPlayer,
      contactX: playerPhys.x + nx * (dist * 0.5),
      contactZ: playerPhys.z + nz * (dist * 0.5)
    };
  }

  global.CanyonPhysics = {
    SURFACE_PROPS: SURFACE_PROPS,
    createVehiclePhysics: createVehiclePhysics,
    stepVehicle: stepVehicle,
    resolveRamCollision: resolveRamCollision
  };
})(window);
