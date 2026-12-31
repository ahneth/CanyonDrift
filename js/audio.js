/* Canyon Drift: Relic Run v0.1.0 — Build 20261230_2345 | Last Modified: 2026-12-30 23:45 HKT | File: js/audio.js | Author: Kai Lindqvist (17) & Elena Park (16) | Sprint: APPROVED_SPRINT_20261230_001 — Procedural Web Audio Synthesizer ($0.000000 COGS, Zero External Assets) */
(function (global) {
  'use strict';

  function createAudioEngine() {
    let ctx = null;
    let engineOsc = null;
    let engineGain = null;
    let engineFilter = null;
    let muted = true;
    let unlocked = false;

    function ensureContext() {
      if (ctx) return ctx;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        engineOsc = ctx.createOscillator();
        engineOsc.type = 'sawtooth';
        engineOsc.frequency.value = 58;

        engineFilter = ctx.createBiquadFilter();
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 210;

        engineGain = ctx.createGain();
        engineGain.gain.value = 0.0;

        engineOsc.connect(engineFilter);
        engineFilter.connect(engineGain);
        engineGain.connect(ctx.destination);
        engineOsc.start();
        unlocked = true;
      } catch (_err) {
        ctx = null;
      }
      return ctx;
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (!muted) {
        ensureContext();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(function () {});
        }
      }
      if (engineGain && ctx) {
        engineGain.gain.setTargetAtTime(muted ? 0 : 0.045, ctx.currentTime, 0.06);
      }
      return muted;
    }

    function isMuted() {
      return muted;
    }

    function updateEngine(speedRatio, isTurbo, isDrifting) {
      if (muted || !unlocked || !ctx || !engineOsc || !engineGain || !engineFilter) return;
      const now = ctx.currentTime;
      const clamped = Math.max(0, Math.min(1.5, speedRatio || 0));
      const baseFreq = 52 + clamped * 96 + (isTurbo ? 34 : 0) + (isDrifting ? 12 : 0);
      engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
      engineFilter.frequency.setTargetAtTime(190 + clamped * 420 + (isTurbo ? 240 : 0), now, 0.05);
      engineGain.gain.setTargetAtTime(0.035 + clamped * 0.04, now, 0.08);
    }

    function playTone(freqStart, freqEnd, duration, type, volume) {
      if (muted) return;
      ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        gain.gain.setValueAtTime(volume || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration);
      } catch (_err) {
        // Ignore audio scheduling errors
      }
    }

    return {
      setMuted: setMuted,
      isMuted: isMuted,
      updateEngine: updateEngine,
      playCannon: function () {
        playTone(460, 95, 0.14, 'sawtooth', 0.09);
      },
      playImpact: function (heavy) {
        playTone(heavy ? 140 : 190, 38, heavy ? 0.24 : 0.14, 'square', heavy ? 0.11 : 0.07);
      },
      playPickup: function (isRare) {
        playTone(isRare ? 540 : 420, isRare ? 980 : 680, isRare ? 0.26 : 0.15, 'triangle', 0.08);
      },
      playLowFuel: function () {
        playTone(620, 480, 0.11, 'sine', 0.05);
      }
    };
  }

  global.CanyonAudio = {
    createAudioEngine: createAudioEngine
  };
})(window);
