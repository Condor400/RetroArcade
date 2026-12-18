"use strict";
/* NOVA: sector events (b38, Connor's picks)
   Space phenomena and encounters that change a sector's rules instead of adding enemies:
   BLACK HOLE, PULSAR, WORMHOLES, SUPERNOVA, DERELICT FREIGHTER and CONVOY AMBUSH.
   A gate carries one as a heat entry with event: (data/areas.js AREAS.heat, tuning in
   AREAS.events). spawnWave() starts it; once the wave is won it winds down and fades.

   REGISTRY: EV_TYPES[id] = {
     start(v, E)              set up (v = the running event, E = its AREAS.events entry)
     update(v, E, dt, live)   every frame in play and while a ship is lost; live = hazards on
     back(v, E) / front(v, E) drawn under the meteors / over the meteors (under your ship)
     clear(v, E)              the wave was won while it ran
     shot(v, E, s)            one of your shots reached it: true = the shot is spent
     eshot(v, E, s)           a raider shot reached it: true = the shot is spent
     hud(v, E)                extra lines on the field (countdowns, bars) }
   All the drawing is plain canvas on the pixel field: glows are radial gradients,
   lights use the "lighter" blend so they add up like real light. */

let evt = null;              // the running event: { id, E, T, name, t, fade, won, ... }
let overdrive = 0;           // a weapon-energy cache: every main-gun shot is the signature shot for this many s
const EV_FADE = 1;           // s to fade out after the wave is won

// ---------- running an event ----------
function startEvent() {
  evt = null; overdrive = 0;
  if (state === "title") return;
  const h = areaHeat.find(x => x.event), T = h && EV_TYPES[h.event], E = h && AREAS.events[h.event];
  if (!T || !E) return;
  evt = { id: h.event, E, T, name: h.name, t: 0, fade: 1, won: false };
  T.start(evt, E);
  codexSee("event." + h.event);
  statPower("event " + h.event);
}
function endEvent() { evt = null; overdrive = 0; }
function updateEvent(dt) {
  if (overdrive > 0) overdrive = Math.max(0, overdrive - dt);
  const v = evt;
  if (!v) return;
  v.t += dt;
  if (clearing && !v.won) { v.won = true; if (v.T.clear) v.T.clear(v, v.E); }
  if (v.won) { v.fade -= dt / EV_FADE; if (v.fade <= 0) { evt = null; return; } }
  v.T.update(v, v.E, dt, !v.won);
}
const evDrawOk = () => evt && (state === "play" || state === "dying") && !slide;
function drawEventBack() { if (evDrawOk() && evt.T.back) evt.T.back(evt, evt.E); }
function drawEventFront() {
  if (evDrawOk()) { if (evt.T.front) evt.T.front(evt, evt.E); if (evt.T.hud) evt.T.hud(evt, evt.E); }
  if (overdrive > 0 && ship && ship.alive && state === "play") drawOverdrive();
}
// hooks for game/combat.js and game/enemies.js
const evShot = s => !!(evt && evt.T.shot && evt.T.shot(evt, evt.E, s));
const evEshot = s => !!(evt && evt.T.eshot && evt.T.eshot(evt, evt.E, s));

// ---------- shared helpers ----------
const evShort = () => Math.min(FW, PH);
const shipFree = () => ship && ship.alive && state === "play" && ship.warping <= 0;
// a hit on the ship from an event (false if it is covered right now)
function evHurt(cause) {
  if (!shipFree() || ship.inv > 0 || paths || slide || novaShield()) return false;
  hurt(cause);
  return true;
}
// b39: a hit nothing can soak up (shields, Last Light): the ship is lost. Spawn blink and Nova Pulse still cover it.
function evKill(cause) {
  if (!shipFree() || ship.inv > 0 || paths || slide || novaShield()) return false;
  guardUp = false; killShip(cause);
  return true;
}
// push a round thing (x, y, radius r, velocity vx/vy) out of box H; bounce: how much of its speed into the box comes back
// (hvx: the box's own velocity). Returns the push normal, or null if it wasn't touching.
function evBoxPush(o, r, H, bounce, hvx = 0) {
  const cx = clamp(o.x, H.x0, H.x1), cy = clamp(o.y, H.y0, H.y1), dx = o.x - cx, dy = o.y - cy, d = Math.hypot(dx, dy);
  if (d >= r) return null;
  let nx, ny;
  if (d > 0.01) { nx = dx / d; ny = dy / d; o.x += nx * (r - d); o.y += ny * (r - d); }
  else {
    const l = o.x - H.x0, rr = H.x1 - o.x, t = o.y - H.y0, b = H.y1 - o.y, m = Math.min(l, rr, t, b);
    nx = m === l ? -1 : m === rr ? 1 : 0; ny = nx ? 0 : m === t ? -1 : 1;
    if (nx) o.x = nx < 0 ? H.x0 - r : H.x1 + r; else o.y = ny < 0 ? H.y0 - r : H.y1 + r;
  }
  const vn = ((o.vx || 0) - hvx) * nx + (o.vy || 0) * ny;
  if (vn < 0 && o.vx != null) { o.vx -= (1 + bounce) * vn * nx; o.vy -= (1 + bounce) * vn * ny; }
  return { nx, ny, vn };
}
// a spot in the middle of the field, away from the ship, the respawn point and `avoid` spots
function evSpot(minD, avoid = [], fx = [0.18, 0.82], fy = [0.3, 0.66]) {
  let best = null, bestD = -1;
  for (let t = 0; t < 30; t++) {
    const x = rnd(FW * fx[0], FW * fx[1]), y = rnd(PH * fy[0], PH * fy[1]);
    let d = ship ? wdist(x, y, ship.x, ship.y) : 999;
    d = Math.min(d, wdist(x, y, FW / 2, PH / 2) * 1.4);
    for (const a of avoid) d = Math.min(d, wdist(x, y, a.x, a.y) / 2);
    if (d > bestD) { bestD = d; best = { x, y }; }
    if (d >= minD) break;
  }
  return best;
}
// a soft round light: stops = [[0..1, css colour], ...]
function evGlow(x, y, r, stops, a = 1, add = false) {
  if (!(r > 0) || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.globalAlpha = Math.min(1, a); if (add) ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
}
function evLine(x0, y0, x1, y1, w, col, a) {
  ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.globalAlpha = 1;
}
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; };
function spark(x, y, col, n, spd, life = 0.5, tw = false) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2), v = spd * (0.2 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random()), color: col, ...(tw ? { tw: rnd(0, 9) } : {}) });
  }
}
// how far from (x, y) to the field's edge along (dx, dy)
function rayEdge(x, y, dx, dy) {
  const tx = dx > 1e-6 ? (FW - x) / dx : dx < -1e-6 ? -x / dx : 1e9;
  const ty = dy > 1e-6 ? (PH - y) / dy : dy < -1e-6 ? -y / dy : 1e9;
  return Math.max(0, Math.min(tx, ty));
}
// an object's place across a line from (x, y) along unit (dx, dy): t along it, d off it
function onRay(x, y, dx, dy, ox, oy) { const rx = ox - x, ry = oy - y; return { t: rx * dx + ry * dy, d: Math.abs(rx * dy - ry * dx) }; }
const pickN = a => a[(Math.random() * a.length) | 0];
function gemBurst(x, y, n, spd = 30) {
  for (let k = 0; k < n; k++) { const a = rnd(0, Math.PI * 2), s = rnd(0.4, 1) * spd;
    gems.push({ x: wrapX(x + rnd(-2, 2)), y: wrapY(y + rnd(-2, 2)), vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: gemLife() }); }
}

// ---------- the weapon-energy cache: every shot is the signature shot ----------
function drawOverdrive() {
  const k = Math.min(1, overdrive / 2), fl = Math.floor(time * 16) % 2;
  evGlow(ship.x, ship.y + TOP, 13, [[0, "rgba(255,220,90,0.45)"], [0.6, "rgba(255,150,40,0.15)"], [1, "rgba(255,120,0,0)"]], k, true);
  pixRing(ship.x, ship.y, 9 + fl, fl ? "#ffe680" : "#ffffff", 14, 1, time * 7);
  const bw = 30, bx = Math.round(FW / 2 - bw / 2), by = TOP + 15;
  ctx.fillStyle = "#3a2a10"; ctx.fillRect(bx, by, bw, 2);
  ctx.fillStyle = fl ? "#ffffff" : "#ffd23a"; ctx.fillRect(bx, by, Math.round(bw * overdrive / ((evt && evt.E.cacheSecs) || AREAS.events.derelict.cacheSecs)), 2);
  text("OVERDRIVE", FW / 2, by + 3, "#ffd23a", 1, "center");
}

// =====================================================================
// THE EVENTS (REGISTRY)
// =====================================================================
const EV_TYPES = {

  // ------------------------------------------------------------------
  // BLACK HOLE: pulls everything in; the horizon is a hit (and flings you clear)
  // ------------------------------------------------------------------
  blackhole: {
    start(v, E) {
      const p = evSpot(120, [], [0.15, 0.85], [0.32, 0.62]);
      v.x = p.x; v.y = p.y; v.h = E.horizon; v.R = clamp(evShort() * E.pullR[0], E.pullR[1], E.pullR[2]); v.R0 = v.R; v.ate = 0;
      v.tilt = rnd(-0.45, 0.45); v.gulp = 0; v.dir = Math.random() < 0.5 ? 1 : -1;
      v.motes = [];
      for (let i = 0; i < 220; i++) v.motes.push({ r: 1.3 + Math.pow(Math.random(), 1.5) * 4.6, a: rnd(0, Math.PI * 2), s: rnd(0.85, 1.15), b: Math.random() < 0.15 });
      sfx.swallow();
    },
    update(v, E, dt, live) {
      if (v.gulp > 0) v.gulp -= dt;
      for (const m of v.motes) m.a += dt * v.dir * 5 * m.s / Math.pow(m.r, 1.5);
      // b39 (Connor): a longer reach (falloff E.falloff, was 2) and more pull as it grows
      const R = v.R, k = (live ? 1 : v.fade) * Math.min(E.growPullMax, 1 + (v.h - E.horizon) * E.growPull);
      const pull = (x, y) => { const dx = wdx(v.x - x), dy = wdy(v.y - y), d = Math.hypot(dx, dy) || 0.01; return { ux: dx / d, uy: dy / d, d, f: d < R ? Math.pow(1 - d / R, E.falloff) * k : 0 }; };
      // particles (sparks, thrust, debris) curl in: cheap and it sells the gravity
      for (const q of particles) { const g = pull(q.x, q.y); if (g.f) { q.vx += g.ux * E.particle * g.f * dt; q.vy += g.uy * E.particle * g.f * dt; if (g.d < v.h) q.life = 0; } }
      if (!live) return;
      const eat = (x, y, col, n) => this.swallow(v, E, x, y, col, n);
      // your ship: pulled, and the horizon is a hit that throws you clear
      if (ship && ship.alive && state === "play" && ship.warping <= 0) {
        const g = pull(ship.x, ship.y);
        if (!drive) { ship.vx += g.ux * E.ship * g.f * dt; ship.vy += g.uy * E.ship * g.f * dt; }
        if (g.d < v.h + shipR()) {
          evHurt("black hole");
          if (ship.alive) {                          // a shield or Last Light took it (or you were blinking safe)
            ship.x = wrapX(v.x - g.ux * (v.h + shipR() + 3)); ship.y = wrapY(v.y - g.uy * (v.h + shipR() + 3));
            ship.vx = -g.ux * E.fling; ship.vy = -g.uy * E.fling; ship.inv = Math.max(ship.inv, 0.6);
            spark(ship.x, ship.y, "#d58cff", 12, 60);
          }
        }
      }
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i], g = pull(r.x, r.y);
        if (!g.f) continue;
        r.vx += g.ux * E.rock * g.f * dt; r.vy += g.uy * E.rock * g.f * dt;
        const sp = Math.hypot(r.vx, r.vy); if (sp > 95) { r.vx *= 95 / sp; r.vy *= 95 / sp; }
        r.spinV += v.dir * g.f * dt * 20;
        if (g.d < v.h + ROCK_SIZES[r.size] * 0.3) { rocks.splice(i, 1); eat(r.x, r.y, pal().rockHi, r.size === SMALL ? 1 : r.size === XL ? 4 : 2); }
      }
      for (const e of raiders.slice()) {
        if (e.escort || e.boss || e.relay || e.pylon || !raiderOn(e)) continue;
        const g = pull(e.x, wrapY(e.y));
        if (!g.f) continue;
        e.x += g.ux * E.raider * g.f * dt; e.y += g.uy * E.raider * g.f * dt;
        if (g.d < v.h + enemyRadius(e) * 0.7 && raiderSafe(e)) {       // swallowed: it counts as your kill
          eat(e.x, wrapY(e.y), raiderCol(e.kind), 3); killEnemy(e, true, false); medal("horizon", v.x, v.y - v.h - 6);
        }
      }
      for (const f of flitters) {
        const g = pull(f.x, f.y);
        if (!g.f) continue;
        f.x = wrapX(f.x + g.ux * E.raider * g.f * dt); f.y = wrapY(f.y + g.uy * E.raider * g.f * dt);
        if (g.d < v.h + 2 && !f.dead) { eat(f.x, f.y, ENEMY_COL.flitter[0], 1); killFlitter(f, true, false); }
      }
      for (const list of [shots, eshots]) for (const s of list) {
        const g = pull(s.x, s.y);
        if (!g.f) continue;
        s.vx += g.ux * E.shot * g.f * dt; s.vy += g.uy * E.shot * g.f * dt;
        if (g.d < v.h) { s.life = 0; particles.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.2, color: "#ffffff" }); }
      }
      for (const gm of gems) {
        const g = pull(gm.x, gm.y);
        if (!g.f) continue;
        gm.vx += g.ux * E.gem * g.f * dt; gm.vy += g.uy * E.gem * g.f * dt;
        if (g.d < v.h) { gm.life = 0; eat(gm.x, gm.y, pal().gem, 1); }
      }
      for (const c of comets) {
        if (c.warn > 0) continue;
        const g = pull(c.x, c.y);
        if (!g.f) continue;
        c.vx += g.ux * E.comet * g.f * dt; c.vy += g.uy * E.comet * g.f * dt;
        if (g.d < v.h + 2) { eat(c.x, c.y, "#7fe0ff", 3); killComet(c, false, false, false); }
      }
    },
    // something falls in: it streaks round the horizon in a spiral, and the hole grows a little
    swallow(v, E, x, y, col, n) {
      for (let i = 0; i < 6 + n * 5; i++) {
        const a = Math.atan2(y - v.y, x - v.x) + rnd(-0.4, 0.4), d = rnd(v.h + 1, v.h + 6), t = a + v.dir * Math.PI / 2;
        particles.push({ x: v.x + Math.cos(a) * d, y: v.y + Math.sin(a) * d, vx: Math.cos(t) * 70 - Math.cos(a) * 20, vy: Math.sin(t) * 70 - Math.sin(a) * 20, life: rnd(0.2, 0.5), color: Math.random() < 0.4 ? "#ffffff" : col });
      }
      v.gulp = 0.35; v.ate += n;                     // b39: it grows with every meal: a bigger horizon and a longer reach
      v.h = Math.min(E.horizonMax, v.h + E.growH * n); v.R = Math.min(v.R0 + E.growRMax, v.R + E.growR * n);
      if (v.h >= E.horizonMax && !v.maxed) { v.maxed = true; bannerText = "THE BLACK HOLE GROWS"; bannerText2 = ""; bannerTimer = 1.4; }
      sfx.swallow();
    },
    // the accretion disk: motes orbit on a tilted ellipse; back = the half behind the hole
    disk(v, front) {
      const ct = Math.cos(v.tilt), st = Math.sin(v.tilt), flat = 0.36, a = v.fade;
      ctx.globalCompositeOperation = "lighter";
      for (const m of v.motes) {
        const s = Math.sin(m.a);
        if ((s > 0) !== front) continue;
        const lx = Math.cos(m.a) * m.r * v.h, ly = s * m.r * v.h * flat;
        const x = v.x + lx * ct - ly * st, y = v.y + lx * st + ly * ct;
        const hot = m.r < 1.9 ? "#fff6d8" : m.r < 2.7 ? "#ffc861" : m.r < 3.6 ? "#ff7a3a" : "#c04aff";
        ctx.globalAlpha = a * (m.b ? 1 : 0.75) * (front ? 1 : 0.7);
        ctx.fillStyle = m.b && Math.floor(time * 10 + m.r * 7) % 2 ? "#ffffff" : hot;
        const sz = m.r < 2 ? 2 : 1;
        ctx.fillRect(Math.round(x), Math.round(y) + TOP, sz, sz);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    },
    back(v) {
      const x = v.x, y = v.y + TOP, a = v.fade;
      // the pull: a deep violet haze over its reach
      evGlow(x, y, v.R * 0.7, [[0, "rgba(140,70,220,0.30)"], [0.35, "rgba(80,30,150,0.14)"], [1, "rgba(20,0,40,0)"]], a);
      // gravitational lensing: two shimmering Einstein rings
      ctx.globalAlpha = a * (0.3 + 0.12 * Math.sin(time * 3));
      pixRing(v.x, v.y, v.h * 2.6, "#cfe0ff", 48, 1, time * 0.25);
      ctx.globalAlpha = a * 0.16; pixRing(v.x, v.y, v.h * 4.2, "#a58cff", 60, 1, -time * 0.15);
      ctx.globalAlpha = 1;
      // relativistic jets out of the poles, flickering
      const jx = -Math.sin(v.tilt), jy = Math.cos(v.tilt), L = v.R * 0.42;
      for (const sgn of [1, -1]) {
        const fl = 0.6 + 0.4 * Math.sin(time * 23 + sgn);
        evLine(x, y, x + jx * L * sgn, y + jy * L * sgn, 5, "#6a3cff", a * 0.18 * fl);
        evLine(x, y, x + jx * L * 0.8 * sgn, y + jy * L * 0.8 * sgn, 2, "#b9a8ff", a * 0.4 * fl);
        evLine(x, y, x + jx * L * 0.5 * sgn, y + jy * L * 0.5 * sgn, 1, "#ffffff", a * 0.6 * fl);
      }
      // two spiral arms falling in
      ctx.globalCompositeOperation = "lighter";
      for (let arm = 0; arm < 2; arm++) for (let j = 0; j < 26; j++) {
        const rr = v.h * (1.2 + j * 0.32), an = v.dir * time * 1.6 + arm * Math.PI + j * 0.42 * v.dir;
        ctx.globalAlpha = a * 0.5 * (1 - j / 26);
        ctx.fillStyle = j < 8 ? "#ffcf7a" : j < 16 ? "#ff7a3a" : "#9a4aff";
        ctx.fillRect(Math.round(v.x + Math.cos(an) * rr), Math.round(v.y + Math.sin(an) * rr * 0.8) + TOP, 1, 1);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      this.disk(v, false);
    },
    front(v) {
      const x = v.x, y = v.y + TOP, h = v.h, a = v.fade;
      // the photon ring: hot light hugging the horizon
      evGlow(x, y, h + 6, [[0, "rgba(255,190,90,0)"], [h / (h + 6) * 0.92, "rgba(255,200,110,0.0)"], [h / (h + 6), "rgba(255,236,190,0.95)"], [1, "rgba(255,120,40,0)"]], a, true);
      ctx.globalAlpha = a; ctx.fillStyle = "#000000";
      ctx.beginPath(); ctx.arc(x, y, h, 0, Math.PI * 2); ctx.fill();
      pixRing(v.x, v.y, h + 0.5, Math.floor(time * 12) % 2 ? "#fff3c4" : "#ffb347", Math.round(h * 7), 1, time * 2);
      ctx.globalAlpha = 1;
      this.disk(v, true);
      if (v.gulp > 0) { ctx.globalAlpha = a * v.gulp / 0.35; pixRing(v.x, v.y, h + 12 * v.gulp / 0.35, "#ffffff", 30); ctx.globalAlpha = 1; }
    },
  },

  // ------------------------------------------------------------------
  // PULSAR: two beams sweep round; meteors block them; raiders caught burn
  // ------------------------------------------------------------------
  pulsar: {
    start(v, E) {
      const p = evSpot(110, [], [0.25, 0.75], [0.3, 0.62]);
      v.x = p.x; v.y = p.y; v.a = rnd(0, Math.PI * 2); v.w = rnd(E.spin[0], E.spin[1]) * (Math.random() < 0.5 ? -1 : 1);
      v.ph = "off"; v.pt = E.first; v.len = [0, 0]; v.end = [null, null];
      for (let k = 0; k < 2; k++) this.trace(v, k);
    },
    trace(v, k) {                                    // beam k: from the star to the edge or the first big/medium meteor
      const a = v.a + k * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
      let L = rayEdge(v.x, v.y, dx, dy), hit = null;
      for (const r of rocks) {
        if (r.size === SMALL) continue;
        const q = onRay(v.x, v.y, dx, dy, r.x, r.y), rad = ROCK_SIZES[r.size] / 2 - 1;
        if (q.t <= 0 || q.d >= rad) continue;
        const t = q.t - Math.sqrt(rad * rad - q.d * q.d);
        if (t < L) { L = Math.max(0, t); hit = r; }
      }
      v.len[k] = L; v.end[k] = hit;
      return { dx, dy, L, hit };
    },
    update(v, E, dt, live) {
      v.a += v.w * dt;
      v.pt -= dt;
      if (v.pt <= 0) {
        if (v.ph === "off") { v.ph = "warn"; v.pt = E.warn; sfx.pulsarWarn(); }
        else if (v.ph === "warn") { v.ph = "on"; v.pt = E.on; sfx.pulsarBeam(); }
        else { v.ph = "off"; v.pt = rnd(E.off[0], E.off[1]); }
      }
      if (!live) { v.ph = "off"; v.pt = 99; }
      for (let k = 0; k < 2; k++) {
        const { dx, dy, L, hit } = this.trace(v, k);
        if (v.ph !== "on") continue;
        const W = E.beamW / 2;
        // small meteors in the light burn up; the meteor blocking it cracks after a while
        for (let i = rocks.length - 1; i >= 0; i--) {
          const r = rocks[i];
          if (r.size !== SMALL) continue;
          const q = onRay(v.x, v.y, dx, dy, r.x, r.y);
          if (q.t > 0 && q.t < L && q.d < W + 3) { spark(r.x, r.y, "#bff4ff", 5, 40); breakRock(i, dx * 30, dy * 30); }
        }
        if (hit) {
          hit.beamT = (hit.beamT || 0) + dt; hit.flash = 0.05;
          if (Math.random() < dt * 30) spark(v.x + dx * L, v.y + dy * L, Math.random() < 0.5 ? "#ffffff" : "#7fe8ff", 2, 50, 0.35);
          if (hit.beamT >= E.crackSecs) { const i = rocks.indexOf(hit); if (i >= 0) { spark(hit.x, hit.y, "#bff4ff", 14, 60); breakRock(i, dx * 40, dy * 40); } }
        }
        if (Math.random() < dt * 25) { const t = rnd(8, L); particles.push({ x: v.x + dx * t, y: v.y + dy * t, vx: dx * 90 + rnd(-10, 10), vy: dy * 90 + rnd(-10, 10), life: 0.3, color: "#dffaff", tw: rnd(0, 9) }); }
        for (const e of raiders.slice()) {
          if (!raiderSafe(e) || e.boss) continue;
          const q = onRay(v.x, v.y, dx, dy, e.x, wrapY(e.y));
          if (q.t > 0 && q.t < L && q.d < W + enemyRadius(e)) { spark(e.x, wrapY(e.y), "#bff4ff", 10, 50); killEnemy(e, false); }
        }
        for (const f of flitters) { const q = onRay(v.x, v.y, dx, dy, f.x, f.y); if (q.t > 0 && q.t < L && q.d < W + 2) killFlitter(f, false); }
        for (const s of eshots) { const q = onRay(v.x, v.y, dx, dy, s.x, s.y); if (q.t > 0 && q.t < L && q.d < W + 1) s.life = 0; }
        if (shipFree()) { const q = onRay(v.x, v.y, dx, dy, ship.x, ship.y); if (q.t > 0 && q.t < L && q.d < W + shipR() - 1) evHurt("pulsar beam"); }
      }
      if (live && shipFree() && wdist(ship.x, ship.y, v.x, v.y) < E.coreR + shipR()) evHurt("pulsar");
    },
    back(v, E) {
      const a = v.fade;
      // where the beams point, always: two faint cones of light, so you can read the sweep
      ctx.globalCompositeOperation = "lighter";
      for (let k = 0; k < 2; k++) {
        const an = v.a + k * Math.PI, L = v.len[k], s = 0.07;
        ctx.globalAlpha = a * (v.ph === "warn" ? 0.12 : 0.06);
        ctx.fillStyle = "#3fc8ff";
        ctx.beginPath(); ctx.moveTo(v.x, v.y + TOP);
        ctx.lineTo(v.x + Math.cos(an - s) * L, v.y + Math.sin(an - s) * L + TOP);
        ctx.lineTo(v.x + Math.cos(an + s) * L, v.y + Math.sin(an + s) * L + TOP); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      // its magnetic field: two loops pulsing out of the star
      const pulse = (time * 1.6) % 1;
      ctx.globalAlpha = a * 0.35 * (1 - pulse);
      ctx.strokeStyle = "#5fb8ff"; ctx.lineWidth = 1;
      for (const sgn of [1, -1]) {
        ctx.beginPath();
        ctx.ellipse(v.x + Math.cos(v.a + Math.PI / 2) * 9 * sgn * (0.6 + pulse), v.y + Math.sin(v.a + Math.PI / 2) * 9 * sgn * (0.6 + pulse) + TOP,
          10 * (0.6 + pulse), 5 * (0.6 + pulse), v.a, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    front(v, E) {
      const x = v.x, y = v.y + TOP, a = v.fade, beat = Math.pow(Math.max(0, Math.sin(time * 14)), 6);
      for (let k = 0; k < 2; k++) {
        const an = v.a + k * Math.PI, dx = Math.cos(an), dy = Math.sin(an), L = v.len[k], ex = x + dx * L, ey = y + dy * L;
        if (v.ph === "warn") {                       // the warning: a thin dashed line that flickers brighter
          const kk = 1 - v.pt / E.warn;
          if (Math.floor(time * 20) % 2) for (let t = 6; t < L; t += 4) {
            ctx.globalAlpha = a * (0.25 + kk * 0.6); ctx.fillStyle = t % 8 < 4 ? "#ffffff" : "#7fe8ff";
            ctx.fillRect(Math.round(x + dx * t), Math.round(y + dy * t), 1, 1);
          }
          ctx.globalAlpha = 1;
        } else if (v.ph === "on") {                  // the beam: layered light, a white-hot core
          const w = 1 + Math.floor(time * 30) % 2;
          ctx.globalCompositeOperation = "lighter";
          evLine(x, y, ex, ey, 9 + w, "#2a9cff", a * 0.16);
          evLine(x, y, ex, ey, 4 + w, "#7fe8ff", a * 0.45);
          evLine(x, y, ex, ey, 2, "#ffffff", a * 0.95);
          ctx.globalCompositeOperation = "source-over";
          if (v.end[k]) evGlow(ex, ey, 9, [[0, "rgba(255,255,255,0.9)"], [0.3, "rgba(127,232,255,0.5)"], [1, "rgba(40,140,255,0)"]], a, true);
        }
      }
      // the star: a hot white core in a halo that beats like a heart
      evGlow(x, y, 18 + beat * 6, [[0, "rgba(220,250,255,0.85)"], [0.25, "rgba(110,210,255,0.45)"], [1, "rgba(30,90,255,0)"]], a, true);
      ctx.globalAlpha = a;
      for (let i = 0; i < 4; i++) {                  // diffraction spikes turning with the beams
        const an = v.a + i * Math.PI / 2 + Math.PI / 4, L = 5 + beat * 4;
        for (let t = 2; t < L; t++) { ctx.fillStyle = t < 4 ? "#ffffff" : "#9fe8ff"; ctx.fillRect(Math.round(x + Math.cos(an) * t), Math.round(y + Math.sin(an) * t), 1, 1); }
      }
      ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.fillStyle = "#dffaff"; ctx.fillRect(Math.round(x) - 2, Math.round(y), 5, 1); ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 5);
      ctx.globalAlpha = 1;
    },
    clear(v) { if (!waveLost) medal("beamdancer"); },
  },

  // ------------------------------------------------------------------
  // WORMHOLES: two linked mouths; whatever flies into one leaves by the other
  // ------------------------------------------------------------------
  wormholes: {
    start(v, E) {
      const left = Math.random() < 0.5;
      const A = evSpot(100, [], left ? [0.1, 0.4] : [0.6, 0.9], [0.28, 0.7]);
      const B = evSpot(100, [A], left ? [0.6, 0.9] : [0.1, 0.4], [0.28, 0.7]);
      const mk = (p, col) => { const a = rnd(0, Math.PI * 2); return { x: p.x, y: p.y, vx: Math.cos(a) * E.drift, vy: Math.sin(a) * E.drift, col, flash: 0, spin: Math.random() < 0.5 ? 1 : -1 }; };
      v.P = [mk(A, ["#7fe0ff", "#2a8cff", "#0a2a6a"]), mk(B, ["#ffb36a", "#ff5a8c", "#5a0a3a"])];
      v.grow = 0;
    },
    // o flew into a mouth: out of the other one on the same heading. Returns true if it went through.
    through(v, E, o, catchK = 0.7) {
      if (o.whT > time) return false;
      for (let i = 0; i < 2; i++) {
        const P = v.P[i], Q = v.P[1 - i];
        if (wdist(o.x, o.y, P.x, P.y) >= E.r * catchK) continue;
        let ux = o.vx || 0, uy = o.vy || 0, sp = Math.hypot(ux, uy);
        if (sp < 1) { ux = wdx(o.x - P.x) || 1; uy = wdy(o.y - P.y); sp = Math.hypot(ux, uy) || 1; }
        ux /= sp; uy /= sp;
        o.x = wrapX(Q.x + ux * (E.r + 2)); o.y = wrapY(Q.y + uy * (E.r + 2)); o.whT = time + E.cool;
        P.flash = Q.flash = 0.35;
        return true;
      }
      return false;
    },
    charge(s, E) {
      s.thru = 1; s.home = 1; s.dmg = (s.dmg || 1) + E.boltDmg; s.pr = Math.max(s.pr | 0, E.boltPierce); s.pad = Math.max(s.pad || 0, 1.5);
      s.look = "novaBolt"; s.burst = "#d58cff"; s.life = Math.max(s.life, E.boltLife); s.l0 = 0;
      const sp = Math.hypot(s.vx, s.vy) || 1; s.vx *= E.boltSpeed / sp; s.vy *= E.boltSpeed / sp;
      sfx.portal();
    },
    // a portal bolt turns toward the nearest raider, Flitter or comet ahead of it
    seek(s, E, dt) {
      let best = null, bd = E.seekRange;
      const look = (x, y) => { const d = wdist(s.x, s.y, x, y); if (d < bd) { bd = d; best = { x, y }; } };
      for (const e of raiders) if (raiderSafe(e)) look(e.x, wrapY(e.y));
      for (const f of flitters) if (!f.dead) look(f.x, f.y);
      for (const c of comets) if (cometOn(c)) look(c.x, c.y);
      if (Math.random() < dt * 40) particles.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.25, color: Math.random() < 0.5 ? "#d58cff" : "#ffffff" });
      if (!best) return;
      const want = Math.atan2(wdy(best.y - s.y), wdx(best.x - s.x)), cur = Math.atan2(s.vy, s.vx), sp = Math.hypot(s.vx, s.vy);
      let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
      const a = cur + clamp(d, -E.seekTurn * dt, E.seekTurn * dt);
      s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
    },
    update(v, E, dt, live) {
      v.grow = Math.min(1, v.grow + dt * 1.5);
      for (const P of v.P) {
        P.x = wrapX(P.x + P.vx * dt); P.y = wrapY(P.y + P.vy * dt);
        if (P.y < PH * 0.2 && P.vy < 0 || P.y > PH * 0.78 && P.vy > 0) P.vy = -P.vy;   // keep clear of the HUD and the thumbs
        if (P.flash > 0) P.flash -= dt;
        if (Math.random() < dt * 14) {               // motes drawn in from all round
          const a = rnd(0, Math.PI * 2), d = E.r * 2.4;
          particles.push({ x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, vx: -Math.cos(a) * 26 - Math.sin(a) * 18 * P.spin, vy: -Math.sin(a) * 26 + Math.cos(a) * 18 * P.spin, life: 0.6, color: P.col[0] });
        }
      }
      if (!live) return;
      const go = o => this.through(v, E, o);
      if (shipFree() && go(ship)) {                 // b39: your ship comes out with a PORTAL BURST and a speed kick
        const sp = Math.hypot(ship.vx, ship.vy) || 1, top = S().topSpeed * E.boost;
        ship.vx = ship.vx / sp * top; ship.vy = ship.vy / sp * top;
        ship.inv = Math.max(ship.inv, E.burstInv); ship.whT = time + E.shipCool;
        if (time >= (v.burstAt || 0)) { startMiniNova(E.burst, ship.x, ship.y); v.burstAt = time + E.burstCool; }
        spark(ship.x, ship.y, "#ffffff", 14, 60); sfx.portal();
      }
      // b39 (Connor: trick shots were too hard): a shot that goes through comes out a PORTAL BOLT that
      // seeks the nearest enemy, hits harder and pierces; a kill by it still pays WORMHOLE SHOT
      for (const s of shots) if (this.through(v, E, s, E.shotCatch)) this.charge(s, E);
      for (const s of shots) if (s.home) this.seek(s, E, dt);
      for (const s of eshots) go(s);
      for (const r of rocks) if (go(r)) spark(r.x, r.y, pal().rockHi, 6, 40);
      for (const e of raiders) if (e.in && !e.escort && !e.boss && go(e)) e.y = wrapY(e.y);
      for (const f of flitters) go(f);
      for (const g of gems) go(g);
      for (const c of comets) if (c.warn <= 0 && go(c)) c.trail = [];
    },
    back(v, E) {
      const a = v.fade * v.grow, R = E.r * (0.4 + 0.6 * v.grow);
      // the thread between them: dots running from mouth to mouth
      const [A, B] = v.P, dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
      ctx.globalAlpha = a * 0.22;
      for (let t = (time * 24) % 7; t < L; t += 7) {
        ctx.fillStyle = t / L < 0.5 ? A.col[0] : B.col[0];
        ctx.fillRect(Math.round(A.x + dx * t / L), Math.round(A.y + dy * t / L) + TOP, 1, 1);
      }
      ctx.globalAlpha = 1;
      for (const P of v.P) {
        const x = P.x, y = P.y + TOP, [c0, c1, c2] = P.col;
        evGlow(x, y, R * 2.6, [[0, rgba(c1, 0.5)], [0.4, rgba(c2, 0.35)], [1, rgba(c2, 0)]], a, true);
        // rings falling inward
        for (let j = 0; j < 3; j++) {
          const f = 1 - ((time * 0.7 + j / 3) % 1), rr = R * (0.45 + f * 1.25);
          ctx.globalAlpha = a * (1 - f) * 0.9; pixRing(P.x, P.y, rr, j ? c0 : "#ffffff", Math.round(10 + rr * 3), 1, time * P.spin);
        }
        // three spiral arms
        ctx.globalCompositeOperation = "lighter";
        for (let arm = 0; arm < 3; arm++) for (let j = 0; j < 12; j++) {
          const rr = R * (1.35 - j * 0.08), an = P.spin * (time * 3.2 + j * 0.38) + arm * 2.094;
          ctx.globalAlpha = a * (0.25 + j / 16);
          ctx.fillStyle = j > 8 ? "#ffffff" : j > 4 ? c0 : c1;
          ctx.fillRect(Math.round(P.x + Math.cos(an) * rr), Math.round(P.y + Math.sin(an) * rr) + TOP, 1, 1);
        }
        ctx.globalCompositeOperation = "source-over";
        // the mouth: a dark throat with a bright lip
        ctx.globalAlpha = a; ctx.fillStyle = "#04020a";
        ctx.beginPath(); ctx.arc(x, y, R * 0.45, 0, Math.PI * 2); ctx.fill();
        pixRing(P.x, P.y, R * 0.5, Math.floor(time * 10) % 2 ? c0 : "#ffffff", 18, 1, -time * 2 * P.spin);
        if (P.flash > 0) { ctx.globalAlpha = a * P.flash / 0.35; pixRing(P.x, P.y, R * (2.4 - P.flash * 3), "#ffffff", 36, 1); }
        ctx.globalAlpha = 1;
      }
    },
  },

  // ------------------------------------------------------------------
  // SUPERNOVA: a star on the edge counts down; hide in a big meteor's shadow
  // ------------------------------------------------------------------
  supernova: {
    start(v, E) {
      const side = pickN(["left", "right", "top"]);
      v.side = side;
      v.x = side === "left" ? -4 : side === "right" ? FW + 4 : rnd(FW * 0.3, FW * 0.7);
      v.y = side === "top" ? -4 : rnd(PH * 0.35, PH * 0.6);
      const F = E.fuse;
      v.fuse = clamp(F[0] + F[1] * raidersLeft, F[2], F[3]); v.left = v.fuse;
      v.ph = "fuse"; v.R = 0; v.flash = 0; v.warned = false; v.tick = Math.ceil(E.warn); v.rem = 0;
      v.far = Math.hypot(Math.max(Math.abs(v.x), Math.abs(FW - v.x)), Math.max(Math.abs(v.y), Math.abs(PH - v.y))) + 40;
    },
    // is (x, y) in the shadow of a big or XL meteor, seen from the star?
    shadowed(v, x, y, rad) {
      const dx = x - v.x, dy = y - v.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      for (const r of rocks) {
        if (r.size !== 0 && r.size !== XL) continue;
        const q = onRay(v.x, v.y, ux, uy, r.x, r.y);
        if (q.t > 0 && q.t < L && q.d < ROCK_SIZES[r.size] / 2 - rad * 0.5) return true;
      }
      return false;
    },
    starR(v) { const k = 1 - v.left / v.fuse; return 26 + 16 * k + Math.sin(time * (2 + 12 * k)) * (1 + 3 * k); },
    update(v, E, dt, live) {
      if (v.ph === "fuse") {
        if (Math.random() < dt * 20) {               // flares licking off its surface
          const a = rnd(0, Math.PI * 2), R = this.starR(v);
          particles.push({ x: v.x + Math.cos(a) * R, y: v.y + Math.sin(a) * R, vx: Math.cos(a) * rnd(10, 30), vy: Math.sin(a) * rnd(10, 30), life: rnd(0.4, 0.9), color: pickN(["#ffe08a", "#ffb347", "#ff7a3a"]) });
        }
        if (!live) return;
        v.left -= dt;
        if (v.left <= E.warn && !v.warned) { v.warned = true; bannerText = "SUPERNOVA!"; bannerText2 = "HIDE BEHIND A BIG METEOR"; bannerTimer = 2.4; }
        if (v.left <= v.tick && v.tick > 0) { v.tick--; sfx.novaTick(); }
        if (v.left <= 0) {
          v.ph = "blast"; v.flash = 0.7; v.R = 0; sfx.supernova(); statPower("supernova");
          spark(clamp(v.x, 0, FW), clamp(v.y, 0, PH), "#ffffff", 40, 160, 0.8);
        }
        return;
      }
      if (v.ph === "blast") {
        const R0 = v.R; v.R += E.speed * dt; if (v.flash > 0) v.flash -= dt;
        const crossing = (x, y) => { const d = Math.hypot(x - v.x, y - v.y); return d > R0 && d <= v.R; };
        for (let i = 0; i < 6; i++) {                // embers thrown off the front
          const a = rnd(0, Math.PI * 2), x = v.x + Math.cos(a) * v.R, y = v.y + Math.sin(a) * v.R;
          if (x > 0 && x < FW && y > 0 && y < PH) particles.push({ x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: rnd(0.3, 0.7), color: pickN(["#ffffff", "#ffe08a", "#ff8a3a", "#ff4a6a"]) });
        }
        if (live) {
          if (shipFree() && crossing(ship.x, ship.y)) {
            if (this.shadowed(v, ship.x, ship.y, shipR())) { medal("eclipse", ship.x, ship.y - 8); }
            else evKill("supernova");                // b39 (Connor): no shield or Last Light saves you from it
          }
          for (const e of raiders.slice()) if (raiderSafe(e) && !e.boss && crossing(e.x, wrapY(e.y)) && !this.shadowed(v, e.x, wrapY(e.y), 2)) { spark(e.x, wrapY(e.y), "#ffb347", 14, 60); killEnemy(e, false); }
          for (const f of flitters) if (crossing(f.x, f.y)) killFlitter(f, false);
          for (const s of eshots) if (crossing(s.x, s.y)) s.life = 0;
          for (let i = rocks.length - 1; i >= 0; i--) {
            const r = rocks[i];
            if (!crossing(r.x, r.y)) continue;
            const d = Math.hypot(r.x - v.x, r.y - v.y) || 1;
            if (r.size === SMALL) { spark(r.x, r.y, "#ffb347", 4, 40); rocks.splice(i, 1); continue; }
            r.vx += (r.x - v.x) / d * 30; r.vy += (r.y - v.y) / d * 30;
          }
          for (const g of gems) if (crossing(g.x, g.y)) { const d = Math.hypot(g.x - v.x, g.y - v.y) || 1; g.vx += (g.x - v.x) / d * 40; g.vy += (g.y - v.y) / d * 40; }
        }
        if (v.R > v.far) v.ph = "remnant";
        return;
      }
      v.rem += dt;                                   // the remnant: a nebula left where the star was
    },
    clear(v, E) {
      if (v.ph !== "fuse") return;
      earn(E.escapeGems, "event"); medal("outrun");
      if (ship) popup(ship.x, ship.y - 12, "OUTRAN IT +" + E.escapeGems + " GEMS");
      sfx.gem();
    },
    back(v, E) {
      const a = v.fade, x = v.x, y = v.y + TOP;
      if (v.ph === "fuse") {
        const k = 1 - v.left / v.fuse, R = this.starR(v), late = v.left <= E.warn;
        // its light across the field, warming as it swells
        evGlow(x, y, Math.max(FW, PH) * (0.5 + 0.6 * k), [[0, rgba("#ffb347", 0.16 + 0.14 * k)], [0.5, rgba("#ff5a2a", 0.04 + 0.06 * k)], [1, "rgba(255,80,20,0)"]], a);
        // the last seconds: every big meteor throws a shadow. That's where you hide.
        if (late) this.shadows(v, a * Math.min(1, (E.warn - v.left) / 1.2 + 0.3));
        // the star: corona, then a swelling disc of fire
        const strobe = late && Math.floor(time * (6 + (E.warn - v.left) * 4)) % 2;
        evGlow(x, y, R * 2.3, [[0, rgba("#fff3c4", 0.6)], [0.4, rgba("#ffb347", 0.25)], [1, "rgba(255,90,30,0)"]], a, true);
        const core = strobe ? "#ffffff" : k < 0.5 ? "#ffe08a" : k < 0.8 ? "#ffb347" : "#ff8a5a";
        evGlow(x, y, R, [[0, "#ffffff"], [0.35, "#fff6d0"], [0.75, core], [1, rgba(core, 0)]], a);
        ctx.globalAlpha = a;                         // boiling surface
        for (let i = 0; i < 30; i++) {
          const an = rnd(0, Math.PI * 2), d = R * Math.sqrt(Math.random()) * 0.85;
          ctx.fillStyle = Math.random() < 0.5 ? "#ffffff" : "#ff9a4a";
          ctx.fillRect(Math.round(x + Math.cos(an) * d), Math.round(y + Math.sin(an) * d), 1, 1);
        }
        for (let p = 0; p < 3; p++) {                // prominences: loops of fire arching off it
          const base = time * 0.2 + p * 2.1, rr = 5 + 3 * Math.sin(time * 1.3 + p);
          const cx = x + Math.cos(base) * R, cy = y + Math.sin(base) * R;
          for (let j = 0; j <= 12; j++) {
            const an = base - Math.PI / 2 + j / 12 * Math.PI;
            ctx.fillStyle = j % 3 ? "#ff8a3a" : "#ffe08a";
            ctx.fillRect(Math.round(cx + Math.cos(an) * rr), Math.round(cy + Math.sin(an) * rr), 1, 1);
          }
        }
        ctx.globalAlpha = 1;
        return;
      }
      // after the blast: a glowing remnant nebula and the collapsed star
      const g = Math.min(1, (v.R / v.far) + v.rem * 0.2), fadeR = a * Math.max(0, 1 - v.rem / 25);
      evGlow(x, y, 50 + g * 70 + v.rem * 3, [[0, rgba("#ff5a9a", 0.22)], [0.4, rgba("#7a4aff", 0.14)], [0.75, rgba("#2ad0ff", 0.08)], [1, "rgba(40,200,255,0)"]], fadeR, true);
      evGlow(x + 18, y + 10, 30 + g * 40, [[0, rgba("#ffb347", 0.18)], [1, "rgba(255,180,70,0)"]], fadeR, true);
      if (Math.floor(time * 8) % 2) { ctx.globalAlpha = a; ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(clamp(x, 1, FW - 2)), Math.round(clamp(v.y, 1, PH - 2)) + TOP, 2, 2); ctx.globalAlpha = 1; }
    },
    // shadow wedges behind every big and XL meteor, with a cold rim on the lit side
    shadows(v, a) {
      for (const r of rocks) {
        if (r.size !== 0 && r.size !== XL) continue;
        const dx = r.x - v.x, dy = r.y - v.y, D = Math.hypot(dx, dy) || 1, rad = ROCK_SIZES[r.size] / 2 - 1;
        const th = Math.atan2(dy, dx), al = Math.asin(Math.min(0.95, rad / D)), px = -Math.sin(th) * rad, py = Math.cos(th) * rad, far = 2000;
        const x1 = r.x + px, y1 = r.y + py + TOP, x2 = r.x - px, y2 = r.y - py + TOP;
        const g = ctx.createLinearGradient(r.x, r.y + TOP, r.x + Math.cos(th) * 260, r.y + Math.sin(th) * 260 + TOP);
        g.addColorStop(0, "rgba(40,90,200,0.55)"); g.addColorStop(1, "rgba(20,40,120,0.12)");
        ctx.globalAlpha = a; ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + Math.cos(th + al) * far, y1 + Math.sin(th + al) * far);
        ctx.lineTo(x2 + Math.cos(th - al) * far, y2 + Math.sin(th - al) * far); ctx.lineTo(x2, y2); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = a * 0.7;
        for (let t = 0; t < 200; t += 3) {           // the wedge's edges, dotted
          ctx.fillStyle = "#8fc8ff";
          ctx.fillRect(Math.round(x1 + Math.cos(th + al) * t), Math.round(y1 + Math.sin(th + al) * t), 1, 1);
          ctx.fillRect(Math.round(x2 + Math.cos(th - al) * t), Math.round(y2 + Math.sin(th - al) * t), 1, 1);
        }
        ctx.globalAlpha = 1;
      }
    },
    front(v) {
      const a = v.fade, x = v.x, y = v.y + TOP;
      if (v.ph !== "blast") return;
      // the shockwave: a white-hot front, fire behind it, embers trailing
      ctx.save(); ctx.beginPath(); ctx.rect(0, TOP, FW, PH); ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      const ring = (r, w, col, al) => { if (r <= 0) return; ctx.globalAlpha = a * al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke(); };
      ring(v.R - 26, 28, "#a0206a", 0.25);
      ring(v.R - 14, 16, "#ff4a2a", 0.4);
      ring(v.R - 6, 9, "#ffb347", 0.6);
      ring(v.R - 1, 3, "#ffffff", 0.95);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.restore();
      if (v.flash > 0) { ctx.globalAlpha = Math.min(0.6, v.flash) * a; ctx.fillStyle = "#fff2d0"; ctx.fillRect(0, TOP, FW, PH); ctx.globalAlpha = 1; }
    },
    hud(v, E) {
      if (v.ph !== "fuse" || v.won) return;
      const s = Math.ceil(v.left), late = v.left <= E.warn;
      const tx = clamp(v.x, 30, FW - 30), ty = v.side === "top" ? 62 : clamp(v.y, 30, PH - 30);
      const col = late ? (Math.floor(time * 8) % 2 ? "#ffffff" : "#ff5a3a") : "#ffcf7a";
      const lx = v.side === "left" ? 66 : v.side === "right" ? FW - 66 : tx;
      text("SUPERNOVA", lx, ty - 6 + TOP, col, 1, "center");
      text(String(s), lx, ty + 2 + TOP, col, late ? 2 : 1, "center");
    },
  },

  // ------------------------------------------------------------------
  // DERELICT FREIGHTER: shoot its containers open. Gems, drones, scrap, one weapon cache.
  // ------------------------------------------------------------------
  derelict: {
    start(v, E) {
      v.dir = Math.random() < 0.5 ? 1 : -1;
      v.w = E.w; v.h = E.h; v.wait = E.delay;
      v.x = v.dir > 0 ? -v.w / 2 - 2 : FW + v.w / 2 + 2; v.y = rnd(PH * 0.36, PH * 0.56); v.vx = E.speed * v.dir;
      v.img = this.paint(v);
      const kinds = E.crates.slice().sort(() => Math.random() - 0.5);
      // containers sit in racks along the spine: a row on top, a row underneath (image x, in px from the stern)
      const slots = [[18, 0], [30, 0], [42, 0], [90, 0], [102, 0], [24, 1], [38, 1], [96, 1], [108, 1], [54, 1]];
      v.crates = kinds.map((k, i) => {
        const [ix, row] = slots[i % slots.length], ox = ix - v.w / 2;
        return { kind: k, ox: v.dir > 0 ? ox : -ox - 10, oy: row ? v.h / 2 - 10 : -v.h / 2 + 4,
          hp: E.crateHp, open: false, flash: 0, col: pickN(["#d0802c", "#2c9fd0", "#c84040", "#c8b02c", "#4caf5c", "#9a6ad0"]) };
      });
      v.opened = 0; v.done = false; v.blink = 0;
      bannerText2 = "SHOOT THE CONTAINERS OPEN";
    },
    // the wreck, painted once (stern on the left, bow on the right; mirrored when it flies left):
    // dead engines, a long spine with cargo racks, a section torn open to the ribs, the bridge at the bow
    paint(v) {
      const c = document.createElement("canvas"); c.width = v.w; c.height = v.h;
      const g = c.getContext("2d"), W = v.w, H = v.h, seed = Math.random() * 1000;
      const R = i => { const x = Math.sin(seed + i * 12.9898) * 43758.5453; return x - Math.floor(x); };
      const box = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
      const gx0 = Math.round(W * 0.43), gx1 = Math.round(W * 0.52);            // the torn-open section
      // engines at the stern: three dead nozzles, one still glowing faintly
      box(0, 6, 15, H - 12, "#2a2e37"); box(0, 6, 15, 1, "#525a6c");
      for (let k = 0; k < 3; k++) { const y = 8 + k * 7; box(0, y, 5, 5, "#14161b"); box(1, y + 1, 3, 3, k === 1 ? "#5a2a1a" : "#08090c"); box(5, y, 1, 5, "#3c414d"); }
      // the spine
      box(14, 9, W - 40, H - 18, "#3c414d");
      box(14, 9, W - 40, 1, "#7a8296"); box(14, H - 10, W - 40, 1, "#22252d");
      for (let x = 16; x < W - 28; x += 7) { box(x, 10, 1, H - 20, "#30343e"); if (R(x) < 0.6) box(x + 2, 12, 3, 2, "#4c5260"); if (R(x + 3) < 0.4) box(x + 3, H - 14, 2, 2, "#5a6070"); }
      for (let i = 0; i < 16; i++) { const x = 16 + R(i) * (W - 46), y = 11 + R(i + 40) * (H - 23); box(Math.round(x), Math.round(y), 2 + Math.round(R(i + 5) * 3), 2, R(i + 9) < 0.5 ? "#6b4a32" : "#8a5a36"); }   // rust
      // cargo racks: girders above and below the spine where the containers sit
      box(14, 3, gx0 - 14, 1, "#525a6c"); box(gx1, 3, W - 26 - gx1, 1, "#525a6c");
      box(14, H - 4, gx0 - 14, 1, "#525a6c"); box(gx1, H - 4, W - 26 - gx1, 1, "#525a6c");
      for (let x = 16; x < W - 26; x += 12) if (x < gx0 || x > gx1) { box(x, 3, 1, 6, "#454b58"); box(x, H - 9, 1, 6, "#454b58"); }
      // the torn section: plating gone, ribs and loose cable showing
      g.clearRect(gx0, 8, gx1 - gx0, H - 16);
      for (let x = gx0; x < gx1; x += 3) box(x, 9 + Math.round(R(x) * 2), 1, H - 19 - Math.round(R(x + 1) * 3), "#4c5260");
      box(gx0, 15, gx1 - gx0, 1, "#30343e"); box(gx0, H - 16, gx1 - gx0, 1, "#30343e");
      for (let k = 0; k < 6; k++) box(gx0 + 2 + k * 2, H - 10 + (k % 3), 1, 1, k % 2 ? "#c84040" : "#c8b02c");   // dangling cable
      for (const x of [gx0 - 1, gx1]) for (let y = 9; y < H - 9; y += 2) box(x + (R(y + x) < 0.5 ? 0 : -1), y, 2, 1, "#5a3a28");   // jagged torn edges
      // hull breaches
      for (let i = 0; i < 4; i++) {
        let x = Math.round(20 + R(i + 70) * (W - 60)); if (x > gx0 - 6 && x < gx1 + 2) x = gx1 + 6;
        const y = Math.round(12 + R(i + 80) * (H - 26));
        box(x, y, 4, 3, "#000000"); box(x - 1, y + 1, 1, 1, "#000000"); box(x + 4, y + 2, 1, 1, "#000000"); box(x + 1, y - 1, 2, 1, "#6b4a32");
      }
      // the bridge tower at the bow, with its windows (mostly dark) and a bent dish
      box(W - 27, 2, 18, H - 4, "#4c5260"); box(W - 27, 2, 18, 1, "#8a92a6"); box(W - 27, 2, 1, H - 4, "#5e6577"); box(W - 10, 2, 1, H - 4, "#2e323b");
      for (let y = 6; y < H - 5; y += 4) for (let x = W - 24; x < W - 12; x += 3) box(x, y, 2, 1, R(x * 3 + y) < 0.18 ? "#9fd8ff" : "#101218");
      box(W - 9, 8, 5, H - 16, "#3c414d"); box(W - 4, 11, 3, H - 22, "#30343e"); box(W - 9, 8, 5, 1, "#7a8296");   // the nose
      box(W - 20, 0, 1, 2, "#7a8296"); box(W - 22, 0, 5, 1, "#7a8296");   // the dish, knocked askew
      box(Math.round(W * 0.3), 0, 1, 3, "#7a8296");                       // a broken mast
      if (v.dir < 0) { const m = document.createElement("canvas"); m.width = W; m.height = H; const mg = m.getContext("2d"); mg.translate(W, 0); mg.scale(-1, 1); mg.drawImage(c, 0, 0); return m; }
      return c;
    },
    hull(v) { return { x0: v.x - v.w / 2 + 1, x1: v.x + v.w / 2 - 1, y0: v.y - v.h / 2 + 2, y1: v.y + v.h / 2 - 2 }; },   // b39: the racks and containers are solid too
    crateAt(v, c) { return { x: v.x + c.ox, y: v.y + c.oy, w: 10, h: 6 }; },
    update(v, E, dt, live) {
      if (v.wait > 0) { v.wait -= dt; return; }
      if (!live) v.vx *= 1 + dt * 2.5;              // the wave is won: it drifts off faster
      v.x += v.vx * dt; v.blink += dt;
      for (const c of v.crates) if (c.flash > 0) c.flash -= dt;
      if ((v.dir > 0 && v.x - v.w / 2 > FW + 2) || (v.dir < 0 && v.x + v.w / 2 < -2)) { v.done = true; return; }
      if (Math.random() < dt * 4) {                  // vapour leaking out of it
        particles.push({ x: v.x + rnd(-v.w / 2.5, v.w / 2.5), y: v.y + rnd(-v.h / 4, v.h / 4), vx: rnd(-8, 8), vy: rnd(-12, 12), life: rnd(0.4, 0.9), color: "#8a8fa0" });
      }
      if (Math.random() < dt * 6) {                  // sparks spitting from the torn section's cables
        const tx = v.x + v.dir * (v.w * 0.475 - v.w / 2);
        particles.push({ x: tx + rnd(-4, 4), y: v.y + v.h / 2 - 10, vx: rnd(-25, 25), vy: rnd(5, 35), life: rnd(0.15, 0.4), color: pickN(["#ffffff", "#ffe08a", "#7fe0ff"]), tw: rnd(0, 9) });
      }
      // b39 (Connor): the hull is solid. Your ship bumps off it (no damage); raiders, Flitters and meteors bounce off too.
      const H = this.hull(v);
      if (ship && ship.alive && state === "play" && ship.warping <= 0) {
        const hit = evBoxPush(ship, shipR(), H, E.bump, v.vx);
        if (hit && hit.vn < -25) { sfx.bump(); spark(ship.x - hit.nx * shipR(), ship.y - hit.ny * shipR(), "#c8ccd8", 6, 40); }
      }
      for (const e of raiders) if (!e.escort && raiderOn(e)) { const y0 = e.y; e.y = wrapY(e.y); if (evBoxPush(e, enemyRadius(e), H, 0.6, v.vx)) e.turn = -(e.turn || 1); else e.y = y0; }
      for (const f of flitters) evBoxPush(f, 2, H, 0.6, v.vx);
      for (const r of rocks) {
        const hit = evBoxPush(r, ROCK_SIZES[r.size] / 2 - 1, H, 0.8, v.vx);
        if (hit && hit.vn < -20) spark(r.x - hit.nx * ROCK_SIZES[r.size] / 2, r.y - hit.ny * ROCK_SIZES[r.size] / 2, "#c8ccd8", 3, 30);
      }
      for (const g of gems) evBoxPush(g, 2, H, 0.4, v.vx);
    },
    open(v, E, c) {
      const b = this.crateAt(v, c), x = b.x + 4, y = b.y + 2;
      c.open = true; v.opened++;
      spark(x, y, c.col, 12, 50); spark(x, y, "#ffffff", 5, 30);
      sfx.crate();
      if (c.kind === "gems") { gemBurst(x, y, E.gems[0] + Math.floor(Math.random() * (E.gems[1] - E.gems[0] + 1)), 40); popup(x, y - 6, "GEMS!"); }
      else if (c.kind === "scrap") { gemBurst(x, y, 1, 20); popup(x, y - 6, "SCRAP"); }
      else if (c.kind === "salvage") { dropCrates("derelict", x, y); popup(x, y - 6, "SALVAGE!"); }   // b41: a ship part (data/salvage.js)
      else if (c.kind === "drones") {               // the bad crates: hostile drones pour out
        for (let k = 0; k < E.drones; k++) flitters.push({ x: wrapX(x + rnd(-4, 4)), y: wrapY(y + rnd(-4, 4)), vx: rnd(-30, 30), vy: rnd(-30, 30), ph: rnd(0, 6.3), age: 0 });
        spark(x, y, "#ff3a5a", 14, 60); popup(x, y - 6, "DRONES!"); sfx.flock();
      } else if (c.kind === "cache") {              // the prize: abilities full, and every shot a signature shot
        overdrive = E.cacheSecs; slotCharges = [s1Max(), s1Max()]; slotKills = [0, 0]; warpTimer = 0;
        spark(x, y, "#ffd23a", 30, 90, 0.8, true); spark(x, y, "#ffffff", 12, 60);
        bannerText = "WEAPON CACHE!"; bannerText2 = "SIGNATURE SHOTS FOR " + E.cacheSecs + "S"; bannerTimer = 2;
        sfx.cache(); statPower("weapon cache");
      }
      if (v.opened >= v.crates.length) medal("salvage", x, y - 10);
    },
    shot(v, E, s) {
      if (v.wait > 0 || v.done) return false;
      for (const c of v.crates) {
        if (c.open) continue;
        const b = this.crateAt(v, c), p = 1 + (s.pad || 0);
        if (s.x >= b.x - p && s.x <= b.x + b.w + p && s.y >= b.y - p && s.y <= b.y + b.h + p) {
          c.flash = 0.12; c.hp -= s.dmg || 1;
          spark(s.x, s.y, "#ffffff", 3, 30); sfx.chip();
          if (c.hp <= 0) this.open(v, E, c);
          return true;
        }
      }
      const H = this.hull(v);
      if (s.x >= H.x0 && s.x <= H.x1 && s.y >= H.y0 && s.y <= H.y1) { spark(s.x, s.y, "#c8ccd8", 3, 30); return true; }   // the hull soaks it up
      return false;
    },
    eshot(v, E, s) {
      if (v.wait > 0 || v.done) return false;
      const H = this.hull(v);
      if (s.x >= H.x0 && s.x <= H.x1 && s.y >= H.y0 && s.y <= H.y1) { spark(s.x, s.y, "#c8ccd8", 2, 20); return true; }
      return false;
    },
    back(v) {
      if (v.wait > 0 || v.done) return;
      const a = v.fade, x0 = Math.round(v.x - v.w / 2), y0 = Math.round(v.y - v.h / 2) + TOP;
      evGlow(v.x, v.y + TOP, v.w * 0.7, [[0, "rgba(90,110,150,0.16)"], [1, "rgba(40,50,80,0)"]], a);
      ctx.globalAlpha = a; ctx.drawImage(v.img, x0, y0);
      const bow = v.dir > 0 ? x0 + v.w - 20 : x0 + 19;
      if (Math.floor(v.blink * 1.5) % 2) { ctx.fillStyle = "#ff2a3a"; ctx.fillRect(bow, y0, 2, 1); evGlow(bow + 1, y0, 5, [[0, "rgba(255,60,60,0.6)"], [1, "rgba(255,0,0,0)"]], a, true); }   // a dying beacon
      if (Math.floor(time * 3 + 1) % 5 === 0) { ctx.fillStyle = "#9fd8ff"; ctx.fillRect(bow + (v.dir > 0 ? -4 : 2), y0 + 14, 2, 1); }   // a window flickers
      const st = v.dir > 0 ? x0 + 2 : x0 + v.w - 3;   // the one engine still glowing
      evGlow(st, y0 + 17, 5 + Math.sin(time * 3), [[0, "rgba(255,110,50,0.5)"], [1, "rgba(255,60,20,0)"]], a, true);
      for (const c of v.crates) {
        const b = this.crateAt(v, c), bx = Math.round(b.x), by = Math.round(b.y) + TOP;
        if (c.open) { ctx.fillStyle = "#14161b"; ctx.fillRect(bx, by, b.w, b.h); ctx.fillStyle = "#4a505e"; ctx.fillRect(bx, by, b.w, 1); ctx.fillRect(bx, by, 1, b.h); ctx.fillRect(bx + b.w - 1, by, 1, b.h); continue; }
        const col = c.flash > 0 ? "#ffffff" : c.col;
        ctx.fillStyle = col; ctx.fillRect(bx, by, b.w, b.h);
        ctx.fillStyle = "#000000"; ctx.globalAlpha = a * 0.35; ctx.fillRect(bx, by + b.h - 1, b.w, 1); ctx.fillRect(bx + 3, by, 1, b.h); ctx.globalAlpha = a;
        ctx.fillStyle = "#ffffff"; ctx.globalAlpha = a * 0.5; ctx.fillRect(bx, by, b.w, 1); ctx.globalAlpha = a;
        ctx.fillStyle = "#ffffff"; ctx.globalAlpha = a * 0.25; ctx.fillRect(bx + 1, by + 2, 2, 1); ctx.globalAlpha = a;   // a label
        if (c.hp < (evt ? evt.E.crateHp : 2)) { ctx.fillStyle = "#000000"; ctx.fillRect(bx + 6, by + 1, 1, 2); ctx.fillRect(bx + 7, by + 3, 1, 1); }   // dented
      }
      ctx.globalAlpha = 1;
    },
    hud(v) {
      if (v.wait > 0 && !v.won) {                    // where it will come in
        if (Math.floor(time * 6) % 2) return;
        const ax = v.dir > 0 ? 3 : FW - 4, ay = Math.round(v.y) + TOP;
        ctx.fillStyle = "#c8ccd8";
        for (let k = 0; k < 3; k++) ctx.fillRect(ax + (v.dir > 0 ? k : -k), ay - 2 + k, 1, 5 - 2 * k);
        text("DERELICT", v.dir > 0 ? 9 : FW - 9, ay - 2, "#c8ccd8", 1, v.dir > 0 ? "left" : "right");
      }
    },
  },

  // ------------------------------------------------------------------
  // CONVOY AMBUSH: a friendly hauler crosses under fire. Get it across.
  // ------------------------------------------------------------------
  convoy: {
    start(v, E) {
      v.dir = Math.random() < 0.5 ? 1 : -1; v.w = E.w; v.h = E.h; v.wait = E.delay;
      v.x = v.dir > 0 ? -v.w / 2 - 2 : FW + v.w / 2 + 2; v.y = rnd(PH * 0.3, PH * 0.6); v.vx = E.speed * v.dir;
      v.hp = E.hp; v.flash = 0; v.st = "wait"; v.shield = 0; v.paid = false; v.boost = false; v.since = 0; v.ff = 0;   // ff: friendly damage taken this second
      bannerText2 = "PROTECT THE CONVOY";
    },
    rect(v) { return { x0: v.x - v.w / 2, x1: v.x + v.w / 2, y0: v.y - v.h / 2, y1: v.y + v.h / 2 }; },
    inRect(v, x, y, pad = 0) { const R = this.rect(v); return x >= R.x0 - pad && x <= R.x1 + pad && y >= R.y0 - pad && y <= R.y1 + pad; },
    damage(v, E, n, x, y, friendly) {
      if (v.st !== "run") return;
      if (friendly) {                                // b39: your fire hurts it, but only a little a second
        n = Math.min(n, E.friendlyCap - v.ff); if (n <= 0) { v.shield = 0.25; return; }
        v.ff += n;
      }
      v.hp -= n; v.flash = 0.15; v.shield = 0.4;
      spark(x, y, "#7fe0ff", 6, 40); sfx.convoyHit();
      if (v.hp > 0) return;
      v.st = "lost";
      cometBlast(v.x, v.y, 1.3); spark(v.x, v.y, "#ffcf5a", 20, 80);
      gemBurst(v.x, v.y, E.spill, 30);
      bannerText = "CONVOY LOST"; bannerText2 = ""; bannerTimer = 1.6;
      sfx.convoyLost(); statPower("convoy lost");
    },
    pay(v, E) {
      if (v.paid || v.st === "lost") return;
      v.paid = true; v.st = "safe";
      const perfect = v.hp >= E.hp, n = E.gems + (perfect ? E.perfectGems : 0);
      earn(n, "event");
      const at = ship && ship.alive ? ship : { x: clamp(v.x, 20, FW - 20), y: v.y };
      popup(at.x, at.y - 12, addScore(E.points, "event"));
      popup(at.x, at.y - 20, "CONVOY SAFE +" + n + " GEMS");
      medal(perfect ? "escort" : "convoy");
      if (dropCrates("convoy", at.x, at.y - 10, { perfect })) popup(at.x, at.y - 28, "SALVAGE CRATE");   // b41: undamaged convoys pay a ship part
      sfx.convoySafe(); statPower("convoy safe");
    },
    update(v, E, dt, live) {
      if (v.flash > 0) v.flash -= dt;
      if (v.shield > 0) v.shield -= dt;
      v.ff = Math.max(0, v.ff - E.friendlyCap * dt);
      if (v.st === "wait") {
        if (!live) return;
        if ((v.wait -= dt) <= 0) { v.st = "run"; sfx.horn(); }
        return;
      }
      if (v.st === "lost") return;
      v.since += dt;
      if (v.boost) v.vx += v.dir * 240 * dt;         // safe: it lights its engines and goes
      v.x += v.vx * dt;
      // the engines: a hot trail; smoke once it's hurt
      const tail = v.x - v.dir * v.w / 2;
      if (Math.random() < dt * (v.boost ? 60 : 25)) particles.push({ x: tail, y: v.y + rnd(-2, 2), vx: -v.dir * rnd(30, 60), vy: rnd(-6, 6), life: rnd(0.15, 0.35), color: Math.random() < 0.5 ? "#7fe0ff" : "#ffffff" });
      if (v.hp <= E.hp / 2 && Math.random() < dt * 10) particles.push({ x: v.x + rnd(-v.w / 3, v.w / 3), y: v.y - 2, vx: rnd(-6, 6), vy: -rnd(8, 18), life: rnd(0.5, 1), color: "#6a6a78" });
      if ((v.dir > 0 && v.x - v.w / 2 > FW) || (v.dir < 0 && v.x + v.w / 2 < 0)) { if (v.st === "run") this.pay(v, E); v.st = "gone"; return; }
      if (v.st !== "run" || !live) return;
      // b39 (Connor): your ship bumps off it; a hard ram scrapes it
      if (shipFree()) {
        const hit = evBoxPush(ship, shipR(), this.rect(v), 0.5, v.vx);
        if (hit && hit.vn < -25) { sfx.bump(); spark(ship.x - hit.nx * shipR(), ship.y - hit.ny * shipR(), "#7fe0ff", 5, 40); if (hit.vn < -60) this.damage(v, E, E.ramFriendly, ship.x, ship.y, true); }
      }
      // what hits it: raider shots, meteors, raiders, Flitters, comets (your shots pass through)
      for (const s of eshots) if (s.life > 0 && this.inRect(v, s.x, s.y)) { s.life = 0; this.damage(v, E, E.shotDmg, s.x, s.y); }
      for (let i = rocks.length - 1; i >= 0 && v.st === "run"; i--) {
        const r = rocks[i], rad = ROCK_SIZES[r.size] / 2 - 1;
        if (!this.inRect(v, r.x, r.y, rad)) continue;
        rocks.splice(i, 1); explode(r.x, r.y, pal().rock, 10, 40); explode(r.x, r.y, "#7fe0ff", 6, 30); sfx.big();
        this.damage(v, E, E.rockDmg[r.size] || 1, r.x, r.y);
      }
      for (const e of raiders.slice()) if (v.st === "run" && raiderSafe(e) && !e.boss && this.inRect(v, e.x, wrapY(e.y), enemyRadius(e))) { killEnemy(e, false); this.damage(v, E, E.ramDmg, e.x, wrapY(e.y)); }
      for (const f of flitters) if (v.st === "run" && !f.dead && f.age > FLIT_SAFE && this.inRect(v, f.x, f.y, 1)) { killFlitter(f, false); this.damage(v, E, 1, f.x, f.y); }
      for (const c of comets) if (v.st === "run" && cometOn(c) && this.inRect(v, c.x, c.y, 2)) { killComet(c, false, false, false); this.damage(v, E, E.cometDmg, c.x, c.y); }
    },
    clear(v, E) {                                    // the wave is won: the hauler is through, under escort
      if (v.st !== "run" && v.st !== "wait") return;
      if (v.st === "wait") v.st = "run";
      v.boost = true; this.pay(v, E);
    },
    // b39: your shots hit it (ability bolts too), for a little capped damage
    shot(v, E, s) {
      if (v.st !== "run" || !this.inRect(v, s.x, s.y, s.pad || 0)) return false;
      this.damage(v, E, s.ab ? E.friendlyAbility : E.friendlyShot, s.x, s.y, true);
      return true;
    },
    // raiders pick it as a target (game/enemies.js): the angle to aim at, or null
    aim(v, E, e, R) {
      if (v.st !== "run" || !R.fire || R.fire.aim !== "player" || v.x < 0 || v.x > FW) return null;
      const dx = wdx(v.x - e.x), dy = wdy(v.y - e.y);
      if (R.fire.range && Math.hypot(dx, dy) > R.fire.range) return null;
      if (Math.random() >= E.aimShare) return null;
      return Math.atan2(dy, dx);
    },
    front(v, E) {
      if (v.st === "wait" || v.st === "lost" || v.st === "gone") return;
      const a = v.fade, d = v.dir, x = Math.round(v.x), y = Math.round(v.y) + TOP, hw = v.w / 2;
      const px = (ox, oy, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(d > 0 ? x + ox : x - ox - w, y + oy, w, h); };
      ctx.globalAlpha = a;
      evGlow(x - d * (hw + 2), y, 7 + (Math.floor(time * 20) % 2), [[0, "rgba(160,240,255,0.8)"], [1, "rgba(60,160,255,0)"]], a, true);   // engine glow
      const hull = v.flash > 0 ? "#ffffff" : "#c8d8ec", dark = "#6a7c96";
      px(-hw + 3, -2, v.w - 9, 5, hull);                 // body
      px(-hw + 3, -2, v.w - 9, 1, "#ffffff");
      px(-hw + 3, 2, v.w - 9, 1, dark);
      px(hw - 6, -1, 3, 3, hull); px(hw - 3, 0, 2, 1, hull);   // the nose
      px(hw - 7, -1, 2, 2, "#3fc8ff");                   // cockpit
      px(-hw, -3, 4, 7, dark); px(-hw, -2, 1, 1, "#ffffff"); px(-hw, 2, 1, 1, "#ffffff");   // engines
      const pods = ["#ffb347", "#3fd0b0"], np = Math.floor((v.w - 16) / 6);
      for (let i = 0; i < np; i++) { px(-hw + 6 + i * 6, -7, 5, 5, pods[i % 2]); px(-hw + 6 + i * 6, -7, 5, 1, "#ffffff"); px(-hw + 6 + i * 6, 3, 5, 4, pods[(i + 1) % 2]); px(-hw + 6 + i * 6, 6, 5, 1, "#00000055"); }   // cargo pods
      const nav = Math.floor(time * 2) % 2;
      if (nav) { px(hw - 8, -8, 1, 1, "#4aff6a"); px(hw - 8, 7, 1, 1, "#ff4a4a"); }
      ctx.globalAlpha = 1;
      if (v.shield > 0) {                               // its shield flares where it's hit
        ctx.globalAlpha = a * v.shield / 0.4; ctx.strokeStyle = "#7fe0ff"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(x, y, hw + 3, v.h / 2 + 4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (v.st !== "run") return;
      // its hull bar, and a PROTECT marker while it comes in
      const bw = 20, bx = x - bw / 2, by = y - v.h / 2 - 7;
      ctx.fillStyle = "#1a2433"; ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = v.hp <= E.hp * 0.3 && Math.floor(time * 8) % 2 ? "#ffffff" : v.hp <= E.hp * 0.5 ? "#ffb347" : "#4aff8a";
      ctx.fillRect(bx, by, Math.round(bw * clamp(v.hp / E.hp, 0, 1)), 2);
      if (v.since < 3.5 && Math.floor(time * 4) % 2) text("PROTECT", x, by - 8, "#4aff8a", 1, "center");
    },
    hud(v, E) {
      if (v.st !== "wait" || v.won || Math.floor(time * 6) % 2) return;
      const ax = v.dir > 0 ? 3 : FW - 4, ay = Math.round(v.y) + TOP;
      ctx.fillStyle = "#4aff8a";
      for (let k = 0; k < 3; k++) ctx.fillRect(ax + (v.dir > 0 ? k : -k), ay - 2 + k, 1, 5 - 2 * k);
      text("CONVOY", v.dir > 0 ? 9 : FW - 9, ay - 2, "#4aff8a", 1, v.dir > 0 ? "left" : "right");
    },
  },
};
// raiders may aim at the convoy instead of you (game/enemies.js)
const evConvoyAim = (e, R) => evt && evt.id === "convoy" && !evt.won ? EV_TYPES.convoy.aim(evt, evt.E, e, R) : null;
