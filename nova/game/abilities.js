// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-brown; icon-glyph: sf:wand.and.stars;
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
const abilityBusy = A => A.type === "custom" ? customFx.some(f => f.A === A) : A.type === "pulse" ? !!nova : A.type === "seekers" ? seekers.length > 0 : A.type === "beam" ? !!lance :
  A.type === "arc" ? !!arcField : A.type === "ram" ? !!drive : A.type === "wing" ? wingLive(A) : A.type === "decoy" ? !!decoy :
  A.type === "stasis" ? !!stasis : A.type === "overdrive" ? !!abOver : false;
// b19: weapon power above 1 (Resonance Array) also adds to the boss damage of the abilities
// that don't deal weapon power (Nova Pulse, Shard Storm, Arc, Warp's mini nova), at most CFG.abilityBoss.powerCap
const abBossDmg = A => (A.bossDamage || 0) + clamp(Math.floor(weaponPower()) - 1, 0, (CFG.abilityBoss || {}).powerCap || 0);
const abilityCooldown = A => A.type === "warp" ? warpTimer : A.type === "custom" ? customCd[A.id] || 0 : 0;   // seconds left on a cooldown ability
function abilityReady(i) {
  const A = slotAbility(i);
  if (!A || !canAct()) return false;
  if (A.type === "beam" && !lanceTarget(A)) return false;   // Photon Lance waits for a target in range
  return A.cooldown ? abilityCooldown(A) <= 0 : slotCharges[i] > 0 && !abilityBusy(A);
}
const ABILITY_TYPES = {
  pulse: useNova, seekers: useStorm, beam: useLance, arc: useArc, ram: useDrive,
  wing: useWing, decoy: useDecoy, stasis: useStasis, overdrive: useOverdrive,   // b83 (see the end of this file's ability code)
  warp: A => { warpRequest = A; },           // jumps at the next update, beside an enemy (doWarp in game/player.js)
  custom: useCustom,                         // abilities from custom/abilities/*.js (addAbility below)
};

// ---------- custom abilities ----------
// Files in custom/abilities/*.js (loaded by NOVA.js and NOVA-dev.js after the game, edited in
// NOVA-assets.js) call addAbility({ id, name, label, desc, help, art, sound, cooldown, ships,
// slot, use(A), ...numbers }). use(A) fires it: return false if it can't fire (nothing is spent),
// or an effect { update(dt), draw(p) } that runs every frame until update returns false.
// No cooldown = it uses charges like the built-in abilities. ships: ship ids that get it on
// button slot (0 or 1, default 1). art: 7x7 rows for the button (W white, C accent).
let customFx = [], customCd = {};
function addAbility(def) {
  if (!def || !def.id || typeof def.use !== "function") { warnOnce("a custom ability needs an id and a use() function"); return null; }
  const A = Object.assign({ label: def.name || String(def.id).toUpperCase(), name: String(def.id).toUpperCase(), stat: def.id, icon: "star" }, def, { type: "custom", custom: true });
  const i = ABILITIES.findIndex(a => a.id === A.id);
  if (i >= 0) ABILITIES[i] = A; else ABILITIES.push(A);
  if (A.art) ABILITY_ART[A.id] = A.art;
  for (const sid of A.ships || []) {
    const h = SHIPS.find(s => s.id === sid);
    if (!h) { warnOnce("custom ability " + A.id + ": unknown ship '" + sid + "'"); continue; }
    h.abilities = (h.abilities || []).slice();
    h.abilities[A.slot === 0 ? 0 : 1] = A.id;
  }
  return A;
}
function useCustom(A) {
  let fx;
  statBy = "ab " + A.id;
  try { fx = A.use(A); } catch (e) { warnOnce("custom ability " + A.id + ": " + e.message); return false; }
  finally { statBy = ""; }
  if (fx === false) return false;
  if (fx && typeof fx === "object") { fx.A = A; customFx.push(fx); }
  if (A.cooldown) customCd[A.id] = A.cooldown;
}
function updateCustomFx(dt) {
  for (const id in customCd) customCd[id] = Math.max(0, customCd[id] - dt);
  if (!customFx.length) return;
  for (const fx of customFx) {
    statBy = "ab " + fx.A.id;                      // run stats: its kills are this ability's
    try { if (!fx.update || fx.update(dt) === false) fx.done = true; }
    catch (e) { warnOnce("custom ability " + fx.A.id + ": " + e.message); fx.done = true; }
  }
  statBy = "";
  customFx = customFx.filter(fx => !fx.done);
}
function drawCustomFx(p) {
  for (const fx of customFx) {
    try { if (fx.draw) fx.draw(p); } catch (e) { warnOnce("custom ability " + fx.A.id + ": " + e.message); fx.done = true; }
  }
}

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
  const v = A.pullSpeed * Math.min(1, 0.3 + nova.t / 0.25), damp = Math.exp(-4 * dt);
  for (const r of rocks) if (novaPullOne(r, ROCK_SIZES[r.size] / 2, v, dt)) { r.vx *= damp; r.vy *= damp; }
  for (const e of raiders) if (raiderSafe(e)) novaPullOne(e, enemyRadius(e), v, dt);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE && novaPullOne(f, 2, v, dt)) { f.vx *= damp; f.vy *= damp; }
  if (A.gemReach) for (const g of gems) if (wdist(g.x, g.y, nova.x, nova.y) < A.gemReach) g.home = 1;   // b63: gems come all the way in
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
  const al = alphaAb();                            // b87: the Gyre takes the boss damage (it is never pulled)
  if (al && touches(al, al.x, al.y, al.D.r)) { n.hit.add(al); abHitAlpha(abBossDmg(A)); }
  for (const s of eshots) { if (s.life <= 0 || !touches(s, s.x, s.y)) continue; n.hit.add(s); s.life = 0; }
  for (const g of gems) if (!g.home && wdist(n.x, n.y, g.x, g.y) <= R) g.home = 1;   // b63: the blast sends gems to your ship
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
  (flitters.includes(o) && !o.dead) || (o === boss && boss.entered && !boss.ghost) || o === alphaAb());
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
  const al = alphaAb();                            // b87: the Gyre, bossHits per storm
  if (al && (!s.cap || s.cap.n < s.cap.max)) consider(al, al.x, al.y, s.cap ? s.cap.max - s.cap.n : 3);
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
  const al = alphaAb();
  if (al && wdist(s.x, s.y, al.x, al.y) < al.D.r + 2) {
    if (s.cap && s.cap.n >= s.cap.max) { explode(s.x, s.y, "#8a8aa0", 2, 20); return true; }
    if (s.cap) s.cap.n++;
    abHitAlpha(abBossDmg(s.A)); return true;
  }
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
      if (!shardLive(s.tgt) || ((s.tgt === boss || s.tgt === alphaAb()) && s.cap && s.cap.n >= s.cap.max)) s.tgt = stormPickTarget(s);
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
  const al = alphaAb(); if (al) near(al, al.x, al.y, al.D.r);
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
  const al = alphaAb();
  if (al && lance.bossN < (A.bossHits || 99) && lanceOn(al.x, al.y, al.D.r)) { lance.bossN++; abHitAlpha(power + A.bossBonus); }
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
  const al = alphaAb(); if (!noBoss && al) near(al, al.x, al.y, al.D.r, "alpha");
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
    else if (k === "alpha") { F.bossN++; abHitAlpha(abBossDmg(A)); }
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
  const al = alphaAb();
  if (al && !hit.has(al) && wdist(s.x, s.y, al.x, al.y) < R + al.D.r) { hit.add(al); abHitAlpha(abBossDmg(A)); explode(s.x, s.y, "#ffb43a", 16, 60); sfx.big(); }
  abCtx = null;
  for (let k = 0; k < 3; k++)                      // its tail of fire
    particles.push({ x: s.x - ux * 4 + rnd(-2, 2), y: s.y - uy * 4 + rnd(-2, 2), vx: -ux * rnd(40, 90) + rnd(-20, 20), vy: -uy * rnd(40, 90) + rnd(-20, 20),
      life: 0.15 + Math.random() * 0.2, color: ["#ffffff", "#ffb43a", "#ff6a10"][k] });
  if (drive.t >= A.secs) { s.inv = Math.max(s.inv, A.safeAfter || 0); drive = null; }
}

// =====================================================================
// b83 (Connor picked these four from the ally/ability brainstorm)
// =====================================================================

// ---------- WINGMEN (type wing) ----------
// b85 (Connor: "their own ships that fly independently, enter the screen when activated, exit when the
// timer ends"): A.count escort Sparrows fly in from the screen edge nearest you, each hunts on its own
// for A.secs, then flies out across the nearest edge. Each picks its own alien (near it and near you,
// relays and pylons first, never the one its partner is on while another is free) and makes attack runs at
// it (wingGoal); with no alien on screen it loops round a spot ahead of you. They fly like a light ship (accel px/s/s, top speed
// A.speed + your top speed x A.follow, x A.enterMul flying in and out). Steering keeps clear of
// everything solid: meteors, aliens, comets, mines, the boss and alphas (by where each will be in up to
// avoid.look s), and every sector event (the black hole's horizon, pulsar beams and core, wormhole
// mouths, the supernova's star, the derelict's and the convoy's hulls). Events can't hurt them anyway.
// They shoot: a meteor closing in on them first, else the nearest alien in range, else (no alien
// near) a meteor in range. Hits: alien shots and rams; A.hp (the first is a shield).
// w.ph: "in" (flying onto the screen, no wrap), "hunt", "out" (flying off it, no wrap)
let wingmen = [];
const wingLive = A => wingmen.some(w => !w.gone && w.ph !== "out" && (!A || w.base === A));
// b94 (Connor): WINGMAN upgrades bought at the Supply Depot this run (AREAS.depot.items with wing:) change
// the wingmen of every later cast: secs (s longer), shield (+hits), sigEvery (signature bolt that many
// shots sooner, not below sigMin; a wingman without one gets sigNew on the first buy)
function wingBoost(A) {
  if (typeof runBuffs === "undefined" || typeof DEPOT === "undefined") return A;
  let B = null;
  for (const it of DEPOT.items) {
    const n = runBuffs[it.id] | 0, U = it.wing;
    if (!U || !n) continue;
    B = B || { ...A, sig: A.sig ? { ...A.sig } : null };
    if (U.secs) B.secs += U.secs * n;
    if (U.shield) B.shield = (B.shield | 0) + U.shield * n;
    if (U.sigEvery) {
      let k = n;
      if (!B.sig && U.sigNew) { B.sig = { ...U.sigNew }; k--; }
      if (B.sig) B.sig.every = Math.max(U.sigMin || 2, B.sig.every + U.sigEvery * k);
    }
  }
  return B || A;
}
const wingOnScreen = (w, pad = 0) => w.x > -pad && w.x < FW + pad && w.y > -pad && w.y < PH + pad;
function useWing(A) {
  if (!ship || paths || slide || depot) return false;   // not while the gates are open: nothing is spent
  wingmen = wingmen.filter(w => !w.gone);
  const base = A; A = wingBoost(A);
  // the edge nearest you: they arrive where you are
  const edges = [["left", ship.x], ["right", FW - ship.x], ["top", ship.y], ["bottom", PH - ship.y]].sort((p, q) => p[1] - q[1]);
  const edge = edges[0][0], use = medalAbUse(A), sp = A.speed * A.enterMul;
  for (let k = 0, n = A.count || 1; k < n; k++) {   // b95: count defaults to 1
    const side = k % 2 ? 1 : -1, off = side * A.spread * (1 + Math.floor(k / 2));
    let x, y, vx = 0, vy = 0;
    if (edge === "left" || edge === "right") { x = edge === "left" ? -10 : FW + 10; y = clamp(ship.y + off, 20, PH - 20); vx = edge === "left" ? sp : -sp; }
    else { y = edge === "top" ? -10 : PH + 10; x = clamp(ship.x + off, 20, FW - 20); vy = edge === "top" ? sp : -sp; }
    wingmen.push({ A, base, use, side, x, y, vx, vy, a: Math.atan2(vx, -vy), ph: "in", t: A.secs, hp: A.hp, sh: A.shield | 0, shT: 0, gun: rnd(0.1, A.gap),
      inv: 0, flash: 0, thrust: 1, gone: false, outT: 0, tgt: null, look: 0, orb: rnd(0, Math.PI * 2) });
  }
}
// the alien this wingman hunts: near it and near you, boss parts first, not its partner's
function wingHunt(w, A) {
  let best = null, bs = Infinity;
  const taken = o => wingmen.some(q => q !== w && !q.gone && q.tgt === o);
  const score = (o, x, y, wt = 1) => {   // b87: a target its partner is on only counts when nothing else is free
    const sc = (wdist(w.x, w.y, x, y) + 0.6 * wdist(ship.x, ship.y, x, y)) * wt + (taken(o) ? 1e5 : 0);
    if (sc < bs) { bs = sc; best = o; }
  };
  for (const e of raiders) if (raiderSafe(e) && e.x >= 0 && e.x <= FW) score(e, e.x, wrapY(e.y), bossPart(e) ? 0.5 : 1);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) score(f, f.x, f.y, 1.3);
  if (boss && boss.entered && !boss.ghost) score(boss, boss.x, boss.y, 1.2);
  const g = wingAlpha(); if (g) score(g, g.x, g.y, 1.1);
  return best;
}
// an alpha abilities can hurt (alphaAb() in game/alphas.js: the Gyre), else null
const wingAlpha = () => typeof alphaAb === "function" ? alphaAb() : null;
const wingTgtLive = o => !!o && ((raiders.includes(o) && raiderSafe(o)) || (flitters.includes(o) && !o.dead) || (o === boss && boss.entered && !boss.ghost) || o === wingAlpha());
// where it wants to fly now (field coordinates; flying in or out: not wrapped). b87 (Connor: "move more
// fluidly, like a player"): it makes ATTACK RUNS like a pilot: it flies at where its alien will be, guns
// lined up along its nose, and once inside A.breakAt px it breaks off to one side for A.breakSecs, swings
// round and comes again. With nothing to hunt it flies loops ahead of and around you.
function wingGoal(w, A, dt) {
  if (w.ph === "out") return w.exit;
  if (w.ph === "in") return { x: clamp(ship.x + Math.cos(w.orb) * A.escort, 30, FW - 30), y: clamp(ship.y + Math.sin(w.orb) * A.escort, 30, PH - 30) };
  w.look -= dt;
  if (w.look <= 0 || !wingTgtLive(w.tgt)) {
    const t0 = w.tgt; w.tgt = wingHunt(w, A);
    w.look = wingmen.some(q => q !== w && !q.gone && q.tgt === w.tgt) ? 0.15 : 0.6;   // sharing one: look again soon for a free one
    if (w.tgt !== t0) w.brk = 0;
  }
  const t = w.tgt;
  if (w.brk > 0) {                                 // breaking off: veer to its side, then swing back round
    w.brk -= dt;
    const h = w.a + w.side * 0.9;
    return { x: wrapX(w.x + Math.sin(h) * 80), y: wrapY(w.y - Math.cos(h) * 80) };
  }
  if (t) {
    const ty = t === boss ? t.y : wrapY(t.y), dx = wdx(t.x - w.x), dy = wdy(ty - w.y), d = Math.hypot(dx, dy);
    const close = A.breakAt + (t === boss ? bossDef().h : 0);
    if (d < close) { w.brk = A.breakSecs * rnd(0.8, 1.2); w.side = Math.random() < 0.7 ? w.side : -w.side; }   // pass it, break off
    const lt = d / A.shotSpeed * (A.lead || 0);    // fly at where it will be
    return { x: wrapX(t.x + (t.vx || 0) * lt), y: wrapY(ty + (t.vy || 0) * lt) };
  }
  w.orb += w.side * 0.9 * dt;                      // nothing to hunt: loops round a spot ahead of you
  const ax = ship.x + Math.sin(ship.a) * A.escort, ay = ship.y - Math.cos(ship.a) * A.escort;
  return { x: wrapX(ax + Math.cos(w.orb) * A.escort), y: wrapY(ay + Math.sin(w.orb) * A.escort) };
}
// time's up: head out across the nearest edge
function wingLeave(w) {
  if (w.gone || w.ph === "out") return;
  const e = [[w.x, -40, w.y], [FW - w.x, FW + 40, w.y], [w.y, w.x, -40], [PH - w.y, w.x, PH + 40]];
  const k = [0, 1, 2, 3].sort((i, j) => e[i][0] - e[j][0])[0];
  w.ph = "out"; w.exit = k < 2 ? { x: e[k][1], y: w.y } : { x: w.x, y: e[k][2] };
  w.tgt = null;
  playSound("wingOut");
}
// the push away from what this escort is about to fly into (px/s/s)
function wingAvoid(w, A) {
  const V = A.avoid, look = V.look, m = V.margin + A.r + Math.hypot(w.vx, w.vy) * (V.speedMargin || 0);   // b85: more room the faster it flies
  let ax = 0, ay = 0;
  // o at (ox, oy) moving (ovx, ovy), radius rad: where will it be closest to us in the next `look` s?
  const dodge = (ox, oy, ovx, ovy, rad, k = 1) => {
    const rx = wdx(ox - w.x), ry = wdy(oy - w.y), need = rad + m, far = need + 160;
    if (rx > far || rx < -far || ry > far || ry < -far) return;
    const vx = (ovx || 0) - w.vx, vy = (ovy || 0) - w.vy, vv = vx * vx + vy * vy;
    const t = vv > 1 ? clamp(-(rx * vx + ry * vy) / vv, 0, look) : 0;
    let cx = rx + vx * t, cy = ry + vy * t, c = Math.hypot(cx, cy);
    if (c >= need) return;
    if (c < 0.5) {                                 // dead ahead: sidestep (the side we are already drifting to)
      const s = Math.sign(-vy * w.vx + vx * w.vy) || (w.side || 1);
      cx = -vy * s; cy = vx * s; c = Math.hypot(cx, cy);
      if (c < 0.01) { cx = 1; cy = 0; c = 1; }
    }
    const f = (1 - c / need) * (1 - 0.6 * t / look) * k;
    ax -= cx / c * f; ay -= cy / c * f;
  };
  // a box (a derelict's or the convoy's hull, moving hvx): keep margin px off it, now and a moment ahead
  const box = (H, hvx) => {
    for (const t of [0, look * 0.5]) {
      const x = w.x + (w.vx - hvx) * t, y = w.y + w.vy * t;
      const cx = clamp(x, H.x0, H.x1), cy = clamp(y, H.y0, H.y1), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d >= m + 4) continue;
      const nx = d > 0.01 ? dx / d : 0, ny = d > 0.01 ? dy / d : (y < (H.y0 + H.y1) / 2 ? -1 : 1);
      const f = (1 - d / (m + 4)) * 1.5; ax += nx * f; ay += ny * f;
    }
  };
  for (const r of rocks) dodge(r.x, r.y, r.vx, r.vy, ROCK_SIZES[r.size] / 2);
  for (const c of comets) if (cometOn(c)) dodge(c.x, c.y, c.vx, c.vy, 5, 1.5);
  for (const e of raiders) if (raiderOn(e)) dodge(e.x, wrapY(e.y), e.vx, e.vy, enemyRadius(e));
  for (const q of mines) if (q.t < MINE_LIFE) dodge(q.x, q.y, 0, 0, 3);
  if (boss && boss.entered && !boss.ghost) { const D = bossDef(); dodge(boss.x, boss.y, boss.vx, boss.vy, Math.max(D.w, D.h) / 2, 1.3); }
  for (const g of alphaList()) if (g.in) dodge(g.x, g.y, g.vx, g.vy, (g.D && g.D.r) || 8, 1.3);
  for (const v of evRuns()) {
    if (v.won) continue;
    const E = v.E;
    if (v.id === "blackhole") {                    // never near the horizon (its pull doesn't reach them)
      const R = v.h * V.hole + m, dx = wdx(w.x - v.x), dy = wdy(w.y - v.y), d = Math.hypot(dx, dy) || 0.01;
      if (d < R) { const f = (1 - d / R) * 3; ax += dx / d * f; ay += dy / d * f; }
      dodge(v.x, v.y, 0, 0, v.h + 2, 2);
    } else if (v.id === "pulsar") {
      dodge(v.x, v.y, 0, 0, E.coreR + 2, 2);
      if (v.ph === "warn" || v.ph === "on") {
        // the beams sweep round (spin v.w rad/s). Behind a beam is safe for the rest of its sweep. While it
        // only warns, an escort the sweep is coming for slips across the line to behind it; once it is on,
        // it keeps off the line and runs ahead of the sweep.
        const W = E.beamW / 2 + A.r + V.beam, dx = wdx(w.x - v.x), dy = wdy(w.y - v.y), d = Math.hypot(dx, dy) || 1;
        const spin = Math.sign(v.w) || 1, tx = -dy / d * spin, ty = dx / d * spin, aw = Math.atan2(dy, dx);
        const sweep = Math.PI / 2 + (W + 4) / d;   // the angle still to be swept
        for (let k = 0; k < v.stage.beams; k++) {
          const a = v.a + k * Math.PI, ahead = angTo(a, aw) * spin;   // > 0: the beam is coming for it
          if (d > (v.len[k] || 0) + A.r + 4 && v.ph === "on") continue;  // past where a meteor stops the beam
          if (v.ph === "warn") {
            if (ahead > -(W + 2) / d && ahead < sweep) { const f = 1.6 * (1 - Math.max(0, ahead) / sweep) + 0.6; ax -= tx * f; ay -= ty * f; }
            continue;
          }
          const bx = Math.cos(a), by = Math.sin(a), q = onRay(v.x, v.y, bx, by, w.x, w.y);
          if (q.t > 0 && q.d < W) {                  // on the line: straight off it, to the safe side if it can
            const side = ahead >= 0 ? 1 : -1, f = (1 - q.d / W) * 3;
            ax += tx * side * f; ay += ty * side * f;
          }
          const reach = Math.abs(v.w) * V.look * 1.5;   // about to be swept: run ahead of it
          if (ahead > 0 && ahead < reach) { const f = (1 - ahead / reach) * 2.2; ax += tx * f; ay += ty * f; }
        }
      }
    } else if (v.id === "wormholes" && v.ph !== "gone") {
      for (const P of v.P) dodge(P.x, P.y, P.vx, P.vy, E.r + 4, 2.5);
    } else if (v.id === "supernova" && v.ph === "fuse") {
      dodge(v.x, v.y, 0, 0, EV_TYPES.supernova.starR(v, E) + 4, 2);
    } else if (v.id === "derelict" && v.x != null) box(EV_TYPES.derelict.hull(v), v.vx || 0);
    else if (v.id === "convoy" && (v.st === "run" || v.st === "safe")) box(EV_TYPES.convoy.rect(v), v.vx || 0);
  }
  return [ax * V.push, ay * V.push];
}
// what this escort shoots at (null: nothing in range)
function wingTarget(w, A) {
  const cone = (x, y) => Math.abs(angTo(w.a, Math.atan2(wdx(x - w.x), -wdy(y - w.y)))) < A.cone * 1.5;   // b87: what its nose is near
  let best = null, bd = 46;
  for (const r of rocks) {                         // a meteor closing in on it comes first
    const rx = wdx(r.x - w.x), ry = wdy(r.y - w.y), d = Math.hypot(rx, ry) - ROCK_SIZES[r.size] / 2;
    if (d < bd && rx * (r.vx - w.vx) + ry * (r.vy - w.vy) < 0) { bd = d; best = r; }
  }
  if (best) return best;
  bd = A.range;
  const near = (o, x, y, wt = 1) => { if (!cone(x, y)) return; const d = wdist(w.x, w.y, x, y) * wt; if (d < bd) { bd = d; best = o; } };
  for (const e of raiders) if (raiderSafe(e)) near(e, e.x, wrapY(e.y), bossPart(e) ? 0.6 : 1);
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) near(f, f.x, f.y);
  if (boss && boss.entered && !boss.ghost) near(boss, boss.x, boss.y);
  const g = wingAlpha(); if (g) near(g, g.x, g.y);
  if (best) return best;
  bd = A.range * 0.8;
  for (const r of rocks) near(r, r.x, r.y);
  return best;
}
// b87: its gun fires along its nose, like yours: it shoots what it is lined up on (A.cone rad either side,
// leading a moving target): a meteor about to hit it first, else an alien in range, else (no alien near) a meteor
function wingShoot(w, A, dt) {
  w.gun -= dt;
  if (w.gun > 0 || w.ph !== "hunt") return;
  const t = wingTarget(w, A);
  if (!t) return;
  const dx = wdx(t.x - w.x), dy = wdy((t === boss ? t.y : wrapY(t.y)) - w.y), lt = Math.hypot(dx, dy) / A.shotSpeed * (A.lead || 0);
  const ax = dx + (t.vx || 0) * lt, ay = dy + (t.vy || 0) * lt, want = Math.atan2(ax, -ay);
  if (Math.abs(angTo(w.a, want)) > A.cone) return;
  w.gun = A.gap * rnd(0.9, 1.1);
  // b91: every sigEvery-th shot is its ship's signature bolt (A.ship's weapon's charged shot: its look,
  // trail and burst), with sig.dmg more damage and sig.pierce hits through
  const C = A.sig && (A.sigShip || A.ship) ? (WEAPONS[(SHIPS.find(h => h.id === (A.sigShip || A.ship)) || {}).weapon] || {}).charged : null;
  const sig = C && (w.n = (w.n || 0) + 1) % A.sig.every === 0;
  const shoot = Math.atan2(ay, ax), nx = Math.sin(w.a), ny = -Math.cos(w.a), spd = A.shotSpeed * (sig ? A.sig.speedMul || 1 : 1);
  const s0 = { x: wrapX(w.x + nx * 5), y: wrapY(w.y + ny * 5), vx: Math.cos(shoot) * spd + w.vx * 0.3, vy: Math.sin(shoot) * spd + w.vy * 0.3,
    life: A.range / spd * (sig ? A.sig.lifeMul || 1 : 1) + 0.1, look: A.look, dmg: weaponPower() * (A.dmg || 1), pr: A.pierce | 0, o: 1, ab: 1, wm: 1, use: w.use };
  if (sig) {
    Object.assign(s0, { look: C.look || A.look, fx: C.fx || null, burst: C.burst || null, dmg: s0.dmg + (A.sig.dmg | 0), pr: A.sig.pierce | 0, pad: C.pad || 0,
      nvFx: C.name === "NOVA BOLT" ? 1 : 0, nvPhase: rnd(0, Math.PI * 2), nvEmit: 0.025 });
    playSound(C.sound, 0.6);
  } else sfx.orbShot();
  shots.push(s0);
}
function wingHit(w) {
  if (w.inv > 0) return;
  const A = w.A;
  w.inv = 0.6; w.flash = 0.2;
  // b93: A.shield hits are taken by its shield first; it recharges one every A.shieldRegen s it isn't hit
  if (w.sh > 0) { w.sh--; w.shT = A.shieldRegen || 0; explode(w.x, w.y, "#7fe8ff", 12, 45); sfx.bump(); return; }
  w.hp--; w.shT = A.shieldRegen || 0;
  if (w.hp > 0) { explode(w.x, w.y, "#5dff8a", 10, 40); sfx.bump(); return; }
  explode(w.x, w.y, "#5dff8a", 16, 55); explode(w.x, w.y, "#ffb04a", 10, 40); sfx.orbLost();
  w.gone = true; w.outT = 0;                       // shot down: no warp-out ring
}
// one escort touching things: alien shots and rams hurt it; it breaks a meteor it can't dodge
function wingTouch(w, A) {
  abCtx = w.use;
  for (const q of eshots) if (q.life > 0 && wdist(q.x, q.y, w.x, w.y) < A.r + 1 + (q.big || 0) * 0.5) { q.life = 0; wingHit(w); break; }
  if (!w.gone) {
    const i = hitRock(w.x, w.y, A.r - 1);
    if (i >= 0) { if (!chipRock(i)) scoreBreak(i, w.vx, w.vy, "ability"); wingHit(w); }
  }
  if (!w.gone) for (const e of raiders) {
    if (!raiderSafe(e) || wdist(w.x, w.y, e.x, wrapY(e.y)) > enemyRadius(e) + A.r - 1) continue;
    abHitRaider(e, weaponPower() * 2);
    if (!raiderDef(e.kind).harmless) wingHit(w);
    break;
  }
  if (!w.gone) for (const f of flitters) if (flitHit(f, w.x, w.y, A.r + 1)) killFlitter(f, true, false);   // larvae just pop
  if (!w.gone && boss && boss.entered && !boss.ghost && bossRect(w.x, w.y, A.r)) wingHit(w);
  if (!w.gone) for (const c of comets) if (cometOn(c) && wdist(w.x, w.y, c.x, c.y) < A.r + 4) { wingHit(w); break; }
  abCtx = null;
  for (const v of evRuns()) {                      // the hulls are solid (they bump off, no harm)
    if (v.won) continue;
    if (v.id === "derelict" && v.x != null) evBoxPush(w, A.r, EV_TYPES.derelict.hull(v), 0.5, v.vx || 0);
    else if (v.id === "convoy" && (v.st === "run" || v.st === "safe")) evBoxPush(w, A.r, EV_TYPES.convoy.rect(v), 0.5, v.vx || 0);
  }
}
function updateWingmen(dt) {
  if (!wingmen.length) return;
  const live = ship && ship.alive && state === "play" && !paths && !slide && !depot;
  for (const w of wingmen) {
    if (w.gone) { w.outT -= dt; continue; }
    const A = w.A;
    if (w.ph === "hunt") w.t -= dt;
    if (w.inv > 0) w.inv -= dt;
    if (w.flash > 0) w.flash -= dt;
    if (A.shieldRegen && w.sh < (A.shield | 0) && (w.shT -= dt) <= 0) { w.sh++; w.shT = A.shieldRegen; explode(w.x, w.y, "#bff4ff", 8, 25); }   // b93: its shield comes back
    if (!live || w.t <= 0) wingLeave(w);
    // b87: it flies like your ship: a nose that turns at most A.turn rad/s toward where it wants to go (the
    // push away from anything in its way bent in), thrust along the nose, and A.grip: how fast its drift
    // lines up with the nose (lower = more slide). Sharp turns and close calls ease the throttle.
    const G = wingGoal(w, A, dt), wrapped = w.ph === "hunt";
    const top = (A.speed + S().topSpeed * A.follow) * (wrapped ? 1 : A.enterMul);
    let gx = wrapped ? wdx(G.x - w.x) : G.x - w.x, gy = wrapped ? wdy(G.y - w.y) : G.y - w.y;
    const gl = Math.hypot(gx, gy) || 1;
    const [ax0, ay0] = wingAvoid(w, A), av = Math.hypot(ax0, ay0) / A.avoid.push;
    const ax = ax0 / A.avoid.push, ay = ay0 / A.avoid.push, keep = 1 - Math.min(0.85, av);
    const want = Math.atan2(gx / gl * keep + ax * 1.6, -(gy / gl * keep + ay * 1.6));
    const turn = angTo(w.a, want);
    w.a += clamp(turn, -A.turn * dt, A.turn * dt);
    const thr = clamp(1 - Math.max(0, Math.abs(turn) - 0.8) * 0.5 - Math.min(0.5, av * 0.4), 0.35, 1);
    const sp0 = Math.hypot(w.vx, w.vy), sp = sp0 + clamp(top * thr - sp0, -A.accel * dt, A.accel * dt);
    const k = Math.min(1, A.grip * dt), hx = Math.sin(w.a) * sp, hy = -Math.cos(w.a) * sp;
    w.vx += (hx - w.vx) * k; w.vy += (hy - w.vy) * k;
    w.x += w.vx * dt; w.y += w.vy * dt;
    if (wrapped) { w.x = wrapX(w.x); w.y = wrapY(w.y); }
    else if (w.ph === "in" && wingOnScreen(w, -6)) w.ph = "hunt";            // fully on the screen: it wraps like you now
    else if (w.ph === "out" && !wingOnScreen(w, 12)) { w.gone = true; w.outT = 0; continue; }   // off the screen: gone
    w.thrust = thr;
    if (w.thrust > 0.25 && Math.random() < dt * 40) {   // engine sparks
      const nx = Math.sin(w.a), ny = -Math.cos(w.a);
      particles.push({ x: w.x - nx * 5 + rnd(-1, 1), y: w.y - ny * 5 + rnd(-1, 1), vx: -nx * rnd(20, 50), vy: -ny * rnd(20, 50), life: rnd(0.1, 0.25), color: Math.random() < 0.5 ? "#ffb04a" : "#ffffff", nw: !wrapped });
    }
    wingShoot(w, A, dt);
    if (wingOnScreen(w)) wingTouch(w, A);
  }
  wingmen = wingmen.filter(w => !w.gone || w.outT > 0);
}
function drawWingmen(p) {
  for (const w of wingmen) {
    if (w.gone || (w.inv > 0 && Math.floor(time * 14) % 2)) continue;
    if (w.ph === "hunt" && w.t < 1.5 && Math.floor(time * 8) % 2) ctx.globalAlpha = 0.6;   // about to leave: it blinks
    const img = w.A.sprite ? shipSprite(p, w.a, null, w.A.sprite) : shipSprite(p, w.a, w.A.ship);   // b91: or a fleet ship's own frame
    if (w.ph === "hunt") drawWrapped(img, w.x, w.y);
    else ctx.drawImage(img, Math.round(w.x - img.width / 2), Math.round(w.y - img.height / 2) + TOP);   // half off the edge: no wrap
    ctx.globalAlpha = 1;
    if (w.sh > 0 && Math.floor(time * 3) % 3) pixRing(w.x, w.y, w.A.r + 3 + (w.sh > 1 ? 1 : 0), w.sh > 1 ? "#ffffff" : "#7fe8ff", 18);   // b93: its shield
  }
}

// ---------- HOLO DECOY (type decoy) ----------
// A hologram of your ship stays where you were (drifting on A.carry x your speed, slowing by A.drag /s)
// for A.secs. While it is out the aliens (updateEnemy), the alphas (updateAlpha) and the boss's aimed guns
// (bossAim) see it as your ship: main.js runs them inside asDecoy(), which puts your ship's position,
// speed and heading where the decoy is, and puts them back after. Real hits still check your real ship.
// It soaks up A.hp alien shots, then bursts (or when its time is up) as a mini nova.
let decoy = null, decoySave = null;
const realShip = () => decoySave || ship;                 // your ship's real position, even inside asDecoy()
const aimPt = () => decoy && ship && ship.alive ? decoy : ship;   // what alien guns aim at
function useDecoy(A) {
  if (!ship) return false;
  decoy = { A, x: ship.x, y: ship.y, vx: ship.vx * A.carry, vy: ship.vy * A.carry, a: ship.a, t: A.secs, hp: A.hp, flash: 0,
    blast: { id: A.id, radius: A.radius, secs: A.blastSecs, push: A.push, bossDamage: A.bossDamage, blastSound: A.blastSound } };
  explode(ship.x, ship.y, "#7fe0ff", 10, 35);
}
function asDecoy(fn, dt) {
  const D = decoy, s = ship;
  if (!D || !s || !s.alive) return fn(dt);
  const R = decoySave = { x: s.x, y: s.y, vx: s.vx, vy: s.vy, a: s.a };
  s.x = D.x; s.y = D.y; s.vx = D.vx; s.vy = D.vy; s.a = D.a;
  try { fn(dt); }
  finally { decoySave = null; s.x = R.x; s.y = R.y; s.vx = R.vx; s.vy = R.vy; s.a = R.a; }
}
// a hit on your ship from inside asDecoy() (an alpha ramming you): taken where your ship really is
function hurtReal(cause) {
  const R = decoySave, s = ship;
  if (!R) return hurt(cause);
  const D = { x: s.x, y: s.y, vx: s.vx, vy: s.vy, a: s.a };
  s.x = R.x; s.y = R.y; s.vx = R.vx; s.vy = R.vy; s.a = R.a;
  try { hurt(cause); }
  finally { if (decoySave) { s.x = D.x; s.y = D.y; s.vx = D.vx; s.vy = D.vy; s.a = D.a; } }
}
function decoyPop() {
  const D = decoy;
  decoy = null;
  if (D) startMiniNova(D.blast, D.x, D.y);
}
function updateDecoy(dt) {
  const D = decoy;
  if (!D) return;
  if (!ship || !ship.alive || state !== "play" || paths || slide) { decoy = null; return; }
  D.t -= dt;
  if (D.flash > 0) D.flash -= dt;
  const k = Math.exp(-D.A.drag * dt);
  D.vx *= k; D.vy *= k;
  D.x = wrapX(D.x + D.vx * dt); D.y = wrapY(D.y + D.vy * dt);
  for (const q of eshots) if (q.life > 0 && wdist(q.x, q.y, D.x, D.y) < 5 + (q.big || 0) * 0.5) {
    q.life = 0; D.hp--; D.flash = 0.15; explode(q.x, q.y, "#7fe0ff", 5, 30); sfx.beamHit();
  }
  if (D.t <= 0 || D.hp <= 0) decoyPop();
}
function drawDecoy(p) {
  const D = decoy;
  if (!D) return;
  const end = D.t < 1.2, blink = Math.floor(time * (end ? 16 : 8)) % 2;
  ctx.globalAlpha = D.flash > 0 ? 0.9 : 0.35 + 0.2 * blink;
  const jx = Math.floor(time * 20) % 7 === 0 ? 1 : 0;      // a hologram's glitch now and then
  drawWrapped(shipSprite(p, D.a), D.x + jx, D.y);
  ctx.globalAlpha = 1;
  if (blink) pixRing(D.x, D.y, 8, "#7fe0ff", 14, 1, time * 3);
}

// ---------- STASIS FIELD (type stasis) ----------
// A bubble where you cast it, growing to A.radius px in A.grow s, for A.secs. Meteors, aliens (not the
// boss's relays or pylons), larvae and alien shots inside it are pinned where they were caught: put
// back there every frame after everything else has moved (main.js calls updateStasis late), with no
// speed, guns held. Things that drift in later freeze too. When it ends, meteors, larvae and shots
// get their old speed back; aliens just fly on.
let stasis = null;
function useStasis(A) {
  if (!ship) return false;
  stasis = { A, x: ship.x, y: ship.y, t: A.secs, age: 0, R: 0, pin: new Map() };
}
function stasisCatch(F, o, x, y, size, kind) {
  if (F.pin.has(o) || wdist(F.x, F.y, x, y) > F.R + size) return;
  F.pin.set(o, { x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, k: kind, shoot: Math.max(o.shoot || 0, 0.6) });
  if (kind !== "shot") explode(x, y, "#bfe8ff", 3, 18);
}
function stasisRelease() {
  const F = stasis;
  stasis = null;
  if (!F) return;
  for (const [o, P] of F.pin) if (P.k !== "raider") { o.vx = P.vx; o.vy = P.vy; }
}
function updateStasis(dt) {
  const F = stasis;
  if (!F) return;
  F.t -= dt; F.age += dt;
  if (F.t <= 0 || state !== "play" || paths || slide) { stasisRelease(); return; }
  F.R = F.A.radius * Math.min(1, F.age / (F.A.grow || 0.01));
  for (const r of rocks) stasisCatch(F, r, r.x, r.y, ROCK_SIZES[r.size] * 0.3, "rock");
  for (const e of raiders) if (raiderSafe(e) && !bossPart(e)) stasisCatch(F, e, e.x, wrapY(e.y), enemyRadius(e), "raider");
  for (const f of flitters) if (!f.dead) stasisCatch(F, f, f.x, f.y, 2, "flit");
  for (const q of eshots) if (q.life > 0) stasisCatch(F, q, q.x, q.y, 0, "shot");
  for (const [o, P] of F.pin) {
    o.x = P.x; o.y = P.y; o.vx = 0; o.vy = 0;
    if (P.k === "shot") o.life += dt;              // a frozen shot doesn't burn out
    else if (P.k === "raider") { o.shoot = P.shoot; o.tell = false; }   // its gun is held
  }
}
function drawStasis(p) {
  const F = stasis;
  if (!F) return;
  const fade = Math.min(1, F.t / 0.6), on = fade > 0.5 || Math.floor(time * 12) % 2;
  if (!on) return;
  ctx.globalAlpha = 0.09 * fade; ctx.fillStyle = "#7fc8ff";
  ctx.beginPath(); ctx.arc(Math.round(F.x), Math.round(F.y) + TOP, F.R, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  pixRing(F.x, F.y, F.R, "#bfe8ff", 64, 1, -time * 0.4);
  pixRing(F.x, F.y, Math.max(0, F.R - 3), "#ffffff", 12, 1, -time * 0.4);     // the clock's ticks
  for (const [o, P] of F.pin) if (P.k === "raider" && raiders.includes(o)) pixRing(o.x, wrapY(o.y), enemyRadius(o) + 2, "#bfe8ff", 10, 1, time);
}

// ---------- OVERDRIVE (type overdrive) ----------
// For A.secs every main-gun shot brings the gun's signature bolt (like a weapon cache), the gun fires A.gapMul
// x as far apart, and A.extraShots more of your shots may be in flight (fire() in game/player.js).
// Its shots don't charge your buttons.
let abOver = null;
function useOverdrive(A) {
  if (!ship) return false;
  abOver = { A, t: A.secs };
  fireTimer = 0;
  explode(ship.x, ship.y, "#ffd23a", 10, 40);
}
function updateOverdrive(dt) {
  if (!abOver) return;
  if (!ship || !ship.alive) { abOver = null; return; }
  abOver.t -= dt;
  if (abOver.t <= 0) abOver = null;
}
function drawOverdrive() {
  if (!abOver || !ship || !ship.alive || ship.warping > 0) return;
  const fl = Math.floor(time * 20) % 2, end = abOver.t < 1 && Math.floor(time * 10) % 2;
  if (end) return;
  pixRing(ship.x, ship.y, 8 + fl, "#ffd23a", 14, 1, time * 7);
  pixRing(ship.x, ship.y, 10 - fl, "#ff6a10", 10, 1, -time * 6);
}
// everything above, drawn over the field (game/draw.js)
function drawB83(p) { drawStasis(p); drawDecoy(p); drawWingmen(p); drawOverdrive(); }
function clearB83() { wingmen = []; decoy = null; decoySave = null; abOver = null; stasisRelease(); }

// the controller's two ability buttons read these
function slotInfo(i) {
  const A = slotAbility(i);
  if (!A) return null;
  const info = { label: A.label || A.name, icon: ABILITY_ART[A.id], ready: abilityReady(i) };
  if (A.cooldown) info.charge = 1 - abilityCooldown(A) / (A.type === "warp" ? warpGap() : A.cooldown);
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
// launch the ship's orbiters that are missing (at launch, at every new sector and at a respawn)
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
      if (o.cd <= 0) o.cd = ORBITER_POWERS[c.power](o, c) ? orbCooldown(c) : ORB.powerRetry;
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
    if (!best) { o.t = ORB.idleGap; return; }
    o.t = orbGap(c) * rnd(1 - ORB.jitter, 1 + ORB.jitter);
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
