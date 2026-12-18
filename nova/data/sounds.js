"use strict";
/* =====================================================================
   NOVA — SOUND FX LIBRARY
   ---------------------------------------------------------------------
   Every sound in the game, each under a clear name. Nothing here plays
   anything: the game code reads these notes and plays them.

   A sound is a list of notes that play together:
     { tone: Hz, dur, wave, vol, slide: Hz to glide to, at: delay s }
     { noise: dur, vol, filter: Hz (lowpass), at: delay s }
     { arp: [Hz, ...], dur, wave, vol, step: s between notes, slide: ratio, at }
   wave: square, triangle, sawtooth or sine.

   WHO USES WHICH SOUND
   - Ships pick their own sounds by name (fire, hit, boost, thrust, death,
     ability) in NOVA_CONFIG.ships[].sounds. Anything a ship leaves out
     comes from SHIP_SOUND_DEFAULTS below.
   - Everything else in the game plays an event name (sfx.boss() and so
     on). SOUND_EVENTS says which library sound each event plays.
   To swap a sound, change the name. To add one, add an entry to SOUNDS.

   ON THE FLY: in the console, setShipSound("hull_dart", "fire", "railgun")
   changes a ship's sound right away and remembers it on this device.
   resetShipSounds() forgets those changes. playSound("railgun") previews
   any sound, and soundNames() lists them all.
   ===================================================================== */
const SOUNDS = {

  // -------- player guns (ships' "fire") --------
  laserPulse:          [{ tone: 1900, dur: 0.045, wave: "square", vol: 0.025, slide: 650 }, { tone: 1250, dur: 0.035, wave: "square", vol: 0.018, slide: 500, at: 0.045 }],
  laserClassic:        [{ tone: 1250, dur: 0.07, wave: "square", vol: 0.022, slide: 420 }],
  plasmaDischarge:     [{ tone: 520, dur: 0.14, wave: "sawtooth", vol: 0.035, slide: 110 }, { tone: 1100, dur: 0.08, wave: "sine", vol: 0.025, slide: 300, at: 0.025 }],
  heavyBeam:           [{ tone: 850, dur: 0.2, wave: "sawtooth", vol: 0.035, slide: 140 }, { tone: 300, dur: 0.12, wave: "triangle", vol: 0.025, slide: 70, at: 0.06 }],
  rapidBlaster:        [{ tone: 1500, dur: 0.035, wave: "square", vol: 0.022, slide: 600 }, { tone: 900, dur: 0.035, wave: "square", vol: 0.016, slide: 350, at: 0.025 }],
  ionCannon:           [{ tone: 220, dur: 0.22, wave: "sawtooth", vol: 0.045, slide: 45 }, { tone: 780, dur: 0.16, wave: "sine", vol: 0.035, slide: 90, at: 0.025 }, { tone: 1600, dur: 0.06, wave: "triangle", vol: 0.018, slide: 400, at: 0.12 }],
  railgun:             [{ tone: 180, dur: 0.12, wave: "sawtooth", vol: 0.045, slide: 35 }, { tone: 2400, dur: 0.045, wave: "square", vol: 0.03, slide: 500, at: 0.035 }, { tone: 90, dur: 0.18, wave: "triangle", vol: 0.05, slide: 25, at: 0.08 }],
  chargedPlasma:       [{ tone: 400, dur: 0.25, wave: "sawtooth", vol: 0.025, slide: 900 }, { tone: 950, dur: 0.18, wave: "triangle", vol: 0.025, slide: 180, at: 0.06 }, { tone: 180, dur: 0.12, wave: "sine", vol: 0.035, slide: 50, at: 0.22 }],
  particleAccelerator: [{ tone: 300, dur: 0.16, wave: "triangle", vol: 0.035, slide: 1200 }, { tone: 1800, dur: 0.08, wave: "sawtooth", vol: 0.02, slide: 500, at: 0.09 }],
  alienBlaster:        [{ tone: 680, dur: 0.1, wave: "sine", vol: 0.03, slide: 1800 }, { tone: 1300, dur: 0.07, wave: "square", vol: 0.02, slide: 350, at: 0.025 }, { tone: 240, dur: 0.09, wave: "triangle", vol: 0.025, slide: 80, at: 0.08 }],
  photonTorpedo:       [{ tone: 130, dur: 0.24, wave: "sawtooth", vol: 0.045, slide: 45 }, { tone: 520, dur: 0.16, wave: "sine", vol: 0.035, slide: 100, at: 0.04 }, { tone: 75, dur: 0.2, wave: "triangle", vol: 0.04, slide: 25, at: 0.12 }],
  teslaArc:            [{ tone: 2100, dur: 0.035, wave: "square", vol: 0.025, slide: 700 }, { tone: 900, dur: 0.045, wave: "sawtooth", vol: 0.02, slide: 1700, at: 0.035 }, { tone: 1500, dur: 0.05, wave: "square", vol: 0.018, slide: 300, at: 0.08 }],
  novaCannon:          [{ tone: 1500, dur: 0.04, wave: "triangle", vol: 0.026, slide: 800 }, { tone: 2300, dur: 0.03, wave: "sine", vol: 0.014, slide: 1100, at: 0.03 }],
  novaBolt:            [{ tone: 220, dur: 0.16, wave: "sawtooth", vol: 0.04, slide: 880 }, { tone: 1500, dur: 0.12, wave: "sine", vol: 0.03, slide: 380, at: 0.04 }, { tone: 3000, dur: 0.05, wave: "triangle", vol: 0.014, slide: 1500, at: 0.1 }],
  hotRound:            [{ tone: 2600, dur: 0.05, wave: "square", vol: 0.028, slide: 900 }, { tone: 400, dur: 0.1, wave: "sawtooth", vol: 0.03, slide: 120, at: 0.02 }],
  overRail:            [{ tone: 150, dur: 0.18, wave: "sawtooth", vol: 0.045, slide: 40 }, { tone: 400, dur: 0.18, wave: "triangle", vol: 0.035, slide: 2600, at: 0.02 }, { tone: 3200, dur: 0.06, wave: "square", vol: 0.016, slide: 1200, at: 0.12 }],
  pulseOrb:            [{ tone: 900, dur: 0.12, wave: "sine", vol: 0.04, slide: 300 }, { tone: 1800, dur: 0.08, wave: "square", vol: 0.018, slide: 2700, at: 0.02 }],
  flakShell:           [{ tone: 120, dur: 0.16, wave: "sawtooth", vol: 0.05, slide: 50 }, { tone: 600, dur: 0.06, wave: "square", vol: 0.03, slide: 200, at: 0.01 }, { tone: 70, dur: 0.14, wave: "triangle", vol: 0.045, slide: 30, at: 0.08 }],
  coreDrill:           [{ tone: 300, dur: 0.2, wave: "sawtooth", vol: 0.035, slide: 520 }, { tone: 1100, dur: 0.14, wave: "square", vol: 0.018, slide: 700, at: 0.03 }],
  heavyRepeater:       [{ tone: 700, dur: 0.07, wave: "square", vol: 0.035, slide: 180 }, { tone: 1200, dur: 0.045, wave: "sawtooth", vol: 0.022, slide: 350, at: 0.025 }, { tone: 160, dur: 0.1, wave: "triangle", vol: 0.025, slide: 45, at: 0.05 }],
  singularityShot:     [{ tone: 1200, dur: 0.2, wave: "sine", vol: 0.035, slide: 80 }, { tone: 260, dur: 0.22, wave: "triangle", vol: 0.04, slide: 30, at: 0.02 }, { tone: 65, dur: 0.16, wave: "sine", vol: 0.04, slide: 25, at: 0.18 }],
  energyLance:         [{ tone: 500, dur: 0.2, wave: "sawtooth", vol: 0.025, slide: 1600 }, { tone: 1800, dur: 0.16, wave: "square", vol: 0.018, slide: 700, at: 0.035 }, { tone: 240, dur: 0.12, wave: "sine", vol: 0.025, slide: 60, at: 0.14 }],
  miningLaser:         [{ tone: 320, dur: 0.16, wave: "sawtooth", vol: 0.03, slide: 180 }, { tone: 650, dur: 0.12, wave: "triangle", vol: 0.025, slide: 300, at: 0.03 }, { tone: 2100, dur: 0.03, wave: "square", vol: 0.012, slide: 900, at: 0.1 }],   // shorter + a crackle (Dec 2026: the gun fires faster now)
  disruptor:           [{ tone: 1600, dur: 0.1, wave: "square", vol: 0.025, slide: 250 }, { tone: 400, dur: 0.16, wave: "sawtooth", vol: 0.03, slide: 90, at: 0.03 }, { tone: 1900, dur: 0.045, wave: "sine", vol: 0.025, slide: 500, at: 0.12 }],
  novaCannon:          [{ tone: 100, dur: 0.3, wave: "sawtooth", vol: 0.05, slide: 30 }, { tone: 350, dur: 0.22, wave: "triangle", vol: 0.04, slide: 70, at: 0.035 }, { tone: 1500, dur: 0.12, wave: "sine", vol: 0.03, slide: 120, at: 0.14 }],
  twinLaser:           [{ tone: 1750, dur: 0.06, wave: "square", vol: 0.022, slide: 500 }, { tone: 1250, dur: 0.06, wave: "square", vol: 0.022, slide: 350, at: 0.055 }],
  overchargedBeam:     [{ tone: 180, dur: 0.35, wave: "sawtooth", vol: 0.035, slide: 1200 }, { tone: 850, dur: 0.25, wave: "triangle", vol: 0.03, slide: 180, at: 0.08 }, { tone: 2200, dur: 0.12, wave: "sine", vol: 0.02, slide: 500, at: 0.24 }],
  droneShot:           [{ tone: 1600, dur: 0.04, wave: "square", vol: 0.012, slide: 800 }],

  // -------- sector events (b38, game/events.js) --------
  evPortal:            [{ tone: 300, dur: 0.18, wave: "sine", vol: 0.04, slide: 1400 }, { tone: 1400, dur: 0.12, wave: "triangle", vol: 0.025, slide: 300, at: 0.1 }],
  evSwallow:           [{ tone: 380, dur: 0.32, wave: "sine", vol: 0.045, slide: 38 }, { noise: 0.22, vol: 0.025, filter: 420 }],
  evPulsarWarn:        [{ tone: 1800, dur: 0.05, wave: "square", vol: 0.014 }, { tone: 1800, dur: 0.05, wave: "square", vol: 0.014, at: 0.16 }, { tone: 2400, dur: 0.08, wave: "square", vol: 0.018, at: 0.32 }],
  evPulsarBeam:        [{ tone: 90, dur: 0.6, wave: "sawtooth", vol: 0.04, slide: 130 }, { tone: 2200, dur: 0.45, wave: "sine", vol: 0.014, slide: 1800 }, { noise: 0.5, vol: 0.02, filter: 3000 }],
  evNovaTick:          [{ tone: 1100, dur: 0.07, wave: "square", vol: 0.03 }, { tone: 550, dur: 0.07, wave: "triangle", vol: 0.03, at: 0.07 }],
  evSupernova:         [{ noise: 1.3, vol: 0.1, filter: 900 }, { tone: 62, dur: 1.3, wave: "sawtooth", vol: 0.06, slide: 24 }, { tone: 900, dur: 0.45, wave: "sine", vol: 0.04, slide: 70 }],
  evCrate:             [{ noise: 0.12, vol: 0.045, filter: 2400 }, { tone: 480, dur: 0.1, wave: "square", vol: 0.025, slide: 900, at: 0.03 }],
  evCache:             [{ arp: [523, 659, 784, 1047, 1319, 1568], dur: 0.09, wave: "square", vol: 0.03, step: 0.06 }],
  evBump:              [{ tone: 120, dur: 0.08, wave: "triangle", vol: 0.045, slide: 70 }, { noise: 0.06, vol: 0.03, filter: 800 }],
  evConvoyHit:         [{ tone: 320, dur: 0.08, wave: "square", vol: 0.03, slide: 150 }],
  evConvoyLost:        [{ noise: 0.8, vol: 0.07, filter: 1200 }, { tone: 200, dur: 0.6, wave: "sawtooth", vol: 0.05, slide: 40 }],
  evConvoySafe:        [{ arp: [784, 988, 1175, 1568], dur: 0.1, wave: "triangle", vol: 0.035, step: 0.08 }],
  evHorn:              [{ tone: 220, dur: 0.3, wave: "square", vol: 0.028 }, { tone: 277, dur: 0.36, wave: "square", vol: 0.024, at: 0.34 }],

  // -------- engines and movement (ships' "thrust" and "boost") --------
  engineThrust:        [{ noise: 0.09, vol: 0.05, filter: 500 }],                       // volume follows the thrust
  engineRumble:        [{ noise: 0.09, vol: 0.06, filter: 300 }],                       // new: deeper, for heavy frames
  engineHiss:          [{ noise: 0.09, vol: 0.035, filter: 1400 }],                     // new: light and airy, for fast frames
  warpJump:            [{ tone: 180, dur: 0.25, wave: "sine", vol: 0.08, slide: 1800 }, { tone: 2400, dur: 0.3, wave: "sine", vol: 0.04, slide: 300, at: 0.12 }],
  warpBlink:           [{ tone: 2400, dur: 0.12, wave: "sine", vol: 0.05, slide: 600 }, { tone: 600, dur: 0.18, wave: "triangle", vol: 0.05, slide: 2400, at: 0.08 }],   // new: short and bright
  warpHeavy:           [{ noise: 0.3, vol: 0.08, filter: 800 }, { tone: 90, dur: 0.3, wave: "sawtooth", vol: 0.06, slide: 900 }, { tone: 1200, dur: 0.25, wave: "sine", vol: 0.035, slide: 200, at: 0.15 }],   // new: slow, deep

  // -------- abilities (an ability's own sound; a ship's "ability" overrides it) --------
  novaPull:            [{ tone: 1760, dur: 0.75, wave: "sine", vol: 0.05, slide: 180 }, { noise: 0.7, vol: 0.05, filter: 600 }],   // new: the NOVA PULSE pull
  novaPulse:           [{ noise: 0.4, vol: 0.14, filter: 3000 }, { tone: 220, dur: 0.35, wave: "sine", vol: 0.08, slide: 1760 }, { tone: 1760, dur: 0.3, wave: "triangle", vol: 0.04, slide: 440, at: 0.1 }],
  shardStorm:          [{ arp: [1568, 1760, 1976, 2349], dur: 0.06, wave: "square", vol: 0.025, step: 0.03, slide: 0.6 }],
  cometDrive:          [{ noise: 0.35, vol: 0.06, filter: 1800 }, { tone: 110, dur: 0.4, wave: "sawtooth", vol: 0.05, slide: 520 }, { tone: 600, dur: 0.12, wave: "square", vol: 0.02, slide: 1400, at: 0.05 }],
  arcDischarge:        [{ noise: 0.16, vol: 0.05, filter: 6000 }, { tone: 1400, dur: 0.05, wave: "square", vol: 0.025, slide: 300 }, { tone: 900, dur: 0.05, wave: "square", vol: 0.022, slide: 2200, at: 0.05 }, { tone: 1700, dur: 0.06, wave: "square", vol: 0.02, slide: 500, at: 0.11 }],
  photonLance:         [{ tone: 300, dur: 0.18, wave: "sawtooth", vol: 0.04, slide: 2400 }, { tone: 2400, dur: 0.22, wave: "sine", vol: 0.035, slide: 1800, at: 0.06 }, { noise: 0.18, vol: 0.05, filter: 4000, at: 0.04 }],   // new

  // -------- the player getting hit (ships' "hit" and "death") --------
  shieldBlock:         [{ tone: 180, dur: 0.08, wave: "square", vol: 0.04, slide: 90 }],
  lastLight:           [{ arp: [1047, 1319, 1568, 2093], dur: 0.1, wave: "sine", vol: 0.05, step: 0.06 }],
  shipExplode:         [{ noise: 0.9, vol: 0.22, filter: 900 }, { arp: [440, 385, 330, 275, 220, 165], dur: 0.13, wave: "sawtooth", vol: 0.04, step: 0.1 }],
  impactMetal:         [{ noise: 0.12, vol: 0.11, filter: 2200 }, { tone: 240, dur: 0.09, wave: "triangle", vol: 0.045, slide: 80 }],
  impactEnergy:        [{ noise: 0.1, vol: 0.13, filter: 4000 }, { tone: 1100, dur: 0.08, wave: "square", vol: 0.035, slide: 250 }],
  impactShield:        [{ tone: 320, dur: 0.16, wave: "sine", vol: 0.065, slide: 90 }, { tone: 900, dur: 0.1, wave: "triangle", vol: 0.025, slide: 400, at: 0.025 }],
  impactCritical:      [{ tone: 850, dur: 0.07, wave: "square", vol: 0.045, slide: 180 }, { noise: 0.09, vol: 0.1, filter: 3200 }, { tone: 1250, dur: 0.06, wave: "sawtooth", vol: 0.025, slide: 350, at: 0.09 }],

  // -------- meteors --------
  rockBreakBig:        [{ noise: 0.45, vol: 0.2, filter: 700 }, { tone: 120, dur: 0.35, wave: "triangle", vol: 0.09, slide: 45 }],
  rockBreakMid:        [{ noise: 0.3, vol: 0.16, filter: 1300 }, { tone: 200, dur: 0.22, wave: "triangle", vol: 0.07, slide: 70 }],
  rockBreakSmall:      [{ noise: 0.18, vol: 0.12, filter: 2600 }, { tone: 340, dur: 0.12, wave: "square", vol: 0.03, slide: 120 }],
  rockChip:            [{ tone: 900, dur: 0.05, wave: "square", vol: 0.03, slide: 1400 }],

  // -------- raiders, Flitters and comets --------
  raiderArrive:        [{ noise: 0.5, vol: 0.18, filter: 1800 }, { arp: [880, 660, 440, 330], dur: 0.08, wave: "square", vol: 0.04, step: 0.05 }],
  raiderArriveDark:    [{ arp: [880, 660, 440, 330], dur: 0.13, wave: "square", vol: 0.035, step: 0.075 }],
  raiderArriveSynth:   [{ arp: [220, 311, 233, 349], dur: 0.16, wave: "sawtooth", vol: 0.035, step: 0.09, slide: 0.8 }],
  raiderArriveAlarm:   [{ arp: [440, 440, 330, 330], dur: 0.12, wave: "square", vol: 0.04, step: 0.16, slide: 0.85 }],
  raiderArriveAlien:   [{ arp: [660, 990, 740, 1175], dur: 0.12, wave: "sine", vol: 0.045, step: 0.085, slide: 0.65 }],
  enemyShot:           [{ tone: 520, dur: 0.12, wave: "sawtooth", vol: 0.025, slide: 1300 }],
  raiderDash:          [{ tone: 1400, dur: 0.18, wave: "sawtooth", vol: 0.03, slide: 300 }],
  raiderHit:           [{ tone: 700, dur: 0.04, wave: "square", vol: 0.03 }],
  beamHit:             [{ tone: 900, dur: 0.05, wave: "sawtooth", vol: 0.025 }],
  flitterFlock:        [{ arp: [2093, 2637], dur: 0.05, wave: "sine", vol: 0.02, step: 0.08, slide: 1.3 }],
  flitterPop:          [{ tone: 1800, dur: 0.06, wave: "square", vol: 0.025, slide: 2600 }],
  cometPass:           [{ tone: 2400, dur: 0.5, wave: "sine", vol: 0.025, slide: 600 }, { noise: 0.5, vol: 0.05, filter: 5000 }],
  cometBlast:          [{ noise: 0.7, vol: 0.2, filter: 900 }, { arp: [1568, 2093, 2637, 3136], dur: 0.09, wave: "sine", vol: 0.03, step: 0.05, at: 0.06 }],
  mineBeep:            [{ tone: 200, dur: 0.06, wave: "square", vol: 0.02, slide: 260 }],

  // -------- the Harrow (boss) --------
  bossOminous:         [{ arp: [110, 104, 98, 92], dur: 0.28, wave: "sawtooth", vol: 0.07, step: 0.3 }],
  bossFuneral:         [{ arp: [220, 261.63, 196, 146.83], dur: 0.42, wave: "triangle", vol: 0.065, step: 0.34, slide: 0.94 }, { tone: 110, dur: 0.75, wave: "sine", vol: 0.055, slide: 82, at: 1.15 }],
  bossDread:           [{ tone: 110, dur: 0.85, wave: "sawtooth", vol: 0.045, slide: 98 }, { tone: 116.54, dur: 0.9, wave: "triangle", vol: 0.055, slide: 110, at: 0.12 }, { tone: 220, dur: 0.65, wave: "sine", vol: 0.035, slide: 164, at: 0.55 }],
  bossHeavy:           [{ arp: [82, 110, 82, 65.4], dur: 0.38, wave: "sawtooth", vol: 0.065, step: 0.32, slide: 0.75 }, { noise: 0.65, vol: 0.08, filter: 350, at: 0.8 }],
  bossHit:             [{ tone: 160, dur: 0.04, wave: "square", vol: 0.03 }],          // the game raises the pitch with the boss's hp
  bossDefeat:          [{ noise: 1.2, vol: 0.25, filter: 600 }, { arp: [784, 988, 1175, 1568, 1976], dur: 0.14, wave: "square", vol: 0.05, step: 0.09, at: 0.3 }],
  bossDownTriumph:     [{ arp: [784, 988, 1175, 1568, 1976], dur: 0.16, wave: "square", vol: 0.05, step: 0.09 }],
  bossDownCollapse:    [{ noise: 1.0, vol: 0.23, filter: 550 }, { tone: 180, dur: 0.85, wave: "sawtooth", vol: 0.07, slide: 35 }, { tone: 440, dur: 0.5, wave: "triangle", vol: 0.045, slide: 90, at: 0.35 }],
  bossDownResolve:     [{ arp: [220, 261.63, 329.63, 392, 523.25], dur: 0.32, wave: "triangle", vol: 0.055, step: 0.17 }],
  bossDownLegend:      [{ arp: [392, 523, 659, 784, 1047, 1319, 1568], dur: 0.2, wave: "square", vol: 0.045, step: 0.11 }, { tone: 2093, dur: 0.55, wave: "sine", vol: 0.045, at: 0.85 }],

  // -------- pickups, allies and rewards --------
  gemPickup:           [{ arp: [1319, 1760, 2093], dur: 0.07, wave: "square", vol: 0.03, step: 0.05 }],
  gemChime:            [{ arp: [1568, 2093, 2637], dur: 0.13, wave: "sine", vol: 0.035, step: 0.045, slide: 1.08 }],
  gemRare:             [{ arp: [784, 1175, 1568, 2349], dur: 0.14, wave: "triangle", vol: 0.045, step: 0.065 }],
  gemJackpot:          [{ arp: [1047, 1319, 1568, 2093, 2637], dur: 0.12, wave: "sine", vol: 0.045, step: 0.075 }, { tone: 3136, dur: 0.22, wave: "triangle", vol: 0.035, at: 0.38 }],
  orbiterJoin:         [{ arp: [880, 1175, 1568], dur: 0.07, wave: "triangle", vol: 0.05, step: 0.06 }],
  orbiterLost:         [{ noise: 0.2, vol: 0.1, filter: 2400 }, { tone: 900, dur: 0.15, wave: "square", vol: 0.03, slide: 200 }],
  abilityCharged:      [{ arp: [660, 990, 1320], dur: 0.08, wave: "square", vol: 0.035, step: 0.05 }],
  extraLife:           [{ arp: [587, 740, 880, 1175], dur: 0.1, wave: "square", vol: 0.04, step: 0.08 }],

  // -------- waves, ranks and the end of a game --------
  waveClear:           [{ arp: [330, 440, 554, 659, 880], dur: 0.08, wave: "triangle", vol: 0.06, step: 0.06 }],
  rankUp:              [{ arp: [523, 659, 784, 1047], dur: 0.09, wave: "triangle", vol: 0.06, step: 0.07 }],
  achievement:         [{ arp: [784, 988, 1175, 1568], dur: 0.12, wave: "square", vol: 0.05, step: 0.07 }],
  gameOver:            [{ arp: [440, 349, 294, 220], dur: 0.26, wave: "triangle", vol: 0.07, step: 0.22 }],
};

// A ship's sounds come from its hull class and its weapon (NOVA_CONFIG.ships):
//   fire              the ship's weapon's sound (NOVA_CONFIG.weapons.<id>.sound)
//   thrust, boost, hit, death   HULL_SOUNDS[ship.hull]
// boost is the WARP ability; hit is a shield blocking a hit. To give a ship
// different sounds, change its hull or weapon, or a hull class's sounds here.
const HULL_SOUNDS = {
  light:    { thrust: "engineHiss",   boost: "warpBlink", hit: "impactEnergy", death: "shipExplode" },   // fast frames
  standard: { thrust: "engineThrust", boost: "warpJump",  hit: "shieldBlock",  death: "shipExplode" },
  heavy:    { thrust: "engineRumble", boost: "warpHeavy", hit: "impactShield", death: "shipExplode" },   // armored frames
};
// Anything a hull class or weapon leaves out. ability: null = the ability's own sound.
const SHIP_SOUND_DEFAULTS = {
  fire:    "laserPulse",     // the main gun
  thrust:  "engineThrust",   // engine noise while thrusting
  boost:   "warpJump",       // the WARP ability
  hit:     "shieldBlock",    // a shield blocks a hit
  death:   "shipExplode",    // the ship is lost
  ability: null,             // the touchpad ability; null = the ability's own sound
};

// Game events that no ship owns: sfx.<event>() plays the library sound named here.
const SOUND_EVENTS = {
  big: "rockBreakBig", mid: "rockBreakMid", small: "rockBreakSmall", chip: "rockChip",
  enemy: "raiderArrive", eshot: "enemyShot", dash: "raiderDash", raiderHit: "raiderHit", beamHit: "beamHit",
  flock: "flitterFlock", flit: "flitterPop", comet: "cometPass", cometBlast: "cometBlast", mine: "mineBeep",
  boss: "bossOminous", bossHit: "bossHit", bossDown: "bossDefeat",
  gem: "gemPickup", orbiter: "orbiterJoin", orbLost: "orbiterLost", orbShot: "droneShot",
  charged: "abilityCharged", life: "extraLife", lucky: "lastLight",
  wave: "waveClear", rankUp: "rankUp", achievement: "achievement", over: "gameOver",
  // sector events (b38)
  portal: "evPortal", swallow: "evSwallow", pulsarWarn: "evPulsarWarn", pulsarBeam: "evPulsarBeam", novaTick: "evNovaTick", supernova: "evSupernova",
  crate: "evCrate", cache: "evCache", bump: "evBump", convoyHit: "evConvoyHit", convoyLost: "evConvoyLost", convoySafe: "evConvoySafe", horn: "evHorn",
};

// the two-note pulse that speeds up as the wave's raiders run out, and the raiders' engine hum
const MUSIC = {
  beat: { notes: [73, 65], dur: 0.1, wave: "triangle", vol: 0.16, base: 0.25, perRaider: 0.06, bossCounts: 3, min: 0.28, max: 0.9 },
  raiderHumVol: 0.014,
};
