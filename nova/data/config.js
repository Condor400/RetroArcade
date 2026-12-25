"use strict";
/* =====================================================================
   NOVA — GAME CONFIG
   ---------------------------------------------------------------------
   Tuning and content. The game code only reads it, so you can balance
   and add content without touching gameplay code. The other data files:
     palette.js   colors and sector palettes
   and add content without touching gameplay code. The other data files:
     palette.js   colors and sector palettes
     sprites.js   every sprite, menu icon, ability slot art and missile art
     sounds.js    the sound FX library (ships pick their sounds by name)

   QUICK MAP
     0. pixelScale      how big one game pixel is on screen (+ pixelScaleDuo)
     1. stats           base ship stats (every ship starts here)
     2. boons           stat modifiers that ships are built from
     3. ships           the Hangar: each ship = sprite + sounds + cost + boons
     4. weapons         main gun and projectile types (+ how they look)
     5. abilities       the touchpad ability slot (Nova Pulse etc.)
     6. upgrades        Armory tracks bought with vault gems
        growth          how much each ship gains from the Armory and mastery
     7. charms          Armory modules (also stat modifiers)
     9. economy         player (lives, invuln, respawn), controls, hits, points, gems, Pilot Rank
    10. achievements
    11. shipLines       each ship's one-line summary, by ship id
        shipLore        each ship's story, by ship id
        abilityText     each ability's desc and help text, by ability id

   HOW MODIFIERS STACK (boons, upgrades, charms, weapon rank, ship mods)
   A modifier is { stat: { add, pct, mul } }, given PER LEVEL:
       add  adds a flat amount       (shots: { add: 1 } = +1 shot per level)
       pct  adds a percent of base   (fireGap: { pct: -0.06 } = 6% faster per level)
       mul  multiplies               (orbiterGap: { mul: 0.7 })
   final = (base + all add) x (1 + all pct) x all mul, then clamped to
   the stat's min/max and rounded if the stat says so.
   pct stacks additively (3 x +10% = +30%), so stacking stays predictable.

   Keep ids stable once released: saves refer to ship, upgrade, charm and
   ability ids.
   ===================================================================== */
const NOVA_CONFIG = {

  // ===================================================================
  // 0. PIXEL SCALE  <<< the one number to change for size on screen >>>
  // The size of ONE game pixel, in screen points (css px). Lower = smaller
  // sprites and a bigger field; higher = bigger sprites and a smaller
  // field. Best values on iPad are multiples of 0.5 (1, 1.5, 2): an iPad
  // screen has 2 device pixels per point, so these give every game pixel
  // the same whole number of device pixels and keep edges sharp.
  // ===================================================================
  pixelScale: 1.6,

  // Pixel scale for the iPhone Duo's inner display, used instead of
  // pixelScale when the game's window matches it (checked again whenever the
  // screen changes, so folding or unfolding switches between them).
  // Matched by the window's SHORT side in points: the Duo inner display
  // reports 669 (its screen.width/height values are unreliable), the
  // iPad 922 (window 1373 x 922), an iPhone or the Duo's outer screen about 400-440.
  // 1.2 gives the Duo (window 867 x 669) a landscape field of about 722 x 557
  // game px, the same height as 1.65 on the iPad (832 x 558); the Duo screen
  // is narrower. (Perfectly sharp values at 3x are multiples of 1/3.)
  pixelScaleDuo: 1.34,
  duoScreen: { shortMin: 600, shortMax: 760 },   // window short side, points

  // Pixel scale for small screens: the Duo's front (outer) screen or any
  // phone, used when the window's short side is at most smallScreen.shortMax
  // points. The Duo front screen's window is 382 pt wide (its right-hand
  // status column is not part of the window). 4/3 is sharp at 3x and gives a
  // field about 286 game px wide there; the 240 x 256 menus always fit, as
  // the pixel shrinks if needed.
  pixelScaleSmall: 4 / 3,
  // padScale: the touch controls and FUEL/THR/SPD gauges are drawn this much
  // smaller there (2/3: each controller pixel is 4 device px, still sharp).
  // The stick's ring and throw shrink with it (full thrust after a shorter drag).
  smallScreen: { shortMax: 520, padScale: 2 / 3 },   // window short side, points

  // How many turned frames the ship sprite has (it snaps to the nearest one
  // when drawn). Only the picture snaps: turning, thrust and shots always use
  // the exact heading. More frames = the nose matches where shots go more
  // closely (32: within 5.6 deg, 64: within 2.8 deg, 128: within 1.4 deg).
  // Each frame is built once per ship and color, so more costs a little memory.
  shipHeadings: 64,

  // The engine exhaust (game/draw.js drawExhaust). Each "E" pixel at the
  // bottom of a ship sprite is a nozzle, so twin-engine ships get two plumes.
  //   len: flame length in px at [no, full] thrust     width: half-width at the nozzle, [no, full] thrust
  //   twin: size of each plume on a ship with 2+ nozzles   flicker: how much the length dances (0..1)
  //   embers: sparks shed per second per nozzle at full thrust, and how long they glow (s)
  exhaust: { len: [3, 12], width: [1.5, 2.1], twin: 0.7, flicker: 0.14, embers: 40, emberLife: [0.15, 0.4] },

  // balance tag: bump it with each balance pass so run stats group by it (the run's ver starts "b<n>-")
  balance: 104,

  // ===================================================================
  // 1. BASE SHIP STATS
  // Every ship starts from these values, then its boons are applied.
  // They are deliberately modest: the boons are what make a ship strong.
  // label: shown in the Hangar stat line and the balancing table.
  // ===================================================================
  stats: {
    // flight
    thrust:       { base: 160,  min: 20,  label: "THRUST" },     // px/s² at full thrust
    topSpeed:     { base: 125,  min: 30,  label: "SPEED" },      // px/s
    fuel:         { base: 5,  min: 0.5, label: "FUEL" },       // the tank: seconds of full throttle (see fuel below)
    fuelRegen:    { base: 5,  min: 0.1 },                     // tank refilled per second while coasting (in seconds of full throttle)
    turnRate:     { base: 3,  min: 1,   label: "TURN" },       // rad/s (touch steering turns x controls.stickTurnRatio)
    drag:         { base: 0.55,  min: 0.1, label: "DRAG" },       // speed lost per second; lower = longer drift
    coastBrake:   { base: 0,    min: 0 },                       // extra drag while not thrusting (0.3 = +30%)
    hitRadius:    { base: 4,  min: 2,   label: "SIZE" },       // px; smaller is harder to hit
    // main gun
    fireGap:      { base: 0.25, min: 0.125, label: "FIRE GAP" }, // seconds between shots
    shots:        { base: 2,    min: 1, round: "round", label: "SHOTS" },   // your shots on screen at once
    shotSpeed:    { base: 180,  min: 60 },                      // px/s
    shotLife:     { base: 0.75,  min: 0.15, label: "RANGE" },     // seconds a shot flies (range = speed x life)
    damage:       { base: 1,    min: 1, round: "floor" },       // main gun damage per hit
    pierce:       { base: 0,    min: 0 },                       // > 0: shots fly through small meteors
    // ability slot
    charges:      { base: 1,    min: 1, round: "round", label: "CHARGES" },  // ability charges held at once
    chargeNeed:   { base: 36,   min: 22, round: "floor" },      // breaks (kill points) to fill one charge
    abilityPower: { base: 1,    min: 1, round: "floor" },       // damage of Photon Lance, Storm shards, Arc and Comet Drive on raiders
    // defense
    shield:       { base: 0,    min: 0 },                       // > 0: a shield takes the first hit each wave, and is back up after a respawn
    extraLives:   { base: 0,    min: 0, round: "round" },       // spare ships on top of economy.startLives
    ramCooldown:  { base: 0,    min: 0 },                       // > 0: ram small/medium meteors safely, every N s
    lastLight:    { base: 0,    min: 0 },                       // > 0: negate one hit every N seconds
    // drones
    orbiterGap:   { base: 0.85, min: 0.2 },                     // seconds between orbiter shots
    orbiterRange: { base: 115,  min: 20 },                      // px
    orbiterShotSpeed: { base: 230, min: 60 },                   // px/s
    orbiterCooldown: { base: 1, min: 0.2 },                     // x a power orbiter's cooldown (shield recharge)
    // salvage
    gemChance:    { base: 0.05, min: 0, max: 1 },               // chance a small meteor leaves a gem (bigger ones never do)
    gemPoints:    { base: 150,  min: 0, round: "round" },
    gemLife:      { base: 12,   min: 1 },                       // seconds before a gem fades
    gemPickup:    { base: 11,   min: 2 },                       // pickup radius, px
    gemPull:      { base: 0,    min: 0 },                       // > 0: gems accelerate toward you (px/s²)
    gemPullCap:   { base: 90,   min: 0 },                       // top speed of pulled gems
    gemOrbiter:   { base: 2,    min: 1, round: "round" },       // gems that bring back one orbiter lost this sector
    // scoring and specials
    chainChance:  { base: 0,    min: 0, max: 1 },               // chance a broken big meteor's piece also crumbles
    raiderPoints: { base: 1,    min: 0 },                       // raider points multiplier
    raiderGem:    { base: 0,    min: 0, max: 1 },               // extra chance a raider drops a gem
    needleBonus:  { base: 0,    min: 0 },                       // extra points for a Needle
    shatterShards:{ base: 0,    min: 0, round: "round" },       // seeking sparks from each small meteor you break
    raiderDelay:  { base: 1,    min: 0.2 },                     // multiplier on the time between raider arrivals
    bankBonus:    { base: 0,    min: 0 },                       // extra gems when you bank at a depot (0.1 = +10%; Vault Interest)
  },

  // ===================================================================
  // 2. BOONS — the building blocks of every ship
  // mods are PER LEVEL. max caps the level a ship (or a level-up card) can give;
  // a ship's level sets how much of a boon it has. rar: card rarity (0 common,
  // 1 rare, 2 epic), rank: Pilot Rank needed before it can show up as a level-up card.
  // To add a boon: copy one, give it a new id, point mods at any stats.
  // ===================================================================
  boons: [
    { id: "engine",  name: "ION ENGINE",      lines: ["+4% THRUST"],                   max: 12, rar: 0, icon: "speed",
      mods: { thrust: { pct: 0.04 } } },
    { id: "velocity", name: "VELOCITY CORE",  lines: ["+4% TOP SPEED"],                max: 12, rar: 0, icon: "speed",
      mods: { topSpeed: { pct: 0.04 } } },
    { id: "gyro",    name: "VECTOR GYRO",     lines: ["TURN 5%", "FASTER"],            max: 10, rar: 0, icon: "orbit",
      mods: { turnRate: { pct: 0.05 } } },
    { id: "glide",   name: "LOW-DRAG HULL",   lines: ["6% LESS DRAG:", "LONGER DRIFT"], max: 10, rar: 0, icon: "wing",
      mods: { drag: { pct: -0.06 } } },
    { id: "brake",   name: "INERTIA BRAKE",   lines: ["COAST TO A STOP", "15% SOONER"], max: 6, rar: 0, icon: "anchor",
      mods: { coastBrake: { add: 0.15 } } },
    { id: "compact", name: "COMPACT FRAME",   lines: ["SMALLER HITBOX"],               max: 10, rar: 1, icon: "ship",
      mods: { hitRadius: { add: -0.2 } } },                                           // floor: hitRadius min 2
    { id: "rapid",   name: "OVERDRIVE COIL",  lines: ["FIRE 3%", "FASTER"],            max: 12, rar: 0, icon: "gap",
      mods: { fireGap: { pct: -0.03 } } },
    { id: "barrel",  name: "MULTI-BARREL",    lines: ["+1 SHOT", "ON SCREEN"],         max: 5, rar: 0, icon: "plus",
      mods: { shots: { add: 1 } } },                                                  // whole shots: no smaller step
    { id: "range",   name: "LONG BARREL",     lines: ["+10% SHOT", "RANGE"],           max: 12, rar: 0, icon: "beam",
      mods: { shotLife: { pct: 0.10 } } },
    { id: "pierce",  name: "PIERCING ROUNDS", lines: ["SHOTS PASS", "SMALL METEORS"],  max: 1, rar: 1, icon: "pierce",
      mods: { pierce: { add: 1 } } },
    { id: "novac",   name: "REACTOR CHARGE",  lines: ["ABILITY: HOLD", "1 MORE CHARGE"], max: 4, rar: 1, icon: "nova",
      mods: { charges: { add: 1 } } },
    { id: "shield",  name: "AEGIS SHIELD",    lines: ["BLOCKS THE FIRST", "HIT EACH WAVE"], max: 1, rar: 1, icon: "shield",
      mods: { shield: { add: 1 } } },
    { id: "reserve", name: "EMERGENCY FRAME", lines: ["+1 SPARE SHIP"],                max: 3, rar: 2, icon: "heart",
      mods: { extraLives: { add: 1 } } },
    { id: "gemluck", name: "SALVAGE LUCK",    lines: ["+20% GEMS,", "+25 EACH"],       max: 10, rar: 0, icon: "gem",
      mods: { gemChance: { pct: 0.20 }, gemPoints: { add: 25 } } },
    { id: "salvage", name: "SALVAGE BAY",     lines: ["GEMS LAST 1S MORE", "WIDER PICKUP"], max: 6, rar: 0, icon: "gem",
      mods: { gemLife: { add: 1 }, gemPickup: { add: 0.5 } } },
    { id: "chain",   name: "FRACTURE CHAIN",  lines: ["BIG METEORS MAY", "BREAK TWICE"], max: 8, rar: 1, rank: 6, icon: "pierce",
      mods: { chainChance: { add: 0.075 } } },
    { id: "bounty",  name: "BOUNTY CONTRACT", lines: ["ALIENS +25%", "+5% GEM DROP"], max: 6, rar: 1, rank: 6, icon: "coin",
      mods: { raiderPoints: { pct: 0.25 }, raiderGem: { add: 0.05 } } },
  ],

  // ===================================================================
  // 3. SHIPS (the Nova Fleet in the Hangar)
  // The first ship is the free starter; the others are rebuilt from salvaged
  // parts (blueprints in data/salvage.js). A ship is: its sprite (in
  // sprites.js), which weapon it fires, its boons
  // { boonId: level }, its orbiters and its hull class.
  //   orbiters  up to 4 orbiters (types and levels in data/enemies.js), all
  //             launched with the ship: ["attack1", "breaker1"], ["shield2", "shield2"]...
  //             Each does its own job; there are no pair bonuses.
  //   hull      "light", "standard" or "heavy": picks its engine, warp, hit and
  //             death sounds (HULL_SOUNDS in sounds.js). Its gun sound comes
  //             from its weapon (weapons below).
  //   growth    x how much this ship gains from Armory upgrades and mastery perks,
  //             on the growth stats only (see growth after the upgrades). 1 = normal.
  //   abilities [button 1, button 2]: the ship's two ability ids (section 5).
  // Its one-line summary is in shipLines and its story in shipLore (section 11), by ship id.
  // Optional mods are ship-only quirks/drawbacks, like a boon's mods.
  // ===================================================================
  ships: [
    // SPARROW: the starter
    { id: "hull_sparrow", name: "SPARROW", cost: 0, growth: 1, cls: "CORE",
      weapon: "autocannon", abilities: ["wing", "stasis"],
      boons: { engine: 6, velocity: 4, gyro: 3, rapid: 1, barrel: 2, range: 3, shield: 1, brake: 1 },
      sprite: "ship_sparrowCompact", orbiters: ["shield1"], hull: "standard" },

     { id: "hull_dart", name: "COMET", growth: 0.8, cls: "FLEET",
      weapon: "rapid", abilities: ["wing", "drive"],
      boons: { engine: 10, velocity: 12, gyro: 4, glide: 4, rapid: 4, barrel: 2, range: 4, pierce: 1, shield: 1, brake: 2 },
      mods: { hitRadius: { add: 0.8 } },             // hitRadius matches its 13x13 sprite
      sprite: "ship_kestrel", orbiters: ["attack2", "attack2"], hull: "light" },

     { id: "hull_glider", name: "WRAITH", growth: 0.85, cls: "FLEET",
      weapon: "accelerator", abilities: ["decoy", "overdrive"],
      boons: { engine: 5, velocity: 7, gyro: 4, glide: 8, barrel: 2, range: 8, gemluck: 2, bounty: 2, shield: 1 },
      sprite: "ship_glider", orbiters: ["shield1"], hull: "light" },

     { id: "hull_wisp", name: "PULSE", growth: 1.05, cls: "FLEET",
      weapon: "twin", abilities: ["wingPrime", "warp"],
      boons: { engine: 8, velocity: 5, gyro: 6, brake: 2, compact: 6, rapid: 6, barrel: 5, novac: 1, chain: 2, shield: 1 },
      mods: { shotLife: { pct: -0.15 } },            // short range
      sprite: "ship_wisp2", orbiters: ["shield1"], hull: "light" },

     { id: "hull_bulwark", name: "AEGIS", growth: 0.9, cls: "FLEET",
      weapon: "repeater", abilities: ["wing", "arc"],
      boons: { barrel: 3, pierce: 1, shield: 1, novac: 1, chain: 2 },
      mods: { thrust: { pct: -0.05 }, topSpeed: { pct: -0.05 }, hitRadius: { add: 0.8 } },   // heavy; hitRadius matches its 13x13 sprite
      sprite: "ship_arrowLarge2", orbiters: ["shield2", "shield2"], hull: "heavy" },

     { id: "hull_hauler", name: "STARFORGE", growth: 0.85, cls: "FLEET",
      weapon: "mining", abilities: ["storm", "overdrive"],
      boons: { barrel: 3, pierce: 1, shield: 1, novac: 1, gemluck: 6, salvage: 4 },
      mods: { thrust: { pct: -0.12 }, topSpeed: { pct: -0.12 }, hitRadius: { add: 0.8 } },   // slow hauler; hitRadius matches its 13x13 sprite
      sprite: "ship_hauler", orbiters: ["breaker2", "breaker2", "shield2"], hull: "heavy" },

    // HARBINGER: a prototype. Its HARROW CORE part drops only from the Harrow (data/salvage.js).
    { id: "hull_harbinger", name: "HARBINGER", growth: 1.1, cls: "PROTOTYPE",
      weapon: "hunter", abilities: ["nova", "arc"],
      boons: { engine: 4, velocity: 4, gyro: 4, glide: 4, rapid: 2, barrel: 1, range: 2, novac: 1, chain: 2, shield: 1 },
      sprite: "ship_harbinger", orbiters: ["attack2", "shield2"], hull: "standard" },

    // NOVA PRIME: the flagship. Its parts drop only from bosses (data/salvage.js).
    { id: "hull_arrow", name: "NOVA PRIME", growth: 1.35, cls: "FLAGSHIP",
      weapon: "nova", abilities: ["overdrive", "warp"],
      boons: { engine: 9, velocity: 7, gyro: 5, rapid: 4, barrel: 3, range: 7, novac: 2, shield: 1, brake: 3 },
      mods: { hitRadius: { add: 0.4 } },
      sprite: "ship_arrow", orbiters: ["shield2", "shield2"], hull: "standard" },
  ],

  // ===================================================================
  // 4. WEAPONS — projectile types
  // A ship's `weapon` is its main gun. Gun stats (fire gap, speed, range,
  // damage, shots on screen) come from the ship's stats; the weapon
  // shapes them: count/spread make a fan (spread = its full width in radians; a fan takes the room of one shot), speedMul/lifeMul/gapMul scale
  // the stats, look picks how it is drawn (see looks). sound: what it
  // sounds like when it fires (a name from sounds.js).
  // chargesAbility: false = its kills do not charge the ability slot.
  // To add a weapon type: add an entry here, then set weapon: "<id>" on a ship.
  // ===================================================================
  weapons: {
    //   speedMul / lifeMul / gapMul: x the ship's shotSpeed / shotLife / fireGap
    //   seek        { range px, turn rad/s }: shots turn toward the nearest raider, Flitter, comet or boss
    //               in range. On the gun it covers every shot; inside charged it covers (or overrides)
    //               only the signature shot.
    //               range = how near the BOLT an enemy must be before it steers (not how far it flies)
    //               turn  = how fast it steers: 1 = 57 degrees a second
    //   (range = speed x life, so a fast bolt with a short life can still reach far)
    //   tag: one line for the Hangar   look: how the bolt is drawn (looks below)
    // Traits (all optional):
    //   pierceHits  the bolt keeps going through this many kills (meteors or raiders)
    //   closeSecs + closeDmg   extra damage to raiders and bosses while the bolt is this young (point blank)
    //   heavyDmg    extra damage to bosses and elite raiders
    //   crumble     chance a big or mid meteor it breaks also crumbles one piece
    //   gemMul      x gem chance from small meteors it breaks
    //   alternate   px: shots leave from left and right of the nose in turn (on a sprite without gun muzzles)
    //   A ship sprite's N pixels are gun muzzles: with 2+ the gun fires from them in turn.
    //   charged     the gun's SIGNATURE BOLT. It re-arms on its own clock, firing or not, and leaves from
    //               under a wing (see wingBolts below) together with the next round, left and right in turn.
    //                 rearm      seconds to re-arm at the base fire gap (a faster-firing ship re-arms faster)
    //                 only       true = the gun fires nothing but these bolts (no rearm needed)
    //                 name       shown in the Hangar
    //                 look, sound, seek, crumble, gemMul   used instead of the gun's
    //                 speedMul / lifeMul   x the gun's
    //                 dmg        extra damage to raiders and bosses
    //                 pierceHits kills it flies through
    //                 pad        px added to its hit size
    //                 burst      impact flash color
    //                 splash     px: small meteors in it break, raiders in it take 1 damage; a piercing shot
    //                            splashes at every hit and flies on
    //                 toEdge     true = it always reaches the screen edge (see edgeWrapKeep below)
    //                 flySound   a longer sound started with the bolt; it always plays to its own end, so give
    //                            it a fade-out and about the flight's length; leave it out for none
    //                 fx         its trail + impact explosion: a block in sigFx below
    blaster:     { name: "BLASTER",       tag: "BALANCED ALL-ROUNDER", count: 1, spread: 0, speedMul: 1, lifeMul: 1, gapMul: 1,
                   look: "bolt", sound: "laserPulse" },
    // COMET: a HOT ROUND from the wings, a long white-hot streak
    rapid:       { name: "RAPID BLASTER", tag: "WING BOLT: HOT ROUND", count: 1, spread: 0, speedMul: 1.1, lifeMul: 0.75, gapMul: 0.72,
                   look: "needle", sound: "rapidBlaster",
                   charged: { rearm: 1.35, name: "HOT ROUND", fx: "hotRound", look: "hotRound", sound: "hotRound", flySound: "flyHotRound", speedMul: 1.35, lifeMul: 1.1, dmg: 1, pad: 1, burst: "#ffb43a" } },
    // WRAITH: an OVERCHARGED RAIL from the wings that flies through several kills
    accelerator: { name: "ACCELERATOR",   tag: "PIERCE 1, WING: RAIL X3", count: 1, spread: 0, speedMul: 1.6, lifeMul: 0.7, gapMul: 1.5, seek: { range: 120, turn: 2.2 },
                   pierceHits: 1, look: "rail", sound: "particleAccelerator",
                   charged: { rearm: 1.65, name: "OVERCHARGED RAIL", fx: "overRail", look: "overRail", sound: "overRail", flySound: "flyOverRail", speedMul: 1.15, lifeMul: 1.1, dmg: 1, pierceHits: 3, pad: 0.5, splash: 10, burst: "#62eaff" } },
    // PULSE: a NOVA BOLT from the wings
    twin:        { name: "TWIN LASER",    tag: "CLOSE +1, WING: NOVA BOLT", count: 1, spread: 0, speedMul: 1.15, lifeMul: 1, gapMul: 0.85,
                   closeSecs: 0.16, closeDmg: 1, alternate: 2, look: "laser", sound: "twinLaser",
                   charged: { rearm: 1.2, name: "NOVA BOLT", fx: "novaBolt", toEdge: true, look: "novaBolt", sound: "novaBolt", speedMul: 1.53, lifeMul: 1.38, dmg: 1, pierceHits: 2, pad: 1.5, burst: "#b48cff" } },
    // AEGIS: a FLAK SHELL from the wings: bursts on impact, breaking small meteors and hitting
    // raiders round it for 1 (the heavy bonus still applies to what it hits)
    repeater:    { name: "REPEATER",      tag: "+1 BOSS, WING: FLAK SHELL", count: 1, spread: 0, speedMul: 0.75, lifeMul: 2.1, gapMul: 1.45, seek: { range: 130, turn: 1.6 },
                   heavyDmg: 1, look: "slug", sound: "heavyRepeater",
                   charged: { rearm: 2, name: "FLAK SHELL", fx: "flakShell", look: "shell", sound: "flakShell", flySound: "flyFlakShell", pad: 1, splash: 18, burst: "#ff7a2a" } },
    // NOVA PRIME: piercing rails, and a NOVA BOLT from the wings
    nova:        { name: "NOVA CANNON",   tag: "RAIL, WING: NOVA BOLT", count: 1, spread: 0, speedMul: 1.6, lifeMul: 0.7, gapMul: 1.3,
                    pierceHits: 1, crumble: 0.25, look: "rail", sound: "particleAccelerator",

                   charged: { name: "NOVA BOLT", fx: "novaBolt", look: "novaBolt", sound: "novaCannonGravity3", burst: "#b48cff",
                               toEdge: true, rearm: 0.95, speedMul: 1.4, lifeMul: 1.4, dmg: 1, pierceHits: 2, pad: 1.5,
                                seek: { range: 180, turn: 0.5 } } },
    // the NOVA BOLT as a main gun: it fires nothing else (only: true)
    novabolt:    { name: "NOVA LAUNCHER", tag: "NOVA BOLT CANNON", look: "novaBolt", sound: "novaCannonGravity3",
                    count: 1, spread: 0, speedMul: 1.5, lifeMul: 0.98, gapMul: 2.7,

          charged: { name: "NOVA BOLT", fx: "novaBolt", look: "novaBolt", sound: "novaCannonGravity3", burst: "#b48cff",
                      speedMul: 1, lifeMul: 1, dmg: 1, pierceHits: 2, pad: 1.5,
                       toEdge: true, only: true,
                        seek: { range: 180, turn: 1.2 } } },

    // SPARROW: short cyan laser bolts, and a SKYLARK (a bird of green light) from the wings
    autocannon:  { name: "AUTOCANNON", tag: "+1 HEAVIES, WING: SKYLARK",
                   count: 1, spread: 0, speedMul: 1.4, lifeMul: 1.2, gapMul: 1.4,
                   heavyDmg: 1, look: "autoLaser", sound: "laser3",
                   seek: { range: 120, turn: 1 },
                   charged: { rearm: 2, name: "SKYLARK", fx: "skylark", toEdge: true, look: "skylark", sound: "skylark", flySound: "flySkylark2",
                              speedMul: 1.15, lifeMul: 1, dmg: 1, pad: 1, burst: "#5dffb8",
                              seek: { range: 190, turn: 2 } } },

    // HARBINGER: light bolts, and a HUNTER BOLT from the wings that turns toward its target
    hunter:      { name: "HUNTER CANNON", tag: "WING: HUNTER BOLT SEEKS",
                   count: 1, spread: 0, speedMul: 1.05, lifeMul: 0.9, gapMul: 1.1,
                   look: "bolt", sound: "laserPulse",
                   charged: { rearm: 1.2, name: "HUNTER BOLT", fx: "hunterBolt", look: "hunterBolt", sound: "novaBolt", flySound: "flyHunterBolt",
                              speedMul: 0.95, lifeMul: 1.6, dmg: 1, pierceHits: 1, pad: 1, burst: "#d58cff",
                              seek: { range: 140, turn: 4.5 } } },

    mining:      { name: "MINING LASER",  tag: "GEMS+, WING: CORE DRILL", count: 1, spread: 0,
                   speedMul: 0.7, lifeMul: 2.2, gapMul: 1.35, seek: { range: 120, turn: 1.4 },
                   crumble: 0.5, gemMul: 1.5, look: "ore", sound: "miningLaser",
                   // STARFORGE: a CORE DRILL from the wings: bores through meteors and raiders and crumbles pieces
                   charged: { rearm: 1.85, name: "CORE DRILL", fx: "coreDrill", look: "drill", sound: "coreDrill", flySound: "flyCoreDrill",
                              speedMul: 0.9, lifeMul: 1.2, pierceHits: 2, pad: 1, splash: 12, crumble: 1, gemMul: 2.5, burst: "#ffcf5a" } },
  },

  // SIGNATURE BOLT RACKS (weapons[].charged): where on the ship they hang. out = how far along the
  // wing, 0 = the middle, 1 = the wingtip, on the widest row of the ship's sprite. To place them by hand
  // on one ship, add wings: { x: 4, y: 1 } to it (sprite pixels from its center: x across, y back).
  wingBolts: { out: 0.65 },
  // how many flight sounds (charged.flySound) can play at once; while that many play, a new bolt adds none (they are never cut)
  flySoundMax: 2,

  // charged.toEdge: the shot lives at least until it reaches the screen edge it is heading for, then
  // wraps with edgeWrapKeep of the shot life it still has left. 1 = loses nothing, 0.35 = about a third
  // of its remaining range, 0 = stops at the edge. Only toEdge shots.
  edgeWrapKeep: 0.35,
  // NOVA BOLT neutron-star look (game/draw.js, the "nova" shot style). Each effect has its own on
  // switch and knobs.
  novaFx: {
    core:  { on: true, spin: 46,          // rad/s the bright spot runs around the 3x3 core
             flareRate: 0.9, flareFrac: 0.14 },  // magnetic flares: ~0.9 a second, lit 14% of the time (white center, violet shell)
    helix: { on: true, len: 15, amp: 1.6, twist: 1.1, spin: 38, alpha: 0.95 },  // two strands winding along the rear jet
    jets:  { on: true, rear: 18, front: 8, pulse: 20, jitter: 0.35, alpha: 0.9 }, // px long; pulse = rad/s; jitter = chance a jet pixel wanders 1px
    lens:  { on: true, radius: 32,         // px: stars and particles inside this bend around the bolt
             ring: 9,                      // px: the Einstein ring, where stars right behind the bolt end up
             minor: 0.4,                   // brightness of the faint second image on the far side (the "split")
             arc: 3,                       // longest tangential smear, px each way
             asym: 0.22, asymRate: 3,      // wobble of the ring's shape, and how fast it turns
             particles: 0.8, trail: 0.4,   // lens strength on explosion particles and on the bolts' own afterimage
             halo: 0.22, glints: 0.5 },    // faint violet ring at the Einstein radius, and arcs of light sliding round it
  },
  // SIGNATURE SHOT EFFECTS (game/sigfx.js): each gun's signature shot names one block here with
  // charged.fx. trail = what it sheds in flight (gap = seconds between puffs), boom = its own
  // explosion on every hit. Every block, trail and boom has its own on switch; with a boom off the
  // shot falls back to the plain burst flash. Ramps run hot to cool (first color = newest).
  // launch = the puff and ignition as it leaves the wing: it falls clear for drop seconds, then the
  // motor lights (leave it out for none).
  // Secs/life in seconds, r/len/speed in px and px/s. Looks only: no damage or reach changes here.
  sigFx: {
    // COMET HOT ROUND: a tapering plume of fire (plume px/s wide) with embers and a thread of dark smoke; a thermite flash, a quick ring and molten droplets thrown forward
    hotRound: { on: true,
      launch: { on: true, drop: 0.06, puffs: 9, speed: 42, life: 0.4, ramp: ["#ffffff", "#fff6a0", "#ffb43a", "#ff6a10", "#a02808"], smoke: ["#6a4a40", "#4a3430", "#2c2022"] },
      trail: { on: true, gap: 0.016, step: 0.8, embers: 1, spread: 1.2, plume: 9, life: 0.3, drag: 3, smoke: 0.3, smokeLife: 0.5,
               ramp: ["#ffffff", "#fff6a0", "#ffb43a", "#ff6a10", "#a02808"], smokeRamp: ["#5a3a30", "#3c2826", "#241a1c"] },
      boom:  { on: true, flashSecs: 0.14, flashR: 2, ringSecs: 0.22, ringR: 11,
               drops: 14, forward: 0.7, cone: 0.9, speed: 95, drag: 4, life: 0.6, blobs: 3,
               ramp: ["#ffffff", "#fff6a0", "#ffb43a", "#ff6a10", "#c03010", "#601808"],
               ringRamp: ["#ffffff", "#ffb43a", "#ff6a10"] } },
    // WRAITH OVERCHARGED RAIL: an ionised line left on its path that crackles as it fades, with shock hoops
    // round it (one every hoop px, hoopR px wide) and forks of static; each hit throws a four-point glint and lightning forks
    overRail: { on: true,
      launch: { on: true, drop: 0.06, puffs: 9, speed: 42, life: 0.4, ramp: ["#ffffff", "#bff6ff", "#62eaff", "#2a7cff", "#1a3a9a"], smoke: ["#4a6a8a", "#30486a", "#1c2a48"] },
      trail: { on: true, gap: 0.016, step: 1, life: 0.35, crackle: 0.5, forkChance: 0.18, forkLen: 7, hoop: 15, hoopR: 4,
               ramp: ["#ffffff", "#bff6ff", "#62eaff", "#2a7cff", "#1a3a9a"] },
      boom:  { on: true, glintSecs: 0.25, glintLong: 12, glintShort: 5, arcs: 4, arcSecs: 0.2, arcLen: 12, sparks: 6,
               ramp: ["#ffffff", "#bff6ff", "#62eaff", "#2a7cff", "#1a3a9a"] } },
    // AEGIS FLAK SHELL: a thick column of smoke, lit orange at the motor, and sparks; a fireball, a shock ring out to the splash
    // reach (charged.splash), shrapnel and hanging smoke
    flakShell: { on: true,
      launch: { on: true, drop: 0.06, puffs: 9, speed: 42, life: 0.4, ramp: ["#ffffff", "#ffcf5a", "#ff7a2a", "#a02808"], smoke: ["#9a9aa6", "#6a6a76", "#3a3a44"] },
      trail: { on: true, gap: 0.016, step: 1.2, smokeLife: 0.8, grow: 3, alpha: 0.42, sparks: 0.5,
               smoke: ["#ffb060", "#a8a0a0", "#80808c", "#5a5a66", "#3a3a44", "#26262e"], sparkRamp: ["#ffffff", "#ffb43a", "#ff4a10"] },
      boom:  { on: true, fireSecs: 0.3, fireR: 6, ringSecs: 0.22, ringR: 18, shrapnel: 14, speed: 140, drag: 3, life: 0.4,
               smoke: 6, smokeLife: 0.9,
               ramp: ["#ffffff", "#fff2b0", "#ffcf5a", "#ff9a3a", "#ff4a10", "#a02808"],
               ringRamp: ["#ffffff", "#ffcf5a", "#ff7a2a", "#a02808"],
               smokeRamp: ["#6a6a76", "#4a4a56", "#2a2a34"] } },
    // STARFORGE CORE DRILL: a tight gold screw thread (amp px each side, wave px a turn) and grit spun off it; a spinning gold pinwheel with
    // rock chips and gem glints
    coreDrill: { on: true,
      launch: { on: true, drop: 0.06, puffs: 9, speed: 42, life: 0.4, ramp: ["#ffffff", "#fff2b0", "#ffcf5a", "#c87a10"], smoke: ["#80684a", "#5a4632", "#3a2c20"] },
      trail: { on: true, gap: 0.016, step: 1, amp: 2.5, wave: 16, speed: 16, life: 0.32, grit: 0.35,
               ramp: ["#fff2b0", "#ffcf5a", "#e89a20", "#a86a18", "#5a4030"] },
      boom:  { on: true, wheelSecs: 0.32, wheelR: 9, arms: 4, spin: 16, chips: 7, speed: 60, life: 0.7, glints: 5,
               ramp: ["#ffffff", "#fff2b0", "#ffcf5a", "#c87a10"],
               chipRamp: ["#a08060", "#806040", "#5a4030"] } },
    // HARBINGER HUNTER BOLT: a chain of claw marks (one every claw px, r px wide) left hanging on its path, so you
    // can read every turn it makes; a hit rakes three claw slashes across it
    hunterBolt: { on: true,
      launch: { on: true, drop: 0.06, puffs: 9, speed: 42, life: 0.4, ramp: ["#ffffff", "#ffd0ff", "#ff7af0", "#c040e0", "#7020a8", "#3a1060"], smoke: ["#5a3a6a", "#3c2650", "#221634"] },
      trail: { on: true, gap: 0.016, step: 1, claw: 9, r: 4, clawLife: 0.4, life: 0.22,
               ramp: ["#ffffff", "#ffd0ff", "#ff7af0", "#c040e0", "#7020a8", "#3a1060"] },
      boom:  { on: true, clawSecs: 0.34, clawR: 13, flashSecs: 0.1, sparks: 12, speed: 85, drag: 4, life: 0.5,
               ramp: ["#ffffff", "#ffd0ff", "#ff7af0", "#c040e0", "#7020a8", "#3a1060"] } },
    // SPARROW SKYLARK: two aurora ribbons weaving behind its wingtips (step = px between dots, amp = px each
    // side, wave = px per weave, drift = px/s they open out,
    // veil = how thick the faint light between them is); a hit spreads two wings of light with drifting feathers
    skylark: { on: true,
      trail: { on: true, gap: 0.016, step: 1, amp: 3.5, wave: 40, drift: 5, life: 0.42, veil: 0.4, motes: 0.3,
               ramp: ["#c8ffe8", "#7dffc8", "#3df0a8", "#22d8b0", "#1ca8c8", "#2a70d0", "#2a40a0"] },
      boom:  { on: true, wingSecs: 0.5, wingR: 12, flashSecs: 0.1, ringSecs: 0.3, ringR: 9, feathers: 12, speed: 75, drag: 3.5, life: 0.75,
               ramp: ["#ffffff", "#c8ffe8", "#5dffb8", "#22d8b0", "#1c90c8", "#2a50b0"],
               ringRamp: ["#ffffff", "#5dffb8", "#1c90c8"] } },
    // NOVA BOLT (Prime, Pulse): its star look is novaFx above; this is only its impact: light
    // falls in for an instant, then a white flash and two rings (cyan inside violet) with sparks
    novaBolt: { on: true,
      boom:  { on: true, collapseSecs: 0.07, collapseR: 7, flashSecs: 0.12, ringSecs: 0.28, ringR: 12, sparks: 12, speed: 80,
               ramp: ["#ffffff", "#bff6ff", "#62eaff", "#2a7cff"],
               ringRamp: ["#ffffff", "#d0b0ff", "#a070ff", "#6a4cff"] } },
  },
  // how projectiles are drawn: style "bolt" (2px head + trail pixel), "plasma" (bright head, tail), "dot"
  // or one of the styles below (SHOT_STYLES in game/draw.js).
  // colors: "#rrggbb", "player" (NOVA cyan), "pal.<key>" (the wave's palette), "violet"
  looks: {
    bolt:   { style: "bolt",   head: "#ffffff", trail: "pal.plHi" },
    drone:  { style: "dot",    head: "player" },
    spark:  { style: "dot",    head: "player" },
    plasma: { style: "plasma", head: "#ffffff", mid: "violet", tail: "player" },

    // streak = a line behind the head (len px, w = head size)
    auto:   { style: "streak", head: "#ffffff", trail: "#7fd8ff", len: 6, w: 1 },
    autoLaser: { style: "streak", head: "#e8ffff", trail: "#22d8ff", len: 5, w: 2, glow: "#1a8cff" },   // SPARROW: a short cyan laser bolt
    wingLaser: { style: "streak", head: "#f0fff0", trail: "#5dff8a", len: 4, w: 1, glow: "#1a8c4a" },   // WINGMAN: a thin green laser
    needle: { style: "streak", head: "#fff6a0", trail: "#ffb43a", len: 4, w: 1 },
    rail:   { style: "streak", head: "#ffffff", trail: "#62eaff", len: 9, w: 1, glow: "#2a7cff" },
    laser:  { style: "streak", head: "#ffd0ff", trail: "#ff4fd8", len: 5, w: 2 },
    slug:   { style: "slug",   head: "#ffffff", mid: "#ff9a3a", trail: "#a04010" },
    novaSpark: { style: "streak", head: "#e8f4ff", trail: "#8a7cff", len: 3, w: 1 },
    novaBolt:  { style: "nova", core: "#ffffff", mid: "#7fe8ff", glow: "#a070ff", trail: "#6a4cff" },
    skylark:   { style: "bird", head: "#ffffff", wing: "#a8ffdc", tip: "#5dffb8", glow: "#22d8b0" },   // SPARROW: a bird of green light
    // missile = the pixel art in MISSILE_ART (sprites.js, by look name) with a burning motor. fps: how fast its
    // drawings play. flame = the motor's colors from hot to cool, flameLen px long and flameW px wide on each side.
    hotRound:  { style: "missile", glow: "#ff6a10",    // COMET: a slim white-hot dart
      flame: ["#ffffff", "#fff6a0", "#ffb43a", "#ff6a10", "#a02808"], flameLen: 11, flameW: 1 },
    overRail:  { style: "missile", glow: "#2a7cff", fps: 24,   // WRAITH: two long rails with the charge running between them
      flame: ["#ffffff", "#bff6ff", "#62eaff", "#2a7cff"], flameLen: 5, flameW: 0 },
    shell:     { style: "missile", glow: "#ff4a10",    // AEGIS: a fat steel missile, red nose and fins
      flame: ["#ffffff", "#fff2b0", "#ffb43a", "#ff6a10"], flameLen: 7, flameW: 1 },
    drill:     { style: "missile", glow: "#c87a10", fps: 20,   // STARFORGE: a turning drill bit on a steel motor
      flame: ["#ffffff", "#fff2b0", "#ffcf5a", "#c87a10"], flameLen: 5, flameW: 1 },
    hunterBolt:{ style: "missile", glow: "#c040e0", fps: 6,    // HARBINGER: a forked Harrow seeker with one eye, that blinks
      flame: ["#ffffff", "#ff9af0", "#c040e0", "#7020a8"], flameLen: 6, flameW: 0 },
    pulseOrb:  { style: "ring", core: "#ffffff", ring: "#ff4fd8", glow: "#ff9af0" },
    ore:    { style: "ore",    head: "#fff2b0", mid: "#ffcf5a", trail: "#c87a10" },
  },
  // fixed projectiles used by charms and abilities
  orbiterShot: { look: "drone", lifePad: 0.1 },       // life = range / speed + lifePad
  shatterShot: { speed: 160, life: 0.3, look: "spark", smallOnly: true },

  // ===================================================================
  // 5. ABILITIES — the two ability buttons
  // type picks the behavior; every other number is that behavior's
  // tuning, so a new ability can reuse a type with different numbers:
  //   pulse   pulls things in, then a ring grows from the ship (pullRadius, pullSecs, pullSpeed,
  //           holdGap, radius, secs, push, bossDamage, blastSound). The ship can't be hit
  //           from the start of the pull until the blast ends (+ safeAfter seconds).
  //   seekers a shard screen round the ship, then homing shards (count, guardSecs, speed, life, homing...)
  //   beam    a channelled piercing beam that follows its target (aimRadius, range, secs, tick, turn...)
  //   arc     a field that zaps shots and chains lightning (secs, radius, gap, links, bossDamage...)
  //   ram     COMET DRIVE: fly unhittable at speed, smashing what you touch (speed, secs, radius, dmg...)
  //   warp    jump next to an enemy and release a mini nova on landing (cooldown: its own timer, no charges)
  //   wing    WINGMAN: allied fighters fly in and hunt for secs (count, speed, avoid, gap, range...)
  //   decoy   HOLO DECOY: a hologram the aliens aim at instead of you; it pops as a mini nova (secs, hp, radius...)
  //   stasis  STASIS FIELD: everything inside a bubble freezes in place for secs (radius, grow...)
  //   overdrive OVERDRIVE: every main-gun shot brings a signature bolt and fires faster for secs (gapMul...)
  // Every ship carries a fixed pair, ships[].abilities in section 3, one on each
  // controller button. Each button keeps its own charges (every kill charges both);
  // using one never spends the other's.
  // icon: menu icon (ICONS); its touchpad art is ABILITY_ART[id] in sprites.js.
  // sound: a name from sounds.js. Its desc and help are in abilityText (section 11).
  // Charges come from the charges/chargeNeed stats and economy.charge.
  // ===================================================================
  // weapon power (abilityPower, Resonance Array) above 1 adds this much at most to the
  // bossDamage of Nova Pulse, Shard Storm (per shard), Arc and Warp's mini nova
  // (Lance, shards, Arc and Comet Drive already deal weapon power to raiders).
  // Warp's cooldown scales with chargeNeed / its base (see warpGap in game/player.js).
  abilityBoss: { powerCap: 2 },
  // nova abilities (Nova Pulse, Warp's landing nova, a portal burst) pull gems all the way to your ship,
  // past the hold ring. A gem a nova grabs homes in at up to speed px/s, gaining accel px/s each second.
  // Nova Pulse's pull grabs gems within its ability's gemReach px; any blast grabs the gems its ring crosses.
  gemHome: { speed: 260, accel: 900 },

  abilities: [

    { id: "nova", type: "pulse", name: "NOVA PULSE", label: "NOVA", icon: "nova", sound: "novaPull", stat: "nova ring",
      // pull: everything within pullRadius (except the Harrow) is dragged in for pullSecs at up to
      // pullSpeed px/s and held just outside the orbiter ring (+ holdGap px), so nothing touches you.
      pullRadius: 60, pullSecs: 0.25, pullSpeed: 180, holdGap: 4, gemReach: 120,   // gems within gemReach px fly all the way in
      // blast: a ring to radius px in secs; broken meteors' pieces fly outward with push px/s extra
      radius: 120, secs: 1, push: 45, bossDamage: 5, blastSound: "novaPulse",
      safeAfter: 0.5 },                               // no hits during the pull and blast, then this long
    // Target: the enemy (raider, Flitter, else the boss) with the clearest landing spot, preferring
    // spots whose blast catches more enemies; landGap px from its edge. No enemy on screen: the
    // safest spot. The mini nova is a blast only (no pull): radius/secs/push/bossDamage.
    { id: "warp", type: "warp", name: "PHASE WARP", label: "WARP", icon: "warp", stat: "warp",
      cooldown: 21,                                   // seconds; no charges (the ship's "boost" sound plays)
      landGap: 16, radius: 52, secs: 0.35, push: 40, bossDamage: 2, blastSound: "novaPulse" },
    // Storm, Lance and Arc also guard against raider shots and go for the boss mechanics first

    // storm: count shards circle the ship as a screen for guardSecs (guardGap px outside the orbiter
    // ring, guardSpin rad/s), burning up any raider shot within blockR px (that shard launches at
    // once). Then they launch stagger s apart and hunt raiders (relays/pylons first), Flitters,
    // the boss (bossHits per storm), then meteors. Raiders take weapon power per shard.
    { id: "storm", type: "seekers", name: "SHARD STORM", label: "STORM", icon: "split", sound: "shardStorm", stat: "shard storm",
      count: 12, guardSecs: 2.5, guardGap: 5, guardSpin: 4, blockR: 5,
      speed: 230, life: 2.4, stagger: 0.18, homing: 7, bossDamage: 2,
      bossHits: 3 },                                  // at most this many shards of one storm hurt a boss

    // lance: a channelled beam for secs; it swings after its target at turn rad/s and strikes its
    // whole line every tick s. aimRadius: how far it looks for a target; range: the beam's length.
    // Targets: the Maw's meal (shoved into the mouth), relays/pylons, nearest enemy, else a meteor.
    // A boss takes weapon power + bossBonus on at most bossHits ticks. Raider shots on the beam burn up.
    { id: "lance", type: "beam", name: "PHOTON LANCE", label: "LANCE", icon: "beam", sound: "photonLance", stat: "photon lance",
      aimRadius: 180, range: 230, secs: 1.4, tick: 0.14, turn: 5, width: 2, bossBonus: 1, bossHits: 3 },

    // arc: an ARC FIELD for secs: raider shots that come within radius px are zapped, and every gap s
    // lightning leaps from the ship to a target within aimRadius, then on within jumpRadius, up to
    // `links` (relays and pylons first, enemies before meteors). Raiders take weapon power, meteors
    // break one size, a boss takes bossDamage (at most bossHits per field). shield: raises the ship's shield.
    { id: "arc", type: "arc", name: "ARC DISCHARGE", label: "ARC", icon: "arc", sound: "arcDischarge", stat: "arc discharge",
      secs: 4.5, radius: 60, gap: 0.5, aimRadius: 110, jumpRadius: 72, links: 4, life: 0.25, bossDamage: 1, bossHits: 4, shield: true },

    // drive: for secs the ship can't be hit and flies
    // nose-first at speed px/s (the stick turns it), smashing what it touches within radius px:
    // raiders take dmg x weapon power, meteors break and are thrown off its line (push px/s),
    // shots, Flitters, comets and mines go, a boss takes bossDamage once. The Maw's meal is
    // rammed into its mouth. safeAfter: cover when it ends.
    { id: "drive", type: "ram", name: "COMET DRIVE", label: "DRIVE", icon: "comet", sound: "cometDrive", stat: "comet drive",
      speed: 220, secs: 2, radius: 6, dmg: 4, push: 70, bossDamage: 4, safeAfter: 1,
      // the stick turns it at
      // turnMul x the normal rate, it burns no fuel, and its last exitSecs ease down to top speed
      turnMul: 0.4, exitSecs: 0.35 },

    // wing: count fighters (default 1) fly in from the screen edge nearest you (spread px apart, enterMul x
    // speed) and hunt for secs, then fly out across the nearest edge. Each picks its own alien and makes
    // attack runs at it; with none on screen it loops round a spot escort px ahead of you.
    //   sprite / ship  the frame it is drawn as: a sprite, or a hull id (drawn in fleet colors)
    //   flight     speed px/s top, plus your own top speed x follow; accel px/s/s; turn rad/s; grip (drift;
    //              lower slides more); attack runs break off breakAt px from the target for breakSecs
    //   avoid      keeps clear of meteors, aliens, comets, the boss and sector events (look s ahead, margin
    //              px, push). Sector events can't hurt them.
    //   guns       one shot every gap s along the nose (within cone rad) at the nearest alien within range px
    //              (a meteor about to hit them first, else any meteor in range when no alien is near),
    //              weapon power x dmg a shot; look; pierce: hits a normal shot goes through
    //   sig        every Nth shot is the signature bolt of ship (or sigShip): +dmg, pierce hits, speedMul, lifeMul
    //   hp         hull hits; shield = hits its shield takes first (a ring round it); shieldRegen = s without
    //              a hit before one shield hit comes back (0 / left out: it never does)
    // Their kills don't charge your buttons. Supply Depot upgrades (AREAS.depot.items, wing:) change these per run.
    { id: "wing", type: "wing", name: "WINGMAN", label: "WING", icon: "wing", sound: "wingCall", stat: "wingman",
      count: 1, secs: 20, sprite: "ship_wingman", spread: 30, enterMul: 1.5,
      sigShip: "hull_sparrow",   // whose signature bolt (Skylark) they fire once WINGMAN ARMS gives them one
      speed: 130, follow: 0.8, accel: 260, turn: 4.2, grip: 5, breakAt: 40, breakSecs: 0.7, cone: 0.22, escort: 45,
      avoid: { look: 0.7, margin: 8, speedMargin: 0.04, push: 900, hole: 2.6, beam: 12 },
      gap: 0.34, range: 135, shotSpeed: 270, dmg: 1, lead: 0.8, look: "wingLaser", hp: 1, shield: 1, r: 4 },
    // the wingman flown by NOVA PRIME: slower, tougher, long-range rails
    { id: "wingPrime", type: "wing", name: "PRIME WINGMAN", label: "WING", icon: "wing", sound: "wingCall", stat: "prime wingman",
      count: 1, secs: 20, ship: "hull_arrow", spread: 34, enterMul: 1.5,
      speed: 120, follow: 0.8, accel: 220, turn: 3.6, grip: 4.5, breakAt: 46, breakSecs: 0.8, cone: 0.2, escort: 50,
      avoid: { look: 0.75, margin: 9, speedMargin: 0.04, push: 900, hole: 2.6, beam: 12 },
      gap: 0.5, range: 170, shotSpeed: 330, dmg: 1, pierce: 1, lead: 0.8, look: "rail", hp: 1, shield: 2, r: 5,
      sig: { every: 6, dmg: 1, pierce: 2, speedMul: 1.1, lifeMul: 1.3 } },
    // the wingman flown by PULSE: small, quick and fragile, short-range twin lasers
    { id: "wingPulse", type: "wing", name: "PULSE WINGMAN", label: "WING", icon: "wing", sound: "wingCall", stat: "pulse wingman",
      count: 2, secs: 8, ship: "hull_wisp", spread: 26, enterMul: 1.6,
      speed: 160, follow: 0.8, accel: 320, turn: 5.2, grip: 6, breakAt: 30, breakSecs: 0.55, cone: 0.25, escort: 40,
      avoid: { look: 0.65, margin: 7, speedMargin: 0.05, push: 1000, hole: 2.6, beam: 12 },
      gap: 0.28, range: 100, shotSpeed: 290, dmg: 1, lead: 0.8, look: "laser", hp: 1, shield: 1, shieldRegen: 3, r: 3,
      sig: { every: 8, dmg: 1, pierce: 2, speedMul: 1.2, lifeMul: 1.6 } },
    // HOLO DECOY: a hologram of your ship stays behind (drifting on your speed x carry, slowing by drag /s)
    // for secs. Aliens, alphas and boss guns aim at it and chase it instead of you. It soaks up hp alien
    // shots, then pops (or when secs run out) as a mini nova: radius/blastSecs/push/bossDamage.
    { id: "decoy", type: "decoy", name: "HOLO DECOY", label: "DECOY", icon: "eye", sound: "holoDecoy", stat: "holo decoy",
      secs: 7, carry: 0.5, drag: 1.5, hp: 6,
      radius: 56, blastSecs: 0.35, push: 80, bossDamage: 2, blastSound: "novaPulse" },
    // STASIS FIELD: a bubble where you cast it, growing to radius px over grow s. For secs everything
    // inside (meteors, aliens, larvae, alien shots) is frozen in place; whatever drifts in freezes too.
    // The boss, its relays and pylons, alphas and comets are not caught. When it ends things move on as before.
    { id: "stasis", type: "stasis", name: "STASIS FIELD", label: "STASIS", icon: "clock", sound: "stasisField", stat: "stasis field",
      secs: 12, radius: 120, grow: 4 },
    // OVERDRIVE: for secs every main-gun shot brings the gun's signature bolt (like a weapon cache) and the gun
    // fires gapMul x as often apart; up to extraShots more of your shots may be in flight. Its shots don't charge.
    { id: "overdrive", type: "overdrive", name: "OVERDRIVE", label: "OVER", icon: "fire", sound: "overdrive", stat: "overdrive",
      secs: 5, gapMul: 0.8, extraShots: 4 },
  ],

  // ===================================================================
  // 6. ARMORY UPGRADES (bought with vault GEMS, permanent)
  // Prices are in gems. mods are per rank, like boons. atRank adds a one-off bonus
  // once that rank is reached. Rank prices: costs (a list, rank 1, 2, 3...) or
  // cost [first, step] (rank r+1 costs first + step x r), else upgradeCosts.
  // rank: the Pilot Rank that unlocks the track (shown on the PILOT page).
  // ===================================================================
  upgrades: [
    { id: "life",   name: "RESERVE FRAME",   desc: "A PERMANENT 3RD SPARE SHIP", max: 1, icon: "heart", costs: [60],
      mods: { extraLives: { add: 1 } } },
    { id: "coil",   name: "OVERDRIVE COILS", desc: "-0.5% TIME BETWEEN SHOTS",   max: 15, icon: "gap", cost: [2, 0.5],
      mods: { fireGap: { pct: -0.005 } } },
    { id: "thrust", name: "ION THRUSTERS",   desc: "+0.5% THRUST AND TOP SPEED", max: 15, icon: "speed", cost: [2, 0.5],
      mods: { thrust: { pct: 0.005 }, topSpeed: { pct: 0.005 } } },
    { id: "fuel",   name: "FUEL CELLS",      desc: "+0.5% FUEL TANK AND REFILL", max: 15, icon: "plus", cost: [2, 0.5],
      mods: { fuel: { pct: 0.005 }, fuelRegen: { pct: 0.005 } } },
    { id: "core",   name: "NOVA REACTOR",    desc: "ALL SYSTEMS: 3 FEWER BREAKS", max: 5, icon: "nova", costs: [8, 12, 18, 25, 35],
      mods: { chargeNeed: { add: -3 } } },
    { id: "focus",  name: "RESONANCE ARRAY", desc: "FASTER CHARGE; WEAPON POWER +1 AT RANK 2/4", max: 5, icon: "nova", costs: [8, 12, 18, 25, 35],
      mods: { chargeNeed: { pct: -0.015 }, abilityPower: { add: 0.5 } } },
    { id: "bay",    name: "DRONE ARRAY",     desc: "ORBITERS FIRE 0.5% FASTER", max: 15, icon: "orbit", cost: [2, 0.5],
      mods: { orbiterGap: { pct: -0.005 } } },
    { id: "gyro",   name: "VECTOR GYROS",    desc: "+0.5% TURN RATE", max: 15, icon: "orbit", rank: 22, cost: [2, 0.5],
      mods: { turnRate: { pct: 0.005 } } },
    { id: "aim",    name: "TARGETING ARRAY", desc: "+0.5% ORBITER RANGE", max: 15, icon: "beam", rank: 26, cost: [2, 0.5],
      mods: { orbiterRange: { pct: 0.005 } } },
    { id: "interest", name: "VAULT INTEREST", desc: "+1% GEMS WHEN YOU BANK", max: 10, icon: "coin", rank: 30, cost: [4, 0.6],
      mods: { bankBonus: { add: 0.01 } } },
  ],
  // GROWTH: a ship's growth (ships[].growth) multiplies what its Armory upgrades and
  // mastery perks give, but only on these stats (flight and main gun). Shields, spare
  // ships, orbiters, charge and salvage are never scaled.
  // cap: the most those scaled bonuses can add up to per stat (pct).
  // rating: the stats the Hangar's FLIGHT+GUN rating averages (vs a plain base ship
  // with a Blaster = 100; dir -1 = lower is better).
  growth: {
    stats: ["thrust", "topSpeed", "fuel", "fuelRegen", "turnRate", "fireGap", "shotLife"],
    cap: { thrust: 0.14, topSpeed: 0.14, fuel: 0.10, fuelRegen: 0.10, turnRate: 0.10, fireGap: -0.14, shotLife: 0.07 },
    rating: [["thrust", 1], ["topSpeed", 1], ["fuel", 1], ["fuelRegen", 1], ["turnRate", 1], ["drag", -1], ["gap", -1], ["range", 1]],
  },
  upgradeCosts: [5, 8, 12, 18, 25, 30, 35, 40, 45, 50],   // default gem costs for tracks without their own

  // ===================================================================
  // 7. CHARMS: bought with GEMS at the Supply Depot, for one run. Each depot stop
  // offers a few at random (AREAS.depot.charmOffer); you can fit as many as your
  // Pilot Rank gives slots (economy.socketRanks), and each one costs more than the last.
  //   gems: price in gems (+ AREAS.depot.charmStep per charm already fitted this run)
  // ===================================================================
  charms: [
    { id: "magnet",  name: "GRAVITY WELL",     gems: 5,  icon: "gem",   desc: "STRONG GEM PULL; GEMS LAST 14 SECONDS",
      mods: { gemLife: { add: 6 }, gemPickup: { add: 3 }, gemPull: { add: 220 }, gemPullCap: { pct: 0.5 } } },
    { id: "hop",     name: "GEM SYNCHRONIZER", gems: 7,  needs: "orbiters",  icon: "nova",  desc: "ONE GEM BRINGS BACK A LOST ORBITER",
      mods: { gemOrbiter: { add: -1 }, gemPull: { pct: 0.16 }, gemPullCap: { pct: 0.17 } } },
    // attack and breaker orbiters get the range and fire rate, shield orbiters the shorter cooldown
    { id: "bait",    name: "SENTINEL LINK",    gems: 8,  needs: "orbiters",  icon: "orbit", desc: "ORBITERS +10% RANGE/RATE; SHIELD CD -10%",
      mods: { orbiterGap: { pct: -0.10 }, orbiterRange: { pct: 0.10 }, orbiterCooldown: { pct: -0.10 } } },
    { id: "shatter", name: "FRACTURE ROUNDS",  gems: 6,  icon: "spark", desc: "SMALL METEORS RELEASE 2 SEEKING SHARDS",
      mods: { shatterShards: { add: 2 } } },
    // LAST LIGHT and KINETIC PLATING: their timers start ready
    { id: "lastlight", name: "LAST LIGHT",     gems: 10, icon: "heart", desc: "NEGATE ONE HIT EVERY 120 SECONDS",
      mods: { lastLight: { add: 120 } } },
    { id: "plating", name: "KINETIC PLATING",  gems: 6,  icon: "shield", desc: "RAM SMALL/MID ROCKS EVERY 12 SECONDS",
      mods: { ramCooldown: { add: 12 } } },
  ],

  // ===================================================================
  // 9. ECONOMY, PLAYER AND PROGRESSION
  // ===================================================================
  // a run is an expedition of this many sectors: beating the boss of the last one is a win, and the depot after it
  // offers GO HOME or DIVE DEEPER (as many sectors again). Keep it a multiple of the boss cycle, so it ends on the Harrow.
  // dives: the extra rules of the first expedition, dive 1, dive 2 and so on (the last row covers every deeper dive).
  //   atOnce     more aliens on screen at once than LEVELS.raiders.atOnce allows
  //   minHeat    every gate carries at least this many heat modifiers
  //   encounter  chance per sector of a random encounter beside the corner star (0: AREAS.encounterRoll decides)
  //   escort     elite aliens that fly in with each mini boss
  //   pair       true: both mini bosses lead the wave, the second one pairSecs after the first
  expedition: {
    sectors: 15, pairSecs: 4,
    dives: [
      { atOnce: 0, minHeat: 0, encounter: 0, escort: 0, pair: false },
      { atOnce: 1, minHeat: 1, encounter: 0.7, escort: 1, pair: false },
      { atOnce: 2, minHeat: 2, encounter: 0.9, escort: 0, pair: true },
    ],
  },
  player: {
    startLives: 3, maxLives: 7, extraLifeEvery: 0,        // extraLifeEvery: score per extra ship, 0 = none
    invulnSecs: 2.2, warpSecs: 0.45,                   // warpSecs: how long a WARP jump takes
    warpInvulnSecs: 1,                               // can't be hit for this long after a WARP jump lands
    // seconds you can't be hit after something saves you from a hit
    shieldInvulnSecs: 1,                             // a shield took it (ship shield, Barrier Plate, shield orbiter)
    lastLightInvulnSecs: 1.5,                        // LAST LIGHT cancelled it
    platingInvulnSecs: 0.8,                          // KINETIC PLATING rammed a meteor
    deathSecs: 1.6,                                  // after your ship blows up, before the next one (or game over)
    gameOverSecs: 1.5,                               // the game over screen ignores taps this long
    waveClearSecs: 2,                                // the pause after a wave is won
    // the next ship waits (up to maxWait s) for the middle of the screen to be clear: no meteor edge
    // within rockClear px, no raider within raiderClear px. fireDelay: s before it can shoot.
    respawn: { rockClear: 36, raiderClear: 40, mineClear: 24, maxWait: 3, fireDelay: 0.2 },
  },
  // hit sizes (px) beyond the usual ones: how close a shot or your ship must get.
  // Your ship's own size is its sprite (shipR); these are added to it.
  hits: {
    cometShot: 6,                                    // a shot this close to a comet destroys it
    cometShip: 4,                                    // added to your ship's radius (minus 1) for a comet hit
    flitterShot: 3.5,                                // a shot this close to a Flitter downs it
    flitterShip: 1,                                  // added to your ship's radius for a Flitter hit
    bossShip: -2,                                    // added to your ship's radius against a boss hull (negative = forgiving)
  },
  controls: {
    stickTurnRatio: 6 / 4.3,           // the stick turns the ship this many times its turnRate stat
    stickDead: 16, stickThrust: 22, stickFull: 34, stickMax: 38, sensitivity: 0.77,
    thrustAngle: 1.2,                  // rad: the stick only thrusts once the nose is within this of where it points
    minThrust: 0.35,                   // the least throttle a stick push past stickThrust gives (0-1)
  },

  // FUEL: throttle above `cruise` burns the tank (stats fuel and fuelRegen);
  // at or below it the tank refills. Coasting (no throttle) refills at the full
  // fuelRegen rate, low throttle at `trickle` x that. An empty tank caps the
  // throttle at `cruise`, so you can always steer and limp along. After a burn
  // the refill waits `delay` seconds. Run it dry and full burn comes back once the
  // tank is `restart` full. Below `low` the meter turns orange.
  // Braking: thrust pointed against your drift (above brakeMinSpeed px/s) burns
  // only 1 - brakeSave as much at a dead-on 180, less saving at an angle.
  fuel: { cruise: 0.5, trickle: 0.35, delay: 0.2, restart: 0.4, low: 0.25, brakeSave: 0.5, brakeMinSpeed: 10 },
  // SHIP PHYSICS. on: false = the simple model (thrust stat as px/s², hard cap at topSpeed, flat drag). on: true:
  //   * MASS: acceleration = force / mass. The thrust stat is the engine force (px/s² on a mass-1 ship),
  //     so thrust boons, Armory and growth raise the launch punch; mass is per hull below (or ships[].mass).
  //     Thrust is instant: full force the frame you push, zero the frame you let go, momentum kept.
  //   * POWER (P = F·v): no speed wall. Push along your drift and the engine gives at most power / speed,
  //     so thrust fades as you speed up. Power is worked out from the topSpeed stat (just enough to hold
  //     top speed against drag), so speed boons and Armory still set where you top out.
  //     Braking and sideways thrust are never power-limited (flip-and-burn stays full strength).
  //   * DRAG = dragLin·v + dragQuad·v² (px/s² at base drag stat; the drag stat scales both, the glide
  //     boon still lowers it, coastBrake still adds to it when coasting). Mostly quadratic, so low-speed
  //     moves stay snappy and only top-end speed bleeds off. Drag doesn't depend on mass, so heavy
  //     ships glide further and light ships stop sooner.
  //   * c: a speed of light in px/s. Relativistic momentum (p = γmv), so it is barely felt at normal
  //     speeds (γ 1.03 at 125 px/s) and only bites on black hole slingshots and wormhole boosts.
  physics: {
    on: true,
    c: 500,
    dragLin: 0.15, dragQuad: 0.007,
    mass: { light: 0.9, standard: 1, heavy: 1.2 },   // by ships[].hull; ships[].mass overrides
  },
  // flying fast pays more: [fraction of your top speed, points multiplier], fastest first
  speedBonus: [[0.8, 2], [0.6, 1.5]],
  // ability charge earned per kill (abilities never charge themselves); start: charges at the start of a run
  charge: { start: 0, meteor: 1, raider: 3, flitter: 1, comet: 2, boss: 10 },
  economy: {
    // GEMS are the one currency. Gems you pick up sit in your PURSE and are lost at game over or if you
    // quit; BANK them at a Supply Depot to move them to the VAULT, which is safe and pays the Armory and the Hangar.
    // HAUL: each depot you leave without banking adds haulStep to the next bank's multiplier, up to haulMax.
    currency: "GEMS", shop: "NOVA ARMORY", rankName: "PILOT RANK", unit: "SECTOR",
    haulStep: 0.25, haulMax: 2,
    // feats pay gems into the purse: a clean wave, a clear without thrust, and every gemsCount gems picked up in a run
    feats: { clean: 1, still: 1, gems: 2, gemsCount: 20 },
    rankBase: 200, rankStep: 60,                       // Pilot Rank r needs rankBase + rankStep x r XP
    charmRank: 4, socketRanks: [4, 12, 20],               // charm slots for a run: 1 at rank 4, 2 at 12, 3 at 20
    levelUpBoonCards: false,                           // true: run XP levels offer boon cards again (stack on the ship's boons)
    rerolls: 1,
    warp: [{ wave: 6, rank: 4, best: 10, bonus: 5000 }, { wave: 11, rank: 15, best: 15, bonus: 15000 }, { wave: 16, rank: 20, best: 20, bonus: 30000 }],
  },
  rarity: [{ name: "COMMON", col: "#9a9aa8", w: 60 }, { name: "RARE", col: "#3fa8d8", w: 30 }, { name: "EPIC", col: "#c86cff", w: 14 }],

  // ===================================================================
  // 10. ACHIEVEMENTS (score: unlocks at that score; the rest are earned
  // by the game code under the same id). goals tune the counted ones.
  // ===================================================================
  achievements: [
    { id: "bronze", name: "ROCK HOPPER", score: 10000, desc: "SCORE 10,000" },
    { id: "silver", name: "ROCK BREAKER", score: 40000, desc: "SCORE 40,000" },
    { id: "gold", name: "STAR SWEEPER", score: 100000, desc: "SCORE 100,000" },
    { id: "needle", name: "NEEDLE POINT", desc: "DOWN A STINGER" },
    { id: "gems", name: "GEM HOARDER", desc: "COLLECT 20 GEMS IN ONE GAME" },
    { id: "still", name: "SITTING DUCK", desc: "CLEAR A WAVE WITHOUT THRUSTING" },
    { id: "warps", name: "WARP JUNKIE", desc: "WARP 10 TIMES IN ONE GAME" },
    { id: "wave10", name: "DEEP SPACE", desc: "REACH WAVE 10" },
    { id: "nova", name: "NOVA BURST", desc: "BREAK 10 PIECES WITH ONE NOVA PULSE" },
    { id: "slide", name: "ROCK SLIDE", desc: "BREAK 6 PIECES WITHIN 1 SECOND" },
    { id: "streak3", name: "CLEAN SWEEP", desc: "CLEAR 3 WAVES IN A ROW WITHOUT LOSING A SHIP" },
    { id: "streak5", name: "SPOTLESS SKY", desc: "CLEAR 5 WAVES IN A ROW WITHOUT LOSING A SHIP" },
    { id: "wave20", name: "FAR OUT", desc: "REACH WAVE 20" },
    { id: "salvage", name: "SALVAGE RIGHTS", desc: "BUY AN UPGRADE AT THE SALVAGE DOCK, THEN CLEAR A WAVE" },
    { id: "fullsalvage", name: "FULLY SALVAGED", desc: "MAX EVERY SALVAGE DOCK UPGRADE, THEN CLEAR A WAVE" },
  ],
  achievementGoals: { gems: 20, warps: 10, novaPieces: 10, slideSecs: 1, slideCount: 6 },

  // ===================================================================
  // 11. TEXT: ship summaries, ship stories and ability descriptions, by id.
  // One string each, CAPS; the pixel font has A-Z 0-9 - . , ! ' : ? ( ) / + %.
  // ===================================================================
  // shipLines: one line for the Hangar and the LORE page (ids from ships, section 3)
  shipLines: {
    hull_sparrow: "STANDARD FLEET FIGHTER",
    hull_dart: "HIGH-SPEED INTERCEPTOR",
    hull_glider: "LOW-DRAG EXPLORATION FRAME",
    hull_wisp: "PRECISION STRIKE FRAME",
    hull_bulwark: "ARMORED ASSAULT FRAME",
    hull_hauler: "SALVAGE AND RESOURCE FRAME",
    hull_harbinger: "CAPTURED-TECH PROTOTYPE",
    hull_arrow: "THE ORIGINAL NOVA-FRAME",
  },

  // abilityText: desc = one line, help = the How to Play text (ids from abilities, section 5)
  abilityText: {
    nova: {
      desc: "PULLS EVERYTHING IN, THEN BLASTS IT AWAY",
      help: "YOUR FRAME DRAGS NEARBY METEORS AND ALIENS IN, THEN RELEASES A SHOCKWAVE THAT BREAKS METEORS, HURLS THE PIECES AWAY AND DESTROYS ALIENS. THE HARROW CANNOT BE PULLED." },
    warp: {
      desc: "JUMP BESIDE AN ENEMY AND BURST A MINI NOVA",
      help: "YOUR FRAME PHASE-SKIPS RIGHT NEXT TO AN ENEMY, PICKING THE CLEAREST SPOT, AND LANDS WITH A SMALL NOVA BLAST THAT BREAKS METEORS AND DESTROYS ALIENS CLOSE BY. NEEDS NO CHARGE: IT RECHARGES ON ITS OWN." },
    storm: {
      desc: "A SHARD SCREEN BLOCKS SHOTS, THEN HUNTS ENEMIES",
      help: "TEN ENERGY SHARDS CIRCLE YOUR FRAME AND BURN UP ALIEN SHOTS THAT REACH THEM, THEN LAUNCH AND HUNT ALIENS FIRST (SHIELD RELAYS AND PYLONS BEFORE ANYTHING), THEN THE BOSS, THEN METEORS." },
    lance: {
      desc: "A LONG SWEEPING BEAM THAT BURNS SHOTS AWAY",
      help: "A PIERCING BEAM LOCKS ONTO A TARGET AND FOLLOWS IT FOR A MOMENT, STRIKING EVERYTHING ON ITS LINE AND BURNING UP ALIEN SHOTS THAT CROSS IT. IT GOES FOR SHIELD RELAYS, PYLONS AND THE MAW'S METEOR FIRST. WITH NOTHING IN RANGE IT DOES NOT FIRE." },
    arc: {
      desc: "A SHIELDING FIELD ZAPS SHOTS AND CHAINS LIGHTNING",
      help: "AN ARC FIELD WRAPS YOUR FRAME FOR A FEW SECONDS AND RAISES YOUR SHIELD. ALIEN SHOTS THAT ENTER IT ARE ZAPPED, AND LIGHTNING KEEPS LEAPING FROM YOU THROUGH UP TO FOUR TARGETS, SHIELD RELAYS AND PYLONS FIRST." },
    drive: {
      desc: "BURN THROUGH THE FIELD LIKE A COMET, UNHARMED",
      help: "YOUR FRAME IGNITES AND TEARS FORWARD AT COMET SPEED. NOTHING CAN HURT YOU WHILE IT BURNS: STEER INTO METEORS, ALIENS, PYLONS AND SHOTS TO SMASH THEM. RAMMING A BOSS DEALS A HEAVY BLOW ONCE. FLYING THIS FAST PAYS SPEED BONUS POINTS." },
    wing: {
      desc: "AN ESCORT FIGHTER FLIES IN AND HUNTS ALIENS",
      help: "A SPARROW FIGHTER FLIES IN FROM THE EDGE OF THE SCREEN NEAREST YOU AND HUNTS ALIENS ON ITS OWN, MAKING ATTACK RUNS LIKE A PILOT AND BLASTING METEORS IN ITS WAY, AND STEERS CLEAR OF METEORS, THE BOSS AND SPACE HAZARDS. WITH NO ALIENS LEFT IT PATROLS AROUND YOU. WHEN ITS TIME IS UP IT FLIES OFF THE SCREEN. IT HAS A SHIELD AND CAN TAKE TWO HITS." },
    wingPrime: {
      desc: "A NOVA PRIME FLIES IN AND HUNTS ALIENS",
      help: "A NOVA PRIME FLAGSHIP FLIES IN FROM THE EDGE OF THE SCREEN NEAREST YOU AND HUNTS ALIENS ON ITS OWN. ITS RAILS PIERCE AND REACH FAR, AND EVERY FOURTH SHOT IS A NOVA BOLT. IT STEERS CLEAR OF METEORS AND SPACE HAZARDS, AND FLIES OFF WHEN ITS TIME IS UP. IT HAS TWO SHIELDS AND CAN TAKE THREE HITS." },
    wingPulse: {
      desc: "A PULSE STRIKER DARTS IN AND HUNTS ALIENS",
      help: "A PULSE STRIKE FRAME DARTS IN FROM THE EDGE OF THE SCREEN NEAREST YOU AND HUNTS ALIENS ON ITS OWN. IT IS QUICK AND SMALL, WITH FAST SHORT-RANGE TWIN LASERS, AND EVERY FIFTH SHOT IS A NOVA BOLT. IT STEERS CLEAR OF METEORS AND SPACE HAZARDS, AND FLIES OFF WHEN ITS TIME IS UP. ITS SHIELD TAKES A HIT AND RECHARGES AFTER A FEW SECONDS; A HIT WITH THE SHIELD DOWN TAKES IT OUT." },
    decoy: {
      desc: "A HOLOGRAM DRAWS FIRE, THEN BURSTS",
      help: "YOUR FRAME LEAVES A HOLOGRAM OF ITSELF BEHIND. FOR A FEW SECONDS THE ALIENS, THEIR ALPHAS AND THE BOSS'S GUNS CHASE IT AND SHOOT AT IT INSTEAD OF YOU. WHEN ITS TIME RUNS OUT, OR IT HAS SOAKED UP ENOUGH SHOTS, IT BURSTS LIKE A SMALL NOVA." },
    stasis: {
      desc: "FREEZE EVERYTHING AROUND YOU IN PLACE",
      help: "A BUBBLE OF FROZEN TIME OPENS WHERE YOU ARE. METEORS, ALIENS, LARVAE AND ALIEN SHOTS INSIDE IT STOP DEAD AND STAY STOPPED UNTIL IT FADES, AND ANYTHING THAT DRIFTS IN FREEZES TOO. YOU CAN STILL MOVE AND SHOOT. THE BOSS AND ALPHAS ARE TOO STRONG TO HOLD." },
    overdrive: {
      desc: "A SIGNATURE BOLT WITH EVERY SHOT, FASTER",
      help: "YOUR GUN RUNS HOT FOR A FEW SECONDS: A SIGNATURE BOLT LEAVES YOUR WINGS WITH EVERY SHOT AND IT FIRES MUCH FASTER. ITS SHOTS DON'T CHARGE YOUR ABILITIES." },
  },

  // shipLore: each ship's story, shown on its LORE page in the Hangar
  shipLore: {
    // SPARROW
    hull_sparrow: "THE SPARROW IS THE FIGHTER EVERY NOVA PILOT LEARNS ON, AND THE MOST COMMON FRAME IN THE FLEET. IT HAS NO SPECIAL GIFT: A SOUND HULL, HONEST ENGINES, ONE SHIELD DRONE, AN AUTOCANNON THAT FIRES STRAIGHT, FAR AND RELIABLY, AND A SKYLARK BOLT UNDER EACH WING. VETERANS STILL KEEP ONE IN THE HANGAR. A SPARROW NEVER SURPRISES ITS PILOT, AND IN THE BELT THAT IS WORTH A LOT.",

    // COMET
    hull_dart: "BUILT FOR ONE JOB: GET THERE FIRST. COMET CARRIES ENGINES TWICE THE SIZE A FRAME THIS LIGHT SHOULD, AND ITS RAPID BLASTER FIRES ROUNDS HOT ENOUGH TO PUNCH CLEAN THROUGH SMALL ROCK. TWO LEVEL II ATTACK DRONES RIDE ALONG TO FINISH WHATEVER IT STARTS. ITS PILOTS NAMED IT AFTER THE ONE THING IN THE BELT THAT MOVES FASTER, AND THEY ARE STILL TRYING TO CATCH IT. THE HULL IS PAPER-THIN, SO THE RULE IN THE COMET WING IS SIMPLE: DON'T GET HIT.",

    // WRAITH
    hull_glider: "A LONG-RANGE SCOUT THAT RUNS COLD AND QUIET, DRIFTING FOR HOURS ON A SINGLE BURN. WRAITH CREWS CHART THE DEEP FIELDS THE FLEET HAS NOT REACHED YET, AND THE PARTICLE ACCELERATOR ON ITS NOSE REACHES FARTHER THAN ANY OTHER GUN IN SERVICE. MOST WRAITH PILOTS FLY UNDER BOUNTY CONTRACT, AND THE BOUNTIES PAY FOR THE FUEL. IT CARRIES ONLY A BREAKER AND AN ATTACK DRONE, SO ITS PILOTS LEARN TO KILL FROM FAR AWAY, BECAUSE A WRAITH IS ALWAYS FAR FROM HELP.",

    // PULSE
    hull_wisp: "THE SMALLEST FRAME IN THE FLEET, AND THE MOST DANGEROUS UP CLOSE. PULSE STRIPS OUT EVERYTHING ELSE: NO DRONES, A SHORT-RANGE TWIN LASER AND A HULL SO COMPACT THAT SHOTS SLIP RIGHT PAST IT. WHAT IS LEFT IS A REACTOR THAT HOLDS EXTRA NOVA CHARGE AND A GUN THAT CYCLES FASTER THAN ANY OTHER. ITS PILOTS DIVE INTO THE THICK OF A FIELD, CRACK THE BIGGEST ROCKS APART AND ARE GONE BEFORE THE PIECES SETTLE. IT REWARDS NERVE AND PUNISHES HESITATION.",

    // AEGIS
    hull_bulwark: "WHEN A CONVOY HAS TO GET THROUGH, THE FLEET SENDS AN AEGIS AHEAD OF IT. ITS ARMOR IS LAYERED THREE PLATES DEEP, ITS SHIELD SHRUGS OFF THE FIRST BLOW OF EVERY WAVE, AND TWO LEVEL II SHIELD DRONES KEEP THAT SHIELD CHARGED. THE REPEATER UNDER ITS NOSE NEVER GOES QUIET, AND ITS ROUNDS PIERCE SMALL ROCK. ALL THAT ARMOR MAKES IT HEAVY, BUT AN AEGIS DOES NOT NEED TO DODGE WHAT IT CAN SIMPLY OUTLAST. ITS PILOTS ARE ALWAYS THE LAST TO LEAVE A FIGHT.",

    // STARFORGE
    hull_hauler: "A MINING HAULER THAT NEVER MEANT TO BE A WARSHIP. STARFORGE CREWS CUT ORE FROM THE BELT AND PRY THE GEMS OUT OF IT ON BOARD, AND THE WHOLE FLEET RUNS ON WHAT THEY BRING HOME. ITS MINING LASER SPLITS ROCK, TWO LEVEL II BREAKERS CLEAR A PATH AHEAD, AND A WIDE SALVAGE BAY PULLS IN GEMS OTHER SHIPS WOULD MISS. IT IS THE SLOWEST FRAME IN THE FLEET. ALIENS LEARN, USUALLY TOO LATE, THAT SLOW DOES NOT MEAN DEFENSELESS.",

    // HARBINGER
    hull_harbinger: "NO ONE IN THE FLEET DESIGNED THE HARBINGER. IT WAS PIECED TOGETHER FROM THE WRECKS OF THE HARROW, AROUND A CORE THAT STILL HUMS WITH THE RELAY SIGNAL THAT CALLED ITS SHIELDS. THE HUNTER CANNON LEARNED FROM THE HARROW TOO: THE BOLTS UNDER ITS WINGS PICK THEIR OWN TARGETS. ONLY A FEW PILOTS HAVE FLOWN ONE, AND THEY ALL SAY THE SAME THING: IT FEELS LIKE THE SHIP IS LISTENING FOR SOMETHING.",

    // NOVA PRIME
    hull_arrow: "THE FIRST FRAME EVER BUILT AROUND A NOVA CORE, AND STILL THE FLAGSHIP OF THE FLEET. EVERY OTHER NOVA-FRAME WAS DRAWN FROM ITS BLUEPRINTS. WHEN THE HARROW FIRST TORE THROUGH THE OUTER BELT, IT WAS PRIME THAT HELD THE LINE UNTIL THE REST OF THE FLEET COULD FORM UP BEHIND IT, AND IT WAS BROKEN APART DOING IT. ITS PIECES DRIFT IN THE DEEP SECTORS NOW, AND THE ALIENS CARRY THEM AS TROPHIES. NO YARD CAN FORGE THEM AGAIN. TAKE THEM BACK ONE BY ONE AND THE FLAGSHIP FLIES ONCE MORE. WHOEVER FLIES IT LEADS.",
  },
};
