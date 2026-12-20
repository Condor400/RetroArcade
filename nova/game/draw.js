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
  
// NOVA BOLT: rotating neutron-star core and bipolar plasma jets.
nova(s, x, y, L, p) {
  // Preserve the original appearance for non-enhanced Nova Bolt shots.
  if (!s.nvFx) {
    const len = Math.hypot(s.vx, s.vy) || 1;
    const dx = s.vx / len, dy = s.vy / len;
    const pulse = Math.floor(time * 20) % 2;

    ctx.fillStyle = colorOf(L.trail, p);
    for (let k = 3; k <= 7; k++) {
      ctx.globalAlpha = 1 - (k - 3) / 5;
      ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), 1, 1);
    }

    ctx.globalAlpha = pulse ? 0.45 : 0.3;
    ctx.fillStyle = colorOf(L.glow, p);
    ctx.fillRect(x - 2, y - 1, 5, 3);
    ctx.fillRect(x - 1, y - 2, 3, 5);

    ctx.globalAlpha = 1;
    ctx.fillStyle = colorOf(L.mid, p);
    ctx.fillRect(x - 1, y - 1, 3, 3);

    ctx.fillStyle = colorOf(L.core, p);
    ctx.fillRect(x, y, 1, 1);

    const a = time * 16 + (s.l0 || 0) * 40;
    ctx.fillStyle = colorOf(L.glow, p);

    for (let k = 0; k < 2; k++) {
      ctx.fillRect(
        Math.round(x + Math.cos(a + k * Math.PI) * 3),
        Math.round(y + Math.sin(a + k * Math.PI) * 3),
        1, 1
      );
    }
    return;
  }

  const phase = s.nvPhase || 0;
  const len = Math.hypot(s.vx, s.vy) || 1;
  const dx = s.vx / len, dy = s.vy / len;
  const px = -dy, py = dx;

  const spin = Math.floor(time * 32 + phase * 2);
  const pulse = 0.5 + 0.5 * Math.sin(time * 12 + phase);
  const surge = Math.sin(time * 5 + phase) > 0.82;

  const cyan = colorOf(L.mid, p);
  const violet = colorOf(L.glow, p);
  const white = colorOf(L.core, p);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // -------------------------------------------------
  // 1. REAR PLASMA JET
  // -------------------------------------------------

  for (let k = 2; k <= 8; k++) {
    const fade = 1 - (k - 2) / 8;
    const flicker = 0.75 + 0.25 *
      Math.sin(time * 22 + phase + k * 1.7);

    ctx.globalAlpha = fade * flicker * 0.85;
    ctx.fillStyle = k < 5 ? cyan : violet;

    const tx = Math.round(x - dx * k);
    const ty = Math.round(y - dy * k);

    ctx.fillRect(tx, ty, 1, 1);

    // Irregular plasma edges.
    if (k >= 3 && k <= 7 && k % 2 === 1) {
      const side = Math.sin(time * 17 + phase + k) > 0 ? 1 : -1;

      ctx.globalAlpha = fade * 0.45;
      ctx.fillStyle = k < 5 ? white : cyan;

      ctx.fillRect(
        Math.round(tx + px * side),
        Math.round(ty + py * side),
        1, 1
      );
    }
  }

  // -------------------------------------------------
  // 2. FORWARD EMISSION
  // -------------------------------------------------

  ctx.globalAlpha = 0.9 + pulse * 0.1;
  ctx.fillStyle = white;
  ctx.fillRect(
    Math.round(x + dx),
    Math.round(y + dy),
    1, 1
  );

  ctx.globalAlpha = 0.65 + pulse * 0.25;
  ctx.fillStyle = cyan;
  ctx.fillRect(
    Math.round(x + dx * 2),
    Math.round(y + dy * 2),
    1, 1
  );

  // -------------------------------------------------
  // 3. ROTATING MAGNETIC CORE
  // -------------------------------------------------

  const positions = [
    [0, -1],  // top
    [1, 0],   // right
    [0, 1],   // bottom
    [-1, 0]   // left
  ];

  // Shift the cyan/violet distribution around the core.
  const colors = [cyan, cyan, violet, violet];
  const shift = ((spin % 4) + 4) % 4;

  ctx.globalAlpha = 0.85 + pulse * 0.15;

  for (let i = 0; i < 4; i++) {
    const pos = positions[i];
    const col = colors[(i - shift + 4) % 4];
    ctx.fillStyle = surge && i % 2 === 0 ? violet : col;  
    ctx.fillRect(
      x + pos[0],
      y + pos[1],
      1, 1
    );
  }

  // White-hot center never disappears.
  ctx.globalAlpha = 1;
  ctx.fillStyle = white;
  ctx.fillRect(x, y, 1, 1);

  // Magnetic flare: brief intensification of the central region.
  if (surge) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = white;
    ctx.fillRect(x - 1, y - 1, 1, 1);
    ctx.fillRect(x + 1, y + 1, 1, 1);
  }
  ctx.restore();
},

  // OVERCHARGED RAIL: a long 2px beam with a soft blue sheath and a flickering white edge
  rail2(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, n = L.len || 12, f = Math.floor(time * 30) % 2;
    ctx.globalAlpha = 0.35; ctx.fillStyle = colorOf(L.glow, p);
    for (let k = 0; k <= n; k += 2) ctx.fillRect(Math.round(x - dx * k) - 1, Math.round(y - dy * k) - 1, 4, 4);
    ctx.globalAlpha = 1; ctx.fillStyle = colorOf(L.trail, p);
    for (let k = 1; k <= n; k++) ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), 2, 2);
    ctx.fillStyle = colorOf(L.head, p);
    for (let k = f; k <= n; k += 4) ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), 1, 1);
    ctx.fillRect(x, y, 2, 2);
  },
  // PULSE ORB: a hollow pink ring that throbs, white core
  ring(s, x, y, L, p) {
    const r = 2 + (Math.floor(time * 24) % 2);
    ctx.globalAlpha = 0.3; ctx.fillStyle = colorOf(L.glow, p); ctx.fillRect(x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 3); ctx.globalAlpha = 1;
    ctx.fillStyle = colorOf(L.ring, p);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + time * 6; ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); }
    ctx.fillStyle = colorOf(L.core, p); ctx.fillRect(x, y, 1, 1);
  },
  // FLAK SHELL: a fat 4x4 round in a hot red glow, blinking fuse, smoky tail
  shell(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len;
    ctx.fillStyle = colorOf(L.trail, p);
    for (let k = 4; k <= 7; k++) ctx.fillRect(Math.round(x - dx * k), Math.round(y - dy * k), 1, 1);
    ctx.globalAlpha = 0.35; ctx.fillStyle = colorOf(L.glow, p); ctx.fillRect(x - 2, y - 2, 6, 6); ctx.globalAlpha = 1;
    ctx.fillStyle = colorOf(L.mid, p); ctx.fillRect(x - 1, y - 1, 4, 4);
    ctx.fillStyle = Math.floor(time * 16) % 2 ? colorOf(L.head, p) : colorOf(L.glow, p); ctx.fillRect(x, y, 2, 2);
  },
  // CORE DRILL: a spinning gold cross-head with sparks spraying back
  drill(s, x, y, L, p) {
    const len = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / len, dy = s.vy / len, sp = Math.floor(time * 24) % 2;
    ctx.fillStyle = colorOf(L.trail, p);
    for (let k = 0; k < 3; k++) if (Math.random() < 0.7) ctx.fillRect(Math.round(x - dx * (3 + k * 2) + rnd(-2, 2) * dy), Math.round(y - dy * (3 + k * 2) - rnd(-2, 2) * dx), 1, 1);
    ctx.fillStyle = colorOf(L.mid, p);
    if (sp) { ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); } else { ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1); ctx.fillRect(x - 1, y + 1, 1, 1); ctx.fillRect(x + 1, y + 1, 1, 1); ctx.fillRect(x - 2, y - 2, 1, 1); ctx.fillRect(x + 2, y - 2, 1, 1); ctx.fillRect(x - 2, y + 2, 1, 1); ctx.fillRect(x + 2, y + 2, 1, 1); }
    ctx.fillStyle = colorOf(L.head, p); ctx.fillRect(x, y, 1, 1);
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
function drawNovaAfterimages() {
  if (!novaAfterimages.length) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const q of novaAfterimages) {
    const fade = Math.max(0, q.life / q.maxLife);
    ctx.globalAlpha = fade * 0.78;
    ctx.fillStyle = q.color;
    const h = q.size >> 1;
    ctx.fillRect(Math.round(q.x) - h, Math.round(q.y) - h + TOP, q.size, q.size);
  }
  ctx.restore();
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
  const starCol = p.star || STAR_COLOR;
  for (const s of starList) {
    const on = Math.sin(time * 2 + s.tw) > -0.6;
    if (!on) continue;
    ctx.fillStyle = s.b ? "#ffffff" : starCol;
    ctx.fillRect(s.x, s.y + TOP, 1, 1);
  }
  for (const r of rockList) (r.size === SMALL ? drawAt : drawWrapped)(rockSprite(ROCK_SIZES[r.size], r.seed, Math.floor(r.spin), r.iron && r.flash <= 0 ? ironPal(p) : p), r.x, r.y);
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
    if (raidersLeft > 0) text("RAIDERS " + raidersLeft, 3, by - 1, "#888888");
    const gt = (gemPurse > 0 ? "GEMS " + gemPurse + (haulMult() > 1 ? " " + haulText() : "") : "") + (pursePart.length ? (gemPurse > 0 ? " " : "") + "PARTS " + pursePart.length : "");
    if (gt) text(gt, raidersLeft > 0 ? 7 + ("RAIDERS " + raidersLeft).length * 4 : 3, by - 1, p.gem);   // spend them at Supply Depots
    if (!paths && !slide) {                          // the sector you are in and its score multiplier
      const t = (area.short || area.name) + " " + mulText(sector.score);
      text(t, FW / 2, by - 1, area.col, 1, "center");
      for (let k = 0; k < areaHeat.length; k++) drawHeatPip(Math.round(FW / 2 + t.length * 2) + 2 + k * 5, by - 1, areaHeat[k]);
    }
  }
}

function draw() {
  const p = pal();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, FW, FH);

  drawEventBack();                                 // b38: a sector event under the meteors (game/events.js)
  if (slide) drawSlideLayers(drawLayer);           // the sector change: two fields side by side (game/paths.js)
  else drawLayer(stars, rocks, p, 0, 0);
  if (paths && !paths.autoDepot) drawGates();          // before a boss the ship heads to the depot first
  if (depot) drawStation();                        // a Supply Depot stop (game/depot.js)
  for (const g of gems) {
    if (g.life < 1.5 && Math.floor(time * 10) % 2) continue;
    if (g.crate) { drawCrate(g); continue; }         // b41: a salvage crate (a ship part)
    drawWrapped(sprite("gem", p, false), g.x, g.y);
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
    const enemyAnim = e.kind === "manta" || e.kind === "needle" ? Math.floor(time * 10) % 2 : anim;
    const img = sprite((R.sprite || e.kind) + enemyAnim, p, R.flip ? e.vx < 0 : false);
    const ey = e.escort ? e.y : wrapY(e.y), A = e.elite ? AFFIX[e.elite] : null, ea = A ? eliteAlpha(e) : 1;
    if (A) {                                       // an elite: a ring in its affix's color (SHIELDED: solid while the shield holds)
      ctx.globalAlpha = ea;
      if (A.hp && e.hp > raiderDef(e.kind).hp) pixRing(e.x, ey, enemyRadius(e) + 3, Math.floor(time * 6) % 2 ? "#ffffff" : A.col, 24);
      else if (Math.floor(time * 8 + e.x) % 3) pixRing(e.x, ey, enemyRadius(e) + 2, A.col, 14);
    }
    if (e.cmd && ea > 0.5) {                       // a formation COMMANDER: a gold chevron over it
      ctx.fillStyle = Math.floor(time * 4) % 2 ? "#ffffff" : "#ffd23a";
      const cx = Math.round(e.x), cy = Math.round(ey - enemyRadius(e) - 6) + TOP;
      ctx.fillRect(cx - 2, cy + 1, 1, 1); ctx.fillRect(cx - 1, cy, 3, 1); ctx.fillRect(cx + 2, cy + 1, 1, 1);
    }
    ctx.globalAlpha = (e.flash > 0 ? 0.4 : 1) * ea * (e.broken > 0 && Math.floor(time * 10) % 2 ? 0.5 : 1);    // a Warden flickers when a shot dents it; a CLOAKED elite is see-through; a broken wingman blinks
    ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(ey - img.height / 2) + TOP);
    ctx.globalAlpha = 1;
    if (e.tell) pixRing(e.x, ey, enemyRadius(e) + 2 + (Math.floor(time * 16) % 2), "#ffffff", 12);   // an early Needle about to fire: a flashing white ring
  }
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
  for (const f of flitters) {
    if (f.age < FLIT_SAFE && Math.floor(time * 16) % 2) continue;     // flickers while it enters
    drawWrapped(sprite("flit" + (Math.floor(f.ph * 1.5) % 2), p, f.vx < 0), f.x, f.y);
  }
  drawNovaAfterimages();
  for (const s of shots) drawShot(s, p);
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
    ctx.fillStyle = Math.floor(time * 16) % 2 ? "#ffffff" : raiderCol(s.k, p);
    ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y) + TOP, 3, 1);
    ctx.fillRect(Math.round(s.x), Math.round(s.y) - 1 + TOP, 1, 3);
  }
  if (ship && ship.alive && (state === "play") && ship.warping <= 0) {
    const blink = ship.inv > 0 && Math.floor(time * 12) % 2;
    if (ship.thrust > 0 && !blink) {
      const bx = ship.x - Math.sin(ship.a) * 6, by = ship.y + Math.cos(ship.a) * 6;
      const thrust = clamp(ship.thrust, 0, 1);
      const pulse = 0.5 + 0.5 * Math.sin(time * 34);
      const flick = Math.floor(time * 34) % 2;
      const flame = PALETTE.colors.flame.map(c => colorOf(c, p));
      const dx = -Math.sin(ship.a), dy = Math.cos(ship.a);
      const px = Math.cos(ship.a), py = Math.sin(ship.a);
      const length = 3 + Math.round(thrust * 4) + (flick && thrust > 0.7 ? 1 : 0);

      // Broad, hot engine root, tucked just beneath the hull.
      ctx.fillStyle = flame[0];
      ctx.fillRect(Math.round(bx), Math.round(by) + TOP, 2, 2);

      // A tapered pixel plume: white-hot near the nozzle, violet at the tip.
      for (let k = 1; k <= length; k++) {
        const spread = k < 3 ? 1 : k < 5 && pulse > 0.42 ? 1 : 0;
        const fx = Math.round(bx + dx * (k + 1)), fy = Math.round(by + dy * (k + 1)) + TOP;
        ctx.fillStyle = k < 3 ? flame[1] : flame[2];
        ctx.fillRect(fx, fy, 1, 1);
        if (spread) {
          const side = k < 3 ? 1 : (flick ? 1 : -1);
          ctx.fillRect(Math.round(fx + px * side), Math.round(fy + py * side), 1, 1);
          if (k === 2 && thrust > 0.65)
            ctx.fillRect(Math.round(fx - px * side), Math.round(fy - py * side), 1, 1);
        }
      }

      // A small cyan edge flicker makes the exhaust feel energetic without adding glow blur.
      if (thrust > 0.65 && flick) {
        const d = length + 2;
        ctx.fillStyle = flame[0];
        ctx.fillRect(Math.round(bx + dx * d), Math.round(by + dy * d) + TOP, 1, 1);
      }
    }
    if (!blink) drawWrapped(shipSprite(p, ship.a), ship.x, ship.y);
    if (!blink && gunChargedNext(gunWeapon()) && Math.floor(time * 8) % 2) {   // signature shot: the nose glows when the next shot is one
      ctx.fillStyle = gunWeapon().charged.burst || "#ffffff";
      ctx.fillRect(Math.round(ship.x + Math.sin(ship.a) * 6), Math.round(ship.y - Math.cos(ship.a) * 6) + TOP, 1, 1);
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
  for (const q of particles) {
    if (q.tw != null) {                          // a twinkling sparkle: blinks, and shows a little cross while fresh
      if (Math.floor(time * 24 + q.tw) % 3 === 0) continue;
      const x = Math.round(q.x), y = Math.round(q.y) + TOP;
      ctx.fillStyle = q.color; ctx.fillRect(x, y, 1, 1);
      if (q.life > 0.45 && Math.floor(time * 12 + q.tw) % 2) { ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x, y + 1, 1, 1); }
      continue;
    }
    ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x), Math.round(q.y) + TOP, 1, 1);
  }
  for (const q of popups) if (!q.m) text(q.text, q.x, Math.round(q.y) + TOP, "#ffffff", 1, "center");
  for (const q of popups) if (q.m) drawMedalPopup(q);    // medals over the kills, on top of the plain "+score" popups

  if (boss && state !== "title") {               // the Harrow's hull bar, under the second row
    const bw = 100, bx = Math.round(FW / 2 - bw / 2), by = TOP + 10;
    ctx.fillStyle = "#333333"; ctx.fillRect(bx, by, bw, 3);
    const bc = (ENEMY_COL[boss.kind] || ENEMY_COL.boss)[0], lab = bossDef().short;
    ctx.fillStyle = boss.hp < boss.max / 2 ? "#ffffff" : bc; ctx.fillRect(bx, by, Math.round(bw * clamp(boss.hp / boss.max, 0, 1)), 3);
    text(lab, bx - 2 - lab.length * 4, by - 1, bc);   // hull bar label
  }
  // warp cooldown bar under the HUD
  if (state === "play" && ship && warpTimer > 0) {
    ctx.fillStyle = p.hud;
    ctx.fillRect(FW / 2 - 15, TOP + 1, Math.round(30 * (1 - warpTimer / warpGap())), 1);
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
    panel(20, 56, 200, 150);
    text("MISSION ENDED", W / 2, 66, p.manta, 3, "center");
    text("SCORE " + score, W / 2, 92, "#ffffff", 2, "center");
    text("REACHED WAVE " + wave, W / 2, 106, "#cccccc", 1, "center");
    if (isBest && Math.floor(time * 3) % 2 === 0) text("NEW HIGH SCORE!", W / 2, 115, p.hud, 1, "center");
    if (medalRun && medalRun.n) text("MEDALS " + medalRun.n + (medalGold() ? "  GOLD " + medalGold() : ""), W / 2, 133, "#ffd23a", 1, "center");
    if (worldBest) text("WORLD #1 " + worldBest.n + "  " + worldBest.s, W / 2, 145, "#62eaff", 1, "center");
    if (goTimer <= 0) {                              // each action has its own button
      prBox(GO_AGAIN.x, GO_AGAIN.y, GO_AGAIN.w, GO_AGAIN.h, "#102a36", "#52e6ff");
      text("PLAY AGAIN", W / 2, GO_AGAIN.y + 6, "#62eaff", 2, "center");
      prBox(GO_SHOP.x, GO_SHOP.y, GO_SHOP.w, GO_SHOP.h, "#0b1725", "#527087");
      text("ARMORY " + prBankN, GO_SHOP.x + GO_SHOP.w / 2, GO_SHOP.y + 6, "#d9e8ff", 1, "center");
      prBox(GO_TITLE.x, GO_TITLE.y, GO_TITLE.w, GO_TITLE.h, "#0b1725", "#527087");
      text("TITLE", GO_TITLE.x + GO_TITLE.w / 2, GO_TITLE.y + 6, "#d9e8ff", 1, "center");
    }
  } else if (paths && paths.autoDepot && state === "play") {
    text("SUPPLY DEPOT AHEAD", W / 2, 44, "#6ffff0", 2, "center");
    text("RESTOCK BEFORE " + bossNext().name, W / 2, 60, "#ffffff", 1, "center");
    if (curText) text(curText, W / 2, 78, PROG.curCol, 1, "center");
  } else if (paths && state === "play") {
    text("CHOOSE YOUR PATH", W / 2, 44, "#ffffff", 2, "center");
    text("FLY INTO A GATE", W / 2, 60, p.hud, 1, "center");
    if (isBossWave(wave + 1)) text(bossNext().name + " WAITS IN EVERY SECTOR", W / 2, 70, (ENEMY_COL[bossKind(wave + 1)] || ENEMY_COL.boss)[0], 1, "center");
    if (curText) text(curText, W / 2, 78, PROG.curCol, 1, "center");
  } else if (depot && state === "play") {
    if (bannerTimer > 0) { text(bannerText, W / 2, 44, "#6ffff0", 2, "center"); text(bannerText2, W / 2, 60, "#ffffff", 1, "center"); }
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
