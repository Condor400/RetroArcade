"use strict";
/* NOVA: combat and scoring
   Shots, gems, collisions, scoring, effects, life and death. */

// ---------- shots, gems & collisions ----------
function moveShots(list, dt) {
  for (const s of list) {
    const sk = (s.c && s.c.seek) || (s.w && s.w.seek);   // b53: a gun's own seek (slow guns) covers its normal shots, and its signature shot unless that has one
    if (sk) seekShot(s, sk, dt);
    const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
    s.x = wrapX(nx); s.y = wrapY(ny);
    s.life -= dt;
    if (s.c && s.c.toEdge && !s.edged && !s.home) toEdgeShot(s, dt, nx < 0 || nx >= FW || ny < 0 || ny >= PH);

    if (s.nvFx && s.life > 0) novaAfterTrail(s, dt);   // the Nova Bolt's afterimage (game/sigfx.js)
    if (s.fx && s.life > 0) sigTrail(s, dt);          // signature shot trails (game/sigfx.js)
  }
  return list.filter(s => s.life > 0);
}
// a toEdge shot (the Nova Bolt; not a portal bolt): it always gets to the screen edge, also when seeking has
// turned it since it was fired. b86 (Connor: no camping by an edge and shooting through): its first wrap
// leaves it CFG.edgeWrapKeep of the life it has left. l0 moves along, so l0 - life stays the time it has flown.
function toEdgeShot(s, dt, wrapped) {
  let d = 0;
  if (wrapped) { s.edged = 1; d = -Math.max(0, s.life) * (1 - CFG.edgeWrapKeep); }
  else if (s.life <= 0 && s.life + dt > 0 && (s.edgeAdds | 0) < 3) {   // ran out this step (not used up by a hit); at most 3 times, so a circling bolt can't fly forever
    s.edgeAdds = (s.edgeAdds | 0) + 1; d = edgeSecs(s.x, s.y, s.vx, s.vy) + 0.02 - s.life;
  }
  s.life += d; if (s.l0) s.l0 += d;
}
// b43 HUNTER BOLT (weapons[].charged.seek {range, turn}): turn toward the nearest raider, Flitter, comet or boss
function seekShot(s, k, dt) {
  let best = null, bd = k.range;
  const look = (x, y) => { const d = wdist(s.x, s.y, x, y); if (d < bd) { bd = d; best = { x, y }; } };
  for (const e of raiders) if (raiderSafe(e)) look(e.x, wrapY(e.y));
  for (const f of flitters) if (!f.dead) look(f.x, f.y);
  for (const c of comets) if (cometOn(c)) look(c.x, c.y);
  if (boss && boss.entered && !boss.ghost) look(boss.x, boss.y);
  if (!best) return;
  const want = Math.atan2(wdy(best.y - s.y), wdx(best.x - s.x)), cur = Math.atan2(s.vy, s.vx), sp = Math.hypot(s.vx, s.vy);
  let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
  const a = cur + clamp(d, -k.turn * dt, k.turn * dt);
  s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
}
function hitRock(x, y, pad, skip) {
  for (let i = 0; i < rocks.length; i++) {
    const r = rocks[i];
    if (skip && skip.has(r)) continue;             // a piercing bolt leaves the pieces of what it just broke alone
    if (wdist(x, y, r.x, r.y) < ROCK_SIZES[r.size] / 2 - 1 + pad) return i;
  }
  return -1;
}
// A hit on the ship: Last Light periodically cancels one hit.
function hurt(cause) {
  alphaHurt();                                       // b65: a hit while an alpha flies spoils its no-hit medal
  if (guardUp) {                                     // Bulwark: its shield takes the first hit each wave
    guardUp = false; ship.inv = PLR.shieldInvulnSecs; statPower("bulwark shield"); statShieldBroken(guardSrc); statSaved("shield", cause);
    explode(ship.x, ship.y, pal().plHi, 16, 45); shipSfx("hit"); popup(ship.x, ship.y - 10, "SHIELD");
    return;
  }
  const ll = S().lastLight;
  if (ll > 0 && lastLightTimer <= 0) {
    lastUsed = true; lastLightTimer = ll; ship.inv = PLR.lastLightInvulnSecs; statPower("last light"); statLastLight(); statSaved("last light", cause);
    explode(ship.x, ship.y, PLAYER_COL, 20, 50); sfx.lucky(); medal("secondwind");
    bannerText = "LAST LIGHT!"; bannerText2 = ""; bannerTimer = 1.2;
    return;
  }
  killShip(cause);
}
// the ship picks up a gem (also: leftover gems swept up when you take a path)
function collectGem(g) {
  const st = S();
  if (g.crate) {                                     // b41: a salvage crate: a ship part for the purse (game/economy.js)
    g.life = 0; g.got = 1;
    const name = carryPart(g.crate);
    bannerText = "SALVAGE: " + name; bannerText2 = g.crate.proto === 2 ? "FLAGSHIP PART! BANK IT AT A DEPOT" : g.crate.proto ? "PROTOTYPE PART! BANK IT AT A DEPOT" : "BANK IT AT A SUPPLY DEPOT"; bannerTimer = g.crate.proto ? 3 : 2;
    explode(g.x, g.y, "#ffd23a", 14, 40); sfx.crate(); statPower("salvage crate");
    return;
  }
  g.life = 0; g.got = 1; popup(g.x, g.y - 6, addScore(gemPoints(), "gem")); statPower("gem"); sfx.gem(); achCount("gems", CFG.achievementGoals.gems, "gems");
  medalGem(); gemGot();
  if (++gemsGot === FEAT.gemsCount) prFeat(FEAT.gems);
  // gems are salvage: points and the currency (into the purse), and while the ship is missing an orbiter it
  // lost this sector, every gemOrbiter gems bring one back (gems don't count toward it otherwise,
  // or under NO RESUPPLY)
  if (missingOrbiters().length && !SEC().noOrbiters) {        // NO RESUPPLY: not this sector
    if (++gemOrbCount >= st.gemOrbiter) { gemOrbCount = 0; restoreOrbiter(); }
    else popup(ship.x, ship.y - 12, "ORBITER " + gemOrbCount + "/" + st.gemOrbiter);
  }
  explode(g.x, g.y, pal().gem, 8, 30);
}
// extra damage from the main gun's traits: TWIN LASER point blank, REPEATER vs bosses and elites
let breakGemMul = 1;
function gunBonus(W, flew, heavy) {
  if (!W) return 0;
  return (W.closeDmg && flew < W.closeSecs ? W.closeDmg : 0) + (W.heavyDmg && heavy ? W.heavyDmg : 0);
}
// a splash (FLAK SHELL; b54 also OVERCHARGED RAIL and CORE DRILL, charged.splash px in config.js): small meteors
// within r break, raiders within r (except the one it hit) take 1 damage. T: the signature shot, for its look
function splashAt(x, y, r, chg, skip, T) {
  const fx = T && T.fx || "flakShell";
  if (fx !== "flakShell") { explode(x, y, T.burst || "#ffffff", 8, r * 3.5); explode(x, y, "#ffffff", 4, r * 2); }   // b54: a quick burst out to its reach
  else if (!sigOn("flakShell")) { explode(x, y, "#ff7a2a", 14, 70); explode(x, y, "#ffffff", 6, 40); }   // else its own explosion (game/sigfx.js)
  for (let i = rocks.length - 1; i >= 0; i--) {
    const k = rocks[i];
    if (k && k.size === SMALL && !k.iron && wdist(x, y, k.x, k.y) < r) scoreBreak(i, 0, 0, chg ? "shot" : "nocharge");
  }
  for (const e of raiders.slice()) {
    if (e === skip || !raiderSafe(e) || wdist(x, y, e.x, e.y) >= r + enemyRadius(e)) continue;
    if (--e.hp > 0) { e.flash = 0.1; continue; }
    killEnemy(e, true, chg);
  }
}
function collide() {
  // player shots (yours, the orbiters' and Shatter sparks) vs meteors, raiders and Flitters
  // (checked in small steps so fast shots never skip)
  const st = S(), pierce = st.pierce > 0, shot0 = shots;
  for (const s of shots) {
    if (s.life <= 0) continue;
    statBy = s.g ? (s.c ? "sig" : "gun") : s.sp ? "spark" : s.o && !s.wm ? "orb" : "";   // run stats: whose shot it is ("": the ability in s.use)
    abCtx = s.use || null;                             // an ability bolt (s.use): its kills count for that use's medals
    const i = hitRock(s.x, s.y, 1 + (s.pad || 0), s.skip);   // pad: a NOVA BOLT's bigger hit size
    const chg = !(s.ab || s.nc), W = s.w, T = s.c;   // T: a signature shot's own numbers (weapons[].charged)              // ability bolts (and weapons with chargesAbility: false) don't charge the slot; W: the main gun's traits
    if (i >= 0 && rocks[i].meal) { mawFeed(rocks[i], s); s.life = 0; continue; }   // b23: the Maw's meal: shots drive it into the mouth
    if (i >= 0 && (!s.so || rocks[i].size === SMALL)) {
      if (chipRock(i)) { s.life = 0; continue; }       // an iron meteor takes more than one hit
      s.hit = 1;
      const n0 = rocks.length - 1;                     // the pieces land at the end of the list
      breakGemMul = (T && T.gemMul) || (W && W.gemMul) || 1;   // MINING LASER (and its CORE DRILL): more gems from small meteors
      const sz = scoreBreak(i, s.vx, s.vy, s.ab ? "ability" : s.sp ? "spark" : chg ? "shot" : "nocharge");
      const crum = T && T.crumble != null ? T.crumble : W && W.crumble;
      if (crum && sz !== SMALL && rocks.length > n0 && Math.random() < crum) scoreBreak(n0, 0, 0, "chain");   // MINING LASER: a piece crumbles too
      breakGemMul = 1;
      if (s.burst) sigBoom(s);   // signature shot impact: its own explosion (game/sigfx.js)
      if (T && T.splash) { splashAt(s.x, s.y, T.splash, chg, null, T); if (!(s.pr > 0)) { s.life = 0; continue; } }   // splash; b54: a piercing shot (Rail, Drill) flies on
      if (s.pr > 0) { s.pr--; s.skip = s.skip || new Set(); for (const k of rocks.slice(Math.max(0, n0))) s.skip.add(k); continue; }   // ACCELERATOR: flies on
      if (!(sz === SMALL && pierce && !s.o)) s.life = 0;   // pierce stat (boons): shots go through small meteors
      continue;
    }
    const e = raiders.find(e => raiderSafe(e) && wdist(s.x, s.y, e.x, e.y) < enemyRadius(e) + 1 + (s.pad || 0));
    if (e) {
      s.hit = 1;
      const flew = s.l0 ? s.l0 - s.life : 0;
      e.hp -= (s.dmg || 1) + gunBonus(W, flew, !!e.elite);
      if (s.burst) sigBoom(s);  // signature shot impact
      if (T && T.splash) {                             // splash; b54: a piercing shot that kills flies on
        splashAt(s.x, s.y, T.splash, chg, e, T);
        if (e.hp > 0) { s.life = 0; e.flash = 0.1; sfx.raiderHit(); continue; }
        if (s.pr > 0) s.pr--; else s.life = 0;
        killEnemy(e, true, chg); continue;
      }
      if (e.hp > 0) { s.life = 0; e.flash = 0.1; sfx.raiderHit(); continue; }
      if (s.l0 && !s.o && !s.ab && s.life <= s.l0 * (1 - PILOT.longShot) + 1e-9) medal("longshot", e.x, e.y);   // the shot flew most of its range
      if (s.thru) medal("portal", e.x, e.y);           // b38: it came out of a wormhole
      if (s.pr > 0) s.pr--; else s.life = 0;           // ACCELERATOR: a kill doesn't stop it
      killEnemy(e, true, chg); continue;
    }
    if (alphaShot(s, W, T, chg)) continue;            // b65/b70: the alpha (game/alphas.js); b87: ability bolts hit the Gyre
    if (bossRect(s.x, s.y, 1 + (s.pad || 0))) {
      if (s.cap && s.cap.n >= s.cap.max && boss.entered) { s.life = 0; explode(s.x, s.y, "#8a8aa0", 2, 20); continue; }   // an ability's spent bolts (s.cap) fizzle on the hull
      if (hitBoss((s.dmg || 1) + gunBonus(W, s.l0 ? s.l0 - s.life : 0, true), s.x, s.y, chg)) { if (s.cap) s.cap.n++; if (s.burst) sigBoom(s); if (T && T.splash) splashAt(s.x, s.y, T.splash, chg, null, T); s.life = 0; continue; }
    }
    const c = comets.find(c => cometOn(c) && Math.hypot(s.x - c.x, s.y - c.y) < CFG.hits.cometShot);
    if (c) { killComet(c, true, chg); s.life = 0; continue; }
    if (evShot(s)) { s.life = 0; continue; }           // b38: a derelict's containers and hull (game/events.js)
    const m = mines.find(m => m.t < MINE_LIFE && wdist(s.x, s.y, m.x, m.y) < 3);
    if (m) { killMine(m, true); s.life = 0; continue; }
    for (const f of flitters) if (flitHit(f, s.x, s.y, CFG.hits.flitterShot)) { killFlitter(f, true, chg); s.life = 0; break; }
  }
  statBy = ""; abCtx = null;
  let landed = 0;                                    // run stats: main-gun shots that hit something
  for (const s of shot0) if (s.life <= 0 && s.g) landed++;   // (a kill can swap the shots list mid-loop)
  if (landed) statShotHit(landed);
  for (const s of shot0) if (s.g && !s.hitN && (s.hit || s.life <= 0)) { s.hitN = 1; statGunHit(!!s.c); }   // each shot once, piercing ones at their first hit
  shots = shots.filter(s => s.life > 0);

  // raider shots break meteors too (no points)
  for (const s of eshots) {
    if (evEshot(s)) { s.life = 0; continue; }          // b38: a derelict's hull is cover
    const i = hitRock(s.x, s.y, 0);
    if (i >= 0 && rocks[i].meal) continue;            // the Maw's own shots pass through its meal
    if (i >= 0) { if (!chipRock(i)) breakRock(i, s.vx, s.vy); s.life = 0; }
  }
  eshots = eshots.filter(s => s.life > 0);

  // raider vs meteor (a Lancer mid-dash smashes through)
  for (const e of raiders.slice()) {
    if (!raiderSafe(e) || e.x < 0 || e.x > FW || e.relay || e.pylon) continue;   // relays fly in the Harrow's shield; pylons stay put
    const i = hitRock(e.x, wrapY(e.y), enemyRadius(e) - 2);
    if (i >= 0) { breakRock(i, e.vx, e.vy); if (e.dash <= 0) killEnemy(e, false); }
  }
  // a comet smashes through meteors, raiders and Flitters (no points); a big meteor stops it
  for (const c of comets) if (cometOn(c)) cometSmash(c);
  comets = comets.filter(c => c.x > -100);
  mines = mines.filter(m => m.t < MINE_LIFE);
  // Flitters that fly into a meteor are gone (no points)
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE && hitRock(f.x, f.y, 1) >= 0) killFlitter(f, false);

  if (!ship || !ship.alive || ship.warping > 0) return;
  // gems
  for (const g of gems) {
    if (wdist(ship.x, ship.y, g.x, g.y) < st.gemPickup) collectGem(g);
  }
  gems = gems.filter(g => g.life > 0);

  // orbiters take a hit for you: a meteor or an alien shot that touches one destroys it (larvae just pop)
  // (not during a Nova Pulse: the ship and its drones are covered until the blast is over)
  if (!novaShield()) for (let k = orbiters.length - 1; k >= 0; k--) {
    const p = orbPos(k);
    const i = hitRock(p.x, p.y, ORB.hit.rock);
    if (i >= 0) { statBy = "orb"; scoreBreak(i, 0, 0, "orb"); statBy = ""; loseOrbiter(k, p, "meteor"); continue; }
    const s = eshots.find(s => s.life > 0 && wdist(p.x, p.y, s.x, s.y) < ORB.hit.shot);
    if (s) { s.life = 0; loseOrbiter(k, p, "shot"); continue; }
    const f = flitters.find(f => flitHit(f, p.x, p.y, ORB.hit.flitter));
    if (f) { statBy = "orb"; killFlitter(f, true); statBy = ""; }   // b62 (Connor): larvae are harmless, a drone just pops them
  }
  eshots = eshots.filter(s => s.life > 0);

  statBy = "ram";                                    // run stats: from here on it is your hull (subStepShots clears it)
  // b62 (Connor): ramming larvae does no harm to the ship, its orbiters or its shield: they just pop (the whole chain)
  for (const f of flitters) if (flitHit(f, ship.x, ship.y, shipR() + CFG.hits.flitterShip)) killFlitter(f, true);
  if (ship.inv > 0 || paths || novaShield()) return;   // nothing hits you while the gates are open or a Nova Pulse is out
  // ship vs meteors, raider, Flitters, raider shots
  const i = hitRock(ship.x, ship.y, shipR() - 1);
  if (i >= 0) {
    const sz = rocks[i].size;
    if ((sz === 1 || sz === SMALL) && st.ramCooldown > 0 && ironTimer <= 0) {      // Kinetic plating recharges during combat
      ironUsed = true; ironTimer = st.ramCooldown; ship.inv = PLR.platingInvulnSecs; scoreBreak(i, ship.vx, ship.vy, "ram"); statPower("kinetic plating"); statSaved("plating", ROCK_NAMES[sz] + " meteor");
      popup(ship.x, ship.y - 10, "KINETIC PLATING"); return;
    }
    scoreBreak(i, ship.vx, ship.vy, "ram"); return hurt(ROCK_NAMES[sz] + " meteor");
  }
  const sr = shipR();
  const e = raiders.find(e => raiderSafe(e) && wdist(ship.x, ship.y, e.x, e.y) < enemyRadius(e) + sr - 1);
  if (e) { killEnemy(e, true); if (!raiderDef(e.kind).harmless) return hurt(e.kind); }   // a Spindle pylon just pops
  const reach = boss && boss.entered && (BOSS_AI[boss.kind] || {}).touch;
  if (reach && reach(boss, sr)) return hurt(boss.kind);
  if (boss && boss.entered && !(boss.grace > 0) && bossRect(ship.x, ship.y, sr + CFG.hits.bossShip)) return hurt(boss.kind);   // no ramming damage on its way in
  const c = comets.find(c => cometOn(c) && Math.hypot(wdx(ship.x - c.x), wdy(ship.y - c.y)) < CFG.hits.cometShip + sr - 1);
  if (c) { cometBlast(ship.x, ship.y, 0.8); return hurt("comet"); }   // it keeps going
  const m = mines.find(m => m.t > MINE_ARM && m.t < MINE_LIFE && wdist(ship.x, ship.y, m.x, m.y) < 2 + sr);
  if (m) { killMine(m, false); return hurt("mine"); }
  for (const s of eshots) {
    if (wdist(ship.x, ship.y, s.x, s.y) < sr + (s.big || 0) * 0.5) {
      s.life = 0; statShooter = s.k === "boss" ? s.col || "boss" : s.k || "";
      hurt(s.k === "boss" ? (boss ? boss.kind : "boss") + " shot" : ALPHA && ALPHA[s.k] ? s.k + " shot" : "raider shot");
      statShooter = ""; return;
    }
  }
}
const maxShotSpeed = () => { const st = S(), w = gunWeapon();
  return Math.max(st.shotSpeed * (w.speedMul || 1) * (w.charged ? Math.max(1, w.charged.speedMul || 1) : 1), st.orbiterShotSpeed, CFG.shatterShot.speed, ...ABILITIES.map(a => a.speed || 0)) + st.topSpeed; };
function subStepShots(dt) {
  // split movement so the fastest shots move at most 3 px between checks
  const steps = Math.max(1, Math.ceil(maxShotSpeed() * dt / 3)), st0 = state;
  for (let k = 0; k < steps; k++) {
    shots = moveShots(shots, dt / steps);
    eshots = moveShots(eshots, dt / steps);
    collide(); statBy = "";
    if (state !== st0) break;
  }
}

// ---------- effects ----------
function explode(x, y, color, n = 12, spd = 50) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.45, color });
  }
}
function popup(x, y, txt) { popups.push({ x, y, text: String(txt), life: 1 }); }
function updateParticles(dt) {
  updateSigFx(dt);                                   // signature shot trails and explosions (game/sigfx.js)
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.nw) { if (p.x < 0 || p.x > FW || p.y < 0 || p.y > PH) p.life = 0; }   // b57: no wrap (a derelict half off screen: its sparks used to wrap across)
    else { p.x = wrapX(p.x); p.y = wrapY(p.y); }
  }
  particles = particles.filter(p => p.life > 0);
  if (particles.length > 400) particles.splice(0, particles.length - 400);
  for (const p of popups) { p.y -= 10 * dt; p.life -= dt; }
  popups = popups.filter(p => p.life > 0);
  const st = S(), pull = st.gemPull > 0 && ship && ship.alive && state === "play";
  let gNew = 0, gGone = 0;
  for (const g of gems) {
    if (!g.seen) { g.seen = 1; gNew++; }           // run stats: gems dropped
    if (g.home && ship && ship.alive && state === "play") {   // b63: a nova grabbed it: it flies all the way to your ship
      const H = CFG.gemHome, dx = wdx(ship.x - g.x), dy = wdy(ship.y - g.y), d = Math.hypot(dx, dy) || 1;
      g.hv = Math.min(H.speed, (g.hv || Math.hypot(g.vx, g.vy)) + H.accel * dt);
      g.vx = dx / d * g.hv; g.vy = dy / d * g.hv; g.life = Math.max(g.life, 1.6);
      if (d < g.hv * dt + 1) { g.x = ship.x; g.y = ship.y; g.vx = g.vy = 0; }
    } else if (pull) {                             // Gravity Well: gems drift toward your ship
      const dx = wdx(ship.x - g.x), dy = wdy(ship.y - g.y), d = Math.hypot(dx, dy) || 1;
      g.vx += dx / d * st.gemPull * dt; g.vy += dy / d * st.gemPull * dt;
      const v = Math.hypot(g.vx, g.vy), cap = st.gemPullCap;
      if (v > cap) { g.vx *= cap / v; g.vy *= cap / v; }
    }
    g.x = wrapX(g.x + g.vx * dt); g.y = wrapY(g.y + g.vy * dt); g.life -= dt;
    if (g.life <= 0 && !g.got) gGone++;            // run stats: gems that faded uncollected
  }
  if (gNew || gGone) statGems(gNew, gGone);
  gems = gems.filter(g => g.life > 0);
}

// points scored: the sector's multiplier (area and heat, game/paths.js) applies. Returns what was added.
// src names where the points came from, for the run stats (meteor, raider, elite, boss, comet, flitter, gem, medal...)
function addScore(n, src) {
  if (state !== "title") { n = Math.round(n * SEC().score); statScore(src || "other", n); }
  score += n;
  if (score > hi) hi = score;
  checkBadges(score);
  if (EXTRA_LIFE_EVERY > 0 && score >= nextLife) {
    nextLife += EXTRA_LIFE_EVERY;
    const had = lives;
    lives = Math.min(lives + 1, MAX_LIVES); statLifeUp(lives > had);   // at the cap the ship is wasted
    sfx.life();
    bannerText = "EXTRA SHIP"; bannerText2 = ""; bannerTimer = 1.2;
  }
  return n;
}

// ---------- life & death ----------
function killShip(cause) {
  statHit(cause);
  ship.alive = false; state = "dying"; dieTimer = PLR.deathSecs; respawnWait = 0;
  waveLost = true; cleanRun = 0; medalShipLost();
  lance = null; nova = null; seekers = []; miniNovas = []; drive = null; arcField = null; arcFxs = []; customFx = []; overdrive = 0; evBoosts = {}; clearB83(); statsDirty();
  explode(ship.x, ship.y, pal().pl, 30, 55);
  explode(ship.x, ship.y, pal().plHi, 16, 30);
  shipSfx("death");
}
function centerClear() {
  const RS = PLR.respawn;
  for (const r of rocks) if (wdist(FW / 2, PH / 2, r.x, r.y) < RS.rockClear + ROCK_SIZES[r.size] / 2) return false;
  for (const e of raiders) if (wdist(FW / 2, PH / 2, e.x, e.y) < RS.raiderClear) return false;
  for (const m of mines) if (wdist(FW / 2, PH / 2, m.x, m.y) < RS.mineClear) return false;
  return true;
}
function startGame() {
  playStart = Date.now(); resetAchievements();
  score = 0; lives = START_LIVES; wave = 1; nextLife = EXTRA_LIFE_EVERY; isBest = false;
  ship = newShip(); shots = []; eshots = []; gems = []; raiders = []; mines = []; comets = []; boss = null; bossT = 0;
  particles = []; popups = []; novaAfterimages = []; sigClear(); clearing = false; paused = false;
  fireTimer = 0; warpTimer = 0; warpRequest = false; wingTimer = 0; wingSide = -1;
  cleanRun = 0; waveLost = false; lastUsed = false; ironUsed = false; medalRunStart(); depotRunStart(); econRunStart(); expeditionStart();
  ironTimer = 0; lastLightTimer = 0; gemOrbCount = 0;
  slotCharges = [CFG.charge.start, CFG.charge.start]; slotKills = [0, 0]; nova = null; miniNovas = []; seekers = []; lance = null; drive = null; arcField = null; arcFxs = []; customFx = []; customCd = {}; clearB83();
  paths = null; slide = null; setArea(AREAS.start, []); endEvent(); starReset();
  orbiters = []; shieldCharge = 0; flitters = []; blastRings = []; cometDue = false; breakTimes = []; gemsGot = 0; curText = "";
  state = "play";
  const warp = prStart();                            // shop, charms and loadout for this run
  statsDirty();
  const st = S();
  lives = Math.min(START_LIVES + st.extraLives, MAX_LIVES);
  fillOrbiters();                                    // the ship's own orbiters
  if (warp) {                                        // warp start: later wave, bonus points
    wave = warp.wave; score = warp.bonus; hi = Math.max(hi, score); statsDirty();
  }
  lastCometWave = wave - 1;                          // the first comet can come from the next wave on
  makeStars(); spawnWave(); statsStart(wave, prStatLoadout(warp), prStatMeta(warp));
  if (prRun.pending > 0) prOpenCards();
}
// end: "dead" (the last ship is gone) or "home" (GO HOME, game/expedition.js)
function gameOver(end = "dead") {
  medalGameOver();
  prGameOver(wave);
  state = "gameover"; goTimer = PLR.gameOverSecs;
  isBest = score > 0 && score >= (scores[0] || 0);
  saveScore(score);
  const run = statsEnd(score, end);
  queueForWorld(score, run);
  syncWorld();
  menuDropSave();                          // nothing left to resume
  if (end === "home") sfx.rankUp(); else sfx.over();
}
