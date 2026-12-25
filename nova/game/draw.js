// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: purple; icon-glyph: sf:wand.and.stars;
"use strict";
/* NOVA: drawing
   Everything drawn on the game canvas, and the Home Screen icon. */

// ---------- drawing ----------
// REGISTRY: projectile draw styles, picked by CFG.looks[look].style
const SHOT_STYLES = {
  bolt(s, x, y, L, p) {
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = colorOf(L.trail || L.head, p); ctx.fillRect(Math.round(x - s.vx * 0.008), Math.round(y - s.vy * 0.008), 1, 2);
  },
  dot(s, x, y, L, p) { ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 2, 2); },
  plasma(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len;
    ctx.fillStyle = colorOf(L.mid, p); ctx.fillRect(Math.round(x - dx * 3), Math.round(y - dy * 3), 2, 2);
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 2, 2);
    ctx.fillStyle = colorOf(L.tail, p); ctx.fillRect(Math.round(x - dx * 5), Math.round(y - dy * 5), 1, 1);
  },
  // a head with a straight line behind it (L.len px long, L.w px thick head), optional soft glow
  streak(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, w = L.w || 1;
    if (L.glow) { ctx.globalAlpha = 0.35; ctx.fillStyle = colorOf(L.glow, p); ctx.fillRect(x - 1, y - 1, w + 2, w + 2); ctx.globalAlpha = 1; }
    ctx.fillStyle = colorOf(L.trail || L.head, p);
    for (let k = 1; k <= (L.len || 4); k++) ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), w, w);
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, w, w);
  },
  // a fat 3x3 round with a hot core and a short ember tail
  slug(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len;
    ctx.fillStyle = colorOf(L.trail, p); ctx.fillRect(Math.round(x - dx * 4), Math.round(y - dy * 4), 1, 1);
    ctx.fillStyle = colorOf(L.mid, p); ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 1, 1);
  },
  
  // NOVA BOLT: compact energy star. Its persistent afterimage is emitted by moveShots().
  nova(s, x, y, L, p) {
    if (!s.nvFx) {
      const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, pulse = Math.floor(time * 20) % 2;
      ctx.fillStyle = colorOf(L.trail, p);
      for (let k = 3; k <= 7; k++) { ctx.globalAlpha = 1 - (k - 3) / 5; ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), 1, 1); }
      ctx.globalAlpha = pulse ? 0.45 : 0.3; ctx.fillStyle = colorOf(L.glow, p);
      ctx.fillRect(x - 2, y - 1, 5, 3); ctx.fillRect(x - 1, y - 2, 3, 5);
      ctx.globalAlpha = 1; ctx.fillStyle = colorOf(L.mid, p); ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = colorOf(L.core, p); ctx.fillRect(x, y, 1, 1);
      const a = time * 16 + (s.l0 || 0) * 40;
      ctx.fillStyle = colorOf(L.glow, p);
      for (let k = 0; k < 2; k++) ctx.fillRect(Math.round(x + Math.cos(a + k * Math.PI) * 3), Math.round(y + Math.sin(a + k * Math.PI) * 3), 1, 1);
      return;
    }
    drawNovaStar(s, x, y, L, p);
  },

  // SKYLARK (Sparrow): a small bird of light: a white body, swept wings that beat, a soft glow
  bird(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, px = -dy, py = dx;
    const beat = Math.sin(time * 26 + (s.l0 || 0) * 40), sweep = 0.75 + beat * 0.45;   // sweep: how far back the tips trail
    const dot = (f, w, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x + dx * f + px * w), Math.round(y + dy * f + py * w), 1, 1); };
    ctx.globalAlpha = 0.22; ctx.fillStyle = colorOf(L.glow, p); ctx.fillRect(x - 3, y - 2, 7, 5); ctx.fillRect(x - 2, y - 3, 5, 7); ctx.globalAlpha = 1;
    const wing = colorOf(L.wing, p), tip = colorOf(L.tip, p), head = colorOf(L.head, p);
    for (const d of [-1, 1]) for (let w = 5; w >= 1; w--) { dot(-w * sweep, d * w, w > 2 ? tip : wing); if (w < 3) dot(-w * sweep - 1, d * w, tip); if (w === 1) dot(-2, d, tip); }
    for (let k = -3; k <= 2; k++) dot(k, 0, k < -1 ? wing : head);
  },
  // MISSILE (b97): the look's pixel art turned to its heading, on a flame. Its motor lights once it is
  // clear of the wing (sigFx launch.drop), with a longer flame at first.
  missile(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, px = -dy, py = dx, art = MISSILE_ART[s.look].art, h = art[0].length;
    const cx = s.x - dx * (h / 2 - 2), cy = s.y - dy * (h / 2 - 2) + TOP;   // the shot's own spot is just behind the nose
    const F = L.flame;
    if (F && !sigDropping(s)) {
      const t = s.l0 - s.life, kick = t >= 0 && t < 0.25 ? 1 + (0.25 - t) * 3.5 : 1;
      const n = Math.round(L.flameLen * kick * (0.8 + Math.random() * 0.35)), bx = cx - dx * (h / 2 - 0.5), by = cy - dy * (h / 2 - 0.5);
      ctx.globalAlpha = 0.3; ctx.fillStyle = L.glow; ctx.fillRect(Math.round(bx) - 2, Math.round(by) - 2, 5, 5);
      for (let k = n; k >= 0; k--) {
        const f = k / (n + 1), w = f < 0.55 ? L.flameW : 0;
        ctx.globalAlpha = 1 - f * 0.55;
        for (let j = -w; j <= w; j++) {
          ctx.fillStyle = F[Math.min(F.length - 1, Math.floor((f + Math.abs(j) * 0.3) * F.length))];
          ctx.fillRect(Math.round(bx - dx * k + px * j), Math.round(by - dy * k + py * j), 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }
    const img = missileSprite(s.look, Math.atan2(dx, -dy), art.length > 1 ? Math.floor(time * (L.fps || 12)) % art.length : 0);
    ctx.drawImage(img, Math.round(cx - img.width / 2), Math.round(cy - img.height / 2));
  },
  // PULSE ORB: a hollow pink ring that throbs, white core
  ring(s, x, y, L, p) {
    const r = 2 + (Math.floor(time * 24) % 2);
    ctx.globalAlpha = 0.3; ctx.fillStyle = colorOf(L.glow, p); ctx.fillRect(x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 3); ctx.globalAlpha = 1;
    ctx.fillStyle = colorOf(L.ring, p);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + time * 6; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); }
    ctx.fillStyle = colorOf(L.core, p); ctx.fillRect(x, y, 1, 1);
  },
  // a flickering gold cutting beam: 2px head, a wobbling 2px wide tail
  ore(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, f = Math.floor(time * 30 + s.x) % 2;
    ctx.fillStyle = colorOf(L.trail, p);
    for (let k = 2; k <= 5; k++) ctx.fillRect(Math.round(x - dx * k + (k % 2 ? f : -f) * dy), Math.round(y - dy * k - (k % 2 ? f : -f) * dx), 1, 1);
    ctx.fillStyle = colorOf(L.mid, p); ctx.fillRect(Math.round(x - dx), Math.round(y - dy), 2, 2);
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 2, 2);
  },
};
// ---------- b47 NOVA BOLT: a tiny neutron star (tuning: CFG.novaFx) ----------
// Drawn in layers, each with its own switch: jets + helix behind, the spinning 3x3 core on top,
// and a lens that redraws the stars and particles near a bolt where they'd appear bent around it
// (no pixel capture: only the few points inside lens.radius are moved).
const NFX = CFG.novaFx || {};
const NV_CYAN = "#62eaff", NV_VIOLET = "#a070ff", NV_DEEP = "#6a4cff";
let novaLenses = [];                                // this frame's Nova Bolts (set in draw())
function novaFlaring(s) {                           // a magnetic flare: a short burst every so often, per bolt
  const C = NFX.core;
  if (!C || !C.on) return false;
  const ph = s.nvPhase || 0, t = time * C.flareRate + ph * 0.37;
  const cycle = Math.floor(t), f = t - cycle;
  return Math.sin(cycle * 12.9898 + ph * 78.233) > 0.2 && f < C.flareFrac * 2;   // skip some cycles so it isn't a metronome
}
function drawNovaStar(s, x, y, L, p) {
  const sp = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / sp, dy = s.vy / sp, px = -dy, py = dx;
  const ph = s.nvPhase || 0, flare = novaFlaring(s);
  const core = colorOf(L.core, p), mid = colorOf(L.mid, p), glow = colorOf(L.glow, p), deep = colorOf(L.trail, p);
  const dot = (ax, ay, col, a) => { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(Math.round(ax), Math.round(ay), 1, 1); };
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  const J = NFX.jets;
  if (J && J.on) {                                  // bipolar jets: a long rear jet, a short bright forward spit
    const beat = 0.5 + 0.5 * Math.sin(time * J.pulse + ph);
    const rear = Math.round(J.rear * (0.8 + 0.25 * beat) * (flare ? 1.2 : 1));
    for (let k = 2; k <= rear; k++) {
      const f = k / rear, w = Math.random() < J.jitter * f ? (Math.random() < 0.5 ? -1 : 1) : 0;   // ragged toward the tip
      const col = k === 2 ? mid : k === 3 ? core : f < 0.55 ? mid : f < 0.8 ? glow : deep;
      dot(x - dx * k + px * w, y - dy * k + py * w, col, J.alpha * (1 - f * 0.8) * (0.7 + 0.3 * beat));
      if (k <= 4 && Math.random() < 0.5) dot(x - dx * k - px * w, y - dy * k - py * w, glow, J.alpha * 0.35);   // a little width near the root
    }
    const front = Math.round(J.front * (0.7 + 0.4 * (1 - beat)) * (flare ? 1.3 : 1));
    for (let k = 2; k <= front; k++) {
      const f = k / front, w = Math.random() < J.jitter * 0.6 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      dot(x + dx * k + px * w, y + dy * k + py * w, flare && k === 2 ? core : k === front ? glow : mid, J.alpha * (1 - f * 0.5));
    }
  }

  const H = NFX.helix;
  if (H && H.on) {                                  // two strands winding around the travel axis: near side bright, far side dim violet
    for (let k = 2; k <= H.len; k++) {
      const taper = 1 - (k - 2) / (H.len + 2);
      for (let st = 0; st < 2; st++) {
        const a = k * H.twist - time * H.spin + ph + st * Math.PI, near = Math.cos(a);
        const off = Math.sin(a) * H.amp * (0.6 + 0.4 * taper);
        dot(x - dx * k + px * off, y - dy * k + py * off, near > 0.3 ? (near > 0.85 ? core : mid) : glow,
            H.alpha * taper * (near > 0 ? 0.55 + 0.45 * near : 0.25));
      }
    }
  }

  const C = NFX.core;                               // the 3x3 core: a white center, four pixels chasing round it
  if (C && C.on) {
    const a = time * C.spin + ph, q = Math.floor(a / (Math.PI / 2));
    const O = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    ctx.globalAlpha = flare ? 0.55 : 0.4; ctx.fillStyle = flare ? glow : mid; ctx.fillRect(x - 1, y - 1, 3, 3);   // faint fill so it reads as one body
    for (let i = 0; i < 4; i++) {
      const b = 0.5 + 0.5 * Math.cos(a - i * Math.PI / 2);
      const col = flare ? (b > 0.8 ? core : glow) : (i + q) % 2 ? glow : mid;
      dot(x + O[i][0], y + O[i][1], b > 0.92 && !flare ? core : col, 0.5 + 0.5 * b);
    }
    const da = a + Math.PI / 4, dg = Math.round(Math.cos(da)) || 1, dh = Math.round(Math.sin(da)) || 1;   // the "B" diagonals, turning
    dot(x + dg, y + dh, flare ? core : glow, flare ? 0.7 : 0.45);
    dot(x - dg, y - dh, glow, flare ? 0.6 : 0.3);
    dot(x, y, core, 1);
    if (flare) dot(x, y, core, 1);                  // doubled under "lighter": white-hot
  } else {
    ctx.globalAlpha = 1; ctx.fillStyle = mid; ctx.fillRect(x - 1, y - 1, 3, 3); dot(x, y, core, 1);
  }

  const Ls = NFX.lens;
  if (Ls && Ls.on) {                                // the lens itself: a faint ring and arcs of bent light sliding round it
    if (Ls.halo > 0) {
      ctx.globalAlpha = Ls.halo * (flare ? 1.6 : 1); ctx.fillStyle = NV_DEEP;
      for (let i = 0; i < 20; i++) {
        const t = i / 20 * Math.PI * 2 + time * 2 + ph;
        if ((i + Math.floor(time * 20)) % 3 === 0) continue;
        const r = novaRingR(s, t);
        ctx.fillRect(Math.round(x + Math.cos(t) * r), Math.round(y + Math.sin(t) * r), 1, 1);
      }
    }
    if (Ls.glints > 0) for (let g = 0; g < 2; g++) {
      const t0 = time * (g ? -5 : 4) + ph * (g + 1);
      for (let k = -1; k <= 1; k++) {
        const t = t0 + k * 0.32, r = novaRingR(s, t) + 1;
        dot(x + Math.cos(t) * r, y + Math.sin(t) * r, k ? NV_CYAN : "#ffffff", Ls.glints * (k ? 0.5 : 1) * (0.6 + 0.4 * Math.sin(time * 9 + g * 3)));
      }
    }
  }
  ctx.restore();
}
// the Einstein ring radius of a bolt toward angle t: wobbles a little (asymmetric) and swells in a flare
function novaRingR(s, t) {
  const Ls = NFX.lens, ph = s.nvPhase || 0;
  return Ls.ring * (1 + Ls.asym * Math.sin(2 * t + time * Ls.asymRate + ph) * (0.6 + 0.4 * Math.sin(time * 1.7 + ph))) * (novaFlaring(s) ? 1.25 : 1);
}
// where a point (field coords) appears through the nearest lens. str scales the bend (1 = stars).
// Point-lens images: the main one pushed out to r' = (r + sqrt(r^2 + 4E^2)) / 2, a faint one on the far
// side at (sqrt(r^2 + 4E^2) - r) / 2, both eased off to nothing at lens.radius.
const NV_IMG = { x: 0, y: 0, mx: 0, my: 0, ma: 0, tx: 0, ty: 0, arc: 0 };
function novaLensAt(x, y, str) {
  const Ls = NFX.lens, R = Ls.radius;
  let best = null, bx = 0, by = 0, br = R;
  for (const s of novaLenses) {
    const ex = wdx(x - s.x), ey = wdy(y - s.y);
    if (ex > R || ex < -R || ey > R || ey < -R) continue;
    const r = Math.hypot(ex, ey);
    if (r < br) { br = r; best = s; bx = ex; by = ey; }
  }
  if (!best) return null;
  const r = Math.max(0.01, br), ux = bx / r, uy = by / r, t = Math.atan2(uy, ux);
  const E = novaRingR(best, t) * str, root = Math.sqrt(r * r + 4 * E * E);
  const f = 1 - r / R, ease = f * f * (3 - 2 * f);
  const rOut = r + ((r + root) / 2 - r) * ease, rIn = (root - r) / 2;
  NV_IMG.x = best.x + ux * rOut; NV_IMG.y = best.y + uy * rOut;
  NV_IMG.mx = best.x - ux * rIn; NV_IMG.my = best.y - uy * rIn;
  NV_IMG.ma = Ls.minor * ease * Math.min(1, E / r);
  NV_IMG.tx = -uy; NV_IMG.ty = ux;                 // tangent: the smear runs round the ring
  NV_IMG.arc = Math.min(Ls.arc, Math.round((rOut / r - 1) * ease * 2));
  return NV_IMG;
}
// a 1px star or particle drawn through the lens (main image + its tangential smear + the faint far image)
function drawLensed(x, y, col, str, alpha = 1) {
  const I = novaLensAt(x, y, str);
  ctx.fillStyle = col;
  if (!I) { ctx.globalAlpha = alpha; ctx.fillRect(Math.round(x), Math.round(y) + TOP, 1, 1); ctx.globalAlpha = 1; return; }
  ctx.globalAlpha = alpha;
  ctx.fillRect(Math.round(wrapX(I.x)), Math.round(wrapY(I.y)) + TOP, 1, 1);
  for (let k = 1; k <= I.arc; k++) {
    ctx.globalAlpha = alpha * (1 - k / (I.arc + 1)) * 0.8;
    ctx.fillRect(Math.round(wrapX(I.x + I.tx * k)), Math.round(wrapY(I.y + I.ty * k)) + TOP, 1, 1);
    ctx.fillRect(Math.round(wrapX(I.x - I.tx * k)), Math.round(wrapY(I.y - I.ty * k)) + TOP, 1, 1);
  }
  if (I.ma > 0.04) { ctx.globalAlpha = alpha * I.ma; ctx.fillRect(Math.round(wrapX(I.mx)), Math.round(wrapY(I.my)) + TOP, 1, 1); }
  ctx.globalAlpha = 1;
}
function drawNovaAfterimages() {
  if (!novaAfterimages.length) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const lensTrail = novaLenses.length && NFX.lens.trail > 0;
  for (const q of novaAfterimages) {
    const fade = Math.max(0, q.life / q.maxLife);
    ctx.globalAlpha = fade * 0.78;
    ctx.fillStyle = q.color;
    const h = q.size >> 1, I = lensTrail ? novaLensAt(q.x, q.y, NFX.lens.trail) : null;   // b47: bent a little near a bolt
    ctx.fillRect(Math.round(I ? wrapX(I.x) : q.x) - h, Math.round(I ? wrapY(I.y) : q.y) - h + TOP, q.size, q.size);
  }
  ctx.restore();
}
// a missile look's art (MISSILE_ART in data/sprites.js, nose up) turned to angle a (0 = up), one of 32 headings, drawn once and kept
const missileCache = new Map();
function missileSprite(look, a, frame) {
  const N = 32, k = ((Math.round(a / (Math.PI * 2) * N) % N) + N) % N, key = look + ":" + k + ":" + frame;
  let c = missileCache.get(key);
  if (c) return c;
  const M = MISSILE_ART[look], rows = M.art[frame], h = rows.length, w = rows[0].length, n = Math.ceil(Math.hypot(w, h)) | 1, half = (n - 1) / 2;
  const th = k / N * Math.PI * 2, cos = Math.cos(th), sin = Math.sin(th);
  c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d");
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ox = x - half, oy = y - half;                     // which art pixel lands here
    const col = M.cols[(rows[Math.round(-ox * sin + oy * cos + (h - 1) / 2)] || "")[Math.round(ox * cos + oy * sin + (w - 1) / 2)]];
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }
  missileCache.set(key, c);
  return c;
}
function drawShot(s, p) {
  const L = LOOKS[s.look] || LOOKS.bolt, draw = SHOT_STYLES[L.style] || SHOT_STYLES.dot;
  draw(s, Math.round(s.x), Math.round(s.y) + TOP, L, p);
}
// the fast meteor: a tapering hot trail; an ore-rich one glows blue and sparks over its surface
function drawComet(c, p) {
  const n = c.trail.length, sp = Math.hypot(c.vx, c.vy) || 1, nx = -c.vy / sp, ny = c.vx / sp;
  const hot = c.ore ? COMET_BLUE : ["#ffffff", "#ffffff", p.rockHi, p.rockHi, p.rock];
  for (let i = n - 1; i >= 0; i--) {
    const [tx, ty] = c.trail[i], f = i / n;                   // 0 at the head, 1 at the tail
    const w = c.ore ? (f < 0.3 ? 2 : f < 0.65 ? 1 : 0) : (f < 0.35 ? 1 : 0);
    ctx.globalAlpha = c.ore ? 1 - f * 0.75 : 1 - f * 0.85;
    ctx.fillStyle = hot[Math.min(hot.length - 1, Math.floor(f * hot.length))];
    for (let k = -w; k <= w; k++) ctx.fillRect(Math.round(tx + nx * k * 0.8), Math.round(ty + ny * k * 0.8) + TOP, 1, 1);
    if (c.ore && i % 3 === 1 && Math.floor(time * 30 + i) % 2) {   // glints flickering in the glow
      ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(tx + nx * rnd(-3, 3)), Math.round(ty + ny * rnd(-3, 3)) + TOP, 1, 1);
    }
  }
  const x = Math.round(c.x), y = Math.round(c.y) + TOP;
  if (c.ore) {                                                   // a soft blue halo
    ctx.globalAlpha = 0.18 + 0.08 * Math.sin(time * 18); ctx.fillStyle = "#3fa8ff";
    ctx.fillRect(x - 6, y - 4, 13, 9); ctx.fillRect(x - 4, y - 6, 9, 13);
    ctx.globalAlpha = 0.3; ctx.fillStyle = "#7fe0ff"; ctx.fillRect(x - 4, y - 3, 9, 7); ctx.fillRect(x - 3, y - 4, 7, 9);
  }
  ctx.globalAlpha = 1;
  const img = rockSprite(8, c.seed, Math.floor(c.spin), p);
  ctx.drawImage(img, Math.round(c.x - img.width / 2), Math.round(c.y - img.height / 2) + TOP);
  if (c.ore) for (let k = 0; k < 3; k++) {                       // blue sparks crawling over its surface
    if (Math.random() < 0.35) continue;
    const a = rnd(0, Math.PI * 2), r = rnd(0, 3.5);
    ctx.fillStyle = COMET_BLUE[(Math.random() * 3) | 0]; ctx.fillRect(Math.round(c.x + Math.cos(a) * r), Math.round(c.y + Math.sin(a) * r) + TOP, 1, 1);
  }
}
// the background stars and the meteors of one sector, shifted by (ox, oy) and clipped to the field
function drawLayer(starList, rockList, p, ox, oy) {
  const moved = ox || oy;
  if (moved) {
    if (ox >= FW || ox <= -FW || oy >= PH || oy <= -PH) return;
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy + TOP, FW, PH); ctx.clip(); ctx.translate(ox, oy);
  }
  const starCol = p.star || STAR_COLOR, lens = !moved && novaLenses.length;   // b47: stars near a Nova Bolt bend round it
  for (const s of starList) {
    const on = Math.sin(time * 2 + s.tw) > -0.6;
    if (!on) continue;
    if (lens) { drawLensed(s.x, s.y, s.b ? "#ffffff" : starCol, 1); continue; }
    ctx.fillStyle = s.b ? "#ffffff" : starCol;
    ctx.fillRect(s.x, s.y + TOP, 1, 1);
  }
  if (!moved) drawEventWarp("stars");               // b55: a black hole bends the sky behind it (game/events.js)
  for (const r of rockList) (r.size === SMALL ? drawAt : drawWrapped)(rockSprite(ROCK_SIZES[r.size], r.seed, Math.floor(r.spin), r.flash > 0 && !r.iron ? flashPal(p) : r.iron && r.flash <= 0 ? ironPal(p) : p), r.x, r.y);
  if (!moved) drawEventWarp("rocks");
  if (moved) ctx.restore();
}
function panel(x, y, w, h) { ctx.fillStyle = "rgba(0,0,0,0.75)"; ctx.fillRect(x, y, w, h); }


function drawHUD(p) {
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, CELL);
  const inGame = state === "play" || state === "dying";
  ctx.fillStyle = p.hud;
  if (inGame) { ctx.fillRect(2, 1, 2, 5); ctx.fillRect(5, 1, 2, 5); }      // pause button
  text(String(score).padStart(6, "0"), 11, 1, p.hud);
  text("HI " + String(hi).padStart(6, "0"), FW / 2, 1, "#ffffff", 1, "center");
  if (state !== "title") {
    const spare = Math.max(0, lives - 1);
    for (let i = 0; i < Math.min(spare, 5); i++) ctx.drawImage(sprite("mini", p, false), FW - 24 - i * 7, 2);
  }
  // speaker / mute button (top right)
  ctx.save(); ctx.translate(FW - W, 0);
  ctx.fillStyle = muted ? "#777777" : "#ffffff";
  ctx.fillRect(231, 3, 2, 3); ctx.fillRect(233, 2, 1, 5); ctx.fillRect(234, 1, 1, 7);
  if (muted) { ctx.fillRect(236, 2, 1, 1); ctx.fillRect(237, 3, 1, 1); ctx.fillRect(238, 4, 1, 1); ctx.fillRect(237, 5, 1, 1); ctx.fillRect(236, 6, 1, 1); ctx.fillRect(238, 2, 1, 1); ctx.fillRect(238, 6, 1, 1); }
  else { ctx.fillRect(236, 3, 1, 3); ctx.fillRect(238, 2, 1, 5); }
  ctx.restore();
  // second row, under the HUD: raiders left
  if (inGame) {
    const by = TOP + 3;
    if (raidersLeft > 0) text("ALIENS " + raidersLeft, 3, by - 1, "#888888");
    const gt = (gemPurse > 0 ? "GEMS " + gemPurse + (haulMult() > 1 ? " " + haulText() : "") : "") + (pursePart.length ? (gemPurse > 0 ? " " : "") + "PARTS " + pursePart.length : "");
    if (gt) text(gt, raidersLeft > 0 ? 7 + ("ALIENS " + raidersLeft).length * 4 : 3, by - 1, p.gem);   // spend them at Supply Depots
    if (!paths && !slide) {                          // the sector you are in and its score multiplier
      const t = (area.short || area.name) + " " + mulText(sector.score);
      text(t, FW / 2, by - 1, area.col, 1, "center");
      for (let k = 0; k < areaHeat.length; k++) drawHeatPip(Math.round(FW / 2 + t.length * 2) + 2 + k * 5, by - 1, areaHeat[k]);
    }
  }
}

// ---------- the engine exhaust (b77) ----------
// Nozzles come from the sprite: the lowest "E" pixel in each column (data/sprites.js), cached per hull.
// Each is {x: across, y: back} from the sprite's center, in sprite pixels.
const exhaustMountCache = new Map();
function exhaustMounts(hid) {
  const hull = SHIPS.find(h => h.id === hid) || hullNow() || {};
  let m = exhaustMountCache.get(hull.id);
  if (m) return m;
  const def = SPR[hull.sprite] || SPR.ship_arrow, n = def.rows.length, half = (n - 1) / 2;
  m = [];
  for (let c = 0; c < n; c++) {
    let r = -1;
    for (let y = 0; y < n; y++) if (def.rows[y][c] === "E") r = y;
    if (r >= 0) m.push({ x: c - half, y: r - half + 0.5, n });
  }
  if (!m.length) m.push({ x: 0, y: half - 0.5, n });
  exhaustMountCache.set(hull.id, m);
  return m;
}
const EXH_DEEP = "#5c45b4";
// a cheap repeatable 0..1 noise for the flame's flicker
const exhNoise = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };

// the ship's engine flame behind a ship at (x, y) in play space, heading a, thrust 0..1, hull hid (default: the ship flown)
// (also drawn by the asset viewer's EXHAUST button, dev/assets/viewer.js)
// One plume per nozzle: a white-hot core, then cyan, violet, and a dithered deep-violet tip, all plain fillRects.
function drawExhaust(x, y, a, thrust, p, hid) {
  thrust = clamp(thrust, 0, 1);
  if (thrust <= 0) return;
  const X = CFG.exhaust, mounts = exhaustMounts(hid), sc = mounts.length > 1 ? X.twin : 1;
  const ux = -Math.sin(a), uy = Math.cos(a);       // backwards, out of the nozzle
  const vx = Math.cos(a), vy = Math.sin(a);        // across
  const out = mounts[0].n + 4, oh = (out - 1) / 2; // the ship sprite's canvas: match where drawWrapped puts it
  const ox = Math.round(x - out / 2) + oh, oy = Math.round(y - out / 2) + oh;
  const fr = Math.floor(time * 30);                // flicker frames
  const fl = PALETTE.colors.flame.map(c => colorOf(c, p));   // [cyan, white, violet]
  mounts.forEach((m, mi) => {
    const L = sc * (X.len[0] + (X.len[1] - X.len[0]) * thrust) * (1 - X.flicker + 2 * X.flicker * exhNoise(fr, mi));
    const W = sc * (X.width[0] + (X.width[1] - X.width[0]) * thrust);
    const nx = ox + vx * m.x + ux * m.y, ny = oy + vy * m.x + uy * m.y;    // the nozzle, in pixel-center space
    const tx = nx + ux * L, ty = ny + uy * L, r = W + 1;
    const x0 = Math.floor(Math.min(nx, tx) - r), x1 = Math.ceil(Math.max(nx, tx) + r);
    const y0 = Math.floor(Math.min(ny, ty) - r), y1 = Math.ceil(Math.max(ny, ty) + r);
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
      const qx = px - nx, qy = py - ny, s = qx * ux + qy * uy, t = qx * vx + qy * vy;
      if (s < -0.5 || s > L) continue;
      const f = Math.max(0, s) / L;
      const w = W * Math.pow(1 - f, 0.6) * (0.85 + 0.3 * exhNoise(fr + mi * 7, Math.round(s)));   // tapered, and it ripples
      if (Math.abs(t) > w + 0.35) continue;
      const heat = 1 - f * 0.95 - (Math.abs(t) / (W + 0.5)) * 0.45 + (exhNoise(fr, px * 3 + py) - 0.5) * 0.22 + thrust * 0.12;
      if (heat < 0.3 && (px + py + fr) & 1) continue;    // the cool tip breaks up into a dither
      ctx.fillStyle = heat > 0.8 ? fl[1] : heat > 0.58 ? fl[0] : heat > 0.36 ? fl[2] : EXH_DEEP;
      ctx.fillRect(px, py + TOP, 1, 1);
    }
  });
}
// sparks shed by the engines while thrusting (game/player.js): they stay where they are left, so they trail
function exhaustEmbers(s, thrust, dt) {
  const X = CFG.exhaust, mounts = exhaustMounts(), sc = mounts.length > 1 ? X.twin : 1;
  const ux = -Math.sin(s.a), uy = Math.cos(s.a), vx = Math.cos(s.a), vy = Math.sin(s.a);
  const L = sc * (X.len[0] + (X.len[1] - X.len[0]) * thrust);
  for (const m of mounts) {
    let n = X.embers * thrust * dt;
    for (; n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      const d = m.y + L * rnd(0.4, 0.9), sp = rnd(25, 60) * (0.5 + thrust), side = rnd(-1, 1) * 0.35;
      const c = Math.random();
      particles.push({ x: s.x + vx * m.x + ux * d, y: s.y + vy * m.x + uy * d,
        vx: s.vx * 0.4 + (ux + vx * side) * sp, vy: s.vy * 0.4 + (uy + vy * side) * sp,
        life: rnd(X.emberLife[0], X.emberLife[1]), color: c < 0.15 ? "#ffffff" : c < 0.55 ? PLAYER_COL : c < 0.85 ? VIOLET : EXH_DEEP });
    }
  }
}

function draw() {
  const p = pal();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, FH);
  lensBegin();                                     // b75: a black hole's lens: the sky behind it goes to a hidden canvas first (game/events.js)
  if (lensBg.on) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, FH); }
  novaLenses.length = 0;                           // b47: the Nova Bolts bending light this frame
  if (NFX.lens && NFX.lens.on && state !== "title") for (const s of shots) if (s.nvFx) novaLenses.push(s);

  drawStarBackdrop();                              // what is left of the corner star during a boss fight (game/star.js)
  drawEventBack();                                 // a sector event under the meteors (game/events.js)
  if (slide) drawSlideLayers(drawLayer);           // the sector change: two fields side by side (game/paths.js)
  else { try { drawLayer(stars, rocks, p, 0, 0); } finally { lensEnd(); } }
  if (paths && !paths.autoDepot) drawGates();          // before a boss the ship heads to the depot first
  else if (paths && lootWait(paths) && paths.t >= AREAS.gate.openSecs) drawLootGate(paths);   // ...once the loot is in (game/paths.js)
  if (depot) drawStation();                        // a Supply Depot stop (game/depot.js)
  for (const g of gems) {
    if (g.life < 1.5 && Math.floor(time * 10) % 2) continue;
    if (g.crate) { drawCrate(g); continue; }         // b41: a salvage crate (a ship part)
    drawWrapped(sprite("gem", p, false), g.x, g.y);
    const tw = (time * 1.3 + g.x * 0.037 + g.y * 0.051) % 1;   // b63: a white twinkle now and then so gems catch the eye
    if (tw < 0.16) {
      const k = tw < 0.08 ? 2 : 1, gx = Math.round(g.x), gy = Math.round(g.y) + TOP;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(gx - k - 1, gy, 2 * k + 3, 1); ctx.fillRect(gx, gy - k - 1, 1, 2 * k + 3);
    }
  }
  const anim = Math.floor(time * 6) % 2;
  for (const m of mines) {                         // a Layer's mines: a blinking cross, faster just before they fade
    if (m.t > MINE_LIFE - 1.5 && Math.floor(time * 10) % 2) continue;
    const on = m.t > MINE_ARM && Math.floor(time * 4 + m.x) % 2;
    ctx.fillStyle = on ? "#ffffff" : p.flit;
    ctx.fillRect(Math.round(m.x) - 1, Math.round(m.y) + TOP, 3, 1); ctx.fillRect(Math.round(m.x), Math.round(m.y) - 1 + TOP, 1, 3);
  }
  for (const e of raiders) {
    if (e.age < RAID.safeSecs && Math.floor(time * 16) % 2) continue;
    const R = raiderDef(e.kind);
    const img = sprite((R.sprite || e.kind) + anim, p, R.flip ? e.vx < 0 : false);
    const ey = e.escort ? e.y : wrapY(e.y), A = e.elite ? AFFIX[e.elite] : null, ea = A ? eliteAlpha(e) : 1;
    if (A) {                                       // an elite: a ring in its affix's color (SHIELDED: solid while the shield holds)
      ctx.globalAlpha = ea;
      if (A.hp && e.hp > R.hp + (e.shell || 0)) pixRing(e.x, ey, enemyRadius(e) + 3, Math.floor(time * 6) % 2 ? "#ffffff" : A.col, 24);
      else if (Math.floor(time * 8 + e.x) % 3) pixRing(e.x, ey, enemyRadius(e) + 2, A.col, 14);
    }
    if (e.cmd && ea > 0.5) {                       // a formation COMMANDER: a gold chevron over it
      ctx.fillStyle = Math.floor(time * 4) % 2 ? "#ffffff" : "#ffd23a";
      const cx = Math.round(e.x), cy = Math.round(ey - enemyRadius(e) - 6) + TOP;
      ctx.fillRect(cx - 2, cy + 1, 1, 1); ctx.fillRect(cx - 1, cy, 3, 1); ctx.fillRect(cx + 2, cy + 1, 1, 1);
    }
    const shl = shellLeft(e);
    if (shl > 0) {                                 // b63: chitin plates (def.shell): a thick rim of shell that cracks off
      const SC = ENEMY_DATA.shellCol || ["#cbb8ff", "#6a54a8"];
      ctx.globalAlpha = ea;
      pixRing(e.x, ey, enemyRadius(e) + 1.5, SC[1], 16, 2, e.age * 0.6);
      pixRing(e.x, ey, enemyRadius(e) + 1.5, SC[0], 8, 1, e.age * 0.6);
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = (e.flash > 0 ? 0.4 : 1) * ea * (e.broken > 0 && Math.floor(time * 10) % 2 ? 0.5 : 1);    // a Warden flickers when a shot dents it; a CLOAKED elite is see-through; a broken wingman blinks
    ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(ey - img.height / 2) + TOP);
    ctx.globalAlpha = 1;
    if (!e.pylon && hivePulse > 0 && ea > 0.5) {   // b62: its core glows on the hive heartbeat
      ctx.globalAlpha = hivePulse * 0.7; ctx.fillStyle = "#ffffff";
      const cx = Math.round(e.x), cy = Math.round(ey) + TOP; ctx.fillRect(cx - 1, cy, 3, 1); ctx.fillRect(cx, cy - 1, 1, 3);
      ctx.globalAlpha = 1;
    }
    if (e.tell) drawTell(e.x, ey, enemyRadius(e), e.tellK || 0);
  }
  for (const e of raiders) if (e.mendT > 0 && e.mendTo && raiders.includes(e.mendTo)) {   // b71: a Mender's tendril into the one it mends
    const o = e.mendTo, dx = wdx(o.x - e.x), dy = wdy(o.y - e.y), n = Math.max(2, Math.round(Math.hypot(dx, dy) / 2)), MC = ENEMY_COL.mender;
    for (let k = 0; k <= n; k++) {
      const f = k / n, w = Math.sin(f * Math.PI) * Math.sin(time * 18 + f * 9) * 2.5, l = Math.hypot(dx, dy) || 1;
      ctx.fillStyle = (k + Math.floor(time * 20)) % 3 ? MC[0] : "#ffffff";
      ctx.fillRect(Math.round(wrapX(e.x + dx * f - dy / l * w)), Math.round(wrapY(e.y + dy * f + dx / l * w)) + TOP, 1, 1);
    }
  }
  for (const k in swarms) {                        // b83: an Overseer rallying a swarm: a faint thread that pulses on the heartbeat
    const S = swarms[k], o = S && S.rally;
    if (!o || !raiders.includes(o)) continue;
    const dx = wdx(S.x - o.x), dy = wdy(S.y - o.y), n = Math.max(2, Math.round(Math.hypot(dx, dy) / 4));
    ctx.globalAlpha = 0.35 + hivePulse * 0.5; ctx.fillStyle = raiderCol(o.kind);
    for (let i = 1; i < n; i++) if ((i + Math.floor(time * 12)) % 3) ctx.fillRect(Math.round(wrapX(o.x + dx * i / n)), Math.round(wrapY(o.y + dy * i / n)) + TOP, 1, 1);
    ctx.globalAlpha = 1;
  }
  drawAlpha();                                     // b65/b70: the alpha mini boss (game/alphas.js)
  for (const c of comets) {
    if (c.warn > 0) {                              // warning: a blinking arrow at the edge it comes from
      if (Math.floor(time * 8) % 2) continue;
      const wx = clamp(c.x, 3, FW - 4), wy = clamp(c.y, 3, PH - 4);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(wx) - 1, Math.round(wy) - 1 + TOP, 3, 3);
      ctx.fillStyle = p.rock; ctx.fillRect(Math.round(wx), Math.round(wy) + TOP, 1, 1);
      continue;
    }
    drawComet(c, p);
  }
  if (boss) {                                       // its own extras first (BOSS_AI[kind].draw returns true to skip the sprite)
    const img = sprite(bossDef().sprite + anim, p, false), ai = BOSS_AI[boss.kind];
    if (!(ai && ai.draw && ai.draw(boss, p, img))) {
      if (boss.flash > 0 && Math.floor(time * 30) % 2) ctx.globalAlpha = 0.5;
      ctx.drawImage(img, Math.round(boss.x - img.width / 2), Math.round(boss.y - img.height / 2) + TOP); ctx.globalAlpha = 1;
    }
    if (ai && ai.over) ai.over(boss, p);             // drawn over its sprite (the Maw's weak point)
  }
  drawBossFx(p);                                    // b76: torn plates tumbling off, a boss's break-up
  for (const f of flitters) {
    if (f.age < FLIT_SAFE && Math.floor(time * 16) % 2) continue;     // flickers while it enters
    const w = swarmWarn(f.fl);                       // b62: about to hatch into a Drone: blinks faster and faster
    if (w > 0 && Math.floor(time * (6 + w * 18)) % 2) { ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(f.x) - 1, Math.round(f.y) - 1 + TOP, 3, 3); continue; }
    drawWrapped(sprite("flit" + (Math.floor(f.ph * 1.5) % 2), p, f.vx < 0), f.x, f.y);
  }
  drawNovaAfterimages();
  drawSigFx(0);                                    // signature shot trails (game/sigfx.js)
  for (const s of shots) drawShot(s, p);
  drawCustomFx(p);                                 // custom abilities (custom/abilities/*.js)
  drawB83(p);                                      // b83: Stasis Field, Holo Decoy, Wingmen, Overdrive (game/abilities.js)
  drawEventFront();                                // b38: beams, shockwaves, the convoy (game/events.js)
  drawFlare();                                     // a solar flare in a boss fight (game/enemies.js)
  

// Shard Storm: directional energy shards
for (const s of seekers) {
  if (s.wait > 0) continue;

  const x = Math.round(s.x);
  const y = Math.round(s.y) + TOP;

  // Normalize projectile velocity
  const len = Math.hypot(s.vx, s.vy) || 1;
  const dx = s.vx / len;
  const dy = s.vy / len;

  // Perpendicular direction
  const px = -dy;
  const py = dx;

  // Animated energy intensity
  const flash = Math.floor(time * 20) % 2;

  // Trailing energy glow
  ctx.fillStyle = p.gem;
  ctx.fillRect(
    Math.round(x - dx * 2),
    Math.round(y - dy * 2),
    2, 2
  );

  // Directional shard body
  ctx.fillStyle = flash ? "#ffffff" : p.gem;
  ctx.beginPath();
  ctx.moveTo(x + dx * 3, y + dy * 3);
  ctx.lineTo(x + px, y + py);
  ctx.lineTo(x - dx * 2, y - dy * 2);
  ctx.lineTo(x - px, y - py);
  ctx.closePath();
  ctx.fill();

  // Bright leading tip
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(
    Math.round(x + dx * 2),
    Math.round(y + dy * 2),
    1, 1
  );
}


  for (const s of eshots) {
    if (s.barb) {                                  // b76: a boss's Vetch barb: a white-hot head on a short tail in its color
      const l = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / l, uy = s.vy / l, C = ENEMY_COL[s.col] || ENEMY_COL.boss, fl = Math.floor(time * 16) % 2;
      for (let k = 3; k >= 0; k--) {
        ctx.fillStyle = k === 0 ? "#ffffff" : k === 1 ? (fl ? "#ffffff" : C[0]) : k === 2 ? C[0] : C[1];
        const sz = k < 2 ? 2 : 1;
        ctx.fillRect(Math.round(s.x - ux * k * 1.6) - (sz >> 1), Math.round(s.y - uy * k * 1.6) - (sz >> 1) + TOP, sz, sz);
      }
      continue;
    }
    const b = s.big || 0, x = Math.round(s.x), y = Math.round(s.y) + TOP;   // b70: an alpha's heavy round (big) is a fatter blob
    ctx.fillStyle = Math.floor(time * 16) % 2 ? "#ffffff" : raiderCol(s.k, p);
    ctx.fillRect(x - 1 - b, y, 3 + b * 2, 1);
    ctx.fillRect(x, y - 1 - b, 1, 3 + b * 2);
    if (b) { ctx.fillRect(x - b, y - b + 1, b * 2 + 1, b * 2 - 1); ctx.fillStyle = "#ffffff"; ctx.fillRect(x, y, 1, 1); }
  }
  if (ship && ship.alive && (state === "play") && ship.warping <= 0) {
    const blink = ship.inv > 0 && Math.floor(time * 12) % 2;
    if (ship.thrust > 0 && !blink) drawExhaust(ship.x, ship.y, ship.a, ship.thrust, p);
    if (!blink) drawWrapped(shipSprite(p, ship.a), ship.x, ship.y);
    if (!blink && boltReady(gunWeapon()) && !gunWeapon().charged.only && Math.floor(time * 8) % 2) {   // an armed signature bolt glows on its wing: it goes with the next round
      const q = wingAt(ship, wingSide);
      ctx.fillStyle = gunWeapon().charged.burst || "#ffffff";
      ctx.fillRect(Math.round(q.x), Math.round(q.y) + TOP, 1, 1);
    }
    orbiters.forEach((o, i) => { const q = orbPos(i); drawWrapped(sprite(ORB_CLASSES[o.cls].sprite || "orbiter_attack1", p, false), q.x, q.y); });
    if (guardUp && Math.floor(time * 3) % 3) pixRing(ship.x, ship.y, 7, p.plHi, 20);
  }
  if (nova && nova.phase === "pull") {              // the pull: rings closing in on the ship
    const A = nova.A, hold = novaHold(A), k = Math.min(1, nova.t / A.pullSecs);
    for (let j = 0; j < 3; j++) {
      const f = 1 - ((nova.t * 2.2 + j / 3) % 1), R = hold + (A.pullRadius - hold) * f;
      pixRing(nova.x, nova.y, R, j === 0 ? "#ffffff" : PLAYER_COL, Math.round(30 + 50 * f), 1, time * (j % 2 ? -1.5 : 1.5) + j);
    }
    pixRing(nova.x, nova.y, hold - 2 + Math.sin(time * 40) * k, VIOLET, 40);
  } else if (nova) {
    const R = novaRadius();
    pixRing(nova.x, nova.y, R, "#ffffff", 90, 2);                                // 2px blast front
    pixRing(nova.x, nova.y, Math.max(0, R - 3), PLAYER_COL, 60, 1, time * 2, 1.5); // ragged sparks behind it
  }
  if (nova && ship && ship.alive && Math.floor(time * 10) % 2) pixRing(ship.x, ship.y, 8, "#ffffff", 24);   // the ship is covered while it's out
  for (const m of miniNovas) {                       // PHASE WARP's landing blast
    const R = novaRadius(m);
    pixRing(m.x, m.y, R, "#ffffff", 60, 1);
    pixRing(m.x, m.y, Math.max(0, R - 2), PLAYER_COL, 40, 1, time * 2, 1.5);
  }
  if (lance) {
    const dx = Math.sin(lance.a), dy = -Math.cos(lance.a), fade = Math.min(1, lance.t / 0.08);
    for (let d = 0; d < lance.range; d += 2) {
      const x = Math.round(wrapX(lance.x + dx * d)), y = Math.round(wrapY(lance.y + dy * d)) + TOP;
      ctx.fillStyle = d % 6 === 0 ? "#ffffff" : PLAYER_COL;
      ctx.fillRect(x, y, 2, 2);
      if (d % 8 === 0) { ctx.fillStyle = VIOLET; ctx.fillRect(x + 1, y - 1, 1, 1); }
    }
    ctx.globalAlpha = fade; pixRing(lance.x, lance.y, 5, "#ffffff", 20); ctx.globalAlpha = 1;
  }
  if (arcField && ship && ship.alive) {          // Arc Discharge's field: a crackling ring that fades out at the end
    const A = arcField.A, fade = Math.min(1, arcField.t / 0.5);
    if (fade > 0.6 || Math.floor(time * 12) % 2) {
      pixRing(ship.x, ship.y, A.radius, "#bfe8ff", 36, 1, time * 1.7, 1.5);
      pixRing(ship.x, ship.y, A.radius - 3, PLAYER_COL, 18, 1, -time * 2.3, 1);
    }
  }
  if (drive && ship && ship.alive) {             // Comet Drive: the ship burns inside a ball of fire
    const flick = Math.floor(time * 20) % 2;
    pixRing(ship.x, ship.y, 7 + flick, "#ffb43a", 26, 1, time * 6, 1);
    pixRing(ship.x, ship.y, 9 - flick, "#ff6a10", 18, 1, -time * 5, 1.5);
  }
  for (const arcFx of arcFxs) {                  // Arc Discharge: jagged links that re-zag every frame
    const f = arcFx.t / arcFx.life, col = f > 0.5 ? "#bfe8ff" : PLAYER_COL, w = arcFx.thin ? 1 : f > 0.5 ? 2 : 1;
    for (let k = 1; k < arcFx.pts.length; k++) {
      const [x0, y0] = arcFx.pts[k - 1], [x1, y1] = arcFx.pts[k];
      const dx = wdx(x1 - x0), dy = wdy(y1 - y0), d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, steps = Math.max(2, Math.round(d / 6));
      let px = x0, py = y0;
      for (let j = 1; j <= steps; j++) {            // a zig point every 6 px, joined by solid pixels
        const u = j / steps, off = j < steps ? rnd(-3.5, 3.5) : 0, qx = x0 + dx * u + nx * off, qy = y0 + dy * u + ny * off;
        const n = Math.max(1, Math.round(Math.hypot(qx - px, qy - py)));
        for (let m = 0; m < n; m++) {
          const x = Math.round(wrapX(px + (qx - px) * m / n)), y = Math.round(wrapY(py + (qy - py) * m / n)) + TOP;
          ctx.fillStyle = (j + m) % 5 === 0 ? "#ffffff" : col; ctx.fillRect(x, y, w, w);
        }
        px = qx; py = qy;
      }
    }
  }
  for (const r of blastRings) {                  // a comet impact's shock ring
    const f = r.t / r.life;
    ctx.globalAlpha = 1 - f; pixRing(r.x, r.y, 3 + f * r.r, f < 0.4 ? "#ffffff" : "#7fe0ff", 28); ctx.globalAlpha = 1;
  }
  const lensParts = novaLenses.length && NFX.lens.particles > 0;
  for (const q of particles) {
    if (q.tw != null) {                          // a twinkling sparkle: blinks, and shows a little cross while fresh
      if (Math.floor(time * 24 + q.tw) % 3 === 0) continue;
      const x = Math.round(q.x), y = Math.round(q.y) + TOP;
      ctx.fillStyle = q.color; ctx.fillRect(x, y, 1, 1);
      if (q.life > 0.45 && Math.floor(time * 12 + q.tw) % 2) { ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1); }
      continue;
    }
    if (lensParts) { drawLensed(q.x, q.y, q.color, NFX.lens.particles); continue; }   // b47: bent near a Nova Bolt
    ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x), Math.round(q.y) + TOP, 1, 1);
  }
  drawSigFx(1);                                    // signature shot explosions
  for (const q of popups) if (!q.m) text(q.text, q.x, Math.round(q.y) + TOP, "#ffffff", 1, "center");
  for (const q of popups) if (q.m) drawMedalPopup(q);    // medals over the kills, on top of the plain "+score" popups

  drawArrival();                                   // the corner star bringing a boss in (game/star.js)
  if (boss && state !== "title") {               // the Harrow's hull bar, under the second row
    const bw = 100, bx = Math.round(FW / 2 - bw / 2), by = TOP + 10;
    ctx.fillStyle = "#333333"; ctx.fillRect(bx, by, bw, 3);
    const bc = (ENEMY_COL[boss.kind] || ENEMY_COL.boss)[0], lab = bossDef().short;
    ctx.fillStyle = boss.hp < boss.max / 2 ? "#ffffff" : bc; ctx.fillRect(bx, by, Math.round(bw * clamp(boss.hp / boss.max, 0, 1)), 3);
    text(lab, bx - 2 - lab.length * 4, by - 1, bc);   // hull bar label
  }

  drawHUD(p);
  drawMedalToasts();                               // medals, new ranks, challenges (game/pilot.js)

  // the shop, the Hangar and the boon cards dim the whole field under them
  const shade = prChoice || depotOpen ? "rgba(0,0,0,0.72)" : state === "title" && (prShopOpen || hangarOpen || pilotOpen) ? "rgba(4,4,10,0.94)" : null;
  if (shade) { ctx.fillStyle = shade; ctx.fillRect(0, TOP, FW, FH - TOP); }
  // the 240 x 256 screens: drawn on their own canvas, then scaled up US times
  // into the middle of the field (engine/screen.js)
  ctx = uiCtx; ctx.clearRect(0, 0, W, H);
  drawBox(p);
  ctx = fieldCtx;
  ctx.drawImage(uiC, UX, UY, W * US, H * US);
}
// title, game over, banners, pause, shop, Hangar and cards, on the 240 x 256 screen
const GO_AGAIN = { x: 40, y: 140, w: 160, h: 22 }, GO_SHOP = { x: 40, y: 168, w: 78, h: 18 }, GO_TITLE = { x: 122, y: 168, w: 78, h: 18 };
const GAME_RESUME = { x: 70, y: 134, w: 100, h: 20 };
function drawBox(p) {
  if (state === "title" && pilotOpen) drawPilot();
  else if (state === "title" && hangarOpen) drawHangar(p);
  else if (state === "title" && !prShopOpen) {
    panel(10, 16, 220, 224);
    text("NOVA", W / 2, 29, "#62eaff", 6, "center");
    text("DEEP-SPACE SURVIVAL", W / 2, 67, "#d9e8ff", 1, "center");
    text("PILOT THE LAST ACTIVE FRAME", W / 2, 81, "#8ea9c4", 1, "center");
    prBox(NOVA_T_LAUNCH.x, NOVA_T_LAUNCH.y, NOVA_T_LAUNCH.w, NOVA_T_LAUNCH.h, "#102a36", "#52e6ff");
    text("LAUNCH MISSION", W / 2, NOVA_T_LAUNCH.y + 8, "#62eaff", 2, "center");
    prBox(PR_T_SHOP.x, PR_T_SHOP.y, PR_T_SHOP.w, PR_T_SHOP.h, "#0b1725", "#527087");
    text("NOVA ARMORY", PR_T_SHOP.x + PR_T_SHOP.w / 2, PR_T_SHOP.y + 5, "#d9e8ff", 1, "center");
    prBox(PR_T_HANG.x, PR_T_HANG.y, PR_T_HANG.w, PR_T_HANG.h, "#0b1725", "#52e6ff");
    text("FLEET: " + hullNow().name, PR_T_HANG.x + PR_T_HANG.w / 2, PR_T_HANG.y + 5, "#62eaff", 1, "center");
    prBox(PT_TITLE.x, PT_TITLE.y, PT_TITLE.w, PT_TITLE.h, "#0b1725", "#a58cff");
    text("PILOT: " + rankTitle() + " " + prRank() + (pilot.news ? "  NEW!" : ""), W / 2, PT_TITLE.y + 4, pilot.news ? "#ffd23a" : "#c8b8ff", 1, "center");
    text("TOP FLIGHT SCORES", W / 2, 177, "#62eaff", 1, "center");
    for (let i = 0; i < 3; i++) {
      const v = scores[i] != null ? String(scores[i]).padStart(6, "0") : "------";
      text((i + 1) + ". " + v, W / 2, 187 + i * 9, "#d9e8ff", 1, "center");
    }
    text("DRAG TO STEER / HOLD FIRE / TAP AN ABILITY", W / 2, 222, "#8297ad", 1, "center");
  } else if (state === "gameover") {
    if (homeRun) drawVictory();
    else {
      panel(20, 56, 200, 150);
      text("MISSION ENDED", W / 2, 66, p.manta, 3, "center");
      text("SCORE " + score, W / 2, 92, "#ffffff", 2, "center");
      text("REACHED WAVE " + wave + (wave > EXPED.sectors && diveOf(wave) ? ", DIVE " + diveOf(wave) : ""), W / 2, 106, "#cccccc", 1, "center");
      if (isBest && Math.floor(time * 3) % 2 === 0) text("NEW HIGH SCORE!", W / 2, 115, p.hud, 1, "center");
    }
    if (worldBest) text("WORLD #1 " + worldBest.n + "  " + worldBest.s, W / 2, homeRun ? 132 : 124, "#62eaff", 1, "center");
    if (medalRun && medalRun.n && !homeRun) text("MEDALS " + medalRun.n + (medalGold() ? "  GOLD " + medalGold() : ""), W / 2, 133, "#ffd23a", 1, "center");
    if (goTimer <= 0) {                              // each action has its own button
      prBox(GO_AGAIN.x, GO_AGAIN.y, GO_AGAIN.w, GO_AGAIN.h, "#102a36", "#52e6ff");
      text("PLAY AGAIN", W / 2, GO_AGAIN.y + 6, "#62eaff", 2, "center");
      prBox(GO_SHOP.x, GO_SHOP.y, GO_SHOP.w, GO_SHOP.h, "#0b1725", "#527087");
      text("ARMORY " + prBankN, GO_SHOP.x + GO_SHOP.w / 2, GO_SHOP.y + 6, "#d9e8ff", 1, "center");
      prBox(GO_TITLE.x, GO_TITLE.y, GO_TITLE.w, GO_TITLE.h, "#0b1725", "#527087");
      text("TITLE", GO_TITLE.x + GO_TITLE.w / 2, GO_TITLE.y + 6, "#d9e8ff", 1, "center");
    }
  } else if (paths && lootWait(paths) && paths.t >= AREAS.gate.openSecs && state === "play") {
    text("GRAB THE LOOT", W / 2, 44, "#6ffff0", 2, "center");
    text("SUPPLY DEPOT IN " + Math.ceil(lootSecsLeft(paths)), W / 2, 60, "#ffffff", 1, "center");
    text("DIVE DOWN TO GO NOW", W / 2, 68, "#9a98b8", 1, "center");
    if (bannerTimer > 0 && bannerText) text(bannerText, W / 2, 80, "#ffd23a", 1, "center");   // a crate just picked up
  } else if (paths && paths.autoDepot && state === "play") {
    text("SUPPLY DEPOT AHEAD", W / 2, 44, "#6ffff0", 2, "center");
    text(isFinale(wave) ? "EXPEDITION WON. GO HOME OR DIVE DEEPER" : "RESTOCK BEFORE " + bossNext().name, W / 2, 60, "#ffffff", 1, "center");
    if (curText) text(curText, W / 2, 78, PROG.curCol, 1, "center");
    if (depotJob) text(jobLine(), W / 2, 88, depotJob.done ? "#b8ff6a" : "#ffd23a", 1, "center");
  } else if (paths && state === "play") {
    text("CHOOSE YOUR PATH", W / 2, 44, "#ffffff", 2, "center");
    text("FLY INTO A GATE", W / 2, 60, p.hud, 1, "center");
    if (isBossWave(wave + 1)) text(bossNext().name + " WAITS IN EVERY SECTOR" + (intelFor(bossKind(wave + 1)) ? ". " + intelFor(bossKind(wave + 1)).name + " READY" : ""), W / 2, 70, (ENEMY_COL[bossKind(wave + 1)] || ENEMY_COL.boss)[0], 1, "center");
    if (curText) text(curText, W / 2, 78, PROG.curCol, 1, "center");
    if (depotJob) text(jobLine(), W / 2, 88, depotJob.done ? "#b8ff6a" : "#ffd23a", 1, "center");   // the depot contract you took
  } else if (depot && state === "play") {
    if (bannerTimer > 0) { text(bannerText, W / 2, 44, "#6ffff0", 2, "center"); text(bannerText2, W / 2, 60, "#ffffff", 1, "center"); }
  } else if (arrival && !arrival.out) {
    text(ARRIVAL_TEXT[arrival.id], W / 2, 104, "#ffffff", 2, "center");
    text(bossNext().name + " IS COMING", W / 2, 120, (ENEMY_COL[bossKind(wave + 1)] || ENEMY_COL.boss)[0], 1, "center");
  } else if (clearing && (state === "play" || state === "dying")) {
    text("SECTOR CLEARED", W / 2, 104, "#ffffff", 2, "center");
    if (bannerText2) text(bannerText2, W / 2, 120, p.hud, 1, "center");
    if (curText) text(curText, W / 2, 128, PROG.curCol, 1, "center");
  } else if (bannerTimer > 0 && (state === "play" || state === "dying")) {
    text(bannerText, W / 2, 112, "#ffffff", 2, "center");
    if (bannerText2) text(bannerText2, W / 2, 128, p.hud, 1, "center");
  }
  if (depotOpen) drawDepotScreen();
  if (!hangarOpen && !pilotOpen) prDraw(state === "title" || goTimer <= 0);         // shop, title buttons, boon cards, LV
  if (paused && !mnu.open) {                      // paused without the menu (the app went to the background)
    panel(50, 96, 140, 66);
    text("PAUSED", W / 2, 106, p.hud, 3, "center");
    prBox(GAME_RESUME.x, GAME_RESUME.y, GAME_RESUME.w, GAME_RESUME.h, "#102a36", "#52e6ff");
    text("RESUME", W / 2, GAME_RESUME.y + 6, "#62eaff", 1, "center");
  }
}

// ---------- Home Screen icon (generated from a meteor and the ship) ----------
(function makeIcon() {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 180;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#000"; g.fillRect(0, 0, 180, 180);
    for (let i = 0; i < 18; i++) { g.fillStyle = i % 3 ? PALETTES[0].star : "#ffffff"; g.fillRect((i * 67) % 180, (i * 113) % 180, 4, 4); }
    g.drawImage(rockSprite(24, 2, 3, PALETTES[0]), 58, 14, 120, 120);
    g.drawImage(rockSprite(13, 4, 7, PALETTES[0]), 10, 18, 52, 52);
    g.drawImage(shipSprite(PALETTES[0], -0.6, SHIPS[0].id), 10, 96, 78, 78);
    const l = document.createElement("link");
    l.rel = "apple-touch-icon"; l.href = c.toDataURL("image/png");
    document.head.appendChild(l);
  } catch (e) {}
})();

// b41: a salvage crate on the field: a 7x7 gold-banded box with a blinking light
function drawCrate(g) {
  const x = Math.round(g.x) - 3, y = Math.round(g.y) - 3 + TOP, on = Math.floor(time * 4) % 2;
  if (on) pixRing(g.x, g.y, 6, "#ffd23a", 24);
  ctx.fillStyle = "#3a2a10"; ctx.fillRect(x, y, 7, 7);
  ctx.fillStyle = "#c8902c"; ctx.fillRect(x + 1, y + 1, 5, 5);
  ctx.fillStyle = "#ffd23a"; ctx.fillRect(x, y + 3, 7, 1); ctx.fillRect(x + 3, y, 1, 7);
  ctx.fillStyle = on ? "#ffffff" : "#ffd23a"; ctx.fillRect(x + 3, y + 3, 1, 1);
}


// b62 THE TELL (Connor: the Needle's glow was too easy to miss; deadly castes only): over k = 0..1 a red ring grows
// from the alien's edge to about twice its size, flickering white three times, with a white-hot core
function drawTell(x, y, r, k) {
  const R = r + 2 + k * (r + 3), on = Math.floor(k * 6) % 2 === 0;
  pixRing(x, y, R, on ? "#ff3048" : "#ffffff", Math.max(12, Math.round(R * 3)), 1, time * 2);
  pixRing(x, y, R + 1, "#ff3048", Math.max(12, Math.round(R * 3)), 1, -time * 2);
  ctx.fillStyle = on ? "#ffffff" : "#ff3048";
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1 + TOP, 3, 3);
}
