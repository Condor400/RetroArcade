"use strict";
/* =====================================================================
   NOVA — SECTOR PATHS: AREAS AND HEAT
   ---------------------------------------------------------------------
   After every cleared wave three gates open: LEFT, TOP and RIGHT. Fly
   into one to choose where the next sector takes you. Each gate leads
   to an AREA (what the sector is like) and may carry HEAT modifiers
   (extra danger). Both raise the sector's score multiplier, and shards
   come from score, so hotter paths pay more.
   A fourth gate on the BOTTOM edge leads to the Supply Depot every
   round: a side trip, not a sector. Shop, leave, and the same three
   gates are waiting.
   Game code: game/paths.js.
   ===================================================================== */
const AREAS = {
  start: "field",                    // wave 1 (and a warp start) begins here
  firstChoiceWave: 1,                // gates open after this wave is cleared

  gate: {
    span: 64,                        // px along the edge
    sideY: 0.3,                      // LEFT and RIGHT gates sit this far down the field (clear of the ability buttons)
    reach: 7,                        // fly this close to the edge inside the span to pick it
    openSecs: 0.6,                   // gates grow in; nothing can be picked until they are open
    labelGap: 6,                     // px between the gate and its label
    // the Supply Depot gate on the bottom edge, by the thumbs: it opens `delay` s after the
    // others and only a ship diving down at minSpeed px/s or more goes in (a drift won't)
    bottom: { span: 48, reach: 10, delay: 0.8, minSpeed: 45, minGems: 1, alwaysGate: false },   // b34: off, the depot comes before each boss instead
  },
  slideSecs: 0.55,                   // the sector change: old area slides out, new one slides in
  safeSecs: 1.2,                     // can't be hit for this long when the new sector starts
  enterPx: 44,                       // the ship comes in this far from the edge it enters by
  crumbleAfter: 0.3, crumbleSecs: 1, // leftover meteors crumble to dust (no points) once the gates open
  stormGap: [4, 8],                  // seconds between comets in a Comet Storm

  // how many heat modifiers each of the three gates gets: [from wave, [min, max] per gate]
  // one gate is always the calm path (0 heat), the other two roll in the range
  heatRoll: [[12, [1, 3]], [6, [1, 2]], [2, [0, 2]], [1, [0, 1]]],

  // ===================================================================
  // AREAS
  //   palette: a palette in data/palette.js (by id), or an index into PALETTE.palettes
  //   score:   score multiplier for the sector (before heat)
  //   rocks:   x big meteors on the field     xl: + XL meteors
  //   raiders: x raiders to down              raiderDelay: x time between raiders
  //   gems:    x gem drop chance              comets: comets this sector (0 = the usual odds)
  //   weight:  how often it shows on a gate   fromWave: earliest wave it can show
  //   elites:  x elite raider odds (data/enemies.js elites)
  //   depot:   the Supply Depot, not a wave (bottom gate; see depot below)   lore: its Codex entry
  // ===================================================================
  types: [
    { id: "field", name: "OPEN FIELD", short: "OPEN FIELD", col: "#62eaff", palette: 0, weight: 4,
      desc: "A NORMAL SECTOR", score: 1,
      lore: "OPEN SPACE ON THE FLEET'S OLD PATROL ROUTES. DRIFTING ROCK, SCATTERED RAIDERS. THE CLOSEST THING TO QUIET THE FRONTIER HAS." },
    { id: "ore", name: "ORE BELT", short: "ORE BELT", col: "#ffcf5a", palette: "ore", weight: 3, fromWave: 2,
      desc: "DENSE ROCK, MORE GEMS", score: 1.1, rocks: 1.4, xl: 1, gems: 2.5,
      lore: "A BELT OF IRON-RICH ROCK THE FLEET ONCE MINED FOR HULL PLATE. CROWDED AND SLOW, BUT THE SMALL PIECES ARE THICK WITH GEMS." },
    { id: "raid", name: "RAIDER LANE", short: "RAIDER LANE", col: "#ff63c8", palette: 1, weight: 3, fromWave: 2,
      desc: "MORE RAIDERS, SOONER", score: 1.3, rocks: 0.75, raiders: 1.4, raiderDelay: 0.75, elites: 2,
      lore: "THE RAIDERS' OWN SUPPLY ROUTE. FEWER ROCKS TO HIDE BEHIND, MORE SHIPS TO FIGHT, AND THEIR ELITES PATROL HERE." },
    { id: "comet", name: "COMET STORM", short: "COMET STORM", col: "#7fe0ff", palette: 2, weight: 2, fromWave: 3,
      desc: "COMETS STREAK THROUGH", score: 1.2, comets: 3,
      lore: "A SECTOR CROSSED BY A SHATTERED COMET'S TRAIL. FRAGMENTS STREAK THROUGH WITHOUT WARNING. SHOOT THEM FOR GEMS, OR STAY OUT OF THEIR WAY." },
    { id: "rift", name: "VOID RIFT", short: "VOID RIFT", col: "#c86cff", palette: "rift", weight: 1, fromWave: 5,
      desc: "FEW ROCKS, FLITTER SWARMS", score: 1.25, rocks: 0.6, flitters: 2,
      lore: "A TEAR WHERE THE STARS BEND WRONG. FLITTERS POUR OUT OF IT IN SWARMS. FLEET SURVEYS SAY SOMETHING LARGE FEEDS AT ITS EDGE." },
    // the depot is never one of the three sector gates: it has the bottom gate (gate.bottom)
    { id: "depot", name: "SUPPLY DEPOT", short: "SUPPLY DEPOT", col: "#6ffff0", palette: 0, depot: true,
      desc: "SPEND GEMS ON UPGRADES", score: 1,
      lore: "AN AUTOMATED FLEET CACHE, STILL DRIFTING WHERE IT WAS LEFT. IT TRADES PARTS FOR GEMS, NO QUESTIONS ASKED. NO RAIDERS COME NEAR IT." },
  ],

  // ===================================================================
  // SUPPLY DEPOT: a calm stop (no wave) where you trade gems for help.
  // b34 (Connor): it comes once every 5 waves, right before the boss fight:
  // clearing the wave before a boss wave takes you straight down to it (no
  // bottom gate any more), and LEAVE DEPOT brings you up to that boss wave's
  // three gates. Gems you collect are counted (GEMS on the HUD) and carried
  // between stops, so a stop has about 5 waves of gems to spend (~20 in the
  // Dec 16 export: ~4 a wave incl. heat bounties).
  //   SERVICES (items with give: life, charge, orbiters, shield) are always on sale
  //   (DRONE REFIT only on ships with orbiters).
  //   STOCK: stockOffer rows picked each stop from the stat items (mods) not yet
  //   maxed and the charms you haven't fitted, so every stop is a choice.
  //   b36 (Connor: better depot item selection): the stock fits your ship and run:
  //   - needs: "orbiters" = only on ships with orbiters
  //   - charms only show while you have a free charm slot, at most stockCharms of them,
  //     and the rest are items (so a stop is never all charms you can't fit)
  //   - things you saw last stop are less likely again (repeatWeight)
  //   - RESTOCK rerolls the stock for restockCost gems, +restockStep each time at one stop
  //   cost: gems; each buy of the same item costs costStep more (0.5 = +50%)
  //   max: buys per run   mods: stat mods for the rest of the run, per buy.
  //   b34 (Connor): a percentage item adds only 5-10% in total at its max.
  // ===================================================================
  depot: {
    costStep: 0.5,
    stockOffer: 4,     // random STOCK rows each stop (stat items + charms)
    stockCharms: 2,    // at most this many of them are charms
    repeatWeight: 0.35,   // x the odds of something offered at the last stop (or before a RESTOCK)
    restockCost: 2, restockStep: 1,
    aheadSecs: 1.2,    // "SUPPLY DEPOT AHEAD" shows this long (after the gates' openSecs) before the dive
    // the station: stationR px (b33: was 11), sitting stationY of the way down the field (b33: was 0.4,
    // too close to where the ship comes in), and at least stationGap px below the entry point
    stationR: 18, stationY: 0.62, stationGap: 70,
    items: [
      { id: "repair", name: "HULL REPAIR", desc: "+1 SPARE SHIP", cost: 16, max: 2, give: "life" },   // b4: was 8 (no more ships from score)
      { id: "charge", name: "OVERCHARGE", desc: "FILL BOTH ABILITY BUTTONS, READY WARP", cost: 4, max: 9, give: "charge" },
      { id: "drones", name: "DRONE REFIT", desc: "BRING BACK LOST ORBITERS", cost: 3, max: 9, give: "orbiters", needs: "orbiters" },
      { id: "plate", name: "BARRIER PLATE", desc: "A SHIELD FOR THE NEXT SECTOR", cost: 4, max: 9, give: "shield" },
      // b34: were -6% x3, +6% x3, +15% x3 (18-45% in a run). Now 5% / 7.5% / 10% in total.
      { id: "cycler", name: "RAPID CYCLER", desc: "-2.5% FIRE GAP FOR THIS RUN", cost: 5, max: 2, mods: { fireGap: { pct: -0.025 } } },
      { id: "tune", name: "THRUSTER TUNE", desc: "+2.5% THRUST AND TOP SPEED, THIS RUN", cost: 3, max: 3, mods: { thrust: { pct: 0.025 }, topSpeed: { pct: 0.025 } } },
      { id: "fuelcell", name: "FUEL CELL", desc: "+5% FUEL TANK AND REFILL, THIS RUN", cost: 3, max: 2, mods: { fuel: { pct: 0.05 }, fuelRegen: { pct: 0.05 } } },
      // b37 (Connor): SALVAGE MAGNET removed, the GRAVITY WELL charm already pulls gems
      // b36: more kinds of stock, so stops differ (same 5% caps)
      { id: "capacitor", name: "CHARGE CAPACITOR", desc: "ABILITIES CHARGE 2.5% FASTER, THIS RUN", cost: 4, max: 2, mods: { chargeNeed: { pct: -0.025 } } },
      { id: "barrel", name: "LONG BARREL", desc: "+2.5% GUN RANGE, THIS RUN", cost: 3, max: 2, mods: { shotLife: { pct: 0.025 } } },
      { id: "dronetune", name: "DRONE TUNE", desc: "ORBITERS +2.5% RANGE AND FIRE RATE, THIS RUN", cost: 3, max: 2, needs: "orbiters",
        mods: { orbiterGap: { pct: -0.025 }, orbiterRange: { pct: 0.025 } } },
      // LAST LIGHT and KINETIC PLATING are charms now (CFG.charms), sold below the items
    ],
    // CHARMS (CFG.charms) share the STOCK rows (none you already have); you fit up to your
    // charm slots (Pilot Rank), and each costs charmStep gems more than the last
    charmStep: 4,
  },

  // ===================================================================
  // HEAT MODIFIERS: extra danger for extra score.
  //   bonus: added to the score multiplier (0.25 = +25%)
  //   needs: only offered when your ship has it ("shield", "orbiters")
  //   rockSpeed / shotSpeed / raiders / raiderDelay / rocks: multipliers
  //   noShield: the Bulwark shield starts down   noOrbiters: lost orbiters don't come back this sector (not even from gems)
  //   noCharge: ability buttons don't charge this sector (kills, boon cards: nothing refills them)
  //   flitters: + Flitter flocks                 fromWave: earliest wave it can roll
  //   elites: x elite raider odds
  // REWARDS (Dec 2026: route choice pays more than score):
  //   gems: BOUNTY, gems paid into your purse when you clear the sector (shown on the gate)
  //   gemDrop: x gem chance from small meteors   eliteGems: + gems from each elite
  // ===================================================================
  heat: [
    { id: "swift", name: "SWIFT ROCKS", bonus: 0.25, rockSpeed: 1.3, gems: 1 },
    { id: "hot", name: "HOT SHOTS", bonus: 0.25, shotSpeed: 1.3, fromWave: 3, gems: 1 },
    { id: "swarm", name: "SWARM", bonus: 0.3, raiders: 1.35, gems: 2 },
    { id: "rush", name: "RAIDER RUSH", bonus: 0.2, raiderDelay: 0.7, gems: 1 },
    { id: "dense", name: "DENSE FIELD", bonus: 0.2, rocks: 1.3, gems: 1, gemDrop: 1.5 },
    { id: "flock", name: "FLITTER FLOCK", bonus: 0.25, flitters: 1, fromWave: 4, gems: 1 },
    { id: "bare", name: "NO SHIELD", bonus: 0.3, noShield: true, needs: "shield", gems: 2 },
    { id: "drones", name: "NO RESUPPLY", bonus: 0.25, noOrbiters: true, noCharge: true, needs: "resupply", gems: 2 },   // needs orbiters or a charge ability
    { id: "elite", name: "ELITE GUARD", bonus: 0.3, elites: 3, fromWave: 4, gems: 1, eliteGems: 1 },
    // SECTOR EVENTS (b38): heat entries with event: are never rolled as ordinary heat. They come
    // from eventRoll below, at most one per gate, and their rules live in AREAS.events / game/events.js.
    { id: "ev_blackhole", event: "blackhole", name: "BLACK HOLE", bonus: 0.3, fromWave: 3, gems: 2, weight: 3 },
    { id: "ev_pulsar", event: "pulsar", name: "PULSAR", bonus: 0.3, fromWave: 4, gems: 2, weight: 3 },
    { id: "ev_wormholes", event: "wormholes", name: "WORMHOLES", bonus: 0.2, fromWave: 3, gems: 1, weight: 3 },
    { id: "ev_supernova", event: "supernova", name: "SUPERNOVA", bonus: 0.35, fromWave: 6, gems: 2, weight: 2 },
    { id: "ev_derelict", event: "derelict", name: "DERELICT FREIGHTER", short: "DERELICT SHIP", bonus: 0.1, fromWave: 3, weight: 3 },
    { id: "ev_convoy", event: "convoy", name: "CONVOY AMBUSH", bonus: 0.15, fromWave: 4, weight: 3 },
  ],

  // ===================================================================
  // SECTOR EVENTS (b38, Connor's picks): space phenomena and encounters that change the rules of
  // a sector instead of adding more enemies. Each round, every gate except the calm one may carry
  // one (chance by wave below; never two of the same in a round, never on a boss wave). They show
  // on the gate in EVENT_COL with a star pip, pay their bonus/bounty like heat, and have a Codex entry.
  // Game code: game/events.js (EV_TYPES registry).
  // ===================================================================
  eventRoll: [[12, 0.4], [7, 0.33], [3, 0.25]],     // [from wave, chance per heat gate]
  eventCol: "#d58cff",
  events: {
    // a singularity pulls everything in: your ship, meteors, raiders, shots and gems. Touching the
    // horizon is a hit (and flings you clear). Raiders it swallows count as your kills.
    blackhole: { pullR: [0.62, 110, 175],          // pull radius: x the field's short side, clamped to [min, max] px
      horizon: 8, horizonMax: 18,                  // px; it grows with every meal (b39: max was 12)
      ship: 140, rock: 85, raider: 50, shot: 320, gem: 80, comet: 220, particle: 160,   // pull strength at the horizon (falls off to 0 at pullR)
      falloff: 1.2,                                // b39 (Connor: stronger at distance): pull x (1 - d/pullR)^falloff (was ^2)
      growH: 0.3, growR: 2, growRMax: 70,          // per meal point (small rock 1, big 2, raider 3, XL 4): + horizon px, + reach px (up to +growRMax)
      growPull: 0.05, growPullMax: 1.3,            // pull x (1 + growPull per px it has grown), at most growPullMax
      fling: 130,                                  // px/s outward after it touches your ship
      lore: "A DEAD STAR THAT FELL IN ON ITSELF. NOTHING THAT CROSSES ITS HORIZON COMES BACK: NOT ROCK, NOT RAIDERS, NOT LIGHT. PILOTS SLING AROUND ITS EDGE FOR SPEED AND LEAD THE RAIDERS IN." },
    // a spinning neutron star sweeps two beams round the field. The beams flicker on (warn s of
    // warning, then on s), then rest. Big and medium meteors block them (and crack after crackSecs).
    pulsar: { coreR: 5, spin: [0.5, 0.7], warn: 0.9, on: 2.4, off: [1.8, 2.6], first: 2.5, beamW: 3, crackSecs: 1.4,
      lore: "A NEUTRON STAR SPINNING FASTER THAN ANY ENGINE. TWICE EACH TURN ITS BEAMS CUT THE SKY CLEAN. ROCK STOPS THEM FOR A MOMENT. RAIDERS CAUGHT IN THE LIGHT ARE GONE." },
    // two linked portals that drift round the field: your ship, shots, raiders, meteors, comets and
    // gems that fly into one come out of the other. A kill by a shot that went through pays a medal.
    // b39 (Connor: trick shots too hard): your shots that go through come out as PORTAL BOLTS (seek the nearest enemy,
    // +boltDmg, pierce boltPierce), and your ship comes out with a speed kick and a PORTAL BURST (a small nova, once per burstCool s)
    wormholes: { r: 12, drift: 9, cool: 0.5, shotCatch: 0.95,
      boltDmg: 1, boltPierce: 1, boltLife: 1.1, boltSpeed: 240, seekRange: 170, seekTurn: 5,
      boost: 1.3, burstInv: 0.5, shipCool: 0.8, burstCool: 2.5,
      burst: { id: "portal", radius: 44, secs: 0.3, push: 40, bossDamage: 0, blastSound: "evPortal" },
      lore: "TWO MOUTHS OF ONE TUNNEL THROUGH SPACE. FLY INTO ONE, LEAVE BY THE OTHER, ON THE SAME HEADING. SO DO SHOTS. THE BEST PILOTS FIRE INTO THE NEAR MOUTH AND HIT WHAT HIDES AT THE FAR ONE." },
    // a star on the edge counts down. Clear the wave before it blows (escapeGems), or hide in the
    // shadow of a big or XL meteor when the shockwave rolls across. b39 (Connor): it kills outright (no shield saves you). The blast clears raiders it catches.
    supernova: { fuse: [24, 1.6, 32, 55],          // seconds: base + per raider in the wave, clamped [min, max]
      warn: 6, speed: 150, escapeGems: 3,
      lore: "A STAR AT THE END OF ITS LIFE, SWELLING AND SHUDDERING. WHEN IT GOES, THE SHOCKWAVE CROSSES A WHOLE SECTOR IN SECONDS. ONLY THE SHADOW OF A BIG ROCK IS SAFE." },
    // a huge wreck drifts across. Its cargo containers break open when shot: gems, hostile drones
    // (Flitters), scrap, and one rare weapon-energy cache (abilities full + every shot a signature
    // shot for cacheSecs). Your ship bumps off the hull; it soaks up shots.
    derelict: { speed: 13, w: 150, h: 34, delay: 1.5, crateHp: 2,
      crates: ["gems", "gems", "gems", "gems", "drones", "drones", "salvage", "scrap", "cache"],   // b41: one SALVAGE crate (a ship part, data/salvage.js)
      gems: [3, 5], drones: 4, cacheSecs: 12, bump: 0.45,
      lore: "A FLEET FREIGHTER LOST WITH ALL HANDS, STILL CARRYING ITS LAST LOAD. SALVAGERS SAY THE CONTAINERS HOLD GEMS, AND THAT SOME OF THEM HOLD THE THINGS THAT KILLED THE CREW." },
    // a friendly hauler crosses under attack: raiders shoot at it (aimShare of their aimed shots),
    // meteors, raiders and Flitters that hit it do damage. Get it across (or clear the wave) for gems + points.
    convoy: { speed: 15, w: 40, h: 14, hp: 12, delay: 3, aimShare: 0.5,
      rockDmg: [2, 1, 1, 3], shotDmg: 1, ramDmg: 2, cometDmg: 3,   // rockDmg by meteor size: big, medium, small, XL
      // b39 (Connor): your fire and rams hurt it, lightly: per hit, and never more than friendlyCap hp a second
      friendlyShot: 0.25, friendlyAbility: 0.5, ramFriendly: 0.5, friendlyCap: 0.5,
      gems: 4, perfectGems: 4, points: 2500, spill: 2,   // perfectGems: more if it takes no damage; spill: gems if it is lost
      lore: "FLEET HAULERS STILL RUN SUPPLIES BETWEEN THE LAST OUTPOSTS. THE RAIDERS KNOW THE ROUTES. A HAULER THAT GETS THROUGH PAYS ITS ESCORT IN GEMS." },
  },
};
