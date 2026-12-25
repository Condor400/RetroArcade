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
   wave: square, triangle, sawtooth, sine or pulse.

   EFFECTS: any note can add these (leave one out and it's off):
     pw: 0.05-0.5        pulse width, for wave "pulse" (0.5 = square, thin = nasal)
     vib: cents, vibRate: Hz        VIBRATO, the pitch wobbles (100 cents = 1 semitone)
     trem: 0-1, tremRate: Hz        TREMOLO, the volume wobbles (1 = all the way down)
     fm: depth, fmRatio: x          FM, a hidden sine at fmRatio x the pitch bends it (bells, metal)
     detune: cents                  CHORUS, a second copy a little sharp (thick, buzzy)
     atk, dec, sus: 0-1, rel        ENVELOPE in seconds: fade in over atk; with sus, fall to
                                    sus x vol over dec, hold, then fade out over the last rel
     fType: "lowpass" | "bandpass" | "highpass", sweep: Hz, q   noise FILTER: its kind,
                                    the Hz it glides to from filter, and how sharp it is
     echo: s, echoes: count, echoVol: 0-1     ECHO, repeats echo s apart, each echoVol as loud
     crush: bits 1-8, drive: 1-30   CRUSH (grainy 8-bit steps) and DRIVE (soft clipping grit)
   The asset viewer's SOUND MAKER has a slider for each.

   WHO USES WHICH SOUND
   - Ships pick their own sounds by name (fire, hit, boost, thrust, death,
     ability) in NOVA_CONFIG.ships[].sounds. Anything a ship leaves out
     comes from SHIP_SOUND_DEFAULTS below.
   - A gun's signature bolt can carry a sound while it flies: flySound in
     NOVA_CONFIG.weapons[].charged (the fly... sounds below). It is
     never cut, so end it with a fade (rel) and make it about as long as
     the bolt flies.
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
  novaCannonPing:      [{ tone: 1500, dur: 0.04, wave: "triangle", vol: 0.026, slide: 800 }, { tone: 2300, dur: 0.03, wave: "sine", vol: 0.014, slide: 1100, at: 0.03 }],   // Connor, Dec 2026: the old short novaCannon (b21), renamed; library only for now
  novaBolt:            [{ tone: 220, dur: 0.16, wave: "sawtooth", vol: 0.04, slide: 880 }, { tone: 1500, dur: 0.12, wave: "sine", vol: 0.03, slide: 380, at: 0.04 }, { tone: 3000, dur: 0.05, wave: "triangle", vol: 0.014, slide: 1500, at: 0.1 }],
  hotRound:            [{ tone: 2600, dur: 0.05, wave: "square", vol: 0.028, slide: 900 }, { tone: 400, dur: 0.1, wave: "sawtooth", vol: 0.03, slide: 120, at: 0.02 }],
  skylark:             [{ tone: 520, dur: 0.12, wave: "triangle", vol: 0.045, slide: 1500 }, { tone: 1900, dur: 0.07, wave: "sine", vol: 0.028, slide: 2700, at: 0.05 }, { tone: 2500, dur: 0.09, wave: "sine", vol: 0.02, slide: 1500, at: 0.12 }],   // b90 SPARROW: a whistling launch with a chirp
  overRail:            [{ tone: 150, dur: 0.18, wave: "sawtooth", vol: 0.045, slide: 40 }, { tone: 400, dur: 0.18, wave: "triangle", vol: 0.035, slide: 2600, at: 0.02 }, { tone: 3200, dur: 0.06, wave: "square", vol: 0.016, slide: 1200, at: 0.12 }],
  pulseOrb:            [{ tone: 900, dur: 0.12, wave: "sine", vol: 0.04, slide: 300 }, { tone: 1800, dur: 0.08, wave: "square", vol: 0.018, slide: 2700, at: 0.02 }],
  flakShell:           [{ tone: 120, dur: 0.16, wave: "sawtooth", vol: 0.05, slide: 50 }, { tone: 600, dur: 0.06, wave: "square", vol: 0.03, slide: 200, at: 0.01 }, { tone: 70, dur: 0.14, wave: "triangle", vol: 0.045, slide: 30, at: 0.08 }],
  coreDrill:           [{ tone: 300, dur: 0.2, wave: "sawtooth", vol: 0.035, slide: 520 }, { tone: 1100, dur: 0.14, wave: "square", vol: 0.018, slide: 700, at: 0.03 }],
  heavyRepeater:       [{ tone: 700, dur: 0.07, wave: "square", vol: 0.035, slide: 180 }, { tone: 1200, dur: 0.045, wave: "sawtooth", vol: 0.022, slide: 350, at: 0.025 }, { tone: 160, dur: 0.1, wave: "triangle", vol: 0.025, slide: 45, at: 0.05 }],
  singularityShot:     [{ tone: 1200, dur: 0.2, wave: "sine", vol: 0.035, slide: 80 }, { tone: 260, dur: 0.22, wave: "triangle", vol: 0.04, slide: 30, at: 0.02 }, { tone: 65, dur: 0.16, wave: "sine", vol: 0.04, slide: 25, at: 0.18 }],
  energyLance:         [{ tone: 500, dur: 0.2, wave: "sawtooth", vol: 0.025, slide: 1600 }, { tone: 1800, dur: 0.16, wave: "square", vol: 0.018, slide: 700, at: 0.035 }, { tone: 240, dur: 0.12, wave: "sine", vol: 0.025, slide: 60, at: 0.14 }],
  miningLaser:         [{ tone: 320, dur: 0.16, wave: "sawtooth", vol: 0.03, slide: 180 }, { tone: 650, dur: 0.12, wave: "triangle", vol: 0.025, slide: 300, at: 0.03 }, { tone: 2100, dur: 0.03, wave: "square", vol: 0.012, slide: 900, at: 0.1 }],   // short, with a crackle
  disruptor:           [{ tone: 1600, dur: 0.1, wave: "square", vol: 0.025, slide: 250 }, { tone: 400, dur: 0.16, wave: "sawtooth", vol: 0.03, slide: 90, at: 0.03 }, { tone: 1900, dur: 0.045, wave: "sine", vol: 0.025, slide: 500, at: 0.12 }],
  novaCannon:          [{ tone: 100, dur: 0.3, wave: "sawtooth", vol: 0.05, slide: 30 }, { tone: 350, dur: 0.22, wave: "triangle", vol: 0.04, slide: 70, at: 0.035 }, { tone: 1500, dur: 0.12, wave: "sine", vol: 0.03, slide: 120, at: 0.14 }],
  novaCannonGravity:   [{ tone: 100, dur: 0.104, wave: "sawtooth", vol: 0.035, slide: 30 }, { tone: 448, dur: 0.064, wave: "sawtooth", vol: 0.035, slide: 30, at: 0.05 }, { tone: 400, dur: 0.22, wave: "triangle", vol: 0.038, slide: 22, at: 0.035 }, { tone: 770, dur: 0.122, wave: "sine", vol: 0.023, slide: 53, at: 0.14 }, { tone: 79, dur: 0.305, wave: "sine", vol: 0.004, slide: 6000 }],   // Connor, Dec 2026: library only, not on a gun yet
  novaCannonGravity2:  [{ tone: 100, dur: 0.104, wave: "sawtooth", vol: 0.013, slide: 30 }, { tone: 448, dur: 0.064, wave: "sawtooth", vol: 0.012, slide: 30, at: 0.05 }, { tone: 400, dur: 0.22, wave: "triangle", vol: 0.014, slide: 22, at: 0.035 }, { tone: 770, dur: 0.122, wave: "sine", vol: 0.018, slide: 53, at: 0.14 }, { tone: 79, dur: 0.305, wave: "sine", vol: 0.007, slide: 6000 }, { tone: 2624, dur: 0.065, wave: "sine", vol: 0.03, slide: 106, atk: 1, dec: 0.005, rel: 0.005 }],
  novaCannonGravity3:  [{ tone: 133, dur: 1.177, wave: "sine", vol: 0.036, slide: 1250 }, { tone: 893, dur: 0.11, wave: "sine", vol: 0.057, slide: 33, echo: 0.055, echoes: 8, echoVol: 0.66, at: 0.775 }, { tone: 903, dur: 0.148, wave: "sine", vol: 0.019, slide: 27, atk: 0.004, dec: 0.037, sus: 0.5, rel: 0.06, echo: 0.152, echoes: 2, echoVol: 0.39, at: 0.18 }, { noise: 0.041, vol: 0.033, filter: 1628 }, { tone: 752, dur: 0.101, wave: "pulse", vol: 0.03, slide: 150, pw: 0.25 }],
  twinLaser:           [{ tone: 1750, dur: 0.06, wave: "square", vol: 0.022, slide: 500 }, { tone: 1250, dur: 0.06, wave: "square", vol: 0.022, slide: 350, at: 0.055 }],
  overchargedBeam:     [{ tone: 180, dur: 0.35, wave: "sawtooth", vol: 0.035, slide: 1200 }, { tone: 850, dur: 0.25, wave: "triangle", vol: 0.03, slide: 180, at: 0.08 }, { tone: 2200, dur: 0.12, wave: "sine", vol: 0.02, slide: 500, at: 0.24 }],
  droneShot:           [{ tone: 1600, dur: 0.04, wave: "square", vol: 0.012, slide: 800 }], 
  laser2:              [{ tone: 5732, dur: 0.6, wave: "sawtooth", vol: 0.071, slide: 76, at: 0.04 }, { tone: 1607, dur: 0.426, wave: "triangle", vol: 0.067, slide: 29 }, { tone: 1780, dur: 0.313, wave: "sine", vol: 0.038, slide: 59, atk: 0.073, dec: 0.196, sus: 0.76, rel: 0.06 }, { tone: 6000, dur: 0.646, wave: "sine", vol: 0.014, slide: 59 }],
  laser3:              [{ tone: 5353, dur: 0.412, wave: "sine", vol: 0.031, slide: 752, echo: 0.02, echoes: 1, echoVol: 0.89 }, { tone: 1663, dur: 0.408, wave: "sine", vol: 0.012, slide: 42, echo: 0.02, echoes: 1, echoVol: 0.89 }, { tone: 569, dur: 0.294, wave: "sawtooth", vol: 0.15, slide: 39 }, { tone: 103, dur: 0.353, wave: "sine", vol: 0.023, slide: 6000, atk: 1, dec: 1, sus: 0.65, rel: 0.06, echo: 0.059, echoes: 2, echoVol: 0.21 }],
  laser4:              [{ tone: 3431, dur: 0.319, wave: "sine", vol: 0.004, slide: 76, at: 0.04 }, { tone: 6000, dur: 0.045, wave: "sawtooth", vol: 0.01, slide: 150 }, { tone: 1780, dur: 0.085, wave: "sine", vol: 0.012, slide: 59, atk: 0.073, dec: 0.196, sus: 0.76, rel: 0.06 }, { tone: 6000, dur: 0.323, wave: "sine", vol: 0.006, slide: 59 }],
  gravCannon:          [{ noise: 0.069, vol: 0.021, filter: 3014 }, { tone: 297, dur: 0.167, wave: "sine", vol: 0.15, slide: 3802, echo: 0.11, echoes: 3, echoVol: 0.27, at: 0.04 }, { tone: 1122, dur: 0.335, wave: "sine", vol: 0.007, slide: 638 }, { tone: 1006, dur: 0.344, wave: "sine", vol: 0.041, slide: 98 }, { noise: 0.049, vol: 0.15, filter: 455 }, { tone: 4025, dur: 0.335, wave: "sine", vol: 0.018, slide: 416 }],
         
  // -------- signature bolts in flight (weapons[].charged.flySound): each about as long as the flight, with its own fade-out --------
  flyHotRound:         [{ noise: 0.8, vol: 0.045, filter: 1500, at: 0.05, fType: "bandpass", sweep: 700, q: 0.8, atk: 0.06, dec: 0.1, sus: 0.7, rel: 0.34, trem: 0.4, tremRate: 28 }, { tone: 110, dur: 0.8, wave: "sawtooth", vol: 0.014, slide: 80, at: 0.05, atk: 0.05, dec: 0.1, sus: 0.8, rel: 0.34 }],   // COMET: a rocket's roar
  flyOverRail:         [{ tone: 240, dur: 0.95, wave: "pulse", vol: 0.014, slide: 420, at: 0.05, pw: 0.12, vib: 25, vibRate: 11, atk: 0.06, dec: 0.1, sus: 0.8, rel: 0.4 }, { tone: 1920, dur: 0.95, wave: "sine", vol: 0.012, slide: 2600, at: 0.05, trem: 0.9, tremRate: 32, atk: 0.06, dec: 0.1, sus: 0.8, rel: 0.4 }],   // WRAITH: a rising electric hum with a crackle
  flyFlakShell:        [{ noise: 1.6, vol: 0.06, filter: 520, at: 0.05, sweep: 340, atk: 0.1, dec: 0.15, sus: 0.75, rel: 0.6, trem: 0.35, tremRate: 17 }, { tone: 1500, dur: 1.6, wave: "sine", vol: 0.011, slide: 620, at: 0.05, vib: 18, vibRate: 7, atk: 0.2, dec: 0.1, sus: 0.9, rel: 0.6 }],   // AEGIS: a heavy rumble under a falling whistle
  flyCoreDrill:        [{ tone: 170, dur: 1.85, wave: "sawtooth", vol: 0.02, slide: 260, at: 0.05, vib: 60, vibRate: 24, atk: 0.08, dec: 0.1, sus: 0.8, rel: 0.7 }, { tone: 680, dur: 1.85, wave: "pulse", vol: 0.009, slide: 1040, at: 0.05, pw: 0.2, trem: 0.8, tremRate: 24, atk: 0.08, dec: 0.1, sus: 0.8, rel: 0.7 }],   // STARFORGE: a drill motor winding up
  flyHunterBolt:       [{ arp: [990, 990, 1175, 1175, 1400, 1400, 1660, 1660], dur: 0.07, wave: "sine", vol: 0.03, step: 0.14, at: 0.08 }, { tone: 130, dur: 1.3, wave: "triangle", vol: 0.03, at: 0.05, fm: 0.6, fmRatio: 1.5, vib: 30, vibRate: 7, atk: 0.06, dec: 0.1, sus: 0.7, rel: 0.5 }],   // HARBINGER: a seeker's pings, climbing as it closes in, over an alien purr
  flySkylark:          [{ tone: 2100, dur: 1.1, wave: "sine", vol: 0.016, slide: 2500, at: 0.18, vib: 220, vibRate: 13, trem: 0.7, tremRate: 6.5, atk: 0.06, dec: 0.1, sus: 0.8, rel: 0.45 }, { tone: 1050, dur: 1.1, wave: "triangle", vol: 0.01, slide: 1250, at: 0.18, detune: 14, atk: 0.1, dec: 0.1, sus: 0.8, rel: 0.45 }],   // SPARROW: a lark's trill
  flySkylark2:         [{ tone: 2301, dur: 1.1, wave: "sine", vol: 0.016, slide: 2500, vib: 230, vibRate: 5.9, trem: 0.58, tremRate: 6.5, at: 0.18 }, { tone: 2030, dur: 1.1, wave: "sine", vol: 0.01, slide: 1562, atk: 0.1, dec: 0.1, sus: 0.8, rel: 0.45, detune: 14, at: 0.18 }, { noise: 0.059, vol: 0.029, filter: 1912 }, { tone: 2275, dur: 0.141, wave: "sawtooth", vol: 0.004, slide: 116 }],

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
  wingCall:            [{ tone: 520, dur: 0.12, wave: "square", vol: 0.03, slide: 1040 }, { tone: 780, dur: 0.12, wave: "square", vol: 0.03, slide: 1560, at: 0.1 }, { noise: 0.25, vol: 0.04, filter: 2400, at: 0.05 }],   // b83 WINGMEN: two warp-ins
  wingOut:             [{ tone: 900, dur: 0.14, wave: "sine", vol: 0.025, slide: 300 }],
  holoDecoy:           [{ tone: 1200, dur: 0.25, wave: "sine", vol: 0.035, slide: 600 }, { tone: 1205, dur: 0.25, wave: "sine", vol: 0.03, slide: 610, at: 0.04 }, { noise: 0.12, vol: 0.03, filter: 5000 }],   // b83 HOLO DECOY
  stasisField:         [{ tone: 1800, dur: 0.5, wave: "triangle", vol: 0.04, slide: 220 }, { tone: 220, dur: 0.6, wave: "sine", vol: 0.05, slide: 110, at: 0.05 }],   // b83 STASIS FIELD: time winds down
  overdrive:           [{ tone: 200, dur: 0.3, wave: "sawtooth", vol: 0.04, slide: 900 }, { arp: [880, 1175, 1568], dur: 0.05, wave: "square", vol: 0.025, step: 0.05, at: 0.12 }],   // b83 OVERDRIVE: the gun spins up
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
  saucerArrive:        [{ tone: 759, dur: 1.297, wave: "triangle", vol: 0.037, slide: 695, vib: 430, vibRate: 8.175, atk: 0.014, dec: 0.05, sus: 0.683, rel: 0.127 }],   // the Gyre flies in: a warbling saucer
  stalkerArrive:       [{ noise: 0.3, vol: 0.05, filter: 2200, fType: "bandpass", sweep: 7500, q: 5, atk: 0.12 }, { tone: 1480, dur: 0.55, wave: "sine", vol: 0.022, slide: 1400, at: 0.2, fm: 0.9, fmRatio: 2.76, atk: 0.004 }, { tone: 233, dur: 1.15, wave: "sawtooth", vol: 0.06, slide: 110, at: 0.22, detune: 24, trem: 0.75, tremRate: 13, atk: 0.03, dec: 0.2, sus: 0.8, rel: 0.5 }],   // the Stalker flies in: a blade drawn, then a low growl that flickers out as it cloaks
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
  bossOminous2:        [{ arp: [110, 104, 98, 92], dur: 0.28, wave: "sawtooth", vol: 0.07, step: 0.3 }, { tone: 85, dur: 0.79, wave: "sawtooth", vol: 0.039, slide: 94, at: 1.2 }], 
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

// the hive's heartbeat: the two-note pulse that speeds up as the wave's aliens run out (b62: lower, each note
// sliding down to slide x its pitch for a soft thump). The aliens' own engine hums are gone (they clashed).
// hive: tellVol = the rising chirp when a deadly alien starts its tell; glowFade = how fast the cores dim after a beat
const MUSIC = {
  beat: { notes: [65, 55], dur: 0.12, wave: "triangle", vol: 0.18, slide: 0.7, base: 0.25, perRaider: 0.06, bossCounts: 3, min: 0.28, max: 0.9 },
  hive: { tellVol: 0.035, glowFade: 3.5 },
};
