"use strict";
/* =====================================================================
   NOVA — ENEMY STAT TABLES
   ---------------------------------------------------------------------
   Every hostile (raiders, the Harrow boss, comets, Flitters) and the
   allied orbiters. Sprites for these live in sprites.js, colors in
   palette.js. Wave pacing (how many raiders a wave sends) is in levels.js.
   ===================================================================== */
const ENEMY_DATA = {
  // ===================================================================
  // RAIDERS
  // ai: cruise (flies across, turns now and then), weave (cruise + bob
  // up and down), lancer (blinks, then dashes at you).
  // fire.aim: "player" (at you, +/- spread) or "random". spread can
  // tighten per wave / per point scored (needle) down to spreadMin.
  // fire.range: only fires while you are this close (px); speed: x shot speed.
  // Needles (b3): range 100, shots x1.4: they hold fire until close, then
  // shoot fast, so they no longer snipe from across the screen.
  // b12 (Connor, Dec 16 2026): every gun raider works like the Needle now: it only fires within its
  // range, and the longer the range the slower its shots. Skimmer (125 px, x1.25, a little quicker
  // to fire, glows before firing until wave 8) is almost as tough as the Needle; Warden 160 px x0.7;
  // Manta 170 px x0.8 (still random aim). Lancers dash, they don't shoot.
  // weight: how often it is picked once fromWave is reached.
  // sprite: <sprite>0 and <sprite>1 frames in sprites. hum: engine notes.
  // ===================================================================
  enemies: {
    manta:   { name: "MANTA",   ai: "cruise", r: 7, speed: 40, points: 250,  xp: 3, hp: 1, fromWave: 1, weight: 2, group: true,
               sprite: "manta", hum: [392, 311], humGap: 0.2, humRate: 5,
               fire: { gap: [1.2, 1.8], aim: "random", range: 170, speed: 0.8 } },
    needle:  { name: "NEEDLE",  ai: "cruise", r: 4, speed: 64, points: 1000, xp: 6, hp: 1, fromWave: 1, weight: 0,
               sprite: "needle", hum: [1320, 990], humGap: 0.12, humRate: 8, achievement: "needle",
               fire: { gap: [0.7, 1.1], aim: "player", range: 100, speed: 1.4, spread: 0.45, spreadPerWave: 0.04, spreadPerScore: 1 / 60000, spreadMin: 0.05,
                       // b10: before wave early.until it glows for tell s before each shot and its shots fly at x speed (not x1.4)
                       early: { until: 8, tell: 0.4, speed: 1.15 } } },
    skimmer: { name: "SKIMMER", ai: "weave",  r: 5, speed: 64, points: 400,  xp: 5, hp: 1, fromWave: 3, weight: 1, group: true, weave: 34,
               sprite: "skimmer", hum: [784, 622], humGap: 0.2, humRate: 5,
               fire: { gap: [0.9, 1.3], aim: "player", range: 125, spread: 0.12, speed: 1.25,
                       early: { until: 8, tell: 0.4, speed: 1.05 } } },
    lancer:  { name: "LANCER",  ai: "lancer", r: 4, speed: 44, points: 500,  xp: 4, hp: 1, fromWave: 5, weight: 1, flip: true,
               sprite: "lancer", hum: [1046, 880], humGap: 0.2, humRate: 5,
               // b14 (Connor: it missed its dash, then sat still; then "remove the lancer's dash"): it hunts you
               // instead, steering straight at you at chaseSpeed px/s, turning chaseTurn rad/s, and rams
               chaseSpeed: 72, chaseTurn: 2.0 },
    layer:   { name: "WARDEN",  ai: "cruise", r: 6, speed: 30, points: 600,  xp: 5, hp: 2, fromWave: 7, weight: 1, stat: "warden",
               sprite: "layer", hum: [262, 233], humGap: 0.2, humRate: 5,
               fire: { gap: [1.8, 2.4], aim: "player", range: 160, spread: 0.1, speed: 0.7 } },
    // b18: the Harrow's shield relays (never spawned on their own: weight 0, BOSS.relays sets their hp)
    // b23: the Spindle's dash pylons (never spawned on their own; harmless: touching one pops it)
    pylon:   { name: "PYLON",   ai: "pylon",  r: 4, speed: 0, points: 100, xp: 1, hp: 1, weight: 0, noGem: true, bossOnly: true, harmless: true,
               sprite: "pylon", lore: "EACH TIME THE SPINDLE DASHES, ITS DRIVE SHEDS CHARGED PYLONS ALONG THE LINE, STILL TETHERED TO IT. SHOOT ONE AND THE CHARGE RUNS BACK UP THE TETHER, JOLTING IT. POP THE WHOLE SET AND IT OVERLOADS, STUNNED FOR A FEW SECONDS." },
    relay:   { name: "RELAY",   ai: "relay",  r: 4, speed: 0, points: 150, xp: 2, hp: 2, weight: 0, noGem: true, bossOnly: true,
               sprite: "relay", lore: "THREE RELAY DRONES ORBIT THE HARROW AND FEED ITS SHIELD. WHILE ALL THREE FLY, YOUR SHOTS SPARK OFF. EACH ONE YOU DOWN WEAKENS THE SHIELD AND SLOWS IT. THEY COME BACK IF YOU WAIT, AND IT CALLS THEM ALL BACK AS ITS HULL BREAKS." },
  },
  // Needles are rolled first: odds = base + perWave x (wave-1) + score x perScore, clamped
  needleOdds: { base: 0.1, perWave: 0.06, perScore: 1 / 60000, min: 0.1, max: 0.5 },
  // raiders (not Flitters) leave a gem this rarely; the Raider Contract boon adds to it (+5% a level)
  raiderGemChance: 0.06,
  // ===================================================================
  // ELITE RAIDERS: now and then a raider comes with an affix. Odds:
  // chance + perWave x (wave - fromWave), up to max, times the area's and
  // heat's "elites". Elites pay points x pointsMul and XP x xpMul and always
  // drop gems. Group raiders (Mantas, Skimmers in formation) are never elite.
  //   hp: extra hits   speed: x flying speed   fire: x time between shots
  //   split: Mantas it breaks into   cloak: see-through unless this close (px)
  // ===================================================================
  elites: {
    fromWave: 4, chance: 0.06, perWave: 0.01, max: 0.3, pointsMul: 2, xpMul: 2, gems: 1,   // gems was 2 (b3: too many gems)
    affixes: [
      { id: "shield", name: "SHIELDED", col: "#62eaff", hp: 2,
        lore: "A RAIDER WRAPPED IN A STOLEN FLEET BARRIER. THE RING SOAKS TWO HITS BEFORE THE HULL FEELS ANYTHING. CONCENTRATE FIRE." },
      { id: "swift", name: "SWIFT", col: "#b7ff62", speed: 1.6, fire: 0.75,
        lore: "OVERCLOCKED ENGINES AND A HAIR-TRIGGER GUN. SWIFT RAIDERS BURN OUT WITHIN A YEAR, AND THEY KNOW IT. THEY FLY LIKE IT." },
      { id: "split", name: "SPLITTING", col: "#ff63c8", split: 2,
        lore: "A CARRIER HULL PACKED WITH TWO MANTAS. BREAK THE SHELL AND THE PASSENGERS SCATTER, STILL ANGRY." },
      { id: "cloak", name: "CLOAKED", col: "#a58cff", cloak: 46,
        lore: "PHASE PLATING BENDS STARLIGHT AROUND THE HULL. YOU WILL SEE THE SHIMMER, THEN THE SHOT. IT SHOWS ITSELF UP CLOSE." },
    ],
  },
  // ===================================================================
  // RAIDER FORMATIONS (Dec 2026): some waves send formations: a COMMANDER
  // (an elite of kind `leader`) with `wing` raiders holding a V behind it.
  // Down the commander and the wing BREAKS: it stops firing for breakSecs,
  // slows to breakSlow and pays bonus points. Wings down first? The
  // commander just flies on alone.
  //   fromWave / chance: odds a non-boss wave is a formation wave (x the
  //   area's elites, so Raider Lane brings more)   wings: [from wave, wingmen]
  //   extraAtOnce: + raiders allowed on screen in a formation wave
  //   affixes: the commander's elite affix is one of these
  // ===================================================================
  formation: {
    fromWave: 6, chance: 0.3, maxChance: 0.6, leader: "layer", wing: "manta", wings: [[14, 4], [10, 3], [6, 2]],
    spacing: 13, extraAtOnce: 2, breakSecs: 3, breakSlow: 0.6, bonus: 1500, affixes: ["shield", "swift", "cloak"],
    lore: "RAIDER CELLS FLY BEHIND A COMMANDER WHO CALLS THE SHOTS. THE WINGMEN ARE CONSCRIPTS: TAKE THE COMMANDER DOWN AND THEY BREAK, FOR A FEW SECONDS AT LEAST.",
  },
  // ===================================================================
  // BOSSES: one comes every boss.every waves (5, 10, 15 ...), taking turns
  // in bossOrder. hp grows by hpStep each time that boss returns, points
  // by the boss count. Each one's behavior: BOSS_AI in game/enemies.js
  // (the Harrow) and game/bosses.js (the others).
  // ===================================================================
  bossOrder: ["harrow", "maw", "spindle"],
  boss: {
    id: "harrow", sprite: "harrow", short: "HARROW", lore: "THE HARROW WAS A FLEET TENDER ONCE, BUILT TO HAUL ORE BETWEEN THE BELTS. THE RAIDERS GUTTED IT, BOLTED ON GUNS AND A FLIGHT DECK, AND NOW IT LEADS THEIR RAIDS. IT NEVER COMES ALONE: ITS MANTA ESCORT FLIES IN BESIDE IT. ONE AIMED SHOT AT A TIME. PATIENT. RELENTLESS.",
    name: "THE HARROW", every: 5, hp: 14, hpStep: 5,   // hits: 14, +5 each time it returns
    shotGap: [1.15, 0.8],                              // seconds between shots (calm, below half hp); was 1.5 / 1.1
    w: 28, h: 12, points: 5000, gems: 6, xp: 30,   // b40: gems 3 -> 6 (gems are the one currency; feat shards gone)
    enterDelay: 2.5, home: 40,
    // it flies in from a random point on a random edge (no safe spot to camp) to its patrol near
    // the top: at least enterSpeed px/s, and fast enough to arrive within enterSecs
    enterSpeed: 110, enterSecs: 1.5,
    contactGrace: 0.5,                                 // it can't ram you while flying in, nor for this long after it arrives
    flittersEvery: 4, flitters: 1,                     // every 4th attack calls 1 Flitter instead (was 5th)
    shotSpeed: 1.15, lead: 0.5,                        // was 0.9; lead: aims this much ahead of where you are flying
    rageWing: 2,                                       // at half hp it calls this many more Mantas
    // b3 (Dec 15 playtest: 4 boss fights, no hits, first Harrow down in 13s): bosses got meaner, not
    // tougher. Faster aimed shots that lead you, never held back by the raiders' shot limit; hp unchanged
    // Mantas that fly in with it: 2 on one side, 1 on the other, then break off and fly as usual
    escort: { kind: "manta", pair: 2, single: 1, gap: 22, step: 13 },
    // b18 RELAYS (Connor, Dec 16 2026): n drones orbit it (radius r px, spin rad/s) and feed its shield.
    // Its damage taken goes by how many still fly: shield[alive] (all 3 up: shots spark off). Each relay
    // you kill slows its patrol and its attacks by slow. Once all are down, they come back after respawn s
    // (the clock only runs while the shield is fully down, so a slow ship never falls behind).
    // phases: every 1/phases of its hull you break, it calls all its relays back (they fly out from the
    // hull over deploy s and can't be hit until out), so a strong ship can't skip them: the fight is
    // gated by relays, not by hp. Aim: ~30-45 s fights on fresh and maxed ships alike.
    relays: { n: 3, hp: 3, r: 24, spin: 1.3, deploy: 3, respawn: 9, shield: [1, 0.4, 0.15, 0], slow: 0.15, phases: 4 },
    // b10 (Dec 16 2026, Connor on a fresh Nova Prime: first Harrow 0-3, "far faster than my ship, its shots
    // cover an area until one catches me"): its FIRST fight (wave 5) uses these instead. Later Harrows unchanged.
    //   patrolMax / rageMax: top patrol speed as a share of the base ship's top speed (CFG.stats.topSpeed)
    //     (on a wide screen the old patrol topped ~130 px/s, ~185 enraged: faster than a 116 px/s ship)
    //   tell: seconds it glows before each shot (a flash under the hull), so you can see it coming
    //   shots are slower, lead you less and come further apart; a smaller escort and rage wing
    first: {
      patrolMax: 0.5, rageMax: 0.65, enterSpeed: 90, enterSecs: 2.2,
      shotGap: [1.7, 1.25], shotSpeed: 0.95, lead: 0.15, tell: 0.45, rageWing: 1,
      escort: { kind: "manta", pair: 1, single: 1, gap: 22, step: 13 },
      // b16 had an every-4-hits barrier here; b18 replaced it with the relays below (Connor: boss fights
      // need mechanics, not speed, hp or shot stats, so one boss works for fresh and maxed ships)
      hp: 15,
      relays: { hp: 2, spin: 0.9, deploy: 2.5, respawn: 11, phases: 3 },
    },
  },
  // the Maw: warps in, drifts, fires fans of three, and now and then
  // inhales, dragging your ship toward it, then spits a wider fan
  maw: {
    id: "maw", name: "THE MAW", short: "MAW", sprite: "maw", hp: 24, hpStep: 7, w: 24, h: 14,   // hp was 18/6 (died in 10s, Dec 15 playtest); 22 -> 24 in b23
    points: 6000, gems: 7, xp: 40, warpSecs: 1.2, drift: 26, top: 0.12, low: 0.5,
    // b3: faster fans (5 wide below half hp), inhales more often and pulls harder, wider spit
    shotGap: [1.35, 1.0], fan: 3, fanRage: 5, fanSpread: 0.22, shotSpeed: 1.0, lead: 0.35,   // was 1.7/1.25, speed 0.85
    inhaleEvery: 4, inhaleSecs: 3, pull: [70, 100], spit: 7, spitSpread: 0.6,                // was 4, [55, 80], 5, 0.5; b23: every 3rd -> 4th, 2.2 -> 3 s
    // b23 MEAL (Connor, Dec 16 2026: boss fights need mechanics, not stats; b22 Maws died in 14-16 s).
    // Its hide shrugs off most damage: only armor of each hit gets through. When it inhales it also
    // reels in up to meal.n big/XL meteors within meal.range px (none near: it drags one in from the
    // void, call x range away, below it). A reeled meteor flies at its mouth at meal.speed px/s; your
    // shots don't break it, each one shoves it meal.push px/s faster (up to maxSpeed), and its own
    // shots pass through it. Swallowed before the inhale ends: it CHOKES for choke s, holding still and
    // holding fire, and its weak point takes weak x damage. Not in time: the meteor drifts free and it
    // spits as before. Its hull breaks in phases quarters: chipping through the hide stops at the
    // next phase line, each choke opens the next one and can take at most one phase (bite) before it
    // coughs the meteor up, so every ship needs 3 chokes however hard it hits.
    // Sim (bot, no dodging): fresh ~42 s, strong ~30-44 s (b22 data: 14-16 s).
    armor: 0.25,
    meal: { n: 1, range: 150, call: 0.85, speed: 55, push: 22, maxSpeed: 170, choke: 3, weak: 1.5, phases: 4, hints: 2 },
    lore: "NOBODY BUILT THE MAW. FLEET SURVEYORS FOUND IT FEEDING AT THE EDGE OF A VOID RIFT, SWALLOWING ORE, WRECKS AND LIGHT. ITS HIDE TURNS ASIDE MOST FIRE. WHEN IT INHALES IT REELS IN A BIG METEOR: SHOOT THE METEOR TO DRIVE IT INTO THE MOUTH BEFORE THE BREATH ENDS, AND THE MAW CHOKES. STRIKE ITS WEAK POINT THEN.",
  },
  // the Spindle: streaks across the sky to enter, then hangs near the top;
  // it marks a line through your ship and dashes along it, firing pairs between dashes
  spindle: {
    id: "spindle", name: "THE SPINDLE", short: "SPINDLE", sprite: "spindle", hp: 16, hpStep: 5, w: 26, h: 8,
    points: 7000, gems: 8, xp: 45, home: 34, streakSpeed: 420,
    // b3: quicker pairs that lead you, less warning, dashes every 2nd attack below half hp, and a
    // dash sheds shots up and down from its line (one pair every dropPx px)
    shotGap: [1.1, 0.8], pair: 0.24, shotSpeed: 1.15, lead: 0.5,                  // was 1.4/1.0, 0.28, speed 1
    dashEvery: 3, dashEveryRage: 3, warnSecs: 0.5, dashSpeed: 230, lowest: 0.62,   // warn was 0.9
    // b11 (Connor, Dec 16 2026: dashed too often at low hp, too fast to punish after a dodge): rage no longer
    // dashes every 2nd attack or dashes faster (dashRage x speed), dash 330 -> 230, slips off the side at
    // exitSpeed (was dashSpeed), glides back in at returnSpeed (was up to ~3x the distance a second) and holds
    // fire for recover s once back: your window to shoot it. Less warning instead: 0.75 -> 0.5 s.
    dashRage: 1, exitSpeed: 200, returnSpeed: 70, recover: 1.2,
    dropPx: 44, dropSpeed: 0.65,
    // b23 PYLONS (Connor, Dec 16 2026; b22 Spindle took 68 s and 2 ships: make it fair and readable, not
    // longer). Each dash leaves pylons.n pylons spread along its line (raider kind "pylon": hp 1, harmless
    // to touch, a ram pops it too), tethered to the Spindle by a spark line. Shoot one and a shock runs up
    // the tether: shock hits of damage (no matter where it flies) and a stun of stun s. Pop the whole set
    // and it OVERLOADS: overload s stunned instead. A set fades after life s or when it dashes again.
    pylons: { n: 3, shock: 1, stun: 0.8, overload: 2.5, life: 12 },   // sim (bot, no dodging): fresh ~20-50 s (was 67-111), strong ~14-25 s
    lore: "A RAIDER COURIER THAT OUTRAN EVERY FLEET INTERCEPTOR SENT AFTER IT. ITS PILOT NEVER DOCKS. WHEN THE SPINDLE DRAWS A LINE ACROSS THE SKY, GET OFF THAT LINE. ITS DRIVE SHEDS CHARGED PYLONS ALONG THE PATH: SHOOT THEM AND THE CHARGE RUNS BACK UP INTO IT.",
  },
  // the fast meteor: one streaks across now and then, roughly every 2-4 waves
  comets: {
    fromWave: 2, speed: 155, speedPerWave: 3, speedMax: 200, warn: 1, points: 1000,
    chance: [0.1, 0.4, 0.75, 1],                       // odds it comes this wave, by waves since the last one (1, 2, 3, 4+)
    delay: [5, 20],                                    // seconds into the wave it comes
    oreChance: 0.3,                                    // ore-rich: glowing trail, blue sparks, more gems
    gems: 1, oreGems: 2,                               // gems it leaves when it is destroyed (always)
    bossDamage: 4,                                     // hits it does to the Harrow on the way through
  },
  // b18 cosmic event in boss fights: a SOLAR FLARE. first s after the boss arrives (then every gap s) the
  // sky glows from one edge for warn s, then a white flash stuns the boss for stun s: it holds still and
  // holds fire, and the Harrow's relays stop orbiting (easy to pick off). Helps a weak ship most.
  flare: { first: [9, 13], gap: [16, 22], warn: 1.5, stun: 3,
    lore: "THE STARS OUT HERE ARE RESTLESS. WHEN ONE EDGE OF THE SKY GLOWS, A FLARE IS COMING: ITS FLASH BLINDS THE BOSS FOR A FEW SECONDS, AND THE HARROW'S RELAYS FREEZE IN PLACE. STRIKE THEN." },
  flitters: {
    fromWave: 6, flock: 2, flockGrowEvery: 4, flockMax: 8,
    flocks: [[12, 3], [8, 2], [6, 1]],                 // [from wave, flocks per wave]
    speed: 20, speedPerWave: 1, speedPerWaveMax: 25, points: 60,
    gap: [6, 12], gapExtra: 4, safeSecs: 0.6,
  },
  // allies: the drones that circle your ship
  // ===================================================================
  // ORBITERS: allied drones circling the ship. Each blocks one hit for you.
  // Ships carry them (orbiters: [...] on each ship in config.js), up to max,
  // and launch with all of them. Lost ones return at the next sector (or
  // with gems). Every orbiter shares one ring (radius, spin) and keeps its
  // own spot on it, so they all circle in step.
  // Each entry is one orbiter type at one level; there are no pair bonuses.
  //   fireRate  seconds between shots (0 = never fires). Ship stats scale
  //             it (orbiterGap), and range / shotSpeed too.
  //   range     px it looks for a target    shotSpeed  px/s
  //   targets   "rocks" (meteors) or "enemies" (raiders, the Harrow, Flitters)
  //   cooldown  seconds between uses of its power (0 = none)
  //   power     "shield": adds charge (1 = a full shield) to your shield
  //   sprite    picture in sprites.js       short  Hangar label
  // To add one: add an entry (e.g. attack3); for a new kind of power, add an
  // entry to ORBITER_POWERS (game/abilities.js).
  // ===================================================================
  orbiters: { max: 4, radius: 13, spin: 1.1,
    hit: { rock: 0, shot: 2, flitter: 2 },                             // b4: smaller hitboxes (were rock pad 2, shot/flitter 3)
    legacy: { attack: "attack1", shield: "shield1" },                   // old save names
    classes: {
    attack1:  { name: "ATTACK I",  short: "ATK1", sprite: "orbiter_attack1",  targets: "enemies", fireRate: 0.85, range: 115, shotSpeed: 230 },
    attack2:  { name: "ATTACK II", short: "ATK2", sprite: "orbiter_attack2",  targets: "enemies", fireRate: 0.65, range: 130, shotSpeed: 250 },
    breaker1: { name: "BREAKER I", short: "BRK1", sprite: "orbiter_breaker1", targets: "rocks",   fireRate: 0.85, range: 115, shotSpeed: 230 },
    breaker2: { name: "BREAKER II",short: "BRK2", sprite: "orbiter_breaker2", targets: "rocks",   fireRate: 0.65, range: 130, shotSpeed: 250 },
    shield1:  { name: "SHIELD I",  short: "SHD1", sprite: "orbiter_shield1",  fireRate: 0, cooldown: 12, power: "shield", charge: 0.5 },
    shield2:  { name: "SHIELD II", short: "SHD2", sprite: "orbiter_shield2",  fireRate: 0, cooldown: 10, power: "shield", charge: 0.75 },
  } },
};
