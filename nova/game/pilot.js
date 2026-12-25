"use strict";
/* NOVA: pilot
   Medals mid-run, named Pilot Ranks with rewards, standing challenges,
   ship mastery, and the PILOT page on the title screen. Tunables are in
   data/pilot.js. Saved in arcade.<id>.pilot. */

const MEDAL = Object.fromEntries(PILOT.medals.map(m => [m.id, m]));
const MEDAL_CHAIN = PILOT.medals.filter(m => m.chain), MEDAL_STREAK = PILOT.medals.filter(m => m.streak).sort((a, b) => a.streak - b.streak);
const MEDAL_AB = PILOT.medals.filter(m => m.ab);
const CHAL = Object.fromEntries(PILOT.challenges.map(c => [c.id, c]));
const PILOT_KEY = "arcade." + GAME_ID + ".pilot";
const MAST = PILOT.mastery;

// ---------- saved pilot record ----------
// medals: lifetime count per medal; chal: the three challenges; mast: XP per ship; seen: the last rank rewarded
// news: unlocks (rank or mastery) earned since the UNLOCKS tab was last opened
let pilot = { medals: {}, chal: [], mast: {}, seen: 0, codex: {}, news: 0, wins: {} };   // wins: by ship (game/expedition.js)
function pilotLoad() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(PILOT_KEY) || "null"); } catch (e) {}
  if (d && typeof d === "object") {
    if (d.medals && typeof d.medals === "object") for (const k in d.medals) if (MEDAL[k]) pilot.medals[k] = Math.max(0, d.medals[k] | 0);
    if (d.mast && typeof d.mast === "object") for (const k in d.mast) if (SHIP_IDS.includes(k)) pilot.mast[k] = Math.max(0, +d.mast[k] || 0);
    if (d.wins && typeof d.wins === "object") for (const k in d.wins) if (SHIP_IDS.includes(k) && d.wins[k]) pilot.wins[k] = { n: Math.max(0, d.wins[k].n | 0), best: Math.max(0, d.wins[k].best | 0), deep: Math.max(0, d.wins[k].deep | 0) };
    if (Array.isArray(d.chal)) pilot.chal = d.chal.filter(c => c && CHAL[c.id]).map(c => ({ id: c.id, tier: clamp(c.tier | 0, 0, 2), prog: Math.max(0, +c.prog || 0) })).slice(0, 3);
    pilot.seen = Math.max(0, d.seen | 0); pilot.news = clamp(d.news | 0, 0, 99);
    if (d.codex && typeof d.codex === "object") for (const k in d.codex) if (CODEX.some(c => c.key === k)) pilot.codex[k] = 1;
  }
  if (!pilot.seen) pilot.seen = prRank();          // ranks reached before this update pay nothing
  while (pilot.chal.length < 3) pilot.chal.push(chalNew());
}
function pilotSave() { try { localStorage.setItem(PILOT_KEY, JSON.stringify(pilot)); } catch (e) {} }

// ---------- the Codex: lore for every boss, elite and area you have met ----------
const CODEX = [
  ...ENEMY_DATA.bossOrder.map(k => ({ key: "boss." + k, kind: "BOSS", name: BOSS_TYPES[k].name, col: (ENEMY_COL[k] || ENEMY_COL.boss)[0], lore: BOSS_TYPES[k].lore })),
  { key: "vetch", kind: "ALIEN SPECIES", name: ENEMY_DATA.vetch.name, col: ENEMY_DATA.vetch.col, lore: ENEMY_DATA.vetch.lore },   // b62
  ...ELITE.affixes.map(a => ({ key: "elite." + a.id, kind: "ELITE ALIEN", name: a.name + " ELITE", col: a.col, lore: a.lore })),
  ...AREAS.types.map(a => ({ key: "area." + a.id, kind: "AREA", name: a.name, col: a.col, lore: a.lore })),
  ...(ENEMY_DATA.alphas ? ENEMY_DATA.alphas.order.map(k => ({ key: "alpha." + k, kind: "ALPHA", name: ENEMY_DATA.alphas[k].name, col: ENEMY_COL[k][0], lore: ENEMY_DATA.alphas[k].lore })) : []),   // b65/b70
  // b82: the Brood Matron and the Siege Beetle are big elites now (keys kept, so the Codex you already have stays)
  ...(ENEMY_DATA.alphas && ENEMY_DATA.alphas.bigElites ? [{ key: "bigelite", kind: "ELITE ALIEN", name: "BIG ELITES", col: "#ffd23a", lore: ENEMY_DATA.alphas.bigElites.lore },
    ...ENEMY_DATA.alphas.bigElites.kinds.map(k => ({ key: "alpha." + k, kind: "BIG ELITE", name: ENEMY_DATA.alphas[k].name, col: ENEMY_COL[k][0], lore: ENEMY_DATA.alphas[k].lore }))] : []),
  ...Object.keys(ENEMIES).filter(k => ENEMIES[k].lore && !ENEMIES[k].bossOnly).map(k => ({ key: "caste." + k, kind: "ALIEN CASTE", name: ENEMIES[k].name, col: (ENEMY_COL[k] || ENEMY_COL.manta)[0], lore: ENEMIES[k].lore })),   // b71: the Mender
  { key: "formation", kind: "ALIEN FORMATION", name: "COMMANDER", col: "#ffd23a", lore: ENEMY_DATA.formation.lore },
  { key: "relay", kind: "HARROW SHIELD", name: "RELAY", col: ENEMY_COL.relay[0], lore: ENEMIES.relay.lore },
  { key: "pylon", kind: "SPINDLE TETHER", name: "PYLON", col: ENEMY_COL.pylon[0], lore: ENEMIES.pylon.lore },
  { key: "flare", kind: "COSMIC EVENT", name: "SOLAR FLARE", col: "#ffb347", lore: ENEMY_DATA.flare.lore },
  // b38 sector events (data/areas.js AREAS.events)
  ...AREAS.heat.filter(h => h.event && AREAS.events[h.event]).map(h => ({ key: "event." + h.event, kind: "SECTOR EVENT", name: h.short || h.name, col: AREAS.eventCol, lore: AREAS.events[h.event].lore })),
];
function codexSee(key) {
  if (pilot.codex[key] || !CODEX.some(c => c.key === key)) return;
  pilot.codex[key] = 1;
  if (state !== "title" && key !== "area." + AREAS.start) pilotToast({ kind: "codex", text: "CODEX", sub: CODEX.find(c => c.key === key).name, col: "#9a98b8" });
}

// ---------- pilot rank ----------
const rankTitle = (r = prRank()) => { let t = PILOT.rankNames[0][1]; for (const [from, name] of PILOT.rankNames) if (r >= from) t = name; return t; };
const rankReward = r => Math.floor(PILOT.rankReward.base + PILOT.rankReward.perRank * r + 1e-6);
// a new rank pays gems straight into the vault, once per rank
function pilotRankCheck() {
  const r = prRank();
  if (r <= pilot.seen) return;
  while (pilot.seen < r) {
    pilot.seen++;
    const n = rankReward(pilot.seen);
    earn(n, "rank", "vault");
    pilotToast({ kind: "rank", text: "RANK " + pilot.seen + " " + rankTitle(pilot.seen), sub: "+" + n + " GEMS TO THE VAULT", col: VIOLET });
    for (const u of prUnlocks()) if (u.rank === pilot.seen) { pilotToast({ kind: "unlock", text: "UNLOCKED", sub: u.text, col: "#ffd23a" }); pilot.news++; }
  }
  beep(988, 0.08); beep(1318, 0.14);
  prSave(); pilotSave();
}

// ---------- ship mastery ----------
const masteryXP = id => pilot.mast[id] || 0;
function masteryLv(id) { const xp = masteryXP(id); let lv = 1; while (lv < MAST.need.length && xp >= MAST.need[lv]) lv++; return lv; }
const masteryMax = () => MAST.need.length;
const masteryPerk = lv => MAST.perks.find(p => p.lv === lv);
// stat mods from the ship's mastery level (read by computeStats)
function masteryMods(acc, lv) { for (const p of MAST.perks) if (p.lv <= lv) addMods(acc, p.mods, 1, "mastery " + p.lv); }

// all XP (kills, medals) lands here too: it fills the ship you fly and checks for a new rank
function pilotXP(n) {
  const id = prRun.s2 || hullNow().id, before = masteryLv(id);
  pilot.mast[id] = masteryXP(id) + n;
  const lv = masteryLv(id);
  if (lv > before) {
    const pk = masteryPerk(lv);
    pilotToast({ kind: "mastery", text: hullNow().name + " MASTERY " + lv, sub: pk ? pk.text : "", col: PLAYER_COL });
    if (pk) pilot.news++;
    statsDirty(); beep(1180, 0.1);
  }
  pilotRankCheck();
}

// ---------- challenges ----------
function chalNew() {
  const have = pilot.chal.map(c => c.id), pool = PILOT.challenges.filter(c => !have.includes(c.id));
  const t = pool[Math.floor(Math.random() * pool.length)] || PILOT.challenges[0];
  const [lo, hi2] = PILOT.challengeTierByRank.find(([r]) => prRank() >= r)[1];
  return { id: t.id, tier: lo + Math.floor(Math.random() * (hi2 - lo + 1)), prog: 0 };
}
const chalGoal = c => CHAL[c.id].n[c.tier];
const chalText = c => CHAL[c.id].text.replace("{n}", chalGoal(c));
// something happened that challenges may count. best challenges keep the highest value seen.
function pilotEvent(ev, n = 1) {
  if (state === "title") return;
  jobEvent(ev, n);                                 // a depot contract counts the same events (game/depot.js)
  pilot.chal.forEach((c, i) => {
    const t = CHAL[c.id];
    if (t.ev !== ev) return;
    c.prog = t.best ? Math.max(c.prog, n) : c.prog + n;
    if (c.prog >= chalGoal(c)) chalDone(i);
  });
}
function chalDone(i) {
  const c = pilot.chal[i], T = PILOT.challengeTiers[c.tier];
  pilot.chal.splice(i, 1);
  pilot.chal.splice(i, 0, chalNew());
  earn(T.gems, "challenge", "vault"); prRankXP += T.xp;
  pilotToast({ kind: "chal", text: "CHALLENGE DONE", sub: "+" + T.xp + " XP +" + T.gems + " GEMS TO THE VAULT", col: "#62eaff" });
  beep(1046, 0.08); beep(1568, 0.16);
  pilotRankCheck(); prSave(); pilotSave();
}

// ---------- medals ----------
let medalRun = null, medalToasts = [];
let abCtx = null;   // the ability use whose kills are being scored right now (medalAbUse); null for everything else
function medalRunStart() {
  codexSee("area." + AREAS.start);
  medalRun = { got: {}, n: 0, streak: 0, multi: 0, multiT: -99, rockT: [], flitT: [], gems: 0, lost: false, warpT: -99 };
  abCtx = null;
  medalToasts = [];
}
medalRunStart();
// x, y: where it was earned (a kill): it floats up from there; with none it joins the top-left list
function medal(id, x, y) {
  const m = MEDAL[id];
  if (!m || state === "title" || !medalRun) return;
  const T = PILOT.tiers[m.tier];
  medalRun.got[id] = (medalRun.got[id] | 0) + 1; medalRun.n++;
  pilot.medals[id] = (pilot.medals[id] | 0) + 1;
  const pts = addScore(m.points != null ? m.points : T.points, "medal");
  prXP(T.xp);
  statAdd("medal " + m.name);
  if (x != null) medalPopup(x, y, m, pts);
  else pilotToast({ kind: "medal", m, text: m.name, sub: "+" + pts, col: T.col });
  beep(880 + m.tier * 220, 0.06);
  pilotEvent("medal");
  if (m.tier >= 2) pilotEvent("gold");
}
// the floating medal over a kill: its name, then "+points", sized and coloured by tier. Medals that pop
// at the same moment (one kill, or a Nova Pulse downing several) stack upward instead of overlapping,
// above the kill's own "+score" popup (which sits 6px above it).
const medalPopupH = T => { const sc = T.scale || 1; return 5 * sc + 2 + 5 * Math.max(1, sc - 1) + 2; };
const medalPopupW = (T, name, sub) => { const sc = T.scale || 1; return Math.max(textWidth(name, sc), textWidth(sub, Math.max(1, sc - 1))); };
function medalPopup(x, y, m, pts) {
  const T = PILOT.tiers[m.tier], h = medalPopupH(T), sub = "+" + pts, w = medalPopupW(T, m.name, sub);
  const cx = clamp(x, w / 2 + 2, FW - w / 2 - 2);
  let top = y - 6 - h;
  for (let pass = 0, moved = true; moved && pass < 30; pass++) {
    moved = false;
    for (const q of popups) {
      if (!q.m || time - q.born > 0.05) continue;
      if (Math.abs(q.cx - cx) * 2 >= q.w + w + 4) continue;           // side by side: no overlap
      if (top + h <= q.y || top >= q.y + q.h) continue;
      top = q.y - h; moved = true;
    }
  }
  const life = PILOT.popupSecs + PILOT.popupTierSecs * m.tier;
  popups.push({ m, T, x: cx, cx, w, h, y: top, born: time, text: m.name, sub, life, life0: life });
}
function pilotToast(t) {
  t.t = 0; medalToasts.push(t);
  while (medalToasts.length > PILOT.toastMax) medalToasts.shift();
}
const toastLife = t => PILOT.toastSecs + (t.kind === "medal" ? 0 : t.kind === "unlock" ? 2.5 : 1);   // unlocks stay up longer
// draw one floating medal (draw.js calls it for popups with .m)
function drawMedalPopup(q) {
  const T = q.T, sc = T.scale || 1, sc2 = Math.max(1, sc - 1), age = q.life0 - q.life;
  const col = T.flash ? PILOT.tiers[Math.floor(age * 12) % PILOT.tiers.length].col : T.col;
  const x = q.x, y = Math.max(1, Math.round(q.y)) + TOP, y2 = y + 5 * sc + 2;
  ctx.globalAlpha = clamp(q.life / 0.3, 0, 1);
  const pop = age < 0.08 ? 1 : 0;                       // a 1px jump as it appears
  text(q.text, x + 1, y + 1 - pop, "#000000", sc, "center"); text(q.sub, x + 1, y2 + 1 - pop, "#000000", sc2, "center");
  text(q.text, x, y - pop, col, sc, "center"); text(q.sub, x, y2 - pop, "#ffffff", sc2, "center");
  ctx.globalAlpha = 1;
}
function updateMedalToasts(dt) {
  for (const t of medalToasts) t.t += dt;
  medalToasts = medalToasts.filter(t => t.t < toastLife(t));
}

// --- what earns them (called from the game code) ---
// a kill by the player: raider, comet or the Harrow (multi-kills and sprees); e: where it was
function medalKill(kind, e) {
  if (!medalRun || state === "title") return;
  const R = medalRun, x = e.x, y = e.y;
  R.multi = time - R.multiT <= PILOT.multiSecs ? R.multi + 1 : 1; R.multiT = time;
  for (const m of MEDAL_CHAIN) if (m.chain === R.multi) medal(m.id, x, y);
  R.streak++;
  const top = MEDAL_STREAK[MEDAL_STREAK.length - 1];
  for (const m of MEDAL_STREAK) if (m.streak === R.streak) medal(m.id, x, y);
  if (top && R.streak > top.streak && (R.streak - top.streak) % PILOT.streakRepeat === 0) medal(top.id, x, y);
  if (kind === "raider" && ship && ship.alive) {
    if (wdist(ship.x, ship.y, e.x, e.y) < PILOT.pointBlank) medal("pointblank", x, y);
    if (speedMul() >= 4) medal("afterburner", x, y);
    if (time - R.warpT <= PILOT.phaseSecs) medal("phase", x, y);
  }
  medalAbHit("kills", x, y);
}
// ability medals: an ability starts a use (useObj = medalAbUse(A)); code that scores for it sets abCtx = that use
const medalAbUse = A => ({ ab: A.id, kills: 0, rocks: 0, got: {} });
function medalAbHit(what, x, y) {
  const u = abCtx;
  if (!u || !medalRun || state === "title") return;
  u[what]++;
  for (const m of MEDAL_AB) {
    if (m.ab !== u.ab || u.got[m.id]) continue;
    const ok = m.kills ? u.kills >= m.kills : m.rocks ? u.rocks >= m.rocks : m.hits ? u.kills + u.rocks >= m.hits : false;
    if (ok) { u.got[m.id] = 1; medal(m.id, x, y); }
  }
}
function medalWarp() { if (medalRun) medalRun.warpT = time; }
function medalShipLost() { if (medalRun) { medalRun.streak = 0; medalRun.lost = true; } }
function medalRock(x, y) {
  if (!medalRun || state === "title") return;
  const [n, secs] = PILOT.avalanche, a = medalRun.rockT;
  a.push(time); while (a.length && a[0] < time - secs) a.shift();
  if (a.length >= n) { medal("avalanche", x, y); a.length = 0; }
  medalAbHit("rocks", x, y);
  pilotEvent("rock");
}
function medalFlitter(x, y) {
  if (!medalRun || state === "title") return;
  const [n, secs] = PILOT.flock, a = medalRun.flitT;
  a.push(time); while (a.length && a[0] < time - secs) a.shift();
  if (a.length >= n) { medal("flock", x, y); a.length = 0; }
  medalAbHit("kills", x, y);
  pilotEvent("flitter");
}
function medalGem() {
  if (!medalRun || state === "title") return;
  if (++medalRun.gems === PILOT.prospector) medal("prospector");
  pilotEvent("gem");
}
// the wave is cleared (before the gates open)
function medalSectorClear() {
  if (!medalRun) return;
  const heat = areaHeat.length;
  if (!waveLost) { medal("clean"); pilotEvent("clean"); }
  if (heat >= 2) medal("heatrun");
  if (heat >= 3 && !waveLost) medal("trial");
  if (heat > 0) pilotEvent("heatClear");
  pilotEvent("area." + area.id);
}
function medalSectorStart() { if (medalRun) medalRun.gems = 0; pilotEvent("wave", wave); pilotSave(); }
function medalGameOver() { pilotEvent("score", score); pilotSave(); }
const medalGold = () => medalRun ? PILOT.medals.filter(m => m.tier >= 2).reduce((s, m) => s + (medalRun.got[m.id] | 0), 0) : 0;

// ---------- drawing: medals on the field, top left ----------
const MEDAL_ART = [".RR.RR.", "..R.R..", ".#####.", "##w####", "#w#####", "#######", ".#####."];
function drawMedalIcon(x, y, col, sc = 1, dim = false) {
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
    const ch = MEDAL_ART[r][c];
    if (ch === ".") continue;
    ctx.fillStyle = dim ? "#33333d" : ch === "R" ? "#c8456a" : ch === "w" ? "#ffffff" : (r >= 5 ? mixHex(col, "#000000", 0.3) : col);
    ctx.fillRect(x + c * sc, y + r * sc, sc, sc);
  }
}
function drawRankStar(x, y, col) {
  ctx.fillStyle = col;
  ctx.fillRect(x + 3, y, 1, 7); ctx.fillRect(x, y + 3, 7, 1); ctx.fillRect(x + 2, y + 2, 3, 3);
}
function drawMedalToasts() {
  if (!medalToasts.length || (state !== "play" && state !== "dying")) return;
  medalToasts.forEach((t, i) => {
    const life = toastLife(t);
    const slide = Math.min(1, t.t * 8, (life - t.t) * 6), x = Math.round(3 - (1 - slide) * 90), y = TOP + 13 + i * 10;
    if (t.kind === "medal") drawMedalIcon(x, y, t.col); else drawRankStar(x, y, t.col);
    text(t.text, x + 10, y + 1, t.col);
    text(t.sub, x + 12 + t.text.length * 4, y + 1, "#ffffff");
  });
}

// ---------- the PILOT page (title screen) ----------
let pilotOpen = false, pilotTab = 0, pilotSel = -1, pilotPage = 0;
const PT_PER = 24;                                   // medals on one page of the MEDALS tab (8 rows of 3)
const ptPages = () => Math.ceil(PILOT.medals.length / PT_PER);
const PT_PREV = { x: 176, y: 213, w: 26, h: 13 }, PT_NEXT = { x: 208, y: 213, w: 26, h: 13 };
const PT_TITLE = { x: 54, y: 157, w: 132, h: 13 };
const PT_TABS = ["PILOT", "MEDALS", "CODEX", "UNLOCKS"];
const PT_TAB = i => ({ x: 6 + i * 57.5, y: 29, w: 55, h: 14 });
const PT_BACK = { x: 6, y: 230, w: 64, h: 18 }, PT_GO = { x: 170, y: 230, w: 64, h: 18 };
const PT_CELL = i => ({ x: 6 + (i % 3) * 77, y: 47 + Math.floor(i / 3) * 18, w: 74, h: 16 });
const PT_LORE = i => ({ x: 6 + (i % 3) * 77, y: 47 + Math.floor(i / 3) * 14, w: 75, h: 12 });   // b38: 3 columns (sector events joined the Codex)
function pilotTap(q) {
  if (!pilotOpen) {
    if (!prShopOpen && !hangarOpen && prIn(q, PT_TITLE)) { pilotOpen = true; pilotTab = 0; pilotSel = -1; beep(880); return true; }
    return false;
  }
  for (let i = 0; i < PT_TABS.length; i++) if (prIn(q, PT_TAB(i))) {
    pilotTab = i; pilotSel = -1; beep(660);
    if (i === 3 && pilot.news) { pilot.news = 0; pilotSave(); }
    return true;
  }
  if (pilotTab === 1) {
    const n = ptPages();
    if (n > 1 && prIn(q, PT_PREV)) { pilotPage = (pilotPage + n - 1) % n; pilotSel = -1; beep(660); return true; }
    if (n > 1 && prIn(q, PT_NEXT)) { pilotPage = (pilotPage + 1) % n; pilotSel = -1; beep(660); return true; }
    for (let k = 0; k < PT_PER; k++) {
      const i = pilotPage * PT_PER + k;
      if (i < PILOT.medals.length && prIn(q, PT_CELL(k))) { pilotSel = i; beep(660); return true; }
    }
  }
  if (pilotTab === 2) for (let i = 0; i < CODEX.length; i++) if (prIn(q, PT_LORE(i))) { pilotSel = i; beep(660); return true; }
  if (prIn(q, PT_BACK)) { pilotOpen = false; beep(660); }
  else if (prIn(q, PT_GO)) { pilotOpen = false; startGame(); }
  return true;
}
function pilotBar(x, y, w, f, col) {
  ctx.fillStyle = "#26263a"; ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(f, 0, 1)), 3);
}
function drawPilot() {
  ctx.fillStyle = "rgba(3,7,18,0.97)"; ctx.fillRect(2, 8, W - 4, 246);
  prBox(5, 8, 230, 18, "#081522", "#2b7892");
  text("NOVA FLEET // PILOT RECORD", 12, 14, "#62eaff");
  prCurIcon(176, 12); text(String(prBankN), 230, 13, PROG.curCol, 1, "right");
  PT_TABS.forEach((l, i) => {
    const b = PT_TAB(i), on = pilotTab === i, news = i === 3 && pilot.news > 0;
    prBox(b.x, b.y, b.w, b.h, on ? "#102a36" : "#0b1725", on ? "#62eaff" : news ? "#ffd23a" : "#334455");
    text(l, b.x + b.w / 2, b.y + 4, on ? "#62eaff" : news ? "#ffd23a" : "#8ea9c4", 1, "center");
  });
  if (pilotTab === 0) drawPilotRecord(); else if (pilotTab === 1) drawPilotMedals(); else if (pilotTab === 2) drawPilotCodex(); else drawPilotUnlocks();
  prBox(PT_BACK.x, PT_BACK.y, PT_BACK.w, PT_BACK.h, "#12121a", "#666688");
  text("BACK", PT_BACK.x + PT_BACK.w / 2, PT_BACK.y + 7, "#ffffff", 1, "center");
  prBox(PT_GO.x, PT_GO.y, PT_GO.w, PT_GO.h, "#0b1725", "#62eaff");
  text("LAUNCH", PT_GO.x + PT_GO.w / 2, PT_GO.y + 7, "#62eaff", 1, "center");
}
function drawPilotRecord() {
  const ri = prRankInfo(), r = ri.rank;
  drawRankStar(8, 50, VIOLET);
  text(rankTitle(r), 18, 49, VIOLET, 2);
  text("RANK " + r, 232, 52, "#ffffff", 1, "right");
  pilotBar(8, 66, 224, ri.into / ri.need, VIOLET);
  text(Math.floor(ri.into) + " / " + ri.need + " XP", 8, 72, "#9a98b8");
  text("NEXT RANK +" + rankReward(r + 1) + " GEMS", 232, 72, "#9a98b8", 1, "right");
  const nu = prNextUnlock();
  text(nu ? "UNLOCKS AT " + nu.rank + ": " + nu.text : "EVERY UNLOCK EARNED", 8, 81, "#6b7a90");
  text("CHALLENGES", 8, 93, "#c8c0d8");
  pilot.chal.forEach((c, i) => {
    const y = 101 + i * 23, T = PILOT.challengeTiers[c.tier], g = chalGoal(c);
    prBox(6, y, 228, 21, "#12121a", "#333344");
    text(chalText(c), 10, y + 3, "#ffffff");
    text(T.name, 230, y + 3, "#ffd23a", 1, "right");
    pilotBar(10, y + 11, 120, c.prog / g, "#62eaff");
    text(Math.min(Math.floor(c.prog), g) + "/" + g, 134, y + 10, "#9a98b8");
    text("+" + T.xp + " XP +" + T.gems + " GEMS", 230, y + 12, PROG.curCol, 1, "right");
  });
  const h = hullNow(), lv = masteryLv(h.id), xp = masteryXP(h.id), max = lv >= masteryMax();
  text("SHIP MASTERY", 8, 174, "#c8c0d8");
  text(h.name + "  LV " + lv + (max ? "  MASTERED" : ""), 232, 174, PLAYER_COL, 1, "right");
  const lo = MAST.need[lv - 1], hi2 = max ? lo : MAST.need[lv];
  pilotBar(8, 183, 224, max ? 1 : (xp - lo) / (hi2 - lo), PLAYER_COL);
  text(max ? Math.floor(xp) + " XP" : Math.floor(xp - lo) + " / " + (hi2 - lo) + " XP", 8, 189, "#9a98b8");
  const pk = masteryPerk(lv + 1);
  if (pk) text("LV " + pk.lv + ": " + pk.text, 232, 189, "#9a98b8", 1, "right");
  const have = MAST.perks.filter(p => p.lv <= lv).map(p => p.text);
  text(have.length ? have.slice(-3).join("  ") : "LEVEL UP TO EARN PERKS", 8, 200, have.length ? "#62eaff" : "#6b7a90");
  if (have.length > 3) text("+" + (have.length - 3) + " MORE", 232, 210, "#6b7a90", 1, "right");
  const w = winsOf(h.id);                             // this ship's expeditions (game/expedition.js)
  text(w.n ? "WINS " + w.n + (w.best ? "   BEST " + clockText(w.best) : "") + "   DEEPEST SECTOR " + w.deep
    : "NO WINS YET: BEAT THE HARROW AT SECTOR " + EXPED.sectors, 8, 220, w.n ? "#ffd23a" : "#6b7a90");
  text("EVERY SHIP LEVELS ON ITS OWN", 8, 210, "#6b7a90");
}
function drawPilotMedals() {
  const total = PILOT.medals.reduce((s, m) => s + (pilot.medals[m.id] | 0), 0), n = ptPages();
  pilotPage = clamp(pilotPage, 0, n - 1);
  PILOT.medals.slice(pilotPage * PT_PER, (pilotPage + 1) * PT_PER).forEach((m, k) => {
    const i = pilotPage * PT_PER + k, b = PT_CELL(k), got = pilot.medals[m.id] | 0, T = PILOT.tiers[m.tier], sel = pilotSel === i;
    prBox(b.x, b.y, b.w, b.h, sel ? "#24203a" : "#12121a", sel ? "#62eaff" : got ? mixHex(T.col, "#000000", 0.5) : "#26263a");
    drawMedalIcon(b.x + 3, b.y + 4, T.col, 1, !got);
    text(m.name.length > 15 ? m.name.slice(0, 15) : m.name, b.x + 12, b.y + 2, got ? "#ffffff" : "#666677");
    text(got ? "X" + got : T.name, b.x + 12, b.y + 9, got ? T.col : "#444455");
  });
  const m = PILOT.medals[pilotSel];
  if (m) {
    const T = PILOT.tiers[m.tier];
    text(m.name + "  " + T.name + "  +" + (m.points != null ? m.points : T.points) + " PTS +" + T.xp + " XP", 8, 196, T.col);
    text(m.desc, 8, 205, "#cccccc");
  } else text("TAP A MEDAL TO SEE HOW TO EARN IT", 8, 196, "#9a98b8");
  text("MEDALS EARNED " + total, 8, 217, "#62eaff");
  if (n > 1) {
    text((pilotPage + 1) + "/" + n, PT_PREV.x - 6, 217, "#9a98b8", 1, "right");
    for (const [b, l] of [[PT_PREV, "<"], [PT_NEXT, ">"]]) {
      prBox(b.x, b.y, b.w, b.h, "#0b1725", "#62eaff");
      text(l, b.x + b.w / 2, b.y + 4, "#62eaff", 1, "center");
    }
  }
}

function drawPilotCodex() {
  CODEX.forEach((c, i) => {
    const b = PT_LORE(i), seen = !!pilot.codex[c.key], sel = pilotSel === i;
    prBox(b.x, b.y, b.w, b.h, sel ? "#24203a" : "#12121a", sel ? "#62eaff" : seen ? mixHex(c.col, "#000000", 0.5) : "#26263a");
    text(seen ? c.name : "???", b.x + 3, b.y + 3, seen ? c.col : "#444455");
  });
  const c = CODEX[pilotSel], y0 = 47 + Math.ceil(CODEX.length / 3) * 14 + 3;
  if (!c) { text("TAP AN ENTRY. NEW ONES UNLOCK AS YOU MEET THEM.", 8, y0 + 2, "#9a98b8"); return; }
  if (!pilot.codex[c.key]) { text("NOT YET ENCOUNTERED", 8, y0 + 2, "#666677"); return; }
  text(c.name, 8, y0 + 2, c.col); text(c.kind, 232, y0 + 2, "#6b7a90", 1, "right");
  let y = y0 + 11;
  for (const l of wrapText([c.lore || ""], 56)) { if (y > 222) break; text(l, 8, y, "#cccccc"); y += 7; }
}

// UNLOCKS: what each Pilot Rank opens (left) and what each mastery level of the ship you fly adds (right)
function drawPilotUnlocks() {
  const r = prRank(), u = prUnlocks();
  text("PILOT RANK " + r, 8, 47, VIOLET);
  u.forEach((x, i) => {
    const y = 56 + i * 8, got = r >= x.rank;
    text((x.rank < 10 ? " " : "") + x.rank, 8, y, got ? VIOLET : "#555566");
    text(x.text.length > 22 ? x.text.slice(0, 22) : x.text, 20, y, got ? "#ffffff" : "#666677");
  });
  const nx = u.find(x => x.rank > r);
  text(nx ? "NEXT: RANK " + nx.rank : "ALL RANK UNLOCKS EARNED", 8, 58 + u.length * 8, "#9a98b8");
  const h = hullNow(), lv = masteryLv(h.id);
  ctx.fillStyle = "#26263a"; ctx.fillRect(118, 47, 1, 172);
  text(h.name + " LV " + lv, 124, 47, PLAYER_COL);
  MAST.perks.forEach((p, i) => {
    const y = 56 + i * 8, got = lv >= p.lv;
    text((p.lv < 10 ? " " : "") + p.lv, 124, y, got ? PLAYER_COL : "#555566");
    text(p.text, 136, y, got ? "#ffffff" : "#666677");
  });
  text("EVERY SHIP LEVELS", 124, 62 + MAST.perks.length * 8, "#9a98b8");
  text("ON ITS OWN: FLY IT", 124, 70 + MAST.perks.length * 8, "#9a98b8");
  text("TO EARN ITS PERKS", 124, 78 + MAST.perks.length * 8, "#9a98b8");
}

pilotLoad();
