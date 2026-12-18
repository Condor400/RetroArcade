"use strict";
/* NOVA: enemies
   Meteors, raiders, the Harrow boss, comets and Flitters. */

// ---------- meteors ----------
function makeRock(size, x, y, dirHint, iron) {
  const [lo, hi2] = ROCK_SPEED[size];
  const a = dirHint != null ? dirHint + rnd(-0.9, 0.9) : Math.random() * Math.PI * 2;
  const v = rnd(lo, hi2) * SEC().rockSpeed;          // SWIFT ROCKS heat (data/areas.js)
  return { size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, seed: (Math.random() * 6) | 0,
    spin: rnd(0, SPIN_FRAMES), spinV: rnd(-6, 6) * (rockTier(size) + 1.5) * 0.6, nv: nova ? nova.id : 0,
    iron: !!iron, hp: iron ? IRON_HP[size] : 1, flash: 0 };
}
const bigRocks = w => Math.min(MET.start + Math.floor((w - 1) / MET.growEvery), MET.max);
const xlRocks = w => (w < MET.xlFromWave ? 0 : Math.min(1 + Math.floor((w - MET.xlFromWave) / MET.xlEvery), MET.xlMax)) + SEC().xl;
// a bigger screen (iPad) has a much bigger field at the same pixel size: more of everything, same crowding
const FIELD_REF = 272 * 516;                   // a big phone's field (logical px): phones play at 1
const fieldK = () => clamp(FW * PH / FIELD_REF, 1, 4);
// how much more of everything a bigger field gets: grows with the square root of the area, so an iPad
// (about 2.7x a phone's field) gets about 1.6x the meteors and raiders and waves stay short (Connor 2026-12-08)
const crowdK = () => Math.sqrt(fieldK());
const ironRocks = w => w < IRON_WAVE ? 0 : Math.min(bigRocks(w) - 1, 1 + Math.floor((w - IRON_WAVE) / 2));
// iron meteors are drawn one shade darker (still orange); a struck one flashes the normal shades
const ironPals = new Map();
function ironPal(p) {
  let q = ironPals.get(p.id);
  if (!q) { q = { id: p.id + "i", rock: p.rockLo, rockHi: p.rock, rockLo: p.crater, crater: "#160800" }; ironPals.set(p.id, q); }
  return q;
}
// a hit that only dents an iron meteor: returns true if it is still in one piece
function chipRock(i) {
  const r = rocks[i];
  if (r.hp <= 1) return false;
  r.hp--; r.flash = 0.12;
  explode(r.x, r.y, "#ffffff", 4, 30);
  sfx.chip();
  return true;
}
const flitFlocks = w => { const f = FLIT.flocks.find(([from]) => w >= from); return f ? f[1] + Math.floor(crowdK() - 1) : 0; };
// one meteor along the edges, away from the ship
function edgeRock(size, iron) {
  let x, y, tries = 0;
  do {
    if (Math.random() < 0.5) { x = Math.random() < 0.5 ? rnd(0, 20) : rnd(FW - 20, FW); y = rnd(0, PH); }
    else { y = Math.random() < 0.5 ? rnd(0, 20) : rnd(PH - 20, PH); x = rnd(0, FW); }
  } while (ship && wdist(x, y, ship.x, ship.y) < 70 && tries++ < 30);
  rocks.push(makeRock(size, wrapX(x), wrapY(y), null, iron));
}
const rockTarget = () => Math.round(bigRocks(wave) * crowdK() * SEC().rocks);   // the area and heat scale the field
const bigsOnField = () => rocks.filter(r => r.size === 0 || r.size === XL).length;
const waveRaiders = w => isBossWave(w) ? 0 : Math.min(Math.round((RAID.perWave + RAID.perWaveStep * (w - 1)) * crowdK() * SEC().raiders), Math.round(RAID.perWaveMax * SEC().raiders));
// a new wave: the meteors left over stay, and the field is topped up with big ones
function spawnWave(fresh) {
  if (fresh !== false) rocks = [];               // a new game (or the title screen) starts with a fresh field
  const n = rockTarget(), nIron = Math.round(ironRocks(wave) * crowdK());
  const nXL = Math.min(Math.round(xlRocks(wave) * crowdK()), n - nIron);   // a few come as XL
  for (let i = bigsOnField(); i < n; i++) edgeRock(i >= n - nXL ? XL : 0, i < nIron && i < n - nXL);
  raidersLeft = waveRaiders(wave); stackT = 0; rockTimer = MET.refill; formWave = rollFormationWave();
  enemyTimer = Math.min(enemyDelay(), 1.5); planComet(); guardUp = S().shield > 0 && state !== "title" && !SEC().noShield; guardSrc = "ship";
  if (depotPlate && state !== "title") { guardUp = true; guardSrc = "plate"; depotPlate = false; }   // a BARRIER PLATE from a Supply Depot
  boss = null; bossT = state !== "title" && isBossWave(wave) ? BOSS.enterDelay : 0;   // the Harrow comes in every 5th wave
  flitQ = state === "title" ? 0 : flitFlocks(wave) + SEC().flitters; flitTimer = rnd(FLIT.gap[0], FLIT.gap[1]);
  bannerText = "WAVE " + wave; bannerText2 = raidersLeft ? (formWave ? "FORMATIONS! " : "") + "DOWN " + raidersLeft + " RAIDERS" : ""; bannerTimer = 1.6;
  startEvent();                                    // b38: the sector's event, if its gate carried one (game/events.js)
}
// keep some meteors around: a big one drifts in now and then while the field is thin
function updateRockField(dt) {
  if (state !== "play" || clearing) return;
  rockTimer -= dt;
  if (rockTimer > 0) return;
  rockTimer = MET.refill;
  if (bigsOnField() < Math.ceil(rockTarget() / 2) && rocks.length < rockTarget() * 7) edgeRock(wave >= MET.xlFromWave && Math.random() < 0.25 ? XL : 0, wave >= IRON_WAVE && Math.random() < 0.3);
}
// break meteor i into its two pieces (or crumble a small one); returns the new pieces
function breakRock(i, hitVX, hitVY) {
  const r = rocks[i];
  rocks.splice(i, 1);
  const p = pal(), kids = [];
  const t = rockTier(r.size);
  explode(r.x, r.y, p.rock, 8 + (2 - t) * 6, 30 + Math.max(t, 0) * 15);
  explode(r.x, r.y, p.rockHi, 4 + (2 - t) * 3, 20 + Math.max(t, 0) * 10);
  if (t <= 0) sfx.big(); else if (t === 1) sfx.mid(); else sfx.small();
  if (r.size !== SMALL) {
    const dir = Math.atan2(r.vy + (hitVY || 0) * 0.08, r.vx + (hitVX || 0) * 0.08);
    for (let k = 0; k < 2; k++) { const c = makeRock(rockKid(r.size), r.x, r.y, dir + (k ? 0.8 : -0.8), r.iron); rocks.push(c); kids.push(c); }
  } else if (Math.random() < gemChance() * SEC().gems * breakGemMul) {
    gems.push({ x: r.x, y: r.y, vx: r.vx * 0.3, vy: r.vy * 0.3, life: gemLife() });
  }
  return kids;
}
// a big or XL meteor bursts straight into small pieces (a comet hit it): no points
function shatterRock(i) {
  const r = rocks[i], p = pal(), n = r.size === XL ? 8 : 4, a0 = rnd(0, Math.PI * 2);
  rocks.splice(i, 1);
  explode(r.x, r.y, p.rock, 30, 70); explode(r.x, r.y, p.rockHi, 14, 50);
  sfx.big();
  for (let k = 0; k < n; k++) {
    const a = a0 + k * Math.PI * 2 / n, d = ROCK_SIZES[r.size] / 4;
    const c = makeRock(SMALL, wrapX(r.x + Math.cos(a) * d), wrapY(r.y + Math.sin(a) * d), a, r.iron);
    c.vx *= 1.25; c.vy *= 1.25; rocks.push(c);
  }
}
// the player broke meteor i (with a shot, an orbiter, an ability or by ramming it): points, XP and charge
function scoreBreak(i, vx, vy, how) {
  const r = rocks[i], sz = r.size, mul = speedMul();
  const pts = Math.round(ROCK_POINTS[sz] * (r.iron ? IRON_MULT : 1) * mul);
  const got = addScore(pts, "meteor"); if (mul > 1 || r.iron) popup(r.x, r.y - 6, got); statKill(ROCK_NAMES[sz] + " meteor"); prXP(1); medalRock(r.x, r.y);
  const abilitySource = how === "ability";
  if (!abilitySource && how !== "nocharge") chargeSlot1(CFG.charge.meteor);   // an ability never charges itself
  breakTimes.push(time); while (breakTimes.length && breakTimes[0] < time - SLIDE_SECS) breakTimes.shift();
  if (breakTimes.length >= SLIDE_COUNT) unlock("slide");
  const kids = breakRock(i, vx, vy);
  const st = S();
  if (sz === 0 && kids.length && Math.random() < st.chainChance) {   // Fracture Chain: a piece crumbles at once
    const k = rocks.indexOf(kids[0]);
    if (k >= 0) scoreBreak(k, 0, 0, abilitySource ? how : "chain");
  }
  const nShard = st.shatterShards, sh = CFG.shatterShot;
  if (sz === SMALL && nShard > 0 && how !== "spark") {             // Fracture Rounds: sparks that break small pieces
    const a0 = rnd(0, Math.PI * 2);
    for (let k = 0; k < nShard; k++) { const a = a0 + k * Math.PI * 2 / nShard + rnd(-0.3, 0.3);
      shots.push({ x: r.x, y: r.y, vx: Math.cos(a) * sh.speed, vy: Math.sin(a) * sh.speed, life: sh.life, o: 1, sp: 1, so: sh.smallOnly ? 1 : 0, look: sh.look }); }
  }
  return sz;
}
function updateRocks(dt) {
  for (let i = rocks.length - 1; i >= 0; i--) {
    const r = rocks[i];
    if (r.flash > 0) r.flash -= dt;
    if (r.meal && !(boss && boss.kind === "maw" && boss.inhale > 0)) r.meal = false;   // b23: only while the Maw is inhaling
    if (r.size === SMALL) {                         // small meteors leave the field instead of wrapping
      r.x += r.vx * dt; r.y += r.vy * dt;
      const m = ROCK_SIZES[SMALL] / 2 + 1;
      if (r.x < -m || r.x > FW + m || r.y < -m || r.y > PH + m) { rocks.splice(i, 1); continue; }
    } else { r.x = wrapX(r.x + r.vx * dt); r.y = wrapY(r.y + r.vy * dt); }
    r.spin = ((r.spin + r.spinV * dt) % SPIN_FRAMES + SPIN_FRAMES) % SPIN_FRAMES;
  }
}

// ---------- raiders (alien ships; tuning and content in ENEMY_DATA.enemies) ----------
// No enemy fires fan or split shots, and nothing lays mines (Connor).
// REGISTRY: movement behaviors by enemy "ai". Each gets (e, def, dt, toShip, live).
const RAIDER_AI = {
  // flies across, turns up/down now and then; a group turns together. weave: also bobs up and down
  cruise(e, R, dt) {
    e.x += e.vx * dt; e.y = wrapY(e.y + (R.weave ? Math.sin(e.age * 3) * R.weave : e.vy) * dt);
    const T = e.grp || e;
    if (!e.grp || e.grp.t !== time) {
      if (e.grp) e.grp.t = time;
      T.turn -= dt;
      if (T.turn <= 0) {
        T.turn = rnd(0.7, 1.6);
        const sp = Math.abs(e.vx), choice = Math.random();
        T.vy = choice < 0.33 ? -sp * 0.7 : choice < 0.66 ? sp * 0.7 : 0;
      }
    }
    e.vy = T.vy;
    return true;                                   // true: fires with its def.fire
  },
  weave(e, R, dt) { return RAIDER_AI.cruise(e, R, dt); },
  // flies in, then hunts you: it steers straight at you (chaseSpeed px/s, turning chaseTurn rad/s) and
  // rams you. No dash and no gun (b14, Connor). It never leaves (b15).
  lancer(e, R, dt, toShip, live) {
    if (raiderOn(e) && e.age > 1.2 && live) {
      const cur = Math.atan2(e.vy, e.vx), d = Math.atan2(Math.sin(toShip - cur), Math.cos(toShip - cur));
      const a = cur + clamp(d, -R.chaseTurn * dt, R.chaseTurn * dt), sp = Math.hypot(e.vx, e.vy);
      const v = sp + clamp(R.chaseSpeed - sp, -R.chaseSpeed * dt, R.chaseSpeed * dt);   // eases up to its hunting speed
      e.vx = Math.cos(a) * v; e.vy = Math.sin(a) * v;
    }
    e.x += e.vx * dt; e.y = wrapY(e.y + e.vy * dt);
    return false;
  },
  // b18: a Harrow shield relay. It flies out from the hull to its place on a ring round the boss
  // (deploying: it can't be hit) and orbits with it; a solar flare stops the ring turning. No gun.
  relay(e, R, dt) {
    const b = boss;
    if (!b || b.kind !== "harrow" || !b.def.relays) { e.gone = true; return false; }
    const RL = b.def.relays, out = clamp(1 - e.deploy / RL.deploy, 0, 1);
    if (e.deploy > 0) e.deploy -= dt;
    const a = b.ang + e.slot * Math.PI * 2 / RL.n, r = RL.r * (0.2 + 0.8 * out);
    e.x = b.x + Math.cos(a) * r; e.y = b.y + Math.sin(a) * r * 0.8; e.vx = -Math.sin(a); e.vy = 0; e.in = true;
    return false;
  },
  // b23: a Spindle pylon sits where the dash left it (game/bosses.js); gone with the Spindle
  pylon(e) {
    if (!boss || boss.kind !== "spindle") e.gone = true;
    return false;
  },
};
const raiderDef = kind => ENEMIES[kind] || ENEMIES.manta;
let stackT = 0;                                    // seconds since the last raider kill (the wave stacks up: RAID.stackEvery)
const stackExtra = () => Math.min(RAID.stackMax || 0, Math.floor(stackT / (RAID.stackEvery || 1e9)));
const raiderMax = () => boss || bossT > 0 ? 0 : Math.min(RAID.atOnce.find(([w]) => wave >= w)[1] + Math.floor(crowdK() - 1) + (formWave ? FORM.extraAtOnce : 0) + stackExtra(), Math.max(raiders.length, raidersLeft));   // never more than the wave still needs
function enemyDelay() { const d = RAID.spawnDelay; return (Math.max(d.min, d.start + wave * d.perWave) + rnd(0, d.random)) * S().raiderDelay * SEC().raiderDelay; }
const enemyShotsMax = () => Math.min(RAID.shotsAtOnce + Math.floor((wave - 1) / RAID.shotsGrowEvery), RAID.shotsAtOnceMax);
const fireSlow = () => wave >= RAID.lateFireWave ? RAID.lateFireSlow : 1;
function raiderKind() {
  const o = ENEMY_DATA.needleOdds;
  if (ENEMIES.needle && Math.random() < clamp(o.base + (wave - 1) * o.perWave + runScore() * o.perScore, o.min, o.max)) return "needle";
  const pool = Object.keys(ENEMIES).filter(k => (ENEMIES[k].weight || 0) > 0 && wave >= (ENEMIES[k].fromWave || 1));
  let r = Math.random() * pool.reduce((t, k) => t + ENEMIES[k].weight, 0);
  for (const k of pool) { r -= ENEMIES[k].weight; if (r < 0) return k; }
  return pool[pool.length - 1] || "manta";
}
function spawnEnemy(kind) {
  if (!kind && formWave && !raiders.some(e => e.cmd) && spawnFormation()) return;   // one formation at a time
  kind = kind || raiderKind();
  const R = raiderDef(kind), left = Math.random() < 0.5, spd = R.speed, y0 = rnd(30, PH - 30);
  // group raiders (Mantas, Skimmers) may come as a group that flies in formation
  let n = 1;
  if (R.group) {
    if (wave >= RAID.groupWave && Math.random() < RAID.groupChance) n = wave >= RAID.group3Wave && Math.random() < 0.5 ? 3 : 2;
    n = Math.max(1, Math.min(n, raiderMax() - raiders.length));
  }
  const grp = n > 1 ? { turn: rnd(0.8, 1.8), vy: 0, t: -1 } : null;
  for (let k = 0; k < n; k++)
    raiders.push({ kind, x: (left ? -10 - k * 16 : FW + 10 + k * 16), y: wrapY(y0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 16), vx: (left ? 1 : -1) * spd, vy: 0,
      turn: rnd(0.8, 1.8), shoot: rnd(0.6, 1.2) + k * 0.4, age: -k * 16 / spd, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp, hp: R.hp || 1, flash: 0 });
  if (n === 1 && Math.random() < eliteChance()) makeElite(raiders[raiders.length - 1]);
}
// ---------- raider formations (ENEMY_DATA.formation): a commander and its wing ----------
const FORM = ENEMY_DATA.formation;
let formWave = false;                              // this wave sends formations
const rollFormationWave = () => state !== "title" && !isBossWave(wave) && wave >= FORM.fromWave && Math.random() < Math.min(FORM.maxChance, FORM.chance * SEC().elites);
function spawnFormation() {
  const want = (FORM.wings.find(([w]) => wave >= w) || [0, 0])[1];
  const n = Math.min(want, raiderMax() - raiders.length - 1, raidersLeft - raiders.length - 1);
  if (n < 1) return false;
  const L = raiderDef(FORM.leader), left = Math.random() < 0.5, dir = left ? 1 : -1, y0 = rnd(40, PH - 60), back = FORM.spacing * Math.ceil(n / 2);
  const lead = { kind: FORM.leader, x: left ? -10 - back : FW + 10 + back, y: y0, vx: dir * L.speed, vy: 0, turn: rnd(1.2, 2), shoot: rnd(1, 1.6), age: 0, dash: 0, aim: 0,
    leave: false, snd: 0, grp: null, hp: L.hp || 1, flash: 0, cmd: true };
  raiders.push(lead);
  makeElite(lead, FORM.affixes[Math.floor(Math.random() * FORM.affixes.length)]);
  codexSee("formation");
  const W = raiderDef(FORM.wing);
  for (let k = 1; k <= n; k++) {
    const rank = Math.ceil(k / 2), side = k % 2 ? 1 : -1, ox = -dir * rank * FORM.spacing, oy = side * rank * FORM.spacing * 0.8;
    raiders.push({ kind: FORM.wing, x: lead.x + ox, y: wrapY(y0 + oy), vx: lead.vx, vy: 0, turn: rnd(0.8, 1.8), shoot: rnd(1.2, 2.2) + k * 0.3, age: 0, dash: 0, aim: 0,
      leave: false, snd: k * 0.1, grp: null, hp: W.hp || 1, flash: 0, lead, ox, oy });
  }
  return true;
}
// a wingman holds its spot behind the commander; false once the commander is gone
function formFly(e) {
  if (!raiders.includes(e.lead)) { e.lead = null; return false; }
  const L = e.lead;
  e.x = L.x + e.ox; e.y = wrapY(L.y + e.oy); e.vx = L.vx; e.vy = L.vy;
  return true;
}
// the commander is down: its wing breaks (no fire for a while, slower) and you get a bonus
function breakFormation(cmd, byPlayer) {
  let n = 0;
  for (const w of raiders) if (w.lead === cmd) {
    w.lead = null; n++;
    if (!byPlayer) continue;
    w.broken = FORM.breakSecs; w.vx *= FORM.breakSlow; w.vy = 0; w.shoot = Math.max(w.shoot, FORM.breakSecs);
  }
  if (!byPlayer || !n) return;
  popup(cmd.x, cmd.y - 14, addScore(FORM.bonus, "formation"));
  medal("commander", cmd.x, cmd.y);
  bannerText = "FORMATION BROKEN"; bannerText2 = ""; bannerTimer = 1.2;
}

// ---------- elite raiders (ENEMY_DATA.elites): an affix, more points, gems ----------
const ELITE = ENEMY_DATA.elites, AFFIX = Object.fromEntries(ELITE.affixes.map(a => [a.id, a]));
const eliteChance = () => state === "title" || wave < ELITE.fromWave ? 0 :
  Math.min(ELITE.max, ELITE.chance + ELITE.perWave * (wave - ELITE.fromWave)) * SEC().elites;
function makeElite(e, id) {
  const A = AFFIX[id] || ELITE.affixes[Math.floor(Math.random() * ELITE.affixes.length)];
  e.elite = A.id; e.hp += A.hp || 0; e.max = e.hp;
  codexSee("elite." + A.id);
}
// an elite's affix while it flies: SWIFT moves and fires faster
function eliteFly(e, dt) {
  const A = AFFIX[e.elite];
  if (A.speed && e.dash <= 0) { const k = A.speed - 1; e.x += e.vx * dt * k; e.y = wrapY(e.y + e.vy * dt * k); }
  if (A.fire) e.shoot -= dt * (1 / A.fire - 1);
}
// how visible a CLOAKED elite is (1 = fully)
function eliteAlpha(e) {
  const A = AFFIX[e.elite];
  if (!A || !A.cloak) return 1;
  const d = ship && ship.alive ? wdist(ship.x, ship.y, e.x, wrapY(e.y)) : 999;
  return d < A.cloak ? 1 : e.aim > 0 || e.flash > 0 ? 0.7 : 0.12 + 0.08 * Math.sin(time * 9 + e.x);
}
const enemyRadius = e => raiderDef(e.kind).r;
const raiderOn = e => e.x > -8 && e.x < FW + 8;
const raiderSafe = e => !e.escort && raiderOn(e) && e.age > RAID.safeSecs && !(e.deploy > 0);   // a relay flying out can't be hit          // fairness: nothing hits or is hit on the way in
function raiderShot(e, a, spd = RAID.shotSpeed) {   // always one shot; none while the sky already holds enough
  if (eshots.length >= enemyShotsMax()) return;
  spd *= SEC().shotSpeed;                          // HOT SHOTS heat
  sfx.eshot();
  eshots.push({ x: e.x, y: e.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: RAID.shotLife, k: e.kind });
}
// def.fire.early (Needles): before wave early.until its shots are slower and it glows before firing
const fireEarly = F => F.early && wave < F.early.until && state !== "title";
// a raider's gun (def.fire): aim "player" (with a spread that can tighten) or "random"
function raiderFire(e, R, toShip) {
  const F = R.fire || {};
  e.shoot = rnd(F.gap[0], F.gap[1]) * fireSlow();
  const spd = RAID.shotSpeed * (fireEarly(F) ? F.early.speed : F.speed || 1);
  if (F.aim === "player") {
    let err = F.spread || 0;
    if (F.spreadPerWave || F.spreadPerScore) err = Math.max(F.spreadMin || 0, err - wave * (F.spreadPerWave || 0) - runScore() * (F.spreadPerScore || 0));
    raiderShot(e, toShip + rnd(-err, err), spd);
  } else raiderShot(e, Math.random() * Math.PI * 2, spd);
}
function updateEnemy(dt) {
  if (state === "play" && !clearing && raiders.length < raiderMax()) {
    enemyTimer -= dt;
    if (enemyTimer <= 0) { spawnEnemy(); enemyTimer = enemyDelay() * (raiders.length > 1 ? 0.7 : 1); }
  }
  const live = ship && ship.alive && state === "play";
  if (state === "play" && !clearing) stackT += dt;
  for (const e of raiders) {
    if (e.escort && escortFly(e)) continue;      // still flying in beside the Harrow
    e.age += dt;
    const R = raiderDef(e.kind);
    const toShip = live ? Math.atan2(wdy(ship.y - e.y), wdx(ship.x - e.x)) : 0;
    const ai = RAIDER_AI[R.ai] || RAIDER_AI.cruise;
    const fires = e.lead && formFly(e) ? true : ai(e, R, dt, toShip, live);   // a wingman flies in formation
    if (e.broken > 0) { e.broken -= dt; e.shoot = Math.max(e.shoot, 0.2); }    // a broken wing holds its fire
    e.tell = false;
    if (fires && R.fire && R.fire.gap) {
      e.shoot -= dt;
      // the tell (early Needles): it glows just before it fires, only once you are in its range
      if (live && fireEarly(R.fire) && e.shoot <= R.fire.early.tell && raiderOn(e) && !(e.broken > 0) &&
        (!R.fire.range || wdist(e.x, e.y, ship.x, ship.y) <= R.fire.range)) {
        e.tell = true;
        if (!e.told) { e.told = true; e.shoot = Math.max(e.shoot, R.fire.early.tell); }   // always the full tell before the shot
      }
      const cvA = e.shoot <= 0 && raiderOn(e) ? evConvoyAim(e, R) : null;   // b38 CONVOY AMBUSH: some shots go at the hauler
      if (cvA != null) { raiderFire(e, R, cvA); e.told = false; }
      else if (e.shoot <= 0 && live && raiderOn(e)) {
        if (R.fire.range && wdist(e.x, e.y, ship.x, ship.y) > R.fire.range) { e.shoot = 0.1; e.told = false; }   // out of range: hold fire, look again soon (and show the full tell again)
        else if (!R.fire.early || e.told || !fireEarly(R.fire)) { raiderFire(e, R, toShip); e.told = false; }
        else e.shoot = 0.01;                         // came into range right at the trigger: show the tell first
      }
    }
    if (e.elite) eliteFly(e, dt);
    // once it has flown fully onto the screen it wraps round the edges like your ship (b15)
    if (!e.in && e.x > 0 && e.x < FW) e.in = true;
    if (e.in) e.x = wrapX(e.x);
    if (e.flash > 0) e.flash -= dt;
    e.snd -= dt;
    if (e.snd <= 0 && raiderOn(e) && R.hum) {        // engine hum
      e.snd = R.humGap || 0.2;
      const hi = Math.floor(e.age * (R.humRate || 5)) % 2;
      tone(R.hum[hi ? 0 : 1], 0.1, "square", MUSIC.raiderHumVol);
    }
  }
  raiders = raiders.filter(e => !e.gone && (e.in || !((e.vx > 0 && e.x > FW + 12) || (e.vx < 0 && e.x < -12))));   // one that never got on screen is dropped
  for (const m of mines) m.t += dt;
  mines = mines.filter(m => m.t < MINE_LIFE);
}
function killEnemy(e, byPlayer, chargeAbility = true) {
  const p = pal(), R = raiderDef(e.kind), st = S();
  explode(e.x, e.y, raiderCol(e.kind, p), 22, 60);
  explode(e.x, e.y, "#ffffff", 8, 30);
  sfx.enemy();
  if (byPlayer) {
    let pts = R.points + (e.kind === "needle" ? st.needleBonus : 0);
    pts = Math.round(pts * st.raiderPoints * (e.elite ? ELITE.pointsMul : 1));
    if (e.elite) {                                   // an elite: gems, double XP, a medal; a SPLITTING one breaks into Mantas
      for (let k = 0; k < ELITE.gems + (SEC().eliteGems | 0); k++) gems.push({ x: wrapX(e.x + rnd(-5, 5)), y: wrapY(e.y + rnd(-5, 5)), vx: rnd(-15, 15), vy: rnd(-15, 15), life: gemLife() });
      prXP((R.xp || 1) * (ELITE.xpMul - 1)); medal("elite", e.x, e.y); pilotEvent("elite");
      const A = AFFIX[e.elite];
      if (A.split && state === "play") for (let k = 0; k < A.split; k++) {
        const m = raiderDef("manta"), a = k ? 1 : -1;
        raiders.push({ kind: "manta", x: e.x, y: wrapY(e.y + a * 6), vx: (e.vx >= 0 ? 1 : -1) * m.speed, vy: a * m.speed * 0.7, turn: rnd(0.5, 1),
          shoot: rnd(1, 1.6), age: RAID.safeSecs, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp: null, hp: 1, flash: 0 });
        raidersLeft++;                               // the wave waits for them too
      }
    }
    if (!R.noGem && Math.random() < (ENEMY_DATA.raiderGemChance + st.raiderGem) * SEC().gems) gems.push({ x: wrapX(e.x), y: wrapY(e.y), vx: 0, vy: 0, life: gemLife() });
    popup(e.x, e.y - 6, addScore(pts, e.elite ? "elite" : "raider")); statKill(R.stat || e.kind);
    if (e.elite) { statElite(e.elite); dropCrates("elite", e.x, e.y); }   // b41: elites now and then drop a salvage crate
    if (R.achievement) unlock(R.achievement);
    prXP(R.xp || 1);
    medalKill("raider", e); pilotEvent("raider");
    if (chargeAbility) chargeSlot1(CFG.charge.raider);
  }
  raiders = raiders.filter(x => x !== e);
  if (e.relay) relayDown(e);
  if (e.pylon) pylonDown(e);
  if (byPlayer) stackT = 0;
  if (e.cmd) breakFormation(e, byPlayer);
  if (state === "play" && raidersLeft > 0) raidersLeft--;
  if (enemyTimer > 1) enemyTimer = 1;
}
const raiderCol = kind => (ENEMY_COL[kind] || ENEMY_COL.manta)[0];
function killMine(m, byPlayer) {
  m.t = MINE_LIFE; explode(m.x, m.y, ENEMY_COL.flitter[0], 6, 30);
  if (byPlayer) { popup(m.x, m.y - 6, addScore(MINE_POINTS, "mine")); }
}

// ---------- the Harrow (boss ship, every 5th wave) ----------
// Flies in fast from a random point on a random edge (top, bottom, left or right) with a Manta
// escort, then drifts side to side near the top. It fires one aimed shot at a time and
// sometimes calls a Flitter; a little quicker once it's half broken.
const isBossWave = w => w % BOSS.every === 0;
// the bosses take turns: the Harrow, the Maw, the Spindle, then the Harrow again (ENEMY_DATA.bossOrder)
const BOSS_TYPES = { harrow: BOSS, maw: ENEMY_DATA.maw, spindle: ENEMY_DATA.spindle };
const bossKind = w => { const o = ENEMY_DATA.bossOrder.filter(k => BOSS_TYPES[k]); return o[(Math.max(1, Math.floor(w / BOSS.every)) - 1) % o.length] || "harrow"; };
const bossDef = (b = boss) => BOSS_TYPES[b ? b.kind : "harrow"] || BOSS;
const bossNext = () => bossDef({ kind: bossKind(wave + 1) });
// REGISTRY: what each boss does. spawn(b) sets it up, update(b, dt, rage) moves and attacks,
// draw(b, p, img) is optional (default: its sprite). b.entered: it can be hit once true.
const BOSS_AI = {
  // flies in fast from a random edge with its Manta escort, patrols near the top,
  // one aimed shot at a time, and now and then calls a Flitter
  harrow: {
    spawn(b) {
      const side = (Math.random() * 4) | 0, ph = rnd(-1.2, 1.2), at = bossPatrol(ph), out = BOSS.w / 2 + 4;
      b.x = side === 2 ? -out : side === 3 ? FW + out : rnd(FW * 0.15, FW * 0.85);
      b.y = side === 0 ? -out : side === 1 ? PH + out : rnd(PH * 0.1, PH * 0.6);
      const d = Math.hypot(at.x - b.x, at.y - b.y) || 1, H = b.def = harrowDef(b.turn);
      Object.assign(b, { atk: 2.2, ph0: ph, dx: (at.x - b.x) / d, dy: (at.y - b.y) / d, spd: Math.max(H.enterSpeed, d / H.enterSecs) });
      if (H.relays) Object.assign(b, { ang: 0, slots: Array(H.relays.n).fill(null), back: Array(H.relays.n).fill(0), gate: b.max * (1 - 1 / H.relays.phases) });
      spawnEscort(b);
    },
    update(b, dt, rage) {
      const H = b.def || BOSS;
      if (!b.entered) {                              // fly in fast to its spot on the patrol
        const at = bossPatrol(b.ph0), dx = at.x - b.x, dy = at.y - b.y, d = Math.hypot(dx, dy), step = b.spd * dt;
        if (d <= step) { b.x = at.x; b.y = at.y; b.entered = true; b.ph = b.ph0; b.grace = BOSS.contactGrace || 0; deployRelays(b); }
        else { b.x += dx / d * step; b.y += dy / d * step; }
      } else {                                       // patrol along its edge (smoothly from where it arrived)
        b.ph += dt * harrowRate(H, rage) * relaySlow(b);
        const at = bossPatrol(b.ph); b.x = at.x; b.y = at.y;
      }
      if (b.slots && b.entered) {                    // its relays orbit; left fully open too long, it calls them back
        b.ang += dt * H.relays.spin;
        if (!relaysUp(b)) b.back.forEach((t, k) => { if (!b.slots[k] && t > 0 && (b.back[k] -= dt) <= 0) deployRelays(b, k); });
      }
      if (!b.entered || !(ship && ship.alive && state === "play")) return;
      b.atk -= dt * relaySlow(b);
      // the tell (first fight): it glows for H.tell s before a shot (not before calling a Flitter)
      b.tell = H.tell && b.atk <= H.tell && b.step % H.flittersEvery !== H.flittersEvery - 1;
      if (b.atk > 0) return;
      b.atk = H.shotGap[rage ? 1 : 0]; b.tell = false;
      // one aimed shot at a time (no bursts, fans, rings or mines); every 5th move calls a Flitter instead
      if (rage && !b.wing && H.rageWing) { b.wing = true; spawnEscort(b, H.rageWing); }   // half broken: it calls more Mantas
      if (b.step++ % H.flittersEvery === H.flittersEvery - 1) {
        const a = Math.atan2(PH / 2 - b.y, FW / 2 - b.x);     // released toward the middle of the field
        for (let k = 0; k < H.flitters; k++) flitters.push({ x: b.x + Math.cos(a) * 6 + rnd(-6, 6), y: b.y + Math.sin(a) * 6 + rnd(-4, 4), vx: Math.cos(a) * 20, vy: Math.sin(a) * 20, ph: rnd(0, 6), age: 0, dead: false, boss: true });
      }
      else { const spd = RAID.shotSpeed * H.shotSpeed * SEC().shotSpeed; bossShot(b, bossAim(b, spd, H.lead), spd); sfx.eshot(); }
    },
    // its sprite, and while the tell is on a blinking white glow under the hull where the shot comes from
    draw(b, p, img) {
      const up = relaysUp(b);
      if (up) {                                      // relays feed its shield: a dotted tether to each, a ring that thins as they fall
        const col = ENEMY_COL.relay[0];
        for (const e of b.slots) if (e && raiders.includes(e)) {
          const n = Math.max(2, Math.round(Math.hypot(e.x - b.x, e.y - b.y) / 3)), o = (time * 6) % 1;
          ctx.fillStyle = e.deploy > 0 ? "#ffffff" : col;
          for (let k = 1; k < n; k++) { const t = (k + o) / n; ctx.fillRect(Math.round(b.x + (e.x - b.x) * t), Math.round(b.y + (e.y - b.y) * t) + TOP, 1, 1); }
        }
        const full = up === b.def.relays.n;
        if (full || Math.floor(time * (up === 1 ? 6 : 10)) % 3) pixRing(b.x, b.y, b.def.w / 2 + 3, full && Math.floor(time * 8) % 2 ? "#ffffff" : col, 14 * up, 1, time * 0.8);
      }
      if (b.flash > 0 && Math.floor(time * 30) % 2) ctx.globalAlpha = 0.5;
      ctx.drawImage(img, Math.round(b.x - img.width / 2), Math.round(b.y - img.height / 2) + TOP); ctx.globalAlpha = 1;
      if (b.tell && Math.floor(time * 16) % 2) {
        const x = Math.round(b.x), y = Math.round(b.y + 3) + TOP;
        ctx.fillStyle = "#ffffff"; ctx.fillRect(x - 1, y, 3, 3); ctx.fillRect(x - 3, y + 1, 7, 1); ctx.fillRect(x, y - 1, 1, 5);
      }
      return true;
    },
  },
};
// the Harrow's numbers for this visit: its first fight (turn 1) takes BOSS.first over the rest
const harrowDef = turn => turn === 1 && BOSS.first ? { ...BOSS, ...BOSS.first, relays: BOSS.relays && { ...BOSS.relays, ...BOSS.first.relays } } : BOSS;
// ---------- the Harrow's shield relays (b18) ----------
// how many relays fly round it now (b.slots holds each one, null once it is down)
const relaysUp = b => b && b.slots ? b.slots.filter(e => e && raiders.includes(e)).length : 0;
// each relay down slows its patrol and its attacks (relays.slow each)
const relaySlow = b => b.slots ? 1 - b.def.relays.slow * (b.def.relays.n - relaysUp(b)) : 1;
// send out relays from the hull: one slot k, or every empty slot (on arrival and at each phase)
function deployRelays(b, k) {
  const RL = b.def && b.def.relays;
  if (!RL || !b.slots) return;
  for (let i = 0; i < RL.n; i++) {
    if (k != null ? i !== k : b.slots[i] && raiders.includes(b.slots[i])) continue;
    const e = { kind: "relay", x: b.x, y: b.y, vx: 0, vy: 0, turn: 9, shoot: 9, age: RAID.safeSecs, dash: 0, aim: 0, leave: false, snd: 9, grp: null,
      hp: RL.hp, flash: 0, boss: true, relay: true, slot: i, deploy: RL.deploy, in: true };
    raiders.push(e); b.slots[i] = e; b.back[i] = 0;
  }
  codexSee("relay");
}
// a relay is down (shot, rammed or hit by a comet): its shield drops a step, and it comes back later
function relayDown(e) {
  const b = boss;
  if (!b || !b.slots || b.slots[e.slot] !== e) return;
  b.slots[e.slot] = null; b.back[e.slot] = b.def.relays.respawn;
  const up = relaysUp(b);
  popup(b.x, b.y - 12, up ? "SHIELD " + up + "/" + b.def.relays.n : "SHIELD DOWN!");
  if (!up) { explode(b.x, b.y, ENEMY_COL.relay[0], 18, 50); playSound("bossHit", 0.5); }
}
// how fast its patrol phase runs: 0.5 (0.7 enraged), but with patrolMax / rageMax (first fight) never
// faster than that share of the base ship's top speed (peak patrol speed = rate x half the patrol width)
function harrowRate(H, rage) {
  const rate = rage ? 0.7 : 0.5, cap = rage ? H.rageMax : H.patrolMax;
  return cap ? Math.min(rate, cap * CFG.stats.topSpeed.base / Math.max(1, FW / 2 - 30)) : rate;
}
// where the Harrow patrols at phase ph (near the top, clear of the touch controls)
const bossPatrol = ph => ({ x: FW / 2 + Math.sin(ph) * (FW / 2 - 30), y: BOSS.home + Math.sin(ph * 2.6) * 10 });
// a boss shot: aimed, never held back by the raiders' shot limit
function bossShot(b, a, spd) {
  eshots.push({ x: b.x, y: b.y + 3, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: RAID.shotLife * 1.4, k: "boss" });
}
// the angle from a boss to your ship, leading it: lead 1 aims where you will be when the shot
// arrives if you keep flying the same way, 0 aims at where you are now
function bossAim(b, spd, lead = 0) {
  let dx = wdx(ship.x - b.x), dy = wdy(ship.y - b.y - 3);
  if (lead > 0) { const t = Math.hypot(dx, dy) / Math.max(1, spd) * lead; dx += ship.vx * t; dy += ship.vy * t; }
  return Math.atan2(dy, dx);
}
function spawnBoss(force) {
  const kind = BOSS_TYPES[force] ? force : bossKind(wave), D = BOSS_TYPES[kind], n = Math.floor(wave / BOSS.every);
  const turns = Math.ceil(n / ENEMY_DATA.bossOrder.length);     // how many times this one has come
  const hp = (kind === "harrow" ? harrowDef(turns) : D).hp + D.hpStep * (turns - 1);   // the first Harrow has its own hp (BOSS.first)
  boss = { kind, x: FW / 2, y: -40, hp, max: hp, t: 0, atk: 2, step: 0, flash: 0, nv: 0, entered: false, turn: turns };
  (BOSS_AI[kind] || BOSS_AI.harrow).spawn(boss);
  codexSee("boss." + kind); statBossStart(kind, hp);
  bannerText = D.name; bannerText2 = "SHOOT IT DOWN"; bannerTimer = 2; sfx.boss();
}
// Mantas that fly in beside the Harrow (2 on one side, 1 on the other), then break off and cruise
// wing (at half hp): only this many, from where it is, and they break off at once
function spawnEscort(b, wing) {
  const E = (b.def || BOSS).escort;
  if (!E || !ENEMIES[E.kind]) return;
  if (wing) {
    for (let k = 0; k < wing; k++) {
      const sgn = k % 2 ? 1 : -1;
      raiders.push({ kind: E.kind, x: b.x + sgn * 8, y: wrapY(b.y + 6), vx: sgn * ENEMIES[E.kind].speed, vy: 0, turn: rnd(0.8, 1.8), shoot: rnd(0.8, 1.4),
        age: RAID.safeSecs, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp: null, hp: ENEMIES[E.kind].hp || 1, flash: 0, boss: true });
    }
    explode(b.x, b.y + 6, ENEMY_COL.manta[0], 10, 30);
    return;
  }
  const dir = [b.dx, b.dy], along = [-b.dy, b.dx], flip = Math.random() < 0.5 ? 1 : -1;   // the way it flies in, and across it
  const place = (k, sgn) => {                                       // a shallow V: outer ones trail a little
    const off = sgn * (E.gap + k * E.step), back = (k + 1) * 4;
    raiders.push({ kind: E.kind, x: b.x, y: b.y, ox: along[0] * off - dir[0] * back, oy: along[1] * off - dir[1] * back,
      vx: 0, vy: 0, turn: rnd(0.8, 1.8), shoot: rnd(0.8, 1.4) + k * 0.4, age: 0, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp: null,
      hp: ENEMIES[E.kind].hp || 1, flash: 0, escort: true, sgn, boss: true });   // boss: it goes when the boss goes
  };
  for (let k = 0; k < E.pair; k++) place(k, flip);
  for (let k = 0; k < E.single; k++) place(k, -flip);
  raiders.forEach(e => { if (e.escort) { e.x = b.x + e.ox; e.y = b.y + e.oy; } });
}
// an escort Manta keeps its place beside the Harrow until it has arrived; then it flies off on
// its own across the screen. Returns true while it is still in formation.
function escortFly(e) {
  if (boss && !boss.entered) { e.x = boss.x + e.ox; e.y = boss.y + e.oy; return true; }
  e.escort = false; e.age = RAID.safeSecs;
  const R = raiderDef(e.kind), b = boss && boss.dx != null ? boss : { dx: 0, dy: 1 };
  // always head away from the edge it came in from, into the field (Connor, Dec 15 2026): flew in
  // sideways: keep going across; from the top or bottom: cross toward the far side of the screen
  // (whichever side is farther from where it broke off), so it doesn't slip straight off the edge
  const sx = Math.abs(b.dx) > 0.6 ? Math.sign(b.dx) : (e.x < FW / 2 ? 1 : -1);
  e.vx = sx * R.speed; e.vy = 0;
  e.y = wrapY(e.y);
  return false;
}
const bossRect = (x, y, pad = 0) => { if (!boss || boss.ghost) return false; const D = bossDef(); return Math.abs(wdx(x - boss.x)) < D.w / 2 + pad && Math.abs(wdy(y - boss.y)) < D.h / 2 + pad; };
function updateBoss(dt) {
  if (bossT > 0 && state === "play" && !clearing) { bossT -= dt; if (bossT <= 0) spawnBoss(); }
  if (!boss) return;
  const b = boss;
  b.t += dt; b.flash = Math.max(0, b.flash - dt);
  if (b.grace > 0) b.grace -= dt;
  updateFlare(b, dt);
  if (b.zaps) b.zaps = b.zaps.filter(z => (z.t -= dt) > 0);   // a Spindle pylon's shock bolts fade
  if (b.stun > 0) { b.stun -= dt; b.tell = false; return; }   // a solar flare: it holds still and holds fire
  (BOSS_AI[b.kind] || BOSS_AI.harrow).update(b, dt, b.hp < b.max / 2);
}
function hitBoss(dmg, x, y, chargeAbility = true) {
  if (!boss || !boss.entered || boss.ghost) return false;
  const RL = boss.slots && boss.def.relays;
  if (RL) {                                          // its relays feed a shield: the more still fly, the less gets through
    const k = RL.shield[relaysUp(boss)] ?? 0;
    if (k <= 0) { explode(x, y, ENEMY_COL.relay[0], 3, 25); playSound("bossHit", 2); return true; }   // all relays up: the shot is spent
    dmg *= k;
    if (boss.gate > 0 && boss.hp - dmg <= boss.gate) {   // a phase is broken: it stops there and calls every relay back
      dmg = boss.hp - boss.gate; boss.gate -= boss.max / RL.phases;
      if (boss.gate < 1e-6) boss.gate = 0;
      deployRelays(boss);
      bannerText = "RELAYS RETURNING"; bannerText2 = ""; bannerTimer = 1.2;
    }
  }
  const ai = BOSS_AI[boss.kind], d0 = dmg;
  if (ai && ai.dmgTake) dmg = ai.dmgTake(boss, dmg);   // b23: the Maw's hide, phase lines and weak point
  boss.hp -= dmg; if (dmg > 0) boss.flash = 0.08;
  explode(x, y, dmg < d0 ? "#8a8aa0" : dmg > d0 ? "#ffe066" : "#ffffff", dmg > d0 ? 6 : 3, 30);
  if (boss.hp <= 0) killBoss(chargeAbility);
  else playSound("bossHit", 1 + boss.hp * 4 / 160);
  return true;
}
function killBoss(chargeAbility = true) {
  const b = boss, D = bossDef(), n = Math.max(1, Math.floor(wave / BOSS.every)), pts = D.points * n;
  for (let k = 0; k < 4; k++) explode(b.x + rnd(-10, 10), b.y + rnd(-4, 4), k % 2 ? "#ffffff" : (ENEMY_COL[b.kind] || ENEMY_COL.boss)[0], 26, 70);
  for (let k = 0; k < D.gems; k++) gems.push({ x: wrapX(b.x + rnd(-12, 12)), y: wrapY(b.y + rnd(-4, 6)), vx: rnd(-25, 25), vy: rnd(-10, 30), life: gemLife() + 3 });
  popup(b.x, b.y - 8, addScore(pts, "boss")); statKill(b.kind); statBossEnd(true);
  dropCrates(D.id, b.x, b.y, { loop: n > ENEMY_DATA.bossOrder.length, wave });   // b41: every boss drops salvage (data/salvage.js)
  prXP(D.xp); if (chargeAbility) chargeSlot1(CFG.charge.boss);
  medalKill("boss", b); medal("harrow", b.x, b.y); if (!waveLost) medal("flawless", b.x, b.y); pilotEvent("harrow");
  bannerText = D.short + " DOWN!"; bannerText2 = ""; bannerTimer = 1.6;
  sfx.bossDown();
  boss = null;
  clearHostiles(true);                             // its Flitters and shots go with it
}

// ---------- solar flare (b18): a cosmic event in boss fights (ENEMY_DATA.flare) ----------
// The sky glows from one edge (the warning), then a white flash stuns the boss for a few seconds.
const FLARE = ENEMY_DATA.flare;
let flare = null;                                  // { boss, t: s to the next one, warn: s of warning left, side, flash }
function updateFlare(b, dt) {
  if (!FLARE || state !== "play") return;
  if (!flare || flare.boss !== b) flare = { boss: b, t: rnd(FLARE.first[0], FLARE.first[1]), warn: 0, side: 0, flash: 0 };
  if (flare.flash > 0) flare.flash -= dt;
  if (!b.entered || b.ghost) return;
  if (flare.warn > 0) {
    flare.warn -= dt;
    if (flare.warn > 0) return;
    flare.flash = 0.6; flare.t = rnd(FLARE.gap[0], FLARE.gap[1]);
    if (b.x > -10 && b.x < FW + 10 && b.y > -10 && b.y < PH + 10) b.stun = FLARE.stun;   // it only blinds what is on the field
    sfx.cometBlast(); codexSee("flare"); statPower("solar flare");
    return;
  }
  if ((flare.t -= dt) <= 0) {
    flare.warn = FLARE.warn; flare.side = (Math.random() * 4) | 0;
    bannerText = "SOLAR FLARE"; bannerText2 = ""; bannerTimer = FLARE.warn;
    sfx.comet();
  }
}
// drawn over the field: the warning glow on its edge, then the flash; the stunned boss sparkles
function drawFlare() {
  if (!flare || state === "title") return;
  if (flare.warn > 0 && boss) {
    const k = 1 - flare.warn / FLARE.warn, w = Math.round(6 + k * 40), sd = flare.side, blink = Math.floor(time * 12) % 2 ? 1 : 0.7;
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = (0.1 + k * 0.25) * (1 - i / 4) * blink;
      ctx.fillStyle = i ? "#ffb347" : "#fff3c4";
      const d = Math.round(w * (i + 1) / 4);
      if (sd === 0) ctx.fillRect(0, TOP, FW, d); else if (sd === 1) ctx.fillRect(0, TOP + PH - d, FW, d);
      else if (sd === 2) ctx.fillRect(0, TOP, d, PH); else ctx.fillRect(FW - d, TOP, d, PH);
    }
    ctx.globalAlpha = 1;
  }
  if (flare.flash > 0 && boss) { ctx.globalAlpha = Math.min(0.45, flare.flash); ctx.fillStyle = "#fff8e0"; ctx.fillRect(0, TOP, FW, PH); ctx.globalAlpha = 1; }
  if (boss && boss.stun > 0) {                       // dazed: sparks circle over the hull
    const D = bossDef();
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * 2.1;
      ctx.fillStyle = i % 2 ? "#ffe066" : "#ffffff";
      ctx.fillRect(Math.round(boss.x + Math.cos(a) * (D.w / 2)), Math.round(boss.y - D.h / 2 - 3 + Math.sin(a) * 2) + TOP, 1, 1);
    }
  }
}

// ---------- comets (fast meteors that streak across once, from wave 2) ----------
// Rare: each wave rolls COMET.chance by the waves since the last one, so one comes about every
// 2-4 waves and seldom two waves running. It smashes through medium and small meteors, raiders,
// Flitters and your ship without stopping; a big or XL meteor stops it and both burst (the big one
// straight into small pieces). About 30% are ore-rich: a glowing blue trail, sparks, more gems.
let cometDue = false, cometLeft = 0, lastCometWave = 0, blastRings = [];
const COMET_BLUE = ["#ffffff", "#c8f6ff", "#7fe0ff", "#3fa8ff", "#2a6cff"];
function planComet() {                             // at each new wave: does one come this wave?
  cometTimer = rnd(COMET.delay[0], COMET.delay[1]); cometLeft = 0;
  if (state !== "title" && SEC().comets > 0) {      // a Comet Storm: several, sooner (data/areas.js)
    cometDue = true; cometLeft = SEC().comets - 1; cometTimer = rnd(AREAS.stormGap[0], AREAS.stormGap[1]); return;
  }
  if (cometDue || state === "title" || wave < COMET.fromWave) return;
  const ch = COMET.chance;
  cometDue = Math.random() < ch[clamp(wave - lastCometWave - 1, 0, ch.length - 1)];
}
function launchComet() {
  // aim through a point near the middle, from a random edge, with a warning first
  const side = Math.floor(Math.random() * 4), tx = rnd(FW * 0.25, FW * 0.75), ty = rnd(PH * 0.25, PH * 0.75);
  const x = side === 0 ? -8 : side === 1 ? FW + 8 : rnd(0, FW), y = side === 2 ? -8 : side === 3 ? PH + 8 : rnd(0, PH);
  const a = Math.atan2(ty - y, tx - x), spd = Math.min(COMET.speed + wave * COMET.speedPerWave, COMET.speedMax);
  comets.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, warn: COMET.warn, seed: Math.floor(rnd(0, 9999)), spin: 0, trail: [],
    ore: Math.random() < COMET.oreChance, bossHit: false });
  sfx.comet();
}
function updateComets(dt) {
  if (state === "play" && !clearing && cometDue) {
    cometTimer -= dt;
    if (cometTimer <= 0) {
      cometDue = false; lastCometWave = wave; launchComet();
      if (cometLeft > 0) { cometLeft--; cometDue = true; cometTimer = rnd(AREAS.stormGap[0], AREAS.stormGap[1]); }
    }
  }
  for (const c of comets) {
    if (c.warn > 0) { c.warn -= dt; continue; }
    c.trail.unshift([c.x, c.y]); if (c.trail.length > (c.ore ? 18 : 12)) c.trail.pop();
    c.x += c.vx * dt; c.y += c.vy * dt; c.spin = (c.spin + dt * 20) % SPIN_FRAMES;
    if (c.ore && cometOn(c) && Math.random() < dt * 40)  // ore-rich: blue sparks shed from its surface
      particles.push({ x: c.x + rnd(-3, 3), y: c.y + rnd(-3, 3), vx: -c.vx * 0.15 + rnd(-25, 25), vy: -c.vy * 0.15 + rnd(-25, 25),
        life: rnd(0.2, 0.5), color: COMET_BLUE[(Math.random() * 4) | 0], tw: rnd(0, 9) });
  }
  comets = comets.filter(c => c.warn > 0 || (c.x > -20 && c.x < FW + 20 && c.y > -20 && c.y < PH + 20));
  for (const r of blastRings) r.t += dt;
  blastRings = blastRings.filter(r => r.t < r.life);
}
const cometOn = c => c.warn <= 0 && c.x > -4 && c.x < FW + 4 && c.y > -4 && c.y < PH + 4;
// a comet's impact: a big burst with blue sparkles and a shock ring
function cometBlast(x, y, big = 1) {
  const p = pal();
  explode(x, y, p.rock, Math.round(22 * big), 85); explode(x, y, p.rockHi, Math.round(12 * big), 60); explode(x, y, "#ffffff", Math.round(10 * big), 45);
  for (let i = 0; i < 26 * big; i++) {               // blue sparkles that twinkle as they fly
    const a = Math.random() * Math.PI * 2, v = 95 * (0.2 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.8, color: COMET_BLUE[(Math.random() * COMET_BLUE.length) | 0], tw: rnd(0, 9) });
  }
  blastRings.push({ x, y, t: 0, life: 0.35, r: 22 * big });
  sfx.cometBlast();
}
// the comet is gone: byPlayer scores it; drop: it leaves its gems (when shot, or when it hits a big meteor)
function killComet(c, byPlayer, chargeAbility = true, drop = byPlayer) {
  const x = c.x, y = c.y;
  c.x = c.y = -999; c.warn = 0;
  cometBlast(x, y, c.ore ? 1.4 : 1);
  if (drop) {
    const n = c.ore ? COMET.oreGems : COMET.gems;
    for (let k = 0; k < n; k++) gems.push({ x: wrapX(x + (n > 1 ? rnd(-4, 4) : 0)), y: wrapY(y + (n > 1 ? rnd(-4, 4) : 0)), vx: n > 1 ? rnd(-15, 15) : 0, vy: n > 1 ? rnd(-15, 15) : 0, life: gemLife() });
  }
  if (byPlayer) {
    popup(x, y - 6, addScore(COMET.points, "comet")); statKill("comet");
    medalKill("comet", { x, y }); medal(c.ore ? "ore" : "comet", x, y); pilotEvent("comet");
    if (chargeAbility) chargeSlot1(CFG.charge.comet);
  }
}
// a comet on its way through: meteors, raiders, Flitters and the Harrow (the ship is in collide())
function cometSmash(c) {
  const i = hitRock(wrapX(c.x), wrapY(c.y), 3);
  if (i >= 0) {
    const r = rocks[i];
    if (r.size === 0 || r.size === XL) { shatterRock(i); killComet(c, false, false, true); return; }
    breakRock(i, c.vx * 0.3, c.vy * 0.3);            // medium and small: it smashes through
  }
  for (const e of raiders.slice())
    if (raiderSafe(e) && Math.hypot(wdx(e.x - c.x), wdy(e.y - c.y)) < enemyRadius(e) + 3) { cometBlast(e.x, wrapY(e.y), 0.7); killEnemy(e, false); }
  for (const f of flitters) if (flitHit(f, c.x, c.y, 5)) killFlitter(f, false);
  if (!c.bossHit && boss && boss.entered && bossRect(c.x, c.y, 3)) {   // it can't finish the Harrow off
    c.bossHit = true; cometBlast(c.x, c.y, 0.8);
    hitBoss(Math.min(COMET.bossDamage, boss.hp - 1), c.x, c.y, false);
  }
}

// ---------- Flitters (tiny one-hit moths of light, in flocks) ----------
const FLIT_SAFE = FLIT.safeSecs;    // seconds after entering before a Flitter can hit or be hit (fairness rule)
function spawnFlock() {
  const n = Math.min(FLIT.flockMax, FLIT.flock + Math.max(0, Math.floor((wave - FLIT.fromWave) / FLIT.flockGrowEvery)));
  let ex = 0, ey = 0;
  for (let t = 0; t < 12; t++) {                   // a spot on an edge, well away from the ship
    const side = (Math.random() * 4) | 0;
    ex = side === 0 ? 0 : side === 1 ? FW - 1 : rnd(0, FW); ey = side === 2 ? 0 : side === 3 ? PH - 1 : rnd(0, PH);
    if (!ship || wdist(ex, ey, ship.x, ship.y) > 90) break;
  }
  for (let k = 0; k < n; k++) flitters.push({ x: wrapX(ex + rnd(-10, 10)), y: wrapY(ey + rnd(-10, 10)), vx: 0, vy: 0, ph: rnd(0, 6.3), age: 0 });
  sfx.flock();
}
function updateFlitters(dt) {
  const sp = FLIT.speed + Math.min(FLIT.speedPerWaveMax, wave * FLIT.speedPerWave);
  const chase = ship && ship.alive && ship.warping <= 0 && state === "play";
  for (const f of flitters) {
    f.age += dt; f.ph += dt * 5;
    let tx, ty;
    if (chase) { const dx = wdx(ship.x - f.x), dy = wdy(ship.y - f.y), d = Math.hypot(dx, dy) || 1; tx = dx / d; ty = dy / d; }
    else { tx = Math.cos(f.ph * 0.2); ty = Math.sin(f.ph * 0.2); }
    const wob = Math.sin(f.ph) * 0.9;              // flutter from side to side
    f.vx += ((tx - ty * wob) * sp - f.vx) * Math.min(1, dt * 2);
    f.vy += ((ty + tx * wob) * sp - f.vy) * Math.min(1, dt * 2);
    f.x = wrapX(f.x + f.vx * dt); f.y = wrapY(f.y + f.vy * dt);
  }
  flitters = flitters.filter(f => !f.dead);
  if (state === "play" && !clearing && flitQ > 0) {
    flitTimer -= dt;
    if (flitTimer <= 0) { flitQ--; flitTimer = rnd(FLIT.gap[0], FLIT.gap[1]) + FLIT.gapExtra; spawnFlock(); }
  }
}
function killFlitter(f, byPlayer, chargeAbility = true) {
  if (f.dead) return;
  f.dead = true;
  explode(f.x, f.y, ENEMY_COL.flitter[0], 6, 30);
  if (byPlayer) { const pts = Math.round(FLIT.points * speedMul()); const got = addScore(pts, "flitter"); if (pts > FLIT.points) popup(f.x, f.y - 5, got); statKill("flitter"); prXP(1); medalFlitter(f.x, f.y); if (chargeAbility) chargeSlot1(CFG.charge.flitter); sfx.flit(); }
}
// The boss is down or the wave is over (weapons are off): what is still flying fades out with a
// soft pop. No points, gems, charge or kill in the run stats. bossOnly: just what a boss sent out.
function clearHostiles(bossOnly) {
  let n = 0;
  for (const f of flitters) if (!f.dead && (!bossOnly || f.boss)) {
    f.dead = true; n++;
    explode(f.x, f.y, ENEMY_COL.flitter[2], 5, 18); explode(f.x, f.y, ENEMY_COL.flitter[0], 3, 10);
  }
  flitters = flitters.filter(f => !f.dead);
  // the boss's Mantas (escort, rage wing) go with it: they wrap now (b15), so they would linger (b16)
  for (const e of raiders) if (e.boss) { explode(e.x, e.y, raiderCol(e.kind, pal()), 8, 24); n++; }
  raiders = raiders.filter(e => !e.boss);
  for (const s of eshots) if (s.life > 0 && (!bossOnly || s.k === "boss")) { s.life = 0; explode(s.x, s.y, "#ffffff", 2, 12); }
  eshots = eshots.filter(s => s.life > 0);
  if (!bossOnly) { for (const m of mines) if (m.t < MINE_LIFE) { m.t = MINE_LIFE; explode(m.x, m.y, ENEMY_COL.flitter[0], 3, 12); } mines = []; }
  if (n) sfx.flit();
}
const flitHit = (f, x, y, r) => !f.dead && f.age > FLIT_SAFE && wdist(x, y, f.x, f.y) < r;
