"use strict";
/* =====================================================================
   NOVA ENGINE — RENDERING
   Colors, cached pixel sprites (enemies, the ship at CFG.shipHeadings headings and
   spinning meteors), the game's text and drawing across the wrap.
   ===================================================================== */
// ---------- colors (see PALETTE in data/palette.js) ----------
const PALETTES = PALETTE.palettes;
PALETTES.forEach((p, i) => p.id = i);
const PLAYER_COL = PALETTE.colors.player, VIOLET = PALETTE.colors.violet;
const ENEMY_COL = PALETTE.colors.enemy;
const STAR_COLOR = PALETTES[0].star;              // wave 1 background stars, kept every wave
// a config color: "#rrggbb", "player", "violet", "pal.<key>" or "enemy.<id>[.dark|.hi|.deep]"
const ENEMY_SHADE = { dark: 1, hi: 2, deep: 3 };
function colorOf(token, p) {
  if (typeof token !== "string" || token[0] === "#") return token;
  if (token === "player") return PLAYER_COL;
  if (token === "violet") return VIOLET;
  if (token.startsWith("pal.")) return (p || PALETTES[0])[token.slice(4)];
  if (token.startsWith("enemy.")) { const [, id, shade] = token.split("."), c = ENEMY_COL[id] || ENEMY_COL.manta; return c[ENEMY_SHADE[shade] || 0] || c[0]; }
  warnOnce("unknown color '" + token + "'");
  return token;
}

// ---------- pixel sprites (rows and colors in SPRITES, data/sprites.js) ----------
const SPR = SPRITES;
const spriteCache = new Map();
function sprite(name, p, flip) {
  const k = name + "|" + p.id + "|" + (flip ? 1 : 0);
  let c = spriteCache.get(k);
  if (c) return c;
  const def = SPR[name];
  if (!def) { warnOnce("unknown sprite '" + name + "'"); return document.createElement("canvas"); }
  const w = Math.max(...def.rows.map(r => r.length));
  c = document.createElement("canvas");
  c.width = w; c.height = def.rows.length;
  const g = c.getContext("2d");
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const tok = def.colors[row[x]];
      if (!tok) continue;
      g.fillStyle = colorOf(tok, p);
      g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  });
  spriteCache.set(k, c);
  return c;
}

// The ship sprite turned to one of CFG.shipHeadings headings (nearest-pixel, so it stays crisp).
const HEADINGS = Math.max(8, Math.round(CFG.shipHeadings) || 32);
// spr (b83): turn this sprite instead of the hull's (the Wingmen's escort Sparrow)
function shipSprite(p, angle, hid, spr) {
  const hull = spr ? { id: "spr:" + spr, sprite: spr, name: spr } : SHIPS.find(h => h.id === hid) || hullNow();
  const f = ((Math.round(angle / (Math.PI * 2) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
  const k = "shipR|" + hull.id + "|" + p.id + "|" + f;
  let c = spriteCache.get(k);
  if (c) return c;
  const def = SPR[hull.sprite] || SPR.ship_arrow, colors = {};
  if (!SPR[hull.sprite]) warnOnce("ship " + hull.name + " has unknown sprite '" + hull.sprite + "'");
  const pal16 = def.colors || PALETTE.shipColors;
  for (const key in pal16) colors[key] = colorOf(pal16[key], p);
  if (!colors.N && PALETTE.shipColors.N) colors.N = colorOf(PALETTE.shipColors.N, p);   // gun muzzles (b80) on ships with their own colors
  const n = def.rows.length, half = (n - 1) / 2, out = n + 4, oh = (out - 1) / 2;   // room to turn without clipping
  const a = f / HEADINGS * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  c = document.createElement("canvas");
  c.width = c.height = out;
  const g = c.getContext("2d");
  for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) {
    // look at 4 points inside each pixel so thin parts survive the turn
    let col = null;
    for (const [ox, oy] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
      const dx = x + ox - oh, dy = y + oy - oh;
      const sx = Math.round(ca * dx + sa * dy + half), sy = Math.round(-sa * dx + ca * dy + half);
      if (sx < 0 || sy < 0 || sx >= n || sy >= n) continue;
      col = colors[def.rows[sy][sx]];
      if (col) break;
    }
    if (!col) continue;
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  spriteCache.set(k, c);
  return c;
}

// Meteors: each has a lumpy outline from its own seed, craters, and
// light from the top-left. Drawn pixel by pixel into 16 spin frames.
const SPIN_FRAMES = 16;
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; };
}
const rockShapes = new Map();
function rockShape(size, seed) {
  const k = size + "|" + seed;
  let sh = rockShapes.get(k);
  if (sh) return sh;
  const r = seeded(seed * 7919 + size * 31);
  const n = size > 20 ? 11 : size > 10 ? 9 : 7;
  const radii = [];
  for (let i = 0; i < n; i++) radii.push(0.72 + r() * 0.28);
  const craters = [];
  const nc = size > 20 ? 4 : size > 10 ? 2 : 0;
  for (let i = 0; i < nc; i++) {
    const a = r() * Math.PI * 2, d = r() * 0.5;
    craters.push({ a, d, cr: size > 20 ? 1.6 + r() * 1.6 : 1.1 + r() * 0.6 });
  }
  sh = { radii, craters };
  rockShapes.set(k, sh);
  return sh;
}
function rockSprite(size, seed, frame, p) {
  const k = "rock|" + size + "|" + seed + "|" + frame + "|" + p.id;
  let c = spriteCache.get(k);
  if (c) return c;
  const sh = rockShape(size, seed), n = sh.radii.length;
  const R = size / 2, rot = frame / SPIN_FRAMES * Math.PI * 2;
  const radiusAt = ang => {
    let t = (((ang - rot) / (Math.PI * 2)) % 1 + 1) % 1 * n;
    const i = Math.floor(t), f = t - i;
    return R * (sh.radii[i % n] * (1 - f) + sh.radii[(i + 1) % n] * f);
  };
  const inside = (x, y) => Math.hypot(x, y) <= radiusAt(Math.atan2(y, x));
  c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const ctr = (size - 1) / 2;
  // 16-bit shading: five tones from the palette's four (light from the top left), dithered between bands
  const lit = mixHex(p.rock, p.rockHi, 0.45), dim = mixHex(p.rock, p.rockLo, 0.5);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - ctr, dy = y - ctr;
    if (!inside(dx, dy)) continue;
    const edgeTL = !inside(dx - 1, dy - 1), edgeBR = !inside(dx + 1, dy + 1);
    const l = -(dx + dy) / (R * 1.41);                   // 1 at the top left, -1 at the bottom right
    let col;
    if (edgeBR) col = p.rockLo;
    else if (edgeTL) col = p.rockHi;
    else if (l > 0.35) col = dither(x, y, (l - 0.35) * 2.5) ? lit : p.rock;
    else if (l > -0.15) col = p.rock;
    else if (l > -0.45) col = dither(x, y, (-0.15 - l) * 3.3) ? dim : p.rock;
    else col = dither(x, y, (-0.45 - l) * 2.5) ? p.rockLo : dim;
    for (const cr of sh.craters) {
      const cx = Math.cos(cr.a + rot) * cr.d * R, cy = Math.sin(cr.a + rot) * cr.d * R;
      const ox = dx - cx, oy = dy - cy, d = Math.hypot(ox, oy);
      if (d > cr.cr) continue;
      if (d > cr.cr - 0.9) col = ox + oy > 0.6 ? p.rockHi : ox + oy < -0.6 ? p.crater : dim;   // lit far rim, dark near rim
      else col = ox + oy > 0 ? dim : p.crater;                                                  // floor: shadow on the lit side
    }
    g.fillStyle = col; g.fillRect(x, y, 1, 1);
  }
  spriteCache.set(k, c);
  return c;
}

// text on the game screen (the 3x5 font in shared/pixels.js)
const text = (str, x, y, color, sc = 1, align = "left") => drawText(ctx, str, x, y, color, sc, align);

// draw an image centered at (x, y) in play space, with copies across the wrap edges
function drawAt(img, x, y) {                  // no wrap copy (small meteors fly off the edge)
  ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2) + TOP);
}
function drawWrapped(img, x, y) {
  const w = img.width, h = img.height;
  const left = Math.round(x - w / 2), top = Math.round(y - h / 2) + TOP;
  const xs = [left], ys = [top];
  if (left < 0) xs.push(left + FW); else if (left + w > FW) xs.push(left - FW);
  if (top < TOP) ys.push(top + PH); else if (top + h > FH) ys.push(top - PH);
  for (const dx of xs) for (const dy of ys) ctx.drawImage(img, dx, dy);
}
// a ring of pixels in play space (wraps)
// size = dot size in px (centered), rot = angle offset in radians (pass time to spin),
// jitter = max random radial offset in px for a ragged, sparky ring
function pixRing(cx, cy, r, color, n, size = 1, rot = 0, jitter = 0, sq = 1) {   // sq: squash it up and down (an ellipse)
  ctx.fillStyle = color;
  const half = (size - 1) / 2;
  for (let i = 0; i < n; i++) {
    const a = rot + i / n * Math.PI * 2;
    const rr = jitter ? r + (Math.random() * 2 - 1) * jitter : r;
    ctx.fillRect(Math.round(wrapX(cx + Math.cos(a) * rr) - half), Math.round(wrapY(cy + Math.sin(a) * rr * sq) - half) + TOP, size, size);
  }
}
