try { localStorage.removeItem("arcade.layout"); } catch (e) {}   // the old fold switch's setting
// shared cabinet settings, picked on the game menu's SETTINGS page and kept in
// arcade.cabinet for every game: trim colour (auto = the wave palette), bezel, backdrop
const CAB_SET_KEY = "arcade.cabinet";
const CAB_TRIMS = { red: "#ff4f4f", orange: "#ff9a3c", gold: "#ffd23f", lime: "#7dff4f", mint: "#4fffc2",
  cyan: "#4fd8ff", blue: "#4f7dff", purple: "#c27dff", pink: "#ff4f9a" };
const CAB_BEZELS = { graphite: ["#3a3a42", "#1c1c22", "#2c2c34"], chrome: ["#f4f4fa", "#6c6c78", "#c4c4d0"],
  gold: ["#ffe7a0", "#9a6a08", "#e0b040"], wood: ["#a06a36", "#3e2410", "#7a4c22"], black: ["#1a1a1a", "#000000", "#0c0c0c"] };
function cabSettings() {
  try { const o = JSON.parse(localStorage.getItem(CAB_SET_KEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; }
  catch (e) { return {}; }
}
// ----- the touchpad's halves and the CONTROLS settings -----
const PAD_SET_KEY = "arcade.pad";                    // shared by every game: { sens: 0-6 }
const PAD_SENS = [0.5, 0.65, 0.8, 1, 1.25, 1.55, 1.9];   // drag multipliers; 3 = the game's own feel
const PAD_SENS_DEFAULT = 3;
const PAD_LAYOUTS = {                                // [left half, right half]
  pad: { name: "ONE PAD", halves: ["pad", "pad"] },
  movefire: { name: "PAD + BUTTON", halves: ["move", "fire"] },
  firemove: { name: "BUTTON + PAD", halves: ["fire", "move"] },
};
const padLayoutKey = () => "arcade." + GAME_ID + ".pad";
function padLayoutList() {
  try { const l = (CAB.pad && CAB.pad.layouts || ["pad"]).filter(k => PAD_LAYOUTS[k]); return l.length ? l : ["pad"]; }
  catch (e) { return ["pad"]; }
}
let padSet = (() => {
  try { const o = JSON.parse(localStorage.getItem(PAD_SET_KEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; }
  catch (e) { return {}; }
})();
let padLayoutCur = (() => { try { return localStorage.getItem(padLayoutKey()); } catch (e) { return null; } })();
function padLayoutName() { const l = padLayoutList(); return l.includes(padLayoutCur) ? padLayoutCur : l[0]; }
// a saved layout this game no longer offers (e.g. ONE PAD in a PAD + BUTTON game) becomes the default
if (padLayoutCur && !padLayoutList().includes(padLayoutCur)) {
  padLayoutCur = padLayoutList()[0];
  try { localStorage.setItem(padLayoutKey(), padLayoutCur); } catch (e) {}
}
// a PAD + BUTTON layout gives the pad about 2/3 of the controller and the button side 1/3
const PAD_MOVE_SHARE = 2 / 3;
const padHalves = () => PAD_LAYOUTS[padLayoutName()].halves;
function padSensStep() { const i = padSet.sens; return Number.isInteger(i) && i >= 0 && i < PAD_SENS.length ? i : PAD_SENS_DEFAULT; }
const cabSens = () => PAD_SENS[padSensStep()];
// Finger drag is measured in css px (close to a fixed physical distance), never
// against the size of the screen or the pad, so the same thumb travel moves the
// same distance on iPhone and iPad. About 4 cm of thumb travel crosses the field.
const PAD_GAIN = 0.87;                               // logical px per css px of drag at sensitivity 4
const PAD_CARRY = 60;                                // drag over a game's top speed waits here (logical px)
const cabDrag = cssPx => cssPx * PAD_GAIN * cabSens();
// one frame of touch movement, capped at maxSpeed (logical px/s); the rest is
// carried (up to PAD_CARRY) so the ship catches up instead of jumping
function cabCapMove(dx, dy, maxSpeed, dt) {
  const m = maxSpeed * dt, len = Math.hypot(dx, dy);
  if (len <= m) return { x: dx, y: dy, rx: 0, ry: 0 };
  const k = m / len, rx = dx - dx * k, ry = dy - dy * k, rl = Math.hypot(rx, ry), c = rl > PAD_CARRY ? PAD_CARRY / rl : 1;
  return { x: dx * k, y: dy * k, rx: rx * c, ry: ry * c };
}
function padSetLayout(name) {
  if (!PAD_LAYOUTS[name]) return;
  padLayoutCur = name;
  try { localStorage.setItem(padLayoutKey(), name); } catch (e) {}
  padDown.clear(); cabLight();
  cabKey = ""; cabDraw();
}
function padSetSens(i) {
  padSet = Object.assign({}, padSet, { sens: clamp(i, 0, PAD_SENS.length - 1) });
  try { localStorage.setItem(PAD_SET_KEY, JSON.stringify(padSet)); } catch (e) {}
}
const cabBg = document.createElement("canvas");
cabBg.style.cssText = "position:fixed;left:0;top:0;z-index:0;pointer-events:none";
document.body.insertBefore(cabBg, document.body.firstChild);
cvs.style.position = "fixed"; cvs.style.zIndex = "1";
const cabSafe = document.createElement("div");
cabSafe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
  "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
document.body.appendChild(cabSafe);
let cabButtons = [];             // the custom deck's buttons, in css px
let cabHalfRects = [];           // the touchpad's two halves, in css px (empty while a deck shows)
let cabHapRects = [];            // fire buttons on the pad: they get a haptic switch
window.addEventListener("pointerdown", e => {
  if (window.arcadeMenuOpen) return;            // the game menu takes every tap while it is open
  const b = cabButtons.find(b => e.clientX >= b.x && e.clientX < b.x + b.w && e.clientY >= b.y && e.clientY < b.y + b.h);
  if (!b) return;
  e.stopImmediatePropagation();
  if (!(e.target && e.target.dataset && e.target.dataset.hap)) e.preventDefault();   // a haptic switch must still toggle
  try { unlockAudio(); } catch (err) {}
  try { b.on(e); } catch (err) {}
  cabDraw();
}, { capture: true, passive: false });
function cabDeck() { try { return CAB.deck ? CAB.deck() : null; } catch (e) { return null; } }
// ability slots: how many this game has, and what fills each (null = empty)
const cabSlotCount = () => { const n = CAB.pad && CAB.pad.slots; return Number.isInteger(n) ? clamp(n, 0, 3) : 0; };
function cabSlots() {
  const out = [];
  for (let i = 0; i < cabSlotCount(); i++) {
    let a = null;
    try { a = CAB.ability ? CAB.ability(i) : null; } catch (e) { a = null; }
    out.push(a && typeof a === "object" ? a : null);
  }
  return out;
}
function cabUseSlot(i) {
  if (window.arcadeMenuOpen) return;
  const a = cabSlots()[i];
  if (!a || a.ready === false) return;
  try { if (CAB.useAbility) CAB.useAbility(i); } catch (e) {}
  cabDraw();
}
window.addEventListener("keydown", e => {
  const i = ["1", "2", "3"].indexOf(e.key);
  if (i < 0 || i >= cabSlotCount() || e.repeat) return;
  cabUseSlot(i);
});
function cabHalfAt(x, y) {
  return cabHalfRects.findIndex(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
}
// what a new touch does: "both" (move, and a held finger fires), "move", "fire", or null (not on the pad)
function cabRole(e) {
  if (window.arcadeMenuOpen) return null;
  const i = cabHalfAt(e.clientX, e.clientY);
  if (i < 0) return null;
  const k = padHalves()[i];
  return k === "pad" ? "both" : k;
}
// fingers (and a mouse) down on the pad, by the half they landed on. Raw touch
// events keep this right even where iOS stops a finger's pointer events (a
// finger held on a haptic switch).
const padDown = new Map();
function cabFireHeld() {
  if (window.arcadeMenuOpen) return false;
  const h = padHalves();
  for (const i of padDown.values()) if (h[i] === "fire") return true;
  return false;
}
const cabGlow = [0, 1].map(() => {               // lights a half while a finger is on it
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;z-index:0;pointer-events:none;opacity:0;transition:opacity .12s;display:none;box-sizing:border-box";
  document.body.appendChild(d);
  return d;
});
let cabJoined = false;
function cabLight() {
  const on = [false, false];
  for (const i of padDown.values()) if (i >= 0) on[cabJoined ? 0 : i] = true;
  cabGlow.forEach((d, i) => { d.style.opacity = on[i] ? "1" : "0"; });
}
const padTouch = e => {
  if (e.type === "touchstart" && !window.arcadeMenuOpen)
    for (const t of e.changedTouches) { const i = cabHalfAt(t.clientX, t.clientY); if (i >= 0) padDown.set("t" + t.identifier, i); }
  const live = new Set([...e.touches].map(t => "t" + t.identifier));
  for (const k of [...padDown.keys()]) if (k[0] === "t" && !live.has(k)) padDown.delete(k);
  cabLight();
};
window.addEventListener("touchstart", padTouch, { capture: true, passive: true });
window.addEventListener("touchend", padTouch, { capture: true, passive: true });
window.addEventListener("touchcancel", padTouch, { capture: true, passive: true });
window.addEventListener("pointerdown", e => {
  if (e.pointerType === "touch" || window.arcadeMenuOpen) return;
  const i = cabHalfAt(e.clientX, e.clientY);
  if (i >= 0) { padDown.set("m" + e.pointerId, i); cabLight(); }
}, true);
const padLift = e => { if (padDown.delete("m" + e.pointerId)) cabLight(); };
window.addEventListener("pointerup", padLift, true);
window.addEventListener("pointercancel", padLift, true);
window.addEventListener("blur", () => { padDown.clear(); cabLight(); });
let cabGeo = null, cabKey = "";
let cabTall = 0;                                  // extra screen height (css px) while How to Play fills the cabinet

function cabLayout() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const cs = getComputedStyle(cabSafe);
  const sT = parseFloat(cs.paddingTop) || 0, sR = parseFloat(cs.paddingRight) || 0;
  const sB = parseFloat(cs.paddingBottom) || 0, sL = parseFloat(cs.paddingLeft) || 0;
  const aw = vw - sL - sR, ah = vh - sT - sB;
  const land = vw > vh * 1.05;
  const bez = Math.round(clamp(Math.min(vw, vh) * 0.022, 6, 20));
  const pad = 6;
  // CAB.full = { set(w, h), px }: the game screen covers the whole (safe) screen and
  // the touchpad floats over it, see-through. The pixels keep the size the base
  // W x H screen would get, but never more than px css px each (so a phone and an
  // iPad show characters the same size and the iPad gets a much bigger field);
  // the game resizes its field to w x h in set().
  const full = CAB.full && typeof CAB.full.set === "function" ? CAB.full : null;
  let s;
  if (land) s = Math.min(aw * 0.62 / W, (ah - 2 * bez - 2 * pad) / H);
  else s = Math.min((aw - 2 * bez - 2 * pad) / W, (ah * (1 - CAB_DECK_MIN) - 2 * bez - pad) / H);
  s = Math.max(s, 0.5);
  if (s >= 2) s = Math.floor(s * 4) / 4;
  if (full && full.px > 0) s = Math.min(s, full.px);
  if (full) {
    const fw = Math.max(160, Math.floor(aw / s)), fh = Math.max(160, Math.floor(ah / s));
    if (fw !== cvs.width || fh !== cvs.height) { try { full.set(fw, fh); } catch (e) {} }
  }
  const gw = Math.round(cvs.width * s), gh = Math.round(cvs.height * s);
  const x = Math.round(sL + (aw - gw) / 2);
  const y = full || land ? Math.round(sT + (ah - gh) / 2) : Math.round(sT + pad + bez);
  cvs.style.left = x + "px"; cvs.style.top = y + "px";
  cvs.style.width = gw + "px"; cvs.style.height = gh + "px";
  cabGeo = { vw, vh, sT, sR, sB, sL, s, x, y, gw, gh, bez: full ? 0 : bez, land, full: !!full };
  cabKey = "";
  cabDraw();
}
function resize() { cabLayout(); }

function cabMix(hex, to, k) {                     // blend two #rrggbb colours
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = sh => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return "rgb(" + ch(16) + "," + ch(8) + "," + ch(0) + ")";
}
function cabText(g, str, x, y, color, sc) {       // the 3x5 font onto any canvas
  str = String(str).toUpperCase();
  g.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const f = FONT[str[i]];
    if (!f) continue;
    for (let p = 0; p < 15; p++)
      if (f[p] === "1") g.fillRect(x + i * 4 * sc + (p % 3) * sc, y + Math.floor(p / 3) * sc, sc, sc);
  }
}
const cabTextW = (str, sc) => String(str).length * 4 * sc - sc;
function cabWrap(lines, maxChars) {               // break long lines on spaces
  const out = [];
  for (const line of lines) {
    let cur = "";
    for (const w of line.split(" ")) {
      if (cur && (cur + " " + w).length > maxChars) { out.push(cur); cur = w; }
      else cur = cur ? cur + " " + w : w;
    }
    if (cur) out.push(cur);
  }
  return out;
}
function cabFit(lines, maxW, prefer) {            // biggest text scale whose wrapped lines fit
  for (let sc = prefer; sc >= 1; sc--) {
    const wrapped = cabWrap(lines, Math.floor((maxW + sc) / (4 * sc)));
    if (wrapped.every(l => cabTextW(l, sc) <= maxW)) return { lines: wrapped, sc };
  }
  return { lines: cabWrap(lines, Math.floor(maxW / 4)), sc: 1 };
}
function cabRng(seed) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
function cabRoundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// finger dot with arrows: "drag any way"
const CAB_ICON = ["......W......", ".....WWW.....", "....WWWWW....", ".............", "..W..OOO..W..",
  ".WW.OOOOO.WW.", "WWW.OOOOO.WWW", ".WW.OOOOO.WW.", "..W..OOO..W..", ".............",
  "....WWWWW....", ".....WWW.....", "......W......"];
// a round arcade button: "hold to fire"
const CAB_FIRE_ICON = ["....DDDDD....", "..DDOOOOODD..", ".DOOWWOOOOOD.", ".DOWWOOOOOOD.", "DOOWOOOOOOOOD",
  "DOOOOOOOOOOOD", "DOOOOOOOOOOOD", "DOOOOOOOOOOOD", ".DOOOOOOOOOD.", ".DDOOOOOOODD.", "..DDDOOODDD..",
  "....DDDDD....", "............."];
// one touchpad panel: a dark slab with grip dots and clipped corners, no edge
function cabPadPanel(g, r, col) {
  const { x, y, w, h } = r;
  g.fillStyle = cabMix(col.a, "#000000", 0.84);
  g.fillRect(x + 2, y, w - 4, h); g.fillRect(x, y + 2, w, h - 4); g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = cabMix(col.c, "#000000", 0.62);
  for (let yy = y + 3; yy < y + h - 2; yy += 4)
    for (let xx = x + 3 + ((yy - y) % 8 === 3 ? 0 : 2); xx < x + w - 2; xx += 4) g.fillRect(xx, yy, 1, 1);
}
function cabPadIcon(g, r, kind, col) {
  const art = kind === "fire" ? CAB_FIRE_ICON : CAB_ICON;
  const k = Math.min(r.w, r.h) > 70 ? 3 : 2;
  const iw = art[0].length * k, ih = art.length * k;
  if (iw + 6 > r.w || ih + 6 > r.h) return;
  const ix = Math.round(r.x + (r.w - iw) / 2), iy = Math.round(r.y + (r.h - ih) / 2);
  const dark = cabMix(col.a, "#000000", 0.45);
  art.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === ".") return;
    g.fillStyle = ch === "O" ? col.a : ch === "D" ? dark : "#ffffff";
    g.fillRect(ix + rx * k, iy + ry * k, k, k);
  }));
}

// CAB.full: the touchpad floats over the game screen, see-through: a band along
// the bottom (portrait) or the two bottom corners (landscape)
let cabOv = null;
const CAB_SEE = 0.16, CAB_SEE_ICON = 0.2;           // how much the controls' outlines and icons show (almost invisible)
// one see-through control: a thin rounded outline, matching for the pad, the button and the slots
function cabSeeFrame(g, r, color) {
  const { x, y, w, h } = r;
  g.fillStyle = color;
  g.fillRect(x + 2, y, w - 4, 1); g.fillRect(x + 2, y + h - 1, w - 4, 1); g.fillRect(x, y + 2, 1, h - 4); g.fillRect(x + w - 1, y + 2, 1, h - 4);
  g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1); g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1);
}
// an icon as an outline only: every lit pixel of the art, in one colour
function cabSeeIcon(g, r, art, color, k) {
  const iw = art[0].length * k, ih = art.length * k;
  if (iw + 6 > r.w || ih + 6 > r.h) return;
  const ix = Math.round(r.x + (r.w - iw) / 2), iy = Math.round(r.y + (r.h - ih) / 2);
  g.fillStyle = color;
  art.forEach((row, ry) => [...row].forEach((ch, rx) => { if (ch !== "." && ch !== "D") g.fillRect(ix + rx * k, iy + ry * k, k, k); }));
}
function cabDrawFull(G, col, halves, slots, dpr) {
  const B = cabBg.getContext("2d");
  B.setTransform(1, 0, 0, 1, 0, 0); B.fillStyle = "#000000"; B.fillRect(0, 0, cabBg.width, cabBg.height);
  if (!cabOv) {
    cabOv = document.createElement("canvas");
    cabOv.style.cssText = "position:fixed;left:0;top:0;z-index:2;pointer-events:none";
    document.body.appendChild(cabOv);
  }
  cabOv.style.display = "block";
  cabOv.width = cabBg.width; cabOv.height = cabBg.height;
  cabOv.style.width = G.vw + "px"; cabOv.style.height = G.vh + "px";
  const u = Math.max(2, Math.round(G.s));
  const lw = Math.ceil(G.vw / u), lh = Math.ceil(G.vh / u);
  const L = document.createElement("canvas");
  L.width = lw; L.height = lh;
  const g = L.getContext("2d");
  const left = Math.ceil(G.sL / u) + 3, right = Math.floor((G.vw - G.sR) / u) - 3, bottom = Math.floor((G.vh - G.sB) / u) - 3;
  const ah = G.vh - G.sT - G.sB, aw = G.vw - G.sL - G.sR;
  let rects;
  if (!G.land) {
    const ph = Math.round(Math.min(ah * 0.27, 260) / u), py = bottom - ph, w = right - left;
    const hw = halves[0] === "fire" ? Math.round(w * (1 - PAD_MOVE_SHARE))
      : halves[1] === "fire" ? Math.round(w * PAD_MOVE_SHARE) : Math.floor(w / 2);
    rects = [{ x: left, y: py, w: hw, h: ph }, { x: left + hw, y: py, w: w - hw, h: ph }];
  } else {
    const ph = Math.round(ah * 0.62 / u), py = bottom - ph;
    const pw = Math.round(aw * 0.22 / u), bw = Math.max(16, Math.round(pw * (1 - PAD_MOVE_SHARE) / PAD_MOVE_SHARE));
    const wl = halves[0] === "fire" ? bw : pw, wr = halves[1] === "fire" ? bw : pw;
    rects = [{ x: left, y: py, w: wl, h: ph }, { x: right - wr, y: py, w: wr, h: ph }];
  }
  cabJoined = !G.land && halves[0] !== "fire" && halves[1] !== "fire";
  cabGlow.forEach(d => { d.style.display = "none"; d.style.zIndex = "2"; });
  const fi = halves.indexOf("fire");
  if (slots.length && fi >= 0) {                   // ability slots along the top of the fire half
    const host = rects[fi], gap = 2, n = slots.length;
    const sw = Math.floor((host.w - gap * (n - 1)) / n);
    const sh = Math.max(10, Math.min(sw, Math.round(host.h * 0.3), 40));
    if (sw >= 10 && host.h - sh - gap > 24) {
      slots.forEach((a, i) => {
        const r = { x: host.x + i * (sw + gap), y: host.y, w: i === n - 1 ? host.w - i * (sw + gap) : sw, h: sh };
        const ready = a && a.ready !== false;
        g.globalAlpha = CAB_SEE; cabSeeFrame(g, r, "#ffffff");
        if (a && Array.isArray(a.icon) && a.icon.length) {
          g.globalAlpha = ready ? 0.45 : CAB_SEE_ICON;
          cabSeeIcon(g, r, a.icon, ready ? col.c : "#ffffff", Math.max(1, Math.floor(Math.min((r.w - 6) / a.icon[0].length, (r.h - 6) / a.icon.length))));
        }
        if (a && !ready && a.charge != null) { g.globalAlpha = 0.35; g.fillStyle = col.c; g.fillRect(r.x + 2, r.y + r.h - 3, Math.round((r.w - 4) * clamp(a.charge, 0, 1)), 1); }
        if (a && a.count > 1) { g.globalAlpha = 0.45; cabText(g, String(a.count), r.x + r.w - 3 - cabTextW(String(a.count), 1), r.y + 3, "#ffffff", 1); }
        g.globalAlpha = 1;
        cabButtons.push({ x: r.x * u, y: r.y * u, w: r.w * u, h: r.h * u, on: a ? () => cabUseSlot(i) : () => {}, off: !ready });
      });
      host.y += sh + gap; host.h -= sh + gap;
    }
  }
  const whole = { x: rects[0].x, y: rects[0].y, w: rects[1].x + rects[1].w - rects[0].x, h: rects[0].h };
  const shown = cabJoined ? [whole] : rects.map((r, i) => G.land ? r : { x: r.x + (i ? 2 : 0), y: r.y, w: r.w - 2, h: r.h });
  shown.forEach((r, i) => {
    g.globalAlpha = CAB_SEE; cabSeeFrame(g, r, "#ffffff");
    g.globalAlpha = CAB_SEE_ICON; cabSeeIcon(g, r, halves[i] === "fire" ? CAB_FIRE_ICON : CAB_ICON, "#ffffff", Math.min(r.w, r.h) > 70 ? 3 : 2);
    g.globalAlpha = 1;
    Object.assign(cabGlow[i].style, { display: "block", left: r.x * u + "px", top: r.y * u + "px",
      width: r.w * u + "px", height: r.h * u + "px", borderRadius: (2 * u) + "px",
      boxShadow: "inset 0 0 " + (10 * u) + "px " + col.c + ", inset 0 0 " + (3 * u) + "px " + col.c });
  });
  cabHalfRects = rects.map(r => ({ x: r.x * u, y: r.y * u, w: r.w * u, h: r.h * u }));
  cabHapRects = cabHalfRects.filter((r, i) => halves[i] === "fire");
  cabLight();
  const O = cabOv.getContext("2d");
  O.setTransform(1, 0, 0, 1, 0, 0); O.clearRect(0, 0, cabOv.width, cabOv.height);
  O.imageSmoothingEnabled = false;
  O.drawImage(L, 0, 0, lw * u * dpr, lh * u * dpr);
}
function cabDraw() {
  const G = cabGeo;
  if (!G) return;
  let col;
  const deck = cabDeck();
  try { col = CAB.colors(); } catch (e) { return; }
  const cset = cabSettings(), trim = CAB_TRIMS[cset.trim];
  col = { a: col.a, b: col.b, c: trim || col.c, rim: trim || col.a };
  const halves = padHalves(), slots = cabSlots();
  const slotKey = slots.map(a => a ? [a.label, a.ready, a.count, a.charge == null ? "" : Math.round(a.charge * 20)].join("/") : "-").join();
  const key = col.a + col.b + col.c + G.vw + "x" + G.vh + (deck ? "|" + deck.key : "") + JSON.stringify(cset) + halves.join() + slotKey + "|" + cabTall;
  if (key === cabKey) return;
  cabKey = key;
  cabButtons = []; cabHalfRects = []; cabHapRects = [];
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  cabBg.width = Math.round(G.vw * dpr); cabBg.height = Math.round(G.vh * dpr);
  cabBg.style.width = G.vw + "px"; cabBg.style.height = G.vh + "px";
  if (G.full) { cabDrawFull(G, col, halves, slots, dpr); return; }
  if (cabOv) cabOv.style.display = "none";

  // everything chunky is drawn on a low-res canvas of "u"-sized pixels, then scaled up
  const u = Math.max(2, Math.round(G.s));
  const lw = Math.ceil(G.vw / u), lh = Math.ceil(G.vh / u);
  const L = document.createElement("canvas");
  L.width = lw; L.height = lh;
  const g = L.getContext("2d");
  const base = cabMix(col.a, "#000000", 0.9), band = cabMix(col.b, "#000000", 0.72);
  g.fillStyle = base; g.fillRect(0, 0, lw, lh);
  const rnd = cabRng(CAB.seed);
  // diagonal sweeps with ragged, pixelly edges
  g.fillStyle = band;
  if (cset.back === "stars" || cset.back === "plain") g.fillStyle = "rgba(0,0,0,0)";
  const gap = 34, slope = 0.55;
  const phases = Array.from({ length: Math.ceil((lw + lh) / gap) + 2 }, () => rnd() * 1000);
  for (let yy = 0; yy < lh; yy++) {
    phases.forEach((ph, i) => {
      const cx = i * gap - yy * slope;
      const wob = Math.sin((yy + ph) * 0.21) * 2 + Math.sin((yy + ph) * 0.057) * 4;
      const w = 7 + Math.sin((yy + ph) * 0.031) * 4;
      if (w > 1.5) g.fillRect(Math.round(cx + wob), yy, Math.round(w), 1);
    });
  }
  // stars
  for (let i = 0; i < lw * lh / 90; i++) {
    const sx = Math.floor(rnd() * lw), sy = Math.floor(rnd() * lh);
    g.fillStyle = rnd() < 0.7 ? "#ffffff" : [col.a, col.b, col.c][i % 3];
    g.globalAlpha = cset.back === "plain" ? 0 : 0.35 + rnd() * 0.65;
    g.fillRect(sx, sy, 1, 1);
  }
  g.globalAlpha = 1;

  // the touchpad, in low-res units: under the screen and no wider than it
  // (portrait), or a half either side of the screen (landscape)
  const scrL = Math.ceil((G.x - G.bez) / u), scrR = Math.floor((G.x + G.gw + G.bez) / u);
  const left = Math.ceil(G.sL / u) + 3, right = Math.floor(lw - G.sR / u) - 3;
  const top = Math.ceil(G.sT / u) + 3, bottom = Math.floor(lh - G.sB / u) - 3;
  let whole, rects;
  if (!G.land) {
    const py = Math.ceil((G.y + G.gh + G.bez) / u) + 4;
    whole = { x: scrL, y: py, w: scrR - scrL, h: bottom - py };
    const hw = halves[0] === "fire" ? Math.round(whole.w * (1 - PAD_MOVE_SHARE))
      : halves[1] === "fire" ? Math.round(whole.w * PAD_MOVE_SHARE) : Math.floor(whole.w / 2);
    rects = [{ x: whole.x, y: py, w: hw, h: whole.h }, { x: whole.x + hw, y: py, w: whole.w - hw, h: whole.h }];
  } else {
    const sw = scrR - scrL;
    const lx = Math.max(left, scrL - 4 - sw), rx = scrR + 4;
    rects = [{ x: lx, y: top, w: scrL - 4 - lx, h: bottom - top }, { x: rx, y: top, w: Math.min(right - rx, sw), h: bottom - top }];
    whole = rects[1];
    // the button side is half as wide as the pad side (2/3 : 1/3), kept at the outer edge under the thumb
    const fi = halves.indexOf("fire");
    if (fi >= 0 && halves[1 - fi] !== "fire") {
      const r = rects[fi], bw = Math.max(16, Math.min(r.w, Math.round(rects[1 - fi].w * (1 - PAD_MOVE_SHARE) / PAD_MOVE_SHARE)));
      if (fi === 1) r.x += r.w - bw;
      r.w = bw;
    }
  }
  const hasPad = !cabTall && rects.every(r => r.w > 16 && r.h > 16);   // How to Play covers the pad while it is open
  cabJoined = !G.land && halves[0] !== "fire" && halves[1] !== "fire";   // two touch halves read as one pad
  cabGlow.forEach(d => { d.style.display = "none"; d.style.zIndex = "0"; });
  if (hasPad && deck) cabDeckDraw(g, deck, whole, 0, u, col);
  else if (hasPad) {
    // ability slots take a row at the top of the fire half (or of the pad, with ONE PAD once one is filled)
    if (slots.length) {
      const fi = halves.indexOf("fire");
      const host = fi >= 0 ? (G.land ? rects[fi] : { x: rects[fi].x + (fi ? 2 : 0), y: rects[fi].y, w: rects[fi].w - 2, h: rects[fi].h })
        : slots.some(a => a) ? (G.land ? rects[1] : whole) : null;
      if (host) {
        const gap = 2, n = slots.length;
        const sw = Math.floor((host.w - gap * (n - 1)) / n);
        const sh = Math.max(10, Math.min(sw, Math.round(host.h * (fi >= 0 ? 0.28 : 0.22)), 40));
        if (sw >= 10 && host.h - sh - gap > 24) {
          slots.forEach((a, i) => cabSlotDraw(g, { x: host.x + i * (sw + gap), y: host.y, w: i === n - 1 ? host.w - i * (sw + gap) : sw, h: sh }, a, i, u, col));
          const cut = sh + gap;
          const trim = r => { r.y += cut; r.h -= cut; };
          if (fi >= 0) trim(rects[fi]);
          else if (G.land) trim(rects[1]);
          else { rects.forEach(trim); trim(whole); }
        }
      }
    }
    const shown = cabJoined ? [whole] : rects.map((r, i) =>
      G.land ? r : { x: r.x + (i ? 2 : 0), y: r.y, w: r.w - 2, h: r.h });   // a seam between two different halves
    shown.forEach((r, i) => {
      cabPadPanel(g, r, col);
      cabPadIcon(g, r, halves[i], col);
      Object.assign(cabGlow[i].style, { display: "block", left: r.x * u + "px", top: r.y * u + "px",
        width: r.w * u + "px", height: r.h * u + "px", borderRadius: (2 * u) + "px",
        boxShadow: "inset 0 0 " + (10 * u) + "px " + col.c + ", inset 0 0 " + (3 * u) + "px " + col.c });
    });
    cabHalfRects = rects.map(r => ({ x: r.x * u, y: r.y * u, w: r.w * u, h: r.h * u }));
    cabHapRects = cabHalfRects.filter((r, i) => halves[i] === "fire");
  }
  cabLight();

  // upscale the pixels, then the smooth bezel on top
  const B = cabBg.getContext("2d");
  B.setTransform(1, 0, 0, 1, 0, 0);
  B.imageSmoothingEnabled = false;
  B.drawImage(L, 0, 0, lw * u * dpr, lh * u * dpr);
  B.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bx = G.x - G.bez, by = G.y - G.bez, bw = G.gw + 2 * G.bez, bh = G.gh + cabTall + 2 * G.bez;
  const rad = G.bez * 1.6;
  B.shadowColor = "rgba(0,0,0,0.7)"; B.shadowBlur = G.bez; B.shadowOffsetY = G.bez * 0.4;
  const grd = B.createLinearGradient(0, by, 0, by + bh);
  const bz = CAB_BEZELS[cset.bezel] || CAB_BEZELS.graphite;
  grd.addColorStop(0, bz[0]); grd.addColorStop(0.5, bz[1]); grd.addColorStop(1, bz[2]);
  B.fillStyle = grd; cabRoundRect(B, bx, by, bw, bh, rad); B.fill();
  B.shadowColor = "transparent";
  B.lineWidth = 2; B.strokeStyle = col.rim; cabRoundRect(B, bx + 1, by + 1, bw - 2, bh - 2, rad - 1); B.stroke();
  B.lineWidth = 1; B.strokeStyle = "rgba(255,255,255,0.18)"; cabRoundRect(B, bx + 4, by + 4, bw - 8, bh - 8, rad - 3); B.stroke();
  B.fillStyle = "#000000"; B.fillRect(G.x - 2, G.y - 2, G.gw + 4, G.gh + cabTall + 4);
}
// one ability slot: a dim socket while empty, the game's icon once filled
function cabSlotDraw(g, r, a, i, u, col) {
  const { x, y, w, h } = r;
  const ready = a && a.ready !== false;
  g.fillStyle = a ? cabMix(col.a, "#000000", ready ? 0.7 : 0.82) : "#0a0a0a";
  g.fillRect(x + 1, y, w - 2, h); g.fillRect(x, y + 1, w, h - 2);
  g.fillStyle = !a ? cabMix(col.c, "#000000", 0.75) : ready ? col.c : cabMix(col.c, "#000000", 0.5);
  g.fillRect(x + 1, y, w - 2, 1); g.fillRect(x + 1, y + h - 1, w - 2, 1); g.fillRect(x, y + 1, 1, h - 2); g.fillRect(x + w - 1, y + 1, 1, h - 2);
  if (!a) {                                         // empty: its number, faint
    const sc = h >= 22 ? 2 : 1;
    cabText(g, String(i + 1), Math.round(x + (w - cabTextW("1", sc)) / 2), Math.round(y + (h - 5 * sc) / 2), cabMix("#ffffff", "#000000", 0.78), sc);
    cabButtons.push({ x: x * u, y: y * u, w: w * u, h: h * u, on: () => {}, off: true });
    return;
  }
  const ix = x + 2, iw = w - 4;
  let ih = h - 4;
  const lab = a.label ? cabFit([String(a.label)], iw, 1) : null;
  if (lab && h >= 20) ih -= 6;
  if (typeof a.draw === "function") { try { a.draw(g, ix, y + 2, iw, ih, ready ? col : Object.assign({}, col, { a: "#555555", c: "#444444" })); } catch (e) {} }
  else if (Array.isArray(a.icon) && a.icon.length) {
    const k = Math.max(1, Math.floor(Math.min(iw / a.icon[0].length, ih / a.icon.length)));
    const ox = Math.round(ix + (iw - a.icon[0].length * k) / 2), oy = Math.round(y + 2 + (ih - a.icon.length * k) / 2);
    a.icon.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch === ".") return;
      g.fillStyle = !ready ? "#555555" : ch === "W" ? "#ffffff" : ch === "D" ? cabMix(col.a, "#000000", 0.45) : ch === "C" ? col.c : col.a;
      g.fillRect(ox + rx * k, oy + ry * k, k, k);
    }));
  }
  if (lab && h >= 20) cabText(g, lab.lines[0], Math.round(x + (w - cabTextW(lab.lines[0], 1)) / 2), y + h - 7, ready ? "#ffffff" : "#777777", 1);
  if (a.count > 1) cabText(g, String(a.count), x + w - 2 - cabTextW(String(a.count), 1), y + 2, "#ffffff", 1);
  if (!ready && a.charge != null) {                 // recharging: a bar along the bottom
    g.fillStyle = col.c; g.fillRect(x + 1, y + h - 2, Math.round((w - 2) * clamp(a.charge, 0, 1)), 1);
  }
  cabButtons.push({ x: x * u, y: y * u, w: w * u, h: h * u, on: () => cabUseSlot(i), off: !ready });
}
// the custom deck: a grid of buttons filling the touchpad panel
function cabDeckDraw(g, deck, padR, th, u, col) {
  const btns = deck.buttons || [];
  if (!btns.length) return;
  const { x: px, y: py, w: pw, h: ph } = padR;
  const ix = px + 6, iy = py + Math.ceil(th / 2) + 4, iw = pw - 12, ih = ph - Math.ceil(th / 2) - 10;
  if (btns.some(b => b.w)) return cabDeckFree(g, btns, ix, iy, iw, ih, u, col);
  const gap = 3, cell = c => {
    const r = Math.ceil(btns.length / c);
    return { c, r, w: Math.floor((iw - gap * (c - 1)) / c), h: Math.floor((ih - gap * (r - 1)) / r) };
  };
  // columns: the caller's choice, else the most square buttons whose longest word fits
  const word = Math.max(...btns.map(b => Math.max(...String(b.label || "").split(" ").map(w => cabTextW(w, 1)))));
  let best = cell(deck.cols || 1);
  if (!deck.cols) for (let c = 2; c <= 4; c++) {
    const k = cell(c), fits = k.w - 4 >= word, bestFits = best.w - 4 >= word;
    if ((fits && !bestFits) || (fits === bestFits && Math.min(k.w, k.h) > Math.min(best.w, best.h))) best = k;
  }
  const cols = best.c, bw = best.w, bh = best.h;
  if (bw < 8 || bh < 8) return;
  const sc = Math.min(...btns.map(b => cabFit([String(b.label || "")], bw - 4, 2).sc));   // one text size for all
  btns.forEach((b, i) => {
    const bx = ix + (i % cols) * (bw + gap), by = iy + Math.floor(i / cols) * (bh + gap);
    g.fillStyle = b.active ? cabMix(col.c, "#000000", 0.55) : "#000000"; g.fillRect(bx, by, bw, bh);
    g.fillStyle = b.active ? "#ffffff" : col.c;
    g.fillRect(bx, by, bw, 1); g.fillRect(bx, by + bh - 1, bw, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + bw - 1, by, 1, bh);
    const lab = cabFit([String(b.label || "")], bw - 4, sc);
    const lh = lab.lines.length * 6 * lab.sc;
    lab.lines.forEach((l, j) => cabText(g, l, Math.round(bx + (bw - cabTextW(l, lab.sc)) / 2), by + bh - lh - 2 + j * 6 * lab.sc, "#ffffff", lab.sc));
    if (b.draw && bh - lh - 8 > 6) { try { b.draw(g, bx + 3, by + 3, bw - 6, bh - lh - 8, col); } catch (e) {} }
    cabButtons.push({ x: bx * u, y: by * u, w: bw * u, h: bh * u, on: b.on || (() => {}) });
  });
}
// deck buttons placed by fractions of the panel
function cabDeckFree(g, btns, ix, iy, iw, ih, u, col) {
  const gap = 3;
  btns.forEach(b => {
    const bx = Math.round(ix + (b.x || 0) * (iw + gap)), by = Math.round(iy + (b.y || 0) * (ih + gap));
    const bw = Math.round((b.w || 1) * (iw + gap)) - gap, bh = Math.round((b.h || 1) * (ih + gap)) - gap;
    if (bw < 8 || bh < 8) return;
    const edge = b.disabled ? cabMix(col.c, "#000000", 0.7) : b.active ? "#ffffff" : col.c;
    g.fillStyle = b.disabled ? "#0a0a0a" : b.active ? cabMix(col.c, "#000000", 0.55) : b.passive ? cabMix(col.a, "#000000", 0.84) : "#000000";
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = edge;
    g.fillRect(bx, by, bw, 1); g.fillRect(bx, by + bh - 1, bw, 1); g.fillRect(bx, by, 1, bh); g.fillRect(bx + bw - 1, by, 1, bh);
    const lab = cabFit([String(b.label || "")], bw - 6, 4);
    const lh = lab.lines.length * 6 * lab.sc;
    const room = bh - lh - 8;
    const ly = b.draw && room > 10 ? by + bh - lh - 3 : Math.round(by + (bh - lh) / 2);
    lab.lines.forEach((l, j) => cabText(g, l, Math.round(bx + (bw - cabTextW(l, lab.sc)) / 2), ly + j * 6 * lab.sc,
      b.disabled ? cabMix("#ffffff", "#000000", 0.65) : "#ffffff", lab.sc));
    if (b.draw && room > 10) { try { b.draw(g, bx + 3, by + 3, bw - 6, room, b.disabled ? Object.assign({}, col, { a: "#555555", c: "#444444" }) : col); } catch (e) {} }
    if (!b.passive) cabButtons.push({ x: bx * u, y: by * u, w: bw * u, h: bh * u, on: b.disabled ? () => {} : b.on || (() => {}), off: !!b.disabled });
  });
}
// the palette changes with the wave, so check now and then whether to repaint
setInterval(() => { if (!document.hidden) cabDraw(); }, 500);
window.addEventListener("orientationchange", () => setTimeout(cabLayout, 120));
resize();
