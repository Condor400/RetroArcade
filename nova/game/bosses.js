"use strict";
/* NOVA: bosses
   The Maw and the Spindle, who take turns with the Harrow (game/enemies.js)
   every 5th wave. Their numbers are in data/enemies.js (maw, spindle). */

// ---------- b63 boss movement (Connor's pick from the alien doc) ----------
// The Maw and the Spindle no longer slide between waypoints or swing on a sine: they steer (capped turn rate and
// acceleration, like the aliens) toward a goal that wanders on smooth noise inside their lane, in a burst/glide
// rhythm, so the gaps between their attacks can't be timed. M = def.move: speed px/s, turn rad/s, accel px/s/s,
// wanderRate, burst/glide [x speed, [s min, max]], slowR px (eases in near its goal). box = [x0, x1, y0, y1].
function bossWander(b, M, box, dt, k = 1, keep = box) {   // keep: the box it may not leave (b76: the Harrow's goal box moves inside its lane)
  if (!b.mv) b.mv = { f: [rnd(0.5, 0.9), rnd(1.2, 1.9), rnd(0.4, 0.8), rnd(1.1, 1.7)], p: [rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)], burst: false, bt: rnd(0.4, 1) };
  const mv = b.mv, t = time * (M.wanderRate || 0.3);
  const nx = Math.sin(t * mv.f[0] + mv.p[0]) * 0.6 + Math.sin(t * mv.f[1] + mv.p[1]) * 0.4;
  const ny = Math.sin(t * mv.f[2] + mv.p[2]) * 0.6 + Math.sin(t * mv.f[3] + mv.p[3]) * 0.4;
  const gx = (box[0] + box[1]) / 2 + nx * (box[1] - box[0]) / 2, gy = (box[2] + box[3]) / 2 + ny * (box[3] - box[2]) / 2;
  if (M.burst) { mv.bt -= dt; if (mv.bt <= 0) { mv.burst = !mv.burst; const B = mv.burst ? M.burst[1] : M.glide[1]; mv.bt = rnd(B[0], B[1]); } }
  const sp = M.speed * k * (!M.burst ? 1 : mv.burst ? M.burst[0] : M.glide[0]);
  const dx = gx - b.x, dy = gy - b.y, d = Math.hypot(dx, dy);
  b.vx = b.vx || 0; b.vy = b.vy || 0;
  hiveTurn(b, Math.atan2(dy, dx), M.turn || 2, sp * Math.min(1, d / (M.slowR || 20)), (M.accel || 60) * k, dt);
  b.x = clamp(b.x + b.vx * dt, keep[0], keep[1]); b.y = clamp(b.y + b.vy * dt, keep[2], keep[3]);
}

// a boss's numbers for this visit: on a dive that dive's row (def.dives), else in its first fight def.first, over the rest
function visitDef(b, D) {
  const k = diveOf(wave), row = k ? (D.dives || [])[Math.min(k, (D.dives || []).length) - 1] : b.turn === 1 ? D.first : null;
  return row ? { ...D, ...row } : D;
}
// a short call-out the first time a fight shows a move
function moveHint(b, id, line, sub) {
  if ((b.hinted = b.hinted || {})[id]) return;
  b.hinted[id] = true; bannerText = line; bannerText2 = sub; bannerTimer = 1.8;
}

// ---------- the Maw ----------
// b76 (Connor's boss rework): the Vetch elder. Warps in (can't be hit until it has), drifts around the upper half and
// fires streams of aimed barbs (no more fans). Every few attacks it inhales: your ship is dragged toward it.
// b23 MEAL: its hide lets only maw.armor of each hit through. Each inhale reels in a big meteor
// (r.meal); shots shove it toward the mouth (mawFeed, game/combat.js). Swallowed in time, it chokes:
// stunned, and its weak point takes maw.meal.weak x damage until b.chokeEnd.
const mawChoking = b => b.kind === "maw" && b.chokeEnd > b.t;
const mawMeals = () => rocks.filter(r => r.meal);
function mawReel(b) {                                  // the inhale starts: pick (or drag in) its meal
  const M = ENEMY_DATA.maw.meal;
  const near = rocks.filter(r => isBigRock(r.size) && wdist(r.x, r.y, b.x, b.y) < M.range)
    .sort((a, c) => wdist(a.x, a.y, b.x, b.y) - wdist(c.x, c.y, b.x, b.y)).slice(0, M.n);
  if (!near.length) {                                  // nothing big nearby: it drags one in from the void, below it
    const d = M.range * M.call, spot = () => { const a = Math.PI / 2 + rnd(-0.9, 0.9); return { x: clamp(b.x + Math.cos(a) * d, 12, FW - 12), y: clamp(b.y + Math.sin(a) * d, 12, PH * 0.8) }; };
    let at = spot();
    for (let k = 0; k < 12 && ship && ship.alive && wdist(at.x, at.y, ship.x, ship.y) < 40; k++) at = spot();   // never on top of your ship
    const r = makeRock(0, at.x, at.y, 0);
    rocks.push(r); near.push(r);
    explode(r.x, r.y, ENEMY_COL.maw[2], 16, 40); explode(r.x, r.y, "#ffffff", 6, 30);
  }
  for (const r of near) { r.meal = true; r.mv = M.speed; }
  if ((b.hints = (b.hints || 0) + 1) <= M.hints) { bannerText = "IT REELS IN A METEOR"; bannerText2 = "SHOOT IT INTO THE MOUTH"; bannerTimer = 1.6; }
}
function mawRelease() {                                // whatever it didn't swallow drifts free
  for (const r of mawMeals()) { r.meal = false; r.vx *= 0.35; r.vy *= 0.35; }
}
// b76 SPIT-BACK: the breath ends with its meal still out there: it fires that meteor back at you (r.spat: s it stays
// fast, updateRocks slows it after). With no meal left (an ability broke it), one big barb from its mouth instead.
function mawSpitBack(b, D) {
  const SB = D.spitBack, meals = mawMeals();
  if (!ship || !ship.alive) { mawRelease(); return; }
  for (const r of meals) {
    const a = Math.atan2(wdy(ship.y - r.y), wdx(ship.x - r.x));
    r.meal = false; r.vx = Math.cos(a) * SB.speed; r.vy = Math.sin(a) * SB.speed; r.spat = SB.fast; r.spatKeep = SB.keep;
    explode(r.x, r.y, ENEMY_COL.maw[0], 14, 50); explode(r.x, r.y, "#ffffff", 6, 30);
  }
  const c = bossCore(b);
  if (!meals.length) {
    const spd = RAID.shotSpeed * D.shotSpeed * SEC().shotSpeed, s = bossShot(b, bossAim(b, spd, 0), spd);
    s.x = c.x; s.y = c.y; s.big = SB.big; s.barb = 0;
  }
  explode(c.x, c.y, ENEMY_COL.maw[0], 16, 50);
  playSound("bossHit", 0.6); sfx.big();
  if ((b.spitHints = (b.spitHints || 0) + 1) <= 1 && meals.length) { bannerText = "IT SPITS IT BACK!"; bannerText2 = ""; bannerTimer = 1.2; }
  statPower("maw spit-back");
}
// a shot hit a meteor it is reeling in: no break, just a shove toward the mouth
function mawFeed(r, s) {
  const M = ENEMY_DATA.maw.meal;
  r.mv = Math.min(M.maxSpeed, r.mv + M.push); r.flash = 0.08;
  explode(s.x, s.y, ENEMY_COL.maw[2], 3, 25); sfx.chip();
}
function mawChoke(b, r) {                              // it swallowed its meal: choke, weak point open
  const M = ENEMY_DATA.maw.meal;
  rocks.splice(rocks.indexOf(r), 1); mawRelease(); bossShed(b);   // b76: a chitin scale tears off
  const step = b.max / M.phases;
  if (b.gate == null) b.gate = b.max - step;
  b.gate = Math.max(0, b.gate - step); b.bite = step;   // the next phase line opens; this choke can take one phase
  b.inhale = 0; b.told = false; b.chokeEnd = b.t + M.choke * ((b.intel && b.intel.chokeMul) || 1); b.stun = Math.max(b.stun || 0, b.chokeEnd - b.t);   // BITTER BAIT (depot intel) b.atk = ENEMY_DATA.maw.shotGap[0];
  explode(b.x, b.y, ENEMY_COL.maw[0], 26, 70); explode(b.x, b.y, "#ffffff", 12, 45);
  playSound("bossHit", 0.4); sfx.big();
  bannerText = "IT'S CHOKING!"; bannerText2 = "HIT THE WEAK POINT"; bannerTimer = 1.4;
  statPower("maw choke");
}
const mawDef = b => b.vdef || (b.vdef = visitDef(b, ENEMY_DATA.maw));
// ----- its dive moves (maw.dives) -----
const moveDue = (M, step) => !!M && step % M.every === M.at;
// THE LUNGE: b.lunge = { st: "tell" | "bite" | "daze" | "back", t: s left, a: its heading, d: px still to fly }
function mawLunge(b, D, dt) {
  const L = b.lunge, M = D.lunge;
  L.t -= dt;
  if (L.st === "tell") {
    if (L.t > M.lock) L.a = bossAim(b, M.speed, 0);
    if (L.t <= 0) { L.st = "bite"; L.d = M.reach; sfx.dash(); }
  } else if (L.st === "bite") {
    const v = Math.min(L.d, M.speed * dt), x = b.x + Math.cos(L.a) * v, y = b.y + Math.sin(L.a) * v;
    b.x = clamp(x, 20, FW - 20); b.y = clamp(y, 12, PH - 14); L.d -= v;
    if (Math.random() < dt * 60) particles.push({ x: b.x, y: b.y + rnd(-6, 6), vx: -Math.cos(L.a) * 40, vy: -Math.sin(L.a) * 40, life: 0.3, color: ENEMY_COL.maw[0] });
    if (L.d <= 0 || b.x !== x || b.y !== y) { L.st = "daze"; L.t = M.daze; }
  } else if (L.st === "daze") {
    if (L.t <= 0) L.st = "back";
  } else {
    const dx = clamp(b.x, 30, FW - 30) - b.x, dy = clamp(b.y, PH * D.top, PH * D.low) - b.y, d = Math.hypot(dx, dy), v = M.back * dt;
    if (d <= v) { b.x += dx; b.y += dy; b.vx = b.vy = 0; b.lunge = null; b.atk = D.shotGap[0]; }
    else { b.x += dx / d * v; b.y += dy / d * v; }
  }
}
// THE ROAR: b.roar = { x, y, r: the ring's radius, a: the middle of its gap, t: s of tell left }
function mawRoar(b, D) {
  const M = D.roar, T = aimPt(), side = Math.random() < 0.5 ? -1 : 1;
  b.roar = { x: b.x, y: b.y, r: 0, a: Math.atan2(T.y - b.y, T.x - b.x) + side * rnd(M.off[0], M.off[1]), t: M.tell };
  tellSound(); moveHint(b, "roar", "IT ROARS", "SLIP THROUGH THE GAP");
}
function mawRoarFly(b, D, dt) {
  const R = b.roar;
  if (R.t > 0) { R.x = b.x; R.y = b.y; if ((R.t -= dt) <= 0) sfx.big(); return; }
  R.r += D.roar.speed * dt;
  if (R.r >= D.roar.reach) b.roar = null;
}
const roarHits = (R, M, x, y, r) => R.t <= 0 && Math.abs(Math.hypot(x - R.x, y - R.y) - R.r) < r + M.width && Math.abs(angTo(R.a, Math.atan2(y - R.y, x - R.x))) > M.gap / 2;
function drawRoar(R, M) {
  if (R.t > 0) {                                       // the tell: two rays show where the gap will be
    const k = 1 - R.t / M.tell;
    drawTell(R.x, R.y, 8, k);
    ctx.fillStyle = "#8affc0";
    for (const s of [-1, 1]) for (let d = 16; d < 16 + (M.reach - 16) * Math.min(1, k * 2); d += 5) {
      const a = R.a + s * M.gap / 2; ctx.fillRect(Math.round(R.x + Math.cos(a) * d), Math.round(R.y + Math.sin(a) * d) + TOP, 2, 1);
    }
    return;
  }
  const n = Math.max(24, Math.round(R.r * 1.6)), fade = clamp((M.reach - R.r) / 40, 0.25, 1);
  for (let j = 0; j < 3; j++) {
    const r = R.r - j * 3;
    if (r < 2) break;
    ctx.globalAlpha = fade * (1 - j * 0.35); ctx.fillStyle = j ? "#ff3048" : "#ffffff";
    for (let k = 0; k < n; k++) {
      const a = R.a + M.gap / 2 + (Math.PI * 2 - M.gap) * k / (n - 1);
      ctx.fillRect(Math.round(R.x + Math.cos(a) * r), Math.round(R.y + Math.sin(a) * r) + TOP, 2, 2);
    }
  }
  ctx.globalAlpha = 1;
}
BOSS_AI.maw = {
  spawn(b) {
    const D = ENEMY_DATA.maw;
    // b46: warp in on the far side from the ship, never on top of it
    b.x = ship && ship.alive ? (ship.x < FW / 2 ? rnd(FW * 0.55, FW * 0.8) : rnd(FW * 0.2, FW * 0.45)) : rnd(FW * 0.25, FW * 0.75); b.y = PH * rnd(D.top + 0.05, 0.35);
    b.warp = D.warpSecs; b.ghost = true; b.inhale = 0; b.tx = b.x; b.ty = b.y; b.atk = 1.4;
    b.shed = 0; b.nPlates = Math.min((D.plates || []).length, D.meal ? D.meal.phases - 1 : 0); b.sq = 0; b.sqT = 0;
  },
  update(b, dt, rage) {
    const D = mawDef(b), live = ship && ship.alive && state === "play";
    if (b.warp > 0) {                                     // warping in: light gathers where it will be
      b.warp -= dt;
      if (Math.random() < dt * 40) { const a = rnd(0, 6.3), r = 30 * (b.warp / D.warpSecs) + 6;
        particles.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, vx: -Math.cos(a) * 30, vy: -Math.sin(a) * 30, life: 0.3, color: ENEMY_COL.maw[2], tw: rnd(0, 9) }); }
      if (b.warp <= 0) { b.ghost = false; b.entered = true; explode(b.x, b.y, ENEMY_COL.maw[0], 24, 60); explode(b.x, b.y, "#ffffff", 10, 40); }
      return;
    }
    if (b.roar) mawRoarFly(b, D, dt);
    if (b.lunge) { mawLunge(b, D, dt); return; }
    if (b.inhale <= 0) bossWander(b, D.move, [30, FW - 30, PH * D.top, PH * D.low], dt, rage ? D.move.rage || 1 : 1);   // b63: steers and wanders
    else { const k = Math.exp(-4 * dt); b.vx = (b.vx || 0) * k; b.vy = (b.vy || 0) * k; }   // inhaling: it settles
    if (!live) return;
    const spd = RAID.shotSpeed * D.shotSpeed * SEC().shotSpeed;
    if (b.inhale > 0) {                                    // inhaling: drag the ship in, then spit
      b.inhale -= dt;
      for (const r of mawMeals()) {                        // its meal flies at the mouth
        const mx = wdx(b.x - r.x), my = wdy(b.y + 3 - r.y), md = Math.hypot(mx, my) || 1;
        if (md < ROCK_SIZES[r.size] / 4 + 6) { mawChoke(b, r); return; }
        r.vx = mx / md * r.mv; r.vy = my / md * r.mv;
      }
      const dx = wdx(b.x - ship.x), dy = wdy(b.y - ship.y), d = Math.hypot(dx, dy) || 1, f = D.pull[rage ? 1 : 0] * Math.min(1, PH / (D.pullRefH || PH));
      const pulling = b.inhale > (D.spitTell || 0);         // b46: the last spitTell s let go (the spit tell)
      if (ship.warping <= 0 && pulling) { ship.vx += dx / d * f * dt; ship.vy += dy / d * f * dt; }
      if (pulling && Math.random() < dt * 30) { const a = rnd(0, 6.3), r = rnd(40, 70);
        particles.push({ x: wrapX(b.x + Math.cos(a) * r), y: wrapY(b.y + Math.sin(a) * r), vx: -Math.cos(a) * r * 2, vy: -Math.sin(a) * r * 2, life: 0.45, color: "#ffffff" }); }
      if (!pulling && !b.told) { b.told = true; tellSound(); }   // b76: the spit-back's tell starts
      if (b.inhale <= 0) { b.told = false; mawSpitBack(b, D); b.atk = D.shotGap[0]; }
      return;
    }
    if (b.sq > 0 && (b.sqT -= dt) <= 0) {                  // b76 STREAM: one barb at a time, each aimed again
      b.sq--; b.sqT = D.stream.gap;
      const c = bossCore(b), s1 = bossShot(b, bossAim(b, spd, D.lead), spd); s1.x = c.x; s1.y = c.y;
      sfx.eshot();
    }
    b.atk -= dt;
    if (b.atk > 0) return;
    b.atk = D.shotGap[rage ? 1 : 0];
    if (++b.step % D.inhaleEvery === 0) { b.inhale = D.inhaleSecs; b.sq = 0; sfx.comet(); if (D.meal) mawReel(b); return; }
    if (moveDue(D.lunge, b.step)) { b.lunge = { st: "tell", t: D.lunge.tell, a: bossAim(b, D.lunge.speed, 0), d: 0 }; b.sq = 0; tellSound(); moveHint(b, "lunge", "IT LUNGES", "SHOOT IT WHILE IT IS DAZED"); return; }
    if (moveDue(D.roar, b.step)) { mawRoar(b, D); b.atk = D.roar.tell + D.shotGap[0]; return; }
    b.sq = rage ? D.stream.rageN : D.stream.n; b.sqT = 0;
  },
  draw(b, p, img) {
    const D = mawDef(b);
    if (b.warp > 0) {
      const f = 1 - b.warp / D.warpSecs;
      pixRing(b.x, b.y, 4 + 26 * (1 - f), ENEMY_COL.maw[2], 40);
      if (Math.floor(time * 20) % 2) return true;
      ctx.globalAlpha = f * 0.8; ctx.drawImage(img, Math.round(b.x - img.width / 2), Math.round(b.y - img.height / 2) + TOP); ctx.globalAlpha = 1;
      return true;
    }
    const L = b.lunge, tell = b.inhale > 0 && b.inhale <= (D.spitTell || 0), anim = Math.floor(time * 6) % 2;
    if (b.inhale > 0 && !tell) for (let j = 0; j < 2; j++) pixRing(b.x, b.y, 14 + ((1 - ((time * 1.6 + j / 2) % 1)) * 46), j ? ENEMY_COL.maw[0] : "#ffffff", 36);
    for (const r of mawMeals()) {                          // its meal: a ring round it and a dotted line to the mouth
      const rr = ROCK_SIZES[r.size] / 2 + 2, n = Math.max(2, Math.round(wdist(r.x, r.y, b.x, b.y) / 4)), o = (time * 5) % 1;
      if (!tell) pixRing(r.x, r.y, rr, Math.floor(time * 8) % 2 ? "#ffffff" : ENEMY_COL.maw[2], 20);
      ctx.fillStyle = ENEMY_COL.maw[2];
      for (let k = 1; k < n; k++) { const t = (k - o) / n; ctx.fillRect(Math.round(r.x + wdx(b.x - r.x) * t), Math.round(r.y + wdy(b.y - r.y) * t) + TOP, 1, 1); }
    }
    // b76: its mouth gapes while it inhales, opens while it fires or chokes, else stays shut
    const mouth = b.inhale > 0 && !tell ? "maw_gape" : tell || b.sq > 0 || L && L.st !== "back" || b.roar && b.roar.t > 0 || mawChoking(b) ? "maw_open" : "maw";
    drawBossBody(b, mouth === "maw" ? img : sprite(mouth + anim, p, false));
    if (b.roar) drawRoar(b.roar, D.roar);
    if (L && L.st === "tell") {                            // the lunge's line, as far as it will reach
      const c = bossCore(b), k = 1 - L.t / D.lunge.tell;
      drawTell(c.x, c.y, D.core.r, k);
      ctx.fillStyle = Math.floor(k * 6) % 2 ? "#ffffff" : "#ff3048";
      for (let d = 20; d < D.lunge.reach; d += 6) ctx.fillRect(Math.round(b.x + Math.cos(L.a) * d), Math.round(b.y + Math.sin(L.a) * d) + TOP, 2, 2);
    }
    if (tell) {                                            // SPIT-BACK tell: the red ring on its mouth and on the meteor it will spit
      const k = 1 - b.inhale / D.spitTell, c = bossCore(b);
      drawTell(c.x, c.y, D.core.r, k);
      for (const r of mawMeals()) drawTell(r.x, r.y, ROCK_SIZES[r.size] / 2, k);
    }
    return true;
  },
  over(b) {                                                // choking: the weak point glows in its open mouth
    if (!mawChoking(b)) return;
    const c = bossCore(b), x = Math.round(c.x), y = Math.round(c.y) + TOP, on = Math.floor(time * 10) % 2;
    ctx.fillStyle = on ? "#ffffff" : "#ffe066"; ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillStyle = on ? "#ff3a3a" : "#ffffff"; ctx.fillRect(x - 1, y, 3, 1);
    pixRing(c.x, c.y, 6 + (Math.floor(time * 6) % 3), on ? "#ffe066" : "#ffffff", 16);
  },
  // its dive moves that reach your ship away from the hull (r: your ship's hit radius)
  touch: (b, r) => !!b.roar && roarHits(b.roar, mawDef(b).roar, ship.x, ship.y, r),
  // how much of a hit lands: the weak point takes extra (one phase per choke at most, then it
  // coughs the meteor up); otherwise the hide turns most aside and the hull holds at the next phase line
  dmgTake(b, dmg) {
    const D = ENEMY_DATA.maw, M = D.meal;
    if (!M) return dmg;
    if (b.gate == null) b.gate = b.max - b.max / M.phases;
    if (mawChoking(b)) {
      const d = Math.min(dmg * M.weak, b.bite);
      if ((b.bite -= d) <= 1e-6) {                       // this phase is broken: it coughs and recovers
        b.chokeEnd = b.t; b.stun = Math.min(b.stun, 0.4);
        bannerText = b.gate > 0 ? "IT COUGHS IT UP" : "LAST PHASE!"; bannerText2 = b.gate > 0 ? "FEED IT AGAIN" : ""; bannerTimer = 1.2;
      }
      return d;
    }
    return Math.max(0, Math.min(dmg * (b.lunge && b.lunge.st === "daze" ? mawDef(b).lunge.armor : D.armor), b.hp - b.gate));
  },
};

// ---------- the Spindle ----------
// b76 (Connor's boss rework): the raider courier, now fused with a Vetch pilot (the amber core in its canopy).
// Enters with a streak across the whole sky, then hangs near the top and fires aimed pairs. Every few attacks it
// slips off the side, marks a line through your ship (now at an angle, up to spindle.angle) and dashes along it.
// From its second hull phase it may chain a second dash back along a new line, marked while the first still runs.
// Its dash leaves a SLIPSTREAM for a moment: fly along it and your ship is thrown past its top speed.
// A dash line: through (px, py) with slope tn (dy per dx px); y at x
const dashY = (L, x) => L.py + (x - L.px) * L.tn;
// a new line through your ship: a random slope up to spindle.angle, kept on screen end to end (no wrap)
function dashLine(D, live) {
  const px = live ? ship.x : FW / 2, py = clamp(live ? ship.y : PH / 2, 16, PH * D.lowest), lo = 10, hi = PH * D.lowBound;
  const sgn = Math.random() < 0.5 ? -1 : 1, far = sgn > 0 ? FW - px : px, near = sgn > 0 ? px : FW - px;
  // with slope t, y runs from py - near x t to py + far x t (or the other way round for a negative slope)
  const t = Math.min(Math.tan(D.angle), (hi - py) / Math.max(1, far), (py - lo) / Math.max(1, near)), t2 = Math.min(Math.tan(D.angle), (py - lo) / Math.max(1, far), (hi - py) / Math.max(1, near));
  const tn = sgn > 0 ? rnd(0, Math.max(0, t)) : -rnd(0, Math.max(0, t2));
  return { px, py, tn };
}
// its hull phase: how many plates it has shed (spindle.shedAt: share of hp left at which each one tears off)
const spindleDef = b => visitDef(b, ENEMY_DATA.spindle);
// ----- its dive moves (spindle.dives) -----
// THE SPLIT: b.echo = { L: its line, dir, x, on: flying }. Its line is the most different slope of a few tries.
function spindleSplit(b, D, live) {
  let best = null;
  for (let k = 0; k < 10; k++) { const L = dashLine(D, live); if (!best || Math.abs(L.tn - b.line.tn) > Math.abs(best.tn - b.line.tn)) best = L; }
  b.echo = { L: best, dir: -b.dir, x: b.dir > 0 ? FW + 24 : -24, on: false };
  moveHint(b, "split", "IT SPLITS", "TWO LINES, TWO DASHES");
}
function echoFly(b, D, dt, rage) {
  const e = b.echo;
  if (!e.on) return;
  e.x += e.dir * D.dashSpeed * (rage ? D.dashRage || 1 : 1) / Math.sqrt(1 + e.L.tn * e.L.tn) * dt;
  if (e.dir > 0 ? e.x > FW + 24 : e.x < -24) b.echo = null;
}
// THE LIVE WIRE: runs f(a, c) for each pair of neighbouring pods still strung together
function wireSpans(b, f) {
  const up = (b.pyl || []).filter(e => raiders.includes(e) && !e.gone);
  if (b.pyl && up.length === b.pylN) for (let k = 1; k < up.length; k++) f(up[k - 1], up[k]);
}
function wireHits(b, W, x, y, r) {
  let hit = false;
  if (!(b.wireT > 0)) wireSpans(b, (p, q) => {
    const dx = q.x - p.x, dy = q.y - p.y, t = clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if (Math.hypot(x - p.x - dx * t, y - p.y - dy * t) < r + W.width) hit = true;
  });
  return hit;
}
function drawWire(b, W) {
  const live = !(b.wireT > 0), k = 1 - clamp(b.wireT / W.arm, 0, 1), flick = Math.floor(time * 24);
  wireSpans(b, (p, q) => {
    const n = Math.max(2, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / (live ? 2 : 5)));
    for (let i = 1; i < n; i++) {
      const j = live ? Math.round(Math.sin(i * 1.9 + flick * 2.3) * 1.4) : 0;
      ctx.fillStyle = live ? (i + flick) % 5 ? "#ff3048" : "#ffffff" : Math.floor(k * 8) % 2 ? "#ff3048" : ENEMY_COL.pylon[1];
      ctx.fillRect(Math.round(p.x + (q.x - p.x) * i / n), Math.round(p.y + (q.y - p.y) * i / n) + j + TOP, live ? 2 : 1, 1);
    }
  });
}
function spindleShedCheck(b) {
  const D = b.def || ENEMY_DATA.spindle;
  while ((b.shed || 0) < (b.nPlates || 0) && b.hp / b.max <= D.shedAt[b.shed]) bossShed(b);
}
BOSS_AI.spindle = {
  spawn(b) {
    const D = b.def = spindleDef(b), dir = Math.random() < 0.5 ? 1 : -1;
    b.mode = "streak"; b.dir = dir; b.x = dir > 0 ? -30 : FW + 30; b.y = PH * 0.3; b.ghost = true; b.ph = 0; b.atk = 1.6; b.pairT = 0;
    b.shed = 0; b.nPlates = Math.min((D.plates || []).length, D.shedAt.length); b.wakes = [];
    shipSfx("boost");
  },
  update(b, dt, rage) {
    const D = b.def || ENEMY_DATA.spindle, live = ship && ship.alive && state === "play", off = x => x < -24 || x > FW + 24;
    if (b.pyl && (b.pylT -= dt) <= 0) clearPylons(b);
    if (b.echo) echoFly(b, D, dt, rage);
    if (b.wireT > 0) b.wireT -= dt;
    spindleShedCheck(b);
    spindleWake(b, D, dt, live);
    b.ghost = b.x < 0 || b.x > FW || b.mode === "streak" || b.mode === "warn";
    if (b.mode === "streak" || b.mode === "dash") {        // flying straight across: afterimage sparks
      const v = b.mode === "streak" ? D.streakSpeed : D.dashSpeed * (rage ? D.dashRage || 1 : 1);
      if (b.mode === "dash") {                             // along its line, at v px/s along it
        const L = b.line, vx = v / Math.sqrt(1 + L.tn * L.tn);
        b.x += b.dir * vx * dt; b.y = dashY(L, b.x);
        if (b.wake) b.wake.x1 = clamp(b.x, 0, FW);
        // b76 CHAIN: halfway across (from its second phase, sometimes) it marks the next line, through you now
        if (!b.chained && !b.next && D.chain && (b.shed || 0) >= D.chain.fromShed && (b.dir > 0 ? b.x > FW / 2 : b.x < FW / 2)) {
          b.chainRoll = b.chainRoll == null ? Math.random() < D.chain.chance : b.chainRoll;
          if (b.chainRoll) { b.next = dashLine(D, live); b.next.t = 0; tellSound(); }
        }
        if (b.next) b.next.t += dt;
      } else b.x += b.dir * v * dt;
      if (b.mode === "dash" && live && D.dropPx && b.x > 4 && b.x < FW - 4) {   // the dash sheds shots up and down from its line
        b.drop = (b.drop || 0) + v * dt;
        if (b.drop >= D.dropPx) {
          b.drop -= D.dropPx;
          const ds = RAID.shotSpeed * D.dropSpeed * SEC().shotSpeed;
          bossShot(b, -Math.PI / 2, ds); bossShot(b, Math.PI / 2, ds);
        }
      }
      if (Math.random() < dt * 60) particles.push({ x: b.x - b.dir * 12, y: b.y + rnd(-2, 2), vx: -b.dir * 40, vy: 0, life: 0.25, color: ENEMY_COL.spindle[0] });
      if (off(b.x) && (b.dir > 0 ? b.x > 0 : b.x < FW)) {  // gone off the far side
        if (b.wake) { b.wake.grow = false; b.wake.t = D.slip ? D.slip.life : 0; b.wake = null; }   // its slipstream starts to fade
        if (b.mode === "dash" && b.next) {                 // a chained dash: straight back along the line it marked
          b.line = b.next; b.next = null; b.chained = true;
          b.mode = "warn"; b.warn = Math.max(D.chain.minWarn, D.warnSecs - b.line.t); b.dir = -b.dir;
          return;
        }
        if (b.mode === "dash" && D.pylons) {
          dropPylons(b);
          if (D.wire && b.pylN > 1) { b.wireT = D.wire.arm; moveHint(b, "wire", "LIVE WIRE", "SHOOT A POD TO CUT IT"); }
        }   // b23: its path is left lined with pylons
        b.mode = "return"; b.dir = -b.dir; b.y = D.home; b.x = b.dir > 0 ? -24 : FW + 24; b.chained = false; b.chainRoll = null;
        if (b.entered && D.returnSpeed) b.ph = b.dir > 0 ? -Math.PI / 2 : Math.PI / 2;   // back in near the side it re-enters from (a short, slow glide)
      }
      return;
    }
    if (b.mode === "return") {                             // glide back in to its spot near the top
      const tx = FW / 2 + Math.sin(b.ph) * (FW / 2 - 40), dx = tx - b.x;
      b.x += Math.sign(dx) * Math.min(Math.abs(dx), (b.entered && D.returnSpeed ? D.returnSpeed : Math.max(60, Math.abs(dx) * 3)) * dt);
      if (Math.abs(dx) < 2) { if (b.entered) b.atk = Math.max(b.atk, D.recover || 0); b.mode = "hover"; b.entered = true; b.vx = 0; b.vy = 0;   // back from a dash: a breather
        if (b.pendStun) { b.stun = Math.max(b.stun || 0, b.pendStun); b.pendStun = 0; } }   // a shock from a pylon it took while away
      return;
    }
    if (b.mode === "exit") {                               // slipping off the nearest side before a dash
      if (b.pyl) clearPylons(b);                           // the old set fades as it lines up the next dash
      b.x += b.dir * (D.exitSpeed || D.dashSpeed) * dt;
      if (off(b.x)) { b.mode = "warn"; b.warn = D.warnSecs; b.line = dashLine(D, live); b.dir = -b.dir; tellSound(); if (D.split) spindleSplit(b, D, live); }
      return;
    }
    if (b.mode === "warn") {                               // the line flickers red: get off it
      b.warn -= dt;
      if (b.warn <= 0) {
        b.mode = "dash"; b.x = b.dir > 0 ? -24 : FW + 24; b.y = dashY(b.line, b.x); b.drop = 0; sfx.dash();
        if (b.echo) b.echo.on = true;
        b.wake = { L: b.line, x0: b.dir > 0 ? 0 : FW, x1: b.dir > 0 ? 0 : FW, dir: b.dir, grow: true, t: 0 };   // grow: still running behind it
        b.wakes.push(b.wake);
      }
      return;
    }
    // hover: b63 steers and wanders along the top (no more side-to-side sine), fires aimed pairs
    const HM = D.move;
    bossWander(b, HM, [40, FW - 40, D.home + HM.band[0], D.home + HM.band[1]], dt, rage ? HM.rage || 1 : 1);
    b.ph = Math.asin(clamp((b.x - FW / 2) / (FW / 2 - 40), -1, 1));   // where its next glide back in aims from
    if (!live) return;
    const spd = RAID.shotSpeed * D.shotSpeed * SEC().shotSpeed, aim = () => bossAim(b, spd, D.lead);
    if (b.pairT > 0) { b.pairT -= dt; if (b.pairT <= 0) { bossShot(b, aim(), spd); sfx.eshot(); } }
    b.atk -= dt;
    if (b.atk > 0) return;
    b.atk = D.shotGap[rage ? 1 : 0];
    if (++b.step % (rage && D.dashEveryRage ? D.dashEveryRage : D.dashEvery) === 0) { b.mode = "exit"; b.dir = b.x < FW / 2 ? -1 : 1; return; }
    bossShot(b, aim(), spd); sfx.eshot(); b.pairT = D.pair;
  },
  draw(b, p, img) {
    drawSlipstream(b);
    drawPylonLinks(b);
    const VD = b.def || ENEMY_DATA.spindle;
    if (VD.wire && b.pyl) drawWire(b, VD.wire);
    if (b.echo) drawEcho(b, img, 1 - b.warn / VD.warnSecs);
    if (b.mode === "warn") { drawDashTell(b.line, b.dir, 1 - b.warn / (b.def || ENEMY_DATA.spindle).warnSecs); return true; }
    if (b.next) drawDashTell(b.next, -b.dir, b.next.t / (b.def || ENEMY_DATA.spindle).warnSecs);   // the chained line, marked while it still runs
    if (b.mode === "streak" || b.mode === "dash") {        // afterimages behind it
      for (let k = 3; k >= 1; k--) {
        ctx.globalAlpha = 0.15 * (4 - k);
        const ax = b.x - b.dir * k * 9, ay = b.mode === "dash" ? dashY(b.line, ax) : b.y;
        ctx.drawImage(img, Math.round(ax - img.width / 2), Math.round(ay - img.height / 2) + TOP);
      }
      ctx.globalAlpha = 1;
    }
    drawBossBody(b, img);
    return true;
  },
  // its dive moves that reach your ship away from the hull (r: your ship's hit radius)
  touch(b, r) {
    const D = b.def || ENEMY_DATA.spindle, e = b.echo;
    if (e && e.on && Math.abs(ship.x - e.x) < D.w / 2 + r && Math.abs(ship.y - dashY(e.L, e.x)) < D.h / 2 + r) return true;
    return !!D.wire && wireHits(b, D.wire, ship.x, ship.y, r);
  },
};
// the split's second dash: its line while it is marked, then a pale copy of the hull
function drawEcho(b, img, k) {
  const e = b.echo;
  if (!e.on) { drawDashTell(e.L, e.dir, k); return; }
  for (let j = 3; j >= 0; j--) {
    const x = e.x - e.dir * j * 9;
    ctx.globalAlpha = j ? 0.1 * (4 - j) : 0.5 + 0.2 * (Math.floor(time * 20) % 2);
    ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(dashY(e.L, x) - img.height / 2) + TOP);
  }
  ctx.globalAlpha = 1;
}
// b76: a dash line's tell, the shared red style: the line flickers red and white, three times over its warning, and a
// white arrow at the edge it comes in from (dir: the way it will fly). k = 0..1 through the warning
function drawDashTell(L, dir, k) {
  const on = Math.floor(clamp(k, 0, 0.999) * 6) % 2 === 0;
  ctx.fillStyle = on ? "#ff3048" : "#ffffff";
  for (let x = 0; x < FW; x += 6) { const y = dashY(L, x); for (let j = 0; j < 3; j++) ctx.fillRect(x + j, Math.round(y + j * L.tn) + TOP, 1, 1); }
  const ex = dir > 0 ? 2 : FW - 3, ey = Math.round(dashY(L, ex));
  ctx.fillStyle = "#ffffff";
  for (let q = 0; q < 4; q++) ctx.fillRect(ex + dir * q, ey - q + TOP, 1, 2 * q + 1);
}
// ---------- b76 the Spindle's slipstream ----------
// Each dash leaves its wake along the line it flew: shimmering while it runs and for slip.life s after. Fly along it
// (within slip.width px, heading within slip.align of its line, either way) and your ship is pushed slip.push px/s
// every second the way you fly, and may run up to slip.max x its top speed (the black hole's ship.over allowance).
function spindleWake(b, D, dt, live) {
  const S1 = D.slip;
  if (!S1) return;
  for (const w of b.wakes) if (!w.grow) w.t -= dt;
  b.wakes = b.wakes.filter(w => w.grow || w.t > 0);
  if (!live || ship.warping > 0) return;
  for (const w of b.wakes) {
    const lo = Math.min(w.x0, w.x1), hi = Math.max(w.x0, w.x1);
    if (ship.x < lo || ship.x > hi) continue;
    const L = w.L, c = 1 / Math.sqrt(1 + L.tn * L.tn), ux = c, uy = L.tn * c;
    if (Math.abs(wdy(ship.y - dashY(L, ship.x))) * c > S1.width) continue;
    const sp = Math.hypot(ship.vx, ship.vy), along = (ship.vx * ux + ship.vy * uy) / Math.max(1, sp);
    if (sp < S1.minSpeed || Math.abs(along) < S1.align) continue;
    const sg = Math.sign(along), top = S().topSpeed;
    ship.vx += ux * sg * S1.push * dt; ship.vy += uy * sg * S1.push * dt;
    const s2 = Math.hypot(ship.vx, ship.vy), over = Math.min(top * (S1.max - 1), s2 - top);
    if (over > (ship.over || 0)) ship.over = over;
    ship.overDrag = S1.drag; ship.overDecay = S1.decay; ship.overHold = 0.1;
    if (!b.slipSeen) { b.slipSeen = true; popup(ship.x, ship.y - 10, "SLIPSTREAM!"); }
    if (Math.random() < dt * 40) particles.push({ x: ship.x, y: ship.y, vx: -ux * sg * 60, vy: -uy * sg * 60, life: 0.3, color: ENEMY_COL.spindle[2] });
    if (!w.used) { w.used = true; statPower("spindle slipstream"); }   // once a wake
    break;
  }
}
function drawSlipstream(b) {
  const S1 = ENEMY_DATA.spindle.slip;
  if (!S1 || !b.wakes) return;
  for (const w of b.wakes) {
    const lo = Math.min(w.x0, w.x1), hi = Math.max(w.x0, w.x1), f = w.grow ? 1 : w.t / S1.life;
    ctx.globalAlpha = 0.35 + 0.45 * f;
    for (let x = Math.ceil(lo / 3) * 3; x <= hi; x += 3) {
      const ph = (x * 0.21 + time * 14 * w.dir) % 6, y = dashY(w.L, x) + Math.sin(x * 0.15 + time * 9) * 1.5;
      ctx.fillStyle = ph < 1.5 ? "#ffffff" : ENEMY_COL.spindle[2];
      ctx.fillRect(x, Math.round(y) + TOP, ph < 3 ? 2 : 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// ---------- the Spindle's pylons (b23; b76: spore pods) ----------
// Each dash leaves spindle.pylons.n spore pods (raider kind "pylon", ai pylon) spread along its line.
// Shooting (or ramming) one sends a shock up its tether: damage and a short stun; the last one of
// a set overloads it (a long stun). b.pyl = the set, b.pylT = s until it fades; shocks fly as b.zaps.
function dropPylons(b) {
  const P = ENEMY_DATA.spindle.pylons;
  clearPylons(b);
  const n = Math.max(1, P.n - ((b.intel && b.intel.pods) | 0));   // SPORE PRIMER (depot intel): fewer pods to a set
  b.pyl = []; b.pylT = P.life; b.pylN = n;
  for (let k = 0; k < n; k++) {
    const x = FW * (k + 1) / (n + 1) + rnd(-12, 12);
    const e = { kind: "pylon", x, y: dashY(b.line, x), vx: 0, vy: 0, turn: 9, shoot: 9, age: RAID.safeSecs, dash: 0, aim: 0,
      leave: false, snd: 9, grp: null, hp: 1, flash: 0, boss: true, pylon: true, in: true };
    raiders.push(e); b.pyl.push(e);
    explode(e.x, e.y, ENEMY_COL.pylon[0], 6, 25);
  }
  codexSee("pylon");
}
function clearPylons(b) {                              // a set fades (no shock, no points)
  for (const e of b.pyl || []) if (raiders.includes(e)) { e.gone = true; explode(e.x, e.y, ENEMY_COL.pylon[1], 4, 15); }
  b.pyl = null;
}
// a pylon is down: the charge runs up the tether and jolts the Spindle, wherever it flies
function pylonDown(e) {
  const b = boss, P = ENEMY_DATA.spindle.pylons;
  if (!b || b.kind !== "spindle" || !b.pyl || !b.pyl.includes(e)) return;
  b.pyl = b.pyl.filter(x => x !== e);
  const left = b.pyl.filter(x => raiders.includes(x) && !x.gone).length, over = !left;
  (b.zaps = b.zaps || []).push({ x: e.x, y: e.y, t: 0.3 });
  const st = over ? P.overload : P.stun;              // stunned where you can hit it: off screen, it waits until it is back
  if (b.mode === "hover") b.stun = Math.max(b.stun || 0, st); else b.pendStun = Math.max(b.pendStun || 0, st);
  statDamage("", Math.min(P.shock, b.hp)); b.hp -= P.shock; b.flash = 0.12;
  explode(b.x, b.y, ENEMY_COL.pylon[2], over ? 24 : 10, over ? 60 : 35);
  sfx.dash();
  if (over) { bannerText = "OVERLOAD!"; bannerText2 = ""; bannerTimer = 1.2; b.pyl = null; }
  else popup(b.x, b.y - 10, "SHOCK");
  statPower(over ? "spindle overload" : "spindle shock");
  if (b.hp <= 0) killBoss(true);
}
// the tethers from each pylon to the Spindle, and the shocks running up them
function drawPylonLinks(b) {
  const on = b.x > -12 && b.x < FW + 12, col = ENEMY_COL.pylon[0];
  if (on && b.pyl) for (const e of b.pyl) if (raiders.includes(e)) {
    drawTendril(e.x, e.y, b.x, b.y, col, ENEMY_COL.pylon[1], 1.5);   // b76: a living tether from the spore pod
    pixRing(e.x, e.y, 6 + (Math.floor(time * 5) % 2), Math.floor(time * 5) % 2 ? "#ffffff" : col, 12);   // a pulse ring: shoot me
  }
  for (const z of b.zaps || []) {                     // a jagged white bolt from the pylon to the hull
    const n = 7;
    ctx.fillStyle = Math.floor(time * 30) % 2 ? "#ffffff" : col;
    for (let k = 0; k <= n * 3; k++) {
      const t = k / (n * 3), jx = (k % 3 ? rnd(-3, 3) : 0);
      ctx.fillRect(Math.round(z.x + (clamp(b.x, 0, FW) - z.x) * t + jx), Math.round(z.y + (b.y - z.y) * t) + TOP, 1, 2);
    }
  }
}
