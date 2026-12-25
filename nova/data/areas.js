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
    bottom: { span: 48, reach: 10, delay: 0.8, minSpeed: 45, minGems: 1, alwaysGate: false },   // b34: off, the depot comes after each boss instead (b47)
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
      lore: "OPEN SPACE ON THE FLEET'S OLD PATROL ROUTES. DRIFTING ROCK, SCATTERED ALIENS. THE CLOSEST THING TO QUIET THE FRONTIER HAS." },
    { id: "ore", name: "ORE BELT", short: "ORE BELT", col: "#ffcf5a", palette: "ore", weight: 3, fromWave: 2,
      desc: "DENSE ROCK, MORE GEMS", score: 1.1, rocks: 1.4, xl: 1, gems: 2.5,
      lore: "A BELT OF IRON-RICH ROCK THE FLEET ONCE MINED FOR HULL PLATE. CROWDED AND SLOW, BUT THE SMALL PIECES ARE THICK WITH GEMS." },
    { id: "raid", name: "HIVE LANE", short: "HIVE LANE", col: "#ff63c8", palette: 1, weight: 3, fromWave: 2,
      desc: "MORE ALIENS, SOONER", score: 1.3, rocks: 0.75, raiders: 1.4, raiderDelay: 0.75, elites: 2,
      lore: "THE ALIENS' OWN SUPPLY ROUTE. FEWER ROCKS TO HIDE BEHIND, MORE SHIPS TO FIGHT, AND THEIR ELITES PATROL HERE." },
    { id: "comet", name: "COMET STORM", short: "COMET STORM", col: "#7fe0ff", palette: 2, weight: 2, fromWave: 3,
      desc: "COMETS STREAK THROUGH", score: 1.2, comets: 3,
      lore: "A SECTOR CROSSED BY A SHATTERED COMET'S TRAIL. FRAGMENTS STREAK THROUGH WITHOUT WARNING. SHOOT THEM FOR GEMS, OR STAY OUT OF THEIR WAY." },
    { id: "rift", name: "VOID RIFT", short: "VOID RIFT", col: "#c86cff", palette: "rift", weight: 1, fromWave: 5,
      desc: "FEW ROCKS, LARVA SWARMS", score: 1.25, rocks: 0.6, flitters: 2,
      lore: "A TEAR WHERE THE STARS BEND WRONG. LARVAE POUR OUT OF IT IN SWARMS. FLEET SURVEYS SAY SOMETHING LARGE FEEDS AT ITS EDGE." },
    // the depot is never one of the three sector gates: it has the bottom gate (gate.bottom)
    { id: "depot", name: "SUPPLY DEPOT", short: "SUPPLY DEPOT", col: "#6ffff0", palette: 0, depot: true,
      desc: "SPEND GEMS ON UPGRADES", score: 1,
      lore: "AN AUTOMATED FLEET CACHE, STILL DRIFTING WHERE IT WAS LEFT. IT TRADES PARTS FOR GEMS, NO QUESTIONS ASKED. NO ALIENS COME NEAR IT." },
  ],

  // ===================================================================
  // SUPPLY DEPOT: a calm stop (no wave) where you trade gems for help.
  // b34 (Connor): it comes once every 5 waves (b47: right AFTER the boss fight, it was before):
  // clearing a boss wave takes you straight down to it (no
  // bottom gate any more), and LEAVE DEPOT brings you up to the next wave's
  // three gates. Gems you collect are counted (GEMS on the HUD) and carried
  // between stops, so a stop has about 5 waves of gems to spend.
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
    // Dec 21 2026 (Connor: don't miss gems and crates after a boss): while loot is still on the field the dive
    // waits, up to maxSecs after the gates open; it goes settleSecs after the last piece is picked up (or fades),
    // and diving through the bottom gate (gate.bottom rect and minSpeed) goes at once. Anything left is still swept up.
    loot: { maxSecs: 10, settleSecs: 1.2 },
    // the station: stationR px, sitting stationY of the way down the field,
    // clear of where the ship comes in, and at least stationGap px below the entry point
    stationR: 18, stationY: 0.62, stationGap: 70,
    items: [
      { id: "repair", name: "HULL REPAIR", desc: "+1 SPARE SHIP", cost: 16, max: 2, give: "life" },
      { id: "charge", name: "OVERCHARGE", desc: "FILL BOTH ABILITY BUTTONS, READY WARP", cost: 4, max: 9, give: "charge" },
      { id: "drones", name: "DRONE REFIT", desc: "BRING BACK LOST ORBITERS", cost: 3, max: 9, give: "orbiters", needs: "orbiters" },
      { id: "plate", name: "BARRIER PLATE", desc: "A SHIELD FOR THE NEXT SECTOR", cost: 4, max: 9, give: "shield" },
      // 5% / 7.5% / 10% in total.
      { id: "cycler", name: "RAPID CYCLER", desc: "-2.5% FIRE GAP FOR THIS RUN", cost: 5, max: 2, mods: { fireGap: { pct: -0.025 } } },
      { id: "tune", name: "THRUSTER TUNE", desc: "+2.5% THRUST AND TOP SPEED, THIS RUN", cost: 3, max: 3, mods: { thrust: { pct: 0.025 }, topSpeed: { pct: 0.025 } } },
      { id: "fuelcell", name: "FUEL CELL", desc: "+5% FUEL TANK AND REFILL, THIS RUN", cost: 3, max: 2, mods: { fuel: { pct: 0.05 }, fuelRegen: { pct: 0.05 } } },
      // b37 (Connor): SALVAGE MAGNET removed, the GRAVITY WELL charm already pulls gems
      // b36: more kinds of stock, so stops differ (same 5% caps)
      { id: "capacitor", name: "CHARGE CAPACITOR", desc: "ABILITIES CHARGE 2.5% FASTER, THIS RUN", cost: 4, max: 2, mods: { chargeNeed: { pct: -0.025 } } },
      { id: "barrel", name: "LONG BARREL", desc: "+2.5% GUN RANGE, THIS RUN", cost: 3, max: 2, mods: { shotLife: { pct: 0.025 } } },
      { id: "dronetune", name: "DRONE TUNE", desc: "ORBITERS +2.5% RANGE AND FIRE RATE, THIS RUN", cost: 3, max: 2, needs: "orbiters",
        mods: { orbiterGap: { pct: -0.025 }, orbiterRange: { pct: 0.025 } } },
      // b94 (Connor: upgrades for the wingmen themselves): only on ships with a wingmen ability (needs: "wingmen").
      // wing: what each buy adds to every wingman you call later this run
      //   secs: s longer on screen   shield: + shield hits   sigEvery: signature bolt that many shots sooner
      //   (never more often than every sigMin-th shot); wingmen with no bolt (Sparrows) get sigNew on the first buy
      { id: "wingtime", name: "WINGMAN FUEL", desc: "YOUR WINGMAN STAYS 2 S LONGER, THIS RUN", cost: 4, max: 2, needs: "wingmen", wing: { secs: 2 } },
      { id: "wingarms", name: "WINGMAN ARMS", desc: "YOUR WINGMAN FIRES ITS SIGNATURE BOLT MORE OFTEN", cost: 5, max: 2, needs: "wingmen",
        wing: { sigEvery: -1, sigMin: 2, sigNew: { every: 5, dmg: 1, pierce: 0, speedMul: 1.15, lifeMul: 1 } } },
      { id: "wingshield", name: "WINGMAN SHIELD", desc: "+1 SHIELD HIT ON YOUR WINGMAN, THIS RUN", cost: 4, max: 2, needs: "wingmen", wing: { shield: 1 } },
      // LAST LIGHT and KINETIC PLATING are charms now (CFG.charms), sold below the items
    ],
    // CHARMS (CFG.charms) share the STOCK rows (none you already have); you fit up to your
    // charm slots (Pilot Rank), and each costs charmStep gems more than the last
    charmStep: 4,
    // Dec 21 2026 (Connor): the INTEL page names the next boss and sells one counter item for that fight
    // (cost purse gems, one per fight; it is used up when that boss dies). hint = what to do in the fight.
    //   spindle pods: each dash drops this many spore pods fewer (so fewer shots overload it)
    //   maw chokeMul: x how long each choke lasts (stunned, weak point open)
    //   harrow jam: the first jam times its nerve nodes come out, one stays home
    intel: {
      cost: 6,
      spindle: { name: "SPORE PRIMER", desc: "EACH DASH LEAVES ONE SPORE POD FEWER", pods: 1,
        hint: ["SHOOT THE SPORE PODS IT LEAVES ON ITS DASH LINE.", "EACH ONE SHOCKS IT. THE LAST OF A SET OVERLOADS IT."] },
      maw: { name: "BITTER BAIT", desc: "EVERY CHOKE LASTS 50% LONGER", chokeMul: 1.5,
        hint: ["SHOOT THE METEOR IT REELS IN TO PUSH IT INTO ITS MOUTH.", "WHILE IT CHOKES, HIT THE WEAK POINT."] },
      harrow: { name: "NODE JAMMER", desc: "ONE NERVE NODE STAYS HOME, TWICE", jam: 2,
        hint: ["SHOOT ITS NERVE NODES TO OPEN ITS SHIELD.", "ITS DRONES ALL FIRE AT ONCE AFTER A RED RING."] },
    },
    // CONTRACTS: each stop offers jobOffer of these; take one (free) and finish it before the next depot,
    // which pays its gems into the purse. ev = the pilotEvent it counts (game/pilot.js), need = how many.
    jobOffer: 2,
    jobs: [
      { id: "elites", name: "ELITE HUNT", desc: "KILL 3 ELITES", ev: "elite", need: 3, gems: 7 },
      { id: "clean", name: "CLEAN SWEEP", desc: "CLEAR 2 WAVES WITHOUT LOSING A SHIP", ev: "clean", need: 2, gems: 7 },
      { id: "heat", name: "HOT ROUTE", desc: "CLEAR 2 HEAT SECTORS", ev: "heatClear", need: 2, gems: 6 },
      { id: "boss", name: "FLAWLESS KILL", desc: "BEAT THE NEXT BOSS WITHOUT LOSING A SHIP", ev: "bossClean", need: 1, gems: 9 },
      { id: "gems", name: "PROSPECTOR", desc: "PICK UP 15 GEMS", ev: "gem", need: 15, gems: 5 },
      { id: "comets", name: "COMET CHASER", desc: "SHOOT DOWN 2 COMETS", ev: "comet", need: 2, gems: 6 },
    ],
    // short names for the before/after line of a stat item (else the stat's own label)
    statNames: { fuelRegen: "REFILL", chargeNeed: "CHARGE NEED", orbiterGap: "DRONE GAP", orbiterRange: "DRONE RANGE", shotLife: "RANGE" },
  },

  // ===================================================================
  // HEAT MODIFIERS: extra danger for extra score.
  //   bonus: added to the score multiplier (0.25 = +25%)
  //   needs: only offered when your ship has it ("shield", "orbiters")
  //   rockSpeed / shotSpeed / raiders / raiderDelay / rocks: multipliers
  //   noShield: the ship's shield starts down (also after a respawn)   noOrbiters: lost orbiters don't come back this sector (not from gems or a respawn)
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
    { id: "rush", name: "HIVE RUSH", bonus: 0.2, raiderDelay: 0.7, gems: 1 },
    { id: "dense", name: "DENSE FIELD", bonus: 0.2, rocks: 1.3, gems: 1, gemDrop: 1.5 },
    { id: "flock", name: "LARVA BLOOM", bonus: 0.25, flitters: 1, fromWave: 4, gems: 1 },
    { id: "bare", name: "NO SHIELD", bonus: 0.3, noShield: true, needs: "shield", gems: 2 },
    { id: "drones", name: "NO RESUPPLY", bonus: 0.25, noOrbiters: true, noCharge: true, needs: "resupply", gems: 2 },   // needs orbiters or a charge ability
    { id: "elite", name: "ELITE GUARD", bonus: 0.3, elites: 3, fromWave: 4, gems: 1, eliteGems: 1 },
    // SECTOR EVENTS (b38): heat entries with event: are never rolled as ordinary heat. They come
    // from the corner star (AREAS.star below), and their rules live in AREAS.events / game/events.js.
    // They pay nothing themselves (bonus, gems 0): the star pays once, at the end of each act.
    { id: "ev_supernova", event: "supernova", name: "SUPERNOVA", bonus: 0, gems: 0 },
    { id: "ev_pulsar", event: "pulsar", name: "PULSAR", bonus: 0, gems: 0 },
    { id: "ev_blackhole", event: "blackhole", name: "BLACK HOLE", bonus: 0, gems: 0 },
    // a random encounter on dives only, beside the corner star
    { id: "ev_wormholes", event: "wormholes", name: "WORMHOLES", bonus: 0.2, fromWave: 16, gems: 1, weight: 3, random: true },
    // b56 (Connor: picked the derelict every time): no longer a gate event. It turns up at random on any
    // normal wave (AREAS.events.derelict.roll) beside whatever the gate carried. This row stays for the Codex.
    { id: "ev_derelict", event: "derelict", name: "DERELICT FREIGHTER", short: "DERELICT SHIP", bonus: 0.1, fromWave: 3, weight: 3, random: true },
    // b72 (Connor): the convoy is a random encounter too, like the derelict, and never in the same wave as one.
    { id: "ev_convoy", event: "convoy", name: "CONVOY AMBUSH", bonus: 0.15, fromWave: 4, weight: 3, random: true },
  ],

  // ===================================================================
  // SECTOR EVENTS: space phenomena and encounters that change the rules of a sector instead of adding
  // more enemies. The running one is shown in the wave banner in EVENT_COL with a star pip and has a
  // Codex entry. Game code: game/events.js (EV_TYPES registry).
  // ===================================================================
  // THE CORNER STAR: one dying star follows the run, fixed in the same top corner (left or right, picked per run).
  // acts: [first sector, last sector, event], counted from 1 inside each expedition or dive (CFG.expedition.sectors).
  //   Each act ends right before a boss: when its last sector is cleared the star changes and brings the boss in,
  //   so there are no gates there (game/star.js). Sector k of an act uses entry k of the event's `stages`.
  // pay: what clearing the last sector of an act pays (gems into the purse, points before the sector multiplier)
  // arrive: s each arrival scene takes, fade: s of light (or dark) left over the new field, bossSecs: s until the boss is there
  star: {
    acts: [[1, 4, "supernova"], [6, 9, "pulsar"], [11, 14, "blackhole"]],
    pay: { gems: 4, points: 2500 },
    arrive: { supernova: 2.2, pulsar: 2.4, blackhole: 2.2 }, fade: 1.1, bossSecs: 0.7,
  },
  // b72: RANDOM ENCOUNTERS (heat rows marked random: the derelict, the convoy). One roll a wave, beside the event,
  // then one of them by weight. [from wave, chance per wave], first row that fits. Never on a boss wave.
  encounterRoll: [[12, 0.45], [6, 0.4], [3, 0.3]],
  eventCol: "#d58cff",
  events: {
    // a singularity pulls everything in: your ship, meteors, raiders, shots and gems. Touching the
    // horizon is a hit (and flings you clear). Raiders it swallows count as your kills.
    // corner: px in from the side and the top. Far enough in that you can fly all the way round it.
    // stages, by sector of its act: size = the horizon it starts at (or bigger, if it had grown past that),
    // max = the biggest it can grow there, reach = the share of growRMax it can reach, glow = how bright it is at least
    blackhole: { corner: [104, 96],
      stages: [{ size: 10, max: 16, reach: 0.25, glow: 0.15 }, { size: 14, max: 22, reach: 0.45, glow: 0.35 }, { size: 19, max: 28, reach: 0.7, glow: 0.6 }, { size: 24, max: 36, reach: 1, glow: 0.8 }],
      pullR: [0.62, 110, 175],          // pull radius: x the field's short side, clamped to [min, max] px
      horizon: 10, horizonMax: 36,                 // px; it grows with every meal
      shadow: 1.15,                                // b63: solid black out to this x the horizon (beyond the horizon nothing shows)
      ship: 140, rock: 85, raider: 50, shot: 320, gem: 80, comet: 220, particle: 160,   // pull strength at the horizon (falls off to 0 at pullR)
      falloff: 1.2,                                // pull x (1 - d/pullR)^falloff
      // it keeps swelling all wave: horizon, reach and pull all top out after ~60 meal points
      growH: 0.4, growR: 3, growRMax: 170,         // per meal point (small rock 1, big 2, raider 3, XL 4): + horizon px, + reach px (up to +growRMax)
      growPull: 0.05, growPullMax: 2.2,            // pull x (1 + growPull per px it has grown), at most growPullMax
      fling: 130,                                  // px/s outward after it touches your ship
      // b55 (Connor): a real slingshot. Falling in can push the ship past its top speed; climbing out the pull
      // only brakes you by outPull of its strength, so a close pass throws you out faster than your engine can.
      // the boost wears off (drag, decay), and player.js holds the ship to top speed + that allowance
      sling: { max: 1.3,                           // the most it can throw you: x your ship's top speed
        assist: 110, assistFalloff: 2.5,           // px/s each second along your heading at the horizon, x (1 - d/pull radius)^assistFalloff
        assistMin: 0.7,                            // only while you fly faster than this x top speed (no help just drifting about)
        outPull: 0.2,                              // pull on the ship while it heads away from the hole (x ship)
        drag: 0.5,                                 // x the ship's drag while it is over top speed, so the boost carries
        decay: 80,                                 // px/s less allowance over top speed every second
        trail: 12 },                               // px/s over top speed before the ship sheds a violet streak
      // b55 (Connor): shots bend round it. Your shots and raider shots keep their speed but turn toward it:
      // up to shotBend px/s sideways at the horizon, falling off as (1 - d/reach)^shotFalloff, reach = pull radius x shotReach
      shotBend: 700, shotReach: 1.1, shotFalloff: 1,
      // b55 (Connor): gravitational lensing. Everything drawn behind it (stars, the haze and, with rocks on,
      // the meteors) is redrawn bent round it: a point lens with its Einstein ring at horizon x ring px.
      lens: { on: true, ring: 2.9,                 // x the horizon: where the light from straight behind it ends up
        reach: 0.8, maxR: 150,                     // bending fades to nothing at pull radius x reach (at most maxR px)
        rocks: true },                             // bend the meteors too (false: only stars and the haze)
      // its disc, jets and glow brighten as it feeds: start + perSec x seconds + perMeal x meal points (0..1),
      // never under its stage's glow
      glow: { start: 0.04, perSec: 0.006, perMeal: 0.05 },
      lore: "A DEAD STAR THAT FELL IN ON ITSELF. NOTHING THAT CROSSES ITS HORIZON COMES BACK: NOT ROCK, NOT ALIENS, NOT LIGHT. PILOTS SLING AROUND ITS EDGE FOR SPEED AND LEAD THE ALIENS IN." },
    // a spinning neutron star sweeps its beams across the field (first: s until the first one).
    // Big and medium meteors block them (and crack after crackSecs).
    // It sits in the corner and lights up only while a beam crosses the field: the edge where the beam will come in
    // shows a dashed line for sweepWarn s first.
    // stages, by sector of its act: spin = radians per second, beams = 1 or 2, idle = x spin while no beam is on the field
    pulsar: { corner: [16, 16], sweepWarn: 1.4,
      stages: [{ spin: 0.32, beams: 1, idle: 2.6 }, { spin: 0.36, beams: 2, idle: 1 }, { spin: 0.45, beams: 2, idle: 1 }, { spin: 0.55, beams: 2, idle: 1 }],
      coreR: 5, first: 2.5, beamW: 3, crackSecs: 1.4,
      // its kills are YOURS now: aliens, larvae and meteors the beams destroy pay points and charge
      payKills: true,
      // GRAZE: fly within w px of a live beam's edge without touching it and your abilities charge:
      // `charge` kill-charges every `every` s of grazing
      graze: { w: 9, every: 0.35, charge: 1 },
      lore: "A NEUTRON STAR SPINNING FASTER THAN ANY ENGINE. TWICE EACH TURN ITS BEAMS CUT THE SKY CLEAN. ROCK STOPS THEM FOR A MOMENT. ALIENS CAUGHT IN THE LIGHT ARE GONE." },
    // two linked portals that drift round the field: your ship, shots, raiders, meteors, comets and
    // gems that fly into one come out of the other. A kill by a shot that went through pays a medal.
    // your shots that go through come out as PORTAL BOLTS (seek the nearest enemy,
    // +boltDmg, pierce boltPierce), and your ship comes out with a speed kick and a PORTAL BURST (a small nova, once per burstCool s)
    wormholes: { r: 12, drift: 9, cool: 0.5, shotCatch: 0.95,
      boltDmg: 1, boltPierce: 1, boltLife: 1.1, boltSpeed: 240, seekRange: 170, seekTurn: 5,
      boost: 1.3, burstInv: 0.5, shipCool: 0.8, burstCool: 2.5,
      // b55 (Connor: no camping one side to feed the portal bolts): the pair stays open open s, flickers for
      // the last warn s, shrinks shut over shut s, is gone gone s, then opens again somewhere new
      open: [5, 8], warn: 1.2, shut: 0.5, gone: [1.5, 2.5],
      burst: { id: "portal", radius: 44, secs: 0.3, push: 40, bossDamage: 0, blastSound: "evPortal" },
      lore: "TWO MOUTHS OF ONE TUNNEL THROUGH SPACE. FLY INTO ONE, LEAVE BY THE OTHER, ON THE SAME HEADING. SO DO SHOTS. THE BEST PILOTS FIRE INTO THE NEAR MOUTH AND HIT WHAT HIDES AT THE FAR ONE." },
    // a star on the edge counts down. Clear the wave before it blows (escapeGems), or hide in the
    // shadow of a big or XL meteor when the shockwave rolls across. b39 (Connor): it kills outright (no shield saves you). The blast clears raiders it catches.
    // stages, by sector of its act: grow = how swollen it is (0..1), flares = its flares below, blast = the countdown
    supernova: { stages: [{ grow: 0 }, { grow: 0.2, flares: [10, 14] }, { grow: 0.4, flares: [7, 10] }, { grow: 0.6, blast: true }],
      // FLARES: every flares[0..1] s it marks a wedge through your ship for warn s, then throws a front of fire down it.
      // A big or XL meteor's shadow covers you. It costs you your shield; with none up it shoves you (push px/s) and
      // burns off `fuel` of your tank. It never costs a ship.
      flare: { arc: 0.4, warn: 1.7, speed: 230, push: 90, fuel: 0.5 },
      fuse: [24, 1.6, 32, 55],          // seconds: base + per raider in the wave, clamped [min, max]
      warn: 6, speed: 260, escapeGems: 3,
      // b64 (Connor): it sits in one of the TOP CORNERS, and it is bigger: radius size[0] + size[1] as it swells
      size: [58, 32],
      // b64: the shadow of every big or XL meteor is LOCKED in place when it blows: if you were covered by a
      // rock then, you stay covered until the front has passed, even if that rock moves or breaks
      lockShadows: true,
      shadowEarly: 0.22,                           // how strongly the shadow wedges show before the last warn s (then full)
      // b64: the blast kills aliens and larvae caught in the open, and burns up small and medium meteors
      // (they turn to dust, no pieces): all YOUR kills, with points. Big and XL meteors (the cover) are only pushed.
      payKills: true, burnRocks: true,
      // b64 the countdown on the hive's heartbeat: in the last warn s the star throbs and ticks on every beat,
      // then for the last quiet s it shrinks, stops flaring and the heartbeat goes silent. Then it blows.
      quiet: 0.9,
      lore: "A STAR AT THE END OF ITS LIFE, SWELLING AND SHUDDERING. WHEN IT GOES, THE SHOCKWAVE CROSSES A WHOLE SECTOR IN SECONDS. ONLY THE SHADOW OF A BIG ROCK IS SAFE." },
    // a huge wreck drifts across. Its cargo containers break open when shot: gems, hostile drones
    // (Flitters), scrap, and upgrade caches. Your ship bumps off the hull; it soaks up shots.
    // b56 (Connor): a RANDOM ENCOUNTER on any normal wave (never a boss wave), not a gate event.
    //   arrive: [min, max] s into the wave before it comes in (how often: AREAS.encounterRoll, b72).
    //   droneCol: Flitters only ever come out of PURPLE containers, and purple containers always hold them.
    //   caches: how many upgrade caches a wreck carries (different ones), picked by weight from CACHES below.
    derelict: { speed: 13, enterMul: 5, w: 150, h: 34, delay: 1.5, crateHp: 2,   // b47 enterMul: x speed until fully on screen
      arrive: [3, 12], warnSecs: 3,
      crates: ["gems", "gems", "gems", "drones", "drones", "salvage", "scrap", "cache", "cache"],   // b41: one SALVAGE crate (a ship part, data/salvage.js)
      crateCols: ["#d0802c", "#2c9fd0", "#c84040", "#c8b02c", "#4caf5c"], droneCol: "#9a4ae8",
      gems: [3, 5], drones: 4, cacheSecs: 12, bump: 0.45,
      // UPGRADE CACHES (b56, Connor: more upgrades like the signature-shot one). Timed ones last secs and stack
      // with everything else (mods = stat mods while it lasts, like depot items). weapon = the old b38 cache.
      //   overdrive: every main-gun shot brings a signature bolt   charge: abilities full + warp ready
      //   shield: shield up now   orbiters: lost orbiters come back
      caches: 2,
      cacheTypes: {
        weapon:  { name: "WEAPON CACHE", desc: "SIGNATURE SHOTS", secs: 8, weight: 3, col: "#ffd23a", overdrive: true, charge: true },
        rapid:   { name: "RAPID CYCLER", desc: "FIRE RATE UP", secs: 12, weight: 3, col: "#ff8a3a", mods: { fireGap: { mul: 0.6 }, shots: { add: 1 } } },
        heavy:   { name: "HEAVY ROUNDS", desc: "+1 DAMAGE, PIERCING", secs: 12, weight: 3, col: "#ff4a6a", mods: { damage: { add: 1 }, pierce: { add: 1 } } },
        scope:   { name: "LONG SCOPE", desc: "SHOT RANGE AND SPEED UP", secs: 15, weight: 2, col: "#7fe0ff", mods: { shotLife: { mul: 1.5 }, shotSpeed: { mul: 1.25 } } },
        burner:  { name: "AFTERBURNER", desc: "THRUST AND TOP SPEED UP", secs: 12, weight: 2, col: "#ffe08a", mods: { thrust: { mul: 1.4 }, topSpeed: { mul: 1.3 }, fuelRegen: { mul: 2 } } },
        barrier: { name: "BARRIER CELL", desc: "SHIELD UP, ORBITERS BACK", weight: 2, col: "#6aa8ff", shield: true, orbiters: true },
        charge:  { name: "POWER CELL", desc: "ABILITIES FULL, WARP READY", weight: 2, col: "#b8ff6a", charge: true },
      },
      lore: "A FLEET FREIGHTER LOST WITH ALL HANDS, STILL CARRYING ITS LAST LOAD. SALVAGERS SAY THE CONTAINERS HOLD GEMS, AND THAT SOME OF THEM HOLD THE THINGS THAT KILLED THE CREW." },
    // a friendly hauler crosses under attack: raiders shoot at it (aimShare of their aimed shots),
    // meteors, raiders and Flitters that hit it do damage. Get it across (or clear the wave) for gems + points.
    // b72 (Connor): a random encounter (AREAS.encounterRoll) and it HELPS you on the way across:
    //   drops: every [min, max] s (first after `first` s) it throws out a SUPPLY POD you fly into. kinds = the
    //   derelict's cacheTypes ids by weight: shield, ability charge and the special weapons. life: s before it fades.
    convoy: { speed: 15, w: 40, h: 14, hp: 24, arrive: [3, 10], warnSecs: 3, aimShare: 0.5,
      drops: { first: 2.5, every: [5, 8], life: 12, speed: 22, drag: 1.2, pickR: 7,
        kinds: { barrier: 3, charge: 3, weapon: 2, rapid: 1, heavy: 1, scope: 1 } },
      rockDmg: [2, 1, 1, 3, 4, 5], shotDmg: 1, ramDmg: 2, cometDmg: 3,   // rockDmg by meteor size: big, medium, small, XL, HUGE, COLOSSAL
      // b39 (Connor): your fire and rams hurt it, lightly: per hit, and never more than friendlyCap hp a second
      friendlyShot: 0.25, friendlyAbility: 0.5, ramFriendly: 0.5, friendlyCap: 0.5,
      gems: 4, perfectGems: 4, points: 2500, spill: 2,   // perfectGems: more if it takes no damage; spill: gems if it is lost
      lore: "FLEET HAULERS STILL RUN SUPPLIES BETWEEN THE LAST OUTPOSTS. THE ALIENS KNOW THE ROUTES. A HAULER UNDER ESCORT THROWS OUT SUPPLY PODS, AND ONE THAT GETS THROUGH PAYS IN GEMS." },
  },
};
