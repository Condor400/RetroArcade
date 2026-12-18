"use strict";
/* =====================================================================
   NOVA — GAME CONFIG
   ---------------------------------------------------------------------
   Tuning and content. The game code only reads it, so you can balance
   and add content without touching gameplay code. The other data files:
     palette.js   colors and sector palettes
     sprites.js   every sprite, menu icon and ability slot art
     sounds.js    the sound FX library (ships pick their sounds by name)
     enemies.js   raiders, the boss, comets, Flitters and orbiters
     levels.js    the meteor field and how waves grow

   QUICK MAP
     0. pixelScale      how big one game pixel is on screen
     1. stats           base ship stats (every ship starts here)
     2. boons           stat modifiers that ships are built from
     3. ships           the Hangar: each ship = sprite + sounds + cost + boons
     4. weapons         main gun and projectile types (+ how they look)
     5. abilities       the touchpad ability slot (Nova Pulse etc.)
     6. upgrades        Armory tracks bought with vault gems
        growth          how much each ship gains from the Armory and mastery
     7. charms          Armory modules (also stat modifiers)
     9. economy         player, controls, points, gems, Pilot Rank
    10. achievements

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
  pixelScale: 2,                    // (was 1.5; 2 from Dec 15 2026 playtest: fast Needles looked steppy)

  // balance tag: bump it with each balance pass so run stats group by it (the run's ver starts "b<n>-")
  balance: 43,

  // ===================================================================
  // 1. BASE SHIP STATS
  // Every ship starts from these values, then its boons are applied.
  // They are deliberately modest: the boons are what make a ship strong.
  // label: shown in the Hangar stat line and the balancing table.
  // ===================================================================
  stats: {
    // flight
    thrust:       { base: 112,  min: 20,  label: "THRUST" },     // px/s² at full thrust (raised with the fuel tank, Dec 2026: was 100)
    topSpeed:     { base: 116,  min: 30,  label: "SPEED" },      // px/s (was 105)
    fuel:         { base: 4.2,  min: 0.5, label: "FUEL" },       // the tank: seconds of full throttle (see fuel below; was 2.4, Dec 15 playtest: dry half the run)
    fuelRegen:    { base: 1.7,  min: 0.1 },                     // tank refilled per second while coasting (in seconds of full throttle; was 0.8, then 1.4 to b3)
    turnRate:     { base: 4.3,  min: 1,   label: "TURN" },       // rad/s (touch steering turns x controls.stickTurnRatio)
    drag:         { base: 0.5,  min: 0.1, label: "DRAG" },       // speed lost per second; lower = longer drift (b4: was 0.6, more glide on every ship)
    coastBrake:   { base: 0,    min: 0 },                       // extra drag while not thrusting (0.3 = +30%)
    hitRadius:    { base: 4.2,  min: 2,   label: "SIZE" },       // px; smaller is harder to hit
    // main gun
    fireGap:      { base: 0.28, min: 0.125, label: "FIRE GAP" }, // seconds between shots
    shots:        { base: 2,    min: 1, round: "round", label: "SHOTS" },   // your shots on screen at once
    shotSpeed:    { base: 230,  min: 60 },                      // px/s
    shotLife:     { base: 0.6,  min: 0.15, label: "RANGE" },     // seconds a shot flies (range = speed x life)
    damage:       { base: 1,    min: 1, round: "floor" },       // main gun damage per hit
    pierce:       { base: 0,    min: 0 },                       // > 0: shots fly through small meteors
    // ability slot
    charges:      { base: 1,    min: 1, round: "round", label: "CHARGES" },  // ability charges held at once
    chargeNeed:   { base: 44,   min: 22, round: "floor" },      // breaks (kill points) to fill one charge (b4: was 40, min 18: abilities stay strong, used less often)
    abilityPower: { base: 1,    min: 1, round: "floor" },       // damage of Photon Lance, Storm shards, Arc and Comet Drive on raiders
    // defense
    shield:       { base: 0,    min: 0 },                       // > 0: a shield takes the first hit each wave
    extraLives:   { base: 0,    min: 0, round: "round" },       // spare ships on top of economy.startLives
    ramCooldown:  { base: 0,    min: 0 },                       // > 0: ram small/medium meteors safely, every N s (b4: depot item, no longer a charm)
    lastLight:    { base: 0,    min: 0 },                       // > 0: negate one hit every N seconds (b4: depot item, no longer a charm)
    // drones
    orbiterGap:   { base: 0.85, min: 0.2 },                     // seconds between orbiter shots
    orbiterRange: { base: 115,  min: 20 },                      // px
    orbiterShotSpeed: { base: 230, min: 60 },                   // px/s
    orbiterCooldown: { base: 1, min: 0.2 },                     // x a power orbiter's cooldown (shield recharge)
    // salvage
    gemChance:    { base: 0.05, min: 0, max: 1 },               // chance a small meteor leaves a gem (bigger ones never do)
    gemPoints:    { base: 150,  min: 0, round: "round" },
    gemLife:      { base: 12,   min: 1 },                       // seconds before a gem fades (was 8: 70 of 185 faded in the Dec 15 playtest)
    gemPickup:    { base: 7,    min: 2 },                       // pickup radius, px
    gemPull:      { base: 0,    min: 0 },                       // > 0: gems accelerate toward you (px/s²)
    gemPullCap:   { base: 90,   min: 0 },                       // top speed of pulled gems
    gemOrbiter:   { base: 2,    min: 1, round: "round" },       // gems that bring back one orbiter lost this sector
    // scoring and specials
    chainChance:  { base: 0,    min: 0, max: 1 },               // chance a broken big meteor's piece also crumbles
    raiderPoints: { base: 1,    min: 0 },                       // raider points multiplier
    raiderGem:    { base: 0,    min: 0, max: 1 },               // extra chance a raider drops a gem (b3: was "any > 0 = always", 494 of 756 gems)
    needleBonus:  { base: 0,    min: 0 },                       // extra points for a Needle
    shatterShards:{ base: 0,    min: 0, round: "round" },       // seeking sparks from each small meteor you break
    raiderDelay:  { base: 1,    min: 0.2 },                     // multiplier on the time between raider arrivals
    bankBonus:    { base: 0,    min: 0 },                       // extra gems when you bank at a depot (0.1 = +10%; Vault Interest)
  },

  // ===================================================================
  // 2. BOONS — the building blocks of every ship
  // mods are PER LEVEL. max caps the level a ship (or a level-up card)
  // can give. Steps are small and ceilings high (Connor, Dec 14 2026):
  // a ship's level sets how much of a boon it has. rar: card rarity (0 common, 1 rare, 2 epic), rank: Pilot
  // Rank needed before it can show up as a level-up card.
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
    { id: "bounty",  name: "RAIDER CONTRACT", lines: ["RAIDERS +25%", "+5% GEM DROP"], max: 6, rar: 1, rank: 6, icon: "coin",
      mods: { raiderPoints: { pct: 0.25 }, raiderGem: { add: 0.05 } } },
  ],

  // ===================================================================
  // 3. SHIPS (the Nova Fleet in the Hangar)
  // The first ship is the free starter; the others are rebuilt from salvaged
  // parts (b41: blueprints in data/salvage.js), not bought. A ship is: its sprite (in
  // sprites.js), which weapon it fires, its boons
  // { boonId: level }, its orbiters and its hull class.
  //   orbiters  up to 4 orbiters (types and levels in data/enemies.js), all
  //             launched with the ship: ["attack1", "breaker1"], ["shield2", "shield2"]...
  //             Each does its own job; there are no pair bonuses.
  //   hull      "light", "standard" or "heavy": picks its engine, warp, hit and
  //             death sounds (HULL_SOUNDS in sounds.js). Its gun sound comes
  //             from its weapon (weapons below).
  //   lore      the ship's story, shown on its LORE page in the Hangar
  //             (one string, CAPS; the pixel font has A-Z 0-9 - . , ! ' : ? ( ) / + %).
  //   growth    x how much this ship gains from Armory upgrades and mastery perks,
  //             on the growth stats only (see growth after the upgrades). 1 = normal.
  //             Nova Prime starts average and grows the most; the strong starters grow slower.
  //   abilities [button 1, button 2]: the ship's two ability ids (section 5). Fixed per
  //             ship for balance (b17, Connor); there is no ability picker. Picks:
  //             PRIME nova+warp (the flagship gets the strongest), COMET drive+warp (fast
  //             nose-first striker: rams through with Comet Drive, warps in; b29), WRAITH lance+storm (kills from range),
  //             PULSE nova+warp (b20, Connor: dives in, pulses, warps out), AEGIS lance+arc (boss
  //             hitters for the heavy frame), STARFORGE storm+warp (storm shards hunt rock;
  //             warp makes up for the slowest hull).
  // Optional mods are ship-only quirks/drawbacks, like a boon's mods.
  // ===================================================================
  ships: [
    { id: "hull_arrow", name: "NOVA PRIME", cost: 0, growth: 1.35, cls: "CORE", lines: ["THE ORIGINAL NOVA-FRAME"],
      weapon: "nova", abilities: ["nova", "warp"],        // b21: NOVA CANNON (was the Blaster)
      boons: { engine: 2, velocity: 2, gyro: 2, glide: 2, rapid: 2, barrel: 1, range: 2, novac: 1, shield: 1, compact: 2 },   // b26: compact 2 = SIZE 3.8, second smallest after Pulse (Connor)
      sprite: "ship_arrow", orbiters: ["attack1", "breaker1"], hull: "standard",
      mods: { turnRate: { pct: 0.12 } },                  // b8: snappier flips for the stock ship (Connor: clunky changing direction)
      lore: "THE FIRST FRAME EVER BUILT AROUND A NOVA CORE, AND STILL THE FLAGSHIP OF THE FLEET. EVERY OTHER NOVA-FRAME WAS DRAWN FROM ITS BLUEPRINTS. PRIME HAS NO SINGLE GIFT: IT FLIES, FIGHTS AND SHIELDS ITSELF A LITTLE BETTER THAN IT SHOULD, AND IT CARRIES ONE ATTACK DRONE AND ONE BREAKER SO IT IS NEVER CAUGHT ALONE. WHEN THE HARROW FIRST TORE THROUGH THE OUTER BELT, IT WAS PRIME THAT HELD THE LINE UNTIL THE REST OF THE FLEET COULD FORM UP BEHIND IT. THE FLEET STILL FORMS UP ON PRIME. WHOEVER FLIES IT LEADS." },
    { id: "hull_dart", name: "COMET", growth: 0.8, cls: "FLEET", lines: ["HIGH-SPEED INTERCEPTOR"],
      weapon: "rapid", abilities: ["drive", "warp"],          // b29: Comet Drive (was Plasma Volley)
      boons: { engine: 8, velocity: 8, gyro: 4, glide: 4, rapid: 4, barrel: 1, range: 2, pierce: 1 },
      sprite: "ship_dart", orbiters: ["attack2", "attack2"], hull: "light",
      lore: "BUILT FOR ONE JOB: GET THERE FIRST. COMET CARRIES ENGINES TWICE THE SIZE A FRAME THIS LIGHT SHOULD, AND ITS RAPID BLASTER FIRES ROUNDS HOT ENOUGH TO PUNCH CLEAN THROUGH SMALL ROCK. TWO LEVEL II ATTACK DRONES RIDE ALONG TO FINISH WHATEVER IT STARTS. ITS PILOTS NAMED IT AFTER THE ONE THING IN THE BELT THAT MOVES FASTER, AND THEY ARE STILL TRYING TO CATCH IT. THE HULL IS PAPER-THIN, SO THE RULE IN THE COMET WING IS SIMPLE: DON'T GET HIT." },
    { id: "hull_glider", name: "WRAITH", growth: 0.85, cls: "FLEET", lines: ["LOW-DRAG EXPLORATION FRAME"],
      weapon: "accelerator", abilities: ["lance", "storm"],
      boons: { engine: 2, velocity: 2, gyro: 4, glide: 8, barrel: 1, range: 6, gemluck: 2, bounty: 2 },
      sprite: "ship_glider", orbiters: ["breaker1", "attack1"], hull: "light",          // b4: shield drone taken off (was the strongest defence combo)
      lore: "A LONG-RANGE SCOUT THAT RUNS COLD AND QUIET, DRIFTING FOR HOURS ON A SINGLE BURN. WRAITH CREWS CHART THE DEEP FIELDS THE FLEET HAS NOT REACHED YET, AND THE PARTICLE ACCELERATOR ON ITS NOSE REACHES FARTHER THAN ANY OTHER GUN IN SERVICE. MOST WRAITH PILOTS FLY UNDER RAIDER CONTRACT, AND THE BOUNTIES PAY FOR THE FUEL. IT CARRIES ONLY A BREAKER AND AN ATTACK DRONE, SO ITS PILOTS LEARN TO KILL FROM FAR AWAY, BECAUSE A WRAITH IS ALWAYS FAR FROM HELP." },
    { id: "hull_wisp", name: "PULSE", growth: 1.05, cls: "FLEET", lines: ["PRECISION STRIKE FRAME"],
      weapon: "twin", abilities: ["nova", "warp"],
      boons: { engine: 4, velocity: 4, gyro: 6, brake: 2, compact: 6, rapid: 6, barrel: 2, novac: 2, chain: 2 },
      mods: { shotLife: { pct: -0.30 } },            // drawback: short range
      sprite: "ship_wisp", orbiters: [], hull: "light",
      lore: "THE SMALLEST FRAME IN THE FLEET, AND THE MOST DANGEROUS UP CLOSE. PULSE STRIPS OUT EVERYTHING ELSE: NO DRONES, A SHORT-RANGE TWIN LASER AND A HULL SO COMPACT THAT SHOTS SLIP RIGHT PAST IT. WHAT IS LEFT IS A REACTOR THAT HOLDS EXTRA NOVA CHARGE AND A GUN THAT CYCLES FASTER THAN ANY OTHER. ITS PILOTS DIVE INTO THE THICK OF A FIELD, CRACK THE BIGGEST ROCKS APART AND ARE GONE BEFORE THE PIECES SETTLE. IT REWARDS NERVE AND PUNISHES HESITATION." },
    { id: "hull_bulwark", name: "AEGIS", growth: 0.9, cls: "FLEET", lines: ["ARMORED ASSAULT FRAME"],
      weapon: "repeater", abilities: ["lance", "arc"],
      boons: { barrel: 1, pierce: 1, shield: 1, novac: 1, chain: 2 },
      mods: { thrust: { pct: -0.05 }, topSpeed: { pct: -0.05 }, hitRadius: { add: 0.8 } },   // drawback: heavy; b26: SIZE 5.0 to match its 13x13 sprite (Connor)
      sprite: "ship_bulwark", orbiters: ["shield2", "shield2", "attack1"], hull: "heavy",
      lore: "WHEN A CONVOY HAS TO GET THROUGH, THE FLEET SENDS AN AEGIS AHEAD OF IT. ITS ARMOR IS LAYERED THREE PLATES DEEP, ITS SHIELD SHRUGS OFF THE FIRST BLOW OF EVERY WAVE, AND TWO LEVEL II SHIELD DRONES KEEP THAT SHIELD CHARGED. THE REPEATER UNDER ITS NOSE NEVER GOES QUIET, AND ITS ROUNDS PIERCE SMALL ROCK. ALL THAT ARMOR MAKES IT HEAVY, BUT AN AEGIS DOES NOT NEED TO DODGE WHAT IT CAN SIMPLY OUTLAST. ITS PILOTS ARE ALWAYS THE LAST TO LEAVE A FIGHT." },
    { id: "hull_hauler", name: "STARFORGE", growth: 0.85, cls: "FLEET", lines: ["SALVAGE AND RESOURCE FRAME"],
      weapon: "mining", abilities: ["storm", "warp"],
      boons: { barrel: 1, pierce: 1, shield: 1, novac: 1, gemluck: 6, salvage: 4 },
      mods: { thrust: { pct: -0.12 }, topSpeed: { pct: -0.12 }, hitRadius: { add: 0.8 } },   // drawback: slow hauler; b26: SIZE 5.0 to match its 13x13 sprite (Connor)
      sprite: "ship_hauler", orbiters: ["breaker2", "breaker2", "shield1", "attack1"], hull: "heavy",
      lore: "A MINING HAULER THAT NEVER MEANT TO BE A WARSHIP. STARFORGE CREWS CUT ORE FROM THE BELT AND PRY THE GEMS OUT OF IT ON BOARD, AND THE WHOLE FLEET RUNS ON WHAT THEY BRING HOME. ITS MINING LASER SPLITS ROCK, TWO LEVEL II BREAKERS CLEAR A PATH AHEAD, AND A WIDE SALVAGE BAY PULLS IN GEMS OTHER SHIPS WOULD MISS. IT IS THE SLOWEST FRAME IN THE FLEET. RAIDERS LEARN, USUALLY TOO LATE, THAT SLOW DOES NOT MEAN DEFENSELESS." },
    // b43: the first PROTOTYPE (salvage phase 4). Never sold or fabricated whole: its HARROW CORE
    // drops only from the Harrow after wave 15 (data/salvage.js). Reverse-engineered from the
    // Harrow's relay tech: a HUNTER CANNON whose every 3rd shot seeks, plus Nova Pulse + Arc.
    { id: "hull_harbinger", name: "HARBINGER", growth: 1.1, cls: "PROTOTYPE", lines: ["CAPTURED-TECH PROTOTYPE"],
      weapon: "hunter", abilities: ["nova", "arc"],
      boons: { engine: 4, velocity: 4, gyro: 4, glide: 4, rapid: 2, barrel: 1, range: 2, novac: 1, chain: 2 },
      sprite: "ship_harbinger", orbiters: ["attack2", "shield1"], hull: "standard",
      lore: "NO ONE IN THE FLEET DESIGNED THE HARBINGER. IT WAS PIECED TOGETHER FROM THE WRECKS OF THE HARROW, AROUND A CORE THAT STILL HUMS WITH THE RELAY SIGNAL THAT CALLED ITS SHIELDS. THE HUNTER CANNON LEARNED FROM THE HARROW TOO: EVERY THIRD BOLT PICKS ITS OWN TARGET. ONLY A FEW PILOTS HAVE FLOWN ONE, AND THEY ALL SAY THE SAME THING: IT FEELS LIKE THE SHIP IS LISTENING FOR SOMETHING." },
  ],

  // ===================================================================
  // 4. WEAPONS — projectile types
  // A ship's `weapon` is its main gun. Gun stats (fire gap, speed, range,
  // damage, shots on screen) come from the ship's stats; the weapon
  // shapes them: count/spread make a fan, speedMul/lifeMul/gapMul scale
  // the stats, look picks how it is drawn (see looks). sound: what it
  // sounds like when it fires (a name from sounds.js).
  // chargesAbility: false = its kills do not charge the ability slot.
  // To add a weapon type: add an entry here, then set weapon: "<id>" on a ship.
  // ===================================================================
  weapons: {
    // Each gun plays its own way (Dec 2026, Connor: no more every ship a full-auto spray).
    // Still one bolt per shot: no twin or spread main guns (count 1, spread 0).
    //   speedMul / lifeMul / gapMul: x the ship's shotSpeed / shotLife / fireGap
    //   (range = speed x life, so a fast bolt with a short life can still reach far)
    //   tag: one line for the Hangar   look: how the bolt is drawn (looks below)
    // Traits (all optional):
    //   pierceHits  the bolt keeps going through this many kills (meteors or raiders)
    //   closeSecs + closeDmg   extra damage to raiders and bosses while the bolt is this young (point blank)
    //   heavyDmg    extra damage to bosses and elite raiders
    //   crumble     chance a big or mid meteor it breaks also crumbles one piece
    //   gemMul      x gem chance from small meteors it breaks
    //   alternate   px: shots leave from left and right of the nose in turn
    //   charged     every Nth shot is a charged bolt with its own numbers (NOVA CANNON):
    //               every, look, sound, speedMul/lifeMul (x the gun's), dmg (+ vs raiders/bosses),
    //               pierceHits, pad (px added to its hit size), burst (impact flash color),
    //               name (shown in the Hangar), and overrides of the gun's crumble / gemMul,
    //               splash (px: small meteors in it break, raiders in it take 1 damage)
    // b22 (Connor: "every other weapon should be almost as good as" the Nova Cannon): every gun
    // has a signature shot now. The Nova Bolt stays the best all-round one.
    blaster:     { name: "BLASTER",       tag: "BALANCED ALL-ROUNDER", count: 1, spread: 0, speedMul: 1, lifeMul: 1, gapMul: 1,
                   look: "bolt", sound: "laserPulse" },
    // COMET: every 6th shot a HOT ROUND, a long white-hot streak: much faster, +1 damage, bigger hit
    rapid:       { name: "RAPID BLASTER", tag: "6TH SHOT: HOT ROUND", count: 1, spread: 0, speedMul: 1.1, lifeMul: 0.75, gapMul: 0.72,
                   look: "needle", sound: "rapidBlaster",
                   charged: { every: 6, name: "HOT ROUND", look: "hotRound", sound: "hotRound", speedMul: 1.35, lifeMul: 1.1, dmg: 1, pad: 1, burst: "#ffb43a" } },
    // WRAITH: every 3rd shot an OVERCHARGED RAIL: +1 damage and flies through 3 kills (normal shots 1)
    accelerator: { name: "ACCELERATOR",   tag: "PIERCE 1, 3RD: RAIL X3", count: 1, spread: 0, speedMul: 1.6, lifeMul: 0.7, gapMul: 1.5,
                   pierceHits: 1, look: "rail", sound: "particleAccelerator",
                   charged: { every: 3, name: "OVERCHARGED RAIL", look: "overRail", sound: "overRail", speedMul: 1.15, lifeMul: 1.1, dmg: 1, pierceHits: 3, pad: 0.5, burst: "#62eaff" } },
    // PULSE: every 4th shot a NOVA BOLT (b25, Connor: "give nova bolt to Pulse, same range"; was
    // the Pulse Orb). speedMul/lifeMul make it fly as fast and as far as Prime's nova bolt
    // despite Pulse's short gun (Prime 230x1.76 px/s x 0.72x0.805 s = ~235 px; Pulse 230x1.15x1.53 x 0.42x1.38).
    // Same +1 damage, pierce 2, hit size; every 4th (Prime every 3rd) so the Nova Cannon stays the best.
    twin:        { name: "TWIN LASER",    tag: "CLOSE +1, 4TH: NOVA BOLT", count: 1, spread: 0, speedMul: 1.15, lifeMul: 1, gapMul: 0.85,
                   closeSecs: 0.16, closeDmg: 1, alternate: 2, look: "laser", sound: "twinLaser",
                   charged: { every: 4, name: "NOVA BOLT", look: "novaBolt", sound: "novaBolt", speedMul: 1.53, lifeMul: 1.38, dmg: 1, pierceHits: 2, pad: 1.5, burst: "#b48cff" } },
    // AEGIS: every 4th shot a FLAK SHELL: bursts on impact, breaking small meteors and hitting
    // raiders round it for 1 (the heavy bonus still applies to what it hits)
    // b27 (Connor: the large ships' guns reach farther, fire slower, slower bolts): range x1.4
    // (0.75 x 1.75 = 1.31, was 0.85 x 1.1 = 0.94), gap 1.3 -> 1.45
    repeater:    { name: "REPEATER",      tag: "+1 BOSS, 4TH: FLAK SHELL", count: 1, spread: 0, speedMul: 0.75, lifeMul: 1.75, gapMul: 1.45,
                   heavyDmg: 1, look: "slug", sound: "heavyRepeater",
                   charged: { every: 4, name: "FLAK SHELL", look: "shell", sound: "flakShell", pad: 1, splash: 18, burst: "#ff7a2a" } },
    // b21 (Connor: Nova Prime needs a better weapon). Light bolts a touch slower than the
    // Blaster, and every 4th shot is a NOVA BOLT: bigger, faster, +1 damage on raiders and
    // bosses, flies through one kill. About Blaster strength on a fresh ship; Prime's growth
    // (fire gap up to -40%) brings the nova bolts faster and faster late.
    // b24 (Connor: "whatever weapon/projectile that is on the Wraith, put it on Nova Prime"):
    // the normal shots are now the Wraith's rail (same look, sound, speed and range, fire gap x1.35 vs its 1.5,
    // pierce 1); the NOVA BOLT stays, every 3rd shot (the slower gap made every 4th too rare),
    // and flies through 2 kills so it still out-pierces the plain rail.
    // b27 (Connor): nova bolt every other shot, fire rate down to the Wraith's (gapMul 1.6:
    // Prime 0.263 x 1.6 = 0.42 s, Wraith 0.28 x 1.5 = 0.42 s).
    nova:        { name: "NOVA CANNON",   tag: "RAIL, EVERY 2ND: NOVA BOLT", count: 1, spread: 0, speedMul: 1.6, lifeMul: 0.7, gapMul: 1.6,
                   pierceHits: 1, look: "rail", sound: "particleAccelerator",
                   charged: { every: 2, name: "NOVA BOLT", look: "novaBolt", sound: "novaBolt", speedMul: 1.1, lifeMul: 1.15, dmg: 1, pierceHits: 2, pad: 1.5, burst: "#b48cff" } },
    // b43 HARBINGER (prototype): light bolts, and every 3rd shot a HUNTER BOLT that turns toward
    // the nearest raider, Flitter, comet or boss (seek: range px, turn rad/s), +1 damage, flies through one kill
    hunter:      { name: "HUNTER CANNON", tag: "3RD SHOT: HUNTER BOLT SEEKS", count: 1, spread: 0, speedMul: 1.05, lifeMul: 0.9, gapMul: 1.1,
                   look: "bolt", sound: "laserPulse",
                   charged: { every: 3, name: "HUNTER BOLT", look: "novaBolt", sound: "novaBolt", speedMul: 0.95, lifeMul: 1.6, dmg: 1, pierceHits: 1, pad: 1, burst: "#d58cff",
                              seek: { range: 140, turn: 4.5 } } },
    // b27 (Connor, large ships): range x1.4 (0.7 x 1.85 = 1.3, was 0.8 x 1.15 = 0.92), gap 1.15 -> 1.35
    mining:      { name: "MINING LASER",  tag: "GEMS+, 4TH: CORE DRILL", count: 1, spread: 0, speedMul: 0.7, lifeMul: 1.85, gapMul: 1.35,
                   crumble: 0.35, gemMul: 1.5, look: "ore", sound: "miningLaser",
                   // STARFORGE: every 4th shot a CORE DRILL: bores through 2 meteors or raiders, always
                   // crumbles a piece, x2.5 gems
                   charged: { every: 4, name: "CORE DRILL", look: "drill", sound: "coreDrill", speedMul: 0.9, lifeMul: 1.2, pierceHits: 2, pad: 1, crumble: 1, gemMul: 2.5, burst: "#ffcf5a" } },
  },
  // how projectiles are drawn: style "bolt" (2px head + trail pixel), "plasma" (bright head, tail) or "dot"
  // colors: "#rrggbb", "player" (NOVA cyan), "pal.<key>" (the wave's palette), "violet"
  looks: {
    bolt:   { style: "bolt",   head: "#ffffff", trail: "pal.plHi" },
    drone:  { style: "dot",    head: "player" },
    spark:  { style: "dot",    head: "player" },
    plasma: { style: "plasma", head: "#ffffff", mid: "violet", tail: "player" },
    // the guns' own bolts (Dec 2026): streak = a line behind the head (len px, w = head size)
    needle: { style: "streak", head: "#fff6a0", trail: "#ffb43a", len: 4, w: 1 },
    rail:   { style: "streak", head: "#ffffff", trail: "#62eaff", len: 9, w: 1, glow: "#2a7cff" },
    laser:  { style: "streak", head: "#ffd0ff", trail: "#ff4fd8", len: 5, w: 2 },
    slug:   { style: "slug",   head: "#ffffff", mid: "#ff9a3a", trail: "#a04010" },
    novaSpark: { style: "streak", head: "#e8f4ff", trail: "#8a7cff", len: 3, w: 1 },
    novaBolt:  { style: "nova", core: "#ffffff", mid: "#7fe8ff", glow: "#a070ff", trail: "#6a4cff" },
    hotRound:  { style: "streak", head: "#ffffff", trail: "#ffb43a", len: 9, w: 2, glow: "#ff6a10" },
    overRail:  { style: "rail2", head: "#ffffff", trail: "#62eaff", glow: "#2a7cff", len: 16 },
    pulseOrb:  { style: "ring", core: "#ffffff", ring: "#ff4fd8", glow: "#ff9af0" },
    shell:     { style: "shell", head: "#ffffff", mid: "#ff9a3a", glow: "#ff4a10", trail: "#a04010" },
    drill:     { style: "drill", head: "#fff2b0", mid: "#ffcf5a", trail: "#c87a10" },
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
  // Abilities are NOT picked by the player (Dec 2026, Connor): every ship carries a fixed
  // pair, ships[].abilities in section 3, one on each controller button. Each button keeps
  // its own charges (every kill charges both); using one never spends the other's.
  // icon: menu icon (ICONS); its touchpad art is ABILITY_ART[id] in sprites.js.
  // sound: a name from sounds.js. desc: one line for the Hangar; help: the How to Play text.
  // Charges come from the charges/chargeNeed stats and economy.charge.
  // ===================================================================
  // b19: weapon power (abilityPower, Resonance Array) above 1 adds this much at most to the
  // bossDamage of Nova Pulse, Shard Storm (per shard), Arc and Warp's mini nova, so every ship's
  // pair gains from it (Lance, shards, Arc and Comet Drive already deal weapon power to raiders).
  // Warp's cooldown scales with chargeNeed / its base (see warpGap in game/player.js).
  abilityBoss: { powerCap: 2 },
  abilities: [
    { id: "nova", type: "pulse", name: "NOVA PULSE", label: "NOVA", icon: "nova", sound: "novaPull", stat: "nova ring",
      desc: "PULLS EVERYTHING IN, THEN BLASTS IT AWAY",
      help: "YOUR FRAME DRAGS NEARBY METEORS AND RAIDERS IN, THEN RELEASES A SHOCKWAVE THAT BREAKS METEORS, HURLS THE PIECES AWAY AND DESTROYS RAIDERS. THE HARROW CANNOT BE PULLED.",
      // pull (b4: radius was 110; the blast radius stays): everything within pullRadius (except the Harrow) is dragged in for pullSecs at up to
      // pullSpeed px/s and held just outside the orbiter ring (+ holdGap px), so nothing touches you.
      pullRadius: 92, pullSecs: 0.8, pullSpeed: 170, holdGap: 4,
      // blast: a ring to radius px in secs; broken meteors' pieces fly outward with push px/s extra
      radius: 120, secs: 0.6, push: 45, bossDamage: 5, blastSound: "novaPulse",
      safeAfter: 0.3 },                               // b17 (Connor died pulling things in too fast): no hits during the pull and blast, then this long
    // b17 (Connor: rework or buff warp): it now jumps next to an enemy and lands with a mini nova.
    // Target: the enemy (raider, Flitter, else the boss) with the clearest landing spot, preferring
    // spots whose blast catches more enemies; landGap px from its edge. No enemy on screen: the
    // safest spot, as before. The mini nova is a blast only (no pull): radius/secs/push/bossDamage.
    { id: "warp", type: "warp", name: "PHASE WARP", label: "WARP", icon: "warp", stat: "warp",
      desc: "JUMP BESIDE AN ENEMY AND BURST A MINI NOVA",
      help: "YOUR FRAME PHASE-SKIPS RIGHT NEXT TO AN ENEMY, PICKING THE CLEAREST SPOT, AND LANDS WITH A SMALL NOVA BLAST THAT BREAKS METEORS AND DESTROYS RAIDERS CLOSE BY. NEEDS NO CHARGE: IT RECHARGES ON ITS OWN.",
      cooldown: 21,                                   // seconds; no charges (the ship's "boost" sound plays). b23: 15 -> 21 (used 211 times vs Nova's 142 in 12 b22 runs)
      landGap: 16, radius: 52, secs: 0.35, push: 40, bossDamage: 2, blastSound: "novaPulse" },
    // b29 (Connor: Nova Pulse and Warp outclassed the rest): Storm, Lance and Arc now also guard
    // against raider shots and go for the boss mechanics first; Comet Drive replaces Plasma Volley.
    // storm: 10 shards circle the ship as a screen for guardSecs (guardGap px outside the orbiter
    // ring, guardSpin rad/s), burning up any raider shot within blockR px (that shard launches at
    // once). Then they launch stagger s apart and hunt raiders (relays/pylons first), Flitters,
    // the boss (bossHits per storm), then meteors. Raiders take weapon power per shard.
    { id: "storm", type: "seekers", name: "SHARD STORM", label: "STORM", icon: "split", sound: "shardStorm", stat: "shard storm",
      desc: "A SHARD SCREEN BLOCKS SHOTS, THEN HUNTS ENEMIES",
      help: "TEN ENERGY SHARDS CIRCLE YOUR FRAME AND BURN UP RAIDER SHOTS THAT REACH THEM, THEN LAUNCH AND HUNT RAIDERS FIRST (SHIELD RELAYS AND PYLONS BEFORE ANYTHING), THEN THE BOSS, THEN METEORS.",
      count: 10, guardSecs: 2.5, guardGap: 5, guardSpin: 4, blockR: 5,
      speed: 230, life: 2.4, stagger: 0.06, homing: 7, bossDamage: 2,
      bossHits: 3 },                                  // at most this many shards of one storm hurt a boss
    // lance: a channelled beam for secs; it swings after its target at turn rad/s and strikes its
    // whole line every tick s. aimRadius: how far it looks for a target; range: the beam's length.
    // Targets: the Maw's meal (shoved into the mouth), relays/pylons, nearest enemy, else a meteor.
    // A boss takes weapon power + bossBonus on at most bossHits ticks. Raider shots on the beam burn up.
    { id: "lance", type: "beam", name: "PHOTON LANCE", label: "LANCE", icon: "beam", sound: "photonLance", stat: "photon lance",
      desc: "A LONG SWEEPING BEAM THAT BURNS SHOTS AWAY",
      help: "A PIERCING BEAM LOCKS ONTO A TARGET AND FOLLOWS IT FOR A MOMENT, STRIKING EVERYTHING ON ITS LINE AND BURNING UP RAIDER SHOTS THAT CROSS IT. IT GOES FOR SHIELD RELAYS, PYLONS AND THE MAW'S METEOR FIRST. WITH NOTHING IN RANGE IT DOES NOT FIRE.",
      aimRadius: 180, range: 230, secs: 1.4, tick: 0.14, turn: 5, width: 2, bossBonus: 1, bossHits: 3 },
    // arc: an ARC FIELD for secs: raider shots that come within radius px are zapped, and every gap s
    // lightning leaps from the ship to a target within aimRadius, then on within jumpRadius, up to
    // `links` (relays and pylons first, enemies before meteors). Raiders take weapon power, meteors
    // break one size, a boss takes bossDamage (at most bossHits per field). shield: raises the ship's shield.
    { id: "arc", type: "arc", name: "ARC DISCHARGE", label: "ARC", icon: "arc", sound: "arcDischarge", stat: "arc discharge",
      desc: "A SHIELDING FIELD ZAPS SHOTS AND CHAINS LIGHTNING",
      help: "AN ARC FIELD WRAPS YOUR FRAME FOR A FEW SECONDS AND RAISES YOUR SHIELD. RAIDER SHOTS THAT ENTER IT ARE ZAPPED, AND LIGHTNING KEEPS LEAPING FROM YOU THROUGH UP TO FOUR TARGETS, SHIELD RELAYS AND PYLONS FIRST.",
      secs: 4.5, radius: 60, gap: 0.5, aimRadius: 110, jumpRadius: 72, links: 4, life: 0.25, bossDamage: 1, bossHits: 4, shield: true },
    // drive (b29, replaces Plasma Volley on the Comet): for secs the ship can't be hit and flies
    // nose-first at speed px/s (the stick turns it), smashing what it touches within radius px:
    // raiders take dmg x weapon power, meteors break and are thrown off its line (push px/s),
    // shots, Flitters, comets and mines go, a boss takes bossDamage once. The Maw's meal is
    // rammed into its mouth. safeAfter: cover when it ends.
    { id: "drive", type: "ram", name: "COMET DRIVE", label: "DRIVE", icon: "comet", sound: "cometDrive", stat: "comet drive",
      desc: "BURN THROUGH THE FIELD LIKE A COMET, UNHARMED",
      help: "YOUR FRAME IGNITES AND TEARS FORWARD AT COMET SPEED. NOTHING CAN HURT YOU WHILE IT BURNS: STEER INTO METEORS, RAIDERS, PYLONS AND SHOTS TO SMASH THEM. RAMMING A BOSS DEALS A HEAVY BLOW ONCE. FLYING THIS FAST PAYS SPEED BONUS POINTS.",
      speed: 270, secs: 1.4, radius: 10, dmg: 4, push: 70, bossDamage: 4, safeAfter: 0.4,
      // b29b (Connor: out of control after it, sporadic turns near the end): the stick turns it at
      // turnMul x the normal rate, it burns no fuel, and its last exitSecs ease down to top speed
      turnMul: 0.4, exitSecs: 0.35 },
  ],

  // ===================================================================
  // 6. ARMORY UPGRADES (bought with vault GEMS, permanent)
  // b40 (Connor, Dec 17 2026): gems are the one currency, so prices are in gems,
  // set for a good run reaching wave 15 (about 25-30 gems banked): a full Armory is
  // about 570 gems, roughly 20 good runs. Ranks bought with shards keep their numbers.
  // mods are per rank, like boons. atRank adds a one-off bonus once that
  // rank is reached. Rank prices: costs (a list, rank 1, 2, 3...) or
  // cost [first, step] (rank r+1 costs first + step x r), else upgradeCosts.
  // rank: the Pilot Rank that unlocks the track (shown on the PILOT page).
  // b4 (Connor): many small steps instead of a few big ones. Old saves keep
  // their rank numbers as they are (no conversion or refunds on updates; ranks
  // above a track's new max are just held at max when the save loads).
  // b34 (Connor): a percentage track adds only 5-10% in total. Each one is 15 ranks
  // of 0.5% = 7.5%; on flight/gun stats the ship's growth scales that to what the
  // player sees: Comet x0.8 = 6% ... Nova Prime x1.35 = 10.1%. Flat tracks unchanged.
  // ===================================================================
  // b42 (first gem export, B41: ~58 gems earned by wave 11, ~116 vault gems in 2 runs):
  // prices up ~45% so the full Armory (~820 gems) takes about 15 good runs, not 10.
  upgrades: [
    { id: "life",   name: "RESERVE FRAME",   desc: "A PERMANENT 3RD SPARE SHIP", max: 1, icon: "heart", costs: [60],   // b40: was 6000 shards; b42: 40 -> 60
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
      mods: { chargeNeed: { pct: -0.015 }, abilityPower: { add: 0.5 } } },   // b34: -6% -> -1.5% a rank (7.5% total)
    { id: "bay",    name: "DRONE ARRAY",     desc: "ORBITERS FIRE 0.5% FASTER", max: 15, icon: "orbit", cost: [2, 0.5],
      mods: { orbiterGap: { pct: -0.005 } } },
    { id: "gyro",   name: "VECTOR GYROS",    desc: "+0.5% TURN RATE", max: 15, icon: "orbit", rank: 22, cost: [2, 0.5],
      mods: { turnRate: { pct: 0.005 } } },
    { id: "aim",    name: "TARGETING ARRAY", desc: "+0.5% ORBITER RANGE", max: 15, icon: "beam", rank: 26, cost: [2, 0.5],
      mods: { orbiterRange: { pct: 0.005 } } },
    // b40: replaces the Shard Refinery (shards are gone)
    { id: "interest", name: "VAULT INTEREST", desc: "+1% GEMS WHEN YOU BANK", max: 10, icon: "coin", rank: 30, cost: [4, 0.6],
      mods: { bankBonus: { add: 0.01 } } },
  ],
  // GROWTH (Dec 2026, Connor: Nova Prime starts average, ends the strongest, like its lore).
  // A ship's growth (ships[].growth) multiplies what its Armory upgrades and mastery
  // perks give, but only on these stats (flight and main gun). Shields, spare ships,
  // orbiters, charge and salvage are never scaled, so a late Nova Prime flies and
  // shoots better without becoming harder to kill.
  // cap: the most those scaled bonuses can add up to per stat (pct), so the endgame
  // is set here on purpose instead of falling out of the multipliers. Full Armory +
  // mastery 10 on Nova Prime (x1.35) lands on these caps; no other ship reaches them.
  // rating: the stats the Hangar's FLIGHT+GUN rating averages (vs a plain base ship
  // with a Blaster = 100; dir -1 = lower is better). Start/max with growth 1.35 / 0.8 ...:
  // b34 (7.5% Armory tracks): Prime 107 -> 116, Comet 122 -> 128, Wraith 122 -> 128, Pulse 111 -> 120, Aegis 99 -> 105, Starforge 97 -> 104.
  // (b27, before: Prime 107 -> 149, Comet 122 -> 152, Pulse 111 -> 152, Wraith 122 -> 148, Aegis 99 -> 127, Starforge 97 -> 124.)
  growth: {
    stats: ["thrust", "topSpeed", "fuel", "fuelRegen", "turnRate", "fireGap", "shotLife"],
    // b34: caps cut to match the 7.5% Armory tracks (Prime = 7.5% x1.35 + mastery x1.35)
    cap: { thrust: 0.14, topSpeed: 0.14, fuel: 0.10, fuelRegen: 0.10, turnRate: 0.10, fireGap: -0.14, shotLife: 0.07 },
    rating: [["thrust", 1], ["topSpeed", 1], ["fuel", 1], ["fuelRegen", 1], ["turnRate", 1], ["drag", -1], ["gap", -1], ["range", 1]],
  },
  upgradeCosts: [5, 8, 12, 18, 25, 30, 35, 40, 45, 50],   // default gem costs for tracks without their own

  // ===================================================================
  // 7. CHARMS: bought with GEMS at the Supply Depot, for one run (Dec 2026, Connor:
  // no more running every strong charm every run). Each depot stop offers a few
  // at random (AREAS.depot.charmOffer); you can fit as many as your Pilot Rank
  // gives slots (economy.socketRanks), and each one costs more than the last.
  //   gems: price in gems (+ AREAS.depot.charmStep per charm already fitted this run)
  // Charms bought with shards in older saves are no longer used (no refunds, Connor's rule).
  // ===================================================================
  charms: [
    { id: "magnet",  name: "GRAVITY WELL",     gems: 5,  icon: "gem",   desc: "STRONG GEM PULL; GEMS LAST 14 SECONDS",
      mods: { gemLife: { add: 6 }, gemPickup: { add: 3 }, gemPull: { add: 220 }, gemPullCap: { pct: 0.5 } } },
    { id: "hop",     name: "GEM SYNCHRONIZER", gems: 7,  needs: "orbiters",  icon: "nova",  desc: "ONE GEM BRINGS BACK A LOST ORBITER",
      mods: { gemOrbiter: { add: -1 }, gemPull: { pct: 0.16 }, gemPullCap: { pct: 0.17 } } },
    // attack and breaker orbiters: +10% range, fire 10% faster; shield orbiters: 10% shorter cooldown
    // (b34: was 15%, Connor: depot percentages add 10% at most).
    // All pct, so they add to the Drone Array's -0.5% per rank instead of multiplying.
    { id: "bait",    name: "SENTINEL LINK",    gems: 8,  needs: "orbiters",  icon: "orbit", desc: "ORBITERS +10% RANGE/RATE; SHIELD CD -10%",
      mods: { orbiterGap: { pct: -0.10 }, orbiterRange: { pct: 0.10 }, orbiterCooldown: { pct: -0.10 } } },
    { id: "shatter", name: "FRACTURE ROUNDS",  gems: 6,  icon: "spark", desc: "SMALL METEORS RELEASE 2 SEEKING SHARDS",
      mods: { shatterShards: { add: 2 } } },
    // were depot items in b4 (and charms before that); their timers start ready
    { id: "lastlight", name: "LAST LIGHT",     gems: 10, icon: "heart", desc: "NEGATE ONE HIT EVERY 120 SECONDS",
      mods: { lastLight: { add: 120 } } },   // b31: 60 -> 120 (Connor: saved 8 times in one b29 run)
    { id: "plating", name: "KINETIC PLATING",  gems: 6,  icon: "shield", desc: "RAM SMALL/MID ROCKS EVERY 12 SECONDS",
      mods: { ramCooldown: { add: 12 } } },
  ],

  // ===================================================================
  // 9. ECONOMY, PLAYER AND PROGRESSION
  // ===================================================================
  player: {
    startLives: 2, maxLives: 6, extraLifeEvery: 0,        // extraLifeEvery: score per extra ship, 0 = none (b4: was 50000: 70 free ships in one Wraith run)
    invulnSecs: 2.2, warpSecs: 0.45,                   // warpSecs: how long a WARP jump takes
    warpInvulnSecs: 0.9,                               // can't be hit for this long after a WARP jump lands (was 0.6; +0.3 Connor 2026-12-14)
  },
  controls: {
    stickTurnRatio: 6 / 4.3,           // the stick turns the ship this many times its turnRate stat
    stickDead: 10, stickThrust: 18, stickFull: 36, stickMax: 40, sensitivity: 0.77,
  },
  // FUEL: throttle above `cruise` burns the tank (stats fuel and fuelRegen);
  // at or below it the tank refills. Coasting (no throttle) refills at the full
  // fuelRegen rate, low throttle at `trickle` x that. An empty tank caps the
  // throttle at `cruise`, so you can always steer and limp along. After a burn
  // the refill waits `delay` seconds. Run it dry and full burn comes back once the
  // tank is `restart` full. Below `low` the meter turns orange.
  // Braking: thrust pointed against your drift (above brakeMinSpeed px/s) burns
  // only 1 - brakeSave as much at a dead-on 180, less saving at an angle (b8).
  fuel: { cruise: 0.5, trickle: 0.35, delay: 0.4, restart: 0.3, low: 0.25, brakeSave: 0.75, brakeMinSpeed: 25 },
  // flying fast pays more: [fraction of your top speed, points multiplier], fastest first
  speedBonus: [[0.78, 4], [0.45, 2]],
  // ability charge earned per kill (abilities never charge themselves); start: charges at the start of a run
  charge: { start: 0, meteor: 1, raider: 3, flitter: 1, comet: 2, boss: 10 },
  economy: {
    // b40 (Connor, Dec 17 2026): GEMS are the one currency (Nova Shards are gone; score no longer pays).
    // Gems you pick up sit in your PURSE and are lost at game over or if you quit; BANK them at a
    // Supply Depot to move them to the VAULT, which is safe and pays the Armory and the Hangar.
    // HAUL: each depot you leave without banking adds haulStep to the next bank's multiplier, up to haulMax.
    currency: "GEMS", shop: "NOVA ARMORY", rankName: "PILOT RANK", unit: "SECTOR",
    haulStep: 0.25, haulMax: 2,
    // feats pay gems into the purse: a clean wave, a clear without thrust, and every gemsCount gems picked up in a run
    feats: { clean: 1, still: 1, gems: 2, gemsCount: 20 },
    rankBase: 200, rankStep: 60,                       // Pilot Rank r needs rankBase + rankStep x r XP
    charmRank: 4, socketRanks: [4, 12, 20],               // charm slots for a run: 1 at rank 4, 2 at 12, 3 at 20 (Dec 2026: was up to 6)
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
    { id: "needle", name: "NEEDLE POINT", desc: "DOWN A NEEDLE RAIDER" },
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
};
