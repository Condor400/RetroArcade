"use strict";
/* NOVA: bosses
   The Maw and the Spindle, who take turns with the Harrow (game/enemies.js)
   every 5th wave. Their numbers are in data/enemies.js (maw, spindle). */

// ---------- the Maw ----------
// Warps in (can't be hit until it has), drifts around the upper half, fires fans of three.
// Every few attacks it inhales: your ship is dragged toward it, then it spits a wider fan.
// b23 MEAL: its hide lets only maw.armor of each hit through. Each inhale reels in a big meteor
// (r.meal); shots shove it toward the mouth (mawFeed, game/combat.js). Swallowed in time, it chokes:
// stunned, and its weak point takes maw.meal.weak x damage until b.chokeEnd.
const mawChoking = b => b.kind === "maw" && b.chokeEnd > b.t;
const mawMeals = () => rocks.filter(r => r.meal);
function mawReel(b) {                                  // the inhale starts: pick (or drag in) its meal
  const M = ENEMY_DATA.maw.meal;
  const near = rocks.filter(r => (r.size === 0 || r.size === XL) && wdist(r.x, r.y, b.x, b.y) < M.range)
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
function mawRelease() {                                // the breath ends: whatever it didn't swallow drifts free
  for (const r of mawMeals()) { r.meal = false; r.vx *= 0.35; r.vy *= 0.35; }
}
// a shot hit a meteor it is reeling in: no break, just a shove toward the mouth
function mawFeed(r, s) {
  const M = ENEMY_DATA.maw.meal;
  r.mv = Math.min(M.maxSpeed, r.mv + M.push); r.flash = 0.08;
  explode(s.x, s.y, ENEMY_COL.maw[2], 3, 25); sfx.chip();
}
function mawChoke(b, r) {                              // it swallowed its meal: choke, weak point open
  const M = ENEMY_DATA.maw.meal;
  rocks.splice(rocks.indexOf(r), 1); mawRelease();
  const step = b.max / M.phases;
  if (b.gate == null) b.gate = b.max - step;
  b.gate = Math.max(0, b.gate - step); b.bite = step;   // the next phase line opens; this choke can take one phase
  b.inhale = 0; b.chokeEnd = b.t + M.choke; b.stun = Math.max(b.stun || 0, M.choke); b.atk = ENEMY_DATA.maw.shotGap[0];
  explode(b.x, b.y, ENEMY_COL.maw[0], 26, 70); explode(b.x, b.y, "#ffffff", 12, 45);
  playSound("bossHit", 0.4); sfx.big();
  bannerText = "IT'S CHOKING!"; bannerText2 = "HIT THE WEAK POINT"; bannerTimer = 1.4;
  statPower("maw choke");
}
BOSS_AI.maw = {
  spawn(b) {
    const D = ENEMY_DATA.maw;
    b.x = rnd(FW * 0.25, FW * 0.75); b.y = PH * rnd(D.top + 0.05, 0.35);
    b.warp = D.warpSecs; b.ghost = true; b.inhale = 0; b.tx = b.x; b.ty = b.y; b.atk = 1.4;
  },
  update(b, dt, rage) {
    const D = ENEMY_DATA.maw, live = ship && ship.alive && state === "play";
    if (b.warp > 0) {                                     // warping in: light gathers where it will be
      b.warp -= dt;
      if (Math.random() < dt * 40) { const a = rnd(0, 6.3), r = 30 * (b.warp / D.warpSecs) + 6;
        particles.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, vx: -Math.cos(a) * 30, vy: -Math.sin(a) * 30, life: 0.3, color: ENEMY_COL.maw[2], tw: rnd(0, 9) }); }
      if (b.warp <= 0) { b.ghost = false; b.entered = true; explode(b.x, b.y, ENEMY_COL.maw[0], 24, 60); explode(b.x, b.y, "#ffffff", 10, 40); }
      return;
    }
    if (b.inhale <= 0) {                                   // drift toward a spot in the upper half
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy), step = D.drift * (rage ? 1.3 : 1) * dt;
      if (d < 3) { b.tx = rnd(30, FW - 30); b.ty = PH * rnd(D.top, D.low); }
      else { b.x += dx / d * step; b.y += dy / d * step; }
    }
    if (!live) return;
    const spd = RAID.shotSpeed * D.shotSpeed * SEC().shotSpeed, aim = bossAim(b, spd, b.inhale > 0 ? 0 : D.lead);
    if (b.inhale > 0) {                                    // inhaling: drag the ship in, then spit
      b.inhale -= dt;
      for (const r of mawMeals()) {                        // its meal flies at the mouth
        const mx = wdx(b.x - r.x), my = wdy(b.y + 3 - r.y), md = Math.hypot(mx, my) || 1;
        if (md < ROCK_SIZES[r.size] / 4 + 6) { mawChoke(b, r); return; }
        r.vx = mx / md * r.mv; r.vy = my / md * r.mv;
      }
      const dx = wdx(b.x - ship.x), dy = wdy(b.y - ship.y), d = Math.hypot(dx, dy) || 1, f = D.pull[rage ? 1 : 0];
      if (ship.warping <= 0) { ship.vx += dx / d * f * dt; ship.vy += dy / d * f * dt; }
      if (Math.random() < dt * 30) { const a = rnd(0, 6.3), r = rnd(40, 70);
        particles.push({ x: wrapX(b.x + Math.cos(a) * r), y: wrapY(b.y + Math.sin(a) * r), vx: -Math.cos(a) * r * 2, vy: -Math.sin(a) * r * 2, life: 0.45, color: "#ffffff" }); }
      if (b.inhale <= 0) {
        mawRelease();
        for (let k = 0; k < D.spit; k++) bossShot(b, aim + (k / (D.spit - 1) - 0.5) * 2 * D.spitSpread, spd);
        playSound("bossHit", 0.6); b.atk = D.shotGap[0];
      }
      return;
    }
    b.atk -= dt;
    if (b.atk > 0) return;
    b.atk = D.shotGap[rage ? 1 : 0];
    if (++b.step % D.inhaleEvery === 0) { b.inhale = D.inhaleSecs; sfx.comet(); if (D.meal) mawReel(b); return; }
    const fan = rage && D.fanRage ? D.fanRage : D.fan;
    for (let k = 0; k < fan; k++) bossShot(b, aim + (k - (fan - 1) / 2) * D.fanSpread, spd);
    sfx.eshot();
  },
  draw(b, p, img) {
    const D = ENEMY_DATA.maw;
    if (b.warp > 0) {
      const f = 1 - b.warp / D.warpSecs;
      pixRing(b.x, b.y, 4 + 26 * (1 - f), ENEMY_COL.maw[2], 40);
      if (Math.floor(time * 20) % 2) return true;
      ctx.globalAlpha = f * 0.8; ctx.drawImage(img, Math.round(b.x - img.width / 2), Math.round(b.y - img.height / 2) + TOP); ctx.globalAlpha = 1;
      return true;
    }
    if (b.inhale > 0) for (let j = 0; j < 2; j++) pixRing(b.x, b.y, 14 + ((1 - ((time * 1.6 + j / 2) % 1)) * 46), j ? ENEMY_COL.maw[0] : "#ffffff", 36);
    for (const r of mawMeals()) {                          // its meal: a ring round it and a dotted line to the mouth
      const rr = ROCK_SIZES[r.size] / 2 + 2, n = Math.max(2, Math.round(wdist(r.x, r.y, b.x, b.y) / 4)), o = (time * 5) % 1;
      pixRing(r.x, r.y, rr, Math.floor(time * 8) % 2 ? "#ffffff" : ENEMY_COL.maw[2], 20);
      ctx.fillStyle = ENEMY_COL.maw[2];
      for (let k = 1; k < n; k++) { const t = (k - o) / n; ctx.fillRect(Math.round(r.x + wdx(b.x - r.x) * t), Math.round(r.y + wdy(b.y - r.y) * t) + TOP, 1, 1); }
    }
    return false;
  },
  over(b) {                                                // choking: the weak point glows in its open mouth
    if (!mawChoking(b)) return;
    const x = Math.round(b.x), y = Math.round(b.y + 2) + TOP, on = Math.floor(time * 10) % 2;
    ctx.fillStyle = on ? "#ffffff" : "#ffe066"; ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillStyle = on ? "#ff3a3a" : "#ffffff"; ctx.fillRect(x - 1, y, 3, 1);
    pixRing(b.x, b.y + 2, 6 + (Math.floor(time * 6) % 3), on ? "#ffe066" : "#ffffff", 16);
  },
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
    return Math.max(0, Math.min(dmg * D.armor, b.hp - b.gate));
  },
};

// ---------- the Spindle ----------
// Enters with a streak across the whole sky, then hangs near the top and fires aimed pairs.
// Every few attacks it slips off the side, marks a line through your ship and dashes along it.
BOSS_AI.spindle = {
  spawn(b) {
    const D = ENEMY_DATA.spindle, dir = Math.random() < 0.5 ? 1 : -1;
    b.mode = "streak"; b.dir = dir; b.x = dir > 0 ? -30 : FW + 30; b.y = PH * 0.3; b.ghost = true; b.ph = 0; b.atk = 1.6; b.pairT = 0;
    shipSfx("boost");
  },
  update(b, dt, rage) {
    const D = ENEMY_DATA.spindle, live = ship && ship.alive && state === "play", off = x => x < -24 || x > FW + 24;
    if (b.pyl && (b.pylT -= dt) <= 0) clearPylons(b);
    b.ghost = b.x < 0 || b.x > FW || b.mode === "streak" || b.mode === "warn";
    if (b.mode === "streak" || b.mode === "dash") {        // flying straight across: afterimage sparks
      const v = b.mode === "streak" ? D.streakSpeed : D.dashSpeed * (rage ? D.dashRage || 1 : 1);
      b.x += b.dir * v * dt;
      if (b.mode === "dash" && live && D.dropPx && b.x > 4 && b.x < FW - 4) {   // the dash sheds shots up and down from its line
        b.drop = (b.drop || 0) + v * dt;
        if (b.drop >= D.dropPx) {
          b.drop -= D.dropPx;
          const ds = RAID.shotSpeed * D.dropSpeed * SEC().shotSpeed;
          bossShot(b, -Math.PI / 2, ds); bossShot(b, Math.PI / 2, ds);
        }
      }
      if (Math.random() < dt * 60) particles.push({ x: b.x - b.dir * 12, y: b.y + rnd(-2, 2), vx: -b.dir * 40, vy: 0, life: 0.25, color: ENEMY_COL.spindle[0] });
      if (off(b.x) && (b.dir > 0 ? b.x > 0 : b.x < FW)) {  // gone off the far side: come back in at the top
        if (b.mode === "dash" && D.pylons) dropPylons(b);   // b23: its path is left lined with pylons
        b.mode = "return"; b.dir = -b.dir; b.y = D.home; b.x = b.dir > 0 ? -24 : FW + 24;
        if (b.entered && D.returnSpeed) b.ph = b.dir > 0 ? -Math.PI / 2 : Math.PI / 2;   // back in near the side it re-enters from (a short, slow glide)
      }
      return;
    }
    if (b.mode === "return") {                             // glide back in to its spot near the top
      const tx = FW / 2 + Math.sin(b.ph) * (FW / 2 - 40), dx = tx - b.x;
      b.x += Math.sign(dx) * Math.min(Math.abs(dx), (b.entered && D.returnSpeed ? D.returnSpeed : Math.max(60, Math.abs(dx) * 3)) * dt);
      if (Math.abs(dx) < 2) { if (b.entered) b.atk = Math.max(b.atk, D.recover || 0); b.mode = "hover"; b.entered = true;   // back from a dash: a breather
        if (b.pendStun) { b.stun = Math.max(b.stun || 0, b.pendStun); b.pendStun = 0; } }   // a shock from a pylon it took while away
      return;
    }
    if (b.mode === "exit") {                               // slipping off the nearest side before a dash
      if (b.pyl) clearPylons(b);                           // the old set fades as it lines up the next dash
      b.x += b.dir * (D.exitSpeed || D.dashSpeed) * dt;
      if (off(b.x)) { b.mode = "warn"; b.warn = D.warnSecs; b.lineY = clamp(live ? ship.y : PH / 2, 16, PH * D.lowest); b.dir = -b.dir; }
      return;
    }
    if (b.mode === "warn") {                               // the line blinks: get off it
      b.warn -= dt;
      if (b.warn <= 0) { b.mode = "dash"; b.y = b.lineY; b.x = b.dir > 0 ? -24 : FW + 24; b.drop = 0; sfx.dash(); }
      return;
    }
    // hover: drift side to side at the top, fire aimed pairs
    b.ph += dt * (rage ? 0.8 : 0.6);
    b.x = FW / 2 + Math.sin(b.ph) * (FW / 2 - 40); b.y = D.home;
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
    const col = ENEMY_COL.spindle[0];
    drawPylonLinks(b);
    if (b.mode === "warn") {                               // the dash line, and an arrow where it comes from
      if (Math.floor(time * 10) % 2) return true;
      ctx.fillStyle = col;
      for (let x = 0; x < FW; x += 6) ctx.fillRect(x, Math.round(b.lineY) + TOP, 3, 1);
      const ex = b.dir > 0 ? 2 : FW - 3;
      ctx.fillStyle = "#ffffff";
      for (let k = 0; k < 4; k++) ctx.fillRect(ex + b.dir * k, Math.round(b.lineY) - k + TOP, 1, 2 * k + 1);
      return true;
    }
    if (b.mode === "streak" || b.mode === "dash") {        // afterimages behind it
      for (let k = 3; k >= 1; k--) {
        ctx.globalAlpha = 0.15 * (4 - k);
        ctx.drawImage(img, Math.round(b.x - b.dir * k * 9 - img.width / 2), Math.round(b.y - img.height / 2) + TOP);
      }
      ctx.globalAlpha = 1;
    }
    return false;
  },
};

// ---------- the Spindle's pylons (b23) ----------
// Each dash leaves spindle.pylons.n pylons (raider kind "pylon", ai pylon) spread along its line.
// Shooting (or ramming) one sends a shock up its tether: damage and a short stun; the last one of
// a set overloads it (a long stun). b.pyl = the set, b.pylT = s until it fades; shocks fly as b.zaps.
function dropPylons(b) {
  const P = ENEMY_DATA.spindle.pylons;
  clearPylons(b);
  b.pyl = []; b.pylT = P.life; b.pylN = P.n;
  for (let k = 0; k < P.n; k++) {
    const e = { kind: "pylon", x: FW * (k + 1) / (P.n + 1) + rnd(-12, 12), y: b.lineY, vx: 0, vy: 0, turn: 9, shoot: 9, age: RAID.safeSecs, dash: 0, aim: 0,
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
  b.hp -= P.shock; b.flash = 0.12;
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
    const n = Math.max(2, Math.round(Math.hypot(e.x - b.x, e.y - b.y) / 5)), o = (time * 3) % 1;
    ctx.fillStyle = Math.floor(time * 6) % 2 ? col : ENEMY_COL.pylon[1];
    for (let k = 1; k < n; k++) { const t = (k + o) / n; ctx.fillRect(Math.round(e.x + (b.x - e.x) * t), Math.round(e.y + (b.y - e.y) * t) + TOP, 1, 1); }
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
