"use strict";
/* NOVA: enemies
   Meteors, raiders, the Harrow boss, comets and Flitters. */

// ---------- meteors ----------
function makeRock(size, x, y, dirHint, iron) {
  const [lo, hi2] = ROCK_SPEED[size];
  const a = dirHint != null ? dirHint + rnd(-MET.aimSpread, MET.aimSpread) : Math.random() * Math.PI * 2;
  const v = rnd(lo, hi2) * SEC().rockSpeed;          // SWIFT ROCKS heat (data/areas.js)
  return { size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, seed: (Math.random() * 6) | 0,
    spin: rnd(0, SPIN_FRAMES), spinV: rockSpin(size), nv: nova ? nova.id : 0,
    iron: !!iron, hp: iron ? IRON_HP[size] : (MET.hp[size] || 1), flash: 0 };
}
const bigRocks = w => Math.min(MET.start + Math.floor((w - 1) / MET.growEvery), MET.max);
// b67: HUGE and COLOSSAL meteors per wave (MET.huge / MET.colossal), before the field-size scale
const giantRocks = (g, w) => w < g.from ? 0 : Math.min(1 + Math.floor((w - g.from) / g.every), g.max);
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
// b67: a chipped HUGE/COLOSSAL meteor flashes one shade lighter
const flashPals = new Map();
function flashPal(p) {
  let q = flashPals.get(p.id);
  if (!q) { q = { id: p.id + "f", rock: p.rockHi, rockHi: "#ffffff", rockLo: p.rock, crater: p.rockLo }; flashPals.set(p.id, q); }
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
// b62 (Connor: meteors spawned around the edges and the aliens flew straight into them): the aliens come in at the
// left and right edges, so meteors keep out of those lanes. A new wave's field is scattered over the middle
// (MET.spawn.field), and refills drift in from the top and bottom bands only. Always away from the ship.
function edgeRock(size, iron, field) {
  const L = MET.spawn || {}, lane = L.laneClear || 0, eb = MET.edgeBand;
  let x, y, tries = 0;
  do {
    if (field) { x = rnd(lane, FW - lane); y = rnd(0, PH); }
    else if (L.sides === false || Math.random() < 0.85) { y = Math.random() < 0.5 ? rnd(0, eb) : rnd(PH - eb, PH); x = rnd(lane, FW - lane); }
    else { x = Math.random() < 0.5 ? rnd(0, eb) : rnd(FW - eb, FW); y = rnd(0, PH); }
  } while (ship && wdist(x, y, ship.x, ship.y) < MET.shipClear + ROCK_SIZES[size] / 2 && tries++ < 30);
  rocks.push(makeRock(size, wrapX(x), wrapY(y), null, iron));
}
const rockTarget = () => Math.round(bigRocks(wave) * crowdK() * SEC().rocks);   // the area and heat scale the field
const bigsOnField = () => rocks.filter(r => isBigRock(r.size)).length;
const waveRaiders = w => isBossWave(w) ? 0 : Math.min(Math.round((RAID.perWave + RAID.perWaveStep * (w - 1)) * crowdK() * SEC().raiders), Math.round(RAID.perWaveMax * SEC().raiders));
// a new wave: the meteors left over stay, and the field is topped up with big ones
function spawnWave(fresh) {
  if (fresh !== false) rocks = [];               // a new game (or the title screen) starts with a fresh field
  const n = rockTarget(), nIron = Math.round(ironRocks(wave) * crowdK());
  const nXL = Math.min(Math.round(xlRocks(wave) * crowdK()), n - nIron);   // a few come as XL
  // b67: from MET.huge.from a big slot or two come as HUGE, from MET.colossal.from one as COLOSSAL (not scaled by
  // field size: the giants are rare on every screen). They take big slots, so the field count stays the same.
  const free = Math.max(0, n - nIron - nXL), nCol = Math.min(giantRocks(MET.colossal, wave), free);
  const nHuge = Math.min(giantRocks(MET.huge, wave), free - nCol), nG = nXL + nHuge + nCol;
  const bigSize = i => i >= n - nCol ? COLOSSAL : i >= n - nCol - nHuge ? HUGE : i >= n - nG ? XL : 0;
  for (let i = bigsOnField(); i < n; i++) edgeRock(bigSize(i), i < nIron && i < n - nG, (MET.spawn || {}).field);
  raidersLeft = waveRaiders(wave); stackT = 0; rockTimer = MET.refill; formWave = rollFormationWave();
  enemyTimer = Math.min(enemyDelay(), RAID.firstDelayMax); planComet(); guardUp = state !== "title" && shipShieldReady(); guardSrc = "ship";
  if (depotPlate && state !== "title") { guardUp = true; guardSrc = "plate"; depotPlate = false; }   // a BARRIER PLATE from a Supply Depot
  boss = null; bossT = state !== "title" && isBossWave(wave) ? BOSS.enterDelay : 0;   // the Harrow comes in every 5th wave
  flitQ = state === "title" ? 0 : flitFlocks(wave) + SEC().flitters; flitTimer = rnd(FLIT.gap[0], FLIT.gap[1]);
  bannerText = (diveOf(wave) && starPos(wave) === 1 ? "DIVE " + diveOf(wave) + "  " : "") + "WAVE " + wave; bannerText2 = raidersLeft ? (formWave ? "FORMATIONS! " : "") + "DOWN " + raidersLeft + " ALIENS" : ""; bannerTimer = 1.6;
  planAlpha();                                     // b65/b81: a mini boss (Gyre, Stalker in turn) leads waves 3, 6, 8, 11, 13 ...; other waves may get a big elite (game/alphas.js)
  startEvent();                                    // b38: the sector's event, if its gate carried one (game/events.js)
}
// keep some meteors around: a big one drifts in now and then while the field is thin
function updateRockField(dt) {
  if (state !== "play" || clearing) return;
  rockTimer -= dt;
  if (rockTimer > 0) return;
  rockTimer = MET.refill;
  if (bigsOnField() < Math.ceil(rockTarget() * MET.thinShare) && rocks.length < rockTarget() * MET.maxPieces) edgeRock(refillSize(), wave >= IRON_WAVE && Math.random() < MET.refillIron);
}
// what size a refill meteor comes as: mostly big, sometimes XL, rarely HUGE or COLOSSAL (b67)
function refillSize() {
  const u = Math.random(), C = MET.colossal, H = MET.huge;
  if (wave >= C.from && u < C.refill) return COLOSSAL;
  if (wave >= H.from && u < C.refill + H.refill) return HUGE;
  return wave >= MET.xlFromWave && Math.random() < MET.refillXL ? XL : 0;
}
// break meteor i into its pieces (MET.split: some pieces only have a chance) or crumble a small one; returns the new pieces
function breakRock(i, hitVX, hitVY) {
  const r = rocks[i];
  rocks.splice(i, 1);
  const p = pal(), kids = [];
  const t = rockTier(r.size);
  explode(r.x, r.y, p.rock, 8 + (2 - t) * 6, 30 + Math.max(t, 0) * 15);
  explode(r.x, r.y, p.rockHi, 4 + (2 - t) * 3, 20 + Math.max(t, 0) * 10);
  if (t <= 0) sfx.big(); else if (t === 1) sfx.mid(); else sfx.small();
  if (r.size !== SMALL) {
    const dir = Math.atan2(r.vy + (hitVY || 0) * MET.hitPush, r.vx + (hitVX || 0) * MET.hitPush);
    const sizes = rockPieces(r.size), n = sizes.length, off = r.size >= HUGE ? ROCK_SIZES[r.size] / 4 : 0;
    sizes.forEach((kid, k) => {
      const a = n < 2 ? dir : dir + MET.splitAngle * (2 * k / (n - 1) - 1);   // spread evenly across +-splitAngle
      const c = makeRock(kid, wrapX(r.x + Math.cos(a) * off), wrapY(r.y + Math.sin(a) * off), a, r.iron); rocks.push(c); kids.push(c);
    });
    if (n < (MET.split[r.size] || []).length) explode(r.x, r.y, p.rockLo, 10, 24);   // a piece crumbled to dust
  } else if (Math.random() < gemChance() * SEC().gems * breakGemMul) {
    gems.push({ x: r.x, y: r.y, vx: r.vx * 0.3, vy: r.vy * 0.3, life: gemLife() });
  }
  return kids;
}
// a big or XL meteor bursts straight into small pieces (a comet hit it): no points
function shatterRock(i) {
  const r = rocks[i], p = pal(), n = MET.shatterPieces[r.size] || 4, a0 = rnd(0, Math.PI * 2);
  rocks.splice(i, 1);
  explode(r.x, r.y, p.rock, 30, 70); explode(r.x, r.y, p.rockHi, 14, 50);
  sfx.big();
  for (let k = 0; k < n; k++) {
    const a = a0 + k * Math.PI * 2 / n, d = ROCK_SIZES[r.size] / 4;
    const c = makeRock(SMALL, wrapX(r.x + Math.cos(a) * d), wrapY(r.y + Math.sin(a) * d), a, r.iron);
    c.vx *= MET.shatterSpeed; c.vy *= MET.shatterSpeed; rocks.push(c);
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
    if (r.spat > 0 && (r.spat -= dt) <= 0) { r.vx *= r.spatKeep || 0.25; r.vy *= r.spatKeep || 0.25; }   // b76: a spat-back meteor slows to a drift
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
        T.turn = rnd(RAID.turnGap[0], RAID.turnGap[1]);
        const sp = Math.abs(e.vx), choice = Math.random();
        T.vy = choice < 0.33 ? -sp * RAID.turnSlant : choice < 0.66 ? sp * RAID.turnSlant : 0;
      }
    }
    e.vy = T.vy;
    return true;                                   // true: fires with its def.fire
  },
  weave(e, R, dt) { return RAIDER_AI.cruise(e, R, dt); },
  // b62 THE VETCH HIVE (ENEMY_DATA.enemies[].move): steers toward a goal point that circles your ship inside its
  // range band and drifts on smooth noise; darts and glides; flocks, flanks and gives meteors room; may jink
  // a shot. Turn rate and acceleration are capped, so every move is a curve and none repeats.
  hive(e, R, dt, toShip, live) {
    const M0 = R.move || {}, mv = hiveInit(e, M0), swarm = swarmOf(e), SW = swarm ? M0.swarm : null, M = SW ? swarmMove(M0) : M0;
    const RLY = swarm && swarm.rally && SWARM.rally, joinS = !swarm && e.in && live && !e.lead && !e.cmd && SWARM.draw && swarms[e.kind];   // b83: an Overseer's rally; a swarm draws in its kin
    if (e.scat > 0) e.scat -= dt;
    let gx, gy;
    if (!e.in) { const v = e.ent === "top" || e.ent === "bottom"; gx = v ? e.x : FW / 2; gy = v ? PH / 2 : e.y; }   // flying in: straight onto the field (not the short way round the wrap)
    else if (live) {
      const dx = wdx(e.x - ship.x), dy = wdy(e.y - ship.y);
      const a = Math.atan2(dy, dx) + (SW ? swarm.side : mv.side) * (M.orbit || 0.5) + hiveNoise(mv, M) * (M.wander || 0);
      const band = SW && SW.band ? (mv.sband = mv.sband || rnd(SW.band[0], SW.band[1])) : mv.band;
      gx = ship.x + Math.cos(a) * band; gy = ship.y + Math.sin(a) * band;
      if (SW && SW.sweep && swarm.tx != null) { gx = e.x + wdx(swarm.tx - e.x); gy = e.y + wdy(swarm.ty - e.y); }   // b83: a school flies its sweep
      if (SW) { const k = Math.min(0.9, SW.coh * (RLY ? RLY.coh : 1)); gx += wdx(swarm.x - e.x) * k; gy += wdy(swarm.y - e.y) * k; }   // b70: the swarm packs together
      else if (joinS && !(e.scat > 0) && !(e.rg > 0)) { gx = e.x + wdx(joinS.x - e.x); gy = e.y + wdy(joinS.y - e.y); }   // b83: fly in to join it
      if (M.pack) { const P = packMiddle(e); if (P) { gx += wdx(P.x - gx) * M.pack; gy += wdy(P.y - gy) * M.pack; } }   // b71: a Mender stays near the pack
      if (e.rg > 0) { const G = regroupGoal(e, mv, dx, dy); gx = G.x; gy = G.y; }   // b71: wounded: pull back first
    } else { const a = Math.atan2(e.vy, e.vx) + hiveNoise(mv, M) * 1.5; gx = e.x + Math.cos(a) * 60; gy = e.y + Math.sin(a) * 60; }
    let ux = e.in ? wdx(gx - e.x) : gx - e.x, uy = wdy(gy - e.y);   // flying in: straight across, never round the wrap
    const d = Math.hypot(ux, uy) || 1; ux /= d; uy /= d;
    if (M.weave) {                                  // its own weave, width and rhythm drifting over time
      const w = Math.sin(mv.wph) * mv.wamp * (0.75 + 0.25 * Math.sin(e.age * 0.37 + mv.p[2]));
      mv.wph += dt * mv.wrate; const c = Math.cos(w), s = Math.sin(w); [ux, uy] = [ux * c - uy * s, ux * s + uy * c];
    }
    [ux, uy] = hiveSteer(e, M, ux, uy);
    // b70: a Drone flock darts and glides as one (flock.sync: the group shares one rhythm)
    const rh = M.flock && M.flock.sync && e.grp ? (e.grp.rh = e.grp.rh || { burst: false, bt: rnd(0.2, 1) }) : mv;
    const sp = R.speed * hiveRhythm(rh, M, dt) * (SW ? SW.speed * (RLY ? RLY.speed : 1) : joinS && !(e.scat > 0) ? SWARM.draw.speed : 1) * (e.rg > 0 ? REGROUP.speed : 1) * (d < 18 ? 0.6 + d / 45 : 1);
    hiveMove(e, M, ux * sp, uy * sp, dt);
    if (e.fired) { e.fired = false; if (M.relocate && live) { const s = Math.random() < 0.5 ? 1 : -1; e.vx += -Math.sin(toShip) * s * M.relocate; e.vy += Math.cos(toShip) * s * M.relocate; } }
    hiveJink(e, R, M, mv, dt);
    e.x += e.vx * dt; e.y = wrapY(e.y + e.vy * dt);
    return true;
  },
  // b62 RAVAGER: hunts you like the Lancer did (b14: no dash), but in a burst/glide rhythm with a drifting weave,
  // flanking if another Ravager is up; close in it opens its mandibles (tell), then LUNGES, turning slowly
  ravager(e, R, dt, toShip, live) {
    const M = R.move || {}, L = M.lunge, mv = hiveInit(e, M);
    if (!e.in && live) toShip = Math.atan2(ship.y - e.y, ship.x - e.x);
    e.tell = false;
    if ((raiderOn(e) || !e.in) && e.age > (R.huntAfter || 0) && live) {
      const dist = wdist(e.x, e.y, ship.x, ship.y);
      let want = toShip;
      if (M.flank && mv.side && dist > 80) {         // pincer: aim beside you until close
        const fx = ship.x - Math.sin(toShip) * mv.side * M.flank, fy = ship.y + Math.cos(toShip) * mv.side * M.flank;
        want = Math.atan2(wdy(fy - e.y), wdx(fx - e.x));
      }
      if (mv.lcool > 0) mv.lcool -= dt;
      const FT = L && L.feint;
      if (mv.peel > 0) {                             // b71: a feint: mandibles shut, it peels off sideways, then comes back
        mv.peel -= dt;
        hiveTurn(e, toShip + mv.side * 1.9, R.chaseTurn * 1.6, R.chaseSpeed * 1.25, R.chaseSpeed * 4, dt);
      } else if (L && mv.lunge > 0) {                // lunging: fast, barely turning
        mv.lunge -= dt; if (mv.lunge <= 0) mv.lcool = rnd(L.cool[0], L.cool[1]);
        hiveTurn(e, want, L.turn, L.speed, L.speed * 6, dt);
      } else if (L && mv.ltell > 0) {                // mandibles open: slows down, aims, red ring
        mv.ltell -= dt; e.tell = true; e.tellK = 1 - mv.ltell / L.tell;
        hiveTurn(e, toShip, R.chaseTurn * 1.5, R.chaseSpeed * 0.45, 200, dt);
        if (mv.feint && e.tellK >= FT.at) {          // the bluff: it was never going to commit
          mv.feint = false; mv.ltell = 0; e.tell = false; mv.peel = FT.peel; mv.lcool = FT.cool; mv.bluffed = true;
        } else if (mv.ltell <= 0) { mv.lunge = L.secs; mv.bluffed = false; e.vx = Math.cos(toShip) * L.speed; e.vy = Math.sin(toShip) * L.speed; }
      } else {
        if (L && mv.lcool <= 0 && dist < L.range && raiderOn(e)) {
          mv.ltell = L.tell; tellSound();
          mv.feint = !!FT && !mv.bluffed && state !== "title" && wave >= FT.fromWave && Math.random() < FT.chance;   // never two bluffs in a row
        }
        if (M.weave) { want += Math.sin(mv.wph) * mv.wamp; mv.wph += dt * mv.wrate; }
        hiveTurn(e, want, R.chaseTurn, R.chaseSpeed * hiveRhythm(mv, M, dt), R.chaseSpeed * 2, dt);
      }
      const [ax, ay] = hiveSteer(e, M, 0, 0);          // meteors and other aliens nudge it aside
      e.vx += ax * 60 * dt; e.vy += ay * 60 * dt;
    }
    e.x += e.vx * dt; e.y = wrapY(e.y + e.vy * dt);
    return false;
  },
  // flies in, then hunts you: it steers straight at you (chaseSpeed px/s, turning chaseTurn rad/s) and
  // rams you. No dash and no gun (b14, Connor). It never leaves (b15).
  lancer(e, R, dt, toShip, live) {
    // b47 (Connor: a Lancer got stuck off screen on a black hole wave): until it has flown onto the screen
    // it steers at the ship straight across the field, not the short way round the wrap (that could point
    // it back out past the edge, where it stopped steering), and it hunts once it is old enough wherever it is
    if (!e.in && live) toShip = Math.atan2(ship.y - e.y, ship.x - e.x);
    if ((raiderOn(e) || !e.in) && e.age > (R.huntAfter || 0) && live) {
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
    e.x = b.x + Math.cos(a) * r; e.y = b.y + Math.sin(a) * r * (RL.squash || 0.8); e.vx = -Math.sin(a); e.vy = 0; e.in = true;
    return false;
  },
  // b23: a Spindle pylon sits where the dash left it (game/bosses.js); gone with the Spindle
  pylon(e) {
    if (!boss || boss.kind !== "spindle") e.gone = true;
    return false;
  },
};
const raiderDef = kind => ENEMIES[kind] || ENEMIES.manta;
// ---------- b62 the Vetch hive: shared steering helpers ----------
function hiveInit(e, M) {
  if (e.mv) return e.mv;
  const w = M.weave, mv = e.mv = { band: M.band ? rnd(M.band[0], M.band[1]) : 0, side: Math.random() < 0.5 ? -1 : 1,
    f: [rnd(0.6, 1.1), rnd(1.3, 2.1)], p: [rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)], t: rnd(0, 50),
    burst: false, bt: rnd(0.2, 1), jc: rnd(0.5, 1.5), lcool: 0.5, ltell: 0, lunge: 0,
    wph: rnd(0, 6.3), wamp: w ? rnd(w.amp[0], w.amp[1]) : 0, wrate: w ? rnd(w.rate[0], w.rate[1]) : 0 };
  if (M.pincer) {                                  // circle (or flank) you from the side its kin aren't on
    let n = 0; for (const o of raiders) if (o !== e && o.kind === e.kind && o.mv) n += o.mv.side;
    if (n) mv.side = n > 0 ? -1 : 1;
  }
  if (e.grp) { e.grp.side = e.grp.side || mv.side; mv.side = e.grp.side; }   // a flock circles one way
  return mv;
}
// smooth random drift in -1..1: two sines at unrelated speeds, so it never repeats
const hiveNoise = (mv, M) => { const t = mv.t + (M.wanderRate || 0.4) * time * 3; return Math.sin(t * mv.f[0] + mv.p[0]) * 0.6 + Math.sin(t * mv.f[1] + mv.p[1]) * 0.4; };
// burst and glide: returns this moment's speed factor
function hiveRhythm(mv, M, dt) {
  if (!M.burst) return 1;
  if (mv.rt === time) return mv.burst ? M.burst[0] : M.glide[0];   // b70: a shared rhythm ticks once a frame
  mv.rt = time; mv.bt -= dt;
  if (mv.bt <= 0) { mv.burst = !mv.burst; const B = mv.burst ? M.burst[1] : M.glide[1]; mv.bt = rnd(B[0], B[1]); }
  return mv.burst ? M.burst[0] : M.glide[0];
}
// adds room from meteors and other aliens (and a flock's pull) to a wanted heading (ux, uy)
function hiveSteer(e, M, ux, uy) {
  let ax = 0, ay = 0;
  const look = M.avoid || 0;
  if (look && e.in) for (const r of rocks) {
    const room = ROCK_SIZES[r.size] / 2 + enemyRadius(e) + look, dx = wdx(e.x - r.x), dy = wdy(e.y - r.y), d = Math.hypot(dx, dy);
    if (d < room && d > 0.01) { const k = (room - d) / room * 2.2; ax += dx / d * k; ay += dy / d * k; }
  }
  const sep = M.sep || 0;
  let cx = 0, cy = 0, hx = 0, hy = 0, n = 0;
  for (const o of raiders) {
    if (o === e || o.relay || o.pylon) continue;
    const dx = wdx(e.x - o.x), dy = wdy(e.y - o.y), d = Math.hypot(dx, dy);
    if (sep && d < sep && d > 0.01) { const k = (sep - d) / sep; ax += dx / d * k; ay += dy / d * k; }
    if (M.flock && e.grp && o.grp === e.grp) { cx += dx; cy += dy; hx += o.vx; hy += o.vy; n++; }
  }
  if (n) {                                         // flock: toward the middle of its group, matching heading
    const cd = Math.hypot(cx, cy) || 1, hd = Math.hypot(hx, hy) || 1;
    ax += -cx / cd * M.flock.coh * Math.min(1, cd / n / 30); ay += -cy / cd * M.flock.coh * Math.min(1, cd / n / 30);
    ax += hx / hd * M.flock.ali * 0.5; ay += hy / hd * M.flock.ali * 0.5;
  }
  if (!ux && !uy) return [ax, ay];
  const vx = ux + ax, vy = uy + ay, l = Math.hypot(vx, vy) || 1;
  return [vx / l, vy / l];
}
// turn the velocity toward (wx, wy) at most M.turn rad/s, and change speed at most M.accel px/s/s
function hiveMove(e, M, wx, wy, dt) {
  hiveTurn(e, Math.atan2(wy, wx), M.turn || 2.5, Math.hypot(wx, wy), M.accel || 90, dt);
}
function hiveTurn(e, want, turn, speed, accel, dt) {
  const sp = Math.hypot(e.vx, e.vy), cur = sp > 0.01 ? Math.atan2(e.vy, e.vx) : want;
  const a = cur + clamp(Math.atan2(Math.sin(want - cur), Math.cos(want - cur)), -turn * dt, turn * dt);
  const v = sp + clamp(speed - sp, -accel * dt, accel * dt);
  e.vx = Math.cos(a) * v; e.vy = Math.sin(a) * v;
}
// a main-gun shot about to hit: maybe sidestep it (never seeking shots or abilities)
function hiveJink(e, R, M, mv, dt) {
  const J = M.jink;
  if (!J || !e.in || state !== "play" || wave < J.fromWave) return;
  if (mv.jc > 0) { mv.jc -= dt; return; }
  const r = enemyRadius(e) + 3;
  for (const s of shots) {
    if (!s.g || (s.c && s.c.seek) || (s.w && s.w.seek) || s.life <= 0) continue;
    const dx = wdx(e.x - s.x), dy = wdy(e.y - s.y), v2 = s.vx * s.vx + s.vy * s.vy;
    if (dx * dx + dy * dy > 45 * 45 || !v2) continue;
    const t = (dx * s.vx + dy * s.vy) / v2;
    if (t <= 0 || t > 0.3) continue;
    const mx = dx - s.vx * t, my = dy - s.vy * t, md = Math.hypot(mx, my);
    if (md > r) continue;
    if (Math.random() < J.chance) {                // sidestep away from the shot's line
      const v = Math.sqrt(v2), px = md > 0.1 ? mx / md : -s.vy / v, py = md > 0.1 ? my / md : s.vx / v;
      e.vx += px * J.speed; e.vy += py * J.speed; mv.jc = J.cool; e.jinked = 0.25;
    } else mv.jc = J.cool * 0.4;                    // it saw this one coming and didn't react: no second roll right away
    return;
  }
}
// ---------- b71 REGROUP and MENDERS ----------
const REGROUP = ENEMY_DATA.regroup || { castes: [] };
// the middle of the other aliens (not Menders, relays or pylons), or null
function packMiddle(e) {
  let cx = 0, cy = 0, n = 0;
  for (const o of raiders) if (o !== e && o.in && !o.relay && !o.pylon && !raiderDef(o.kind).mend) { cx += wdx(o.x - e.x); cy += wdy(o.y - e.y); n++; }
  return n ? { x: wrapX(e.x + cx / n), y: wrapY(e.y + cy / n) } : null;
}
// a hit that it lived through (hp went down): pull back for a moment
function regroupCheck(e, R, dt) {
  if (e.rg > 0) e.rg -= dt;
  if (e.rgCool > 0) e.rgCool -= dt;
  const was = e.hpSeen; e.hpSeen = e.hp;
  if (was == null || e.hp >= was || e.hp <= 0 || e.lead || e.cmd || state !== "play" || wave < REGROUP.fromWave || !REGROUP.castes.includes(e.kind) || e.rgCool > 0) return;
  e.rg = REGROUP.secs; e.rgCool = REGROUP.cool;
}
// where a wounded alien heads: the nearest Mender, else the pack's middle, else away from you
function regroupGoal(e, mv, dx, dy) {
  let best = null, bd = 1e9;
  for (const o of raiders) if (o !== e && raiderDef(o.kind).mend) { const d = wdist(o.x, o.y, e.x, e.y); if (d < bd) { bd = d; best = o; } }
  if (!best) { const P = packMiddle(e); if (P && wdist(P.x, P.y, ship.x, ship.y) > 60) best = P; }
  if (best) return { x: best.x, y: best.y };
  const d = Math.hypot(dx, dy) || 1, far = (mv.band || 100) * REGROUP.away;
  return { x: ship.x + dx / d * far, y: ship.y + dy / d * far };
}
// how much an alien has lost that a Mender can grow back
const mendNeed = o => (o.hp0 || o.hp) - o.hp;
function mendTick(e, R, dt) {
  const MD = R.mend;
  if (e.mendT > 0) e.mendT -= dt;
  if (e.mendCool == null) e.mendCool = rnd(MD.first[0], MD.first[1]);
  if ((e.mendCool -= dt) > 0 || !e.in || state !== "play") return;
  let best = null, need = 0;
  for (const o of raiders) {
    if (o === e || o.relay || o.pylon || o.hp <= 0 || !o.in) continue;
    const n = mendNeed(o);
    if (n > need && wdist(o.x, o.y, e.x, e.y) < MD.range) { need = n; best = o; }
  }
  e.mendCool = best ? MD.every : 0.4;
  if (!best) return;
  best.hp++; best.hpSeen = best.hp; best.shl = shellLeft(best);   // its plate grows back quietly (no crack fx)
  e.mendTo = best; e.mendT = MD.beam;
  spark(best.x, wrapY(best.y), ENEMY_COL.mender[0], 8, 25, 0.4); tone(880, 0.08, "sine", 0.025, 1320);
}
// ---------- b70/b83 SWARMS (move.swarm on any hive caste; ENEMY_DATA.swarms for rally, bonus, draw) ----------
// Stingers (b70): 3 or more in range pack up, circle you as one and fire in volleys.
// Drones (b83): 4 or more school up and sweep across your path; a kill scatters them.
const SWARM = ENEMY_DATA.swarms || {};
let swarms = {};                                   // kind -> { kind, side, x, y, n, vt (volleys), tx, ty, st (sweeps), rally, kill, kc }
const swarmCool = {};                              // kind -> time a new swarm may form again
const SWARM_KINDS = Object.keys(ENEMIES).filter(k => ENEMIES[k].move && ENEMIES[k].move.swarm);
const swarmOf = e => e.swarm ? swarms[e.kind] || null : null;
const swarmCache = new Map();
const swarmMove = M => { let m = swarmCache.get(M); if (!m) { m = Object.assign({}, M, { sep: M.swarm.sep, orbit: M.swarm.orbit || M.orbit }); swarmCache.set(M, m); } return m; };
// a living rally caste (Overseer) close enough to (x, y) to boost a swarm there, or null
function swarmRally(x, y) {
  const RL = SWARM.rally;
  if (!RL) return null;
  for (const o of raiders) if (o.kind === RL.kind && o.in && o.hp > 0 && wdist(o.x, o.y, x, y) < RL.range) return o;
  return null;
}
function updateSwarms(dt, live) { for (const k of SWARM_KINDS) updateSwarm(k, dt, live); }
function updateSwarm(kind, dt, live) {
  const SW = ENEMIES[kind].move.swarm, RL = SWARM.rally;
  const st = live && wave >= (SW.fromWave || 1) ? raiders.filter(e => e.kind === kind && e.in && !e.lead && !e.cmd && !(e.scat > 0)) : [];
  const within = r => st.filter(e => wdist(e.x, e.y, ship.x, ship.y) < r);
  const mid = m => { let cx = 0, cy = 0; for (const e of m) { cx += wdx(e.x - ship.x); cy += wdy(e.y - ship.y); } return { x: wrapX(ship.x + cx / (m.length || 1)), y: wrapY(ship.y + cy / (m.length || 1)) }; };
  const was = swarms[kind];
  let S = was;
  if (!st.length) S = null;
  else if (!S) {
    const n = within(SW.range);
    if (n.length >= SW.need - (RL ? RL.need : 0) && time >= (swarmCool[kind] || 0)) {
      const c = mid(n), rally = swarmRally(c.x, c.y);
      if (n.length >= SW.need - (rally ? RL.need : 0)) {   // it forms: they all circle the way most of them already were
        const side = n.reduce((t, e) => t + (e.mv ? e.mv.side : 0), 0) >= 0 ? 1 : -1;
        S = { kind, side, x: c.x, y: c.y, n: 0, vt: SW.firstVolley || 0, volley: !!SW.volley, quiet: !!SW.quiet, st: 0, rally, kill: -9 };
        if (SW.call) popup(c.x, c.y - 6, SW.call);
        if (SW.callSound) tellSound();
      }
    }
  } else if (within(SW.range * SW.hold).length < SW.keep) S = null;
  swarms[kind] = S;
  const mem = S ? within(SW.range * SW.hold) : [];
  for (const e of raiders) if (e.kind === kind) e.swarm = mem.includes(e);
  if (was && !S) swarmEnd(was, SW);
  if (!S) return;
  const c = mid(mem); S.x = c.x; S.y = c.y; S.n = mem.length;
  S.rally = swarmRally(S.x, S.y);
  if (SW.sweep) {                                  // b83: a school sweeps across your path, pass after pass
    const W = SW.sweep;
    S.st -= dt;
    if (S.st <= 0 || S.tx == null || wdist(S.x, S.y, S.tx, S.ty) < W.near) {
      const px = ship.x + ship.vx * W.lead, py = ship.y + ship.vy * W.lead, dx = wdx(px - S.x), dy = wdy(py - S.y), d = Math.hypot(dx, dy) || 1;
      S.side = -S.side; const miss = rnd(W.miss[0], W.miss[1]) * S.side;
      S.tx = wrapX(px + dx / d * W.pass - dy / d * miss); S.ty = wrapY(py + dy / d * W.pass + dx / d * miss); S.st = W.secs;
    }
  }
  if (S.volley) {                                  // volleys: the swarm's shots come together, one after another ripple s apart, each with its full tell
    S.vt -= dt;
    if (S.vt <= 0) {
      S.vt = rnd(SW.volley[0], SW.volley[1]) * fireSlow();
      mem.forEach((e, k) => { e.shoot = tellSecs(ENEMIES[kind].fire) + k * SW.ripple; e.told = false; });
    }
  }
}
// a swarm is over: its members go back to their own timing; broken by a kill just now, it pays the SCATTERED bonus
function swarmEnd(S, SW) {
  for (const e of raiders) if (e.kind === S.kind) { e.swarm = false; if (e.shoot > 50) e.shoot = rnd(0.4, 0.9); }
  swarmCool[S.kind] = time + (SW.reform || 0);
  if (time - S.kill > 0.6 || state !== "play") return;
  const B = SWARM.bonus;
  if (!B) return;
  popup(S.x, S.y - 6, B.text || "SCATTERED");
  const n = Math.round((B.gems || 0) * SEC().gems);
  for (let k = 0; k < n; k++) gems.push({ x: wrapX(S.x + rnd(-5, 5)), y: wrapY(S.y + rnd(-5, 5)), vx: rnd(-20, 20), vy: rnd(-20, 20), life: gemLife() });
  if (S.kc && B.charge) chargeSlot1(CFG.charge.raider * B.charge);
  spark(S.x, S.y, "#ffffff", 10, 45, 0.4); tone(660, 0.1, "square", 0.03, 1320);
}
// one of a swarm died (called before it leaves raiders): mark the kill; a school (move.swarm.scatter) breaks up at once
function swarmKilled(e, byPlayer, chargeAbility) {
  const S = swarmOf(e);
  if (!S) return;
  if (byPlayer) { S.kill = time; S.kc = chargeAbility; }
  const SC = ENEMIES[e.kind].move.swarm.scatter;
  if (!SC || !byPlayer) return;
  for (const o of raiders) if (o !== e && o.kind === e.kind && o.swarm) {
    const dx = wdx(o.x - e.x), dy = wdy(o.y - e.y), d = Math.hypot(dx, dy) || 1;
    o.vx += dx / d * SC.kick; o.vy += dy / d * SC.kick; o.scat = SC.secs;
  }
  swarms[e.kind] = null; e.swarm = false;
  swarmEnd(S, ENEMIES[e.kind].move.swarm);
}
let stackT = 0;                                    // seconds since the last raider kill (the wave stacks up: RAID.stackEvery)
const stackExtra = () => Math.min(RAID.stackMax || 0, Math.floor(stackT / (RAID.stackEvery || 1e9)));
const raiderMax = () => boss || bossT > 0 ? 0 : Math.min(RAID.atOnce.find(([w]) => wave >= w)[1] + diveRules(wave).atOnce + Math.floor(crowdK() - 1) + (formWave ? FORM.extraAtOnce : 0) + stackExtra(), Math.max(raiders.length, raidersLeft));   // never more than the wave still needs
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
  const R = raiderDef(kind), spd = R.speed;
  if (state !== "title") { codexSee("vetch"); if (ENEMIES[kind].lore && !ENEMIES[kind].bossOnly) codexSee("caste." + kind); }   // b71: new castes get a Codex page
  // group raiders (Drones, Weavers) may come as a group
  let n = 1;
  if (R.group) {
    if (wave >= RAID.groupWave && Math.random() < RAID.groupChance) n = wave >= RAID.group3Wave && Math.random() < RAID.group3Chance ? 3 : 2;
    n = Math.max(1, Math.min(n, raiderMax() - raiders.length));
  }
  const grp = n > 1 ? { turn: rnd(0.8, 1.8), vy: 0, t: -1 } : null, GS = RAID.groupSpacing;
  // b63 (Connor: you could guard one side, since your shots wrap to the other): aliens come in from all four
  // edges, and a group may split up and come from different edges at once (RAID.entry)
  const EN = RAID.entry || {}, split = n > 1 && Math.random() < (EN.splitGroup || 0);
  let P = entrySpot(), used = [P.side];
  for (let k = 0; k < n; k++) {
    if (k && split) { P = entrySpot(used); used.push(P.side); }
    const o = split ? 0 : k, side = (o % 2 ? 1 : -1) * Math.ceil(o / 2) * GS;
    // side-edge entries trail off screen behind the first; top/bottom ones spread along the edge (never past it: y wraps)
    const x = P.horiz ? P.x - P.dx * o * GS : wrapX(P.x + side), y = P.horiz ? wrapY(P.y + side) : P.y;
    const e = { kind, x, y, vx: P.dx * spd, vy: P.dy * spd, ent: P.side,
      turn: rnd(0.8, 1.8), shoot: rnd(RAID.firstShot[0], RAID.firstShot[1]) + k * RAID.firstShotStep, age: P.horiz ? -o * GS / spd : 0, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp, hp: R.hp || 1, flash: 0 };
    growShell(e, R);
    raiders.push(e);
  }
  if (n === 1 && Math.random() < eliteChance()) makeElite(raiders[raiders.length - 1]);
}
// b63 SHELLS (Connor: slower aliens can take more than one hit): def.shell {hits, fromWave} adds chitin plates
// that soak hits before the body (after an elite's shield). e.shell = plates it was born with.
function growShell(e, R) {
  const SH = R.shell;
  if (!SH || state === "title" || wave < (SH.fromWave || 1)) return;
  e.shell = SH.hits; e.hp += SH.hits;
}
const shellLeft = e => e.shell ? clamp(e.hp - (raiderDef(e.kind).hp || 1), 0, e.shell) : 0;
// b63: where an alien flies in. Sides are picked by RAID.entry.sides weights (x the edge's length); the axis your
// ship faces (its shots wrap across that one) is picked less (guarded). `not`: sides to avoid (a split group).
// Returns { side, x, y, dx, dy (unit, inward), horiz }.
function entrySpot(not = []) {
  const EN = RAID.entry || { sides: { left: 1, right: 1 } }, W = EN.sides;
  const faceX = ship && ship.alive ? Math.abs(Math.sin(ship.a)) : 0.5;   // 1: nose points left/right
  const g = EN.guarded == null ? 1 : EN.guarded;
  const wt = { left: W.left * PH, right: W.right * PH, top: W.top * FW, bottom: W.bottom * FW };
  if (state !== "title") { wt.left *= faceX > 0.7 ? g : 1; wt.right *= faceX > 0.7 ? g : 1; wt.top *= faceX < 0.3 ? g : 1; wt.bottom *= faceX < 0.3 ? g : 1; }
  for (const k of not) if (Object.values(wt).some((v, i) => v > 0 && Object.keys(wt)[i] !== k)) wt[k] = 0;
  let r = Math.random() * Object.values(wt).reduce((a, b) => a + (b || 0), 0), side = "left";
  for (const k in wt) { r -= wt[k] || 0; if (r < 0) { side = k; break; } }
  if (side === "left" || side === "right") {
    const left = side === "left";
    return { side, horiz: true, x: left ? -10 : FW + 10, y: entryY(left), dx: left ? 1 : -1, dy: 0 };
  }
  const top = side === "top", y = top ? 0.5 : PH - 0.5, inset = top ? RAID.spawnMargin : FW * (EN.bottomInset || 0);   // the bottom corners hold the touch controls
  let best = rnd(inset, FW - inset), room = -1;
  for (let t = 0; t < 12; t++) {                   // clear of meteors, and never right on top of (or under) your ship
    const x = rnd(inset, FW - inset);
    let m = 999;
    for (const rk of rocks) m = Math.min(m, wdist(x, y, rk.x, rk.y) - ROCK_SIZES[rk.size] / 2);
    const sc = ship && ship.alive ? wdist(x, y, ship.x, ship.y) : 999;
    m = Math.min(m, sc - (EN.shipClear || 0) + (RAID.entryClear || 30));
    if (m > (RAID.entryClear || 30)) { best = x; break; }
    if (m > room) { room = m; best = x; }
  }
  return { side, horiz: false, x: best, y, dx: 0, dy: top ? 1 : -1 };
}
// ---------- raider formations (ENEMY_DATA.formation): a commander and its wing ----------
const FORM = ENEMY_DATA.formation;
let formWave = false;                              // this wave sends formations
const rollFormationWave = () => state !== "title" && !isBossWave(wave) && wave >= FORM.fromWave && Math.random() < Math.min(FORM.maxChance, FORM.chance * SEC().elites);
function spawnFormation() {
  const want = (FORM.wings.find(([w]) => wave >= w) || [0, 0])[1];
  const n = Math.min(want, raiderMax() - raiders.length - 1, raidersLeft - raiders.length - 1);
  if (n < 1) return false;
  const L = raiderDef(FORM.leader), left = Math.random() < 0.5, dir = left ? 1 : -1, y0 = entryY(left, 40, 60), back = FORM.spacing * Math.ceil(n / 2);
  const lead = { kind: FORM.leader, x: left ? -10 - back : FW + 10 + back, y: y0, vx: dir * L.speed, vy: 0, turn: rnd(1.2, 2), shoot: rnd(1, 1.6), age: 0, dash: 0, aim: 0,
    leave: false, snd: 0, grp: null, hp: L.hp || 1, flash: 0, cmd: true, hd: left ? 0 : Math.PI };
  growShell(lead, L); raiders.push(lead);
  makeElite(lead, FORM.affixes[Math.floor(Math.random() * FORM.affixes.length)]);
  codexSee("formation");
  const W = raiderDef(FORM.wing);
  for (let k = 1; k <= n; k++) {
    const rank = Math.ceil(k / 2), side = k % 2 ? 1 : -1, ox = -dir * rank * FORM.spacing, oy = side * rank * FORM.spacing * 0.8;
    raiders.push({ kind: FORM.wing, x: lead.x + ox, y: wrapY(y0 + oy), vx: lead.vx, vy: 0, turn: rnd(0.8, 1.8), shoot: rnd(1.2, 2.2) + k * 0.3, age: 0, dash: 0, aim: 0,
      leave: false, snd: k * 0.1, grp: null, hp: W.hp || 1, flash: 0, lead, ox, oy, slot: k, slots: n });
    growShell(raiders[raiders.length - 1], W);
  }
  return true;
}
// a wingman holds its spot behind the commander; false once the commander is gone
function formFly(e, dt) {
  if (!raiders.includes(e.lead)) { e.lead = null; return false; }
  const L = e.lead, SC = FORM.screen;
  if (SC && L.sd != null && L.in && e.in) {        // b71 SCREEN: its slot on an arc between the Overseer and you
    const a = L.sd + (e.slot - (e.slots + 1) / 2) * SC.spread, tx = L.x + Math.cos(a) * SC.r, ty = L.y + Math.sin(a) * SC.r;
    const k = Math.min(1, dt * SC.ease), px = e.x, py = e.y;
    e.x = wrapX(e.x + wdx(tx - e.x) * k); e.y = wrapY(e.y + wdy(ty - e.y) * k);
    e.vx = dt > 0 ? wdx(e.x - px) / dt : L.vx; e.vy = dt > 0 ? wdy(e.y - py) / dt : L.vy;
    return true;
  }
  const h = L.hd || 0, back = Math.abs(e.ox), c = Math.cos(h), s = Math.sin(h);   // b62: the V turns with its Overseer
  e.x = L.x - c * back - s * e.oy; e.y = wrapY(L.y - s * back + c * e.oy); e.vx = L.vx; e.vy = L.vy;
  if (!e.in && L.in) e.in = true;
  if (e.in) e.x = wrapX(e.x);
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
// def.fire.early: before wave early.until its shots are slower
const fireEarly = F => F.early && wave < F.early.until && state !== "title";
// b62 (Connor: the Needle's glow was hard to see; only deadly castes get one): fire.tell = s of the red ring, every wave
const tellSecs = F => state === "title" ? 0 : F.tell || 0;
function tellSound() { if (state === "play") tone(520, 0.14, "triangle", MUSIC.hive.tellVol, 1300); }
// a lane to fly in on: a height at the left/right edge with no meteor in the way (Connor: they flew into meteors)
function entryY(left, top = RAID.spawnMargin, bottom = RAID.spawnMargin) {
  let best = rnd(top, PH - bottom), room = -1;
  for (let t = 0; t < 10; t++) {
    const y = rnd(top, PH - bottom), x = left ? 0 : FW;
    let m = 999;
    for (const r of rocks) m = Math.min(m, wdist(x, y, r.x, r.y) - ROCK_SIZES[r.size] / 2);
    if (m > (RAID.entryClear || 30)) return y;
    if (m > room) { room = m; best = y; }
  }
  return best;
}
// a raider's gun (def.fire): aim "player" (with a spread that can tighten) or "random"
function raiderFire(e, R, toShip) {
  const F = R.fire || {};
  const S = swarmOf(e);
  e.shoot = S && S.volley ? 99 : rnd(F.gap[0], F.gap[1]) * fireSlow(); e.fired = true;   // b70: a swarming Stinger waits for the swarm's next volley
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
    if (enemyTimer <= 0) { spawnEnemy(); enemyTimer = enemyDelay() * (raiders.length > 1 ? RAID.crowdedDelay : 1); }
  }
  const live = ship && ship.alive && state === "play";
  if (state === "play" && !clearing) stackT += dt;
  updateSwarms(dt, live);                          // b70/b83: Stinger swarms, Drone schools
  for (const e of raiders) {
    if (e.escort && escortFly(e)) continue;      // still flying in beside the Harrow
    e.age += dt;
    const R = raiderDef(e.kind);
    const toShip = live ? Math.atan2(wdy(ship.y - e.y), wdx(ship.x - e.x)) : 0;
    const ai = RAIDER_AI[R.ai] || RAIDER_AI.cruise;
    if (e.hp0 == null) e.hp0 = e.hp;               // b71: what it was born with (a Mender never mends past it)
    regroupCheck(e, R, dt);                        // b71: hit and still alive? pull back to the pack for a moment
    const fires = e.lead && formFly(e, dt) ? true : ai(e, R, dt, toShip, live);   // a wingman flies in formation
    if (R.mend) mendTick(e, R, dt);                // b71: a Mender threads its tendril into the wounded
    if (e.broken > 0) { e.broken -= dt; e.shoot = Math.max(e.shoot, 0.2); }    // a broken wing holds its fire
    if (e.swarm && swarms[e.kind] && swarms[e.kind].quiet) e.shoot = Math.max(e.shoot, 0.4);   // b83: a Drone school doesn't shoot
    if (R.ai !== "ravager") e.tell = false;
    if (e.cmd) {                                   // b62: its wing's V turns with it, smoothly
      const h = Math.atan2(e.vy, e.vx), d = Math.atan2(Math.sin(h - (e.hd || 0)), Math.cos(h - (e.hd || 0)));
      e.hd = (e.hd || 0) + clamp(d, -1.5 * dt, 1.5 * dt);
      if (FORM.screen && live) {                   // b71: the arc its wing screens on swings toward you, smoothly
        const sd = e.sd == null ? toShip : e.sd;
        e.sd = sd + clamp(Math.atan2(Math.sin(toShip - sd), Math.cos(toShip - sd)), -FORM.screen.turn * dt, FORM.screen.turn * dt);
      }
    }
    if (fires && R.fire && R.fire.gap) {
      e.shoot -= dt;
      // the tell (deadly castes, fire.tell): a red ring grows just before it fires, only once you are in its range
      const TS = tellSecs(R.fire);
      if (live && TS && e.shoot <= TS && raiderOn(e) && !(e.broken > 0) &&
        (!R.fire.range || wdist(e.x, e.y, ship.x, ship.y) <= R.fire.range)) {
        e.tell = true;
        if (!e.told) { e.told = true; e.shoot = Math.max(e.shoot, TS); tellSound(); }   // always the full tell before the shot
        e.tellK = 1 - e.shoot / TS;
      }
      const cvA = e.shoot <= 0 && raiderOn(e) ? evConvoyAim(e, R) : null;   // b38 CONVOY AMBUSH: some shots go at the hauler
      if (cvA != null) { raiderFire(e, R, cvA); e.told = false; }
      else if (e.shoot <= 0 && live && raiderOn(e)) {
        if (R.fire.range && wdist(e.x, e.y, ship.x, ship.y) > R.fire.range) { e.shoot = 0.1; e.told = false; }   // out of range: hold fire, look again soon (and show the full tell again)
        else if (e.told || !tellSecs(R.fire)) { raiderFire(e, R, toShip); e.told = false; }
        else e.shoot = 0.01;                         // came into range right at the trigger: show the tell first
      }
    }
    if (e.elite) eliteFly(e, dt);
    // once it has flown fully onto the screen it wraps round the edges like your ship (b15)
    if (!e.in && e.x > 0 && e.x < FW) e.in = true;
    if (e.in) e.x = wrapX(e.x);
    // b47 watchdog: a raider stuck off screen this long is taken away (not a kill: the wave sends another),
    // so a wave can never hang on one you can't reach
    e.off = raiderOn(e) || e.boss || e.relay || e.pylon ? 0 : (e.off || 0) + dt;
    if (e.off > (RAID.offscreenSecs || 8)) e.gone = true;
    if (e.flash > 0) e.flash -= dt;
    if (e.jinked > 0) e.jinked -= dt;
    if (e.shell && R.guard && shellLeft(e) < e.shell) {   // b70 WEAVER GUARD: with a kin close by, a cracked shell grows back
      const kin = raiders.some(o => o !== e && o.kind === e.kind && wdist(o.x, o.y, e.x, e.y) < R.guard.range);
      e.regrow = kin ? (e.regrow || 0) + dt : 0;
      if (e.regrow >= R.guard.regrow) { e.regrow = 0; e.hp++; e.shl = shellLeft(e); const SC = ENEMY_DATA.shellCol || ["#cbb8ff"]; spark(e.x, wrapY(e.y), SC[0], 6, 20, 0.35); }
    }
    if (e.shell) {                                 // b63: a plate cracked off: chitin chips fly
      const sl = shellLeft(e);
      if (e.shl != null && sl < e.shl) { const SC = ENEMY_DATA.shellCol || ["#cbb8ff", "#6a54a8"]; explode(e.x, wrapY(e.y), SC[0], 8, 40); explode(e.x, wrapY(e.y), SC[1], 6, 25); sfx.chip(); }
      e.shl = sl;
    }
  }
  hiveBeat(dt);
  raiders = raiders.filter(e => !e.gone && (e.in || !((e.vx > 0 && e.x > FW + 12) || (e.vx < 0 && e.x < -12))));   // one that never got on screen is dropped
  for (const m of mines) m.t += dt;
  mines = mines.filter(m => m.t < MINE_LIFE);
}
// b62 THE HIVE HEARTBEAT (Connor: the raiders' engine hums clashed; he wants one low, synced heartbeat): the hums
// are gone and the wave's two-note pulse (game/main.js, MUSIC.beat) is the hive's heartbeat. Every core glows on it.
let hivePulse = 0;
function hiveBeat(dt) { hivePulse = Math.max(0, hivePulse - dt * MUSIC.hive.glowFade); }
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
  swarmKilled(e, byPlayer, chargeAbility);        // b83: a kill in a swarm (a school scatters; SCATTERED bonus)
  raiders = raiders.filter(x => x !== e);
  if (e.relay) relayDown(e);
  if (e.pylon) pylonDown(e);
  if (byPlayer) stackT = 0;
  if (e.cmd) breakFormation(e, byPlayer);
  if (state === "play" && raidersLeft > 0) raidersLeft--;
  if (enemyTimer > RAID.killDelayMax) enemyTimer = RAID.killDelayMax;
}
const raiderCol = kind => (ENEMY_COL[kind] || ENEMY_COL.manta)[0];
function killMine(m, byPlayer) {
  m.t = MINE_LIFE; explode(m.x, m.y, ENEMY_COL.flitter[0], 6, 30);
  if (byPlayer) { popup(m.x, m.y - 6, addScore(MINE_POINTS, "mine")); }
}

// ---------- the Harrow (boss ship, every 5th wave) ----------
// b76 (Connor's boss rework): the Vetch-grown ore tender, the hive's commander. Flies in fast from a random edge with
// a Drone escort, then steers and wanders over the top of the sky (bossWander), now and then gliding to another part
// of it. Its nerve nodes (the b18 relays) feed its shield. It fires one aimed barb at a time, launches Drones from its
// deck, and its one deadly attack, the COMMAND VOLLEY, makes every Drone it commands fire at you at once.
const isBossWave = w => w % BOSS.every === 0;
// the bosses take turns: the Harrow, the Maw, the Spindle, then the Harrow again (ENEMY_DATA.bossOrder)
const BOSS_TYPES = { harrow: BOSS, maw: ENEMY_DATA.maw, spindle: ENEMY_DATA.spindle };
const bossKind = w => { const o = ENEMY_DATA.bossOrder.filter(k => BOSS_TYPES[k]); return o[(Math.max(1, Math.floor(w / BOSS.every)) - 1) % o.length] || "harrow"; };
const bossDef = (b = boss) => BOSS_TYPES[b ? b.kind : "harrow"] || BOSS;
const bossNext = () => bossDef({ kind: bossKind(wave + 1) });
// REGISTRY: what each boss does. spawn(b) sets it up, update(b, dt, rage) moves and attacks,
// draw(b, p, img) is optional (default: its sprite). b.entered: it can be hit once true.
const BOSS_AI = {
  harrow: {
    spawn(b) {
      const H = b.def = harrowDef(b.turn), L = harrowLane(H), out = BOSS.w / 2 + 4, side = (Math.random() * 4) | 0;
      const at = { x: rnd(L[0] + 20, L[1] - 20), y: rnd(L[2], (L[2] + L[3]) / 2) };   // where it arrives
      b.x = side === 2 ? -out : side === 3 ? FW + out : rnd(FW * 0.15, FW * 0.85);
      b.y = side === 0 ? -out : side === 1 ? PH + out : rnd(PH * 0.1, PH * 0.6);
      const d = Math.hypot(at.x - b.x, at.y - b.y) || 1;
      Object.assign(b, { atk: BOSS.firstAttack, at, dx: (at.x - b.x) / d, dy: (at.y - b.y) / d, spd: Math.max(H.enterSpeed, d / H.enterSecs),
        vx: 0, vy: 0, cx: at.x, rt: rnd(H.move.reloc[0], H.move.reloc[1]), vt: 0, shed: 0 });
      if (H.relays) Object.assign(b, { ang: 0, slots: Array(H.relays.n).fill(null), back: Array(H.relays.n).fill(0), gate: b.max * (1 - 1 / H.relays.phases),
        nPlates: Math.min((H.plates || []).length, H.relays.phases - 1) });
      spawnEscort(b);
    },
    update(b, dt, rage) {
      const H = b.def || BOSS, M = H.move, live = ship && ship.alive && state === "play";
      if (!b.entered) {                              // fly in fast to its spot
        const dx = b.at.x - b.x, dy = b.at.y - b.y, d = Math.hypot(dx, dy), step = b.spd * dt;
        if (d <= step) { b.x = b.at.x; b.y = b.at.y; b.entered = true; b.grace = BOSS.contactGrace || 0; b.vx = b.dx * b.spd * 0.3; b.vy = b.dy * b.spd * 0.3; deployRelays(b); }
        else { b.x += dx / d * step; b.y += dy / d * step; }
      } else {                                       // steer and wander in its box; every so often the box moves (a long glide)
        const L = harrowLane(H), half = (L[1] - L[0]) * M.share / 2;
        if ((b.rt -= dt) <= 0) { b.rt = rnd(M.reloc[0], M.reloc[1]); b.cx = harrowRelocate(b, L, half); }
        b.cx = clamp(b.cx, L[0] + half, L[1] - half);
        bossWander(b, M, [b.cx - half, b.cx + half, L[2], L[3]], dt, (rage ? M.rage || 1 : 1) * relaySlow(b), L);
      }
      if (b.slots && b.entered) {                    // its nodes orbit; left fully open too long, it regrows them (not in its last stand)
        b.ang += dt * H.relays.spin;
        if (!relaysUp(b) && !(H.lastStand && b.gate <= 0)) b.back.forEach((t, k) => { if (!b.slots[k] && t > 0 && (b.back[k] -= dt) <= 0) deployRelays(b, k); });
      }
      if (b.vt > 0) {                                // the COMMAND VOLLEY's tell is running
        if (!live) { b.vt = 0; return; }
        b.vt -= dt; b.tellK = 1 - b.vt / H.volley.tell;
        if (b.vt <= 0) harrowVolley(b, H);
        return;
      }
      if (!b.entered || !live) return;
      b.atk -= dt * relaySlow(b);
      if (b.atk > 0) return;
      b.atk = H.shotGap[rage ? 1 : 0];
      if (rage && !b.wing && H.rageWing) { b.wing = true; spawnEscort(b, H.rageWing); }   // half broken: it calls more Drones
      const cyc = rage && H.rageCycle ? H.rageCycle : H.cycle;
      let step = cyc[b.step++ % cyc.length];
      if (step === "volley" && !harrowWing(H).length) step = "launch";       // nobody to command: it launches some instead
      if (step === "launch" && harrowDeck() >= H.deck.cap) step = "shot";
      if (step === "volley") { b.vt = H.volley.tell; b.tellK = 0; tellSound(); }
      else if (step === "launch") harrowLaunch(b, H);
      else { const spd = RAID.shotSpeed * H.shotSpeed * SEC().shotSpeed; bossShot(b, bossAim(b, spd, H.lead), spd); sfx.eshot(); }
    },
    // nerve nodes on living tendrils, its shield ring, the hull with its plates, the core on the heartbeat, the volley tell
    draw(b, p, img) {
      const up = relaysUp(b), H = b.def || BOSS, col = ENEMY_COL.relay;
      if (b.slots) for (const e of b.slots) if (e && raiders.includes(e)) drawTendril(b.x, b.y, e.x, e.y, e.deploy > 0 ? "#ffffff" : col[0], col[1], 1.5);
      if (up) {
        const full = up === H.relays.n;
        if (full || Math.floor(time * (up === 1 ? 6 : 10)) % 3) pixRing(b.x, b.y, H.w / 2 + 4, full && Math.floor(time * 8) % 2 ? "#ffffff" : col[0], 18 * up, 1, time * 0.8, 0, H.relays.squash);
      }
      drawBossBody(b, img);
      if (b.vt > 0) {                                // COMMAND VOLLEY: threads from the core to every Drone it commands, a red ring on each
        const c = bossCore(b), on = Math.floor(b.tellK * 6) % 2 === 0;
        for (const e of harrowWing(H)) { drawTendril(c.x, c.y, e.x, e.y, on ? "#ff3048" : "#ffffff", "#ffffff", 1); drawTell(e.x, e.y, enemyRadius(e), b.tellK); }
        drawTell(c.x, c.y, H.core.r, b.tellK);
      }
      return true;
    },
  },
};
// the Harrow's numbers for this visit: its first fight (turn 1) takes BOSS.first over the rest
// b77: and each return after that takes the next of BOSS.visits (the last one repeats): more nodes, troops and volley
function harrowDef(turn) {
  const V = BOSS.visits || [], extra = turn === 1 ? BOSS.first : turn > 1 && V.length ? V[Math.min(turn - 2, V.length - 1)] : null;
  return extra ? { ...BOSS, ...extra, relays: { ...BOSS.relays, ...(extra.relays || {}) } } : BOSS;
}
// the part of the sky it flies in: [x0, x1, y0, y1] (near the top, clear of the touch controls)
const harrowLane = H => [BOSS.patrolInset, FW - BOSS.patrolInset, BOSS.home, Math.max(BOSS.home + 20, PH * H.move.low)];
// a new place for its box: another third of the lane, leaning away from where you are
function harrowRelocate(b, L, half) {
  const lo = L[0] + half, hi = L[1] - half, spots = [lo, (lo + hi) / 2, hi].filter(x => Math.abs(x - b.cx) > (hi - lo) / 4);
  if (!spots.length) return rnd(lo, hi);
  const sx = ship && ship.alive ? ship.x : FW / 2;
  spots.sort((u, v) => Math.abs(v - sx) - Math.abs(u - sx));    // farthest from you first, but not always
  return Math.random() < 0.6 ? spots[0] : spots[spots.length - 1];
}
// the Drones it commands (its escort, rage wing and deck launches, once they are flying free). b77 volley.all: every
// Drone on screen answers it, at most volley.max, nearest you first
function harrowWing(H = (boss && boss.def) || BOSS) {
  const V = H.volley || {}, w = raiders.filter(e => (V.all || e.boss) && e.kind === BOSS.escort.kind && !e.escort && raiderOn(e) && !e.gone);
  if (!V.max || w.length <= V.max || !ship) return w;
  return w.sort((a, c) => wdist(a.x, a.y, ship.x, ship.y) - wdist(c.x, c.y, ship.x, ship.y)).slice(0, V.max);
}
const harrowDeck = () => raiders.reduce((n, e) => n + (e.deck && !e.gone ? 1 : 0), 0);
// its deck opens under the hull and drops deck.n troops (b77: in turn from deck.kinds) that peel off left and right
function harrowLaunch(b, H) {
  harrowTroops(b, Array.from({ length: Math.min(H.deck.n, H.deck.cap - harrowDeck()) }, () => {
    const K = H.deck.kinds || [BOSS.escort.kind]; return K[(b.launched = (b.launched || 0) + 1) % K.length];
  }));
}
// b77 TROOPS: drop these kinds from its deck (deck launches, and a squad each time a hull phase breaks)
function harrowTroops(b, kinds) {
  kinds.forEach((kind, k) => {
    const R = ENEMIES[kind] || ENEMIES[BOSS.escort.kind], sgn = k % 2 ? 1 : -1;
    raiders.push({ kind, x: b.x + sgn * (6 + (k >> 1) * 5), y: wrapY(b.y + 7), vx: sgn * R.speed * 0.8, vy: R.speed * 0.5, turn: rnd(0.8, 1.8), shoot: rnd(1, 1.6),
      age: RAID.safeSecs, dash: 0, aim: 0, leave: false, snd: k * 0.1, grp: null, hp: R.hp || 1, flash: 0, boss: true, deck: true, in: true });
  });
  if (kinds.length) { explode(b.x, b.y + 7, ENEMY_COL[kinds[0]] ? ENEMY_COL[kinds[0]][0] : "#ffffff", 8 + kinds.length * 2, 30); playSound("eshot"); }
}
// COMMAND VOLLEY: every Drone it commands fires one barb at you at once
function harrowVolley(b, H) {
  const V = H.volley, spd = RAID.shotSpeed * V.speed * SEC().shotSpeed, out = [];
  for (const e of harrowWing(H)) {
    const T = aimPt();                             // b83: a Holo Decoy draws the volley
    let dx = wdx(T.x - e.x), dy = wdy(T.y - e.y);
    if (V.lead) { const t = Math.hypot(dx, dy) / spd * V.lead; dx += T.vx * t; dy += T.vy * t; }
    const a = Math.atan2(dy, dx);
    eshots.push({ x: e.x, y: e.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: RAID.shotLife * ENEMY_DATA.bossShotLife, k: "boss", col: e.kind, barb: 1 });
    out.push(eshots[eshots.length - 1]);
    e.shoot = Math.max(e.shoot, 1);                   // it just fired: no ordinary shot right after
    spark(e.x, e.y, "#ffffff", 4, 20, 0.2);
  }
  const c = bossCore(b); explode(c.x, c.y, "#ff3048", 6, 30);
  if (out.length) sfx.eshot();
  statPower("harrow volley");
}
// ---------- the Harrow's nerve nodes (the b18 shield relays) ----------
// how many nodes fly round it now (b.slots holds each one, null once it is down)
const relaysUp = b => b && b.slots ? b.slots.filter(e => e && raiders.includes(e)).length : 0;
// each node down slows its flying and its attacks (relays.slow each)
const relaySlow = b => b.slots ? 1 - b.def.relays.slow * (b.def.relays.n - relaysUp(b)) : 1;
// send out nodes from the hull: one slot k, or every empty slot (on arrival and at each phase)
function deployRelays(b, k) {
  const RL = b.def && b.def.relays;
  if (!RL || !b.slots) return;
  for (let i = 0; i < RL.n; i++) {
    if (k != null ? i !== k : b.slots[i] && raiders.includes(b.slots[i])) continue;
    if (k == null && b.jam > 0 && i === RL.n - 1) { b.jam--; b.back[i] = RL.respawn; continue; }   // NODE JAMMER (depot intel): one stays home
    const e = { kind: "relay", x: b.x, y: b.y, vx: 0, vy: 0, turn: 9, shoot: 9, age: RAID.safeSecs, dash: 0, aim: 0, leave: false, snd: 9, grp: null,
      hp: RL.hp, flash: 0, boss: true, relay: true, slot: i, deploy: RL.deploy, in: true };
    raiders.push(e); b.slots[i] = e; b.back[i] = 0;
  }
  codexSee("relay");
}
// a node is down (shot, rammed or hit by a comet): its shield drops a step, and it comes back later
function relayDown(e) {
  const b = boss;
  if (!b || !b.slots || b.slots[e.slot] !== e) return;
  b.slots[e.slot] = null; b.back[e.slot] = b.def.relays.respawn;
  const up = relaysUp(b);
  popup(b.x, b.y - 12, up ? "SHIELD " + up + "/" + b.def.relays.n : "SHIELD DOWN!");
  if (!up) { explode(b.x, b.y, ENEMY_COL.relay[0], 18, 50); playSound("bossHit", 0.5); }
}
// a boss shot: aimed, never held back by the raiders' shot limit. b76: a Vetch barb in the boss's own color
function bossShot(b, a, spd) {
  eshots.push({ x: b.x, y: b.y + 3, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: RAID.shotLife * ENEMY_DATA.bossShotLife, k: "boss", col: b.kind, barb: 1 });
  return eshots[eshots.length - 1];
}
// ---------- b76 the shared boss kit: core, plates, tendrils, debris and the break-up ----------
// where its core is (def.core: px from its center); the heartbeat glow and the deadly tell sit there
function bossCore(b) { const C = (b.def || bossDef(b)).core || { x: 0, y: 0 }; return { x: b.x + C.x, y: b.y + C.y }; }
// the hull: its sprite (blinking when hit), its plates still on (def.plates, b.shed torn off so far), the core on the heartbeat
function drawBossBody(b, img) {
  const D = b.def || bossDef(b), x0 = Math.round(b.x - img.width / 2), y0 = Math.round(b.y - img.height / 2) + TOP, p = pal();
  if (b.flash > 0 && Math.floor(time * 30) % 2) ctx.globalAlpha = 0.5;
  ctx.drawImage(img, x0, y0);
  if (D.plates) for (let k = b.shed || 0; k < (b.nPlates || 0); k++) { const P = D.plates[k]; ctx.drawImage(sprite(P.sprite, p, !!P.flip), x0 + P.x, y0 + P.y); }
  ctx.globalAlpha = 1;
  if (D.core && hivePulse > 0) {
    const c = bossCore(b), cx = Math.round(c.x), cy = Math.round(c.y) + TOP;
    ctx.globalAlpha = hivePulse * 0.8; ctx.fillStyle = "#ffffff";
    ctx.fillRect(cx - 2, cy, 5, 1); ctx.fillRect(cx, cy - 2, 1, 5); ctx.fillRect(cx - 1, cy - 1, 3, 3);
    ctx.globalAlpha = 1;
  }
}
// a living tendril from (x0, y0) to (x1, y1): a wavy line of pixels that writhes
function drawTendril(x0, y0, x1, y1, col, col2, amp = 2) {
  const dx = wdx(x1 - x0), dy = wdy(y1 - y0), l = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(l / 2));
  for (let k = 1; k < n; k++) {
    const f = k / n, w = Math.sin(f * Math.PI) * Math.sin(time * 9 + f * 7) * amp;
    ctx.fillStyle = (k + Math.floor(time * 12)) % 4 ? col : col2;
    ctx.fillRect(Math.round(wrapX(x0 + dx * f - dy / l * w)), Math.round(wrapY(y0 + dy * f + dx / l * w)) + TOP, 1, 1);
  }
}
// pieces thrown off a boss (a torn plate, its hull in the break-up): they tumble and fade
let bossBits = [], bossWreck = null;
function throwBit(name, flip, x, y, vx, vy) {
  if (bossBits.length >= 12) bossBits.shift();
  bossBits.push({ name, flip, x, y, vx, vy, a: 0, va: rnd(-5, 5), t: 1.4 });
}
// a phase is broken: the next plate tears off (with chitin chips and a spray of ichor)
function bossShed(b) {
  const D = b.def || bossDef(b);
  if (!D.plates || (b.shed || 0) >= (b.nPlates || 0)) return;
  const P = D.plates[b.shed++], img = sprite(P.sprite, pal(), !!P.flip), body = sprite(D.sprite + "0", pal(), false);
  const x = b.x - body.width / 2 + P.x + img.width / 2, y = b.y - body.height / 2 + P.y + img.height / 2;
  throwBit(P.sprite, !!P.flip, x, y, (x - b.x) * 2.5 + rnd(-10, 10), rnd(-40, -15));
  const SC = ENEMY_DATA.shellCol || ["#cbb8ff", "#6a54a8"], I = ENEMY_DATA.ichor;
  explode(x, y, "#c8ccd6", 10, 40); explode(x, y, SC[0], 6, 30); explode(x, y, I[0], 8, 35);
  sfx.chip(); playSound("bossHit", 0.5);
}
// the boss is down: it shudders and bursts along its body for a moment (looks only: the kill, points and drops are already done)
function startBossWreck(b) {
  const D = bossDef(b);
  bossWreck = { name: D.sprite, x: b.x, y: b.y, w: D.w, h: D.h, t: 0, pop: 0, col: (ENEMY_COL[b.kind] || ENEMY_COL.boss)[0] };
  if (D.plates) for (let k = b.shed || 0; k < (b.nPlates || 0); k++) {   // any plates still on fly off at once
    const P = D.plates[k], img = sprite(P.sprite, pal(), !!P.flip), body = sprite(D.sprite + "0", pal(), false);
    const x = b.x - body.width / 2 + P.x + img.width / 2, y = b.y - body.height / 2 + P.y + img.height / 2;
    throwBit(P.sprite, !!P.flip, x, y, (x - b.x) * 3 + rnd(-15, 15), rnd(-50, -10));
  }
  b.shed = b.nPlates;
}
function updateBossFx(dt) {
  for (const o of bossBits) { o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 60 * dt; o.a += o.va * dt; }
  bossBits = bossBits.filter(o => o.t > 0);
  const W = bossWreck, B = ENEMY_DATA.bossWreck;
  if (!W) return;
  W.t += dt; W.pop -= dt;
  if (W.pop <= 0 && W.t < B.secs) {                // bursts of ichor and core light along the hull
    W.pop = B.every;
    const x = W.x + rnd(-W.w / 2, W.w / 2), y = W.y + rnd(-W.h / 2, W.h / 2), I = ENEMY_DATA.ichor;
    explode(x, y, Math.random() < 0.5 ? I[0] : W.col, 10, 40); explode(x, y, Math.random() < 0.5 ? "#ffffff" : I[1], 5, 25);
    sfx.chip();
  }
  if (W.t >= B.secs) {                             // the last flash: the core goes
    for (let k = 0; k < 3; k++) explode(W.x + rnd(-6, 6), W.y + rnd(-3, 3), k ? ENEMY_DATA.ichor[0] : "#ffffff", 24, 70);
    bossWreck = null;
  }
}
function drawBossFx(p) {
  for (const o of bossBits) {
    const img = sprite(o.name, p, o.flip);
    ctx.globalAlpha = Math.min(1, o.t / 0.5);
    ctx.save(); ctx.translate(Math.round(o.x), Math.round(o.y) + TOP); ctx.rotate(o.a); ctx.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2)); ctx.restore();
  }
  ctx.globalAlpha = 1;
  const W = bossWreck;
  if (!W) return;
  const img = sprite(W.name + (Math.floor(time * 6) % 2), p, false), f = W.t / ENEMY_DATA.bossWreck.secs;
  ctx.globalAlpha = Math.floor(time * 24) % 2 ? 1 - f * 0.6 : 0.35;
  ctx.drawImage(img, Math.round(W.x - img.width / 2 + rnd(-1, 1) * (1 + f * 2)), Math.round(W.y - img.height / 2 + rnd(-1, 1)) + TOP);
  ctx.globalAlpha = 1;
}
// the angle from a boss to your ship, leading it: lead 1 aims where you will be when the shot
// arrives if you keep flying the same way, 0 aims at where you are now
function bossAim(b, spd, lead = 0) {
  const T = aimPt();                               // b83: a Holo Decoy draws the boss's aim
  let dx = wdx(T.x - b.x), dy = wdy(T.y - b.y - 3);
  if (lead > 0) { const t = Math.hypot(dx, dy) / Math.max(1, spd) * lead; dx += T.vx * t; dy += T.vy * t; }
  return Math.atan2(dy, dx);
}
function spawnBoss(force) {
  const kind = BOSS_TYPES[force] ? force : bossKind(wave), D = BOSS_TYPES[kind], n = Math.floor(wave / BOSS.every);
  const turns = Math.ceil(n / ENEMY_DATA.bossOrder.length);     // how many times this one has come
  const hp = (kind === "harrow" ? harrowDef(turns) : D).hp + D.hpStep * (turns - 1);   // the first Harrow has its own hp (BOSS.first)
  boss = { kind, x: FW / 2, y: -40, hp, max: hp, t: 0, atk: 2, step: 0, flash: 0, nv: 0, entered: false, turn: turns };
  const I = intelFor(kind);                         // Dec 21 2026: the depot's counter item for this boss (game/depot.js)
  if (I) { boss.intel = I; boss.jam = I.jam | 0; }
  (BOSS_AI[kind] || BOSS_AI.harrow).spawn(boss);
  arrivalBoss(boss);                                // it comes out of the corner star (game/star.js)
  codexSee("boss." + kind); statBossStart(kind, hp);
  bannerText = D.name; bannerText2 = I ? I.name + " READY" : "SHOOT IT DOWN"; bannerTimer = 2; sfx.boss();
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
  updateBossFx(dt);                                  // b76: torn plates and a boss's break-up
  if (bossT > 0 && state === "play" && !clearing) { bossT -= dt; if (bossT <= 0) spawnBoss(); }
  if (!boss) return;
  const b = boss;
  b.t += dt; b.flash = Math.max(0, b.flash - dt);
  if (b.grace > 0) b.grace -= dt;
  updateFlare(b, dt);
  if (b.zaps) b.zaps = b.zaps.filter(z => (z.t -= dt) > 0);   // a Spindle pylon's shock bolts fade
  if (b.stun > 0) { b.stun -= dt; b.tell = false; b.vt = 0; return; }   // a solar flare: it holds still and holds fire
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
      deployRelays(boss); bossShed(boss);
      if (boss.def.squad) harrowTroops(boss, boss.def.squad);   // b77: a broken phase sends a squad from its deck
      bannerText = boss.gate > 0 || !boss.def.lastStand ? "NODES REGROWING" : "LAST STAND!"; bannerText2 = boss.gate > 0 || !boss.def.lastStand ? "" : "NO MORE NODES"; bannerTimer = 1.2;
    }
  }
  const ai = BOSS_AI[boss.kind], d0 = dmg;
  if (ai && ai.dmgTake) dmg = ai.dmgTake(boss, dmg);   // b23: the Maw's hide, phase lines and weak point
  statDamage("", Math.min(dmg, boss.hp));
  boss.hp -= dmg; if (dmg > 0) boss.flash = 0.08;
  explode(x, y, dmg < d0 ? "#8a8aa0" : dmg > d0 ? "#ffe066" : "#ffffff", dmg > d0 ? 6 : 3, 30);
  if (boss.hp <= 0) killBoss(chargeAbility);
  else playSound("bossHit", 1 + boss.hp * 4 / 160);
  return true;
}
function killBoss(chargeAbility = true) {
  const b = boss, D = bossDef(), n = Math.max(1, Math.floor(wave / BOSS.every)), pts = D.points * n;
  for (let k = 0; k < 2; k++) explode(b.x + rnd(-10, 10), b.y + rnd(-4, 4), k % 2 ? "#ffffff" : (ENEMY_COL[b.kind] || ENEMY_COL.boss)[0], 26, 70);
  startBossWreck(b);                               // b76: it shudders and bursts apart for a moment
  for (let k = 0; k < D.gems; k++) gems.push({ x: wrapX(b.x + rnd(-12, 12)), y: wrapY(b.y + rnd(-4, 6)), vx: rnd(-25, 25), vy: rnd(-10, 30), life: gemLife() + ENEMY_DATA.bossGemLife });
  popup(b.x, b.y - 8, addScore(pts, "boss")); statKill(b.kind); statBossEnd(true);
  dropCrates(D.id, b.x, b.y, { loop: n > ENEMY_DATA.bossOrder.length, wave });   // b41: every boss drops salvage (data/salvage.js)
  prXP(D.xp); if (chargeAbility) chargeSlot1(CFG.charge.boss);
  medalKill("boss", b); medal("harrow", b.x, b.y); if (!waveLost) { medal("flawless", b.x, b.y); pilotEvent("bossClean"); } pilotEvent("harrow");
  intelUsed(b.kind);                               // the depot's counter item was for this fight
  bannerText = D.short + " DOWN!"; bannerText2 = ""; bannerTimer = 1.6;
  sfx.bossDown();
  boss = null;
  clearHostiles(true);                             // its Flitters and shots go with it
  expeditionBoss();                                // the last boss of an expedition: a win (game/expedition.js)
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
  const SM = COMET.smash, i = hitRock(wrapX(c.x), wrapY(c.y), SM.rock);
  if (i >= 0) {
    const r = rocks[i];
    if (isBigRock(r.size)) { shatterRock(i); killComet(c, false, false, true); return; }
    breakRock(i, c.vx * 0.3, c.vy * 0.3);            // medium and small: it smashes through
  }
  for (const e of raiders.slice())
    if (raiderSafe(e) && Math.hypot(wdx(e.x - c.x), wdy(e.y - c.y)) < enemyRadius(e) + SM.raider) { cometBlast(e.x, wrapY(e.y), 0.7); killEnemy(e, false); }
  for (const f of flitters) if (flitHit(f, c.x, c.y, SM.flitter)) killFlitter(f, false);
  if (!c.bossHit && boss && boss.entered && bossRect(c.x, c.y, SM.boss)) {   // it can't finish the Harrow off
    c.bossHit = true; cometBlast(c.x, c.y, 0.8);
    statBy = "comet"; hitBoss(Math.min(COMET.bossDamage, boss.hp - 1), c.x, c.y, false); statBy = "";
  }
}

// ---------- Flitters (tiny one-hit moths of light, in flocks) ----------
const FLIT_SAFE = FLIT.safeSecs;    // seconds after entering before a Flitter can hit or be hit (fairness rule)
// b62 LARVAE: a swarm is one clump (f.fl, shared) that drifts on noise; each larva holds its own spot in the
// clump (ox, oy: a packed spiral) with a little jiggle, so one shot lands in the middle of it
function makeSwarm(x, y, n, vx = 0, vy = 0, bossOwned = false) {
  const fl = { x, y, vx, vy, age: 0, ph: rnd(0, 6.3), f: [rnd(0.6, 1.1), rnd(1.3, 2.1)], boss: bossOwned };
  for (let k = 0; k < n; k++) {
    const a = k * 2.4, r = FLIT.pack * Math.sqrt(k);
    flitters.push({ x: wrapX(x + Math.cos(a) * r), y: wrapY(y + Math.sin(a) * r), vx, vy, ph: rnd(0, 6.3), age: 0, fl, ox: Math.cos(a) * r, oy: Math.sin(a) * r, boss: bossOwned });
  }
  return fl;
}
function spawnFlock() {
  const n = Math.min(FLIT.flockMax, FLIT.flock + Math.max(0, Math.floor((wave - FLIT.fromWave) / FLIT.flockGrowEvery)));
  let ex = 0, ey = 0;
  for (let t = 0; t < 12; t++) {                   // a spot on an edge, well away from the ship
    const side = (Math.random() * 4) | 0;
    ex = side === 0 ? 0 : side === 1 ? FW - 1 : rnd(0, FW); ey = side === 2 ? 0 : side === 3 ? PH - 1 : rnd(0, PH);
    if (!ship || wdist(ex, ey, ship.x, ship.y) > FLIT.shipClear) break;
  }
  makeSwarm(ex, ey, n);
  sfx.flock();
}
function updateFlitters(dt) {
  const sp = FLIT.speed + Math.min(FLIT.speedPerWaveMax, wave * FLIT.speedPerWave);
  const swarms = new Set();
  for (const f of flitters) if (!f.dead && f.fl) swarms.add(f.fl);
  for (const fl of swarms) {                       // each swarm drifts as one, on smooth noise toward the field's middle-ish
    fl.age += dt;
    const t = time * FLIT.wanderRate * 3 + fl.ph, nz = Math.sin(t * fl.f[0]) * 0.6 + Math.sin(t * fl.f[1] + 2) * 0.4;
    const home = Math.atan2(wdy(PH / 2 - fl.y), wdx(FW / 2 - fl.x)), a = home + nz * 2.2 * FLIT.wobble;
    fl.vx += (Math.cos(a) * sp - fl.vx) * Math.min(1, dt * FLIT.steer);
    fl.vy += (Math.sin(a) * sp - fl.vy) * Math.min(1, dt * FLIT.steer);
    fl.x = wrapX(fl.x + fl.vx * dt); fl.y = wrapY(fl.y + fl.vy * dt);
    if (!fl.boss && state === "play" && !clearing && fl.age > FLIT.matureSecs) matureSwarm(fl);
  }
  for (const f of flitters) {
    f.age += dt; f.ph += dt * 5;
    if (f.fl) {                                    // hold its spot in the clump, jiggling a little
      const j = FLIT.jiggle;
      f.vx = f.fl.vx; f.vy = f.fl.vy;
      f.x = wrapX(f.fl.x + f.ox + Math.sin(f.ph) * j); f.y = wrapY(f.fl.y + f.oy + Math.cos(f.ph * 1.3) * j);
    } else { f.x = wrapX(f.x + f.vx * dt); f.y = wrapY(f.y + f.vy * dt); }
  }
  flitters = flitters.filter(f => !f.dead);
  if (state === "play" && !clearing && flitQ > 0) {
    flitTimer -= dt;
    if (flitTimer <= 0) { flitQ--; flitTimer = rnd(FLIT.gap[0], FLIT.gap[1]) + FLIT.gapExtra; spawnFlock(); }
  }
}
// a swarm left alone too long: big enough, it becomes a Drone (the wave waits for it); too small, it just fades
function matureSwarm(fl) {
  const kids = flitters.filter(f => !f.dead && f.fl === fl);
  for (const f of kids) { f.dead = true; explode(f.x, f.y, ENEMY_COL.flitter[0], 3, 14); }
  if (kids.length < FLIT.matureMin || !ENEMIES.manta) return;
  const m = raiderDef("manta"), a = rnd(0, Math.PI * 2);
  fl.grew = true;                                  // b70: the Brood Matron's medal watches for this
  raiders.push({ kind: "manta", x: fl.x, y: fl.y, vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed, turn: 1, shoot: rnd(1.2, 1.8), age: 0,
    dash: 0, aim: 0, leave: false, snd: 0, grp: null, hp: m.hp || 1, flash: 0, in: true });
  growShell(raiders[raiders.length - 1], m);
  raidersLeft++;
  explode(fl.x, fl.y, ENEMY_COL.manta[0], 14, 40); explode(fl.x, fl.y, "#ffffff", 6, 24);
  popup(fl.x, fl.y - 8, "HATCHED!"); sfx.flock();
}
// how close a swarm is to maturing: 0..1 over its last warnSecs (draw.js flashes it)
const swarmWarn = fl => fl && !fl.boss ? clamp((fl.age - (FLIT.matureSecs - FLIT.warnSecs)) / FLIT.warnSecs, 0, 1) : 0;
// a larva pops, and bursts every larva of its swarm within popR px of it (and so on down the chain)
function killFlitter(f, byPlayer, chargeAbility = true) {
  if (f.dead) return;
  f.dead = true;
  explode(f.x, f.y, ENEMY_COL.flitter[0], 6, 30);
  if (byPlayer) { const pts = Math.round(FLIT.points * speedMul()); const got = addScore(pts, "flitter"); if (pts > FLIT.points) popup(f.x, f.y - 5, got); statKill("flitter"); prXP(1); medalFlitter(f.x, f.y); if (chargeAbility) chargeSlot1(CFG.charge.flitter); sfx.flit(); }
  for (const o of flitters) if (!o.dead && o.fl && o.fl === f.fl && wdist(o.x, o.y, f.x, f.y) < FLIT.popR) killFlitter(o, byPlayer, chargeAbility);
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
