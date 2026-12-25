"use strict";
/* NOVA: menu
   The standalone game menu: How to Play, settings, controls. PROFILE is in
   game/profile.js; the developer menu lives in dev/ and only loads with NOVA-dev.js. */

// ---------- standalone game menu ----------
// Game-specific instructions and display settings for the standalone menu
const MENU = {
  hud: () => pal().hud,
  // saved: score, lives, wave, every meteor where it is, abilities, orbiters and the run's boons;
  // the ship comes back in the middle, blinking safe
  save: () => {
    const lost = state === "dying";
    const lv = lost ? lives - 1 : lives;
    if (lv <= 0) return null;
    const s = { score, lives: lv, wave, nextLife, run: lost ? 0 : cleanRun, lost: lost || waveLost,
      s1: slotCharges.slice(), s1Kills: slotKills.slice(), orb: orbiters.map(o => [o.cls, o.slot]), last: lastUsed, iron: ironUsed, gems: gemsGot, cw: lastCometWave, pr: prSaveRun(),
      area: depot && depot.back ? depot.back.area : area.id, heat: depot && depot.back ? depot.back.heat : areaHeat.map(h => h.id), purse: gemPurse, pp: pursePart, haul: haulStops, buffs: runBuffs, plate: depotPlate, star: starSave(),
      job: depotJob, intel: depotIntel, hold: depotHold };   // Dec 21 2026: the depot's contract, counter item and HOLD     // the sector's area and heat (game/paths.js)
    // the wave is already won (its gates or the depot are up): RESUME brings you back to the gates of
    // this same wave (between), not straight into the next one, which skipped a wave number in the run
    // stats and lost the gate pick (b3 fix)
    if (clearing || (raidersLeft <= 0 && !boss && bossT <= 0 && !alphaBusy())) { s.between = 1; s.lost = false; s.iron = false; }
    else s.left = raidersLeft;
    s.rocks = rocks.map(r => [r.size, Math.round(r.x), Math.round(r.y), +r.vx.toFixed(1), +r.vy.toFixed(1), r.seed, r.iron ? r.hp : 0]);
    return s;
  },
  load: s => {
    prResuming = true;
    startGame();
    prLoadRun(s.pr);
    score = s.score; lives = s.lives; wave = s.wave; nextLife = s.nextLife;
    cleanRun = Math.max(0, s.run | 0); waveLost = !!s.lost;
    statsDirty();
    // each button's charges (an older save kept one shared count: both buttons get it)
    const per = (v, i) => Array.isArray(v) ? v[i] : v;
    for (let i = 0; i < 2; i++) {
      const c = per(s.s1, i), k = per(s.s1Kills, i);
      slotCharges[i] = clamp(c == null ? CFG.charge.start : c | 0, 0, s1Max());
      slotKills[i] = clamp(k | 0, 0, s1Need() - 1);
    }
    lastUsed = !!s.last; ironUsed = !!s.iron; gemsGot = Math.max(0, s.gems | 0);
    orbiters = [];                                   // the ship's orbiters still flying; an old save gets the ship's full set
    const list = shipOrbiters();                     // keep only ones that still match the ship's list (older saves: its full set)
    if (Array.isArray(s.orb) && s.orb.every(Array.isArray) && s.orb.every(([c, k]) => list[k | 0] === orbClass(c))) s.orb.forEach(([c, k]) => addOrbiter(c, k)); else fillOrbiters();
    lastCometWave = s.cw != null ? s.cw | 0 : wave - 1;
    setArea(s.area && AREA[s.area] && !AREA[s.area].depot ? s.area : AREAS.start, Array.isArray(s.heat) ? s.heat : []);
    starLoad(s.star);                                // the corner star: its corner, how big the black hole is
    gemPurse = Math.max(0, s.purse | 0); haulStops = clamp(s.haul | 0, 0, 20);
    pursePart = Array.isArray(s.pp) ? s.pp.filter(r => Array.isArray(r) && salvPart(r[0], r[1])).slice(0, 40) : []; depotPlate = !!s.plate;
    runBuffs = {}; if (s.buffs && typeof s.buffs === "object") for (const k in s.buffs) if (DEPOT_ITEM[k]) runBuffs[k] = clamp(s.buffs[k] | 0, 0, DEPOT_ITEM[k].max);
    const sj = s.job, J = sj && JOB[sj.id];
    depotJob = J ? { id: sj.id, n: clamp(sj.n | 0, 0, J.need), done: !!sj.done } : null;
    depotIntel = INTEL[s.intel] && s.intel !== "cost" ? s.intel : null;
    depotHold = typeof s.hold === "string" ? s.hold : null;
    statsDirty();
    spawnWave();
    if (s.rocks) rocks = s.rocks.map(([sz, x, y, vx, vy, seed, ih], size) => (size = clamp(sz | 0, 0, ROCK_MAX), { size, x, y, vx, vy, seed, spin: rnd(0, SPIN_FRAMES), spinV: rockSpin(size), nv: 0,
      iron: ih > 0, hp: ih > 0 ? clamp(ih | 0, 1, IRON_HP[size]) : (MET.hp[size] || 1), flash: 0 }));
    if (s.left != null) raidersLeft = clamp(s.left | 0, 0, waveRaiders(wave));
    if (s.between) {                                 // saved after the wave was won: wait at its gates again
      raidersLeft = 0; boss = null; bossT = 0; flitQ = 0; cometDue = false; cometLeft = 0; endEvent();   // its event is over too
      depotPlate = !!s.plate;                        // a BARRIER PLATE is for the next sector, not this one
      clearing = true; clearTimer = 0.6; bannerTimer = 0;
    }
  },
  saveLine: s => "WAVE " + s.wave + "   SCORE " + String(s.score).padStart(6, "0"),
  howTo: [
    { title: "SHOP AND RANK", text: [
      "#GEMS",
      "Gems are NOVA's only currency. Gems you pick up in a mission (plus heat bounties, events, bosses and feats like clean waves) go into your PURSE, shown as GEMS on the HUD.",
      "The purse is at risk: GAME OVER or quitting loses every gem in it. BANK gems at a SUPPLY DEPOT to move them into your VAULT, where they are safe for good.",
      "HAUL BONUS: every depot you leave without banking adds 25% to your next bank, up to double. Banking any amount resets it, so bank early to play safe or hold out for a bigger haul.",
      "Purse gems pay for depot services, stock and charms. Vault gems pay for the ARMORY and new frames in the HANGAR. Pilot Ranks and challenges pay gems straight into the vault.",
      "#NOVA ARMORY",
      "Open FLEET on the title screen to equip Nova frames. New frames are not bought: each one is rebuilt from five named parts found in SALVAGE CRATES. Bosses, elite raiders, convoys, derelicts, pulsars and supernovas drop them. A crate's part rides in your purse until you BANK at a depot. A frame's gun and signature parts only come from its favoured source (see its BLUEPRINT). TRACK a blueprint to pull hull and engine parts toward it. A part you already have becomes SCRAP, and scrap or vault gems can FABRICATE a missing part. Some depots have a PARTS BROKER that sells a missing hull or engine for purse gems, banked on the spot. With all five banked, ASSEMBLE it for a vault-gem fee. PROTOTYPE frames have a sixth part, a core that only drops from one boss late in a run and can never be fabricated. Their hull and engine only turn up in crates once the core is banked. NOVA PRIME, the FLAGSHIP, works the same way but its parts drop from any boss after wave 20, and none of them can be fabricated.",
      "Open FLEET on the title screen to equip Nova frames. Each frame carries its own built-in boons.",
      "Open NOVA ARMORY to improve your frame, weapons and systems. Tap an upgrade once to inspect it, then again to buy it. Abilities are not bought or picked: every frame in the HANGAR carries its own two.",
      "CHARMS are sold for gems at the SUPPLY DEPOT during a mission. They turn up at random in each stop's stock, and a charm lasts the rest of that mission. Each one costs more than the last. Your Pilot Rank sets how many you can fit: one slot at rank 4, two at rank 12, three at rank 20.",
      "#PILOT RANK",
      "Every piece you break fills your Pilot Rank, which never goes down. It unlocks depot charm slots (up to three), warp starts, and advanced abilities.",
      "WARP START begins a game at wave 6, 11 or 16 with bonus points. Each needs its rank and a best wave that high.",
      "Ranks have names, from CADET to FLEET ADMIRAL, and each new rank pays gems into your vault. Open PILOT on the title screen to see your rank, challenges, ship mastery and medals.",
      "#MEDALS",
      "Feats in a mission earn medals: multi-kills, kill streaks, long shots, clean and hot sectors, the Harrow and more. Bronze, silver, gold and platinum medals pay more points and XP the harder they are. The PILOT page lists every medal and how to earn it.",
      "#CHALLENGES AND MASTERY",
      "You always have three challenges. Progress carries over between missions, and finishing one pays XP and vault gems and brings a new one.",
      "The XP you earn in a ship also levels that ship's MASTERY (shown as M1 to M10 in the Hangar). Each level adds a small perk to that ship only.",
      "#NOVA FLEET",
      "There are no boon cards in a mission: each Nova frame carries its own boons. COMET and PULSE are agile; WRAITH favors drift and precision; AEGIS and STARFORGE are armored specialist frames.",
      "Each frame also has a GROWTH rate (shown on its Hangar card): how much it gains from Armory upgrades and mastery in speed, thrust, fuel, turning, fire rate and range. The SPARROW starter grows at the normal rate, NOVA PRIME (the endgame flagship) grows the most, and the strong fleet frames grow slower. Shields, spare ships and drones never scale.",
      "#YOUR SAVE",
      "Pick PROFILE in the menu (top left) to see your service record. From the title screen it can also BACK UP your save as text you paste somewhere safe, RESTORE a backup, or ERASE all progress for a fresh start. Your settings are never touched.",
    ] },
    { title: "HOW TO PLAY", text: [
      "#GOAL",
      "Each sector sends the Vetch, an alien hive, at you: reduce the ALIENS count at the top left to clear it. Meteors drift across a sky that wraps around at every edge. Now and then a broken meteor leaves a gem: every gem gives points and goes in your purse (bank them at a depot), and gems bring back orbiters you lost. Small pieces fly off the edge for good.",
      "Big meteors split into two medium ones, medium into two small ones, and small ones crumble away.",
      "#CONTROLS",
      "NOVA fills the whole screen. The see-through stick and buttons float over the bottom of it.",
      "Put a thumb down in the stick area and drag a little: your ship turns to point the way you dragged. Drag farther to fire the engine. Lift your thumb to coast.",
      "Beside the stick, FUEL shows your tank, THR your throttle and SPD your speed, with the speed bonus under it.",
      "Full throttle burns fuel. Braking is cheap: turn against your drift and thrust, and the burn costs a quarter as much. Ease off to half throttle or coast and the tank refills on its own. Run it dry and the engine is held at half power until the tank is back to a third.",
      "Hold FIRE to keep firing. The two buttons above it are the abilities you picked in the Armory: tap one to use it. WARP jumps you to the safest spot nearby.",
      "The menu button is at the top left; the speaker at the top right mutes.",
      "#SECTOR PATHS",
      "When a sector is cleared, three gates open: LEFT, TOP and RIGHT. Fly into one to pick where you go next. Nothing can hit you while the gates are open.",
      "Once every 5 sectors, after you beat the boss, you stop at the SUPPLY DEPOT. Shop there, then LEAVE DEPOT brings you up to the three gates.",
      "#THE EXPEDITION",
      "An expedition is " + EXPED.sectors + " sectors long and ends on THE HARROW. Beat it and the run is a win. At the depot after it, LEAVE lets you GO HOME, which banks everything you carry and ends the run, or DIVE DEEPER for " + EXPED.sectors + " more sectors. If you die on a dive you keep the win but lose what you haven't banked. Dives have harder rules: more aliens on screen, HEAT on every gate, more encounters beside the star, mini bosses that bring an elite escort on dive 1 and hunt in pairs from dive 2, and new moves from THE SPINDLE and THE MAW.",
      "Each gate names its area (OPEN FIELD, ORE BELT, HIVE LANE, COMET STORM, VOID RIFT) and its score multiplier. Orange HEAT modifiers make the sector harder and raise the multiplier, and more points means more Nova Shards. Until you dive, one gate is always free of heat.",
      "#THE DYING STAR",
      "One star follows your whole expedition from the same top corner. SECTORS 1 TO 4: it is about to go SUPERNOVA. In sectors 2 and 3 it throws FLARES: get out of the orange wedge, or behind a big meteor. A flare takes your shield, or shoves you and burns off fuel if you have none up. In sector 4 it counts down: clear the sector first, or be in a big meteor's shadow when it blows (COVERED shows under your ship), because the blast destroys your ship whatever shields you have. SECTORS 6 TO 9: a PULSAR sweeps its beams across the field. A dashed line shows the edge where the next beam comes in. Duck behind a big meteor, let the beams kill for you (they pay points), and fly close along a beam to GRAZE it and charge your abilities. SECTORS 11 TO 14: a BLACK HOLE that grows from sector to sector. Stay off its horizon, sling round it for speed and lead aliens into it.",
      "There are no gates before a boss: the star changes, and the boss comes out of it. The last sector before each boss pays bonus gems and points.",
      "#ENCOUNTERS",
      "CONVOY AMBUSH: keep a friendly hauler alive until it crosses (or you clear the sector) for gems. Your own shots scrape it a little, so watch your aim. On any wave but a boss wave, a DERELICT FREIGHTER may drift through: shoot its containers open for gems, a ship part and UPGRADE CACHES (signature shots, rapid fire, heavy rounds, long scope, afterburner, a shield cell or a power cell). PURPLE containers hold hostile drones, every time. On a dive, WORMHOLES may link two portals: your shots come out as seeking PORTAL BOLTS, and your ship comes out with a speed kick and a burst that blasts what's near.",
      "#EARN YOUR POWER",
      "Each frame carries its own boons and up to 4 orbiters, all launched with it. Lost orbiters come back at the start of the next sector, or with gems.",
      "ATTACK orbiters (blue) shoot enemies, BREAKER orbiters (orange) shoot meteors and SHIELD orbiters (gold) recharge your shield. Level II ones, with white spikes, are stronger.",
      "#TIPS",
      "Your ship drifts after you let go. Short bursts of thrust are easier to control.",
      "After you lose a ship, the next one waits for a clear spot in the middle and blinks safe for 2 seconds.",
      "A new large meteor joins every 2 sectors, up to 8. Flitters and additional raiders join as sectors advance. On a bigger screen (iPad) the sky is bigger, with more of everything. Reserve frames come from the NOVA ARMORY and Emergency Frame boon.",
      "#SPEED BONUS",
      "Meteors and Flitters you break while flying fast pay more: x2 from about half your top speed, x4 near top speed. The SPD meter beside the stick shows it, with the bonus under it; the marks are where each bonus starts.",
    ] },
    { title: "DEBRIS", cards: [
      { name: "COLOSSAL METEOR", pts: ROCK_POINTS[COLOSSAL] + "   FROM WAVE " + MET.colossal.from, fps: 6, scale: 1, art: () => menuSpin(COLOSSAL), lines: ["A DRIFTING MOUNTAIN. TAKES " + MET.hp[COLOSSAL] + " HITS. BREAKS INTO A HUGE METEOR, OFTEN WITH AN XL OR A BIG ONE BESIDE IT."] },
      { name: "HUGE METEOR", pts: ROCK_POINTS[HUGE] + "   FROM WAVE " + MET.huge.from, fps: 7, scale: 1, art: () => menuSpin(HUGE), lines: ["VAST AND SLOW. TAKES " + MET.hp[HUGE] + " HITS. BREAKS INTO AN XL METEOR AND USUALLY A BIG ONE OR TWO."] },
      { name: "XL METEOR", pts: ROCK_POINTS[XL] + "   FROM WAVE " + MET.xlFromWave, fps: 8, scale: 1, art: () => menuSpin(XL), lines: ["HUGE AND SLOW. SPLITS INTO A BIG METEOR, USUALLY TWO."] },
      { name: "BIG METEOR", pts: String(ROCK_POINTS[0]), fps: 10, scale: 2, art: () => menuSpin(0), lines: ["SLOW. SPLITS INTO A MEDIUM METEOR, USUALLY TWO."] },
      { name: "MEDIUM METEOR", pts: String(ROCK_POINTS[1]), fps: 12, scale: 2, art: () => menuSpin(1), lines: ["FASTER. SPLITS INTO A SMALL METEOR, USUALLY TWO."] },
      { name: "SMALL METEOR", pts: String(ROCK_POINTS[2]), fps: 14, scale: 2, art: () => menuSpin(2), lines: ["QUICK AND HARD TO HIT. CRUMBLES AWAY, SOMETIMES LEAVING A GEM. IT DOES NOT WRAP: ONCE IT FLIES OFF THE EDGE IT IS GONE."] },
      { name: "GEM", pts: String(CFG.stats.gemPoints.base) + "+", scale: 2, art: () => sprite("gem", pal()), lines: ["RARE SALVAGE: POINTS AND A GEM FOR YOUR PURSE. WHILE YOUR SHIP IS MISSING AN ORBITER IT LOST THIS SECTOR, EVERY " + CFG.stats.gemOrbiter.base + " GEMS BRING ONE BACK. COMETS ALWAYS LEAVE ONE; METEORS AND ALIENS SELDOM DO."] },
    ] },
    { title: "ALIENS", cards: [
      { name: "DRONE", boss: true, pts: String(ENEMIES.manta.points), art: () => [sprite("manta0", pal()), sprite("manta1", pal())], lines: ["THE HIVE'S WORKERS. THEY FLOCK, DART AND GLIDE AROUND YOU, SPITTING SINGLE SHOTS IN RANDOM DIRECTIONS. EVERY ALIEN CORE GLOWS ON THE HIVE'S HEARTBEAT."] },
      { name: "STINGER", boss: true, pts: String(ENEMIES.needle.points), fps: 8, art: () => [sprite("needle0", pal()), sprite("needle1", pal())], lines: ["DEADLY. HANGS BACK, AIMS STRAIGHT AT YOU AND GETS SHARPER AS YOU SCORE. A RED RING GROWS AROUND IT JUST BEFORE EVERY SHOT: MOVE THEN. IT SLIPS ASIDE AFTER FIRING."] },
      { name: "LARVA", pts: FLIT.points + "   FROM WAVE " + FLIT.fromWave, fps: 6, scale: 3, art: () => [sprite("flit0", pal()), sprite("flit1", pal())], lines: ["VETCH YOUNG IN A TIGHT SWARM. HARMLESS: FLY THROUGH THEM OR SHOOT ONE AND THE WHOLE CLUMP POPS. LEFT ALONE TOO LONG A SWARM FLASHES, THEN HATCHES INTO A DRONE. THEY CHARGE YOUR ABILITIES."] },
    ] },
    { title: "MORE ALIENS", cards: [
      { name: "WEAVER", pts: ENEMIES.skimmer.points + "   FROM WAVE " + ENEMIES.skimmer.fromWave, fps: 6, scale: 3, art: () => [sprite("skimmer0", pal()), sprite("skimmer1", pal())], lines: ["WEAVES IN ITS OWN RHYTHM AND SHOOTS AT YOU. WEAVERS CIRCLE YOU FROM BOTH SIDES. DRONES AND WEAVERS CAN COME IN GROUPS OF 2 OR 3."] },
      { name: "RAVAGER", pts: ENEMIES.lancer.points + "   FROM WAVE " + ENEMIES.lancer.fromWave, fps: 6, scale: 3, art: () => [sprite("lancer0", pal()), sprite("lancer1", pal())], lines: ["DEADLY. NO GUN: IT HUNTS YOU IN BURSTS. CLOSE IN, ITS MANDIBLES OPEN (A RED RING), THEN IT LUNGES STRAIGHT AT YOU: SIDESTEP, IT BARELY TURNS."] },
      { name: "OVERSEER", pts: ENEMIES.layer.points + "   FROM WAVE " + ENEMIES.layer.fromWave, fps: 4, scale: 3, art: () => [sprite("layer0", pal()), sprite("layer1", pal())], lines: ["A SLOW, ARMORED COMMANDER CASTE. TAKES " + ENEMIES.layer.hp + " SHOTS AND FIRES ONE SLOW SHOT AT YOU. IT LEADS FORMATIONS: KILL IT AND ITS WING BREAKS."] },
    ] },
    { title: "THE HARROW", cards: [
      { name: BOSS.name, boss: true, pts: BOSS.points + " X WAVE / " + BOSS.every, fps: 4, art: () => [sprite("harrow0", pal()), sprite("harrow1", pal())], lines: ["A BOSS COMES EVERY " + BOSS.every + "TH WAVE, IN TURN: THE SPINDLE, THE MAW, THEN THE HARROW, THE HIVE'S COMMANDER AND THE STRONGEST. IT TAKES " + BOSS.hp + " HITS (MORE EACH TIME IT RETURNS; A NOVA PULSE DOES " + ABILITIES[0].bossDamage + "). " + BOSS.relays.n + " NERVE NODES FEED ITS SHIELD: POP THEM TO HURT IT. ITS DECK LAUNCHES TROOPS, AND EACH BROKEN PHASE SENDS A SQUAD. WHEN ITS CORE FLASHES RED, EVERY DRONE IT COMMANDS FIRES AT YOU AT ONCE: THIN THEM OUT OR HIDE BEHIND A ROCK. IT GROWS STRONGER EACH TIME IT RETURNS. A SOLAR FLARE NOW AND THEN STUNS IT."] },
      { name: "COMET", pts: COMET.points + "   FROM WAVE " + COMET.fromWave, scale: 3, art: () => rockSprite(8, 77, 0, pal()), lines: ["A RARE FAST METEOR THAT STREAKS STRAIGHT ACROSS ONCE. A BLINKING DOT AT THE EDGE WARNS YOU FIRST. IT SMASHES THROUGH SHIPS, ALIENS AND SMALLER METEORS WITHOUT STOPPING; A BIG METEOR STOPS IT AND BURSTS INTO SMALL PIECES. SOME GLOW BLUE: RICH IN ORE, THEY LEAVE MORE GEMS."] },
    ] },
    { title: "MORE BOSSES", cards: [
      { name: ENEMY_DATA.maw.name, boss: true, pts: ENEMY_DATA.maw.points + " X BOSS NUMBER", fps: 4, art: () => [sprite("maw0", pal()), sprite("maw1", pal())], lines: ["THE VETCH ELDER. IT WARPS IN, DRIFTS AND FIRES STREAMS OF AIMED BARBS. ITS HIDE TURNS ASIDE MOST FIRE. WHEN RINGS CLOSE IN ON IT, IT IS INHALING: YOUR SHIP IS DRAGGED TOWARD IT AND IT REELS IN A BIG METEOR. SHOOT THE METEOR INTO ITS MOUTH BEFORE THE BREATH ENDS AND IT CHOKES: HIT THE GLOWING CORE. MISS, AND WHEN ITS MOUTH FLASHES RED IT SPITS THE METEOR BACK AT YOU."] },
      { name: ENEMY_DATA.spindle.name, boss: true, pts: ENEMY_DATA.spindle.points + " X BOSS NUMBER", fps: 6, art: () => [sprite("spindle0", pal()), sprite("spindle1", pal())], lines: ["THE FIRST BOSS. IT STREAKS ACROSS THE SKY, THEN HANGS NEAR THE TOP FIRING AIMED PAIRS. NOW AND THEN IT SLIPS OFF THE SIDE AND A RED LINE FLICKERS WHERE IT WILL DASH THROUGH: GET OFF THE LINE. LATER IT CAN DASH TWICE. THE DASH LEAVES SPORE PODS TETHERED TO IT: SHOOT THEM TO SHOCK AND STUN IT, ALL OF THEM TO OVERLOAD IT. FLY ALONG ITS WAKE AND YOU GO FASTER THAN YOUR ENGINE CAN."] },
    ] },
    { title: "ELITES AND DEPOTS", text: [
      "#ELITE ALIENS",
      "From wave " + ENEMY_DATA.elites.fromWave + ", an alien sometimes comes as an ELITE, circled by a colored ring. SHIELDED ones take extra hits, SWIFT ones fly and fire faster, SPLITTING ones break into two Drones, and CLOAKED ones are hard to see until they are close. Elites pay double points and XP and always drop gems. Hive Lanes and ELITE GUARD heat bring more of them.",
      "#SUPPLY DEPOTS",
      "Every gem you collect is counted (GEMS at the top left) and kept for the next SUPPLY DEPOT. A depot comes once every 5 sectors, right after each boss: a calm stop with a station. Fly into the station to spend gems. SERVICES (spare ship, overcharge, drone refit, barrier plate) are always on sale; the STOCK below is 4 upgrades and charms picked for your ship that change every stop and last the rest of the run (charms only while you have a free charm slot). RESTOCK swaps the stock for a few gems. HOLD keeps one stock row for the next stop. Select a stat upgrade to see your stat before and after. LEAVE takes you to the next sector's three gates.",
      "The INTEL AND JOBS page names the next boss and how to beat it, and sells one counter item for that fight only. It also offers two CONTRACTS: take one, finish it before the next depot, and that depot pays its gems into your purse.",
      "#CODEX",
      "The PILOT page on the title screen has a CODEX with the story of every boss, elite and area you have met.",
    ] },
    { title: "YOUR SHIP", cards: [
      { name: "YOUR SHIP", fps: 8, art: () => Array.from({ length: 16 }, (_, i) => shipSprite(pal(), i / 16 * Math.PI * 2, SHIPS[0].id)), lines: ["TURNS, THRUSTS AND FIRES. EACH FRAME'S BOONS SET ITS STATS. NOVA FLEET FRAMES: " + SHIPS.slice(1).map(h => h.name).join(", ") + "."] },
      { name: "WARP", art: () => menuWarpArt(), lines: ["THE WARP ABILITY PHASE-SKIPS YOU RIGHT BESIDE AN ENEMY AND LANDS WITH A MINI NOVA. IT RECHARGES ON ITS OWN AFTER EACH JUMP."] },
      { name: "ORBITER", fps: 8, scale: 3, art: () => menuOrbitArt(), lines: ["CIRCLES YOUR SHIP AND BLOCKS ONE CONTACT HIT. EACH FRAME CARRIES UP TO " + ORB.max + ". ATTACK DRONES SHOOT ENEMIES, BREAKERS SHOOT METEORS, SHIELD DRONES RECHARGE YOUR SHIELD. LEVEL II DRONES ARE STRONGER."] },
    ] },
    { title: "NOVA SYSTEMS", cards: ABILITIES.map(a => ({ name: a.name, scale: 3, art: () => slotArt(a.id, ABILITY_ART[a.id]),
      pts: "ON: " + (SHIPS.filter(h => (h.abilities || []).includes(a.id)).map(h => h.name).join(", ") || "NO FRAME"), lines: [abilityText(a).help || abilityText(a).desc] })) },
  ],
};
function slotArt(key, rows) {       // a touchpad slot icon, for the How to Play page
  const p = pal();
  return menuCanvas("icon" + key + p.id, 7, 7, g => rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === ".") return;
    g.fillStyle = c === "W" ? "#ffffff" : p.plHi; g.fillRect(x, y, 1, 1);
  })));
}
function menuOrbitArt() {
  const p = pal();
  const sh = shipSprite(p, 0), orb = sprite("orbiter_attack1", p, false), size = sh.width + 10, mid = size / 2;
  return Array.from({ length: 8 }, (_, k) => menuCanvas("orbit" + p.id + k, size, size, g => {
    g.drawImage(sh, Math.round(mid - sh.width / 2), Math.round(mid - sh.height / 2));
    const a = k / 8 * Math.PI * 2;
    g.drawImage(orb, Math.round(mid - orb.width / 2 + Math.cos(a) * 9), Math.round(mid - orb.height / 2 + Math.sin(a) * 9));
  }));
}
function menuSpin(size, iron) { return Array.from({ length: SPIN_FRAMES }, (_, f) => rockSprite(ROCK_SIZES[size], 2, f, iron ? ironPal(pal()) : pal())); }
function menuWarpArt() {
  const p = pal();
  const sh = shipSprite(p, 0), size = sh.width, mid = Math.floor(size / 2);
  return [0, 1, 2].map(k => menuCanvas("warp" + p.id + k, size, size, g => {
    g.globalAlpha = 1 - k * 0.3; g.drawImage(sh, 0, 0);
    g.globalAlpha = 1; g.fillStyle = "#ffffff";
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.fillRect(Math.round(mid + Math.cos(a) * (3 + k * 2)), Math.round(mid + Math.sin(a) * (3 + k * 2)), 1, 1); }
  }));
}

// ==== standalone game menu ====
// Standalone pause menu. It pauses the game and provides local achievements,
// display settings, touch controls, and the game's own instructions.
const MENU_ITEM_H = 20;          // height of one menu row (logical px)
const MENU_SAVE_DAYS = 30;       // a saved game older than this is dropped
const MENU_SAVE_KEY = "arcade." + GAME_ID + ".save";
// the menu's buttons: [label, what it does]; RESUME reads CLOSE on the title screen, RETURN TO TITLE only shows in a game
const MENU_ITEMS = [["RESUME", () => menuClose()], ["ACHIEVEMENTS", () => menuGo("ach")],
  ["SETTINGS", () => menuGo("set")], ["CONTROLS", () => menuGo("pad")], ["HOW TO PLAY", () => menuGo("howto")],
  ["RETURN TO TITLE", () => menuReturnToTitle()]];
for (const [k, v] of Object.entries({ ",": "000000000010100", "(": "001010010010001", ")": "100010010010100",
  "?": "111001010000010", "<": "001010100010001", ">": "100010001010100", "%": "101001010100101" })) if (!FONT[k]) FONT[k] = v;   // a few extra glyphs for menu text
const mnuC = document.createElement("canvas");
mnuC.width = cvs.width; mnuC.height = cvs.height;  // a CAB.full game's screen is bigger than W x H
mnuC.style.cssText = "position:fixed;z-index:3;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges";
document.body.appendChild(mnuC);
const mg = mnuC.getContext("2d");
mg.imageSmoothingEnabled = false;
(function () {
  const st = document.createElement("style");
  st.textContent = ".arcade-menu-open .arrowpad{visibility:hidden}";   // game-made DOM controls hide while the menu is up
  document.head.appendChild(st);
})();
// more menu pages, added by other scripts (the dev/ tools): MENU_VIEWS[name] = { draw(col), tap(q), back }
// draw and tap use the 240 x 256 page; back is the page < BACK goes to (the main menu if not set)
const MENU_VIEWS = {};
const mnu = { open: false, view: "main", sel: 0, page: 0, pausedIt: false, t: 0, save: null, swipe: null };
window.arcadeMenuOpen = false;

// where the menu pages sit: the main menu under its button, every other page in the
// middle of the screen; all of them drawn US times bigger (engine/screen.js)
let menuOX = 0, menuOY = 0;
const menuPageOX = () => mnu.view === "main" ? 0 : Math.max(0, Math.floor((cvs.width - W * US) / 2));
const menuPageOY = () => mnu.view === "main" ? 0 : Math.max(0, Math.floor((cvs.height - H * US) / 2));

const menuPlaying = () => state !== "title" && state !== "gameover";
const menuItemsForView = () => menuPlaying() ? MENU_ITEMS : [["CLOSE", MENU_ITEMS[0][1]]].concat(MENU_ITEMS.slice(1, -1));
function menuOpen(view) {
  if (!mnu.open) {
    mnu.pausedIt = false;
    if (menuPlaying() && !paused) { paused = true; mnu.pausedIt = true; }
    if (menuPlaying()) menuWriteSave();
    touchReset();
  }
  mnu.open = true; mnu.view = view || "main"; mnu.sel = 0; mnu.page = 0; mnu.t = 0;
  window.arcadeMenuOpen = true; document.body.classList.add("arcade-menu-open");
  if (mnu.view === "main") beep(660);
}
function menuClose() {
  mnu.open = false; window.arcadeMenuOpen = false; document.body.classList.remove("arcade-menu-open");
  if (mnu.pausedIt) paused = false;
  mnu.pausedIt = false;
  touchReset();
  beep(440);
}
function menuGo(view) { mnu.view = view; mnu.page = 0; mnu.sel = 0; beep(880); }

// ----- saving and resuming -----
function menuReadSave() {
  try {
    const r = JSON.parse(localStorage.getItem(MENU_SAVE_KEY) || "null");
    if (r && r.v === 1 && r.data && Date.now() - r.at < MENU_SAVE_DAYS * 864e5) return r;
  } catch (e) {}
  menuDropSave();
  return null;
}
function menuDropSave() { try { localStorage.removeItem(MENU_SAVE_KEY); } catch (e) {} }
// write the game in progress (at each wave start, on pause and when the app is hidden), so
// closing the app mid-run offers RESUME next launch. Game over and RETURN TO TITLE drop it.
function menuWriteSave() {
  if (!menuPlaying() || !ship) return;
  let data = null;
  try { data = MENU.save(); } catch (e) { return; }
  if (!data) { menuDropSave(); return; }               // the last ship is going down: nothing to come back to
  const r = { v: 1, at: Date.now(), data, line: MENU.saveLine(data), secs: Math.round((Date.now() - playStart) / 1000),
    earned: earnedThisGame.slice(), stat: achStat, run: runSt };
  try { localStorage.setItem(MENU_SAVE_KEY, JSON.stringify(r)); } catch (e) {}
}
// NEW GAME instead of RESUME: the saved run goes into the run history as a quit
function menuAbandonSave(r) {
  if (!r || !r.run || typeof r.run !== "object" || (r.run.v !== 1 && r.run.v !== 2)) return;
  runSt = statNorm(r.run);
  statsEnd(r.data && r.data.score | 0, "quit");
}
function menuResume() {
  const r = mnu.save;
  mnu.save = null; menuDropSave();
  let ok = false;
  try { MENU.load(r.data); ok = true; } catch (e) {}
  if (ok) {
    playStart = Date.now() - (r.secs || 0) * 1000;
    earnedThisGame = Array.isArray(r.earned) ? r.earned : [];
    achStat = r.stat && typeof r.stat === "object" ? r.stat : {};
    runSt = r.run && typeof r.run === "object" && (r.run.v >= 1 && r.run.v <= STAT_V) ? statNorm(r.run) : null;
    if (runSt) { statAdd("resume"); if (wave > runSt.r) statWave(wave); }   // an older save that jumped a wave: keep the wave log in step
    if (score > hi) hi = score;
    paused = false;
  }
  mnu.pausedIt = false; menuClose();
}
// ----- drawing helpers (the 3x5 font from the cabinet section) -----
function mText(s, x, y, col, sc, align) {
  sc = sc || 1;
  const w = textWidth(s, sc);
  if (align === "center") x = Math.round(x - w / 2); else if (align === "right") x -= w;
  drawText(mg, s, x, y, col, sc);
}
function mBox(x, y, w, h, edge, fill) {
  mg.fillStyle = fill || "#000000"; mg.fillRect(x, y, w, h);
  mg.fillStyle = edge;
  mg.fillRect(x, y, w, 1); mg.fillRect(x, y + h - 1, w, 1); mg.fillRect(x, y, 1, h); mg.fillRect(x + w - 1, y, 1, h);
}
function mButton(x, y, w, h, label, col, on) {

  mBox(x, y, w, h, on ? "#ffffff" : col, on ? mixHex(col, "#000000", 0.45) : "#000000");
  mText(label, x + w / 2, y + Math.floor((h - 5) / 2), on ? "#ffffff" : col, 1, "center");
}
const menuHud = () => { try { return MENU.hud(); } catch (e) { return "#ffffff"; } };
const inR = (q, x, y, w, h) => q.x >= x && q.x < x + w && q.y >= y && q.y < y + h;
const MENU_ICON = ["#######", ".......", "#######", ".......", "#######"];
function menuIcon(x, y, col) {
  mg.fillStyle = col;
  MENU_ICON.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "#") mg.fillRect(x + i, y + j, 1, 1); });
}
// a sub-page's frame: title, and the X at the top left that leaves the page
const SUB = { x: 6, y: 10, w: 228, h: 238 };
function menuFrame(title, col) {
  mBox(SUB.x, SUB.y, SUB.w, SUB.h, col);
  mBox(SUB.x + 2, SUB.y + 2, SUB.w - 4, SUB.h - 4, mixHex(col, "#000000", 0.6));
  mg.fillStyle = col; mg.fillRect(SUB.x, SUB.y, SUB.w, 15);
  mBox(SUB.x + 2, SUB.y + 2, 40, 11, "#000000", mixHex(col, "#000000", 0.55));
  mText("< BACK", SUB.x + 22, SUB.y + 5, "#ffffff", 1, "center");
  mText(title, W / 2 + 18, SUB.y + 5, "#000000", 1, "center");

}

// ----- How to Play pages -----
// MENU.howTo pages: { title, text: ["#HEADING", "line", ...] } (split over as many
// pages as it needs), { title, cards: [card, ...] }, or { title, draw(g, t, x, y, w, h) }.
// card: { name, art: () => canvas | [frames], pts, lines: [...], boss, fps, col }
const HT = { x: 8, y: 22, w: 224, h: 206 };
const HT_H = 206;                                 // page height on the game screen alone
let menuPageCache = null;
const MH = H;                                      // menu pages are drawn for the 240 x 256 screen
let menuSizeKey = "";
function menuSetTall() {                          // keep the menu canvas the size of the game canvas
  const key = cvs.width + "x" + cvs.height;
  if (key === menuSizeKey) return;
  menuSizeKey = key; menuPageCache = null;
  mnuC.width = cvs.width; mnuC.height = cvs.height; mg.imageSmoothingEnabled = false;
  menuLastPos = "";
}
// how tall a boss picture may be: big when alone, and bosses that share a page
// grow into the room the taller manual gives them
function bossBig(bosses, rest) {
  if (rest.length) return 56;
  if (bosses.length < 2) return 110;
  const text = bosses.reduce((s, c) => s + 30 + (c.pts ? 8 : 0) + wrapText(c.lines || [], 52).length * 7, 0);
  return Math.max(56, Math.min(110, Math.floor((HT.h - 8 - text) / bosses.length) - 6));
}
// height a set of cards needs (smallest gaps), to see if two pages fit on one
function cardsNeed(cards) {
  const bosses = cards.filter(c => c.boss), rest = cards.filter(c => !c.boss);
  let h = 2;
  for (const c of bosses) {
    const img = menuArt(c);
    if (img) {
      const big = bossBig(bosses, rest);
      h += img.height * Math.max(1, Math.min(8, Math.floor((HT.w - 20) / img.width), Math.floor(big / img.height))) + 12;
    }
    h += 12 + (c.pts ? 8 : 0) + wrapText(c.lines || [], 52).length * 7 + 6;
  }
  if (rest.length) h += cardsLay(rest).total + 2 * rest.length;
  return h;
}
function menuPages() {
  if (menuPageCache) return menuPageCache;
  const out = [];
  for (const pg of MENU.howTo || []) {
    if (!pg.text) {
      // pages of cards with the same title share one page when they fit the taller manual
      const prev = out[out.length - 1], lone = cs => cs.length === 1 && cs[0].boss;
      if (pg.cards && prev && prev.cards && prev.title === pg.title && !lone(pg.cards) && !lone(prev.cards)
        && cardsNeed(prev.cards.concat(pg.cards)) <= HT.h - 4) { out[out.length - 1] = Object.assign({}, prev, { cards: prev.cards.concat(pg.cards) }); continue; }
      out.push(pg); continue;
    }
    // lay the text out, then cut it into pages, before a heading where possible
    const rows = [];
    for (const line of pg.text) {
      if (line[0] === "#") { if (rows.length) rows.push({ gap: 4 }); rows.push({ head: line.slice(1) }); }
      else for (const l of wrapText([line], Math.floor((HT.w - 4) / 4))) rows.push({ t: l });
      if (line[0] !== "#") rows.push({ gap: 3 });
    }
    const rowH = r => r.head ? 9 : r.gap ? r.gap : 7;
    let cur = [], h = 0;
    const flush = () => { while (cur.length && cur[cur.length - 1].gap) cur.pop(); if (cur.length) out.push({ title: pg.title, rows: cur }); cur = []; h = 0; };
    rows.forEach((r, i) => {
      if (!cur.length && r.gap) return;
      // a heading that would leave no room for its first lines starts a new page
      const need = r.head ? rowH(r) + 7 * Math.min(3, rows.slice(i + 1).findIndex(x => x.head || x.gap) + 1 || 3) : rowH(r);
      if (h + need > HT.h - 4) flush();
      if (!cur.length && r.gap) return;
      cur.push(r); h += rowH(r);
    });
    flush();
  }
  menuPageCache = out;
  return out;
}
function menuArt(card) {
  let a = null;
  try { a = card.art ? card.art() : null; } catch (e) { a = null; }
  if (!a) return null;
  const frames = Array.isArray(a) ? a : [a];
  return frames[Math.floor(mnu.t * (card.fps || 4)) % frames.length];
}
// a small canvas drawn by fn(g), for How to Play art that isn't a sprite (cached by key)
const menuArtCache = new Map();
function menuCanvas(key, w, h, fn) {
  let c = menuArtCache.get(key);
  if (c) return c;
  c = document.createElement("canvas"); c.width = w; c.height = h;
  try { fn(c.getContext("2d")); } catch (e) {}
  menuArtCache.set(key, c);
  return c;
}
// the card list's layout: one art column for the page, wide enough for the widest picture
function cardsLay(rest) {
  const imgs = rest.map(c => menuArt(c));
  const kOf = (c, img) => c.scale || Math.max(1, Math.min(4, Math.floor(36 / img.width), Math.floor(30 / img.height)));
  const artW = Math.max(40, ...rest.map((c, i) => imgs[i] ? imgs[i].width * kOf(c, imgs[i]) + 6 : 0));
  const chars = Math.floor((HT.w - artW - 10) / 4);
  const rowsOf = c => wrapText(c.lines || [], chars);
  const hOf = (c, i) => Math.max(28, 7 + rowsOf(c).length * 7 + 4, imgs[i] ? imgs[i].height * kOf(c, imgs[i]) + 6 : 0);
  const total = rest.reduce((s, c, i) => s + hOf(c, i), 0);
  return { imgs, kOf, artW, rowsOf, hOf, total };
}
const menuCol = (c, col) => typeof c.col === "function" ? c.col() : c.col || col;
function drawCards(cards, col) {
  const bosses = cards.filter(c => c.boss), rest = cards.filter(c => !c.boss);
  let y = HT.y + 2;
  if (!rest.length) y += Math.max(0, Math.floor((HT.h - 4 - cardsNeed(cards)) / 2));   // a page of bosses sits in the middle
  for (const c of bosses) {                       // bosses: big, animated, gently bobbing
    const img = menuArt(c);
    const big = bossBig(bosses, rest);
    if (img) {
      const k = Math.max(1, Math.min(8, Math.floor((HT.w - 20) / img.width), Math.floor(big / img.height)));
      const bw = img.width * k, bh = img.height * k, bx = Math.round(W / 2 - bw / 2);
      const bob = Math.round(Math.sin(mnu.t * 3) * 2);
      const glow = 0.14 + 0.08 * Math.sin(mnu.t * 5);
      mg.globalAlpha = glow; mg.fillStyle = menuCol(c, col); mg.fillRect(bx - 4, y + 2, bw + 8, bh + 4); mg.globalAlpha = 1;
      mg.drawImage(img, bx, y + 4 + bob, bw, bh);
      y += bh + 12;
    }
    mText(c.name, W / 2, y, menuCol(c, col), 2, "center"); y += 12;
    if (c.pts) { mText(c.pts, W / 2, y, "#ffffff", 1, "center"); y += 8; }
    for (const l of wrapText(c.lines || [], 52)) { mText(l, W / 2, y, "#cccccc", 1, "center"); y += 7; }
    y += 6;
  }
  const n = rest.length;
  if (!n) return;
  const { imgs, kOf, artW, rowsOf, hOf, total } = cardsLay(rest);
  const room = HT.y + HT.h - y;
  const gap = Math.max(2, Math.min(10, Math.floor((room - total) / n)));
  rest.forEach((c, i) => {
    const h = hOf(c, i), img = imgs[i];
    mg.fillStyle = mixHex(menuCol(c, col), "#000000", 0.8); mg.fillRect(HT.x + 2, y, artW, h - 2);
    if (img) {
      const k = kOf(c, img);
      mg.drawImage(img, Math.round(HT.x + 2 + artW / 2 - img.width * k / 2), Math.round(y + (h - 2) / 2 - img.height * k / 2), img.width * k, img.height * k);
    }
    const tx = HT.x + artW + 8;
    mText(c.name, tx, y + 1, menuCol(c, col), 1);
    if (c.pts) mText(c.pts, HT.x + HT.w - 2, y + 1, "#ffffff", 1, "right");
    rowsOf(c).forEach((l, j) => mText(l, tx, y + 9 + j * 7, "#cccccc", 1));
    y += h + gap;
  });
}
function drawHowTo(col) {
  const pages = menuPages(), n = pages.length;
  mnu.page = clamp(mnu.page, 0, Math.max(0, n - 1));
  const pg = pages[mnu.page] || { title: "HOW TO PLAY", rows: [] };
  mg.fillStyle = "#000000"; mg.fillRect(0, 0, W, MH);
  mg.fillStyle = mixHex(col, "#000000", 0.82); mg.fillRect(0, 0, W, 16);
  mg.fillStyle = col; mg.fillRect(0, 16, W, 1);
  mBox(2, 2, 40, 12, col, "#000000"); mText("< BACK", 22, 5, "#ffffff", 1, "center");   // top left: BACK leaves the manual
  mText(pg.title || "HOW TO PLAY", W / 2, 6, "#ffffff", 1, "center");

  if (pg.rows) {
    let y = HT.y + 2;
    for (const r of pg.rows) {
      if (r.head) { mText(r.head, HT.x + 2, y, col, 1); mg.fillStyle = mixHex(col, "#000000", 0.5); mg.fillRect(HT.x + 2, y + 6, textWidth(r.head, 1), 1); y += 9; }
      else if (r.gap) y += r.gap;
      else { mText(r.t, HT.x + 2, y, "#ffffff", 1); y += 7; }
    }
  } else if (pg.cards) drawCards(pg.cards, col);
  else if (pg.draw) { try { pg.draw(mg, mnu.t, HT.x, HT.y, HT.w, HT.h, col); } catch (e) {} }
  // footer: page arrows and dots
  const fy = MH - 24;
  mg.fillStyle = col; mg.fillRect(0, fy - 2, W, 1);
  mButton(6, fy + 2, 52, 18, "< PREV", col, false);
  mButton(W - 58, fy + 2, 52, 18, "NEXT >", col, false);
  if (mnu.page === 0) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(6, fy + 2, 52, 18); }
  if (mnu.page >= n - 1) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(W - 58, fy + 2, 52, 18); }
  const dw = Math.min(10, Math.floor(100 / Math.max(1, n)));
  for (let i = 0; i < n; i++) { mg.fillStyle = i === mnu.page ? "#ffffff" : mixHex(col, "#000000", 0.4); mg.fillRect(Math.round(W / 2 - n * dw / 2 + i * dw + 1), fy + 6, dw - 3, 3); }
  mText((mnu.page + 1) + "/" + n, W / 2, fy + 13, "#888888", 1, "center");
}
function howToTap(q) {
  const n = menuPages().length, fy = MH - 24;
  if (q.y < 16 && q.x < 44) { menuGo("main"); return; }
  if (inR(q, 0, fy, 64, 24)) { if (mnu.page > 0) { mnu.page--; beep(700); } return; }
  if (inR(q, W - 64, fy, 64, 24)) { if (mnu.page < n - 1) { mnu.page++; beep(900); } return; }
}

// ----- the other pages -----
const ACH_ICON = ["..#..", ".###.", "#####", ".###.", ".#.#."];
function drawAchPage(col) {
  const got = ACHIEVEMENTS.filter(a => unlocked[a.id]).length;
  menuFrame("ACHIEVEMENTS " + got + "/" + ACHIEVEMENTS.length, col);
  const rh = 27, per = achPerPage(), pages = Math.ceil(ACHIEVEMENTS.length / per);
  mnu.page = clamp(mnu.page, 0, pages - 1);
  if (pages > 1) {                                  // more than fit: pages with arrows at the bottom
    const fy = SUB.y + SUB.h - 20;
    mButton(SUB.x + 6, fy, 52, 16, "< PREV", col, false);
    mButton(SUB.x + SUB.w - 58, fy, 52, 16, "NEXT >", col, false);
    if (mnu.page === 0) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(SUB.x + 6, fy, 52, 16); }
    if (mnu.page >= pages - 1) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(SUB.x + SUB.w - 58, fy, 52, 16); }
    mText((mnu.page + 1) + "/" + pages, W / 2, fy + 6, "#888888", 1, "center");
  }
  ACHIEVEMENTS.slice(mnu.page * per, mnu.page * per + per).forEach((a, k) => {
    const i = mnu.page * per + k;
    const y = SUB.y + 19 + k * rh, has = !!unlocked[a.id];
    mBox(SUB.x + 6, y, SUB.w - 12, rh - 3, has ? "#62eaff" : "#444444", has ? "#071b2a" : "#000000");
    const sc = 2, ix = SUB.x + 11, iy = y + 7;
    mg.fillStyle = has ? (Math.floor(mnu.t * 3 + i) % 6 ? "#62eaff" : "#ffffff") : "#333333";
    ACH_ICON.forEach((r, j) => { for (let k = 0; k < 5; k++) if (r[k] === "#") mg.fillRect(ix + k * sc, iy + j * sc, sc, sc); });
    mText(a.name, SUB.x + 26, y + 4, has ? "#62eaff" : "#888888", 1);
    for (const [j, l] of wrapText([a.desc || ""], 46).slice(0, 2).entries()) mText(l, SUB.x + 26, y + 11 + j * 6, has ? "#ffffff" : "#666666", 1);
    if (has) mText("GOT", SUB.x + SUB.w - 10, y + 4, "#62eaff", 1, "right");
  });
}
const SET_ROWS = [
  { key: "trim", title: "TRIM COLOR", opts: ["auto"].concat(Object.keys(CAB_TRIMS)) },
];
function setLayout() {          // every option's button, in logical px
  const out = [];
  let y = SUB.y + 22;
  for (const row of SET_ROWS) {
    y += 10;
    const n = row.opts.length, cols = row.key === "trim" ? 5 : n > 3 ? 3 : n;
    const bw = Math.floor((SUB.w - 16 - (cols - 1) * 4) / cols), bh = row.key === "trim" ? 18 : 20;
    row.opts.forEach((o, i) => out.push({ row, o, x: SUB.x + 8 + (i % cols) * (bw + 4), y: y + Math.floor(i / cols) * (bh + 4), w: bw, h: bh }));
    y += Math.ceil(n / cols) * (bh + 4) + 6;
  }
  return out;
}
function drawSetPage(col) {
  menuFrame("SETTINGS", col);
  const cur = cabSettings();
  let lastRow = null;
  for (const b of setLayout()) {
    if (b.row !== lastRow) { lastRow = b.row; mText(b.row.title, SUB.x + 8, b.y - 9, col, 1); }
    const on = (cur[b.row.key] || b.row.opts[0]) === b.o;

    mBox(b.x, b.y, b.w, b.h, on ? "#ffffff" : "#555555", "#000000");
    if (b.row.key === "trim") {
      if (b.o === "auto") { mText("AUTO", b.x + b.w / 2, b.y + 7, on ? "#ffffff" : "#aaaaaa", 1, "center"); }
      else { mg.fillStyle = CAB_TRIMS[b.o]; mg.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6); }
    } else mText(b.o, b.x + b.w / 2, b.y + 8, on ? "#ffffff" : "#aaaaaa", 1, "center");
    if (on) { mg.fillStyle = "#ffffff"; mg.fillRect(b.x + 1, b.y + 1, b.w - 2, 1); mg.fillRect(b.x + 1, b.y + b.h - 2, b.w - 2, 1); }
  }
  mText("THE CONTROLLER'S COLOR CHANGES", W / 2, SUB.y + SUB.h - 18, "#888888", 1, "center");
  mText("AS YOU TAP. SAVED ON THIS DEVICE.", W / 2, SUB.y + SUB.h - 10, "#888888", 1, "center");
}
function setTap(q) {
  const b = setLayout().find(b => inR(q, b.x, b.y, b.w, b.h));
  if (!b) return;
  const cur = cabSettings();
  cur[b.row.key] = b.o; cur.t = Date.now();      // local settings timestamp
  try { localStorage.setItem(CAB_SET_KEY, JSON.stringify(cur)); } catch (e) {}
  beep(1046);
  touch.key = ""; touchDraw();
}
// ----- CONTROLS: the touchpad's layout (this game) and drag sensitivity (every game) -----
function padPageLayout() {      // every button, in logical px
  const out = [], list = padLayoutList();
  const cols = Math.min(3, list.length), bw = Math.floor((SUB.w - 16 - (cols - 1) * 4) / cols), bh = 46;
  let y = SUB.y + 32;
  list.forEach((k, i) => out.push({ kind: "layout", o: k, x: SUB.x + 8 + (i % cols) * (bw + 4), y: y + Math.floor(i / cols) * (bh + 4), w: bw, h: bh }));
  y += Math.ceil(list.length / cols) * (bh + 4) + 20;
  const n = PAD_SENS.length, sw = Math.floor((SUB.w - 16 - (n - 1) * 4) / n);
  for (let i = 0; i < n; i++) out.push({ kind: "sens", o: i, x: SUB.x + 8 + i * (sw + 4), y, w: sw, h: 20 });
  return out;
}
function padMiniIcon(art, x, y, col) {
  const dark = mixHex(col, "#000000", 0.45);
  art.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === ".") return;
    mg.fillStyle = ch === "O" ? col : ch === "D" ? dark : "#ffffff";
    mg.fillRect(x + rx, y + ry, 1, 1);
  }));
}
function drawPadPage(col) {
  menuFrame("CONTROLS", col);
  const cur = padLayoutName(), step = padSensStep();
  let lastKind = null;
  for (const b of padPageLayout()) {
    if (b.kind !== lastKind) { lastKind = b.kind; mText(b.kind === "layout" ? "STICK SIDE" : "DRAG SENSITIVITY", SUB.x + 8, b.y - 10, col, 1); }
    const on = b.kind === "layout" ? b.o === cur : b.o === step;

    mBox(b.x, b.y, b.w, b.h, on ? "#ffffff" : "#555555", "#000000");
    if (on) { mg.fillStyle = "#ffffff"; mg.fillRect(b.x + 1, b.y + 1, b.w - 2, 1); mg.fillRect(b.x + 1, b.y + b.h - 2, b.w - 2, 1); }
    if (b.kind === "sens") { mText(String(b.o + 1), b.x + b.w / 2, b.y + 8, on ? "#ffffff" : "#aaaaaa", 1, "center"); continue; }
    // a little picture of the pad: one slab, or two halves with their own icons
    const halves = PAD_LAYOUTS[b.o].halves, px = b.x + 5, py = b.y + 5, pw = b.w - 10, ph = 24;
    const slab = (x, w, kind) => {
      mg.fillStyle = mixHex(col, "#000000", 0.8); mg.fillRect(x, py, w, ph);
      const n = kind === "fire" ? cabSlotCount() : 0;   // ability slots above the button
      for (let i = 0; i < n; i++) {
        const sw = Math.floor((w - 2 - (n - 1)) / n);
        mg.fillStyle = on ? mixHex(col, "#000000", 0.45) : "#444444"; mg.fillRect(x + 1 + i * (sw + 1), py + 1, sw, 4);
      }
      padMiniIcon(kind === "fire" ? CAB_FIRE_ICON : CAB_ICON, Math.round(x + (w - 13) / 2), py + (n ? 9 : 6), on ? col : "#888888");
    };
    if (halves[0] !== "fire" && halves[1] !== "fire") slab(px, pw, halves[0]);
    else {
      const hw = Math.round((pw - 2) * (halves[0] === "fire" ? 0.4 : 0.6));
      slab(px, hw, halves[0]); slab(px + hw + 2, pw - hw - 2, halves[1]);
    }
    mText(PAD_LAYOUTS[b.o].name, b.x + b.w / 2, b.y + b.h - 10, on ? "#ffffff" : "#aaaaaa", 1, "center");
  }
  const sens = padPageLayout().filter(b => b.kind === "sens"), sy = sens[0].y + sens[0].h + 4;
  mText("SLOW", sens[0].x, sy, "#888888", 1);
  mText("FAST", sens[sens.length - 1].x + sens[sens.length - 1].w, sy, "#888888", 1, "right");
  const tips = { movefire: "DRAG THE STICK ON THE LEFT TO STEER, FARTHER TO THRUST. HOLD FIRE ON THE RIGHT.",
    firemove: "DRAG THE STICK ON THE RIGHT TO STEER, FARTHER TO THRUST. HOLD FIRE ON THE LEFT." };
  const slotTip = " THE TWO BUTTONS ABOVE FIRE ARE YOUR SHIP'S TWO ABILITIES (EACH FRAME HAS ITS OWN PAIR, SHOWN IN THE HANGAR).";
  const tip = wrapText([(tips[cur] || "") + slotTip], 52);
  tip.forEach((l, i) => mText(l, W / 2, sy + 18 + i * 8, "#ffffff", 1, "center"));
  mText("LAYOUT IS SAVED FOR THIS GAME.", W / 2, SUB.y + SUB.h - 18, "#888888", 1, "center");
  mText("SENSITIVITY IS SAVED ON THIS DEVICE.", W / 2, SUB.y + SUB.h - 10, "#888888", 1, "center");
}
function padTap(q) {
  const b = padPageLayout().find(b => inR(q, b.x, b.y, b.w, b.h));
  if (!b) return;
  beep(1046);
  if (b.kind === "layout") padSetLayout(b.o); else padSetSens(b.o);
}
function menuBox() { return { x: 4, y: 12, w: 150, h: 18 + menuItemsForView().length * MENU_ITEM_H + (menuPlaying() ? 12 : 4) }; }
function drawMain(col) {
  const b = menuBox();
  mBox(b.x, b.y, b.w, b.h, col);
  mBox(b.x + 2, b.y + 2, b.w - 4, b.h - 4, mixHex(col, "#000000", 0.6));
  mg.fillStyle = col; mg.fillRect(b.x, b.y, b.w, 14);
  mText(menuPlaying() ? "PAUSED" : "MENU", b.x + b.w / 2, b.y + 5, "#000000", 1, "center");
  menuItemsForView().forEach(([label], i) => {           // every item is its own button, with a gap between them
    const y = b.y + 17 + i * MENU_ITEM_H;
    mBox(b.x + 4, y, b.w - 8, MENU_ITEM_H - 3, i === 0 ? col : "#555555", "#000000");
    mText(label, b.x + 9, y + 4, i === 0 ? col : "#ffffff", 2);
  });
  if (menuPlaying()) mText("GAME PAUSED", b.x + b.w / 2, b.y + b.h - 9, "#888888", 1, "center");
}
function mainPick(i) { const it = menuItemsForView()[i]; if (it) it[1](); }
function menuReturnToTitle() {
  // b40 (Connor): quitting loses the purse (unbanked gems), like a game over; the run is recorded as a quit.
  menuDropSave();
  if (state === "play" || state === "dying") {
    try { prWaveReached(wave); losePurse("quit"); prSave(); } catch (e) {}
    statsEnd(score, "quit");                         // kept in the run history marked as a quit (for balancing)
  }
  prChoice = null; prShopOpen = false; paused = false;
  state = "title"; ship = null; runSt = null; runSummary = null;
  shots = []; eshots = []; rocks = []; raiders = []; mines = []; comets = [];
  gems = []; particles = []; popups = []; boss = null; orbiters = []; flitters = []; blastRings = []; cometDue = false;
  mnu.pausedIt = false; menuClose();
}

function drawResume(col) {
  const r = mnu.save, x = 20, y = 70, w = 200, h = 112;
  mBox(x, y, w, h, col);
  mBox(x + 2, y + 2, w - 4, h - 4, mixHex(col, "#000000", 0.6));
  mText("WELCOME BACK!", W / 2, y + 10, col, 2, "center");
  mText("YOU HAVE A SAVED GAME", W / 2, y + 30, "#ffffff", 1, "center");
  mText(r.line || "", W / 2, y + 40, "#62eaff", 1, "center");
  mButton(x + 12, y + 58, w - 24, 20, "RESUME", col, true);
  mButton(x + 12, y + 84, w - 24, 18, "NEW GAME", col, false);
}
function resumeTap(q) {
  const x = 20, y = 70, w = 200;
  if (inR(q, x + 12, y + 56, w - 24, 24)) { beep(1046); menuResume(); return; }
  if (inR(q, x + 12, y + 82, w - 24, 22)) { const r = mnu.save; mnu.save = null; menuDropSave(); menuAbandonSave(r); menuClose(); }
}

// ----- frame: follow the game canvas, draw the button or the open menu -----
let menuLastPos = "";
function menuFrameLoop(now) {
  menuSetTall();
  const pos = cvs.style.left + cvs.style.top + cvs.style.width + cvs.style.height;
  if (pos !== menuLastPos) {
    menuLastPos = pos;
    mnuC.style.left = cvs.style.left; mnuC.style.top = cvs.style.top;
    mnuC.style.width = cvs.style.width; mnuC.style.height = cvs.style.height;
  }
  mnu.t += 1 / 60;
  mg.clearRect(0, 0, mnuC.width, mnuC.height);
  const col = menuHud();
  if (!mnu.open) {
    mg.fillStyle = "#000000"; mg.fillRect(0, 0, 10, 8);
    menuIcon(1, 1, col);
  } else {
    mg.fillStyle = mnu.view === "howto" ? "#000000" : "rgba(0,0,0,0.6)"; mg.fillRect(0, 0, mnuC.width, mnuC.height);
    if (mnu.view !== "howto") { mg.fillStyle = "#000000"; mg.fillRect(0, 0, 10, 8); menuIcon(1, 1, "#ffffff"); }
    menuOX = menuPageOX(); menuOY = menuPageOY();
    mg.save(); mg.translate(menuOX, menuOY); mg.scale(US, US);
    if (mnu.view === "main") drawMain(col);
    else if (mnu.view === "ach") drawAchPage(col);
    else if (mnu.view === "set") drawSetPage(col);
    else if (mnu.view === "pad") drawPadPage(col);
    else if (MENU_VIEWS[mnu.view]) MENU_VIEWS[mnu.view].draw(col);
    else if (mnu.view === "howto") drawHowTo(col);
    else if (mnu.view === "resume" && mnu.save) drawResume(col);
    mg.restore(); menuOX = menuOY = 0;
  }
  requestAnimationFrame(menuFrameLoop);
}
function menuXY(e) {
  const r = cvs.getBoundingClientRect();
  return { x: (e.clientX - r.left) * cvs.width / r.width, y: (e.clientY - r.top) * cvs.height / r.height };
}
// a tap on an open menu (q on the W x H page). Only buttons do anything: taps
// elsewhere are ignored, so a stray touch never closes a page or starts a game.
function menuTap(q) {
  const v = mnu.view;
  if (v === "resume") { resumeTap(q); return; }
  if (v === "howto") { howToTap(q); return; }
  if (v === "main") {
    const b = menuBox(), i = Math.floor((q.y - b.y - 17) / MENU_ITEM_H), dy = (q.y - b.y - 17) % MENU_ITEM_H;
    if (q.x >= b.x + 4 && q.x < b.x + b.w - 4 && i >= 0 && i < menuItemsForView().length && dy < MENU_ITEM_H - 3) mainPick(i);
    return;
  }
  if (inR(q, SUB.x, SUB.y, 44, 15)) { menuGo((MENU_VIEWS[v] && MENU_VIEWS[v].back) || "main"); return; }   // < BACK
  if (MENU_VIEWS[v]) MENU_VIEWS[v].tap(q);
  else if (v === "set") setTap(q);
  else if (v === "pad") padTap(q);
  else if (v === "ach") achTap(q);
}
// the achievements page shows 8 to a page, or 7 and page arrows when a game has more
const achPerPage = () => ACHIEVEMENTS.length > 8 ? 7 : 8;
function achTap(q) {
  const pages = Math.ceil(ACHIEVEMENTS.length / achPerPage()), fy = SUB.y + SUB.h - 20;
  if (pages < 2) return;
  if (inR(q, SUB.x + SUB.w - 58, fy, 52, 16) && mnu.page < pages - 1) { mnu.page++; beep(900); }
  else if (inR(q, SUB.x + 6, fy, 52, 16) && mnu.page > 0) { mnu.page--; beep(700); }
}
window.addEventListener("pointerdown", e => {
  try { unlockAudio(); } catch (err) {}
  if (e.target && e.target.closest && e.target.closest(".nova-io")) return;   // the PROFILE backup panel's own text box and buttons
  const q = menuXY(e);
  if (!mnu.open) {
    if (q.y >= -14 && q.y < 22 && q.x >= -14 && q.x < 32) {            // the menu button, top left
      e.stopImmediatePropagation();
      menuOpen("main");
    }
    return;
  }
  e.stopImmediatePropagation();
  if (q.y < 22 && q.x < 32 && mnu.view !== "howto") { if (mnu.view === "main") menuClose(); else menuGo("main"); return; }   // the menu button again
  const pq = { x: (q.x - menuPageOX()) / US, y: (q.y - menuPageOY()) / US };     // on the W x H page
  mnu.swipe = mnu.view === "howto" ? { id: e.pointerId, x: e.clientX, y: e.clientY, q: pq } : null;
  if (mnu.view !== "howto") menuTap(pq);
}, { capture: true, passive: false });
window.addEventListener("pointerup", e => {
  if (!mnu.open || !mnu.swipe || mnu.swipe.id !== e.pointerId) return;
  const r = cvs.getBoundingClientRect(), dx = (e.clientX - mnu.swipe.x) * cvs.width / r.width / US;
  const q = mnu.swipe.q;
  mnu.swipe = null;
  const n = menuPages().length;
  if (dx < -24) { if (mnu.page < n - 1) { mnu.page++; beep(900); } }
  else if (dx > 24) { if (mnu.page > 0) { mnu.page--; beep(700); } }
  else howToTap(q);
}, true);
