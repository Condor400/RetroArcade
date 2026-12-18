"use strict";
/* =====================================================================
   NOVA — LEVELS AND WAVES
   ---------------------------------------------------------------------
   The meteor field and how each wave grows: how many meteors, how many
   raiders must be downed, how many fly at once and how fast they come.
   Enemy stats are in enemies.js.
   ===================================================================== */
const LEVELS = {
  // ===================================================================
  // METEORS
  // size index: 0 big, 1 medium, 2 small, 3 XL
  // ===================================================================
  meteors: {
    sizes: [24, 13, 7, 36],                            // px across
    points: [25, 50, 100, 20],
    speed: [[14, 30], [26, 46], [38, 66], [8, 18]],    // px/s
    names: ["big", "mid", "small", "xl"],
    start: 4, max: 7, growEvery: 3,                    // big meteors on the field: 4, +1 every 3 waves, up to 7
    refill: 6,                                         // seconds between new big meteors while the field is thin
    xlFromWave: 3, xlEvery: 4, xlMax: 3,
    ironFromWave: Infinity, ironHp: [3, 2, 1, 4], ironMult: 2,   // iron meteors: off (code kept for old saves)
  },

  // ===================================================================
  // RAIDER WAVES
  // ===================================================================
  raiders: {
    perWave: 4, perWaveStep: 2, perWaveMax: 40,        // raiders to down: 4, +2 a wave (x field size), up to 40
    atOnce: [[12, 5], [8, 4], [4, 3], [2, 2], [1, 1]], // [from wave, raiders on screen at once]
    shotsAtOnce: 1, shotsAtOnceMax: 3, shotsGrowEvery: 4,   // enemy shots on screen: 1, +1 every 4 waves, up to 3
    shotSpeed: 105, shotLife: 1.5,
    groupWave: 3, group3Wave: 6, groupChance: 0.45,    // group-capable raiders may come 2 (wave 3) or 2-3 (wave 6) at once
    safeSecs: 0.4,                                     // after entering: can't hit or be hit
    spawnDelay: { start: 3.5, perWave: -0.15, min: 1.2, random: 1.5 },
    lateFireWave: 11, lateFireSlow: 1.35,              // from wave 11 raiders fire 35% less often
    // b15 (Connor, Dec 16 2026): raiders wrap round the screen edges like your ship instead of flying off, so
    // they stay until you down them. Leave them alive and the wave stacks up: every stackEvery seconds without
    // a raider kill lets one more on screen than atOnce, up to stackMax more (a kill resets it). Never more
    // than the wave still needs.
    stackEvery: 6, stackMax: 3,
  },
};
