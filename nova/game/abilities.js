"use strict";
/* NOVA: abilities
   Abilities (two buttons) and orbiters. */

// ---------- abilities (two buttons, each with its own charges) ----------
// Every kill charges each equipped charge ability on its own: slotCharges[i] and
// slotKills[i] belong to button i, so using one never spends the other's charges.
// NO RESUPPLY (heat noCharge): nothing charges the buttons this sector
const chargeBlocked = () => state !== "title" && SEC().noCharge;
function chargeSlot1(n) {
  if (!slotCharged() || chargeBlocked()) return;
  for (let i = 0; i < 2; i++) {
    const A = slotAbility(i);
    if (!A || A.cooldown) continue;                // a cooldown ability (WARP) recharges on its own timer
    if (state === "title" || slotCharges[i] >= s1Max()) { slotKills[i] = 0; if (state !== "title") statAbility(i, 2, n); continue; }
    slotKills[i] += n;
    while (slotKills[i] >= s1Need() && slotCharges[i] < s1Max()) {
      slotKills[i] -= s1Need(); slotCharges[i]++; sfx.charged();
      if (ship) popup(ship.x, ship.y - 10 - 7 * i, A.name + " READY");
    }
    if (slotCharges[i] >= s1Max()) slotKills[i] = 0;
  }
}
// add one charge to every charge ability (a boon that gives a charge right away)
function giveCharge() { if (chargeBlocked()) return; for (let i = 0; i < 2; i++) slotCharges[i] = Math.min(s1Max(), slotCharges[i] + 1); }


// REGISTRY: ability behaviors by CFG.abilities[].type. use(A) fires ability A
// (its config entry); the shared update and draw code reads the numbers off A.
// Two ability buttons, each with its own charges (earned by breaking things);
// an ability with a cooldown (WARP) recharges on its own timer instead.
const slotAbility = i => ABILITIES.find(a => a.id === prSlot(i)) || null;
// an ability can't fire again while its own effect is still out (the other button can)
const abilityBusy = A => A.type === "pulse" ? !!nova : A.type === "seekers" ? seekers.length > 0 : A.type === "beam" ? !!lance :
  A.type === "arc" ? !!arcField : A.type === "ram" ? !!drive : false;
// b19: weapon power above 1 (Resonance Array) also adds to the boss damage of the abilities
// that don't deal weapon power (Nova Pulse, Shard Storm, Arc, Warp's mini nova), at most CFG.abilityBoss.powerCap
const abBossDmg = A => (A.bossDamage || 0) + clamp(Math.floor(weaponPower()) - 1, 0, (CFG.abilityBoss || {}).powerCap || 0);
const abilityCooldown = A => A.type === "warp" ? warpTimer : 0;   // seconds left on a cooldown ability
function abilityReady(i) {
  const A = slotAbility(i);
  if (!A || !canAct()) return false;
  if (A.type === "beam" && !lanceTarget(A)) return false;   // Photon Lance waits for a target in range
  return A.cooldown ? abilityCooldown(A) <= 0 : slotCharges[i] > 0 && !abilityBusy(A);
}
const ABILITY_TYPES = {
  pulse: useNova, seekers: useStorm, beam: useLance, arc: useArc, ram: useDrive,
  warp: A => { warpRequest = A; },           // jumps at the next update, beside an enemy (doWarp in game/player.js)
};

// pulse: first a pull (everything near the ship but the Harrow is dragged in and held just
// outside the orbiter ring), then the release: an expanding shockwave that breaks meteors one
// size down and flings the pieces away, and destroys or clears everything caught in its front.
function useNova(A) {
  novaId++;
  nova = { A, id: novaId, phase: "pull", x: ship.x, y: ship.y, t: 0, n: 0, r: 0, hit: new Set(), use: medalAbUse(A) };
}
const novaRadius = (n = nova) => n.phase === "pull" ? 0 : n.A.radius * Math.min(1, n.t / n.A.secs);
// the ship can't be hit while a Nova Pulse is out (pull and blast; b17, Connor) or a Comet Drive burns (b29)
const novaShield = () => !!nova || !!drive;
const novaHold = A => ORB.radius + (A.holdGap || 0);    // pulled things stop this far out (+ their own size)
// drag one thing toward the ship: it closes in (or backs out) to its hold distance at up to v px/s
function novaPullOne(o, size, v, dt) {
  const A = nova.A, dx = wdx(o.x - nova.x), dy = wdy(o.y - nova.y), d = Math.hypot(dx, dy);
  if (d > A.pullRadius + size || d < 0.01) return false;
  const gap = d - (novaHold(A) + size), step = Math.sign(gap) * Math.min(Math.abs(gap), v * dt);
  o.x = wrapX(o.x - dx / d * step); o.y = wrapY(o.y - dy / d * step);
  return true;
}
function updateNovaPull(dt) {
  const A = nova.A;
  nova.x = ship.x; nova.y = ship.y;                 // the pull follows the ship
  const v = A.pullSpeed * Math.min(1, 0.3 + nova.t / 0.25), damp = Math.exp(-4 * dt);
  for (const r of rocks) if (novaPullOne(r, ROCK_SIZES[r.size] / 2, v, dt)) { r.vx *= damp; r.vy *= damp; }
  for (const e of raiders) if (raiderSafe(e)) novaPullOne(e, enemyRadius(e), v, dt);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE && novaPullOne(f, 2, v, dt)) { f.vx *= damp; f.vy *= damp; }
  // the Harrow, comets, mines and shots are not pulled
  if (nova.t >= A.pullSecs) {                       // release: the blast starts from where the ship is now
    nova.phase = "blast"; nova.t = 0; nova.r = 0;
    playSound(A.blastSound || "novaPulse");
  }
}
function updateNova(dt) {
  updateMiniNovas(dt);
  if (!nova) return;
  nova.t += dt;
  if (nova.phase === "pull") { updateNovaPull(dt); return; }
  novaBlast(nova);
  if (nova.n >= NOVA_ACH) unlock("nova");
  if (nova.t >= nova.A.secs + 0.2) {
    if (ship && ship.alive) ship.inv = Math.max(ship.inv, nova.A.safeAfter || 0);   // a moment's cover as the blast fades
    nova = null;
  }
}
// one frame of a nova blast n ({ A, id, x, y, t, r, hit, n, use }): the shockwave front from
// n.r to its new radius breaks, destroys or clears everything it crosses (once each)
function novaBlast(n) {
  const A = n.A, prevR = n.r, R = novaRadius(n);
  abCtx = n.use;                                   // its kills and pieces count for the ability's medals
  // swept shockwave collision: catches objects crossed between frames
  const touches = (o, x, y, size = 0) => {
    if (n.hit.has(o)) return false;
    const d = wdist(n.x, n.y, x, y);
    return d + size >= prevR && d - size <= R;
  };
  for (const k of rocks.slice()) {
    if (!touches(k, k.x, k.y, ROCK_SIZES[k.size] / 2)) continue;
    const i = rocks.indexOf(k);
    if (i < 0) continue;
    n.hit.add(k); k.nv = n.id;
    const dx = wdx(k.x - n.x), dy = wdy(k.y - n.y), d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    k.vx = ux * A.push; k.vy = uy * A.push;         // the pieces head outward...
    const n0 = rocks.length - 1;
    scoreBreak(i, ux * 400, uy * 400, "ability");
    for (const c of rocks.slice(Math.max(0, n0))) {  // ...and get an extra shove; this blast leaves them alone
      if (n.hit.has(c)) continue;
      n.hit.add(c); c.vx += ux * A.push; c.vy += uy * A.push;
    }
    n.n++;
  }
  for (const f of flitters) { if (f.dead || !touches(f, f.x, f.y, 2)) continue; n.hit.add(f); killFlitter(f, true, false); }
  for (const e of raiders.slice()) { if (!raiderSafe(e) || !touches(e, e.x, e.y, enemyRadius(e))) continue; n.hit.add(e); killEnemy(e, true, false); }
  for (const c of comets) { if (!cometOn(c) || !touches(c, c.x, c.y, 4)) continue; n.hit.add(c); killComet(c, true, false); }
  for (const m of mines) { if (m.t >= MINE_LIFE || !touches(m, m.x, m.y, 2)) continue; n.hit.add(m); killMine(m, true); }
  if (boss && boss.nv !== n.id && touches(boss, boss.x, boss.y, bossDef().h)) {
    n.hit.add(boss); boss.nv = n.id;
    hitBoss(abBossDmg(A), boss.x, boss.y, false);
  }
  for (const s of eshots) { if (s.life <= 0 || !touches(s, s.x, s.y)) continue; n.hit.add(s); s.life = 0; }
  abCtx = null;
  n.r = R;                                         // for the next collision sweep
}
// PHASE WARP's landing blast: a small nova (blast only, no pull) where the ship lands
let miniNovas = [];
function startMiniNova(A, x, y) {
  if (!A || !(A.radius > 0)) return;
  novaId++;
  miniNovas.push({ A, id: novaId, phase: "blast", x, y, t: 0, n: 0, r: 0, hit: new Set(), use: medalAbUse(A) });
  playSound(A.blastSound || "novaPulse");
}
function updateMiniNovas(dt) {
  if (!miniNovas.length) return;
  for (const m of miniNovas) { m.t += dt; if (m.t <= m.A.secs + 0.05) novaBlast(m); }
  miniNovas = miniNovas.filter(m => m.t < m.A.secs + 0.2);
}

// ---------- what the newer abilities share (b29) ----------
// Boss mechanics count as priority targets: a Harrow shield relay or a Spindle pylon
// (both are raiders with e.relay / e.pylon) and, while the Maw inhales, its meal (r.meal).
const bossPart = e => !!(e.relay || e.pylon);
// one hit of weapon power on a raider (Lance, Storm shards, Arc, Comet Drive)
function abHitRaider(e, dmg) {
  e.hp -= dmg;
  if (e.hp <= 0) killEnemy(e, true, false); else { e.flash = 0.14; sfx.beamHit(); }
}

// seekers (b29): the shards first circle the ship as a screen (guardSecs): each one that
// touches a raider shot burns it up and launches at once. Then they launch one by one and
// hunt: raiders first (relays and pylons before anything), then Flitters, then the boss
// (bossHits per storm), and only then meteors. A meteor the Maw is reeling in is shoved
// toward its mouth instead of broken.
const shardLive = o => !!o && (rocks.includes(o) || (raiders.includes(o) && raiderSafe(o)) ||
  (flitters.includes(o) && !o.dead) || (o === boss && boss.entered && !boss.ghost));
function stormPickTarget(s) {
  const aimed = o => { let c = 0; for (const q of seekers) if (q !== s && q.life > 0 && q.tgt === o) c++; return c; };
  let best = null, bd = Infinity;
  const consider = (o, x, y, need, w = 1) => {
    if (aimed(o) >= need) return;                  // enough shards already on their way to it
    const d = wdist(s.x, s.y, x, y) * w;
    if (d < bd) { bd = d; best = o; }
  };
  const power = Math.max(1, weaponPower());
  for (const e of raiders) if (raiderSafe(e) && e.x >= 0 && e.x <= FW) consider(e, e.x, e.y, Math.max(1, Math.ceil(e.hp / power)), bossPart(e) ? 0.4 : 1);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) consider(f, f.x, f.y, 1);
  if (best) return best;
  if (boss && boss.entered && !boss.ghost && (!s.cap || s.cap.n < s.cap.max)) consider(boss, boss.x, boss.y, s.cap ? s.cap.max - s.cap.n : 3);
  if (best) return best;
  let bestCount = Infinity;                        // meteors: the least-targeted, then the nearest
  for (const r of rocks) {
    const c = aimed(r), d = wdist(s.x, s.y, r.x, r.y);
    if (c < bestCount || (c === bestCount && d < bd)) { best = r; bestCount = c; bd = d; }
  }
  return best;
}
function useStorm(A) {
  const cap = A.bossHits > 0 ? { n: 0, max: A.bossHits } : null;   // shared by the storm's shards: boss hits left
  const use = medalAbUse(A);                       // shared too: the storm's medals
  for (let k = 0; k < A.count; k++)
    seekers.push({ x: ship.x, y: ship.y, vx: 0, vy: 0, ang: k / A.count * Math.PI * 2,
      guard: (A.guardSecs || 0) + k * A.stagger, tgt: null, life: A.life, A, cap, use });
}
// a shard at (s.x, s.y) strikes whatever it touches; true if it is spent
function shardStrike(s) {
  const i = hitRock(s.x, s.y, 1);
  if (i >= 0) {
    const r = rocks[i];
    if (r.meal) mawFeed(r, s); else if (!chipRock(i)) scoreBreak(i, s.vx, s.vy, "ability");
    return true;
  }
  for (const f of flitters) if (flitHit(f, s.x, s.y, 4)) { killFlitter(f, true, false); return true; }
  for (const e of raiders) if (raiderSafe(e) && wdist(s.x, s.y, e.x, e.y) < enemyRadius(e) + 2) { abHitRaider(e, weaponPower()); return true; }
  if (boss && boss.entered && bossRect(s.x, s.y, 1)) {
    if (s.cap && s.cap.n >= s.cap.max) { explode(s.x, s.y, "#8a8aa0", 2, 20); return true; }   // spent shards fizzle on the hull
    if (hitBoss(abBossDmg(s.A), s.x, s.y, false)) { if (s.cap) s.cap.n++; return true; }
  }
  return false;
}
function launchShard(s, ox, oy) {                  // off the screen ring, outward, then it homes
  const d = Math.hypot(ox, oy) || 1;
  s.guard = 0; s.vx = ox / d * s.A.speed; s.vy = oy / d * s.A.speed;
  s.tgt = stormPickTarget(s);
}
function updateSeekers(dt) {
  if (!seekers.length) return;
  for (let step = 0; step < 2; step++) {
    const h = dt / 2;
    for (const s of seekers) {
      if (s.life <= 0) continue;
      const A = s.A;
      abCtx = s.use;
      if (s.guard > 0) {                           // the screen: circling the ship
        if (!ship || !ship.alive) { launchShard(s, Math.cos(s.ang), Math.sin(s.ang)); continue; }
        s.guard -= h; s.ang += (A.guardSpin || 4) * h;
        const R = ORB.radius + (A.guardGap || 5), ox = Math.cos(s.ang) * R, oy = Math.sin(s.ang) * R;
        s.x = wrapX(ship.x + ox); s.y = wrapY(ship.y + oy);
        s.vx = -Math.sin(s.ang) * 60; s.vy = Math.cos(s.ang) * 60;   // only for the drawing: it points along the ring
        const q = eshots.find(q => q.life > 0 && wdist(s.x, s.y, q.x, q.y) < (A.blockR || 5));
        if (q) { q.life = 0; explode(q.x, q.y, "#9fe8ff", 4, 30); sfx.beamHit(); statPower("storm block"); launchShard(s, ox, oy); continue; }
        if (shardStrike(s)) { s.life = 0; continue; }
        if (s.guard <= 0) launchShard(s, ox, oy);
        continue;
      }
      if (!shardLive(s.tgt) || (s.tgt === boss && s.cap && s.cap.n >= s.cap.max)) s.tgt = stormPickTarget(s);
      if (s.tgt) {
        const a = Math.atan2(wdy(s.tgt.y - s.y), wdx(s.tgt.x - s.x)), k = Math.min(1, h * A.homing);
        s.vx += (Math.cos(a) * A.speed - s.vx) * k;
        s.vy += (Math.sin(a) * A.speed - s.vy) * k;
      }
      s.x = wrapX(s.x + s.vx * h); s.y = wrapY(s.y + s.vy * h);
      s.life -= h;
      if (shardStrike(s)) s.life = 0;
    }
  }
  abCtx = null;
  seekers = seekers.filter(s => s.life > 0);
}

// beam (b29): a channelled Photon Lance. It locks onto a target and swings after it (turn
// rad/s) for secs, striking everything on its line every tick: raiders take weapon power,
// meteors break, Flitters, comets and mines go, a boss takes weapon power + bossBonus (bossHits
// ticks per lance). Raider shots that touch the beam burn up at once. Targets, in order: the
// Maw's meal (the beam drives it into the mouth), a relay or pylon, the nearest enemy, else the
// nearest meteor. With nothing in range it does not fire.
function lanceTarget(A) {
  if (!ship) return null;
  const R = A.aimRadius || A.range;
  let best = null, bd = R;
  const near = (o, x, y, size = 0) => { const d = wdist(ship.x, ship.y, x, y) - size; if (d < bd) { bd = d; best = o; } };
  for (const r of rocks) if (r.meal) near(r, r.x, r.y, ROCK_SIZES[r.size] / 2);
  if (best) return best;
  for (const e of raiders) if (bossPart(e) && raiderSafe(e)) near(e, e.x, e.y, enemyRadius(e));
  if (best) return best;
  for (const e of raiders) if (raiderSafe(e)) near(e, e.x, e.y, enemyRadius(e));
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) near(f, f.x, f.y, 2);
  if (boss && boss.entered && !boss.ghost) near(boss, boss.x, boss.y, bossDef().h);
  if (best) return best;
  for (const r of rocks) near(r, r.x, r.y, ROCK_SIZES[r.size] / 2);
  for (const c of comets) if (cometOn(c)) near(c, c.x, c.y, 4);
  return best;
}
const lanceLive = o => shardLive(o) || (!!o && comets.includes(o) && cometOn(o));
function useLance(A) {
  const tgt = lanceTarget(A);
  if (!tgt) return false;                          // nothing in range: no beam, no charge spent
  lance = { A, x: ship.x, y: ship.y, a: Math.atan2(wdx(tgt.x - ship.x), -wdy(tgt.y - ship.y)), t: A.secs, range: A.range,
    tgt, tick: 0, bossN: 0, use: medalAbUse(A) };  // use: everything this beam downs counts for the Photon Lance medals
}
// is (x, y), with this radius, on the beam's line?
function lanceOn(x, y, radius = 1) {
  const dx = Math.sin(lance.a), dy = -Math.cos(lance.a), rx = wdx(x - lance.x), ry = wdy(y - lance.y);
  const along = rx * dx + ry * dy, across = Math.abs(rx * -dy + ry * dx);
  return along >= 0 && along <= lance.range && across <= radius + lance.A.width;
}
function lanceStrike() {
  const A = lance.A, power = weaponPower(), dx = Math.sin(lance.a), dy = -Math.cos(lance.a);
  abCtx = lance.use;
  for (const r of rocks.slice()) {
    if (!lanceOn(r.x, r.y, ROCK_SIZES[r.size] * 0.35)) continue;
    const i = rocks.indexOf(r); if (i < 0) continue;
    if (r.meal) { mawFeed(r, r); continue; }       // drives it toward the Maw's mouth
    if (!chipRock(i)) scoreBreak(i, dx * 500, dy * 500, "ability");
  }
  for (const e of raiders.slice()) if (raiderSafe(e) && lanceOn(e.x, e.y, enemyRadius(e))) abHitRaider(e, power);
  if (boss && lance.bossN < (A.bossHits || 99) && lanceOn(boss.x, boss.y, bossDef().h) && hitBoss(power + A.bossBonus, boss.x, boss.y, false)) lance.bossN++;
  for (const c of comets.slice()) if (cometOn(c) && lanceOn(c.x, c.y, 5)) killComet(c, true, false);
  for (const m of mines.slice()) if (m.t < MINE_LIFE && lanceOn(m.x, m.y, 3)) killMine(m, true);
  for (const f of flitters.slice()) if (flitHit(f, f.x, f.y, 3) && lanceOn(f.x, f.y, 3)) killFlitter(f, true, false);
  abCtx = null;
}
function updateLance(dt) {
  if (!lance) return;
  if (!ship || !ship.alive) { lance = null; return; }
  const A = lance.A;
  lance.x = ship.x; lance.y = ship.y;                // it fires from the nose wherever you fly
  if (!lanceLive(lance.tgt) || wdist(ship.x, ship.y, lance.tgt.x, lance.tgt.y) > A.range) lance.tgt = lanceTarget(A);
  const t = lance.tgt;
  if (t) {                                         // swing after the target
    let d = Math.atan2(wdx(t.x - ship.x), -wdy(t.y - ship.y)) - lance.a;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    lance.a += clamp(d, -A.turn * dt, A.turn * dt);
  }
  for (const q of eshots) if (q.life > 0 && lanceOn(q.x, q.y, 2)) { q.life = 0; explode(q.x, q.y, "#ffffff", 2, 20); }
  lance.tick -= dt;
  if (lance.tick <= 0) { lance.tick += A.tick; lanceStrike(); }
  lance.t -= dt;
  if (lance.t <= 0) lance = null;
}

// arc (b29): an ARC FIELD around the ship for secs. Every raider shot that enters radius is
// zapped, and every gap seconds lightning leaps from the ship to the nearest target within
// aimRadius, then on to the next within jumpRadius, up to `links` (relays, pylons and other
// enemies before meteors). Raiders take weapon power, meteors break one size, a boss takes
// bossDamage (bossHits per field). shield: casting it raises the ship's shield if it is down.
let arcField = null, arcFxs = [];                  // arcFxs: the bolts being drawn ({ pts: [[x, y]...], t, life, thin })
function arcNext(x, y, R, hit, noBoss) {
  let best = null, bd = R;
  const near = (o, ox, oy, size, k, bias = 0) => { if (hit && hit.has(o)) return; const d = wdist(x, y, ox, oy) - size; if (d < R && d - bias < bd) { bd = d - bias; best = { o, k, x: ox, y: oy }; } };
  for (const e of raiders) if (raiderSafe(e)) near(e, e.x, wrapY(e.y), enemyRadius(e), "raider", bossPart(e) ? 40 : 0);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) near(f, f.x, f.y, 2, "flitter");
  for (const c of comets) if (cometOn(c)) near(c, c.x, c.y, 4, "comet");
  if (!noBoss && boss && boss.entered && !boss.ghost) near(boss, boss.x, boss.y, bossDef().h, "boss");
  if (best) return best;
  for (const r of rocks) near(r, r.x, r.y, ROCK_SIZES[r.size] / 2, "rock", r.meal ? 40 : 0);
  return best;
}
function useArc(A) {
  arcField = { A, t: A.secs, gap: 0, bossN: 0, use: medalAbUse(A) };
  if (A.shield && ship && !guardUp) { guardUp = true; guardSrc = "arc"; popup(ship.x, ship.y - 12, "SHIELD UP"); }
}
// one lightning chain from the ship; false if nothing was in reach
function arcChain(F) {
  const A = F.A, noBoss = F.bossN >= (A.bossHits || 99);
  let t = arcNext(ship.x, ship.y, A.aimRadius, null, noBoss);
  if (!t) return false;
  const hit = new Set(), pts = [[ship.x, ship.y]], power = weaponPower();
  abCtx = F.use;
  for (let n = 0; n < A.links && t; n++) {
    hit.add(t.o); pts.push([t.x, t.y]);
    const { o, k } = t;
    if (k === "raider") abHitRaider(o, power);
    else if (k === "flitter") killFlitter(o, true, false);
    else if (k === "comet") killComet(o, true, false);
    else if (k === "boss") { if (hitBoss(abBossDmg(A), o.x, o.y, false)) F.bossN++; }
    else if (k === "rock") {
      const i = rocks.indexOf(o), n0 = rocks.length - 1;
      if (o.meal) mawFeed(o, o);
      else if (i >= 0 && !chipRock(i)) { scoreBreak(i, 0, 0, "ability"); for (const c of rocks.slice(Math.max(0, n0))) hit.add(c); }   // its pieces aren't new links
    }
    explode(t.x, t.y, "#bfe8ff", 5, 35);
    t = arcNext(t.x, t.y, A.jumpRadius, hit, noBoss || F.bossN >= (A.bossHits || 99));
  }
  abCtx = null;
  arcFxs.push({ pts, t: A.life, life: A.life });
  playSound(A.sound, 1.2, 0.6);
  return true;
}
function updateArcField(dt) {
  for (const f of arcFxs) f.t -= dt;
  if (arcFxs.length) arcFxs = arcFxs.filter(f => f.t > 0);
  const F = arcField;
  if (!F) return;
  if (!ship || !ship.alive) { arcField = null; return; }
  const A = F.A;
  let zapped = 0;
  for (const q of eshots) if (q.life > 0 && wdist(ship.x, ship.y, q.x, q.y) < A.radius) {
    q.life = 0; zapped++;
    arcFxs.push({ pts: [[ship.x, ship.y], [q.x, q.y]], t: 0.12, life: 0.12, thin: true });
    explode(q.x, q.y, "#bfe8ff", 3, 25);
  }
  if (zapped) { sfx.beamHit(); statPower("arc zap"); }
  F.gap -= dt;
  if (F.gap <= 0) F.gap = arcChain(F) ? A.gap : 0.1;   // nothing in reach: look again shortly
  F.t -= dt;
  if (F.t <= 0) arcField = null;
}

// ram (b29): COMET DRIVE. For secs the ship becomes a comet: it can't be hit, flies nose-first
// at speed px/s (the stick still turns it) and smashes what it touches within radius px:
// meteors break (pieces are thrown off its line), raiders take dmg x weapon power, Flitters,
// comets, mines and raider shots go, a boss takes bossDamage once. A meteor the Maw is reeling
// in is rammed straight at its mouth. Then safeAfter seconds of cover.
let drive = null;
function useDrive(A) {
  drive = { A, t: 0, hit: new Set(), boss: false, use: medalAbUse(A) };
  ship.vx = Math.sin(ship.a) * A.speed; ship.vy = -Math.cos(ship.a) * A.speed;
  explode(ship.x, ship.y, "#ffb43a", 12, 50); explode(ship.x, ship.y, "#ffffff", 6, 40);
}
function updateDrive(dt) {
  if (!drive) return;
  const A = drive.A, s = ship;
  if (!s || !s.alive || s.warping > 0) { drive = null; return; }
  drive.t += dt;
  const R = A.radius, hit = drive.hit, ux = Math.sin(s.a), uy = -Math.cos(s.a), power = weaponPower();
  abCtx = drive.use;
  for (const k of rocks.slice()) {
    if (hit.has(k) || wdist(s.x, s.y, k.x, k.y) > R + ROCK_SIZES[k.size] / 2) continue;
    hit.add(k);
    if (k.meal) { k.mv = ENEMY_DATA.maw.meal.maxSpeed; mawFeed(k, k); continue; }   // straight down its throat
    const i = rocks.indexOf(k);
    if (i < 0 || chipRock(i)) continue;
    const side = Math.sign(wdx(k.x - s.x) * -uy + wdy(k.y - s.y) * ux) || 1, px = -uy * side, py = ux * side;
    const n0 = rocks.length - 1;
    scoreBreak(i, px * 300, py * 300, "ability");
    for (const c of rocks.slice(Math.max(0, n0))) { if (hit.has(c)) continue; hit.add(c); c.vx += px * A.push; c.vy += py * A.push; }   // thrown clear of its line
  }
  for (const e of raiders.slice()) {
    if (hit.has(e) || !raiderSafe(e) || wdist(s.x, s.y, e.x, e.y) > R + enemyRadius(e)) continue;
    hit.add(e); abHitRaider(e, power * A.dmg);
  }
  for (const f of flitters) if (!f.dead && flitHit(f, s.x, s.y, R)) killFlitter(f, true, false);
  for (const c of comets) if (cometOn(c) && wdist(s.x, s.y, c.x, c.y) < R + 4) killComet(c, true, false);
  for (const m of mines) if (m.t < MINE_LIFE && wdist(s.x, s.y, m.x, m.y) < R + 2) killMine(m, true);
  for (const q of eshots) if (q.life > 0 && wdist(s.x, s.y, q.x, q.y) < R + 3) q.life = 0;
  if (!drive.boss && boss && boss.entered && bossRect(s.x, s.y, R)) {
    drive.boss = true; hitBoss(abBossDmg(A), s.x, s.y, false); explode(s.x, s.y, "#ffb43a", 16, 60); sfx.big();
  }
  abCtx = null;
  for (let k = 0; k < 3; k++)                      // its tail of fire
    particles.push({ x: s.x - ux * 4 + rnd(-2, 2), y: s.y - uy * 4 + rnd(-2, 2), vx: -ux * rnd(40, 90) + rnd(-20, 20), vy: -uy * rnd(40, 90) + rnd(-20, 20),
      life: 0.15 + Math.random() * 0.2, color: ["#ffffff", "#ffb43a", "#ff6a10"][k] });
  if (drive.t >= A.secs) { s.inv = Math.max(s.inv, A.safeAfter || 0); drive = null; }
}

// the controller's two ability buttons read these
function slotInfo(i) {
  const A = slotAbility(i);
  if (!A) return null;
  const info = { label: A.label || A.name, icon: ABILITY_ART[A.id], ready: abilityReady(i) };
  if (A.cooldown) info.charge = 1 - abilityCooldown(A) / warpGap();
  else { info.count = slotCharges[i]; info.charge = slotCharges[i] >= s1Max() ? 1 : slotKills[i] / s1Need(); }
  return info;
}
function useSlot(i) {
  const A = slotAbility(i);
  if (!A || !abilityReady(i)) return;
  const use = ABILITY_TYPES[A.type];
  if (!use) { warnOnce("ability " + A.id + " has unknown type '" + A.type + "'"); return; }
  if (use(A) === false) { statAbility(i, 1); return; }   // it could not fire (no target): nothing is spent
  if (!A.cooldown) slotCharges[i]--;
  shipSfx("ability", A.sound);
  statPower(A.stat || A.id); statAbility(i, 0);
}

// ---------- orbiters (allies) ----------
// Every ship carries its own orbiters (orbiters: [...] in NOVA_CONFIG.ships, at
// most ORB.max), launched with it. Types and levels: ENEMY_DATA.orbiters.
// o.slot is its place in the ship's list, which is also its spot on the shared ring.
const ORB_CLASSES = ORB.classes;
const orbClass = c => ORB_CLASSES[c] ? c : ORB.legacy && ORB_CLASSES[ORB.legacy[c]] ? ORB.legacy[c] : null;
const shipOrbiters = () => ((hullNow() || {}).orbiters || []).map(orbClass).filter(Boolean).slice(0, MAX_ORBITERS);
const orbStats = o => ORB_CLASSES[o.cls];
const orbFires = c => c.fireRate > 0 && c.range > 0;
// REGISTRY: orbiter powers, by class "power". Each runs every cooldown seconds;
// returning false tries again half a second later.
let shieldCharge = 0;                                              // 0-1: a full shield at 1
const ORBITER_POWERS = {
  shield(o, c) {
    if (guardUp) return false;                                     // the shield is already up
    shieldCharge += c.charge || 1;
    const p = orbPos(orbiters.indexOf(o));
    explode(p.x, p.y, "#ffd23f", 6, 20);
    if (shieldCharge >= 1) { shieldCharge = 0; guardUp = true; guardSrc = "orbiter"; popup(ship.x, ship.y - 12, "SHIELD RECHARGED"); sfx.orbiter(); }
    else popup(ship.x, ship.y - 12, "SHIELD " + Math.round(shieldCharge * 100) + "%");
    return true;
  },
};
// add one orbiter of type cls at slot (its place in the ship's orbiter list)
function addOrbiter(cls, slot) {
  cls = orbClass(cls);
  if (orbiters.length >= MAX_ORBITERS || !cls || orbiters.some(o => o.slot === (slot | 0))) return false;
  const o = { cls, slot: slot | 0, t: 0, cd: 0 }, c = orbStats(o);
  o.t = orbFires(c) ? rnd(0.3, orbGap(c)) : 0; o.cd = c.cooldown ? orbCooldown(c) : 0;
  orbiters.push(o); sfx.orbiter();
  return true;
}
// the ship's orbiters that are not flying now, as [class, slot]
function missingOrbiters() {
  const out = [];
  shipOrbiters().forEach((cls, slot) => { if (!orbiters.some(o => o.slot === slot)) out.push([cls, slot]); });
  return out;
}
// launch the ship's orbiters that are missing (at launch and at every new sector)
function fillOrbiters() {
  for (const [cls, slot] of missingOrbiters()) addOrbiter(cls, slot);
  gemOrbCount = 0;
}
// gems: bring back one orbiter the ship lost this sector (none if it has its full set); true if one came back
function restoreOrbiter() {
  const m = missingOrbiters()[0];
  if (!m || !addOrbiter(m[0], m[1])) return false;
  const k = orbiters.findIndex(o => o.slot === m[1]), p = orbPos(k);
  explode(p.x, p.y, pal().gem, 10, 35); explode(p.x, p.y, "#ffffff", 4, 20);
  popup(ship.x, ship.y - 12, "ORBITER RESTORED");
  return true;
}
// a class's numbers with the ship's stats on top (orbiterGap, orbiterRange, orbiterShotSpeed and orbiterCooldown scale them)
const statBase = k => CFG.stats[k].base;
const orbGap = c => c.fireRate * S().orbiterGap / statBase("orbiterGap");
const orbRange = c => c.range * S().orbiterRange / statBase("orbiterRange");
const orbCooldown = c => c.cooldown * S().orbiterCooldown;   // a power orbiter's cooldown (Sentinel Link shortens it)
const orbShotSpeed = c => c.shotSpeed * S().orbiterShotSpeed / statBase("orbiterShotSpeed");
// where orbiter i is: all share one ring and spin together, each at its own fixed spot
// (spread evenly over the ship's orbiter count; a lost one leaves its spot empty)
function orbPos(i) {
  const o = orbiters[i], n = Math.max(1, shipOrbiters().length);
  const a = time * ORB.spin + o.slot * Math.PI * 2 / n;
  return { x: wrapX(ship.x + Math.cos(a) * ORB.radius), y: wrapY(ship.y + Math.sin(a) * ORB.radius) };
}
const orbitersOut = () => ship && ship.alive && ship.warping <= 0 && (state === "play");
function updateOrbiters(dt) {
  if (!orbitersOut()) return;
  orbiters.forEach((o, i) => {
    const c = orbStats(o);
    if (c.power && c.cooldown > 0 && ORBITER_POWERS[c.power]) {      // a class power, every cooldown seconds
      o.cd -= dt;
      if (o.cd <= 0) o.cd = ORBITER_POWERS[c.power](o, c) ? orbCooldown(c) : 0.5;
    }
    if (!orbFires(c)) return;
    o.t -= dt;
    if (o.t > 0) return;
    const p = orbPos(i);
    const reach = orbRange(c);
    let best = null, bd = reach;
    const rocksOk = c.targets !== "enemies", enemiesOk = c.targets !== "rocks";
    if (rocksOk) for (const r of rocks) { const d = wdist(p.x, p.y, r.x, r.y); if (d < bd) { bd = d; best = r; } }
    if (enemiesOk) {
      for (const f of flitters) { const d = wdist(p.x, p.y, f.x, f.y); if (!f.dead && f.age > FLIT_SAFE && d < bd) { bd = d; best = f; } }
      for (const e of raiders) { const d = wdist(p.x, p.y, e.x, e.y); if (raiderSafe(e) && d < bd) { bd = d; best = e; } }
      if (boss) { const d = wdist(p.x, p.y, boss.x, boss.y); if (d < bd) { bd = d; best = boss; } }
    }
    if (!best) { o.t = 0.2; return; }
    o.t = orbGap(c) * rnd(0.85, 1.15);
    const a = Math.atan2(wdy(best.y - p.y), wdx(best.x - p.x)), spd = orbShotSpeed(c);
    shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: reach / spd + CFG.orbiterShot.lifePad, o: 1, look: CFG.orbiterShot.look });
    sfx.orbShot();
  });
}
function loseOrbiter(i, p, cause) {
  orbiters.splice(i, 1);
  explode(p.x, p.y, pal().plHi, 10, 40); explode(p.x, p.y, "#ffffff", 4, 20);
  sfx.orbLost(); statPower("orbiter block"); statOrbLost(cause);
}
