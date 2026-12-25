"use strict";
/* NOVA: signature shot effects
   Trails and impact explosions for the guns' signature shots (weapons[].charged.fx names a
   block in CFG.sigFx). The Nova Bolt's own star look stays in game/draw.js; here it only gets
   its impact. Everything is visual: hits, splash and damage stay in game/combat.js. */

// ---------- state ----------
// sigParts: pixels with drag, a color ramp (hot to cool), size growth and an optional streak.
// sigShapes: short-lived drawn shapes (flash, rings, glints, lightning, pinwheels), by kind, drawn on top.
let sigParts = [], sigShapes = [];
let novaAfterimages = [];                    // the Nova Bolt's afterimage sparks (drawn by drawNovaAfterimages in game/draw.js)
const SFX_CFG = CFG.sigFx || {};
const SIG_MAX_PARTS = 500;
function sigOn(key) { const F = SFX_CFG[key]; return !!(F && F.on); }

// a particle: o = {x, y, vx, vy, life, ramp, drag, size, grow, alpha, streak, add, top}
function sigPart(o) {
  o.max = o.life; o.size = o.size || 1;
  sigParts.push(o);
  if (sigParts.length > SIG_MAX_PARTS) sigParts.splice(0, sigParts.length - SIG_MAX_PARTS);
}
function sigShape(kind, x, y, life, o) { sigShapes.push(Object.assign({ kind, x, y, t: 0, life }, o)); }
function sigDir(s) { const sp = Math.hypot(s.vx, s.vy) || 1; return { dx: s.vx / sp, dy: s.vy / sp, a: Math.atan2(s.vy, s.vx) }; }
function sigClear() { sigParts = []; sigShapes = []; }

// ---------- launches (b97: fire() in game/player.js; m = the bolt just fired, ship = who fired it) ----------
// true while a missile is still falling clear of the wing, its motor not lit yet
function sigDropping(s) {
  const F = SFX_CFG[s.fx], t = s.l0 - s.life;
  return !!(F && F.on && F.launch && F.launch.on) && t >= 0 && t < F.launch.drop;
}
// the rack lets go: smoke kicked back and out to the sides, then a flash as the motor lights
function sigLaunch(m, ship) {
  const F = SFX_CFG[m.fx], T = F && F.on && F.launch;
  if (!T || !T.on) return false;
  const { dx, dy } = sigDir(m), px = -dy, py = dx, vx = ship.vx * 0.5, vy = ship.vy * 0.5;
  for (let i = 0; i < T.puffs; i++) {
    const side = i % 2 ? 1 : -1, out = rnd(0.2, 0.7) * T.speed * side, back = rnd(0.4, 1) * T.speed;
    sigPart({ x: m.x, y: m.y, vx: vx - dx * back + px * out, vy: vy - dy * back + py * out, life: rnd(T.life * 0.6, T.life),
      ramp: T.smoke, drag: 4, size: 1, grow: 2, alpha: 0.6, wait: T.drop * 0.5 });
  }
  const ix = wrapX(m.x + m.vx * T.drop), iy = wrapY(m.y + m.vy * T.drop);   // where it will be when the motor lights
  sigShape("glint", ix, iy, 0.12, { a: Math.atan2(py, px), long: 6, short: 3, ramp: T.ramp, delay: T.drop });
  for (let i = 0; i < 8; i++) {
    const v = rnd(30, 90), out = rnd(-28, 28);
    sigPart({ x: ix, y: iy, vx: vx - dx * v + px * out, vy: vy - dy * v + py * out, life: rnd(0.15, 0.3), ramp: T.ramp, drag: 4, streak: 0.03, add: 1, wait: T.drop });
  }
  return true;
}
// calls fn(x, y) every step px along the way s has come since its last puff
function sigPath(s, step, fn) {
  const x0 = s.fxPX == null ? s.x : s.fxPX, y0 = s.fxPY == null ? s.y : s.fxPY, ddx = wdx(s.x - x0), ddy = wdy(s.y - y0);
  const d = Math.hypot(ddx, ddy), n = Math.min(40, Math.round((d + (s.fxLeft || 0)) / step));
  s.fxLeft = d + (s.fxLeft || 0) - n * step;                 // what is left over goes with the next puff, so the spacing is even
  for (let k = 0; k < n; k++) fn(wrapX(x0 + ddx * k / n), wrapY(y0 + ddy * k / n));
}

// ---------- trails (called from moveShots each sub-step) ----------
function sigTrail(s, dt) {
  const F = SFX_CFG[s.fx];
  if (!F || !F.on || !F.trail || !F.trail.on) return;
  const R = SIG_FX[s.fx];
  if (!R || !R.trail) return;
  if (sigDropping(s)) { s.fxPX = s.x; s.fxPY = s.y; return; }   // no trail before the motor lights
  s.fxT = (s.fxT == null ? 0 : s.fxT) - dt;
  while (s.fxT <= 0) { R.trail(s, F.trail); s.fxT += F.trail.gap; s.fxPX = s.x; s.fxPY = s.y; }   // fxPX/fxPY: where the last puff was
}
// ---------- the Nova Bolt's afterimage (called from moveShots for shots with nvFx) ----------
// Emitted by elapsed time, not by render frame: sub-stepping keeps the wake continuous even
// when a fast bolt travels a long way between display frames.
function novaAfterTrail(s, dt) {
  s.nvEmit = (s.nvEmit == null ? 0 : s.nvEmit) - dt;
  while (s.nvEmit <= 0) { emitNovaAfterimage(s); s.nvEmit += 0.028; }
}
// dense, overlapping micro-bursts form a continuous wake behind the fast core
function emitNovaAfterimage(s) {
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const dx = s.vx / speed, dy = s.vy / speed;
  const px = -dy, py = dx;
  for (let i = 0; i < 4; i++) {
    const spread = rnd(-2.8, 2.8), back = rnd(1.5, 5.5);
    const colorRoll = Math.random();
    const color = colorRoll < 0.43 ? "#a070ff" : colorRoll < 0.88 ? "#62eaff" : "#ffffff";
    const drift = rnd(5, 12);
    novaAfterimages.push({
      x: wrapX(s.x - dx * back + px * spread),
      y: wrapY(s.y - dy * back + py * spread),
      vx: s.vx * 0.025 - dx * drift + px * rnd(-7, 7),
      vy: s.vy * 0.025 - dy * drift + py * rnd(-7, 7),
      life: rnd(0.24, 0.34), maxLife: 0.34,
      size: Math.random() < 0.14 ? 2 : 1, color
    });
  }
  if (novaAfterimages.length > 180) novaAfterimages.splice(0, novaAfterimages.length - 180);
}

// ---------- impacts (called from collide() wherever a signature shot hits) ----------
function sigBoom(s, x = s.x, y = s.y) {
  const F = SFX_CFG[s.fx], R = SIG_FX[s.fx];
  if (F && F.on && F.boom && F.boom.on && R && R.boom) { R.boom(s, x, y, F.boom); return; }
  if (s.burst) explode(x, y, s.burst, 6, 45);        // no effect for it: the plain impact flash
}

// REGISTRY: one entry per CFG.sigFx block: trail(s, T) and boom(s, x, y, B)
const SIG_FX = {
  // HOT ROUND (Comet): a plume of fire that spreads and cools to red, with embers and dark smoke; bursts in a thermite flash
  // with molten droplets thrown mostly forward
  hotRound: {
    trail(s, T) {
      const { dx, dy } = sigDir(s), px = -dy, py = dx;
      sigPath(s, T.step, (x, y) => {                           // the plume: fire that spreads as it cools
        const side = rnd(-1, 1);
        sigPart({ x: x - dx * 7 + px * side * 0.6, y: y - dy * 7 + py * side * 0.6, vx: s.vx * 0.06 + px * side * T.plume, vy: s.vy * 0.06 + py * side * T.plume,
          life: T.life * (1 - Math.abs(side) * 0.5), ramp: T.ramp, add: 1 });
      });
      for (let i = 0; i < T.embers; i++) {
        const side = rnd(-1, 1) * T.spread;
        sigPart({ x: s.x - dx * 8 + px * side, y: s.y - dy * 8 + py * side, vx: s.vx * 0.08 + px * side * 18 + rnd(-6, 6), vy: s.vy * 0.08 + py * side * 18 + rnd(-6, 6),
          life: rnd(T.life, T.life * 1.6), ramp: T.ramp, drag: T.drag, add: 1, crackle: 0.6 });
      }
      if (Math.random() < T.smoke) sigPart({ x: s.x - dx * 10, y: s.y - dy * 10, vx: rnd(-5, 5), vy: rnd(-5, 5), life: T.smokeLife, ramp: T.smokeRamp, size: 1, grow: 2, alpha: 0.5 });
    },
    boom(s, x, y, B) {
      const { a } = sigDir(s);
      sigShape("flash", x, y, B.flashSecs, { r: B.flashR, ramp: B.ramp });
      sigShape("ring", x, y, B.ringSecs, { r0: 2, r1: B.ringR, ramp: B.ringRamp, n: 18 });
      for (let i = 0; i < B.drops; i++) {
        const fwd = i < B.drops * B.forward, ang = fwd ? a + rnd(-B.cone, B.cone) : rnd(0, Math.PI * 2), v = rnd(B.speed * 0.5, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(B.life * 0.6, B.life),
          ramp: B.ramp, drag: B.drag, streak: 0.035, add: 1, top: 1 });
      }
      for (let i = 0; i < B.blobs; i++) {                       // a few fat cooling globs
        const ang = a + rnd(-B.cone, B.cone), v = rnd(10, 30);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: B.life * 1.2, ramp: B.ramp, drag: B.drag, size: 2, add: 1, top: 1 });
      }
    },
  },

  // OVERCHARGED RAIL (Wraith): leaves an ionised line along its path that crackles as it fades, ringed by shock hoops;
  // every hit throws a four-point glint and forks of lightning
  overRail: {
    trail(s, T) {
      const { dx, dy, a } = sigDir(s), px = -dy, py = dx;
      sigPath(s, T.step, (x, y) => {
        sigPart({ x: x - dx * 10, y: y - dy * 10, vx: 0, vy: 0, life: T.life, ramp: T.ramp, add: 1, crackle: T.crackle });
        s.fxRun = (s.fxRun || 0) + T.step;
        if (s.fxRun < T.hoop) return;
        s.fxRun -= T.hoop;                                     // a shock hoop, seen edge on, that opens as it fades
        for (let j = -T.hoopR; j <= T.hoopR; j++) {
          const bow = (1 - j * j / (T.hoopR * T.hoopR)) * 1.6;
          sigPart({ x: x - dx * (10 - bow) + px * j * 0.6, y: y - dy * (10 - bow) + py * j * 0.6, vx: px * j * 5, vy: py * j * 5, life: T.life * 0.9, ramp: T.ramp, add: 1 });
        }
      });
      if (Math.random() < T.forkChance) {                      // a little fork of static off the line
        const side = Math.random() < 0.5 ? -1 : 1;
        sigShape("bolt", s.x - dx * 6, s.y - dy * 6, 0.12, { a: a + Math.PI + side * rnd(0.6, 1.2), len: rnd(3, T.forkLen), ramp: T.ramp });
      }
    },
    boom(s, x, y, B) {
      const { a } = sigDir(s);
      sigShape("glint", x, y, B.glintSecs, { a, long: B.glintLong, short: B.glintShort, ramp: B.ramp });
      for (let i = 0; i < B.arcs; i++)
        sigShape("bolt", x, y, B.arcSecs, { a: rnd(0, Math.PI * 2), len: rnd(B.arcLen * 0.6, B.arcLen), ramp: B.ramp, top: 1 });
      for (let i = 0; i < B.sparks; i++) {
        const ang = a + rnd(-0.5, 0.5), v = rnd(40, 110);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(0.12, 0.25), ramp: B.ramp, drag: 5, streak: 0.02, add: 1, top: 1 });
      }
    },
  },

  // FLAK SHELL (Aegis): trails a thick column of smoke, lit at the motor, and sparks; detonates in a fireball, a shock ring
  // that shows the splash reach, radial shrapnel, and smoke that hangs for a moment
  flakShell: {
    trail(s, T) {
      const { dx, dy } = sigDir(s), px = -dy, py = dx;
      sigPath(s, T.step, (x, y) => {
        const side = rnd(-1, 1);
        sigPart({ x: x - dx * 11 + px * side, y: y - dy * 11 + py * side, vx: s.vx * 0.04 + px * side * 7, vy: s.vy * 0.04 + py * side * 7,
          life: rnd(T.smokeLife * 0.7, T.smokeLife), ramp: T.smoke, drag: 1.5, size: 1, grow: T.grow, alpha: T.alpha });
      });
      if (Math.random() < T.sparks) sigPart({ x: s.x - dx * 10, y: s.y - dy * 10, vx: -dx * 30 + rnd(-25, 25), vy: -dy * 30 + rnd(-25, 25),
        life: 0.22, ramp: T.sparkRamp, drag: 4, add: 1 });
    },
    boom(s, x, y, B) {
      const T = s.c || {}, R = T.splash || B.ringR;
      sigShape("fireball", x, y, B.fireSecs, { r: B.fireR, ramp: B.ramp });
      sigShape("ring", x, y, B.ringSecs, { r0: 3, r1: R, ramp: B.ringRamp, n: 32, thick: 1, top: 1 });
      const a0 = rnd(0, Math.PI * 2);
      for (let i = 0; i < B.shrapnel; i++) {
        const ang = a0 + i / B.shrapnel * Math.PI * 2 + rnd(-0.15, 0.15), v = rnd(B.speed * 0.65, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(B.life * 0.6, B.life), ramp: B.ramp, drag: B.drag, streak: 0.03, add: 1, top: 1 });
      }
      for (let i = 0; i < B.smoke; i++) {
        const ang = rnd(0, Math.PI * 2), d = rnd(0, R * 0.4), v = rnd(4, 14);
        sigPart({ x: wrapX(x + Math.cos(ang) * d), y: wrapY(y + Math.sin(ang) * d), vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
          life: rnd(B.smokeLife * 0.6, B.smokeLife), ramp: B.smokeRamp, drag: 1.5, size: 2, grow: 3, alpha: 0.55 });
      }
    },
  },

  // CORE DRILL (Starforge): cuts a gold screw thread behind it and spins grit off; breaks out in a spinning gold
  // pinwheel with rock chips and gem glints
  coreDrill: {
    trail(s, T) {
      const { dx, dy } = sigDir(s), px = -dy, py = dx;
      sigPath(s, T.step, (x, y) => {
        s.fxSpin = (s.fxSpin || 0) + T.step / T.wave * Math.PI * 2;
        const c = Math.cos(s.fxSpin), near = Math.sin(s.fxSpin) > 0;   // one thread, dimmer on its far side
        sigPart({ x: x - dx * 9 + px * c * T.amp, y: y - dy * 9 + py * c * T.amp, vx: px * c * T.speed * 0.4, vy: py * c * T.speed * 0.4,
          life: T.life, ramp: T.ramp, add: 1, alpha: near ? 1 : 0.4 });
        if (Math.random() < T.grit * 0.3) sigPart({ x: x - dx * 5, y: y - dy * 5, vx: px * c * T.speed * 3 - dx * 10, vy: py * c * T.speed * 3 - dy * 10,
          life: rnd(T.life * 0.8, T.life * 1.5), ramp: T.ramp, drag: 3, size: Math.random() < 0.3 ? 2 : 1, add: 1 });
      });
    },
    boom(s, x, y, B) {
      sigShape("flash", x, y, 0.08, { r: 1, ramp: B.ramp });
      sigShape("pinwheel", x, y, B.wheelSecs, { r: B.wheelR, arms: B.arms, spin: B.spin, rot: rnd(0, Math.PI * 2), ramp: B.ramp, top: 1 });
      for (let i = 0; i < B.chips; i++) {
        const ang = rnd(0, Math.PI * 2), v = rnd(B.speed * 0.4, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(B.life * 0.6, B.life), ramp: B.chipRamp, drag: 2, size: 2 });
      }
      for (let i = 0; i < B.glints; i++) {                     // gem glints (the drill's x2.5 gems)
        const ang = rnd(0, Math.PI * 2), v = rnd(15, 45);
        particles.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(0.5, 0.8), color: Math.random() < 0.5 ? "#ffffff" : "#ffcf5a", tw: rnd(0, 9) });
      }
    },
  },

  // HUNTER BOLT (Harbinger): leaves a chain of claw marks hanging on its path, so its turns can be read;
  // a hit rakes three claw slashes across the target
  hunterBolt: {
    trail(s, T) {
      const { dx, dy } = sigDir(s), px = -dy, py = dx;
      sigPath(s, T.step, (x, y) => {
        sigPart({ x: x - dx * 8, y: y - dy * 8, vx: 0, vy: 0, life: T.life, ramp: T.ramp, add: 1 });
        s.fxRun = (s.fxRun || 0) + T.step;
        if (s.fxRun < T.claw) return;
        s.fxRun -= T.claw;
        for (let j = -T.r; j <= T.r; j++) {                    // a claw mark: a crescent, open to the front
          const f = Math.abs(j) / T.r;
          sigPart({ x: x - dx * (9 - f * f * 4) + px * j, y: y - dy * (9 - f * f * 4) + py * j, vx: 0, vy: 0, life: T.clawLife * (1.1 - f * 0.4), ramp: T.ramp, add: 1 });
        }
      });
    },
    boom(s, x, y, B) {
      const { a } = sigDir(s);
      sigShape("claws", x, y, B.clawSecs, { a, r: B.clawR, ramp: B.ramp, top: 1 });
      sigShape("flash", x, y, B.flashSecs, { r: 2, ramp: B.ramp, delay: B.clawSecs * 0.35 });
      for (let i = 0; i < B.sparks; i++) {
        const ang = rnd(0, Math.PI * 2), v = rnd(B.speed * 0.4, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(B.life * 0.5, B.life), ramp: B.ramp, drag: B.drag, streak: 0.04, add: 1, top: 1, wait: B.clawSecs * 0.35 });
      }
    },
  },

  // SKYLARK (Sparrow): two aurora ribbons weave behind its wingtips; a hit spreads a pair of wings
  // of light, with feathers that drift off them
  skylark: {
    trail(s, T) {
      const x0 = s.fxPX == null ? s.x : s.fxPX, y0 = s.fxPY == null ? s.y : s.fxPY;
      const ddx = wdx(s.x - x0), ddy = wdy(s.y - y0), d = Math.hypot(ddx, ddy), { dx, dy } = sigDir(s), px = -dy, py = dx;
      const n = Math.min(40, Math.max(1, Math.round(d / T.step)));
      for (let k = 0; k < n; k++) {                            // evenly spaced along the path, so the ribbons have no gaps
        const f = k / n;
        s.fxSpin = (s.fxSpin || 0) + d / n / T.wave * Math.PI * 2;
        for (const m of [-1, 1]) {
          const c = Math.cos(s.fxSpin) * m;
          sigPart({ x: wrapX(x0 + ddx * f - dx * 3 + px * c * T.amp), y: wrapY(y0 + ddy * f - dy * 3 + py * c * T.amp),
            vx: px * c * T.drift, vy: py * c * T.drift, life: T.life, ramp: T.ramp, add: 1 });
        }
        if (Math.random() < T.veil) {                          // the aurora's veil: faint light hanging between the ribbons
          const w = rnd(-1, 1) * Math.cos(s.fxSpin) * T.amp;
          sigPart({ x: wrapX(x0 + ddx * f - dx * 3 + px * w), y: wrapY(y0 + ddy * f - dy * 3 + py * w), vx: 0, vy: 0, life: T.life * 0.7, ramp: T.ramp, alpha: 0.35, add: 1 });
        }
      }
      if (Math.random() < T.motes) sigPart({ x: wrapX(s.x - dx * 5), y: wrapY(s.y - dy * 5), vx: px * rnd(-14, 14), vy: py * rnd(-14, 14),
        life: T.life * 1.3, ramp: T.ramp, drag: 1, add: 1, crackle: 1 });
    },
    boom(s, x, y, B) {
      const { a } = sigDir(s);
      sigShape("flash", x, y, B.flashSecs, { r: 2, ramp: B.ramp });
      sigShape("ring", x, y, B.ringSecs, { r0: 2, r1: B.ringR, ramp: B.ringRamp, n: 20 });
      sigShape("wings", x, y, B.wingSecs, { a, r: B.wingR, ramp: B.ramp, top: 1 });
      for (let i = 0; i < B.feathers; i++) {                   // off both wings, swept back
        const ang = a + (i % 2 ? 1 : -1) * rnd(0.9, 2.3), v = rnd(B.speed * 0.4, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(B.life * 0.6, B.life), ramp: B.ramp, drag: B.drag, streak: 0.04, add: 1, top: 1 });
      }
    },
  },

  // NOVA BOLT (Prime, Pulse): light falls in for an instant, then the star pops: a white flash
  // and two rings (cyan inside violet), with sparks
  novaBolt: {
    boom(s, x, y, B) {
      sigShape("collapse", x, y, B.collapseSecs, { r: B.collapseR, ramp: B.ramp });
      sigShape("ring", x, y, B.ringSecs, { r0: 1, r1: B.ringR, ramp: B.ringRamp, n: 24, delay: B.collapseSecs, top: 1 });
      sigShape("ring", x, y, B.ringSecs * 1.3, { r0: 1, r1: B.ringR * 0.6, ramp: B.ramp, n: 16, delay: B.collapseSecs, top: 1 });
      sigShape("flash", x, y, B.flashSecs, { r: 2, ramp: B.ramp, delay: B.collapseSecs });
      for (let i = 0; i < B.sparks; i++) {
        const ang = rnd(0, Math.PI * 2), v = rnd(30, B.speed);
        sigPart({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, life: rnd(0.25, 0.5), ramp: B.ringRamp, drag: 3, add: 1, top: 1, wait: B.collapseSecs });
      }
    },
  },
};

// ---------- update ----------
function updateSigFx(dt) {
  for (let i = novaAfterimages.length - 1; i >= 0; i--) {
    const q = novaAfterimages[i];
    q.x = wrapX(q.x + q.vx * dt);
    q.y = wrapY(q.y + q.vy * dt);
    q.life -= dt;
    if (q.life <= 0) novaAfterimages.splice(i, 1);
  }
  for (const q of sigParts) {
    if (q.wait > 0) { q.wait -= dt; continue; }
    if (q.drag) { const k = Math.max(0, 1 - q.drag * dt); q.vx *= k; q.vy *= k; }
    q.x = wrapX(q.x + q.vx * dt); q.y = wrapY(q.y + q.vy * dt); q.life -= dt;
  }
  sigParts = sigParts.filter(q => q.life > 0);
  for (const f of sigShapes) f.t += dt;
  sigShapes = sigShapes.filter(f => f.t < (f.delay || 0) + f.life);
}

// ---------- drawing (game/draw.js calls drawSigFx(0) under the shots and drawSigFx(1) over the particles) ----------
function sigRamp(ramp, f) { return ramp[Math.min(ramp.length - 1, Math.floor(clamp(f, 0, 0.999) * ramp.length))]; }
function sigPx(x, y, col, size = 1) {
  const h = size >> 1;
  ctx.fillStyle = col; ctx.fillRect(Math.round(wrapX(x)) - h, Math.round(wrapY(y)) - h + TOP, size, size);
}
const SIG_SHAPES = {
  // three claw slashes raked across the hit, one after another, thick in the middle and thin at the ends
  claws(f, k) {
    const ca = Math.cos(f.a), sa = Math.sin(f.a), R = f.r;
    ctx.globalAlpha = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
    for (let i = -1; i <= 1; i++) {
      const cut = Math.min(1, Math.max(0, k * 4 - (i + 1) * 0.35)), L = R * (i ? 0.8 : 1);
      for (let d = -L; d <= -L + 2 * L * cut; d++) {
        const u = i * 5 + d * 0.35 - d * d / R * 0.25, e = Math.abs(d) / L;     // slanted and bowed forward
        sigPx(f.x + ca * u - sa * d, f.y + sa * u + ca * d, sigRamp(f.ramp, e * 0.5 + k * 0.6), e < 0.55 ? 2 : 1);
      }
    }
  },
  // a pair of wings opening from the hit: each is five feathers, longest at the front, that sweep back as they fade
  wings(f, k) {
    const open = Math.min(1, k * 3), ca = Math.cos(f.a), sa = Math.sin(f.a);
    ctx.globalAlpha = 1 - k * k * k;
    for (const m of [-1, 1]) for (let i = 0; i < 5; i++) {
      const b = 1.15 + i * 0.3 + k * 0.5, L = f.r * open * (1 - i * 0.15), cb = Math.cos(b), sb = Math.sin(b) * m;
      for (let d = 2 + k * 5; d <= L; d++) {
        const u = d * cb - d * d / f.r * 0.25, v = d * sb;     // the feathers curve back toward their tips
        sigPx(f.x + ca * u - sa * v, f.y + sa * u + ca * v, sigRamp(f.ramp, d / (f.r + 1) * 0.6 + k * 0.45));
      }
    }
  },
  flash(f, k, t) {                                       // a bright square that shrinks and cools
    const r = Math.max(0, Math.round(f.r * (1 - k)));
    ctx.globalAlpha = 1 - k * 0.5; ctx.fillStyle = sigRamp(f.ramp, k);
    ctx.fillRect(Math.round(f.x) - r, Math.round(f.y) - r + TOP, 2 * r + 1, 2 * r + 1);
    if (r >= 2) ctx.fillRect(Math.round(f.x) - r - 1, Math.round(f.y) + TOP, 2 * r + 3, 1), ctx.fillRect(Math.round(f.x), Math.round(f.y) - r - 1 + TOP, 1, 2 * r + 3);
  },
  ring(f, k, t) {                                        // an expanding ring of pixels, fast then easing out
    const e = 1 - (1 - k) * (1 - k), r = f.r0 + (f.r1 - f.r0) * e;
    ctx.globalAlpha = 1 - k; pixRing(f.x, f.y, r, sigRamp(f.ramp, k), Math.max(8, Math.round(f.n * r / Math.max(1, f.r1))));
    if (f.thick && k < 0.6) { ctx.globalAlpha = (1 - k) * 0.45; pixRing(f.x, f.y, Math.max(1, r - 1.5), sigRamp(f.ramp, k + 0.3), Math.max(8, Math.round(f.n * r / f.r1))); }
  },
  glint(f, k, t) {                                       // a four-point star: long along the shot, short across
    const ca = Math.cos(f.a), sa = Math.sin(f.a), L = f.long * (1 - k * 0.6), S2 = f.short * (1 - k);
    ctx.globalAlpha = 1 - k;
    for (let d = -L; d <= L; d++) sigPx(f.x + ca * d, f.y + sa * d, sigRamp(f.ramp, Math.abs(d) / (L + 1) * 0.8 + k * 0.4));
    for (let d = -S2; d <= S2; d++) sigPx(f.x - sa * d, f.y + ca * d, sigRamp(f.ramp, Math.abs(d) / (S2 + 1) * 0.8 + k * 0.4));
    sigPx(f.x, f.y, "#ffffff", 2);
  },
  bolt(f, k, t) {                                        // a jagged lightning fork, redrawn each frame so it flickers
    if (Math.random() < 0.25) return;
    let x = f.x, y = f.y;
    const n = Math.max(2, Math.round(f.len / 2));
    ctx.globalAlpha = 1 - k * 0.7;
    for (let i = 0; i < n; i++) {
      const a = f.a + rnd(-0.9, 0.9);
      x += Math.cos(a) * 2; y += Math.sin(a) * 2;
      sigPx(x, y, sigRamp(f.ramp, i / n * 0.7 + k * 0.3));
    }
  },
  fireball(f, k, t) {                                    // a dithered ball that swells then burns down, white to red
    const r = f.r * (k < 0.3 ? 0.4 + k / 0.3 * 0.6 : 1 - (k - 0.3) / 0.7 * 0.5), R = Math.ceil(r);
    ctx.globalAlpha = 1 - k * 0.6;
    for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) {
      const d = Math.hypot(ox, oy) / Math.max(0.5, r);
      if (d > 1) continue;
      if (d > 0.7 && ((ox + oy + Math.floor(t * 30)) & 1)) continue;   // ragged edge
      ctx.fillStyle = sigRamp(f.ramp, d * 0.6 + k * 0.6);
      ctx.fillRect(Math.round(f.x) + ox, Math.round(f.y) + oy + TOP, 1, 1);
    }
  },
  pinwheel(f, k, t) {                                    // curved arms spinning out from the bore point
    const r = 2 + (f.r - 2) * (1 - (1 - k) * (1 - k)), rot = f.rot + f.spin * t;
    ctx.globalAlpha = 1 - k;
    for (let a = 0; a < f.arms; a++) {
      const b = rot + a / f.arms * Math.PI * 2;
      for (let d = 1; d <= r; d++) {
        const c = b + d / r * 1.1;                       // the arm bends back as it reaches out
        sigPx(f.x + Math.cos(c) * d, f.y + Math.sin(c) * d, sigRamp(f.ramp, d / (r + 1) * 0.7 + k * 0.3));
      }
    }
    sigPx(f.x, f.y, "#ffffff");
  },
  collapse(f, k, t) {                                    // a ring of light pulled in to the impact point
    const r = Math.max(1, f.r * (1 - k * k));
    ctx.globalAlpha = 0.5 + k * 0.5; pixRing(f.x, f.y, r, sigRamp(f.ramp, 1 - k), 14, 1, t * 20);
  },
};
function drawSigFx(top) {
  if (!sigParts.length && !sigShapes.length) return;
  ctx.save();
  for (const q of sigParts) {
    if (!!q.top !== !!top || q.wait > 0) continue;
    const k = 1 - q.life / q.max, col = sigRamp(q.ramp, k);
    ctx.globalCompositeOperation = q.add ? "lighter" : "source-over";
    ctx.globalAlpha = (q.alpha || 1) * (q.crackle ? (Math.random() < q.crackle * k ? 0 : 1 - k * 0.6) : Math.min(1, 1.6 - k * 1.2));
    const size = Math.max(1, Math.round(q.size + (q.grow || 0) * k));
    if (q.streak) {                                     // a short line back along its motion
      const n = Math.min(4, Math.round(Math.hypot(q.vx, q.vy) * q.streak));
      for (let i = 1; i <= n; i++) sigPx(q.x - q.vx * q.streak * i / n, q.y - q.vy * q.streak * i / n, sigRamp(q.ramp, Math.min(1, k + 0.25)));
    }
    sigPx(q.x + (q.crackle && Math.random() < 0.15 ? rnd(-1, 1) : 0), q.y + (q.crackle && Math.random() < 0.15 ? rnd(-1, 1) : 0), col, size);
  }
  ctx.globalCompositeOperation = "lighter";
  if (top) for (const f of sigShapes) {               // shapes all go over the shots and particles
    const t = f.t - (f.delay || 0);
    if (t < 0) continue;
    const draw = SIG_SHAPES[f.kind];
    if (draw) draw(f, t / f.life, t);
  }
  ctx.restore();
}
