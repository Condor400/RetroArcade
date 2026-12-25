"use strict";
/* =====================================================================
   NOVA — PILOT: MEDALS, RANKS, CHALLENGES AND SHIP MASTERY
   ---------------------------------------------------------------------
   MEDALS pop up mid-run for feats. Each tier pays bonus points (times
   the sector's multiplier) and XP. XP fills your PILOT RANK (named
   below, with a gem reward at each new rank) and the MASTERY of the
   ship you fly. CHALLENGES are three standing goals that last across
   runs and pay XP and gems (into the vault). Game code: game/pilot.js.
   ===================================================================== */
const PILOT = {
  // ===================================================================
  // MEDAL TIERS: how hard a medal is sets what it pays
  // ===================================================================
  tiers: [
    // scale: size of the medal's floating name over the kill (its points line is one size smaller, at least 1)
    { name: "BRONZE", col: "#d08a4a", points: 150, xp: 5, scale: 1 },
    { name: "SILVER", col: "#c8d4e4", points: 400, xp: 15, scale: 1 },
    { name: "GOLD", col: "#ffd23a", points: 1200, xp: 40, scale: 2 },
    { name: "PLATINUM", col: "#8ff0ff", points: 3000, xp: 100, scale: 2 },
    { name: "DIAMOND", col: "#c69cff", points: 6000, xp: 250, scale: 2 },
    { name: "NOVA", col: "#ff7a3a", points: 10000, xp: 600, scale: 3, flash: true },   // flash: its popup cycles through every tier colour
  ],
  toastSecs: 2.2, toastMax: 4,        // medals on screen at once (top left, under the second row)
  // a medal earned by a kill floats up from it (above the kill's own "+score"): its name, then "+points".
  // popupSecs: how long it stays, + popupTierSecs per tier. Medals with no spot (sector clears, depots) use the top-left list.
  popupSecs: 1.2, popupTierSecs: 0.25,

  // ===================================================================
  // MEDALS. tier: 0 bronze ... 5 nova (points: optional, pays this instead of the tier's points).
  // Tunables for each are beside it;
  // game/pilot.js awards them (search for the id).
  // ===================================================================
  medals: [
    // MULTI-KILLS: chain = kills (raiders, comets, bosses) each within multiSecs of the last. Every step of a chain pays.
    { id: "double", name: "DOUBLE DOWN", tier: 0, chain: 2, desc: "2 KILLS CLOSE TOGETHER" },
    { id: "triple", name: "TRIPLE THREAT", tier: 0, chain: 3, desc: "3 KILLS CLOSE TOGETHER" },
    { id: "overkill", name: "OVERDRIVE", tier: 1, chain: 4, desc: "4 KILLS CLOSE TOGETHER" },
    { id: "multi5", name: "FIVE ALARM", tier: 1, chain: 5, desc: "5 KILLS CLOSE TOGETHER" },
    { id: "multi6", name: "MELTDOWN", tier: 2, chain: 6, desc: "6 KILLS CLOSE TOGETHER" },
    { id: "multi7", name: "CHAIN REACTION", tier: 2, chain: 7, desc: "7 KILLS CLOSE TOGETHER" },
    { id: "multi8", name: "SUPERCRITICAL", tier: 3, chain: 8, desc: "8 KILLS CLOSE TOGETHER" },
    { id: "multi9", name: "EVENT HORIZON", tier: 3, chain: 9, desc: "9 KILLS CLOSE TOGETHER" },
    { id: "multi10", name: "BIG BANG", tier: 4, chain: 10, desc: "10 KILLS CLOSE TOGETHER" },
    // STREAKS: kills (raiders, comets, bosses) without losing a ship. Past the last one it comes again every streakRepeat kills.
    { id: "streak5", name: "HOT STREAK", tier: 0, streak: 5, desc: "5 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak10", name: "RAMPAGE", tier: 1, streak: 10, desc: "10 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak20", name: "UNSTOPPABLE", tier: 2, streak: 20, desc: "20 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak35", name: "RELENTLESS", tier: 2, streak: 35, desc: "35 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak50", name: "JUGGERNAUT", tier: 3, streak: 50, desc: "50 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak75", name: "FORCE OF NATURE", tier: 3, streak: 75, desc: "75 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak100", name: "IMMORTAL", tier: 4, streak: 100, desc: "100 KILLS WITHOUT LOSING A SHIP" },
    { id: "streak150", name: "LIVING LEGEND", tier: 5, streak: 150, desc: "150 KILLS WITHOUT LOSING A SHIP, AGAIN EVERY 50" },
    // ABILITIES: counted per use. ab: the ability's id (config.js abilities). Each pays once per use.
    // kills: enemies (raiders, Flitters, comets, bosses) downed by it; rocks: meteor pieces it broke; hits: both added up
    { id: "supernova", name: "SUPERNOVA", tier: 1, ab: "nova", rocks: 10, desc: "BREAK 10 PIECES WITH ONE NOVA PULSE" },
    { id: "hypernova", name: "HYPERNOVA", tier: 2, ab: "nova", rocks: 25, desc: "BREAK 25 PIECES WITH ONE NOVA PULSE" },
    { id: "singularity", name: "SINGULARITY", tier: 2, ab: "nova", kills: 5, desc: "DOWN 5 ENEMIES WITH ONE NOVA PULSE" },
    { id: "genesis", name: "GENESIS", tier: 3, ab: "nova", kills: 8, desc: "DOWN 8 ENEMIES WITH ONE NOVA PULSE" },
    { id: "hailstorm", name: "HAILSTORM", tier: 1, ab: "storm", kills: 3, desc: "DOWN 3 ENEMIES WITH ONE SHARD STORM" },
    { id: "perfectstorm", name: "PERFECT STORM", tier: 2, ab: "storm", kills: 6, desc: "DOWN 6 ENEMIES WITH ONE SHARD STORM" },
    { id: "skewer", name: "SKEWER", tier: 1, ab: "lance", kills: 3, desc: "DOWN 3 ENEMIES WITH ONE PHOTON LANCE" },
    { id: "spear", name: "SPEAR OF LIGHT", tier: 3, ab: "lance", kills: 6, desc: "DOWN 6 ENEMIES WITH ONE PHOTON LANCE" },
    { id: "scatter", name: "TRAILBLAZER", tier: 1, ab: "drive", kills: 2, desc: "DOWN 2 ENEMIES WITH ONE COMET DRIVE" },
    { id: "broadside", name: "WRECKING BALL", tier: 2, ab: "drive", kills: 4, desc: "DOWN 4 ENEMIES WITH ONE COMET DRIVE" },
    { id: "conductor", name: "CONDUCTOR", tier: 1, ab: "arc", kills: 5, desc: "DOWN 5 ENEMIES WITH ONE ARC DISCHARGE" },
    { id: "stormcaller", name: "STORMCALLER", tier: 3, ab: "arc", kills: 10, desc: "DOWN 10 ENEMIES WITH ONE ARC DISCHARGE" },
    { id: "gyre", name: "SAUCER ACE", tier: 2, desc: "DOWN THE GYRE WITHOUT TAKING A HIT" },   // b65: the alpha (game/alphas.js)
    { id: "matron", name: "BROOD BREAKER", tier: 2, desc: "DOWN THE BROOD MATRON BEFORE ANY OF ITS BROOD GROWS INTO A DRONE" },   // b70
    { id: "beetle", name: "FLANKER", tier: 2, desc: "DOWN THE SIEGE BEETLE WITHOUT TAKING A HIT" },   // b70
    { id: "stalker", name: "MATADOR", tier: 2, desc: "DOWN THE STALKER WITHOUT TAKING A HIT" },   // b82: the second fast alpha
    { id: "commander", name: "COMMANDER DOWN", tier: 1, desc: "DOWN A FORMATION COMMANDER WHILE ITS WING STILL FLIES" },
    { id: "phase", name: "PHASE STRIKE", tier: 0, desc: "DOWN AN ALIEN WITHIN 2 SECONDS OF A PHASE WARP" },
    // FEATS
    { id: "longshot", name: "LONG SHOT", tier: 0, points: 50, desc: "DOWN AN ALIEN AT THE END OF YOUR RANGE" },
    { id: "pointblank", name: "POINT BLANK", tier: 0, desc: "DOWN AN ALIEN RIGHT BESIDE YOU" },
    { id: "afterburner", name: "AFTERBURNER", tier: 1, desc: "DOWN AN ALIEN AT X4 SPEED" },
    { id: "avalanche", name: "AVALANCHE", tier: 1, desc: "BREAK 10 METEOR PIECES IN 1.5 SECONDS" },
    { id: "flock", name: "MOTH LIGHT", tier: 1, desc: "DOWN 4 LARVAE IN 2 SECONDS" },
    { id: "comet", name: "COMET BREAKER", tier: 0, desc: "SHOOT DOWN A COMET" },
    { id: "ore", name: "ORE STRIKE", tier: 1, desc: "SHOOT DOWN AN ORE-RICH COMET" },
    { id: "prospector", name: "PROSPECTOR", tier: 0, desc: "COLLECT 5 GEMS IN ONE SECTOR" },
    { id: "secondwind", name: "SECOND WIND", tier: 0, desc: "LAST LIGHT SAVES YOUR SHIP" },
    { id: "clean", name: "CLEAN SECTOR", tier: 0, desc: "CLEAR A SECTOR WITHOUT LOSING A SHIP" },
    { id: "heatrun", name: "HEAT RUNNER", tier: 1, desc: "CLEAR A SECTOR WITH 2 OR MORE HEAT" },
    { id: "trial", name: "TRIAL BY FIRE", tier: 2, desc: "CLEAR A 3-HEAT SECTOR WITHOUT LOSING A SHIP" },
    { id: "harrow", name: "GIANT SLAYER", tier: 2, desc: "DOWN A BOSS: THE HARROW, THE MAW OR THE SPINDLE" },
    { id: "flawless", name: "UNTOUCHED", tier: 3, desc: "DOWN A BOSS WITHOUT LOSING A SHIP IN ITS SECTOR" },
    { id: "elite", name: "ELITE HUNTER", tier: 0, desc: "DOWN AN ELITE ALIEN" },
    { id: "depot", name: "RESUPPLIED", tier: 0, desc: "BUY SOMETHING AT A SUPPLY DEPOT" },
    { id: "hoard", name: "GEM HOARD", tier: 1, desc: "HOLD 15 GEMS AT ONCE" },
    // SECTOR EVENTS (b38, game/events.js)
    { id: "horizon", name: "EVENT HORIZON", tier: 0, desc: "A BLACK HOLE SWALLOWS AN ALIEN" },
    { id: "beamdancer", name: "BEAM DANCER", tier: 1, desc: "CLEAR A PULSAR SECTOR WITHOUT LOSING A SHIP" },
    { id: "portal", name: "WORMHOLE SHOT", tier: 1, desc: "DOWN AN ALIEN WITH A SHOT THROUGH A WORMHOLE" },
    { id: "eclipse", name: "ECLIPSE", tier: 1, desc: "RIDE OUT A SUPERNOVA IN A METEOR'S SHADOW" },
    { id: "outrun", name: "OUTRUN THE STAR", tier: 1, desc: "CLEAR A SUPERNOVA SECTOR BEFORE IT BLOWS" },
    { id: "salvage", name: "SALVAGE KING", tier: 2, desc: "OPEN EVERY CONTAINER ON A DERELICT FREIGHTER" },
    { id: "convoy", name: "CONVOY GUARD", tier: 1, desc: "GET A CONVOY HAULER ACROSS" },
    { id: "escort", name: "PERFECT ESCORT", tier: 2, desc: "GET A CONVOY HAULER ACROSS WITHOUT A SCRATCH" },
  ],
  multiSecs: 1.5,                     // kills (raiders, comets, the Harrow) this close together chain
  streakRepeat: 50,                   // past the highest streak medal, it comes again every this many kills
  phaseSecs: 2,                       // PHASE STRIKE: seconds after a warp
  longShot: 0.8,                      // LONG SHOT: the shot had flown this much of its range
  pointBlank: 22,                     // POINT BLANK: px from your ship
  avalanche: [10, 1.5],               // [pieces, seconds]
  flock: [4, 2],                      // [Flitters, seconds]
  prospector: 5,                      // gems in one sector
  hoard: 25,                          // gems held at once

  // ===================================================================
  // PILOT RANK NAMES: [from rank, name]. Every new rank pays gems into the vault.
  // (Rank XP needs are economy.rankBase / rankStep in config.js.)
  // ===================================================================
  rankNames: [[1, "CADET"], [3, "ENSIGN"], [5, "LIEUTENANT"], [8, "LT COMMANDER"], [11, "COMMANDER"], [14, "CAPTAIN"],
    [18, "COMMODORE"], [22, "REAR ADMIRAL"], [27, "VICE ADMIRAL"], [33, "ADMIRAL"], [40, "FLEET ADMIRAL"]],
  rankReward: { base: 3, perRank: 0.2 },   // vault gems for reaching rank r: base + perRank x r, rounded down

  // ===================================================================
  // CHALLENGES: three at a time, kept across runs. n: the goal at each
  // tier; tier rewards below. best: the goal is one run's best, not a total.
  // ev: what counts (game/pilot.js calls pilotEvent with these names).
  // ===================================================================
  challenges: [
    { id: "raiders", text: "DOWN {n} ALIENS", ev: "raider", n: [30, 70, 150] },
    { id: "rocks", text: "BREAK {n} METEOR PIECES", ev: "rock", n: [150, 350, 700] },
    { id: "medals", text: "EARN {n} MEDALS", ev: "medal", n: [10, 25, 60] },
    { id: "golds", text: "EARN {n} GOLD MEDALS", ev: "gold", n: [1, 3, 6] },
    { id: "heat", text: "CLEAR {n} SECTORS WITH HEAT", ev: "heatClear", n: [3, 8, 15] },
    { id: "wave", text: "REACH WAVE {n} IN ONE RUN", ev: "wave", n: [8, 12, 16], best: true },
    { id: "harrow", text: "DOWN {n} BOSSES", ev: "harrow", n: [1, 3, 6] },
    { id: "elites", text: "DOWN {n} ELITE ALIENS", ev: "elite", n: [3, 10, 25] },
    { id: "spend", text: "SPEND {n} GEMS AT DEPOTS", ev: "spend", n: [8, 25, 60] },
    { id: "gems", text: "COLLECT {n} GEMS", ev: "gem", n: [15, 40, 80] },
    { id: "ore", text: "CLEAR {n} ORE BELTS", ev: "area.ore", n: [2, 5, 10] },
    { id: "lane", text: "CLEAR {n} HIVE LANES", ev: "area.raid", n: [2, 5, 10] },
    { id: "comets", text: "SHOOT DOWN {n} COMETS", ev: "comet", n: [3, 8, 15] },
    { id: "clean", text: "CLEAR {n} SECTORS CLEAN", ev: "clean", n: [5, 12, 25] },
    { id: "score", text: "SCORE {n} IN ONE RUN", ev: "score", n: [20000, 60000, 150000], best: true },
    { id: "flitters", text: "DOWN {n} LARVAE", ev: "flitter", n: [20, 50, 100] },
  ],
  challengeTiers: [
    { name: "I", xp: 150, gems: 5 },
    { name: "II", xp: 400, gems: 10 },
    { name: "III", xp: 900, gems: 20 },
  ],
  challengeTierByRank: [[15, [1, 2]], [6, [0, 1]], [1, [0, 0]]],   // [from rank, [lowest, highest] tier]

  // ===================================================================
  // SHIP MASTERY: the XP you earn in a ship levels that ship.
  // need: total XP for each level (level 1 at 0). perks: what a level adds
  // to that ship (stat mods, like boons), from that level on.
  // ===================================================================
  mastery: {
    need: [0, 250, 700, 1400, 2400, 3800, 5600, 8000, 11000, 15000],
    perks: [
      { lv: 2, text: "+3% THRUST", mods: { thrust: { pct: 0.03 } } },
      { lv: 3, text: "+10% GEM CHANCE", mods: { gemChance: { pct: 0.1 } } },
      { lv: 4, text: "+3% TOP SPEED", mods: { topSpeed: { pct: 0.03 } } },
      { lv: 5, text: "-3% FIRE GAP", mods: { fireGap: { pct: -0.03 } } },
      { lv: 6, text: "+5% RANGE", mods: { shotLife: { pct: 0.05 } } },
      { lv: 7, text: "-5% CHARGE NEED", mods: { chargeNeed: { pct: -0.05 } } },
      { lv: 8, text: "+1 GEM PICKUP", mods: { gemPickup: { add: 1 } } },
      { lv: 9, text: "-4% ORBITER GAP", mods: { orbiterGap: { pct: -0.04 } } },
      { lv: 10, text: "+5% ALIEN POINTS", mods: { raiderPoints: { pct: 0.05 } } },
    ],
  },
};
