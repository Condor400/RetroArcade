"use strict";
/* =====================================================================
   Retro Arcade: iPad touch controller, shared by every game.
   ---------------------------------------------------------------------
   A see-through controller drawn over the game screen:
     - a thumb STICK: it anchors where your thumb lands; drag a little
       to steer, farther to throttle up. While you drag it shows the
       anchor, your thumb, the direction and the throttle in real time.
     - a round FIRE button: hold it to fire. A touch anywhere else on its
       half of the screen fires too, so it never needs aiming.
     - small round ability BUTTONS (up to 3) in an arc around FIRE.
   Everything sits small and faint in the two bottom corners, to keep the
   field clear, in landscape and portrait alike. The layout is worked out
   again whenever the screen turns or resizes.
   The player picks which side the stick is on, and its sensitivity, on
   the menu's CONTROLS page (saved on this device).

   A game calls touchInit(cfg) once, with:
     id          its save id (the stick side is saved per game)
     fireLabel   text on the fire button ("FIRE")
     buttons     how many ability buttons (0-3)
     ability(i)  null, or { label, icon: [pixel rows], ready, count, charge 0-1 }
     use(i)      a tap on ability button i
     active()    true while the controller should show and take touches
     colors()    { a, c }: the trim colors (they may change with the level)
     stick       { dead, thrust, full, max, scale }: stick zones in game units
                 and scale (game units per css px of drag at sensitivity 4)
     throttle()  0-1: the throttle the game is applying now (for the meter)
     speed()     optional { frac 0-1, marks: [0-1], mul, hot, px }: the speedometer
                 next to the throttle (mul is the bonus, shown as "X1.5";
                 px the speed in px/s, shown under it)
     fuel()      optional { frac 0-1, low, dry }: a FUEL meter to the left of
                 the throttle (low: orange, dry: blinks red)
     size()      optional: how big the controller is drawn (1 = normal, 2/3 = smaller)
   and then reads touchStick() ({ dx, dy } in game units, or null) and
   touchFireHeld() every frame, and calls touchDraw() every frame.
   touchRole(e) says whether a pointer event landed on a control.
   ===================================================================== */
const PAD_SET_KEY = "arcade.pad";                        // { sens: 0-6 }, every game
const PAD_SENS = [0.5, 0.65, 0.8, 1, 1.25, 1.55, 1.9];   // drag multipliers; 3 = the game's own feel
const PAD_SENS_DEFAULT = 3;
const TOUCH_TOP_BAND = 64;                               // css px along the top the stick area leaves to the menu / speaker buttons
const PAD_GAIN = 0.87;                                   // game units per css px of drag at sensitivity 4
// stick side: "movefire" = stick on the left, buttons on the right; "firemove" = the reverse
const PAD_LAYOUTS = {
  movefire: { name: "STICK LEFT", halves: ["move", "fire"] },
  firemove: { name: "STICK RIGHT", halves: ["fire", "move"] },
};
// controller trim colors (menu SETTINGS page); "auto" follows the game
const CAB_SET_KEY = "arcade.cabinet";
const CAB_TRIMS = { red: "#ff4f4f", orange: "#ff9a3c", gold: "#ffd23f", lime: "#7dff4f", mint: "#4fffc2",
  cyan: "#4fd8ff", blue: "#4f7dff", purple: "#c27dff", pink: "#ff4f9a" };
// little pictures of the stick and the fire button (CONTROLS page)
const CAB_ICON = ["......W......", ".....WWW.....", "....WWWWW....", ".............", "..W..OOO..W..",
  ".WW.OOOOO.WW.", "WWW.OOOOO.WWW", ".WW.OOOOO.WW.", "..W..OOO..W..", ".............",
  "....WWWWW....", ".....WWW.....", "......W......"];
const CAB_FIRE_ICON = ["....DDDDD....", "..DDOOOOODD..", ".DOOWWOOOOOD.", ".DOWWOOOOOOD.", "DOOWOOOOOOOOD",
  "DOOOOOOOOOOOD", "DOOOOOOOOOOOD", "DOOOOOOOOOOOD", ".DOOOOOOOOOD.", ".DDOOOOOOODD.", "..DDDOOODDD..",
  "....DDDDD....", "............."];

const readJSON = (k, d) => { try { const o = JSON.parse(localStorage.getItem(k) || "null"); return o && typeof o === "object" && !Array.isArray(o) ? o : d; } catch (e) { return d; } };
function cabSettings() { return readJSON(CAB_SET_KEY, {}); }

const touch = {
  cfg: null,
  stick: null,          // { id, cx, cy (finger, css px), x, y, ax, ay (game units) }
  fire: new Set(),      // pointer ids holding FIRE
  rects: null,          // { stick, fire (touch areas), home (where the stick is drawn), slots: [] (hit boxes),
                        //   fireBtn, slotBtns: [] ({ cx, cy, r } as drawn), flip } in css px
  overlay: null, L: null, u: 2, key: "",
  set: readJSON(PAD_SET_KEY, {}),
  side: null,
};
const padLayoutKey = () => "arcade." + (touch.cfg ? touch.cfg.id : "game") + ".pad";
const padLayoutList = () => Object.keys(PAD_LAYOUTS);
function padLayoutName() { return PAD_LAYOUTS[touch.side] ? touch.side : "movefire"; }
const padHalves = () => PAD_LAYOUTS[padLayoutName()].halves;
function padSetLayout(name) {
  if (!PAD_LAYOUTS[name]) return;
  touch.side = name;
  try { localStorage.setItem(padLayoutKey(), name); } catch (e) {}
  touchReset(); touchLayout();
}
function padSensStep() { const i = touch.set.sens; return Number.isInteger(i) && i >= 0 && i < PAD_SENS.length ? i : PAD_SENS_DEFAULT; }
function padSetSens(i) {
  touch.set = Object.assign({}, touch.set, { sens: clamp(i, 0, PAD_SENS.length - 1) });
  try { localStorage.setItem(PAD_SET_KEY, JSON.stringify(touch.set)); } catch (e) {}
}
const cabSlotCount = () => touch.cfg ? clamp(touch.cfg.buttons | 0, 0, 3) : 0;
// game units moved per css px of finger travel
// a smaller controller (touch.k < 1) also has a shorter stick throw, so it reaches full at the same point of its ring
const touchGain = () => PAD_GAIN * PAD_SENS[padSensStep()] * ((touch.cfg && touch.cfg.stick && touch.cfg.stick.scale) || 1) / (touch.k || 1);

function touchInit(cfg) {
  touch.cfg = cfg;
  try { touch.side = localStorage.getItem(padLayoutKey()); } catch (e) {}
  const c = document.createElement("canvas");
  c.style.cssText = "position:fixed;left:0;top:0;z-index:2;pointer-events:none;image-rendering:pixelated";
  document.body.appendChild(c);
  touch.overlay = c;
  touch.L = document.createElement("canvas");
  window.addEventListener("pointerdown", touchDown, { capture: true, passive: false });
  window.addEventListener("pointermove", touchMove, { capture: true });
  window.addEventListener("pointerup", touchUp, true);
  window.addEventListener("pointercancel", touchUp, true);
  window.addEventListener("blur", touchReset);
  document.addEventListener("visibilitychange", touchReset);
}
const touchOn = () => !!touch.cfg && !window.arcadeMenuOpen && (!touch.cfg.active || !!touch.cfg.active());
function touchReset() { touch.stick = null; touch.fire.clear(); touch.key = ""; }
const inRect = (r, x, y) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
// which control a pointer event is on: "slot0".."slot2", "fire", "move" or null
function touchRole(e) {
  if (!touchOn() || !touch.rects) return null;
  const R = touch.rects, x = e.clientX, y = e.clientY;
  for (let i = 0; i < R.slots.length; i++) if (inRect(R.slots[i], x, y)) return "slot" + i;
  if (inRect(R.fire, x, y)) return "fire";
  if (inRect(R.stick, x, y)) return "move";
  return null;
}
function touchDown(e) {
  const role = touchRole(e);
  if (!role) return;
  e.stopImmediatePropagation(); e.preventDefault();      // controls never reach the game's own tap handling
  if (role === "fire") touch.fire.add(e.pointerId);
  else if (role === "move") {
    if (touch.stick) return;                               // one stick finger at a time
    touch.stick = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0, ax: 0, ay: 0 };
  } else {
    const i = +role.slice(4), a = touchAbility(i);
    if (a && a.ready !== false) { try { touch.cfg.use(i); } catch (err) {} }
  }
  touchDraw();
}
function touchMove(e) {
  const s = touch.stick;
  if (!s || e.pointerId !== s.id) return;
  const k = touchGain();
  s.x += (e.clientX - s.cx) * k; s.y += (e.clientY - s.cy) * k;
  s.cx = e.clientX; s.cy = e.clientY;
  const max = touch.cfg.stick.max, dx = s.x - s.ax, dy = s.y - s.ay, len = Math.hypot(dx, dy);
  if (len > max) { s.ax = s.x - dx / len * max; s.ay = s.y - dy / len * max; }   // the anchor follows behind the thumb
}
function touchUp(e) {
  if (touch.stick && e.pointerId === touch.stick.id) touch.stick = null;
  touch.fire.delete(e.pointerId);
}
// the stick: { dx, dy, len } in game units from the anchor, or null when no thumb is on it
function touchStick() {
  const s = touch.stick;
  if (!s || !touchOn()) return null;
  const dx = s.x - s.ax, dy = s.y - s.ay;
  return { dx, dy, len: Math.hypot(dx, dy) };
}
const touchFireHeld = () => touchOn() && touch.fire.size > 0;
function touchAbility(i) { try { const a = touch.cfg.ability(i); return a && typeof a === "object" ? a : null; } catch (e) { return null; } }

// Work out where everything goes, in css px, for this screen and orientation.
// Kept small and in the bottom corners so the field stays clear:
//   - the stick rests in one corner, with its meters along the screen edge; the area
//     that takes a stick thumb is that whole half of the screen (below the top band).
//   - FIRE is a round button in the other corner, with the ability buttons in an arc
//     around it. FIRE also takes a touch anywhere else on its half, so it is easy to
//     hit without looking; the ability buttons are checked first, so they always win.
const PAD_FIRE_R = 54;                                      // css px: FIRE's drawn radius
const PAD_SLOT_R = 32;                                      // css px: an ability button's drawn radius
const PAD_SLOT_HIT = 8;                                     // css px of extra hit area around an ability button
function touchLayout() {
  if (!touch.cfg) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  const sf = (typeof screenGeo !== "undefined" && screenGeo) || { sT: 0, sR: 0, sB: 0, sL: 0 };
  const land = vw > vh * 1.05, n = cabSlotCount(), topBand = sf.sT + TOUCH_TOP_BAND;
  // landscape: the controls sit down in the bottom corners, over the home-bar inset
  // (taps there are fine; Connor, Dec 2026, on the iPhone Duo)
  // cfg.size(): how big the controller is drawn (1 = normal; smaller on small screens)
  const k = Math.max(0.4, Math.min(1.5, (touch.cfg.size && touch.cfg.size()) || 1));
  touch.k = k;
  const m = Math.round(12 * k);
  const left = sf.sL + m, right = vw - sf.sR - m, bottom = vh - (land ? 0 : sf.sB) - m;
  const half = Math.round(vw / 2);
  // the stick's drawn home: meters along the edge, the resting stick just inside them
  const home = { x: left, y: bottom - Math.round(200 * k), w: Math.round(300 * k), h: Math.round(200 * k) };
  const stick = { x: 0, y: topBand, w: half, h: vh - topBand };
  // FIRE in the corner, abilities spread on a quarter arc from beside it to above it
  const fr = Math.round(PAD_FIRE_R * k), sr = Math.round(PAD_SLOT_R * k), fcx = right - fr - 6, fcy = bottom - fr - 6;
  const fireBtn = { cx: fcx, cy: fcy, r: fr };
  const dist = fr + sr + Math.round(12 * k), slots = [], slotBtns = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (n === 1 ? 1.25 : 1.17 + 0.33 * i / (n - 1));   // ~210 deg (up-left of FIRE) .. 270 deg (above it)
    const cx = Math.round(fcx + Math.cos(a) * dist), cy = Math.round(fcy + Math.sin(a) * dist);
    slotBtns.push({ cx, cy, r: sr });
    const h = sr + PAD_SLOT_HIT;
    slots.push({ x: cx - h, y: cy - h, w: h * 2, h: h * 2 });
  }
  const fire = { x: vw - half, y: topBand, w: half, h: vh - topBand };
  if (padHalves()[0] === "fire") {                          // stick on the right: mirror
    const mirror = r => { r.x = vw - r.x - r.w; };
    const mirrorC = c => { c.cx = vw - c.cx; };
    mirror(stick); mirror(home); mirror(fire); slots.forEach(mirror);
    mirrorC(fireBtn); slotBtns.forEach(mirrorC);
  }
  const flip = padHalves()[0] === "fire";
  touch.rects = { stick, home, fire, slots, fireBtn, slotBtns, flip, land };
  const dpr = Math.min(window.devicePixelRatio || 1, 3), c = touch.overlay;
  c.width = Math.round(vw * dpr); c.height = Math.round(vh * dpr);
  c.style.width = vw + "px"; c.style.height = vh + "px";
  touch.u = 2 * k;                                          // one controller pixel = 2 css px (x size)
  touch.L.width = Math.ceil(vw / touch.u); touch.L.height = Math.ceil(vh / touch.u);
  touch.key = "";
  touchDraw();
}

// Draw the controller. Cheap to call every frame: it only repaints when something it shows has changed.
function touchDraw() {
  const c = touch.overlay, R = touch.rects;
  if (!c || !R) return;
  const on = touchOn();
  let col = { a: "#62eaff", c: "#62eaff" };
  try { col = touch.cfg.colors(); } catch (e) {}
  const trim = CAB_TRIMS[cabSettings().trim];
  const hue = trim || col.c;
  const st = touchStick(), thr = st ? clamp(+(touch.cfg.throttle && touch.cfg.throttle()) || 0, 0, 1) : 0;
  let spd = null;
  try { spd = touch.cfg.speed ? touch.cfg.speed() : null; } catch (e) {}
  const slots = R.slots.map((r, i) => touchAbility(i));
  let fuel = null;
  try { fuel = touch.cfg.fuel ? touch.cfg.fuel() : null; } catch (e) {}
  const blink = Math.floor(performance.now() / 180) % 2;
  const key = [on, hue, R.home.x, R.home.y, c.width, st ? [Math.round(st.dx), Math.round(st.dy), Math.round(touch.stick.cx), Math.round(touch.stick.cy), Math.round(thr * 20)].join() : "-",
    touch.fire.size, fuel ? Math.round(fuel.frac * 40) + (fuel.dry ? "d" + blink : fuel.low ? "l" : "") : "-", spd ? Math.round(spd.frac * 40) + "/" + spd.mul + "/" + Math.round(spd.px || 0) : "-", JSON.stringify(slots.map(a => a && [a.label, a.ready, a.count, Math.round((a.charge || 0) * 20)]))].join("|");
  if (key === touch.key) return;
  touch.key = key;
  const O = c.getContext("2d");
  O.setTransform(1, 0, 0, 1, 0, 0); O.clearRect(0, 0, c.width, c.height);
  if (!on) return;
  const u = touch.u, L = touch.L, g = L.getContext("2d");
  g.clearRect(0, 0, L.width, L.height);
  const U = r => ({ x: Math.round(r.x / u), y: Math.round(r.y / u), w: Math.round(r.w / u), h: Math.round(r.h / u) });

  // ---- the stick: no frame around its zone; it rests at home and follows the thumb ----
  const sz = U(R.home), S = touch.cfg.stick, k = touchGain() * u;   // k: game units per controller pixel
  // FUEL / THR / SPD meters along the screen edge, the resting stick just inside them
  const meterW = 42, sr = S.max / k;
  const meterX = R.flip ? sz.x + sz.w - 2 - meterW : sz.x + 2;
  let zone = 0;
  if (!st) {                                               // idle: the stick waits beside the meters, faint
    const hx = R.flip ? meterX - 8 - sr : meterX + meterW + 8 + sr, hy = sz.y + sz.h / 2;
    g.globalAlpha = 0.18; pixelCircle(g, hx, hy, sr, "#ffffff");
    g.globalAlpha = 0.3;
    pixelSlab(g, Math.round(hx) - 5, Math.round(hy) - 5, 11, 11, "#ffffff");
    pixelSlab(g, Math.round(hx) - 3, Math.round(hy) - 3, 7, 7, "#000000");
    pixelSlab(g, Math.round(hx) - 2, Math.round(hy) - 2, 5, 5, hue);
    g.globalAlpha = 1;
  } else {
    // live: anchor ring, zones, thumb, direction
    const fx = touch.stick.cx / u, fy = touch.stick.cy / u;  // thumb
    const ax = fx - st.dx / k, ay = fy - st.dy / k;          // anchor
    zone = st.len <= S.dead ? 0 : st.len <= S.thrust ? 1 : 2;   // 0 dead, 1 steering, 2 steering + throttle
    g.globalAlpha = 0.5; pixelCircle(g, ax, ay, S.max / k, "#ffffff");
    g.globalAlpha = 0.35; pixelCircle(g, ax, ay, S.thrust / k, hue); pixelCircle(g, ax, ay, S.dead / k, "#888888");
    g.globalAlpha = 0.9;
    if (zone) pixelLine(g, ax, ay, fx, fy, zone === 2 ? hue : "#ffffff");
    if (zone) {                                            // an arrowhead pointing where the ship turns
      const a = Math.atan2(st.dy, st.dx), r = S.max / k + 4, hx = ax + Math.cos(a) * r, hy = ay + Math.sin(a) * r;
      for (let i = 0; i < 4; i++) for (let j = -i; j <= i; j++)
        { g.fillStyle = hue; g.fillRect(Math.round(hx - Math.cos(a) * i - Math.sin(a) * j), Math.round(hy - Math.sin(a) * i + Math.cos(a) * j), 1, 1); }
    }
    g.globalAlpha = 1;
    pixelSlab(g, Math.round(ax) - 1, Math.round(ay) - 1, 3, 3, "#888888");                     // anchor dot
    pixelSlab(g, Math.round(fx) - 5, Math.round(fy) - 5, 11, 11, zone === 2 ? hue : "#ffffff"); // thumb
    pixelSlab(g, Math.round(fx) - 3, Math.round(fy) - 3, 7, 7, "#000000");
    pixelSlab(g, Math.round(fx) - 2, Math.round(fy) - 2, 5, 5, zone === 2 ? hue : "#ffffff");
  }
  // throttle and speed meters, side by side; they stay put while the stick moves
  {
    const mw = 6, mh = Math.min(sz.h - 48, 52), my = sz.y + 22;
    const meter = (x, frac, color, marks) => {
      g.globalAlpha = 0.55;
      pixelSlab(g, x, my, mw, mh, "rgba(0,0,0,0.6)"); pixelFrame(g, x, my, mw, mh, "#888888");
      const fh = Math.round((mh - 4) * clamp(frac, 0, 1));
      if (fh > 0) { g.fillStyle = color; g.fillRect(x + 2, my + mh - 2 - fh, mw - 4, fh); }
      g.fillStyle = "#000000";
      for (const f of marks || []) g.fillRect(x + 1, my + mh - 2 - Math.round((mh - 4) * Math.min(1, f)), mw - 2, 1);
      g.globalAlpha = 1;
    };
    // with a fuel meter: FUEL, THR, SPD packed a little closer
    const fx = meterX, tx = fuel ? meterX + 18 : meterX, sx = fuel ? meterX + 36 : meterX + 22;
    const drawLbl = (...a) => { g.globalAlpha = 0.6; drawText(g, ...a); g.globalAlpha = 1; };   // labels a little dim
    if (fuel) {
      const fc = fuel.dry ? (blink ? "#ff4040" : "#802020") : fuel.low ? "#ff8a3a" : hue;
      meter(fx, fuel.frac, fc);
      drawLbl("FUEL", fx + mw / 2, my - 9, fuel.dry ? fc : "#888888", 1, "center");
      drawLbl(fuel.dry ? "DRY" : Math.round(fuel.frac * 100) + "%", fx + mw / 2, my + mh + 4, fuel.dry || fuel.low ? fc : "#888888", 1, "center");
    }
    meter(tx, thr, hue);
    drawLbl("THR", tx + mw / 2, my - 9, "#888888", 1, "center");
    drawLbl(Math.round(thr * 100) + "%", tx + mw / 2, my + mh + 4, thr > 0 ? hue : "#888888", 1, "center");
    if (st && zone) drawLbl(["", "STEER", "THRUST"][zone], tx + mw / 2, my - 18, "#ffffff", 1, "center");
    if (spd) {
      const c2 = spd.hot ? "#ffffff" : spd.mul > 1 ? hue : "#777777";
      meter(sx, spd.frac, c2, spd.marks);
      drawLbl("SPD", sx + mw / 2, my - 9, "#888888", 1, "center");
      drawLbl(spd.mul > 1 ? "X" + spd.mul : "X1", sx + mw / 2, my + mh + 4, spd.mul > 1 ? c2 : "#888888", 1, "center");
      if (spd.px != null) {                                // the speed itself, small, under the bonus
        drawLbl(String(Math.round(spd.px)), sx + mw / 2, my + mh + 12, "#cccccc", 1, "center");
        drawLbl("PX/S", sx + mw / 2, my + mh + 19, "#666666", 1, "center");
      }
    }
  }

  // ---- FIRE: a round button in the corner (a touch anywhere on its half also fires) ----
  const C = b => ({ x: b.cx / u, y: b.cy / u, r: b.r / u });
  const fb = C(R.fireBtn), held = touch.fire.size > 0;
  g.globalAlpha = held ? 0.16 : 0.06; touchDisc(g, fb.x, fb.y, fb.r, held ? hue : "#ffffff");
  g.globalAlpha = held ? 0.6 : 0.3; pixelCircle(g, fb.x, fb.y, fb.r, held ? hue : "#ffffff");
  g.globalAlpha = held ? 0.45 : 0.25;
  drawIcon(g, CAB_FIRE_ICON, Math.round(fb.x - 6), Math.round(fb.y - 10), 1, hue);
  drawText(g, touch.cfg.fireLabel || "FIRE", fb.x, Math.round(fb.y + 5), "#ffffff", 1, "center");
  g.globalAlpha = 1;

  // ---- ability buttons: small rounds in an arc around FIRE ----
  R.slotBtns.forEach((b, i) => {
    const r = C(b), a = slots[i], ready = !!a && a.ready !== false;
    g.globalAlpha = ready ? 0.14 : 0.05; touchDisc(g, r.x, r.y, r.r, ready ? hue : "#ffffff");
    g.globalAlpha = ready ? 0.8 : 0.22; pixelCircle(g, r.x, r.y, r.r, ready ? hue : "#ffffff");
    if (a && !ready && a.charge != null) {                 // recharging: the ring fills clockwise from the top
      g.globalAlpha = 0.7; touchArc(g, r.x, r.y, r.r, clamp(a.charge, 0, 1), hue);
    }
    g.globalAlpha = ready ? 0.6 : 0.25;
    if (a && Array.isArray(a.icon)) {
      const sc = a.icon.length <= 8 ? 2 : 1, iw = a.icon[0].length * sc, ih = a.icon.length * sc;
      drawIcon(g, a.icon, Math.round(r.x - iw / 2), Math.round(r.y - ih / 2 - 3), sc, ready ? hue : "#888888");
    }
    if (a && a.label) drawText(g, a.label, r.x, Math.round(r.y + r.r - 9), ready ? "#ffffff" : "#888888", 1, "center");
    if (a && a.count > 1) drawText(g, String(a.count), Math.round(r.x + r.r * 0.75), Math.round(r.y - r.r * 0.95), "#ffffff", 1, "center");
    g.globalAlpha = 1;
  });

  O.imageSmoothingEnabled = false;
  O.drawImage(L, 0, 0, L.width * u * (c.width / (window.innerWidth || 1)), L.height * u * (c.height / (window.innerHeight || 1)));
}
// a filled pixel disc
function touchDisc(g, cx, cy, r, color) {
  g.fillStyle = color;
  for (let y = -Math.floor(r); y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r - y * y));
    g.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}
// part of a pixel ring, clockwise from the top, frac 0-1 of the way round
function touchArc(g, cx, cy, r, frac, color) {
  g.fillStyle = color;
  const n = Math.max(8, Math.round(r * 6.3 * frac));
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + i / n * frac * Math.PI * 2;
    g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
  }
}
// pixel-row art: "W" white, "C"/"O" the color, "D" the color darkened, "." empty
function drawIcon(g, rows, x, y, sc, color) {
  const dark = mixHex(color, "#000000", 0.45);
  rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === ".") return;
    g.fillStyle = ch === "W" ? "#ffffff" : ch === "D" ? dark : color;
    g.fillRect(x + rx * sc, y + ry * sc, sc, sc);
  }));
}
