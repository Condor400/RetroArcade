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
  // size index: 0 big, 1 medium, 2 small, 3 XL, 4 HUGE, 5 COLOSSAL (new sizes go on the end so saves still load)
  // ===================================================================
  meteors: {
    sizes: [24, 13, 7, 36, 50, 66],                    // px across
    points: [25, 50, 100, 20, 15, 10],
    speed: [[14, 30], [26, 46], [38, 66], [8, 18], [6, 13], [4, 9]],   // px/s
    names: ["big", "mid", "small", "xl", "huge", "colossal"],
    hp: [1, 1, 1, 1, 2, 3],                            // hits to break (b67: HUGE takes 2, COLOSSAL 3; the extra hits chip it)
    // b67 (Connor: bigger meteors, but they shouldn't always break into every piece): what each size breaks into.
    // One list per size: [piece size, chance] per piece; the first is always 1 so something is left. A missed
    // piece crumbles to dust (no points). small: [] (it crumbles, maybe leaving a gem).
    split: [
      [[1, 1], [1, 0.85]],                             // big      -> medium + 85% another medium
      [[2, 1], [2, 0.8]],                              // medium   -> small + 80% another small
      [],                                              // small    -> dust
      [[0, 1], [0, 0.8]],                              // XL       -> big + 80% another big
      [[3, 1], [0, 0.7], [0, 0.35]],                   // HUGE     -> XL + 70% a big + 35% another big
      [[4, 1], [3, 0.55], [0, 0.45]],                  // COLOSSAL -> HUGE + 55% an XL + 45% a big
    ],
    // b67: the two new giants on the field. They take a big meteor's slot (the field total doesn't grow).
    //   from: first wave, every: +1 every N waves after, max: most per wave (same on every screen), refill: chance a refill comes as one
    huge: { from: 7, every: 8, max: 2, refill: 0.12 },
    colossal: { from: 12, every: 10, max: 1, refill: 0.05 },
    start: 4, max: 7, growEvery: 3,                    // big meteors on the field: 4, +1 every 3 waves, up to 7
    refill: 6,                                         // seconds between new big meteors while the field is thin
    xlFromWave: 3, xlEvery: 4, xlMax: 3,
    // refill: a new one drifts in only while the big/XL meteors on the field are under thinShare of the
    // wave's target and all pieces under maxPieces x the target; refillXL: chance it comes as XL (from xlFromWave)
    thinShare: 0.5, maxPieces: 7, refillXL: 0.25, refillIron: 0.3,
    edgeBand: 20, shipClear: 70,                       // new meteors appear within edgeBand px of an edge, shipClear px from your ship
    // b62 (Connor: aliens kept flying into meteors at the edges): field: a new wave scatters its meteors over the
    // field (true) instead of along the edges; laneClear: px kept clear at the left and right edges, where the aliens
    // fly in; sides: refills may still (rarely) drift in at the sides (false: top and bottom only)
    spawn: { field: true, laneClear: 34, sides: false },
    aimSpread: 0.9,                                    // rad: a piece heads off within this of the way it was sent
    splitAngle: 0.8, hitPush: 0.08,                    // rad between the two pieces; share of the shot's speed that pushes them
    shatterPieces: [4, 0, 0, 8, 10, 12], shatterSpeed: 1.25,   // a comet bursts a big / XL / HUGE / COLOSSAL meteor into this many smalls, this much faster
    ironFromWave: Infinity, ironHp: [3, 2, 1, 4, 5, 6], ironMult: 2,   // iron meteors: off (code kept for old saves)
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
    firstDelayMax: 1.5,                                // the first raider of a wave comes within this many seconds
    crowdedDelay: 0.7,                                 // the next one comes this much sooner while 2+ are on screen
    killDelayMax: 1,                                   // after a raider kill the next one comes within this many seconds
    spawnMargin: 30,                                   // raiders enter at least this far (px) from the top and bottom (side edges) / corners (top edge)
    // b63 (Connor: you could guard one side, since your shots wrap to the other): aliens enter from all four edges.
    //   sides: weight per edge (x the edge's length, so a wide screen sends more from the top and bottom)
    //   guarded: x weight for the two edges your ship's nose points along (its shots wrap across them)
    //   splitGroup: chance a group splits up and each comes in from a different edge
    //   shipClear: px a top/bottom entry keeps from your ship; bottomInset: share of the width kept clear at each
    //   bottom corner (the touch controls sit there)
    entry: { sides: { left: 1, right: 1, top: 1, bottom: 1 }, guarded: 0.45, splitGroup: 0.5, shipClear: 80, bottomInset: 0.24 },
    entryClear: 30,                                    // b62: an alien picks a height to fly in at with no meteor this close (px)
    group3Chance: 0.5, groupSpacing: 30,               // from group3Wave a group is 3 strong this often; px between them
    turnGap: [0.7, 1.6], turnSlant: 0.7,               // cruisers turn every 0.7-1.6 s, climbing/diving at 0.7 x their speed
    firstShot: [0.6, 1.2], firstShotStep: 0.4,         // a new raider's first shot (each in a group waits firstShotStep more)
  },
};
