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
  // Needles: range 100, shots x1.4: they hold fire until close, then shoot fast.
  // Every gun raider works like the Needle: it only fires within its
  // range, and the longer the range the slower its shots. Skimmer (125 px, x1.25, a little quicker
  // to fire, glows before firing until wave 8) is almost as tough as the Needle; Warden 160 px x0.7;
  // Manta 170 px x0.8 (still random aim). Lancers dash, they don't shoot.
  // weight: how often it is picked once fromWave is reached.
  // sprite: <sprite>0 and <sprite>1 frames in sprites. hum: engine notes.
  // ===================================================================
  enemies: {
    // b62 THE VETCH (Connor, Dec 20 2026): every raider is now a caste of one alien hive species. Ids
    // (manta, needle ...) stay for saves, stats and medals; names, sprites, colors and movement are new.
    // move: the HIVE steering model (RAIDER_AI.hive in game/enemies.js). The alien steers its velocity
    // toward a goal point at most `turn` rad/s and `accel` px/s/s, so every change is a curve:
    //   band [min, max] px it keeps from your ship, circling you `orbit` rad ahead of where it is
    //   wander: rad of smooth random drift on that goal (noise, never a repeating sine), wanderRate how fast it drifts
    //   burst [x speed, [s min, max]] and glide [x speed, [s min, max]]: insect rhythm, dart then coast
    //   weave {amp [rad], rate [rad/s]}: each alien picks its own and they drift (Weavers)
    //   flock: Drones in a group hold together (coh) and match heading (ali); sep: px kept from other aliens
    //   avoid: px of extra room it gives meteors; pincer: aliens of this kind circle you from opposite sides
    //   relocate: px/s sidestep right after it fires (Stingers never shoot twice from one spot)
    //   jink {chance, cool s, speed px/s, fromWave}: may sidestep a main-gun shot about to hit it.
    //     Seeking shots (Nova Launcher, seeking guns) and abilities are never dodged.
    // fire.tell: s of a big red ring before each shot (deadly castes only, every wave); common castes none.
    // b63 (Connor: slower aliens can take more than one hit): shell {hits, fromWave} = chitin plates that soak hits
    // before the body (drawn as a cracked rim; an elite's shield goes first). Only the slow castes carry one.
    // A flock of Drones darts and glides together (one shared rhythm), so the whole group surges at once
    manta:   { name: "DRONE",   ai: "hive", r: 7, speed: 52, points: 250,  xp: 3, hp: 1, fromWave: 1, weight: 2, group: true,
               sprite: "manta", shell: { hits: 1, fromWave: 4 },
               fire: { gap: [1.2, 1.8], aim: "random", range: 170, speed: 0.8 },
               move: { band: [70, 130], orbit: 0.65, wander: 0.9, wanderRate: 0.45, turn: 3.4, accel: 140, sep: 26, avoid: 12,
                       burst: [1.85, [0.3, 0.55]], glide: [0.65, [0.6, 1.4]], flock: { coh: 0.35, ali: 0.5, sync: true },
                       // b83 DRONE SCHOOL (Connor): from fromWave, once `need` Drones are within range px of you they school
                       // up (packed coh, sep px apart) and SWEEP across your path at speed x: each pass aims through the
                       // spot you'll be in lead s, carries on pass px beyond it and misses by miss px (alternating sides),
                       // then turns for the next pass (after secs s, or within near px of its mark). A school doesn't
                       // shoot. Kill one and the rest SCATTER: kicked kick px/s away from it, free for scatter s, and no
                       // school forms again for reform s. It also breaks up if fewer than keep stay within range x hold
                       swarm: { need: 4, range: 180, hold: 1.6, keep: 3, fromWave: 4, speed: 1.3, coh: 0.5, sep: 14, quiet: true,
                                call: "DRONES!", sweep: { lead: 0.5, pass: 90, miss: [15, 35], secs: 3.2, near: 25 },
                                scatter: { kick: 90, secs: 1.6 }, reform: 3 },
                       jink: { chance: 0.22, cool: 2.0, speed: 70, fromWave: 4 } } },
    needle:  { name: "STINGER", ai: "hive", r: 4, speed: 64, points: 1000, xp: 6, hp: 1, fromWave: 1, weight: 0,
               sprite: "needle", achievement: "needle",
               fire: { gap: [0.8, 1.2], aim: "player", range: 150, speed: 1.3, spread: 0.45, spreadPerWave: 0.04, spreadPerScore: 1 / 60000, spreadMin: 0.05,
                       tell: 0.4,
                       // b10: before wave early.until its shots fly at x speed (not x1.4)
                       early: { until: 8, speed: 1.15 } },
               move: { band: [88, 115], orbit: 0.35, wander: 0.6, wanderRate: 0.5, turn: 3.2, accel: 140, sep: 12, avoid: 10,
                       burst: [1.6, [0.3, 0.5]], glide: [0.6, [0.5, 1.2]], relocate: 75,
                       // b70 (Connor: 3 or more in range should group up and swarm): once `need` Stingers are within range px
                       // of you they pack up (coh pulls them together, sep px apart) and circle you one way as one swarm,
                       // closer in (band) and speed x faster. They fire in volleys every volley [s] (the first firstVolley s
                       // after it forms): each one tells, then fires ripple s after the one before. The swarm holds while
                       // at least keep of them are within range x hold px; break it by killing them down to fewer
                       swarm: { need: 4, range: 140, hold: 1.4, keep: 2, band: [62, 82], orbit: 0.7, speed: 1.25, coh: 0.6, sep: 9,
                                volley: [1.5, 2.1], firstVolley: 0.5, ripple: 0.2, call: "SWARM!", callSound: true },
                       jink: { chance: 0.35, cool: 1.8, speed: 80, fromWave: 3 } } },
    // Weavers: a chitin shell (1 hit) from wave 5, room between them (sep) so one shot or blast rarely gets two,
    // and a group shields each other:
    // while two or more of a group fly within guard.range px, each one's shell grows back guard.regrow s after it cracks
    skimmer: { name: "WEAVER",  ai: "hive", r: 5, speed: 64, points: 400,  xp: 5, hp: 1, fromWave: 3, weight: 1, group: true,
               sprite: "skimmer", shell: { hits: 1, fromWave: 5 }, guard: { range: 70, regrow: 4 },
               fire: { gap: [0.9, 1.3], aim: "player", range: 125, spread: 0.12, speed: 1.25,
                       early: { until: 8, speed: 1.05 } },
               move: { band: [55, 105], orbit: 0.8, wander: 0.5, wanderRate: 0.4, turn: 3.0, accel: 120, sep: 22, avoid: 10,
                       burst: [1.5, [0.3, 0.55]], glide: [0.75, [0.6, 1.4]], weave: { amp: [0.6, 1.1], rate: [2.2, 3.8] }, pincer: true,
                       jink: { chance: 0.35, cool: 1.8, speed: 75, fromWave: 3 } } },
    lancer:  { name: "RAVAGER", ai: "ravager", huntAfter: 1.2, r: 4, speed: 44, points: 500,  xp: 4, hp: 1, fromWave: 5, weight: 1, flip: true,
               sprite: "lancer",
               // b14 (Connor: "remove the lancer's dash"): it hunts you, steering at you at chaseSpeed px/s, turning
               // chaseTurn rad/s, and rams. b62: it hunts in a rhythm (burst/glide), flanks with other Ravagers, and
               // close in (lunge.range px) its mandibles open (tell s, red ring), then it LUNGES at lunge.speed for
               // lunge.secs, turning only lunge.turn rad/s (dodge sideways), then waits lunge.cool s to lunge again
               chaseSpeed: 72, chaseTurn: 2.0,
               move: { burst: [1.35, [0.4, 0.7]], glide: [0.75, [0.6, 1.3]], weave: { amp: [0.25, 0.45], rate: [1.6, 2.6] }, pincer: true, flank: 40, avoid: 8,
                       lunge: { range: 62, tell: 0.45, speed: 125, secs: 0.55, turn: 0.8, cool: [1.4, 2.2],
                                // b71 FEINT (Connor): from fromWave, a tell may be a bluff (chance): at `at` of the tell its
                                // mandibles snap shut and it peels off sideways for peel s, then comes back and the next
                                // tell (cool s later) is always real
                                feint: { chance: 0.4, at: 0.6, peel: 0.8, cool: 0.5, fromWave: 6 } } } },
    layer:   { name: "OVERSEER", ai: "hive", r: 6, speed: 30, points: 600,  xp: 5, hp: 2, fromWave: 7, weight: 1, stat: "warden",
               sprite: "layer", shell: { hits: 1, fromWave: 7 },
               fire: { gap: [1.8, 2.4], aim: "player", range: 160, spread: 0.1, speed: 0.7 },
               move: { band: [100, 150], orbit: 0.4, wander: 0.7, wanderRate: 0.25, turn: 1.4, accel: 40, sep: 16, avoid: 14,
                       burst: [1.4, [0.5, 0.9]], glide: [0.8, [1, 2]] } },
    // b71 MENDER (Connor, from the rework doc): support caste. It hangs back (band) near the pack and every mend.every s
    // it threads a cyan tendril (mend.beam s) to the most hurt alien within mend.range px and grows back one hit it lost
    // (a cracked shell, an elite's shield): never past what it was born with. No gun. Kill it first.
    mender:  { name: "MENDER",  ai: "hive", r: 5, speed: 36, points: 700,  xp: 5, hp: 1, fromWave: 6, weight: 0.6,
               sprite: "mender", shell: { hits: 1, fromWave: 10 },
               mend: { every: 2.6, range: 80, beam: 0.45, first: [1.5, 2.5] },
               move: { band: [120, 165], orbit: 0.3, wander: 0.8, wanderRate: 0.3, turn: 2.0, accel: 60, sep: 18, avoid: 14, pack: 0.5,
                       burst: [1.4, [0.4, 0.7]], glide: [0.7, [0.8, 1.6]],
                       jink: { chance: 0.25, cool: 2.0, speed: 60, fromWave: 6 } },
               lore: "A SOFT-BODIED VETCH WITH A CYAN CORE AND LONG TRAILING TENDRILS. IT DOESN'T FIGHT. IT HANGS BACK BEHIND THE PACK AND THREADS ITS TENDRILS INTO THE WOUNDED, GROWING BACK CRACKED SHELLS AND BROKEN SHIELDS ONE AT A TIME. IF YOU SEE THE CYAN THREAD, KILL THE MENDER FIRST." },
    // b18: the Harrow's shield relays (never spawned on their own: weight 0, BOSS.relays sets their hp)
    // b23: the Spindle's dash pylons (never spawned on their own; harmless: touching one pops it)
    pylon:   { name: "PYLON",   ai: "pylon",  r: 4, speed: 0, points: 100, xp: 1, hp: 1, weight: 0, noGem: true, bossOnly: true, harmless: true,
               sprite: "pylon", lore: "EACH TIME THE SPINDLE DASHES, ITS DRIVE SHEDS CHARGED PYLONS ALONG THE LINE, STILL TETHERED TO IT. SHOOT ONE AND THE CHARGE RUNS BACK UP THE TETHER, JOLTING IT. POP THE WHOLE SET AND IT OVERLOADS, STUNNED FOR A FEW SECONDS." },
    relay:   { name: "NERVE NODE",   ai: "relay",  r: 4, speed: 0, points: 150, xp: 2, hp: 2, weight: 0, noGem: true, bossOnly: true,
               sprite: "relay", lore: "THREE NERVE NODES HANG ON LIVING TENDRILS ROUND THE HARROW AND FEED ITS SHIELD. WHILE ALL THREE PULSE, YOUR SHOTS SPARK OFF. EACH ONE YOU POP WEAKENS THE SHIELD AND SLOWS IT. THEY REGROW IF YOU WAIT, AND IT GROWS THEM ALL BACK AS ITS HULL BREAKS, UNTIL ITS LAST STAND." },
  },
  shellCol: ["#cbb8ff", "#6a54a8"],                    // b63: chitin plates (def.shell): light rim, dark plate
  // b71 REGROUP (Connor, from the rework doc): from fromWave, an alien of these castes that takes a hit and lives pulls
  // back for secs s at speed x, toward the nearest Mender (else the middle of the other aliens, else just away from
  // you, out to away x its band), then returns to the fight. It won't do it again for cool s.
  // b83 SWARMS (Connor): any hive caste with a move.swarm block swarms (Stingers circle and volley, Drones school and sweep).
  //   rally: a living `kind` (Overseer) within range px of a swarm lets it form with `need` fewer, and makes it
  //     speed x faster and coh x tighter; a pulsing thread links them (kill the Overseer and the boost is gone)
  //   bonus: break a swarm with kills (the kill that leaves it too small, or any kill in a Drone school) and it's
  //     SCATTERED: gems gems at its middle and charge x a raider kill's charge (ability kills give the gems only)
  //   draw: while a swarm is up, others of its caste further out fly to it at speed x and join it
  swarms: { rally: { kind: "layer", range: 160, need: 1, speed: 1.15, coh: 1.3 },
            bonus: { gems: 2, charge: 2, text: "SCATTERED" }, draw: { speed: 1.2 } },
  regroup: { fromWave: 4, castes: ["manta", "skimmer", "layer", "mender"], secs: 2.2, speed: 1.25, cool: 6, away: 1.7 },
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
    fromWave: 6, chance: 0.06, perWave: 0.01, max: 0.3, pointsMul: 2, xpMul: 2, gems: 1,
    affixes: [
      { id: "shield", name: "SHIELDED", col: "#62eaff", hp: 2,
        lore: "A VETCH GROWN A SECOND SHELL OF HARDENED LIGHT. THE RING SOAKS TWO HITS BEFORE THE BODY FEELS ANYTHING. CONCENTRATE FIRE." },
      { id: "swift", name: "SWIFT", col: "#b7ff62", speed: 1.6, fire: 0.75,
        lore: "THE HIVE FEEDS SOME OF ITS YOUNG TOO MUCH. SWIFT ONES MOVE AND SPIT FASTER THAN THEIR CASTE, AND BURN OUT WITHIN A SEASON. THEY FLY LIKE IT." },
      { id: "split", name: "SPLITTING", col: "#ff63c8", split: 2,
        lore: "A GRAVID VETCH CARRYING TWO DRONES UNDER ITS SHELL. CRACK IT AND THE YOUNG SCATTER, ALREADY HUNGRY." },
      { id: "cloak", name: "CLOAKED", col: "#a58cff", cloak: 46,
        lore: "ITS SHELL BENDS STARLIGHT LIKE OIL ON WATER. YOU WILL SEE THE SHIMMER, THEN THE SHOT. IT SHOWS ITSELF UP CLOSE." },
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
    spacing: 24, extraAtOnce: 2, breakSecs: 3, breakSlow: 0.6, bonus: 1500, affixes: ["shield", "swift", "cloak"],
    // b71 SCREEN (Connor, from the rework doc): once on screen, the wing slides round to fly between the Overseer and you,
    // on an arc r px in front of it toward you, spread rad apart; the arc swings at turn rad/s and wingmen ease into
    // their slots at ease /s. Get an angle on the Overseer, or punch through the wing.
    screen: { r: 30, spread: 0.6, turn: 1.3, ease: 4 },
    lore: "AN OVERSEER BINDS A WING OF DRONES TO ITS WILL AND FLIES THEM LIKE ONE BODY. KILL THE OVERSEER AND THE WING LOSES ITS MIND, FOR A FEW SECONDS AT LEAST.",
  },
  // ===================================================================
  // BOSSES: one comes every boss.every waves (5, 10, 15 ...), taking turns
  // in bossOrder. hp grows by hpStep each time that boss returns, points
  // by the boss count. Each one's behavior: BOSS_AI in game/enemies.js
  // (the Harrow) and game/bosses.js (the others).
  // ===================================================================
  // b62: the species itself (a CODEX entry, seen with the first alien)
  vetch: { name: "THE VETCH", col: "#8f6ee0",
    lore: "THE VETCH CAME THROUGH THE VOID RIFT BEHIND THE MAW, A HIVE THAT GROWS ITS SHIPS INSTEAD OF BUILDING THEM. EVERY ONE IS A BODY OF CHITIN AROUND ONE GLOWING CORE, AND EVERY CORE BEATS IN TIME WITH THE HIVE. THEY ATE THE RAIDER FLEETS AND NOW WEAR THEIR HULLS. WHEN A CORE FLARES RED, IT IS ABOUT TO KILL YOU." },
  // ===================================================================
  // b65 ALPHAS (mini bosses, from the alien rework doc): one leads each wave `at` past every `every` (3, 8, 13 ...),
  // from fromWave, never on a boss wave, delay [s] after the wave starts; the normal aliens still fly and the wave
  // isn't won until it is down. Code: game/alphas.js.
  // THE GYRE (Connor's saucer): flies like your ship but faster with a wider turn, dogfights you.
  //   hp (+hpStep each later visit), r px, top px/s, accel / brake px/s/s, turn rad/s (your ship ~3.9 on the stick)
  //   stalk: aims for a point behind px behind your nose (leadSecs ahead of your drift); straight at you inside closeIn px
  //   a run: lined up within lineUp rad and range px, and its cooldown (gap [s], firstRun for the first) is done:
  //     tell s (red ring, cores spin up, tellThrust x speed), then burst shots burstGap s apart (shotSpeed x a raider
  //     shot, leading you by lead), then boostSecs at boostMul x top turning boostTurn x, then swingSecs turning
  //     swingTurn x (the overshoot window), then back to stalking
  //   phase 2 below half hp: rageTop x top, rageSpin x spin, rageGap x gap, rageBurst more shots
  //   abilities: true (b87, Connor): your abilities hurt it, by their boss numbers (bossDamage, at most bossHits). Nova
  //   Pulse can't pull it and Stasis can't pin it. It steers clear of a black hole within holeAvoid x its pull radius and
  //   of pulsar beams (beamAvoid px of room); a live beam that catches an alpha does pulsarDmg once per pulsarCool s (0: none)
  // ===================================================================
  // MINI BOSSES: the Stalker and the Gyre lead the sectors in `schedule`, delay [min, max] s into the fight.
  //   schedule: { sector: which one }, counted from 1 inside each expedition or dive (CFG.expedition), so 8 also means
  //     sectors 23, 38 ... Boss sectors (5, 10, 15) are never theirs.
  //   order: both of them, in the order they fly in when a deep dive pairs them (the last one here comes last)
  //   visitMax: they stop growing (hp, points) at this visit
  //   every entry: hp (+hpStep each later visit of that one in the run), r px (its hit circle, for your shots and for
  //     ramming you; its drawn size follows), enter px/s flying in, points x visit, gems, xp, down = its kill callout,
  //     arrive = the sound it flies in with (data/sounds.js; none = the comet whoosh),
  //     rageText = its banner at half hp
  alphas: { schedule: { 6: "stalker", 8: "gyre", 11: "stalker", 13: "gyre" }, delay: [6, 9], order: ["stalker", "gyre"], visitMax: 4,
    // b82 BIG ELITES: on a wave with no boss and no mini boss, from fromWave, odds chance + perWave x (wave - fromWave), up
    // to max, times the area's and heat's elites, one of kinds (never the same one twice running) joins the wave delay [s]
    // in. It uses its own entry below, then its elite numbers on top (hp, hpStep every hpEvery waves, points, gems, xp).
    // Only one big elite or mini boss flies at a time, and the wave waits for it like any alien.
    bigElites: { fromWave: 6, chance: 0.25, perWave: 0.025, max: 0.5, kinds: ["matron", "beetle"], delay: [7, 12], hpEvery: 15,
      matron: { hp: 4, hpStep: 1, points: 1500, gems: 2, xp: 10 },
      beetle: { hp: 6, hpStep: 2, points: 1500, gems: 2, xp: 10 },
      lore: "THE HIVE'S HEAVY CASTES, GROWN TOO BIG FOR A WING. A BROOD MATRON OR A SIEGE BEETLE CAN TURN UP IN ANY FIGHT NOW, NOT ONLY WHEN AN ALPHA LEADS. EACH ONE FALLS TO A TRICK, NOT TO HITS: BURST THE MATRON'S SACS, GET ROUND THE BEETLE'S FACE." },
    gyre: { name: "THE GYRE", arrive: "saucerArrive", down: "GYRE DOWN", rageText: "IT SPINS FASTER", col: ["#ff9a3a", "#a8541a", "#ffd8b0"], hp: 5, hpStep: 1, r: 7, enter: 132, points: 5000, gems: 5, xp: 15,
      top: 155, accel: 180, brake: 120, turn: 2.2, enterSecs: 1.2, behind: 70, leadSecs: 0.3, closeIn: 45,
      lineUp: 0.3, range: 170, gap: [2.2, 3.4], firstRun: [1.5, 2.5], tell: 0.5, tellThrust: 0.75,
      burst: 2, burstGap: 0.14, shotSpeed: 1.25, lead: 0.4, boostSecs: 0.6, boostMul: 1.3, boostTurn: 0.3, swingSecs: 1.1, swingTurn: 0.5,
      spin: 2.5, cores: 6, rageTop: 1.1, rageSpin: 1.8, rageGap: 0.7, rageBurst: 1,
      abilities: true,                               // abilities damage it; gravity and space events don't
      holeAvoid: 0.8, beamAvoid: 14, pulsarDmg: 0, pulsarCool: 0.6,
      // closeIn is unused. When ready and within ramFrom px, its rim flashes red for
      // ramTell s (coasting, ramTellThrust), then it charges for ramSecs at x ramMul speed. After any ram that lands it
      // breaks off: flies away for breakSecs, then stalks again. Touching it still hurts at any time.
      ramFrom: 90, ramTell: 0.45, ramTellThrust: 0, ramSecs: 0.8, ramMul: 1.25, ramTurn: 0.6, breakSecs: 3,
      lore: "A LIVING SAUCER, THE FASTEST THING THE HIVE HAS GROWN. IT DOESN'T HOLD A LANE: IT HUNTS YOU LIKE A PILOT, SLIPS BEHIND YOU, AND WHEN ITS RIM CORES FLARE RED IT MAKES ITS RUN. IT CAN'T TURN AS TIGHT AS YOU. AFTER EVERY RUN IT SWINGS WIDE: TURN INSIDE IT AND SHOOT. NO GRAVITY WELL HOLDS IT AND NO STAR BURNS IT, BUT YOUR ABILITIES DO." },
    // b70 THE BROOD MATRON (doc: tests target choice): slow and heavy, it keeps band [px] from you, drifting round you
    // (orbit rad, wander rad at wanderRate), top px/s, turn / faceTurn rad/s, accel px/s/s, backOff x speed when you get close.
    //   sacs egg sacs (sacHp hits each, sacR px, sacOut px from its middle, sacAng rad apart round its back). Each hatches a
    //   larva swarm of hatchN every hatchEvery [s] (firstHatch for the first, hatchStep s apart), while fewer than larvaCap
    //   larvae fly. Its swarms grow into Drones like any other (BROOD BREAKER medal: down it before one does).
    //   Shots on its body glance off while any sac is left. Popping a sac pays sacPoints and stuns it stunSecs (no moving,
    //   hatching or spitting). The last one opens its core for openSecs (hits on the core do coreMul x, the body 1 x; it
    //   moves at openSlow x); when the time runs out all its sacs grow back.
    //   spit: in range px, tell s, one slow heavy glob (shotSpeed x a raider shot, leading you by lead), gap [s]
    //   below half hp: rageHatch x hatch speed, rageGap x spit gap
    matron: { name: "THE BROOD MATRON", down: "MATRON DOWN", rageText: "THE BROOD STIRS", col: ["#9dffb0", "#3aa858", "#e0ffe8"],
      hp: 5, hpStep: 2, r: 8, enter: 60, points: 2500, gems: 3, xp: 15, barY: 0.7,
      // stunSecs: stars wheel over it while it is stunned. sacPad: px of slack
      // on sac hits; staggerSecs: any hit on it (a sac, or a shot glancing off its hide) freezes its turning that long.
      top: 24, turn: 0.9, faceTurn: 0.6, accel: 50, band: [120, 150], orbit: 0.3, wander: 0.7, wanderRate: 0.15, backOff: 1.8, enterSecs: 2,
      sacs: 3, sacHp: 2, sacR: 2, sacPad: 1, sacOut: 7, sacAng: 1.0, sacPoints: 300, hatchN: 3, hatchEvery: [7, 9], firstHatch: [2, 3], hatchStep: 1.8, larvaCap: 18,
      stunSecs: 2.5, staggerSecs: 0.5, openSecs: 6, coreR: 3, coreMul: 2, openSlow: 0.3,
      range: 190, tell: 0.6, shotSpeed: 0.85, lead: 0.3, gap: [3.2, 4.5], firstSpit: [2.5, 3.5], rageHatch: 1.5, rageGap: 0.75,
      holeAvoid: 0.9, beamAvoid: 14, pulsarDmg: 1, pulsarCool: 0.6,
      lore: "THE HIVE'S MOTHERS DON'T FIGHT. THEY BREED. A MATRON HANGS BACK FROM THE FIGHT WITH EGG SACS SWELLING ON HER BACK, AND EVERY FEW SECONDS ONE SPLITS AND A LARVA SWARM SPILLS OUT. HER HIDE TURNS YOUR SHOTS: BURST THE SACS. EACH ONE MAKES HER REEL, AND WITH THE LAST ONE GONE HER CORE LIES OPEN. BE QUICK. SHE GROWS THEM BACK." },
    // b70 THE SIEGE BEETLE (doc: Shellback alpha): its armoured face turns to you at turn rad/s (slower than you can circle it;
    // rageTurn x below half hp). Hits within shellArc rad of its face glance off; the sides do 1 x, the rear vent
    // (within ventArc rad of straight behind) ventMul x. It walks (top px/s, walkTurn, accel) to band [px], sidling
    // round you (orbit, wander). Its shot: when you are within range px and aimArc rad of its face and gap [s] is up
    // (firstShot for the first): tell s (its face stops turning), then shots heavy rounds shotGap s apart straight down
    // its face (shotSpeed x a raider shot), each kicking it back kick px/s, then recoilSecs before its face turns again.
    beetle: { name: "THE SIEGE BEETLE", down: "BEETLE DOWN", rageText: "ITS SHELL CRACKS", col: ["#ffb03a", "#a8601a", "#ffe8c0"],
      hp: 8, hpStep: 3, r: 8, enter: 70, points: 2500, gems: 3, xp: 15, barY: 1,
      turn: 1.15, rageTurn: 1.25, shellArc: 1.15, ventArc: 0.8, ventMul: 2,
      top: 24, walkTurn: 1.5, accel: 40, band: [80, 115], orbit: 0.35, wander: 0.6, wanderRate: 0.3, enterSecs: 2,
      range: 200, aimArc: 0.35, tell: 0.7, shots: 1, rageShots: 1, shotGap: 0.35, shotSpeed: 0.9, kick: 30, recoilSecs: 0.9,
      gap: [2.4, 3.4], firstShot: [2, 3], rageGap: 0.8,
      holeAvoid: 0.9, beamAvoid: 14, pulsarDmg: 1, pulsarCool: 0.6,
      lore: "A SHELLBACK THE HIVE KEPT FEEDING. ITS FACE IS ONE SLAB OF CHITIN THAT TURNS YOUR SHOTS LIKE RAIN, AND IT ALWAYS TURNS THAT FACE TO YOU. BUT IT TURNS SLOWLY, AND WHEN IT PLANTS ITS FEET TO FIRE IT DOESN'T TURN AT ALL. GET ROUND IT. THE GLOWING VENT ON ITS BACK IS WHERE IT BREATHES." },
    // b82 THE STALKER (doc: Stalker alpha, a Ravager the hive kept feeding): the second fast mini boss. It circles you
    // CLOAKED (a shimmer; your shots pass through it and it can't touch you) at band [px], top px/s, turn rad/s, accel,
    // drifting (orbit, wander at wanderRate). When its cooldown (gap [s], firstRun for the first) is up and you are within
    // range px it DECLOAKS: tell s (red ring, it brakes to tellSlow x and aims at you, leading by lead s), then LUNGES in a
    // straight line at lunge px/s for lungeMin..lungeMax s (it flies about overshoot px past where it aimed). Solid from the
    // tell on: its ram hurts you, and your shots hit it. After a lunge it is DAZED dazeSecs at dazeSlow x speed, visible,
    // then cloaks again over cloakSecs. Ramming you also ends the lunge (it breaks off and is dazed). A lunge that hits a
    // meteor smashes it, does rockDmg to the Stalker and dazes it rockDaze s instead.
    // Below half hp: rageLunges lunges in a row (the next one aims again after a short rageTell s), rageGap x gap.
    stalker: { name: "THE STALKER", arrive: "stalkerArrive", down: "STALKER DOWN", rageText: "IT HUNTS HARDER", col: ["#ff6a2a", "#a83a12", "#ffc8a0"],
      hp: 6, hpStep: 2, r: 6, enter: 150, points: 2000, gems: 3, xp: 15, barY: 0.6,
      top: 150, turn: 3.0, accel: 220, band: [95, 130], orbit: 0.45, wander: 0.6, wanderRate: 0.35, enterSecs: 1.0,
      range: 170, gap: [2.4, 3.4], firstRun: [1.8, 2.6], tell: 0.7, rageTell: 0.5, tellSlow: 0.25, lead: 0.25,
      lunge: 300, overshoot: 50, lungeMin: 0.35, lungeMax: 0.9, dazeSecs: 1.6, dazeSlow: 0.25, cloakSecs: 0.4,
      rockDmg: 2, rockDaze: 2.6, rageLunges: 2, rageGap: 0.75,
      holeAvoid: 0.8, beamAvoid: 14, pulsarDmg: 1, pulsarCool: 0.6,
      lore: "A RAVAGER THE HIVE KEPT FEEDING UNTIL ITS SHELL LEARNED TO BEND LIGHT. YOU WON'T SEE A STALKER, ONLY A SHIMMER CIRCLING YOU, AND YOUR SHOTS GO RIGHT THROUGH IT. THEN IT SHOWS ITSELF, FLARES RED AND LUNGES. SLIP ASIDE: AFTER EVERY LUNGE IT HANGS THERE DAZED AND SOLID. THAT IS YOUR WINDOW. LEAD IT INTO A ROCK AND IT HURTS ITSELF." } },
  // b77 (Connor: make the Harrow the strongest): the Spindle comes first (wave 5), the Maw second, and the Harrow last
  // as the climax (wave 15), growing stronger each time it returns (boss.visits)
  bossOrder: ["spindle", "maw", "harrow"],
  bossShotLife: 1.4,                                   // every boss shot flies this many times as long as a raider shot (RAID.shotLife)
  bossGemLife: 3,
  // b76 shared boss kit: ichor [main, dark] (Vetch blood: chips off plates, the break-up), and the break-up itself:
  // secs long, a burst every every s along the hull, then the core goes in a last flash
  ichor: ["#9dffb0", "#3aa858"],
  bossWreck: { secs: 1.2, every: 0.09 },                                      // a boss's gems last this many seconds longer than usual
  boss: {
    id: "harrow", sprite: "harrow", short: "HARROW", lore: "THE HARROW WAS A FLEET ORE TENDER ONCE. THE RAIDERS GUTTED IT, AND THEN THE VETCH ATE THE RAIDERS AND GREW INTO THE HULL. NOW A COMMANDER CORE BEATS WHERE THE BRIDGE WAS, THREE NERVE NODES FEED ITS SHIELD, AND ITS DECK STILL LAUNCHES DRONES. WHEN ITS CORE FLASHES RED, EVERY DRONE IT COMMANDS FIRES AT ONCE. THIN THEM OUT, OR PUT A ROCK BETWEEN YOU.",
    name: "THE HARROW", every: 5, hp: 24, hpStep: 2,   // hits: 14, +5 each time it returns
    shotGap: [1.15, 0.8],                              // seconds between attacks (calm, below half hp)
    // b76 (Connor's boss rework, the Vetch era): a 40x16 Vetch-grown ore tender. w/h is its hit box (a little inside the art)
    w: 38, h: 14, points: 7000, gems: 8, xp: 45,       // b77: the strongest boss pays the most
    enterDelay: 2.5, home: 40,
    patrolInset: 50,                                   // px kept from the side edges (its relay ring stays on screen)
    firstAttack: 2.2,                                  // s after it arrives to its first move
    // it flies in from a random point on a random edge (no safe spot to camp) to a spot near the top:
    // at least enterSpeed px/s, and fast enough to arrive within enterSecs
    enterSpeed: 110, enterSecs: 1.5,
    contactGrace: 0.5,                                 // it can't ram you while flying in, nor for this long after it arrives
    shotSpeed: 1.15, lead: 0.5,                        // its aimed barb: speed x a raider shot, lead: aims this much ahead of you
    rageWing: 2,                                       // at half hp it calls this many more Drones
    // b76 MOVEMENT (no more patrol rail): it steers with bossWander() (game/bosses.js) inside a box share x the lane
    // wide, the lane being patrolInset from the sides and home .. low x the field tall. Every reloc [min, max] s the box
    // moves to another part of the sky and it glides there in one long curve. relaySlow() still slows it.
    move: { speed: 40, turn: 1.6, accel: 40, wanderRate: 0.3, slowR: 30, rage: 1.3,
            burst: [1.6, [0.5, 0.9]], glide: [0.6, [0.9, 1.8]], low: 0.42, share: 0.45, reloc: [8, 14] },
    // b76 ATTACKS: it runs through cycle (rage: rageCycle) one step per shotGap. shot = one aimed barb. launch = its deck
    // drops deck.n Drones (never more than deck.cap of its own alive). volley = COMMAND VOLLEY, its one deadly attack:
    // its core flickers red with threads to every Drone it commands (volley.tell s, the red tell ring), then each of
    // them fires one barb at you at once (speed x a raider shot, lead like above). With no Drone to command, it launches.
    cycle: ["shot", "shot", "shot", "launch", "shot", "shot", "volley"],
    rageCycle: ["shot", "shot", "launch", "shot", "volley"],
    deck: { n: 2, cap: 2, kinds: ["manta"] },          // kinds: what it launches, in turn
    // b77 TROOPS (Connor: it can spawn more troops): every time a hull phase breaks it also launches a squad from its deck
    squad: ["manta", "manta"],
    // b77 VISITS: each return adds layers (visits[0] = its 2nd fight, the last one repeats). relays merge into relays.
    //   a 4th nerve node (the shield table gets a step), a bigger deck that also launches Weavers and Ravagers, squads
    //   with them, a bigger rage wing, and a volley with all: every Drone on screen answers it, not just its own
    //   (never more than volley.max of them, nearest you first)
    visits: [
      { relays: { n: 4, shield: [1, 0.5, 0.25, 0.1, 0] }, deck: { n: 3, cap: 4, kinds: ["manta", "manta", "skimmer"] },
        squad: ["manta", "manta", "skimmer"], volley: { tell: 0.5, speed: 1.0, lead: 0.3, all: true, max: 6 }, rageWing: 3 },
      { relays: { n: 4, shield: [1, 0.5, 0.25, 0.1, 0], respawn: 8 }, deck: { n: 3, cap: 5, kinds: ["manta", "skimmer", "lancer"] },
        squad: ["manta", "manta", "skimmer", "lancer"], volley: { tell: 0.5, speed: 1.05, lead: 0.35, all: true, max: 7 }, rageWing: 3,
        cycle: ["shot", "shot", "launch", "shot", "shot", "volley"], rageCycle: ["shot", "launch", "shot", "volley"] },
    ],
    volley: { tell: 0.5, speed: 1.0, lead: 0.3 },
    core: { x: 0, y: -2, r: 7 },                       // its commander core (px from its center): heartbeat glow, tell ring
    // b76 PLATES: each hull phase you break tears off the next plate (sprite, x/y px from its top left, flip), in order;
    // a fight with phases relay phases uses the first phases - 1 of them, so the last phase is always bare chitin
    plates: [{ sprite: "harrow_plate", x: 0, y: 5 }, { sprite: "harrow_plate", x: 31, y: 5, flip: true }, { sprite: "harrow_plateT", x: 13, y: 2 }],
    lastStand: true,                                   // b76: in its last phase the nerve nodes it loses don't come back
    // Drones that fly in with it: 2 on one side, 1 on the other, then break off and fly as usual
    escort: { kind: "manta", pair: 2, single: 1, gap: 22, step: 13 },
    // b18 RELAYS (b76: drawn as NERVE NODES on living tendrils): n nodes orbit it (radius r px, spin rad/s) and feed its
    // shield. Its damage taken goes by how many still fly: shield[alive] (all 3 up: shots spark off). Each node you kill
    // slows its flying and its attacks by slow. Once all are down, they come back after respawn s (the clock only runs
    // while the shield is fully down). phases: every 1/phases of its hull you break, it calls all its nodes back (they
    // fly out from the hull over deploy s and can't be hit until out), so the fight is gated by nodes, not by hp.
    // The ring is wide (r 46, squashed to squash x r up and
    // down so it stays on screen), so one blast near the hull catches one or two, not all three.
    relays: { n: 3, hp: 3, r: 46, squash: 0.55, spin: 1.3, deploy: 3, respawn: 9, shield: [1, 0.4, 0.15, 0], slow: 0.15, phases: 4 },
    // its FIRST fight (wave 15, the third boss) uses these instead, so it is only a little softer than the rest: slightly
    // slower barbs that lead you less, fewer node hits and 3 hull phases. The volley keeps its tell.
    first: {
      shotGap: [1.4, 1.0], shotSpeed: 1.05, lead: 0.3,
      hp: 15,
      relays: { hp: 2, spin: 1.1, deploy: 2.5, respawn: 10, phases: 3 },
    },
  },
  // the Maw: warps in, drifts, fires fans of three, and now and then
  // inhales, dragging your ship toward it, then spits a wider fan
  maw: {
    id: "maw", name: "THE MAW", short: "MAW", sprite: "maw", hp: 32, hpStep: 7, w: 32, h: 15,   // 36x18 art, w/h its hit box
    points: 6000, gems: 7, xp: 40, warpSecs: 1.2, drift: 26, top: 0.12, low: 0.5,
    shotGap: [1.35, 1.0], shotSpeed: 1.0, lead: 0.35,
    inhaleEvery: 4, inhaleSecs: 3, pull: [70, 100],                                          // every 4th attack, 3 s
    // b76 (Connor's boss rework: no more fan shots): each attack is a STREAM of n barbs (rageN below half hp), gap s
    // apart, each one aimed at you again, so it chases you instead of filling a cone
    stream: { n: 3, gap: 0.16, rageN: 4 },
    // b76 SPIT-BACK, its one deadly attack (replaces the 7-shot spit fan): if its meal isn't swallowed when the breath
    // ends, it fires that meteor back at you at speed px/s, after the spitTell (the red tell on its mouth and the meteor).
    // The meteor flies fast for fast s, then slows to keep x that speed. No meal left: one big barb (big px) instead.
    spitBack: { speed: 130, fast: 1.6, keep: 0.25, big: 2 },
    core: { x: 0, y: 3, r: 7 },                        // its core, deep in the mouth (heartbeat glow, the tell, the weak point)
    // b76 PLATES: chitin scales torn off at each choke (sprite, x/y px from its top left); meal.phases - 1 of them
    plates: [{ sprite: "maw_plate", x: 3, y: 6 }, { sprite: "maw_plate", x: 15, y: 1 }, { sprite: "maw_plate", x: 27, y: 6 }],
    // MEAL: its hide shrugs off most damage: only armor of each hit gets through. When it inhales it also
    // reels in up to meal.n big/XL meteors within meal.range px (none near: it drags one in from the
    // void, call x range away, below it). A reeled meteor flies at its mouth at meal.speed px/s; your
    // shots don't break it, each one shoves it meal.push px/s faster (up to maxSpeed), and its own
    // shots pass through it. Swallowed before the inhale ends: it CHOKES for choke s, holding still and
    // holding fire, and its weak point takes weak x damage. Not in time: the meteor drifts free and it
    // spits as before. Its hull breaks in phases quarters: chipping through the hide stops at the
    // next phase line, each choke opens the next one and can take at most one phase (bite) before it
    // coughs the meteor up, so every ship needs 3 chokes however hard it hits.
    armor: 0.25,
    // Small screens (a phone field is ~250 px tall):
    // pull scales down on fields shorter than pullRefH px (iPad unchanged), the last spitTell s of each
    // inhale stop pulling and flash red before the spit, it warps in on the far side from the ship,
    // and the first Maw of a run (turn 1, like BOSS.first) is gentler (b76: shorter streams, a slower spit-back).
    pullRefH: 400, spitTell: 0.5,
    // b63 movement (Connor's pick): steers toward a goal wandering on smooth noise over the upper field (top..low),
    // darting and gliding (drift is unused).
    // speed px/s, turn rad/s, accel px/s/s, rage x speed below half hp. See bossWander() in game/bosses.js.
    move: { speed: 30, turn: 1.4, accel: 30, wanderRate: 0.25, slowR: 30, rage: 1.3,
            burst: [1.6, [0.5, 0.9]], glide: [0.55, [0.9, 1.8]] },
    first: { stream: { n: 2, gap: 0.2, rageN: 3 }, spitBack: { speed: 105, fast: 1.6, keep: 0.25, big: 2 } },
    // on a DIVE (CFG.expedition) it takes the row of that dive over the rest (the last row covers every deeper dive):
    //   lunge  every `every` attacks, on number `at`: the red tell for tell s (it stops turning lock s before the end),
    //     then it bites along that line at speed px/s for up to reach px. It hangs there with its mouth open for daze s
    //     (daze armor: how much of each hit gets through), then swims back up at back px/s
    //   roar   a ring of sound: the tell for tell s, showing where the gap will be, then the ring spreads at speed px/s
    //     out to reach px. It hits within width px; slip through its gap (gap rad wide, off [min, max] rad to a side of you)
    dives: [
      { lunge: { every: 4, at: 2, tell: 0.8, lock: 0.3, speed: 270, reach: 170, daze: 1.6, armor: 0.6, back: 70 } },
      { lunge: { every: 4, at: 2, tell: 0.7, lock: 0.25, speed: 290, reach: 190, daze: 1.4, armor: 0.6, back: 80 },
        roar: { every: 8, at: 3, tell: 1, speed: 95, reach: 260, width: 2, gap: 1.2, off: [0.5, 1.1] } },
    ],
    meal: { n: 1, range: 150, call: 0.85, speed: 55, push: 22, maxSpeed: 170, choke: 3, weak: 1.5, phases: 4, hints: 2 },
    lore: "NOBODY BUILT THE MAW. IT IS THE VETCH ELDER, THE FEEDER THE BROOD CROSSED THE RIFT TO SERVE, AND IT SWALLOWS ORE, WRECKS AND LIGHT. ITS HIDE TURNS ASIDE MOST FIRE. WHEN IT INHALES IT REELS IN A BIG METEOR: SHOOT THE METEOR INTO THE MOUTH BEFORE THE BREATH ENDS AND IT CHOKES, SO STRIKE THE CORE IN ITS THROAT. FAIL, AND WHEN ITS MOUTH FLASHES RED IT SPITS THAT METEOR BACK AT YOU.",
  },
  // the Spindle: streaks across the sky to enter, then hangs near the top;
  // it marks a line through your ship and dashes along it, firing pairs between dashes
  spindle: {
    id: "spindle", name: "THE SPINDLE", short: "SPINDLE", sprite: "spindle", hp: 32, hpStep: 5, w: 36, h: 8,   // b76: 40x10 art, w/h its hit box
    points: 10000, gems: 8, xp: 30, home: 34, streakSpeed: 420,
    // a dash sheds shots up and down from its line (one pair every dropPx px)
    shotGap: [1.1, 0.8], pair: 0.24, shotSpeed: 1.15, lead: 0.5,
    dashEvery: 7, dashEveryRage: 5, warnSecs: 0.2, dashSpeed: 270, lowest: 0.62,
    // After a dash (dashRage: x dash speed below half hp) it slips off the side at exitSpeed,
    // glides back in at returnSpeed and holds fire for recover s
    // once back: your window to shoot it.
    dashRage: 1, exitSpeed: 200, returnSpeed: 70, recover: 1.2,
    dropPx: 44, dropSpeed: 0.65,
    // b63 movement (Connor's pick): its hover along the top steers toward a goal wandering on smooth noise (band: px
    // above/below home it may stray), darting and gliding. See bossWander().
    move: { speed: 70, turn: 2.6, accel: 150, wanderRate: 0.4, slowR: 24, rage: 1.25, band: [-6, 14],
            burst: [1.5, [0.35, 0.7]], glide: [0.5, [0.6, 1.4]] },
    // PYLONS: each dash leaves pylons.n pylons spread along its line (raider kind "pylon": hp 1, harmless
    // to touch, a ram pops it too), tethered to the Spindle by a spark line. Shoot one and a shock runs up
    // the tether: shock hits of damage (no matter where it flies) and a stun of stun s. Pop the whole set
    // and it OVERLOADS: overload s stunned instead. A set fades after life s or when it dashes again.
    pylons: { n: 2, shock: 1, stun: 0.8, overload: 2.5, life: 12 },
    // b76 (Connor's boss rework) THE BONDED SPINDLE:
    //   angle: a dash line slopes up to this many radians (about 30 deg) through you, kept on screen end to end
    //     (between 10 px from the top and lowBound x the field tall)
    //   plates: the raider hull plates still on its wings (x/y px from its top left), torn off as its hp falls to
    //     shedAt x its max; core: its amber pilot core (heartbeat glow)
    //   chain: from its fromShed-th shed plate on, chance a dash chains a second one straight back along a new line,
    //     marked halfway through the first (the second line still gets at least minWarn s of warning)
    //   slip: its SLIPSTREAM (Connor liked it): each dash's wake stays life s after it; fly along it (within width px,
    //     heading within align (cos) of its line, faster than minSpeed px/s) and you're pushed push px/s each second,
    //     up to max x your top speed, with drag x your drag while you're over top speed and decay px/s of that a second
    angle: 0.52, lowBound: 0.85,
    plates: [{ sprite: "spindle_plate", x: 3, y: 3 }, { sprite: "spindle_plate", x: 29, y: 3, flip: true }], shedAt: [0.67, 0.34],
    core: { x: 0, y: -1, r: 5 },
    chain: { fromShed: 1, chance: 0.6, minWarn: 0.3 },
    slip: { life: 1.5, width: 9, align: 0.75, minSpeed: 30, push: 160, max: 1.4, drag: 0.5, decay: 60 },
    // b77: its FIRST fight is now the run's first boss (wave 5, often a fresh ship): a little more warning, a slower dash,
    // gentler slopes, no chained dash, slower pairs
    first: { warnSecs: 0.65, dashSpeed: 200, angle: 0.35, chain: null, shotGap: [1.35, 1.0], shotSpeed: 1.0, lead: 0.3 },
    // on a DIVE (CFG.expedition) it takes the row of that dive over the rest (the last row covers every deeper dive):
    //   split  a dash marks two lines that cross where you are. It flies one while an echo of it flies the other from the
    //     opposite side: harmless to shoot at, deadly to touch. Not on a chained dash. warnSecs: longer, there is more to read
    //   wire   the pods of a set are strung together by a live wire, deadly within width px once it has armed for arm s.
    //     Shoot a pod to cut it
    dives: [
      { warnSecs: 0.7, split: true },
      { warnSecs: 0.6, split: true, wire: { arm: 1.2, width: 1 } },
    ],
    lore: "A RAIDER COURIER THAT OUTRAN EVERY FLEET INTERCEPTOR, UNTIL THE VETCH CAUGHT IT. ITS PILOT IS STILL ABOARD, FUSED TO THE HULL, AND NEVER DOCKS. WHEN A LINE FLICKERS RED ACROSS THE SKY, GET OFF IT. ITS DRIVE SHEDS SPORE PODS ALONG THE PATH: SHOOT THEM AND THE CHARGE RUNS BACK UP INTO IT. RIDE ITS WAKE AND IT THROWS YOU FASTER THAN YOUR ENGINE CAN.",
  },
  // the fast meteor: one streaks across now and then, roughly every 2-4 waves
  comets: {
    fromWave: 2, speed: 155, speedPerWave: 3, speedMax: 200, warn: 1, points: 1000,
    chance: [0.1, 0.4, 0.75, 1],                       // odds it comes this wave, by waves since the last one (1, 2, 3, 4+)
    delay: [5, 20],                                    // seconds into the wave it comes
    oreChance: 0.3,                                    // ore-rich: glowing trail, blue sparks, more gems
    gems: 1, oreGems: 2,                               // gems it leaves when it is destroyed (always)
    bossDamage: 4,                                     // hits it does to the Harrow on the way through
    smash: { rock: 3, raider: 3, flitter: 5, boss: 3 }, // px of reach it smashes through (added to each one's size)
  },
  // b18 cosmic event in boss fights: a SOLAR FLARE. first s after the boss arrives (then every gap s) the
  // sky glows from one edge for warn s, then a white flash stuns the boss for stun s: it holds still and
  // holds fire, and the Harrow's relays stop orbiting (easy to pick off). Helps a weak ship most.
  flare: { first: [16, 22], gap: [30, 40], warn: 1.5, stun: 3,
    lore: "THE STARS OUT HERE ARE RESTLESS. WHEN ONE EDGE OF THE SKY GLOWS, A FLARE IS COMING: ITS FLASH BLINDS THE BOSS FOR A FEW SECONDS, AND THE HARROW'S RELAYS FREEZE IN PLACE. STRIKE THEN." },
  // b62 LARVAE (were Flitters; ids stay "flitter"): Vetch swarmlings in a tight clump (pack px between
  // neighbours) that drifts on smooth noise. One hit pops a larva and it bursts every larva within popR px,
  // so one shot clears most of a swarm. Harmless: your ship, orbiters and shield take nothing from them,
  // flying through just pops them. Left alone matureSecs (flashing the last warnSecs), a swarm of at least
  // matureMin turns into a Drone (the wave waits for it). A boss's larvae never mature.
  flitters: {
    fromWave: 6, flock: 3, flockGrowEvery: 4, flockMax: 8,
    flocks: [[12, 3], [8, 2], [6, 1]],                 // [from wave, flocks per wave]
    speed: 20, speedPerWave: 1, speedPerWaveMax: 25, points: 60,
    gap: [6, 12], gapExtra: 4, safeSecs: 0.6,
    shipClear: 90,                                     // a swarm enters at least this far (px) from your ship
    steer: 1.2, wobble: 0.8, wanderRate: 0.45,         // how quickly the swarm turns; how much it wanders
    pack: 3.4, popR: 6.5, jiggle: 0.8,
    matureSecs: 12, warnSecs: 2.5, matureMin: 3,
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
    jitter: 0.15, idleGap: 0.2, powerRetry: 0.5,                       // fire gap varies +/-15%; s to look again with no target / when a power had nothing to do
    hit: { rock: 0, shot: 2, flitter: 2 },
    legacy: { attack: "attack1", shield: "shield1" },                   // old save names
    classes: {
    attack1:  { name: "ATTACK I",  short: "ATK1", sprite: "orbiter_attack1",  targets: "enemies", fireRate: 0.25, range: 150, shotSpeed: 210 },
    attack2:  { name: "ATTACK II", short: "ATK2", sprite: "orbiter_attack2",  targets: "enemies", fireRate: 0.25, range: 150, shotSpeed: 210 },
    breaker1: { name: "BREAKER I", short: "BRK1", sprite: "orbiter_breaker1", targets: "rocks",   fireRate: 0.2, range: 130, shotSpeed: 200 },
    breaker2: { name: "BREAKER II",short: "BRK2", sprite: "orbiter_breaker2", targets: "rocks",   fireRate: 0.2, range: 130, shotSpeed: 200 },
    shield1:  { name: "SHIELD I",  short: "SHD1", sprite: "orbiter_shield1",  fireRate: 0, cooldown: 10, power: "shield", charge: 0.5 },
    shield2:  { name: "SHIELD II", short: "SHD2", sprite: "orbiter_shield2",  fireRate: 0, cooldown: 10, power: "shield", charge: 0.5 },   // b83 (Connor): every shield orbiter adds 50%; II is just the faster timer
  } },
};
