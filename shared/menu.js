// The menu behind the button at the top left (Escape on a keyboard). Opening it
// pauses the game; it is a small panel, not a full page. BACK TO ARCADE saves a
// game in progress in arcade.<game-id>.save, and the next time the game opens it
// offers to resume it (a save is used once). ACHIEVEMENTS lists this game's 8,
// LEADERBOARDS shows my top 5 and the world top 10 (tap a name to open that
// player's profile in the hub), SETTINGS sets the cabinet trim, bezel and backdrop
// (shared by every game, in arcade.cabinet), CONTROLS picks the touchpad layout
// (this game) and drag sensitivity (every game), and HOW TO PLAY pages through the
// instructions, then the cast drawn with the game's own sprites.
const MENU_ITEM_H = 20;          // height of one menu row (logical px)
const MENU_SAVE_DAYS = 30;       // a saved game older than this is dropped
const MENU_SAVE_KEY = "arcade." + GAME_ID + ".save";
const MENU_ITEMS = ["RESUME", "BACK TO ARCADE", "ACHIEVEMENTS", "LEADERBOARDS", "SETTINGS", "CONTROLS", "HOW TO PLAY"];
for (const [k, v] of Object.entries({ ",": "000000000010100", "(": "001010010010001", ")": "100010010010100",
  "?": "111001010000010", "<": "001010100010001", ">": "100010001010100", "%": "101001010100101" })) if (!FONT[k]) FONT[k] = v;   // a few extra glyphs for menu text
const mnuC = document.createElement("canvas");
mnuC.width = cvs.width; mnuC.height = cvs.height;  // a CAB.full game's screen is bigger than W x H
mnuC.style.cssText = "position:fixed;z-index:3;pointer-events:none;image-rendering:pixelated;image-rendering:crisp-edges";
document.body.appendChild(mnuC);
const mg = mnuC.getContext("2d");
mg.imageSmoothingEnabled = false;
(function () {
  const st = document.createElement("style");
  st.textContent = ".arcade-menu-open .arrowpad{visibility:hidden}";   // game-made DOM controls hide while the menu is up
  document.head.appendChild(st);
})();
const mnu = { open: false, view: "main", sel: 0, page: 0, tab: 1, pausedIt: false, t: 0, save: null, swipe: null, worldAt: -9, world: [] };
window.arcadeMenuOpen = false;

// ----- haptic ticks -----
// Every button (menu, pause/menu, speaker, a game's deck buttons, fire buttons on the touchpad) carries an
// invisible native switch control under the finger: on iPhone, Safari gives a
// light haptic tick when a finger toggles one, the only haptic Safari offers web
// pages. Android buzzes through navigator.vibrate. The switches only move while
// no finger is down, so the one under a tap stays put until it has toggled.
const HAPTICS_ON = true;
const hapLayer = document.createElement("div");
hapLayer.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:4;pointer-events:none";
document.body.appendChild(hapLayer);
const hapPool = [];
let hapRects = [], hapFingers = 0, hapHoldUntil = 0, hapLast = "";
let menuOX = 0, menuOY = 0;                        // where the W x H menu pages sit on a bigger (CAB.full) screen
// the height the menu pages are drawn for (a CAB.grow game's H is its taller screen)
// pages sit in the middle of a taller screen; the main menu stays under its button, How to Play fills it
const menuPageOX = () => mnu.view === "main" ? 0 : Math.max(0, Math.floor((cvs.width - W) / 2));
const menuPageOY = () => mnu.view === "howto" || mnu.view === "main" ? 0 : Math.max(0, Math.floor((cvs.height - H) / 2));
const hapAdd = (x, y, w, h) => { hapRects.push([x + menuOX, y + menuOY, w, h]); };      // logical px on the game screen
function hapSwitch() {
  const sw = document.createElement("input");
  sw.type = "checkbox"; sw.setAttribute("switch", ""); sw.tabIndex = -1;
  sw.setAttribute("aria-hidden", "true"); sw.dataset.hap = "1";
  sw.style.cssText = "position:fixed;margin:0;opacity:0.011;pointer-events:auto;touch-action:none;cursor:pointer;display:none";
  sw.addEventListener("pointerdown", () => { try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {} });
  sw.addEventListener("keydown", e => e.preventDefault());
  hapLayer.appendChild(sw);
  return sw;
}
function hapSync() {
  if (!HAPTICS_ON || hapFingers > 0 || performance.now() < hapHoldUntil) return;
  const r = cvs.getBoundingClientRect(), k = r.width / cvs.width;
  const boxes = hapRects.map(([x, y, w, h]) => [r.left + x * k, r.top + y * k, w * k, h * k]);
  if (!mnu.open) for (const b of cabButtons) if (!b.off) boxes.push([b.x, b.y, b.w, b.h]);    // a game's own deck buttons
  if (!mnu.open) for (const b of cabHapRects) boxes.push([b.x, b.y, b.w, b.h]);         // fire buttons on the touchpad
  const key = boxes.map(b => b.map(Math.round).join(",")).join(";");
  if (key === hapLast) return;
  hapLast = key;
  boxes.forEach((b, i) => {
    const sw = hapPool[i] || (hapPool[i] = hapSwitch());
    Object.assign(sw.style, { display: "block", left: Math.round(b[0]) + "px", top: Math.round(b[1]) + "px", width: Math.round(b[2]) + "px", height: Math.round(b[3]) + "px" });
  });
  for (let i = boxes.length; i < hapPool.length; i++) hapPool[i].style.display = "none";
}
const hapCount = e => { hapFingers = e.touches ? e.touches.length : 0; hapHoldUntil = performance.now() + 150; };
window.addEventListener("touchstart", hapCount, { capture: true, passive: true });
window.addEventListener("touchend", hapCount, { capture: true, passive: true });
window.addEventListener("touchcancel", hapCount, { capture: true, passive: true });
window.addEventListener("pointerdown", e => { if (e.pointerType === "mouse") hapHoldUntil = performance.now() + 400; }, true);
window.addEventListener("blur", () => { hapFingers = 0; });

const menuPlaying = () => state !== "title" && state !== "gameover";
function menuBeep(f, d) {
  if (!actx || muted) return;
  try {
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = "square"; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (d || 0.06));
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + (d || 0.06) + 0.02);
  } catch (e) {}
}
function menuOpen(view) {
  if (!mnu.open) {
    mnu.pausedIt = false;
    if (menuPlaying() && !paused) { paused = true; mnu.pausedIt = true; }
    try { ptr = null; } catch (e) {}
  }
  mnu.open = true; mnu.view = view || "main"; mnu.sel = 0; mnu.page = 0; mnu.t = 0;
  window.arcadeMenuOpen = true; document.body.classList.add("arcade-menu-open");
  if (mnu.view === "main") menuBeep(660);
}
function menuClose() {
  mnu.open = false; window.arcadeMenuOpen = false; document.body.classList.remove("arcade-menu-open");
  if (mnu.pausedIt) paused = false;
  mnu.pausedIt = false;
  try { ptr = null; } catch (e) {}
  menuBeep(440);
}
function menuGo(view) { mnu.view = view; mnu.page = 0; mnu.sel = 0; menuBeep(880); if (view === "board") syncWorld(); }

// ----- saving and resuming -----
function menuSaveGame() {
  if (!menuPlaying() || !MENU.save) return false;
  let data = null;
  try { data = MENU.save(); } catch (e) { data = null; }
  if (!data) return false;
  const rec = { v: 1, at: Date.now(), data, line: "",
    secs: Math.max(1, Math.round((Date.now() - playStart) / 1000)),
    earned: earnedThisGame.slice(0, 12), stat: achStat, run: runSt };
  try { rec.line = MENU.saveLine(data); } catch (e) {}
  try { localStorage.setItem(MENU_SAVE_KEY, JSON.stringify(rec)); return true; } catch (e) { return false; }
}
function menuReadSave() {
  try {
    const r = JSON.parse(localStorage.getItem(MENU_SAVE_KEY) || "null");
    if (r && r.v === 1 && r.data && Date.now() - r.at < MENU_SAVE_DAYS * 864e5) return r;
  } catch (e) {}
  menuDropSave();
  return null;
}
function menuDropSave() { try { localStorage.removeItem(MENU_SAVE_KEY); } catch (e) {} }
function menuResume() {
  const r = mnu.save;
  mnu.save = null; menuDropSave();
  let ok = false;
  try { MENU.load(r.data); ok = true; } catch (e) {}
  if (ok) {
    playStart = Date.now() - (r.secs || 0) * 1000;
    earnedThisGame = Array.isArray(r.earned) ? r.earned : [];
    achStat = r.stat && typeof r.stat === "object" ? r.stat : {};
    runSt = r.run && typeof r.run === "object" && r.run.v === 1 ? r.run : null;
    if (score > hi) hi = score;
    paused = false;
  }
  mnu.pausedIt = false; menuClose();
}
function menuHome(hash) {
  menuSaveGame();
  window.arcadeWant = "index.html" + (hash || "");
  try { location.href = ARCADE_HOME + (hash || ""); } catch (e) {}
}

// ----- leaderboards -----
function menuWorld() {
  if (time - mnu.worldAt > 1) {
    mnu.worldAt = time;
    try {
      const a = JSON.parse(localStorage.getItem(WORLD_KEY) || "[]");
      mnu.world = Array.isArray(a) ? a.filter(e => e && typeof e.s === "number").slice(0, 10) : [];
    } catch (e) { mnu.world = []; }
  }
  return mnu.world;
}
function menuMyId() { try { const p = JSON.parse(localStorage.getItem("arcade.profile") || "null"); return p && p.id ? p.id : ""; } catch (e) { return ""; } }

// ----- drawing helpers (the 3x5 font from the cabinet section) -----
function mText(s, x, y, col, sc, align) {
  sc = sc || 1;
  const w = cabTextW(s, sc);
  if (align === "center") x = Math.round(x - w / 2); else if (align === "right") x -= w;
  cabText(mg, s, x, y, col, sc);
}
function mBox(x, y, w, h, edge, fill) {
  mg.fillStyle = fill || "#000000"; mg.fillRect(x, y, w, h);
  mg.fillStyle = edge;
  mg.fillRect(x, y, w, 1); mg.fillRect(x, y + h - 1, w, 1); mg.fillRect(x, y, 1, h); mg.fillRect(x + w - 1, y, 1, h);
}
function mButton(x, y, w, h, label, col, on) {
  hapAdd(x, y, w, h);
  mBox(x, y, w, h, on ? "#ffffff" : col, on ? cabMix(col, "#000000", 0.45) : "#000000");
  mText(label, x + w / 2, y + Math.floor((h - 5) / 2), on ? "#ffffff" : col, 1, "center");
}
const menuHud = () => { try { return MENU.hud(); } catch (e) { return "#ffffff"; } };
const inR = (q, x, y, w, h) => q.x >= x && q.x < x + w && q.y >= y && q.y < y + h;
const MENU_ICON = ["#######", ".......", "#######", ".......", "#######"];
function menuIcon(x, y, col) {
  mg.fillStyle = col;
  MENU_ICON.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === "#") mg.fillRect(x + i, y + j, 1, 1); });
}
// a sub-page's frame: title, and the X at the top left that leaves the page
const SUB = { x: 6, y: 10, w: 228, h: 238 };
function menuFrame(title, col) {
  mBox(SUB.x, SUB.y, SUB.w, SUB.h, col);
  mBox(SUB.x + 2, SUB.y + 2, SUB.w - 4, SUB.h - 4, cabMix(col, "#000000", 0.6));
  mg.fillStyle = col; mg.fillRect(SUB.x, SUB.y, SUB.w, 15);
  mText("X", SUB.x + 8, SUB.y + 5, "#000000", 1);
  mText(title, W / 2, SUB.y + 5, "#000000", 1, "center");
  hapAdd(SUB.x, SUB.y, 40, 15);
}

// ----- How to Play pages -----
// MENU.howTo pages: { title, text: ["#HEADING", "line", ...] } (split over as many
// pages as it needs), { title, cards: [card, ...] }, or { title, draw(g, t, x, y, w, h) }.
// card: { name, art: () => canvas | [frames], pts, lines: [...], boss, fps, col }
const HT = { x: 8, y: 22, w: 224, h: 206 };
const HT_H = 206;                                 // page height on the game screen alone
let menuPageCache = null;
// In portrait, How to Play reaches down over the touchpad to the bottom of the
// cabinet: the screen's bezel grows and the page gets taller by this many px.
let MH = H, menuExt = 0, menuExtKey = "";
function menuTallExt() {
  const G = cabGeo;
  if (!mnu.open || mnu.view !== "howto" || !G || G.land || G.full) return 0;
  const css = G.vh - G.sB - 6 - G.bez - G.y - G.gh;
  const ext = Math.floor(css * cvs.height / G.gh);
  return ext >= 16 ? ext : 0;
}
function menuSetTall() {
  const ext = menuTallExt(), key = ext + "/" + (cabGeo ? cabGeo.gh : 0) + "/" + cvs.width + "x" + cvs.height;
  if (key === menuExtKey) return;
  menuExtKey = key;
  menuExt = ext; menuPageCache = null;
  MH = cvs.height + ext; HT.h = HT_H + (cvs.height - H) + ext;
  mnuC.width = cvs.width; mnuC.height = MH; mg.imageSmoothingEnabled = false;
  cabTall = ext && cabGeo ? Math.round(ext * cabGeo.gh / cvs.height) : 0;
  menuLastPos = "";
  cabDraw();
}
// how tall a boss picture may be: big when alone, and bosses that share a page
// grow into the room the taller manual gives them
function bossBig(bosses, rest) {
  if (rest.length) return 56;
  if (bosses.length < 2) return 110;
  const text = bosses.reduce((s, c) => s + 30 + (c.pts ? 8 : 0) + cabWrap(c.lines || [], 52).length * 7, 0);
  return Math.max(56, Math.min(110, Math.floor((HT.h - 8 - text) / bosses.length) - 6));
}
// height a set of cards needs (smallest gaps), to see if two pages fit on one
function cardsNeed(cards) {
  const bosses = cards.filter(c => c.boss), rest = cards.filter(c => !c.boss);
  let h = 2;
  for (const c of bosses) {
    const img = menuArt(c);
    if (img) {
      const big = bossBig(bosses, rest);
      h += img.height * Math.max(1, Math.min(8, Math.floor((HT.w - 20) / img.width), Math.floor(big / img.height))) + 12;
    }
    h += 12 + (c.pts ? 8 : 0) + cabWrap(c.lines || [], 52).length * 7 + 6;
  }
  if (rest.length) h += cardsLay(rest).total + 2 * rest.length;
  return h;
}
function menuPages() {
  if (menuPageCache) return menuPageCache;
  const out = [];
  for (const pg of MENU.howTo || []) {
    if (!pg.text) {
      // pages of cards with the same title share one page when they fit the taller manual
      const prev = out[out.length - 1], lone = cs => cs.length === 1 && cs[0].boss;
      if (pg.cards && prev && prev.cards && prev.title === pg.title && !lone(pg.cards) && !lone(prev.cards)
        && cardsNeed(prev.cards.concat(pg.cards)) <= HT.h - 4) { out[out.length - 1] = Object.assign({}, prev, { cards: prev.cards.concat(pg.cards) }); continue; }
      out.push(pg); continue;
    }
    // lay the text out, then cut it into pages, before a heading where possible
    const rows = [];
    for (const line of pg.text) {
      if (line[0] === "#") { if (rows.length) rows.push({ gap: 4 }); rows.push({ head: line.slice(1) }); }
      else for (const l of cabWrap([line], Math.floor((HT.w - 4) / 4))) rows.push({ t: l });
      if (line[0] !== "#") rows.push({ gap: 3 });
    }
    const rowH = r => r.head ? 9 : r.gap ? r.gap : 7;
    let cur = [], h = 0;
    const flush = () => { while (cur.length && cur[cur.length - 1].gap) cur.pop(); if (cur.length) out.push({ title: pg.title, rows: cur }); cur = []; h = 0; };
    rows.forEach((r, i) => {
      if (!cur.length && r.gap) return;
      // a heading that would leave no room for its first lines starts a new page
      const need = r.head ? rowH(r) + 7 * Math.min(3, rows.slice(i + 1).findIndex(x => x.head || x.gap) + 1 || 3) : rowH(r);
      if (h + need > HT.h - 4) flush();
      if (!cur.length && r.gap) return;
      cur.push(r); h += rowH(r);
    });
    flush();
  }
  menuPageCache = out;
  return out;
}
function menuArt(card) {
  let a = null;
  try { a = card.art ? card.art() : null; } catch (e) { a = null; }
  if (!a) return null;
  const frames = Array.isArray(a) ? a : [a];
  return frames[Math.floor(mnu.t * (card.fps || 4)) % frames.length];
}
// a small canvas drawn by fn(g), for How to Play art that isn't a sprite (cached by key)
const menuArtCache = new Map();
function menuCanvas(key, w, h, fn) {
  let c = menuArtCache.get(key);
  if (c) return c;
  c = document.createElement("canvas"); c.width = w; c.height = h;
  try { fn(c.getContext("2d")); } catch (e) {}
  menuArtCache.set(key, c);
  return c;
}
// the card list's layout: one art column for the page, wide enough for the widest picture
function cardsLay(rest) {
  const imgs = rest.map(c => menuArt(c));
  const kOf = (c, img) => c.scale || Math.max(1, Math.min(4, Math.floor(36 / img.width), Math.floor(30 / img.height)));
  const artW = Math.max(40, ...rest.map((c, i) => imgs[i] ? imgs[i].width * kOf(c, imgs[i]) + 6 : 0));
  const chars = Math.floor((HT.w - artW - 10) / 4);
  const rowsOf = c => cabWrap(c.lines || [], chars);
  const hOf = (c, i) => Math.max(28, 7 + rowsOf(c).length * 7 + 4, imgs[i] ? imgs[i].height * kOf(c, imgs[i]) + 6 : 0);
  const total = rest.reduce((s, c, i) => s + hOf(c, i), 0);
  return { imgs, kOf, artW, rowsOf, hOf, total };
}
const menuCol = (c, col) => typeof c.col === "function" ? c.col() : c.col || col;
function drawCards(cards, col) {
  const bosses = cards.filter(c => c.boss), rest = cards.filter(c => !c.boss);
  let y = HT.y + 2;
  if (!rest.length) y += Math.max(0, Math.floor((HT.h - 4 - cardsNeed(cards)) / 2));   // a page of bosses sits in the middle
  for (const c of bosses) {                       // bosses: big, animated, gently bobbing
    const img = menuArt(c);
    const big = bossBig(bosses, rest);
    if (img) {
      const k = Math.max(1, Math.min(8, Math.floor((HT.w - 20) / img.width), Math.floor(big / img.height)));
      const bw = img.width * k, bh = img.height * k, bx = Math.round(W / 2 - bw / 2);
      const bob = Math.round(Math.sin(mnu.t * 3) * 2);
      const glow = 0.14 + 0.08 * Math.sin(mnu.t * 5);
      mg.globalAlpha = glow; mg.fillStyle = menuCol(c, col); mg.fillRect(bx - 4, y + 2, bw + 8, bh + 4); mg.globalAlpha = 1;
      mg.drawImage(img, bx, y + 4 + bob, bw, bh);
      y += bh + 12;
    }
    mText(c.name, W / 2, y, menuCol(c, col), 2, "center"); y += 12;
    if (c.pts) { mText(c.pts, W / 2, y, "#ffffff", 1, "center"); y += 8; }
    for (const l of cabWrap(c.lines || [], 52)) { mText(l, W / 2, y, "#cccccc", 1, "center"); y += 7; }
    y += 6;
  }
  const n = rest.length;
  if (!n) return;
  const { imgs, kOf, artW, rowsOf, hOf, total } = cardsLay(rest);
  const room = HT.y + HT.h - y;
  const gap = Math.max(2, Math.min(10, Math.floor((room - total) / n)));
  rest.forEach((c, i) => {
    const h = hOf(c, i), img = imgs[i];
    mg.fillStyle = cabMix(menuCol(c, col), "#000000", 0.8); mg.fillRect(HT.x + 2, y, artW, h - 2);
    if (img) {
      const k = kOf(c, img);
      mg.drawImage(img, Math.round(HT.x + 2 + artW / 2 - img.width * k / 2), Math.round(y + (h - 2) / 2 - img.height * k / 2), img.width * k, img.height * k);
    }
    const tx = HT.x + artW + 8;
    mText(c.name, tx, y + 1, menuCol(c, col), 1);
    if (c.pts) mText(c.pts, HT.x + HT.w - 2, y + 1, "#ffffff", 1, "right");
    rowsOf(c).forEach((l, j) => mText(l, tx, y + 9 + j * 7, "#cccccc", 1));
    y += h + gap;
  });
}
function drawHowTo(col) {
  const pages = menuPages(), n = pages.length;
  mnu.page = clamp(mnu.page, 0, Math.max(0, n - 1));
  const pg = pages[mnu.page] || { title: "HOW TO PLAY", rows: [] };
  mg.fillStyle = "#000000"; mg.fillRect(0, 0, W, MH);
  mg.fillStyle = cabMix(col, "#000000", 0.82); mg.fillRect(0, 0, W, 16);
  mg.fillStyle = col; mg.fillRect(0, 16, W, 1);
  mText("X", 6, 6, col, 1);                       // top left: X leaves the manual (nothing at the top right)
  mText(pg.title || "HOW TO PLAY", W / 2, 6, "#ffffff", 1, "center");
  hapAdd(0, 0, 40, 16);
  if (pg.rows) {
    let y = HT.y + 2;
    for (const r of pg.rows) {
      if (r.head) { mText(r.head, HT.x + 2, y, col, 1); mg.fillStyle = cabMix(col, "#000000", 0.5); mg.fillRect(HT.x + 2, y + 6, cabTextW(r.head, 1), 1); y += 9; }
      else if (r.gap) y += r.gap;
      else { mText(r.t, HT.x + 2, y, "#ffffff", 1); y += 7; }
    }
  } else if (pg.cards) drawCards(pg.cards, col);
  else if (pg.draw) { try { pg.draw(mg, mnu.t, HT.x, HT.y, HT.w, HT.h, col); } catch (e) {} }
  // footer: page arrows and dots
  const fy = MH - 24;
  mg.fillStyle = col; mg.fillRect(0, fy - 2, W, 1);
  mButton(6, fy + 2, 52, 18, "< PREV", col, false);
  mButton(W - 58, fy + 2, 52, 18, "NEXT >", col, false);
  if (mnu.page === 0) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(6, fy + 2, 52, 18); }
  if (mnu.page >= n - 1) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(W - 58, fy + 2, 52, 18); }
  const dw = Math.min(10, Math.floor(100 / Math.max(1, n)));
  for (let i = 0; i < n; i++) { mg.fillStyle = i === mnu.page ? "#ffffff" : cabMix(col, "#000000", 0.4); mg.fillRect(Math.round(W / 2 - n * dw / 2 + i * dw + 1), fy + 6, dw - 3, 3); }
  mText((mnu.page + 1) + "/" + n, W / 2, fy + 13, "#888888", 1, "center");
}
function howToTap(q) {
  const n = menuPages().length, fy = MH - 24;
  if (q.y < 18 && q.x < 40) { menuGo("main"); return; }
  if (inR(q, 0, fy, 80, 30)) { if (mnu.page > 0) { mnu.page--; menuBeep(700); } return; }
  if (inR(q, W - 80, fy, 80, 30)) { if (mnu.page < n - 1) { mnu.page++; menuBeep(900); } return; }
  if (q.y > 18 && q.y < fy) {                     // tap the right half for next, left half for back
    if (q.x > W / 2 && mnu.page < n - 1) { mnu.page++; menuBeep(900); }
    else if (q.x <= W / 2 && mnu.page > 0) { mnu.page--; menuBeep(700); }
  }
}

// ----- the other pages -----
const ACH_ICON = ["..#..", ".###.", "#####", ".###.", ".#.#."];
function drawAchPage(col) {
  const got = ACHIEVEMENTS.filter(a => unlocked[a.id]).length;
  menuFrame("ACHIEVEMENTS " + got + "/" + ACHIEVEMENTS.length, col);
  const rh = 27, per = achPerPage(), pages = Math.ceil(ACHIEVEMENTS.length / per);
  mnu.page = clamp(mnu.page, 0, pages - 1);
  if (pages > 1) {                                  // more than fit: pages with arrows at the bottom
    const fy = SUB.y + SUB.h - 20;
    mButton(SUB.x + 6, fy, 52, 16, "< PREV", col, false);
    mButton(SUB.x + SUB.w - 58, fy, 52, 16, "NEXT >", col, false);
    if (mnu.page === 0) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(SUB.x + 6, fy, 52, 16); }
    if (mnu.page >= pages - 1) { mg.fillStyle = "rgba(0,0,0,0.7)"; mg.fillRect(SUB.x + SUB.w - 58, fy, 52, 16); }
    mText((mnu.page + 1) + "/" + pages, W / 2, fy + 6, "#888888", 1, "center");
  }
  ACHIEVEMENTS.slice(mnu.page * per, mnu.page * per + per).forEach((a, k) => {
    const i = mnu.page * per + k;
    const y = SUB.y + 19 + k * rh, has = !!unlocked[a.id];
    mBox(SUB.x + 6, y, SUB.w - 12, rh - 3, has ? "#ffd23f" : "#444444", has ? "#1a1400" : "#000000");
    const sc = 2, ix = SUB.x + 11, iy = y + 7;
    mg.fillStyle = has ? (Math.floor(mnu.t * 3 + i) % 6 ? "#ffd23f" : "#ffffff") : "#333333";
    ACH_ICON.forEach((r, j) => { for (let k = 0; k < 5; k++) if (r[k] === "#") mg.fillRect(ix + k * sc, iy + j * sc, sc, sc); });
    mText(a.name, SUB.x + 26, y + 4, has ? "#ffd23f" : "#888888", 1);
    for (const [j, l] of cabWrap([a.desc || ""], 46).slice(0, 2).entries()) mText(l, SUB.x + 26, y + 11 + j * 6, has ? "#ffffff" : "#666666", 1);
    if (has) mText("GOT", SUB.x + SUB.w - 10, y + 4, "#ffd23f", 1, "right");
  });
}
function drawBoardPage(col) {
  menuFrame("LEADERBOARDS", col);
  mButton(SUB.x + 8, SUB.y + 20, 102, 16, "MY TOP 5", col, mnu.tab === 0);
  mButton(SUB.x + SUB.w - 110, SUB.y + 20, 102, 16, "WORLD TOP 10", col, mnu.tab === 1);
  const me = readPlayer(), myId = menuMyId(), top = SUB.y + 42, rh = 16;
  if (mnu.tab === 0) {
    const mine = loadScores();
    for (let i = 0; i < 5; i++) {
      const y = top + i * (rh + 4);
      mBox(SUB.x + 8, y, SUB.w - 16, rh, i === 0 ? col : "#444444");
      if (mine[i] != null && me) hapAdd(SUB.x + 8, y, SUB.w - 16, rh);
      mText((i + 1) + ".", SUB.x + 16, y + 6, "#888888", 1);
      mText(mine[i] != null ? (me || "YOU") : "---", SUB.x + 40, y + 6, "#ffffff", 1);
      mText(mine[i] != null ? String(mine[i]).padStart(6, "0") : "------", SUB.x + SUB.w - 16, y + 6, i === 0 ? col : "#ffffff", 1, "right");
    }
    mText("SCORES ON THIS DEVICE", W / 2, top + 108, "#888888", 1, "center");
    mText(me ? "TAP ONE TO SEE YOUR PROFILE" : "MAKE A PROFILE IN THE ARCADE HUB", W / 2, top + 118, "#888888", 1, "center");
  } else {
    const list = menuWorld();
    if (!list.length) {
      mText(LEADERBOARD_URL ? "NO WORLD SCORES YET" : "THE WORLD BOARD IS OFF", W / 2, top + 50, "#ffffff", 1, "center");
      mText(worldBusy ? "LOADING..." : "GO ONLINE TO SEE THE BOARD", W / 2, top + 62, "#888888", 1, "center");
    }
    list.forEach((e, i) => {
      const y = top + i * rh, mine = (e.p && e.p === myId) || (!e.p && e.n === me);
      hapAdd(SUB.x + 8, y, SUB.w - 16, rh - 2);
      mBox(SUB.x + 8, y, SUB.w - 16, rh - 2, mine ? "#ffffff" : i === 0 ? "#ffd23f" : "#333333", mine ? cabMix(col, "#000000", 0.6) : "#000000");
      mText((i + 1) + ".", SUB.x + 16, y + 5, i === 0 ? "#ffd23f" : "#888888", 1);
      mText(e.n, SUB.x + 40, y + 5, "#ffffff", 1);
      mText(String(e.s).padStart(7, "0"), SUB.x + SUB.w - 26, y + 5, i === 0 ? "#ffd23f" : "#ffffff", 1, "right");
      mText(">", SUB.x + SUB.w - 15, y + 5, col, 1);
    });
    if (list.length) mText("TAP A NAME TO SEE THEIR PROFILE", W / 2, SUB.y + SUB.h - 10, "#888888", 1, "center");
  }
}
function boardTap(q) {
  if (inR(q, SUB.x + 8, SUB.y + 18, 102, 20)) { mnu.tab = 0; menuBeep(800); return; }
  if (inR(q, SUB.x + SUB.w - 110, SUB.y + 18, 102, 20)) { mnu.tab = 1; menuBeep(800); syncWorld(); return; }
  const top = SUB.y + 42;
  if (mnu.tab === 0) {
    const i = Math.floor((q.y - top) / 20);
    if (i >= 0 && i < 5 && loadScores()[i] != null && readPlayer() && q.y >= top) { menuBeep(990); menuHome("#profile"); }
    return;
  }
  const i = Math.floor((q.y - top) / 16), e = menuWorld()[i];
  if (!e || q.y < top) return;
  menuBeep(990);
  const mine = (e.p && e.p === menuMyId()) || (!e.p && e.n === readPlayer());
  menuHome(mine ? "#profile" : "#profile=" + encodeURIComponent(e.p || "") + "&name=" + encodeURIComponent(e.n));
}
const SET_ROWS = [
  { key: "trim", title: "TRIM COLOR", opts: ["auto"].concat(Object.keys(CAB_TRIMS)) },
  { key: "bezel", title: "BEZEL", opts: Object.keys(CAB_BEZELS) },
  { key: "back", title: "BACKDROP", opts: ["sweeps", "stars", "plain"] },
];
function setLayout() {          // every option's button, in logical px
  const out = [];
  let y = SUB.y + 22;
  for (const row of SET_ROWS) {
    y += 10;
    const n = row.opts.length, cols = row.key === "trim" ? 5 : n > 3 ? 3 : n;
    const bw = Math.floor((SUB.w - 16 - (cols - 1) * 4) / cols), bh = row.key === "trim" ? 18 : 20;
    row.opts.forEach((o, i) => out.push({ row, o, x: SUB.x + 8 + (i % cols) * (bw + 4), y: y + Math.floor(i / cols) * (bh + 4), w: bw, h: bh }));
    y += Math.ceil(n / cols) * (bh + 4) + 6;
  }
  return out;
}
function drawSetPage(col) {
  menuFrame("SETTINGS", col);
  const cur = cabSettings();
  let lastRow = null;
  for (const b of setLayout()) {
    if (b.row !== lastRow) { lastRow = b.row; mText(b.row.title, SUB.x + 8, b.y - 9, col, 1); }
    const on = (cur[b.row.key] || b.row.opts[0]) === b.o;
    hapAdd(b.x, b.y, b.w, b.h);
    mBox(b.x, b.y, b.w, b.h, on ? "#ffffff" : "#555555", "#000000");
    if (b.row.key === "trim") {
      if (b.o === "auto") { mText("AUTO", b.x + b.w / 2, b.y + 7, on ? "#ffffff" : "#aaaaaa", 1, "center"); }
      else { mg.fillStyle = CAB_TRIMS[b.o]; mg.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6); }
    } else if (b.row.key === "bezel") {
      const st = CAB_BEZELS[b.o];
      for (let i = 0; i < b.h - 10; i++) { mg.fillStyle = cabMix(st[0], st[1], Math.min(1, i / ((b.h - 10) / 2))); if (i > (b.h - 10) / 2) mg.fillStyle = cabMix(st[1], st[2], (i - (b.h - 10) / 2) / ((b.h - 10) / 2)); mg.fillRect(b.x + 3, b.y + 3 + i, 8, 1); }
      mText(b.o, b.x + 14 + (b.w - 14) / 2, b.y + 8, on ? "#ffffff" : "#aaaaaa", 1, "center");
    } else mText(b.o, b.x + b.w / 2, b.y + 8, on ? "#ffffff" : "#aaaaaa", 1, "center");
    if (on) { mg.fillStyle = "#ffffff"; mg.fillRect(b.x + 1, b.y + 1, b.w - 2, 1); mg.fillRect(b.x + 1, b.y + b.h - 2, b.w - 2, 1); }
  }
  mText("THE CABINET AROUND THE SCREEN CHANGES", W / 2, SUB.y + SUB.h - 18, "#888888", 1, "center");
  mText("AS YOU TAP. SHARED BY EVERY GAME.", W / 2, SUB.y + SUB.h - 10, "#888888", 1, "center");
}
function setTap(q) {
  const b = setLayout().find(b => inR(q, b.x, b.y, b.w, b.h));
  if (!b) return;
  const cur = cabSettings();
  cur[b.row.key] = b.o; cur.t = Date.now();      // t: the hub shares the newest look with your other devices
  try { localStorage.setItem(CAB_SET_KEY, JSON.stringify(cur)); } catch (e) {}
  menuBeep(1046);
  cabKey = ""; cabDraw();
}
// ----- CONTROLS: the touchpad's layout (this game) and drag sensitivity (every game) -----
function padPageLayout() {      // every button, in logical px
  const out = [], list = padLayoutList();
  const cols = Math.min(3, list.length), bw = Math.floor((SUB.w - 16 - (cols - 1) * 4) / cols), bh = 46;
  let y = SUB.y + 32;
  list.forEach((k, i) => out.push({ kind: "layout", o: k, x: SUB.x + 8 + (i % cols) * (bw + 4), y: y + Math.floor(i / cols) * (bh + 4), w: bw, h: bh }));
  y += Math.ceil(list.length / cols) * (bh + 4) + 20;
  const n = PAD_SENS.length, sw = Math.floor((SUB.w - 16 - (n - 1) * 4) / n);
  for (let i = 0; i < n; i++) out.push({ kind: "sens", o: i, x: SUB.x + 8 + i * (sw + 4), y, w: sw, h: 20 });
  return out;
}
function padMiniIcon(art, x, y, col) {
  const dark = cabMix(col, "#000000", 0.45);
  art.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === ".") return;
    mg.fillStyle = ch === "O" ? col : ch === "D" ? dark : "#ffffff";
    mg.fillRect(x + rx, y + ry, 1, 1);
  }));
}
function drawPadPage(col) {
  menuFrame("CONTROLS", col);
  const cur = padLayoutName(), step = padSensStep();
  let lastKind = null;
  for (const b of padPageLayout()) {
    if (b.kind !== lastKind) { lastKind = b.kind; mText(b.kind === "layout" ? (padLayoutList().includes("pad") ? "TOUCHPAD LAYOUT" : "PAD AND BUTTON SIDES") : "DRAG SENSITIVITY", SUB.x + 8, b.y - 10, col, 1); }
    const on = b.kind === "layout" ? b.o === cur : b.o === step;
    hapAdd(b.x, b.y, b.w, b.h);
    mBox(b.x, b.y, b.w, b.h, on ? "#ffffff" : "#555555", "#000000");
    if (on) { mg.fillStyle = "#ffffff"; mg.fillRect(b.x + 1, b.y + 1, b.w - 2, 1); mg.fillRect(b.x + 1, b.y + b.h - 2, b.w - 2, 1); }
    if (b.kind === "sens") { mText(String(b.o + 1), b.x + b.w / 2, b.y + 8, on ? "#ffffff" : "#aaaaaa", 1, "center"); continue; }
    // a little picture of the pad: one slab, or two halves with their own icons
    const halves = PAD_LAYOUTS[b.o].halves, px = b.x + 5, py = b.y + 5, pw = b.w - 10, ph = 24;
    const slab = (x, w, kind) => {
      mg.fillStyle = cabMix(col, "#000000", 0.8); mg.fillRect(x, py, w, ph);
      const n = kind === "fire" ? cabSlotCount() : 0;   // ability slots above the button
      for (let i = 0; i < n; i++) {
        const sw = Math.floor((w - 2 - (n - 1)) / n);
        mg.fillStyle = on ? cabMix(col, "#000000", 0.45) : "#444444"; mg.fillRect(x + 1 + i * (sw + 1), py + 1, sw, 4);
      }
      padMiniIcon(kind === "fire" ? CAB_FIRE_ICON : CAB_ICON, Math.round(x + (w - 13) / 2), py + (n ? 9 : 6), on ? col : "#888888");
    };
    if (halves[0] !== "fire" && halves[1] !== "fire") slab(px, pw, halves[0]);
    else {
      const hw = Math.round((pw - 2) * (halves[0] === "fire" ? 1 - PAD_MOVE_SHARE : PAD_MOVE_SHARE));
      slab(px, hw, halves[0]); slab(px + hw + 2, pw - hw - 2, halves[1]);
    }
    mText(PAD_LAYOUTS[b.o].name, b.x + b.w / 2, b.y + b.h - 10, on ? "#ffffff" : "#aaaaaa", 1, "center");
  }
  const sens = padPageLayout().filter(b => b.kind === "sens"), sy = sens[0].y + sens[0].h + 4;
  mText("SLOW", sens[0].x, sy, "#888888", 1);
  mText("FAST", sens[sens.length - 1].x + sens[sens.length - 1].w, sy, "#888888", 1, "right");
  const tips = { pad: CAB.pad && CAB.pad.fire ? "DRAG ON THE PAD TO MOVE. A HELD FINGER ALSO " + CAB.pad.fire + (/[SH]$/.test(CAB.pad.fire) ? "ES." : "S.") : "DRAG OR SWIPE ON THE PAD TO MOVE.",
    movefire: "DRAG ON THE PAD ON THE LEFT. HOLD THE BUTTON ON THE RIGHT TO " + ((CAB.pad && CAB.pad.fire) || "FIRE") + ".",
    firemove: "DRAG ON THE PAD ON THE RIGHT. HOLD THE BUTTON ON THE LEFT TO " + ((CAB.pad && CAB.pad.fire) || "FIRE") + "." };
  const slotTip = cabSlotCount() && padHalves().includes("fire") ? " THE SMALL SLOTS ABOVE IT HOLD SPECIALS (KEYS 1-" + cabSlotCount() + ")." : "";
  const tip = cabWrap([(tips[cur] || "") + slotTip], 52);
  tip.forEach((l, i) => mText(l, W / 2, sy + 18 + i * 8, "#ffffff", 1, "center"));
  mText("LAYOUT IS SAVED FOR THIS GAME.", W / 2, SUB.y + SUB.h - 18, "#888888", 1, "center");
  mText("SENSITIVITY IS SHARED BY EVERY GAME.", W / 2, SUB.y + SUB.h - 10, "#888888", 1, "center");
}
function padTap(q) {
  const b = padPageLayout().find(b => inR(q, b.x, b.y, b.w, b.h));
  if (!b) return;
  menuBeep(1046);
  if (b.kind === "layout") padSetLayout(b.o); else padSetSens(b.o);
}
function menuBox() { return { x: 4, y: 10, w: 140, h: 18 + MENU_ITEMS.length * MENU_ITEM_H + (menuPlaying() ? 12 : 4) }; }
function drawMain(col) {
  const b = menuBox();
  mBox(b.x, b.y, b.w, b.h, col);
  mBox(b.x + 2, b.y + 2, b.w - 4, b.h - 4, cabMix(col, "#000000", 0.6));
  mg.fillStyle = col; mg.fillRect(b.x, b.y, b.w, 14);
  mText(menuPlaying() ? "PAUSED" : "MENU", b.x + b.w / 2, b.y + 5, "#000000", 1, "center");
  MENU_ITEMS.forEach((it, i) => {
    const y = b.y + 17 + i * MENU_ITEM_H, on = i === mnu.sel;
    mg.fillStyle = on ? cabMix(col, "#000000", 0.55) : "#000000"; mg.fillRect(b.x + 4, y, b.w - 8, MENU_ITEM_H - 2);
    mText(it, b.x + 9, y + 4, on ? "#ffffff" : i === 0 ? col : "#ffffff", 2);
    hapAdd(b.x + 4, y, b.w - 8, MENU_ITEM_H - 2);
  });
  if (menuPlaying()) mText("GOING BACK SAVES YOUR GAME", b.x + b.w / 2, b.y + b.h - 9, "#888888", 1, "center");
}
function mainPick(i) {
  if (i === 0) menuClose();
  else if (i === 1) { menuBeep(990); menuHome(""); }
  else menuGo(["", "", "ach", "board", "set", "pad", "howto"][i]);
}
function drawResume(col) {
  const r = mnu.save, x = 20, y = 70, w = 200, h = 112;
  mBox(x, y, w, h, col);
  mBox(x + 2, y + 2, w - 4, h - 4, cabMix(col, "#000000", 0.6));
  mText("WELCOME BACK!", W / 2, y + 10, col, 2, "center");
  mText("YOU HAVE A SAVED GAME", W / 2, y + 30, "#ffffff", 1, "center");
  mText(r.line || "", W / 2, y + 40, "#ffd23f", 1, "center");
  mButton(x + 12, y + 58, w - 24, 20, "RESUME", col, true);
  mButton(x + 12, y + 84, w - 24, 18, "NEW GAME", col, false);
}
function resumeTap(q) {
  const x = 20, y = 70, w = 200;
  if (inR(q, x + 12, y + 56, w - 24, 24)) { menuBeep(1046); menuResume(); return; }
  if (inR(q, x + 12, y + 82, w - 24, 22)) { mnu.save = null; menuDropSave(); menuClose(); }
}

// ----- frame: follow the game canvas, draw the button or the open menu -----
let menuLastPos = "";
function menuFrameLoop(now) {
  menuSetTall();
  const pos = cvs.style.left + cvs.style.top + cvs.style.width + cvs.style.height + "|" + cabTall;
  if (pos !== menuLastPos) {
    menuLastPos = pos;
    mnuC.style.left = cvs.style.left; mnuC.style.top = cvs.style.top;
    mnuC.style.width = cvs.style.width; mnuC.style.height = (parseFloat(cvs.style.height) + cabTall) + "px";
  }
  mnu.t += 1 / 60;
  mg.clearRect(0, 0, mnuC.width, MH);
  hapRects = [];
  if (!mnu.open) { hapAdd(0, -6, 22, 16); hapAdd(cvs.width - 20, -6, 20, 16); }          // menu button, speaker
  else if (mnu.view !== "howto") hapAdd(0, -6, 22, 16);
  if (!mnu.open && typeof gameHapRects === "function") for (const b of gameHapRects()) hapAdd(b.x, b.y, b.w, b.h);   // the game's own canvas buttons
  const col = menuHud();
  if (!mnu.open) {
    mg.fillStyle = "#000000"; mg.fillRect(0, 0, 10, 8);
    menuIcon(1, 1, col);
  } else {
    mg.fillStyle = mnu.view === "howto" ? "#000000" : "rgba(0,0,0,0.6)"; mg.fillRect(0, 0, mnuC.width, MH);
    if (mnu.view !== "howto") { mg.fillStyle = "#000000"; mg.fillRect(0, 0, 10, 8); menuIcon(1, 1, "#ffffff"); }
    menuOX = menuPageOX(); menuOY = menuPageOY();
    mg.save(); mg.translate(menuOX, menuOY);
    if (mnu.view === "main") drawMain(col);
    else if (mnu.view === "ach") drawAchPage(col);
    else if (mnu.view === "board") drawBoardPage(col);
    else if (mnu.view === "set") drawSetPage(col);
    else if (mnu.view === "pad") drawPadPage(col);
    else if (mnu.view === "howto") drawHowTo(col);
    else if (mnu.view === "resume" && mnu.save) drawResume(col);
    mg.restore(); menuOX = menuOY = 0;
  }
  hapSync();
  requestAnimationFrame(menuFrameLoop);
}
function menuXY(e) {
  const r = cvs.getBoundingClientRect();
  return { x: (e.clientX - r.left) * cvs.width / r.width, y: (e.clientY - r.top) * cvs.height / r.height };
}
function menuTap(q) {
  const v = mnu.view;
  if (v === "resume") { resumeTap(q); return; }
  if (v === "howto") { howToTap(q); return; }
  if (v === "main") {
    const b = menuBox();
    if (q.y < 18 && q.x < 26) { menuClose(); return; }
    if (!inR(q, b.x, b.y, b.w, b.h)) { menuClose(); return; }
    const i = Math.floor((q.y - b.y - 17) / MENU_ITEM_H);
    if (i >= 0 && i < MENU_ITEMS.length) mainPick(i);
    return;
  }
  if (inR(q, SUB.x, SUB.y - 6, 40, 22)) { menuGo("main"); return; }
  if (!inR(q, SUB.x, SUB.y, SUB.w, SUB.h)) { menuGo("main"); return; }
  if (v === "board") boardTap(q);
  else if (v === "set") setTap(q);
  else if (v === "pad") padTap(q);
  else if (v === "ach") achTap(q);
}
// the achievements page shows 8 to a page, or 7 and page arrows when a game has more
const achPerPage = () => ACHIEVEMENTS.length > 8 ? 7 : 8;
function achTap(q) {
  const pages = Math.ceil(ACHIEVEMENTS.length / achPerPage());
  if (pages < 2) return;
  if (q.x > W / 2 && mnu.page < pages - 1) { mnu.page++; menuBeep(900); }
  else if (q.x <= W / 2 && mnu.page > 0) { mnu.page--; menuBeep(700); }
}
window.addEventListener("pointerdown", e => {
  try { unlockAudio(); } catch (err) {}
  const q = menuXY(e);
  if (!mnu.open) {
    if (q.y >= -14 && q.y < 18 && q.x >= -14 && q.x < 26) {
      e.stopImmediatePropagation();
      menuOpen("main");
    }
    return;
  }
  e.stopImmediatePropagation();
  const pq = { x: q.x - menuPageOX(), y: q.y - menuPageOY() };     // on the W x H page
  mnu.swipe = mnu.view === "howto" ? { id: e.pointerId, x: e.clientX, y: e.clientY, q: pq } : null;
  if (mnu.view !== "howto") menuTap(pq);
}, { capture: true, passive: false });
window.addEventListener("pointerup", e => {
  if (!mnu.open || !mnu.swipe || mnu.swipe.id !== e.pointerId) return;
  const r = cvs.getBoundingClientRect(), dx = (e.clientX - mnu.swipe.x) * cvs.width / r.width;
  const q = mnu.swipe.q;
  mnu.swipe = null;
  const n = menuPages().length;
  if (dx < -24) { if (mnu.page < n - 1) { mnu.page++; menuBeep(900); } }
  else if (dx > 24) { if (mnu.page > 0) { mnu.page--; menuBeep(700); } }
  else howToTap(q);
}, true);
window.addEventListener("keydown", e => {
  if (!mnu.open) {
    if (e.code === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); menuOpen("main"); }
    return;
  }
  e.stopImmediatePropagation(); e.preventDefault();
  const v = mnu.view;
  if (e.code === "KeyM") { try { toggleMute(); } catch (err) {} return; }
  if (v === "resume") { if (e.code === "Enter" || e.code === "Space") menuResume(); else if (e.code === "Escape") { mnu.save = null; menuDropSave(); menuClose(); } return; }
  if (e.code === "Escape" || e.code === "Backspace") { if (v === "main") menuClose(); else menuGo("main"); return; }
  if (v === "main") {
    if (e.code === "ArrowUp" || e.code === "KeyW") mnu.sel = (mnu.sel + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
    if (e.code === "ArrowDown" || e.code === "KeyS") mnu.sel = (mnu.sel + 1) % MENU_ITEMS.length;
    if (e.code === "Enter" || e.code === "Space") mainPick(mnu.sel);
  } else if (v === "howto") {
    const n = menuPages().length;
    if ((e.code === "ArrowRight" || e.code === "KeyD" || e.code === "Space") && mnu.page < n - 1) mnu.page++;
    if ((e.code === "ArrowLeft" || e.code === "KeyA") && mnu.page > 0) mnu.page--;
  } else if (v === "board" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) mnu.tab = 1 - mnu.tab;
  else if (v === "ach" && (e.code === "ArrowLeft" || e.code === "ArrowRight")) achTap({ x: e.code === "ArrowRight" ? W : 0, y: 0 });
}, true);
mnu.save = menuReadSave();
if (mnu.save) menuOpen("resume");
requestAnimationFrame(menuFrameLoop);
