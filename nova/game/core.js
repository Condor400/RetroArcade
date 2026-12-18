"use strict";
/* NOVA: core
   Short names for the config, content tables, ship stats S(), high scores,
   run statistics and achievements. */

// ---------- short names for config sections ----------
const PLR = CFG.player, CTL = CFG.controls, ECO = CFG.economy;
const ENEMIES = ENEMY_DATA.enemies, RAID = LEVELS.raiders, BOSS = ENEMY_DATA.boss, COMET = ENEMY_DATA.comets, FLIT = ENEMY_DATA.flitters, ORB = ENEMY_DATA.orbiters;
const MET = LEVELS.meteors;
const INVULN_TIME = PLR.invulnSecs;
const START_LIVES = PLR.startLives, MAX_LIVES = PLR.maxLives, EXTRA_LIFE_EVERY = PLR.extraLifeEvery;
// touch "thumb stick" (anchored where the finger lands, in logical px)
const STICK_DEAD = CTL.stickDead, STICK_THRUST = CTL.stickThrust, STICK_FULL = CTL.stickFull, STICK_MAX = CTL.stickMax;
const SENS = CTL.sensitivity;               // stick drag scale (shared/touch.js): same thumb travel on every device

// meteors (size index: 0 big, 1 medium, 2 small, 3 XL; XL is last so older saves still load)
const ROCK_SIZES = MET.sizes, ROCK_POINTS = MET.points, ROCK_SPEED = MET.speed, ROCK_NAMES = MET.names;
const SMALL = 2, XL = 3;
const rockKid = size => size === XL ? 0 : size + 1;          // what a meteor splits into (XL: two bigs)
const rockTier = size => size === XL ? -1 : size;            // 0 big ... 2 small, XL -1 (bigger blast)
const IRON_WAVE = MET.ironFromWave, IRON_HP = MET.ironHp, IRON_MULT = MET.ironMult;
const MINE_LIFE = 9, MINE_ARM = 0.5, MINE_POINTS = 50;      // old mines: nothing lays them any more (kept for old saves)
const MAX_ORBITERS = ORB.max;
const SLIDE_SECS = CFG.achievementGoals.slideSecs, SLIDE_COUNT = CFG.achievementGoals.slideCount;
const NOVA_ACH = CFG.achievementGoals.novaPieces;



// ---------- content tables ----------
const SHIPS = CFG.ships;
const BOONS = CFG.boons, BOON = Object.fromEntries(BOONS.map(b => [b.id, b]));
const CHARM = Object.fromEntries(CFG.charms.map(c => [c.id, c]));
const WEAPONS = CFG.weapons, LOOKS = CFG.looks;
const ABILITIES = CFG.abilities;
// check the config once: unknown ids are reported in the console and ignored
for (const h of SHIPS) {
  for (const id of Object.keys(h.boons || {})) if (!BOON[id]) warnOnce("ship " + h.name + " has unknown boon '" + id + "'");
  if (h.weapon && !WEAPONS[h.weapon]) warnOnce("ship " + h.name + " has unknown weapon '" + h.weapon + "'");
}

const SHIP_IDS = SHIPS.map(h => h.id);
const shipOwned = id => id === SHIPS[0].id || (SHIP_IDS.includes(id) && typeof prShop !== "undefined" && !!prShop && prShop.own.includes(id));
// the ship you fly: this run's pick, or the Hangar's pick between games
function hullNow() {
  const id = state !== "title" && typeof prRun !== "undefined" && prRun && prRun.s2 ? prRun.s2 : typeof prShop !== "undefined" && prShop ? prShop.s2 : "";
  return SHIPS.find(h => h.id === id) || SHIPS[0];
}

// ---------- SHIP STATS ----------
// A ship's stats = CFG.stats base values, modified by (in this order):
//   its boons (and boon cards picked this run, if enabled), its own mods,
//   Armory upgrades, equipped charms, and the weapon RANK earned in play.
// Every modifier is { stat: { add, pct, mul } } per level:
//   final = (base + sum add) x (1 + sum pct) x product mul, clamped and rounded.
const STAT_DEFS = CFG.stats, STAT_IDS = Object.keys(STAT_DEFS);
function addMods(acc, mods, n, where) {
  if (!mods || !n) return;
  for (const id in mods) {
    const m = mods[id], a = acc[id];
    if (!a) { warnOnce("unknown stat '" + id + "' in " + where); continue; }
    if (m.add) a.add += m.add * n;
    if (m.pct) a.pct += m.pct * n;
    if (m.mul) a.mul *= Math.pow(m.mul, n);
  }
}
// o: { ship, runBoons: {id: lv}, upgrades: {id: rank}, charms: [ids], mastery: lv, buffs }
// Armory upgrades and mastery perks go into their own pile first: the ship's growth
// (ships[].growth) scales the growth stats in it, capped by CFG.growth.cap.
const GROWTH = CFG.growth || { stats: [], cap: {} }, GROW_STAT = new Set(GROWTH.stats);
function computeStats(o) {
  const acc = {}, grow = {};
  for (const id of STAT_IDS) { acc[id] = { add: 0, pct: 0, mul: 1 }; grow[id] = { add: 0, pct: 0, mul: 1 }; }
  const ship = o.ship || SHIPS[0];
  for (const [id, lv] of Object.entries(ship.boons || {})) if (BOON[id]) addMods(acc, BOON[id].mods, Math.min(lv, BOON[id].max || lv), "boon " + id);
  for (const [id, lv] of Object.entries(o.runBoons || {})) if (BOON[id]) addMods(acc, BOON[id].mods, lv, "boon " + id);
  addMods(acc, ship.mods, 1, "ship " + ship.name);
  if (o.mastery > 1) masteryMods(grow, o.mastery);                // ship mastery perks (game/pilot.js)
  if (o.buffs) depotMods(acc, o.buffs);                           // Supply Depot items bought this run (game/depot.js)
  for (const t of CFG.upgrades) {
    const r = (o.upgrades && o.upgrades[t.id]) | 0;
    addMods(grow, t.mods, r, "upgrade " + t.id);
    if (t.atRank) for (const k in t.atRank) if (r >= +k) addMods(grow, t.atRank[k], 1, "upgrade " + t.id);
  }
  const g = ship.growth || 1;
  for (const id of STAT_IDS) {
    const a = acc[id], u = grow[id];
    if (GROW_STAT.has(id)) {
      let p = u.pct * g; const cap = GROWTH.cap && GROWTH.cap[id];
      if (cap != null) p = cap < 0 ? Math.max(cap, p) : Math.min(cap, p);
      a.add += u.add * g; a.pct += p;
    } else { a.add += u.add; a.pct += u.pct; }
    a.mul *= u.mul;
  }
  for (const id of o.charms || []) if (CHARM[id]) addMods(acc, CHARM[id].mods, 1, "charm " + id);
  const out = {};
  for (const id of STAT_IDS) {
    const d = STAT_DEFS[id], a = acc[id];
    let v = (d.base + a.add) * (1 + a.pct) * a.mul;
    if (d.min != null) v = Math.max(d.min, v);
    if (d.max != null) v = Math.min(d.max, v);
    if (d.round === "floor") v = Math.floor(v + 1e-9); else if (d.round === "round") v = Math.round(v);
    out[id] = v;
  }
  return out;
}
// FLIGHT+GUN rating for the Hangar: the average of CFG.growth.rating stats against a
// plain base ship with a Blaster (= 100). "gap" and "range" are the gun's real fire gap and reach.
function shipRating(st, ship) {
  const w = WEAPONS[ship.weapon] || WEAPONS.blaster, b = WEAPONS.blaster, B = id => STAT_DEFS[id].base;
  const val = { gap: st.fireGap * w.gapMul, range: st.shotSpeed * w.speedMul * st.shotLife * w.lifeMul };
  const base = { gap: B("fireGap") * b.gapMul, range: B("shotSpeed") * b.speedMul * B("shotLife") * b.lifeMul };
  const keys = GROWTH.rating || [];
  let sum = 0;
  for (const [k, dir] of keys) {
    const v = k in val ? val[k] : st[k], v0 = k in base ? base[k] : B(k);
    sum += dir < 0 ? v0 / v : v / v0;
  }
  return keys.length ? Math.round(100 * sum / keys.length) : 100;
}
// every Armory track at its top rank, for the Hangar's MAX rating
const fullArmory = () => Object.fromEntries(CFG.upgrades.map(t => [t.id, t.max | 0]));
function shipRatings(ship) {
  return { start: shipRating(computeStats({ ship }), ship),
    now: shipRating(computeStats({ ship, upgrades: prShop.r, mastery: masteryLv(ship.id) }), ship),
    max: shipRating(computeStats({ ship, upgrades: fullArmory(), mastery: masteryMax() }), ship) };
}
// the stats of the ship you fly right now, worked out once a frame (statsDirty() forces it sooner)
let statCache = null, statFrame = -1, frameNo = 0;
function S() {
  if (statCache && statFrame === frameNo) return statCache;
  statFrame = frameNo;
  return statCache = computeStats({ ship: hullNow(), runBoons: ECO.levelUpBoonCards ? prRun.boons : null,
    upgrades: prShop.r, charms: prRun.charms, mastery: masteryLv(hullNow().id), buffs: state === "title" ? null : runBuffs });
}
const statsDirty = () => { statFrame = -1; };
// boon level: the ship's own plus this run's cards
const bl = id => ((hullNow().boons || {})[id] | 0) + (ECO.levelUpBoonCards ? (prRun.boons[id] | 0) : 0);
// for balancing: every ship's final stats with your current Armory (in the browser console: novaShipStats())
window.novaShipStats = (opts = {}) => {
  const rows = {};
  for (const h of SHIPS) {
    const st = rows[h.name] = computeStats({ ship: h, upgrades: opts.upgrades || (prShop && prShop.r), charms: opts.charms || [], mastery: opts.mastery || masteryLv(h.id) });
    const r = shipRatings(h); Object.assign(st, { growth: h.growth || 1, rating: shipRating(st, h), ratingStart: r.start, ratingMax: r.max });
  }
  try { console.table(rows); } catch (e) {}
  return rows;
};


// ---------- high scores ----------
function loadScores() {
  try {
    const a = JSON.parse(localStorage.getItem(SCORE_KEY) || "[]");
    return Array.isArray(a) ? a.filter(n => typeof n === "number").slice(0, 5) : [];
  } catch (e) { return []; }
}
function saveScore(s) {
  scores.push(s);
  scores.sort((a, b) => b - a);
  scores = scores.slice(0, 5);
  try { localStorage.setItem(SCORE_KEY, JSON.stringify(scores)); } catch (e) {}
}

let playStart = Date.now();                 // local run timing only

// ---------- run stats (for balancing) ----------
// Local run statistics. The game reports what happens in a run:
// statKill(type) for each enemy defeated, statHit(cause) when a life is lost,
// statWave(n) when wave (level, floor) n starts, statPick(kind, name) for
// boons and cards, statPower(name) for power-ups and abilities used, and
// statCoins(n) for currency earned. Games can add their own numbers too:
// statAdd(name, n) adds to a named count (e.g. "mushrooms destroyed") and
// statSample(name, v) records one value per wave start (e.g. the mushrooms
// on the field), which the save editor averages. At game over statsEnd() keeps the full
// record on this device in arcade.<game-id>.runs and returns a short local summary.
//
// NOVA's balancing record (v 2) adds, per run: the loadout as ids (m), score by
// source (ss), elites by affix (el), each boss fight (bs), each ability button's
// uses / fizzles / kills wasted while full (ab), main-gun shots fired and landed
// (sf, sh), gems dropped and expired (gd, gx), sector picks with the gates offered
// (pt), depot buys with their gem cost (dp), Supply Depot stops (dvis), fuel as
// [tank burned in secs of full throttle, secs flown dry, times run dry] (fu), XP, how the run ended (end: dead/quit),
// dev cheats used (dv) and a fingerprint of the balance data (m.ver).
// hits: one row per ship destroyed (it exploded: a respawn, or game over if it was the last one;
// shields and Last Light saves are not in it). xl: extra ships from score that were added,
// xw: ones earned while already at the MAX_LIVES cap (wasted; from b4 score gives none).
// Wave rows (waves) are [wave, secs, kills, lives lost, cleared 1/0, score at the end, lives left, area, heat,
// orbiter kills, orbiters lost, shields broken, Last Lights].
// v 3 adds the defence counters ev = [orbiter kills, orbiters lost, shields broken, Last Lights]
// (orbiter kills: by their shots or by ramming something as they block it), with orbiter
// kills by type (okt), orbiters lost by what hit them (olt: meteor/shot/flitter) and shields
// broken by where the shield came from (sbs: ship/plate/orbiter). Boss rows carry the same four.
// b40: gm = gems [earned into the purse, spent from the purse, banked into the vault (after haul
// and Vault Interest), lost at game over/quit]; c = gems banked (it held Nova Shards before b40).
// b41: cr = salvage crates picked up [source, shipId, partId, 0 lost / 1 kept / 2 scrap].
// Every run also adds to lifetime totals in arcade.<game-id>.life (statLife), which
// outlive the run list. Both ride along in the PROFILE backup (every arcade.<id>.* key).
const RUNS_KEY = "arcade." + GAME_ID + ".runs";
const LIFE_KEY = "arcade." + GAME_ID + ".life";
const RUNS_KEEP = 400;              // runs kept on this device (fewer if the device runs out of room)
const STAT_V = 3;
const STAT_EV = 4;                  // ev counters: orbiter kills, orbiters lost, shields broken, Last Lights
const MULTI_SECS = 0.5;             // kills this close together count as one multi-kill
let runSt = null, runSummary = null, runEndT = 0;
let statBy = "";                   // who is making the kills right now ("orb": an orbiter), set by collide()
// a short fingerprint of the balance data, so runs can be grouped by game version ("b2-xxxx")
let statVerCache = "";
function statVer() {
  if (statVerCache) return statVerCache;
  let h = 0x811c9dc5;
  try {
    const s = JSON.stringify([NOVA_CONFIG, ENEMY_DATA, LEVELS, AREAS, PILOT]);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  } catch (e) {}
  return statVerCache = "b" + (CFG.balance || 1) + "-" + (h >>> 0).toString(36);   // CFG.balance: the balance pass
}
// fill in anything an older (or resumed) record is missing
function statNorm(r) {
  const d = { w: 0, d: 0, ws: 0, wk: 0, wh: 0, wt: [], k: 0, kt: {}, mk: 0, mc: 0, mt: -9, sk: 0, sc: 0, hits: [], dc: {}, p: [], pu: {}, c: 0, gm: [0, 0, 0, 0], x: {}, xs: {}, lo: [],
    m: {}, ss: {}, el: {}, bs: [], bo: null, ab: [[0, 0, 0], [0, 0, 0]], sf: 0, sh: 0, gd: 0, gx: 0, pt: [], dp: [], dv: {}, xl: 0, xw: 0, dvis: 0, fu: [0, 0, 0],
    ev: [0, 0, 0, 0], we: [0, 0, 0, 0], okt: {}, olt: {}, sbs: {} };
  for (const k in d) if (r[k] == null) r[k] = d[k];
  r.v = STAT_V;
  return r;
}
function statsStart(wave, loadout, meta) {
  runSt = statNorm({ t: Date.now(), r0: wave || 1, r: wave || 1,
    lo: Array.isArray(loadout) ? loadout.filter(Boolean).map(String).slice(0, 40) : [],
    m: Object.assign({ ver: statVer() }, meta || {}), wa: statArea() });
  runSummary = null;
}
function statTick(dt) { if (runSt && dt > 0 && dt < 1) runSt.d += dt; }
function statKill(type, n = 1) {
  if (!runSt || !(n > 0)) return;
  type = String(type || "enemy").toLowerCase();
  runSt.k += n; runSt.wk += n; runSt.kt[type] = (runSt.kt[type] || 0) + n;
  runSt.sc += n; if (runSt.sc > runSt.sk) runSt.sk = runSt.sc;              // streak: kills without getting hit
  runSt.mc = runSt.d - runSt.mt <= MULTI_SECS ? runSt.mc + n : n;          // multi-kill: kills close together
  runSt.mt = runSt.d; if (runSt.mc > runSt.mk) runSt.mk = runSt.mc;
  if (statBy === "orb") { runSt.ev[0] += n; runSt.okt[type] = (runSt.okt[type] || 0) + n; }
}
// defence events (see ev above)
function statOrbLost(cause) { if (runSt) { runSt.ev[1]++; cause = String(cause || "?").toLowerCase(); runSt.olt[cause] = (runSt.olt[cause] || 0) + 1; } }
function statShieldBroken(src) { if (runSt) { runSt.ev[2]++; src = String(src || "ship").toLowerCase(); runSt.sbs[src] = (runSt.sbs[src] || 0) + 1; } }
function statLastLight() { if (runSt) runSt.ev[3]++; }
const statEvSince = (r, from) => r.ev.map((v, i) => v - ((from || [])[i] | 0));
function statHit(cause) {
  if (!runSt) return;
  cause = String(cause || "unknown").toLowerCase();
  runSt.dc[cause] = (runSt.dc[cause] || 0) + 1; runSt.wh++; runSt.sc = 0;
  if (runSt.bo) runSt.bo.h++;
  if (runSt.hits.length < 99) runSt.hits.push([cause, runSt.r, Math.round(runSt.d)]);
}
// a wave row: [wave, secs, kills, lives lost, cleared, score, lives left, area, heat]
function statArea() {                // [area, heat] of the sector being flown
  try { return [area ? area.id : "", (areaHeat || []).map(h => h.id).join("+")]; } catch (e) { return ["", ""]; }
}
function statWaveRow(r, cleared) {
  const a = r.wa || ["", ""];
  return [r.r, Math.round(r.d - r.ws), r.wk, r.wh, cleared ? 1 : 0, score | 0, lives | 0, a[0], a[1], ...statEvSince(r, r.we)];
}
function statWave(n) {                // wave n starts: the one before it was cleared
  if (!runSt || !(n > runSt.r)) return;
  if (runSt.wt.length < 400) runSt.wt.push(statWaveRow(runSt, true));
  runSt.w += n - runSt.r; runSt.r = n; runSt.ws = runSt.d; runSt.wk = 0; runSt.wh = 0; runSt.wa = statArea(); runSt.we = runSt.ev.slice();
}
function statPick(kind, name) { if (runSt && runSt.p.length < 200) runSt.p.push([String(kind), String(name).toUpperCase(), runSt.r]); }
function statPower(name) { if (runSt) { name = String(name).toLowerCase(); runSt.pu[name] = (runSt.pu[name] || 0) + 1; } }
function statAdd(name, n = 1) { if (runSt && n > 0) { runSt.x = runSt.x || {}; name = String(name).toLowerCase(); runSt.x[name] = (runSt.x[name] || 0) + n; } }
function statSample(name, v) {        // call once per wave start, in wave order
  if (!runSt || !Number.isFinite(v)) return;
  runSt.xs = runSt.xs || {}; name = String(name).toLowerCase();
  const a = runSt.xs[name] || (runSt.xs[name] = []);
  if (a.length < 80) a.push(Math.round(v));
}
function statCoins(n) { if (runSt && n > 0) runSt.c += n; }
// NOVA's own counters (see the note above)
function statScore(src, n) { if (runSt && n) runSt.ss[src] = (runSt.ss[src] || 0) + n; }
function statElite(affix) { if (runSt) runSt.el[affix] = (runSt.el[affix] || 0) + 1; }
function statBossStart(kind, hp) {
  if (!runSt) return;
  if (runSt.bo) statBossEnd(false);
  runSt.bo = { k: kind, w: runSt.r, t: runSt.d, h: 0, hp: hp | 0, e: runSt.ev.slice() };
}
// a boss fight row: [kind, wave, secs, lives lost, killed 1/0, hp, orbiter kills, orbiters lost, shields broken, Last Lights]
function statBossEnd(killed, r = runSt) {
  if (!r || !r.bo) return;
  const b = r.bo; r.bo = null;
  if (r.bs.length < 120) r.bs.push([b.k, b.w, Math.round(r.d - b.t), b.h, killed ? 1 : 0, b.hp, ...statEvSince(r, b.e || r.ev)]);
}
function statAbility(i, what, n = 1) {   // what: 0 used, 1 fizzled (no target), 2 charge wasted (kill weight while the button was full)
  if (!runSt || !runSt.ab[i]) return;
  runSt.ab[i][what] += n;
}
// an extra ship from score: xl counts ships really added, xw ones lost to the MAX_LIVES cap
function statLifeUp(added) { if (runSt) { if (added) runSt.xl++; else runSt.xw++; } }
function statShot(n) { if (runSt) runSt.sf += n; }
function statShotHit(n) { if (runSt) runSt.sh += n; }
function statGems(drop, expired) { if (runSt) { runSt.gd += drop | 0; runSt.gx += expired | 0; } }
function statPath(g, offered, side) {
  if (!runSt || runSt.pt.length >= 200) return;
  const one = x => [x.area.id, x.heat.map(h => h.id).join("+")];
  runSt.pt.push([runSt.r, ...one(g), side || "", (offered || []).map(o => one(o).join(":"))]);
}
function statDepotVisit() { if (runSt) runSt.dvis++; }
// fuel: burned (secs of full throttle), secs flown with a dry tank, and whether the tank just ran dry
function statFuel(burn, drySecs, ranDry) { if (runSt) { runSt.fu[0] += burn; runSt.fu[1] += drySecs; if (ranDry) runSt.fu[2]++; } }
function statDepot(id, cost) { if (runSt && runSt.dp.length < 200) runSt.dp.push([id, cost | 0, runSt.r]); }
function statFlag(name) { if (runSt) runSt.dv[name] = 1; }
// keep the run list, dropping the oldest runs if the device runs out of room
function statSaveRuns(a) {
  let n = Math.min(a.length, RUNS_KEEP);
  while (n > 0) {
    try { localStorage.setItem(RUNS_KEY, JSON.stringify(a.slice(0, n))); return n; } catch (e) { n = Math.floor(n * 0.8); }
  }
  return 0;
}
// game over (end "dead") or RETURN TO TITLE mid-run (end "quit"): keep the full run record on this device
function statsEnd(finalScore, end) {
  if (!runSt) return runSummary;
  const r = runSt; runSt = null; runEndT = Date.now();
  statNorm(r);
  statBossEnd(false, r);                                                   // a fight still going when the run ended
  r.wt.push(statWaveRow(r, false));                                            // the wave the run ended on (not cleared)
  let xp = 0, rk = 0;
  try { xp = Math.round(prRun.xp); rk = prRank(); } catch (e) {}
  const rec = { v: STAT_V, t: r.t, te: runEndT, end: end || "dead", s: finalScore | 0, secs: Math.round(r.d), r0: r.r0, r: r.r, w: r.w, k: r.k, kt: r.kt, mk: r.mk, sk: r.sk,
    dc: r.dc, hits: r.hits, waves: r.wt, p: r.p, pu: r.pu, c: r.c, lo: r.lo, x: r.x || {}, xs: r.xs || {},
    m: r.m, ss: r.ss, el: r.el, bs: r.bs, ab: r.ab, sf: r.sf, sh: r.sh, gd: r.gd, gx: r.gx, pt: r.pt, dp: r.dp, dv: r.dv, xl: r.xl, xw: r.xw, xp, rk1: rk,
    dvis: r.dvis | 0, fu: [Math.round(r.fu[0] * 10) / 10, Math.round(r.fu[1] * 10) / 10, r.fu[2] | 0],
    ev: r.ev.slice(0, STAT_EV), okt: r.okt, olt: r.olt, sbs: r.sbs, gm: (r.gm || [0, 0, 0, 0]).slice(0, 4), cr: (r.cr || []).slice(0, 60) };
  try {
    let a = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]");
    if (!Array.isArray(a)) a = [];
    a.unshift(rec);
    statSaveRuns(a);
  } catch (e) {}
  statLife(rec);
  runSummary = { w: r.w, r: r.r, r0: r.r0, d: Math.round(r.d), k: r.k, kt: r.kt, mk: r.mk, sk: r.sk, dc: r.dc, pu: r.pu, c: r.c,
    wt: r.wt.map(x => x[1]).slice(0, 80), p: r.p.slice(0, 40), lo: r.lo, x: r.x || {}, xs: r.xs || {} };
  return runSummary;
}
// ---------- lifetime totals (arcade.<id>.life) ----------
function statLifeLoad() {
  let L = null;
  try { L = JSON.parse(localStorage.getItem(LIFE_KEY) || "null"); } catch (e) {}
  if (!L || typeof L !== "object" || Array.isArray(L)) L = {};
  const d = { v: 1, since: 0, runs: 0, quits: 0, devRuns: 0, secs: 0, score: 0, waves: 0, kills: 0, kt: {}, el: {}, dc: {}, pu: {}, ss: {},
    reach: 0, sf: 0, sh: 0, gd: 0, gx: 0, shards: 0, gm: [0, 0, 0, 0], xp: 0, xl: 0, xw: 0, medals: {}, ships: {}, abil: {}, boss: {}, area: {}, heat: {}, depot: {}, ver: {}, depotVisits: 0, fuelBurn: 0, fuelDrySecs: 0, fuelDry: 0,
    orbKills: 0, orbLost: 0, shields: 0, lastLight: 0, orbKt: {}, orbLostBy: {}, shieldBy: {} };
  for (const k in d) if (L[k] == null) L[k] = d[k];
  return L;
}
function statLife(rec) {
  const L = statLifeLoad(), add = (o, k, n) => { if (n) o[k] = (o[k] || 0) + n; }, addAll = (o, src) => { for (const k in src || {}) add(o, k, src[k]); };
  if (!L.since) L.since = rec.t;
  L.runs++;
  if (rec.end === "quit") L.quits++;
  if (Object.keys(rec.dv || {}).length) L.devRuns++;     // still counted below: filter dev runs from the run list if needed
  L.secs += rec.secs; L.score += rec.s; L.waves += rec.w; L.reach += rec.r; L.kills += rec.k; L.xp += rec.xp | 0; L.shards += rec.c; L.xl += rec.xl | 0; L.xw = (L.xw | 0) + (rec.xw | 0);
  L.sf += rec.sf; L.sh += rec.sh; L.gd += rec.gd; L.gx += rec.gx;
  if (rec.gm) { if (!Array.isArray(L.gm)) L.gm = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) L.gm[i] += rec.gm[i] | 0; }
  L.depotVisits += rec.dvis | 0;
  if (rec.fu) { L.fuelBurn = Math.round((L.fuelBurn + rec.fu[0]) * 10) / 10; L.fuelDrySecs = Math.round((L.fuelDrySecs + rec.fu[1]) * 10) / 10; L.fuelDry += rec.fu[2] | 0; }
  const ev = rec.ev || [0, 0, 0, 0];
  L.orbKills += ev[0] | 0; L.orbLost += ev[1] | 0; L.shields += ev[2] | 0; L.lastLight += ev[3] | 0;
  addAll(L.orbKt, rec.okt); addAll(L.orbLostBy, rec.olt); addAll(L.shieldBy, rec.sbs);
  addAll(L.kt, rec.kt); addAll(L.el, rec.el); addAll(L.dc, rec.dc); addAll(L.pu, rec.pu); addAll(L.ss, rec.ss);
  for (const k in rec.x || {}) if (k.indexOf("medal ") === 0) add(L.medals, k.slice(6), rec.x[k]);
  add(L.ver, rec.m.ver || "?", 1);
  const ship = rec.m.ship || "?", S0 = L.ships[ship] || (L.ships[ship] = { runs: 0, secs: 0, best: 0, bestS: 0, waveSum: 0, scoreSum: 0, deaths: 0, kills: 0 });
  for (const k of ["orbKills", "orbLost", "shields", "lastLight"]) if (S0[k] == null) S0[k] = 0;
  S0.orbKills += ev[0] | 0; S0.orbLost += ev[1] | 0; S0.shields += ev[2] | 0; S0.lastLight += ev[3] | 0;
  S0.runs++; S0.secs += rec.secs; S0.waveSum += rec.r; S0.scoreSum += rec.s; S0.kills += rec.k;
  S0.best = Math.max(S0.best, rec.r); S0.bestS = Math.max(S0.bestS, rec.s);
  for (const k in rec.dc) S0.deaths += rec.dc[k];
  (rec.m.ab || []).forEach((id, i) => {
    if (!id) return;
    const A = L.abil[id] || (L.abil[id] = { runs: 0, uses: 0, fizz: 0, waste: 0 }), a = rec.ab[i] || [0, 0, 0];
    A.runs++; A.uses += a[0]; A.fizz += a[1]; A.waste += a[2];
  });
  for (const [k, , secs, h, killed, , ok, ol, sb, ll] of rec.bs) {
    const B = L.boss[k] || (L.boss[k] = { fights: 0, killed: 0, secs: 0, livesLost: 0 });
    for (const f of ["orbKills", "orbLost", "shields", "lastLight"]) if (B[f] == null) B[f] = 0;
    B.fights++; B.killed += killed; B.secs += secs; B.livesLost += h;
    B.orbKills += ok | 0; B.orbLost += ol | 0; B.shields += sb | 0; B.lastLight += ll | 0;
  }
  for (const w of rec.waves) { add(L.area, w[7] || "?", 1); if (w[8]) for (const h of String(w[8]).split("+")) add(L.heat, h, 1); }
  for (const [id, cost] of rec.dp) { const D = L.depot[id] || (L.depot[id] = { n: 0, gems: 0 }); D.n++; D.gems += cost; }
  try { localStorage.setItem(LIFE_KEY, JSON.stringify(L)); } catch (e) {}
}
// ==== end of local run statistics ====

// ---------- achievements ----------
// The same block is in every game; only ACHIEVEMENTS changes. Unlocks are kept in
// arcade.<game-id>.unlocks. Everything earned in a game rides along with its score
// stored locally alongside this game's score and play time
// Unlocks are stored locally. Badges come from the score alone.
const ACHIEVEMENTS = CFG.achievements;
const UNLOCK_KEY = "arcade." + GAME_ID + ".unlocks";
const ACH_TOAST_SECS = 2.8;
let unlocked = {}, earnedThisGame = [], achStat = {}, achToasts = [];
try {
  const u = JSON.parse(localStorage.getItem(UNLOCK_KEY) || "{}");
  if (u && typeof u === "object" && !Array.isArray(u)) unlocked = u;
} catch (e) {}
function resetAchievements() { earnedThisGame = []; achStat = {}; }
function unlock(id) {
  if (state === "title") return;                  // attract mode earns nothing
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (!a) return;
  if (!earnedThisGame.includes(id)) earnedThisGame.push(id);
  if (unlocked[id]) return;
  unlocked[id] = Date.now();
  try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(unlocked)); } catch (e) {}
  achToasts.push({ name: a.name, t: 0 });
  achJingle();
}
// count something this game; unlock id once the count reaches goal
function achCount(k, goal, id, n = 1) { achStat[k] = (achStat[k] || 0) + n; if (achStat[k] >= goal) unlock(id); }
function checkBadges(s) { for (const a of ACHIEVEMENTS) if (a.score && s >= a.score) unlock(a.id); }
function achJingle() { try { playSound("achievement"); } catch (e) {} }
function updateAchToasts(dt) {
  if (!achToasts.length) return;
  achToasts[0].t += dt;
  if (achToasts[0].t > ACH_TOAST_SECS) achToasts.shift();
}
const ACH_STAR = ["..#..", ".###.", "#####", ".###.", ".#.#."];
function drawAchToast() {
  const a = achToasts[0];
  if (!a) return;
  const slide = Math.min(1, a.t * 6, (ACH_TOAST_SECS - a.t) * 6);
  const label = "ACHIEVEMENT!";
  const w = Math.max(label.length, a.name.length) * 4 + 22, h = 17;
  const x = Math.round((FW - w) / 2), y = Math.round(9 - (1 - slide) * (h + 10));
  ctx.fillStyle = "#000000"; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#62eaff";
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  const glint = Math.floor(a.t * 8) % 2 ? "#ffffff" : "#62eaff";
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (ACH_STAR[r][c] === "#") {
    ctx.fillStyle = glint; ctx.fillRect(x + 5 + c, y + 6 + r, 1, 1);
  }
  text(label, x + 14, y + 3, "#62eaff");
  text(a.name, x + 14, y + 10, "#ffffff");
}
