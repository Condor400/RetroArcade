"use strict";
/* NOVA: progress
   The vault (banked gems), the Armory, Pilot Rank, saved progress, this run,
   the shop screen and the Nova Fleet hangar. Gems moving in and out go through
   game/economy.js (earn, pay, bank). */

// ---------- NOVA progression: vault gems, Armory, Pilot Rank ----------
const PROG = {
  cur: ECO.currency, curIcon: "gem", curCol: "#6ffff0", shop: ECO.shop, rankName: ECO.rankName, unit: ECO.unit,
  lvAt: null, lvCol: VIOLET, goY: 126,
  ach: { first: "salvage", max: "fullsalvage" },
  tracks: CFG.upgrades,
  charms: CFG.charms,
  get boons() { return ECO.levelUpBoonCards ? BOONS : []; },   // boon cards on level up (off: the ships carry their boons)
  warp: ECO.warp,                              // warp start: needs this Pilot Rank and a best wave this high
};
const FEAT = ECO.feats;                        // gems for feats (into the purse)

// ---------- RPG progress ----------
// b40: gems are the currency. They are earned in play into the run's purse and only
// kept once banked at a Supply Depot (game/economy.js); the vault buys Armory ranks
// and Hangar frames.
// Every kill's XP also fills a permanent rank, which unlocks charms, more
// charm sockets, Armory tracks and warp starts. Abilities come with the ship. In a run, XP levels give
// boon cards when ECO.levelUpBoonCards is on. Saves: arcade.<id>.vault / .shop / .rank
// (the old .bank key held Nova Shards: it is no longer read, no conversion).
const PR_COST = CFG.upgradeCosts;
const PR_RANK_BASE = ECO.rankBase, PR_RANK_STEP = ECO.rankStep;   // rank r needs BASE + STEP x r XP
const PR_CHARM_RANK = ECO.charmRank, PR_SOCKET_RANKS = ECO.socketRanks;
const PR_BANK_KEY = "arcade." + GAME_ID + ".vault", PR_SHOP_KEY = "arcade." + GAME_ID + ".shop", PR_RANK_KEY = "arcade." + GAME_ID + ".rank";
const PR_RARITY = CFG.rarity;
if (typeof FONT === "object") {                       // two glyphs the shop needs
  FONT["%"] = FONT["%"] || "101001010100101";
  FONT[">"] = FONT[">"] || "100010001010100";
}
// 7x7 icons for tracks, charms, boons and the currency (ICONS in data/sprites.js)
const PR_ICONS = ICONS;
function prIcon(name, cx, cy, col, sc = 1) {          // draw an icon centred on (cx, cy)
  const rows = PR_ICONS[name] || PR_ICONS.star;
  const x0 = Math.round(cx - 3.5 * sc), y0 = Math.round(cy - 3.5 * sc);
  const at = (x, y) => (rows[y] && rows[y][x]) || ".";
  const hi = mixHex(col, "#ffffff", 0.45), lo = mixHex(col, "#000000", 0.4);
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
    const ch = rows[y][x];
    if (ch === ".") continue;
    // 16-bit bevel: lit on top-left edges, shaded on bottom-right edges
    let c = ch === "w" ? "#ffffff" : col;
    if (ch === "#") {
      const openTL = at(x, y - 1) === "." || at(x - 1, y) === ".", openBR = at(x, y + 1) === "." || at(x + 1, y) === ".";
      if (openTL && !openBR) c = hi; else if (openBR && !openTL) c = lo;   // thin strokes keep the plain color
    }
    ctx.fillStyle = c; ctx.fillRect(x0 + x * sc, y0 + y * sc, sc, sc);
  }
}
function prBox(x, y, w, h, fill, edge) {
  ctx.fillStyle = edge; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
}
const prIn = (q, b) => q.x >= b.x && q.x < b.x + b.w && q.y >= b.y && q.y < b.y + b.h;

// ----- saved progress -----
let prBankN = 0, prScrap = 0, prShop = null, prRankXP = 0, prBest = 0;   // prScrap: salvage scrap (b41)
function prLoad() {
  try { const v = JSON.parse(localStorage.getItem(PR_BANK_KEY) || "{}"), n = v && Number(v.gems); prBankN = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; prScrap = Math.max(0, (v && v.scrap) | 0); } catch (e) { prBankN = 0; prScrap = 0; }
  prShop = { r: {}, own: [], eq: [], s2: SHIPS[0].id, warp: 0 };   // older saves' ability picks (s1, s3) are dropped
  try {
    const s = JSON.parse(localStorage.getItem(PR_SHOP_KEY) || "{}");
    if (s && typeof s === "object") {
      for (const t of PROG.tracks) {
        const had = ((s.r && s.r[t.id] != null) ? s.r[t.id] : (t.id === "focus" && s.r ? s.r.batt : 0)) | 0;
        prShop.r[t.id] = clamp(had, 0, t.max);
      }
      const ids = PROG.charms.map(c => c.id);
      if (Array.isArray(s.own)) prShop.own = s.own.filter(id => ids.includes(id) || SHIP_IDS.includes(id));   // charms and Hangar ships
      if (Array.isArray(s.eq)) prShop.eq = s.eq.filter(id => ids.includes(id) && prShop.own.includes(id)).slice(0, 6);
      if (shipOwned(s.s2)) prShop.s2 = s.s2;            // s2: the ship you fly
      prShop.warp = clamp(s.warp | 0, 0, PROG.warp.length);
    }
  } catch (e) {}
  try { const r = JSON.parse(localStorage.getItem(PR_RANK_KEY) || "{}"); prRankXP = r && Number.isFinite(r.xp) ? Math.max(0, Math.floor(r.xp)) : 0; prBest = r && Number.isFinite(r.best) ? Math.max(0, r.best | 0) : 0; } catch (e) {}
}
function prSave() {
  try { localStorage.setItem(PR_BANK_KEY, JSON.stringify({ v: 1, gems: Math.floor(prBankN), scrap: Math.floor(prScrap) })); } catch (e) {}
  try { localStorage.setItem(PR_SHOP_KEY, JSON.stringify(prShop)); } catch (e) {}
  try { localStorage.setItem(PR_RANK_KEY, JSON.stringify({ xp: Math.floor(prRankXP), best: prBest })); } catch (e) {}
  if (typeof psSoon === "function") psSoon();
}
prLoad();

// Standalone build: progression is saved locally on this device.
function psSoon() {}
function prRankInfo(xp = prRankXP) {                  // { rank, into, need }
  let r = 1, left = xp;
  while (left >= PR_RANK_BASE + PR_RANK_STEP * r) { left -= PR_RANK_BASE + PR_RANK_STEP * r; r++; }
  return { rank: r, into: left, need: PR_RANK_BASE + PR_RANK_STEP * r };
}
const prRank = () => prRankInfo().rank;
function prUnlocks() {
  const u = [{ rank: PR_CHARM_RANK, text: "DEPOT CHARMS: 1 SLOT" }];
  PROG.warp.forEach(w => u.push({ rank: w.rank, text: "WARP START: " + startName(w.wave) }));
  PR_SOCKET_RANKS.slice(1).forEach((rank, i) => u.push({ rank, text: "DEPOT CHARM SLOT " + (i + 2) }));
  PROG.tracks.forEach(t => { if ((t.rank || 1) > 1) u.push({ rank: t.rank, text: "ARMORY " + t.name }); });
  return u.sort((a, b) => a.rank - b.rank);
}
const prNextUnlock = () => prUnlocks().find(u => u.rank > prRank());
// what the game reads
const tr = id => (prShop.r[id] | 0);                          // shop rank of a track
const ch = id => prRun.charms.includes(id);                   // charm equipped for this run
// the ability on button 0 or 1: fixed per ship (ships[].abilities in data/config.js)
const shipAbilityIds = h => ((h || {}).abilities || []).filter(id => ABILITIES.some(a => a.id === id)).slice(0, 2);
const abilityById = id => ABILITIES.find(a => a.id === id) || { id, name: String(id).toUpperCase(), label: String(id).toUpperCase() };
const prSlot = n => shipAbilityIds(hullNow())[n] || null;
const prSockets = () => PR_SOCKET_RANKS.filter(r => prRank() >= r).length;
const prAllMaxed = () => PROG.tracks.every(t => tr(t.id) >= t.max);

// ----- this run -----
let prRun = { boons: {}, charms: [], s2: "", feat: 0, banked: 0, bonus: 0, xp: 0, level: 1, lvXP: 0, pending: 0, rerolls: ECO.rerolls, lvFlash: 0 };
let prChoice = null, prShopOpen = false, prSel = -1, prMsg = "", prMsg2 = "", prMsgT = 0, prResuming = false, prLastGain = 0;
const prLvNeed = lv => 10 + 6 * lv + lv * lv;
// call from startGame (after the game has reset itself). Returns the warp entry, or null.
function prStart() {
  prRun = { boons: {}, charms: [], s2: prShop.s2, feat: 0, banked: 0, bonus: 0, xp: 0, level: 1, lvXP: 0, pending: 0, rerolls: ECO.rerolls, lvFlash: 0 };
  if (!shipOwned(prRun.s2)) prRun.s2 = SHIPS[0].id;
  prChoice = null; prShopOpen = false; prLastGain = 0;
  if (prResuming) { prResuming = false; return null; }
  const w = prShop.warp > 0 ? PROG.warp[prShop.warp - 1] : null;
  if (!w || !prWarpOpen(w)) return null;
  prRun.bonus = w.bonus; prRun.pending = 1;            // one free boon card before the first wave (when cards are on)
  return w;
}
const prWarpOpen = w => prRank() >= w.rank && prBest >= w.best;
// a kill (or anything that gives XP): fills the run level and the permanent rank
function prXP(n) {
  if (state === "title" || n <= 0) return;
  prRun.xp += n; prRankXP += n; prRun.lvXP += n;
  pilotXP(n);                                         // ship mastery and named ranks (game/pilot.js)
  while (prRun.lvXP >= prLvNeed(prRun.level)) {
    prRun.lvXP -= prLvNeed(prRun.level); prRun.level++; prRun.pending++; prRun.lvFlash = 2;
    beep(1320, 0.08);
  }
}
// a feat pays gems into the purse
const prFeat = n => { if (state !== "title") earn(n, "feat"); };
function prWaveReached(w) { if (w > prBest) { prBest = w; prSave(); } }
// game over: the purse is lost (b40, Connor: bank it or lose it). prLastGain = gems lost, for the screen.
function prGameOver(w) { prWaveReached(w); prLastGain = losePurse("dead"); prSave(); }
const lostText = () => [prLastGain > 0 ? prLastGain + " GEMS" : "", lostParts ? lostParts + (lostParts > 1 ? " PARTS" : " PART") : ""].filter(Boolean).join(" AND ");
// the shop loadout a run starts with, for run stats
function prStatLoadout(warp) {
  const nm = (list, id) => ((list || []).find(a => a.id === id) || { name: id }).name;
  return [...shipAbilityIds(hullNow()).map(id => "ABILITY " + nm(ABILITIES, id)), "SHIP " + nm(SHIPS, prRun.s2),
    ...prRun.charms.map(id => "CHARM " + nm(PROG.charms, id)),
    ...PROG.tracks.filter(t => tr(t.id) > 0).map(t => t.name + " " + tr(t.id)),
    ...(warp ? ["WARP " + warp.wave] : []), "RANK " + prRank()];
}
// the run's loadout as ids, for the run stats (game/core.js): read after the ship has launched
function prStatMeta(warp) {
  const st = S(), stats = {};
  for (const id of STAT_IDS) { const v = st[id]; if (typeof v === "number") stats[id] = Math.round(v * 1000) / 1000; }
  let mast = 0; try { mast = masteryLv(prRun.s2); } catch (e) {}
  return { ship: prRun.s2, ab: shipAbilityIds(hullNow()), ch: prRun.charms.slice(), ar: Object.assign({}, prShop.r),
    rk: prRank(), mast, warp: warp ? warp.wave : 0, lives, orb: orbiters.map(o => o.cls), best: prBest, bank: prBankN, st: stats, scr: statScreen() };
}
// between waves: true while boon cards are open (the game waits)
function prCardsBlock() {
  if (prChoice) return true;
  if (prRun.pending > 0) { prOpenCards(); return !!prChoice; }
  return false;
}
function prRoll() {
  const pool = PROG.boons.filter(b => bl(b.id) < b.max && (!b.rank || prRank() >= b.rank));
  const out = [];
  while (out.length < 3 && pool.length) {
    let tot = 0; for (const b of pool) tot += PR_RARITY[b.rar].w;
    let r = Math.random() * tot, k = 0;
    for (; k < pool.length - 1; k++) { r -= PR_RARITY[pool[k].rar].w; if (r < 0) break; }
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}
function prOpenCards() {
  const cards = prRoll();
  if (!cards.length) { prRun.pending = 0; prChoice = null; return; }
  prChoice = { cards, t: 0, sel: 0 }; beep(660, 0.1); beep(990, 0.1);
}
function prPick(i) {
  if (!prChoice || prChoice.t < 0.4 || !prChoice.cards[i]) return;
  const b = prChoice.cards[i];
  prRun.boons[b.id] = (prRun.boons[b.id] | 0) + 1;
  statsDirty();
  const m = b.mods || {};                        // boons that give something right away
  if (m.extraLives) lives = Math.min(lives + 1, MAX_LIVES);
  if (m.charges) giveCharge();
  statPick("boon", b.name);
  beep(1180, 0.12);
  prRun.pending--; prChoice = null;
  if (prRun.pending > 0) prOpenCards();
}
function prReroll() {
  if (!prChoice || prRun.rerolls <= 0 || prChoice.t < 0.4) { beep(160, 0.1); return; }
  prRun.rerolls--; prChoice.cards = prRoll(); prChoice.t = 0.3; beep(880);
}
function prUpdate(dt) {
  if (prChoice) prChoice.t += dt;
  if (prMsgT > 0) prMsgT -= dt;
  if (prRun.lvFlash > 0) prRun.lvFlash -= dt;
}
// mid-run save and resume
const prSaveRun = () => ({ b: prRun.boons, c: prRun.charms, s2: prRun.s2, f: prRun.feat, k: prRun.banked, o: prRun.bonus, x: prRun.xp, l: prRun.level, v: prRun.lvXP, p: prRun.pending, r: prRun.rerolls });
function prLoadRun(d) {
  if (!d || typeof d !== "object") return;
  const ids = PROG.boons.map(b => b.id);
  if (d.b && typeof d.b === "object") for (const k of Object.keys(d.b)) if (ids.includes(k)) prRun.boons[k] = clamp(d.b[k] | 0, 0, 9);
  if (Array.isArray(d.c)) prRun.charms = d.c.filter(id => PROG.charms.some(c => c.id === id)).slice(0, PR_SOCKET_RANKS.length);
  if (shipOwned(d.s2)) prRun.s2 = d.s2;
  prRun.feat = Math.max(0, d.f | 0); prRun.banked = Math.max(0, d.k | 0); prRun.bonus = Math.max(0, d.o | 0);
  prRun.xp = Math.max(0, +d.x || 0); prRun.level = Math.max(1, d.l | 0); prRun.lvXP = Math.max(0, +d.v || 0);
  prRun.pending = clamp(d.p | 0, 0, 9); prRun.rerolls = clamp(d.r | 0, 0, 9);
}

// ----- the shop screen (opened from the title or game-over screen) -----
const PR_ROW = i => ({ x: 6 + (i % 2) * 115, y: 35 + Math.floor(i / 2) * 22, w: 113, h: 20 });   // two columns (b4: 10 tracks)
const PR_BACK = { x: 6, y: 230, w: 64, h: 16 }, PR_GO = { x: 170, y: 230, w: 64, h: 16 }, PR_WARP = { x: 74, y: 230, w: 92, h: 16 };
const PR_ACT = { x: 172, y: 197, w: 62, h: 14 };          // the selected track's BUY button
const PR_T_SHOP = { x: 14, y: 139, w: 98, h: 16 }, PR_T_WARP = { x: 122, y: 241, w: 104, h: 13 };
const NOVA_T_LAUNCH = { x: 54, y: 105, w: 132, h: 24 };
const prWarpOpenCount = () => PROG.warp.filter(prWarpOpen).length;
function prSay(a, b, t = 1.6) { prMsg = a; prMsg2 = b || ""; prMsgT = t; }
function prCost(t) { const r = tr(t.id); return r >= t.max ? 0 : t.cost ? Math.round(t.cost[0] + t.cost[1] * r) : (t.costs || PR_COST)[Math.min(r, (t.costs || PR_COST).length - 1)]; }
const prTrackLocked = t => prRank() < (t.rank || 1);
function prBuyTrack(i) {
  const t = PROG.tracks[i], r = tr(t.id);
  if (r >= t.max) { prSay("MAXED", t.name); beep(160, 0.1); return; }
  if (prTrackLocked(t)) { prSay("UNLOCKS AT RANK " + t.rank, t.desc); beep(160, 0.1); return; }
  const cost = prCost(t);
  if (!pay({ gems: cost, from: "vault" }, "armory." + t.id)) { prSay("NOT ENOUGH " + PROG.cur, "NEED " + cost); beep(160, 0.1); return; }
  prShop.r[t.id] = r + 1; prSave(); statsDirty();
  if (PROG.ach) { unlock(PROG.ach.first); if (prAllMaxed()) unlock(PROG.ach.max); }
  prSay(t.name + " RANK " + (r + 1), t.desc); beep(988, 0.08); beep(1318, 0.12);
}
// tapping a track only selects it; its own button (PR_ACT) buys it. Charms are sold at the Supply Depot now.
function prSelect(i) {
  prSel = i; beep(660);
  const t = PROG.tracks[i]; prSay(t.name + "  " + tr(t.id) + "/" + t.max, t.desc, 999);
}
function prActLabel() {
  const t = PROG.tracks[prSel];
  if (!t) return "";
  return tr(t.id) >= t.max ? "MAXED" : prTrackLocked(t) ? "RANK " + t.rank : "BUY " + prCost(t);
}
function prAct() { if (prSel >= 0) prBuyTrack(prSel); }
function prCycleWarp() {
  const opts = [0].concat(PROG.warp.map((w, i) => prWarpOpen(w) ? i + 1 : -1).filter(i => i > 0));
  if (opts.length < 2) { const w = PROG.warp[0]; prSay("WARP START UNLOCKS AT RANK " + w.rank, "AND A BEST " + PROG.unit + " OF " + w.best); beep(160, 0.1); return; }
  const k = opts.indexOf(prShop.warp);
  prShop.warp = opts[(k + 1) % opts.length]; prSave(); beep(880);
  const w = PROG.warp[prShop.warp - 1];
  prSay(w ? "START AT " + startName(w.wave) : "START AT " + PROG.unit + " 1", w ? "+" + w.bonus + " POINTS AND A BOON CARD" : "");
}
// where a run starts, by name: a start on the first sector of a dive is that dive
const startName = w => diveOf(w) && starPos(w) === 1 ? "DIVE " + diveOf(w) : PROG.unit + " " + w;
const prWarpLabel = () => { const w = prShop.warp > 0 && prWarpOpen(PROG.warp[prShop.warp - 1]) ? PROG.warp[prShop.warp - 1] : null; return startName(w ? w.wave : 1); };
function prOpenShop() { psSoon(0); prShopOpen = true; prSel = -1; prMsgT = 0; state = "title"; beep(880); if (PROG.onShop) PROG.onShop(); }
// taps on the game screen. Returns true when the progress screens used it.
function prTap(q, ready) {
  const on = q.x >= 0 && q.x < W && q.y >= 0 && q.y < H;
  if (prChoice) {
    if (!on) return true;
    for (let i = 0; i < prChoice.cards.length; i++) if (prIn(q, PR_CARD(i))) { prChoice.sel = i; prPick(i); return true; }
    if (prIn(q, PR_REROLL)) prReroll();
    return true;
  }
  if (state === "title" && prShopOpen) {
    if (!on) return true;
    if (prSel >= 0 && prIn(q, PR_ACT)) { prAct(); return true; }
    for (let i = 0; i < PROG.tracks.length; i++) if (prIn(q, PR_ROW(i))) { prSelect(i); return true; }
    if (prIn(q, PR_WARP)) { prCycleWarp(); return true; }
    if (prIn(q, PR_BACK)) { prShopOpen = false; beep(660); return true; }
    if (prIn(q, PR_GO)) { prShopOpen = false; startGame(); return true; }
    return true;
  }
  if (state === "gameover" && ready && on && prIn(q, GO_SHOP)) { prOpenShop(); return true; }
  if (state === "title" && ready && on) {
    if (prIn(q, PR_T_SHOP)) { prOpenShop(); return true; }
    if (prIn(q, PR_T_WARP)) { prCycleWarp(); return true; }
  }
  return false;
}
// ----- drawing -----
const PR_CARD = i => ({ x: 10 + i * 76, y: 62, w: 68, h: 128 });
const PR_REROLL = { x: 70, y: 214, w: 100, h: 16 };
function prCurIcon(x, y) { prIcon(PROG.curIcon, x + 3, y + 3, PROG.curCol); }
// the small LV readout and XP bar during play, at PROG.lvAt
function prDrawLv() {
  const a = PROG.lvAt; if (!a) return;
  const blink = prRun.pending > 0 && Math.floor(time * 4) % 2;
  text("LV" + prRun.level + (prRun.pending > 0 ? "+" : ""), a.x, a.y, blink ? "#ffffff" : PROG.lvCol || "#a58cff");
  ctx.fillStyle = "#333333"; ctx.fillRect(a.x + 20, a.y + 1, 18, 3);
  ctx.fillStyle = PROG.lvCol || "#a58cff"; ctx.fillRect(a.x + 20, a.y + 1, Math.round(18 * clamp(prRun.lvXP / prLvNeed(prRun.level), 0, 1)), 3);
}
function prDrawCards() {
  ctx.fillStyle = "rgba(0,0,0,0.72)"; ctx.fillRect(0, 8, W, 248);
  text("LEVEL UP!", W / 2, 22, PROG.lvCol || "#a58cff", 3, "center");
  text("LV " + prRun.level + "   PICK A BOON", W / 2, 46, "#ffffff", 1, "center");
  prChoice.cards.forEach((b, i) => {
    const c = PR_CARD(i), rar = PR_RARITY[b.rar], sel = prChoice.sel === i;
    prBox(c.x, c.y, c.w, c.h, "#14141c", sel ? "#62eaff" : rar.col);
    ctx.fillStyle = rar.col; ctx.fillRect(c.x + 2, c.y + 2, c.w - 4, 9);
    text(rar.name, c.x + c.w / 2, c.y + 4, "#000000", 1, "center");
    ctx.fillStyle = "#08080c"; ctx.fillRect(c.x + 14, c.y + 18, 40, 40);
    prIcon(b.icon, c.x + c.w / 2, c.y + 38, b.col || rar.col, 4);
    text(b.name, c.x + c.w / 2, c.y + 66, "#ffffff", 1, "center");
    b.lines.forEach((l, j) => text(l, c.x + c.w / 2, c.y + 78 + j * 8, "#c8c0d8", 1, "center"));
    const lv = bl(b.id);
    text(lv ? "LV " + lv + " > " + (lv + 1) : "NEW", c.x + c.w / 2, c.y + 104, lv ? "#62eaff" : rar.col, 1, "center");
    text(String(i + 1), c.x + c.w / 2, c.y + 116, "#666666", 1, "center");
  });
  text("TAP A CARD", W / 2, 200, "#62eaff", 1, "center");
  prBox(PR_REROLL.x, PR_REROLL.y, PR_REROLL.w, PR_REROLL.h, prRun.rerolls > 0 ? "#22222e" : "#111116", prRun.rerolls > 0 ? "#8888aa" : "#333333");
  text("REROLL  X" + prRun.rerolls, W / 2, PR_REROLL.y + 6, prRun.rerolls > 0 ? "#ffffff" : "#666666", 1, "center");
}
function prDrawShop() {
  ctx.fillStyle = "rgba(4,4,10,0.94)"; ctx.fillRect(2, 9, W - 4, 245);
  text(PROG.shop, W / 2, 12, PROG.curCol, 1, "center");
  const ri = prRankInfo();
  text(PROG.rankName + " " + ri.rank, 8, 21, PROG.lvCol || "#a58cff");
  ctx.fillStyle = "#333"; ctx.fillRect(8, 28, 100, 3); ctx.fillStyle = PROG.lvCol || "#a58cff"; ctx.fillRect(8, 28, Math.round(100 * ri.into / ri.need), 3);
  const nu = prNextUnlock();
  text(nu ? "NEXT AT " + nu.rank + ": " + nu.text : "EVERYTHING UNLOCKED", 112, 27, "#888888");
  prCurIcon(176, 19); text(String(prBankN), 232, 20, PROG.curCol, 1, "right");
  PROG.tracks.forEach((t, i) => {
    const b = PR_ROW(i), r = tr(t.id), sel = prSel === i, lock = prTrackLocked(t);
    prBox(b.x, b.y, b.w, b.h, sel ? "#24203a" : lock ? "#0c0c10" : "#12121a", sel ? "#62eaff" : "#333344");
    ctx.fillStyle = "#06060a"; ctx.fillRect(b.x + 2, b.y + 3, 13, 13); prIcon(lock ? "lock" : t.icon, b.x + 8.5, b.y + 9.5, lock ? "#555555" : PROG.curCol);
    text(t.name, b.x + 18, b.y + 3, lock ? "#666666" : "#ffffff");
    text(r + "/" + t.max, b.x + 18, b.y + 11, "#9a98b8");
    if (lock) text("RANK " + t.rank, b.x + b.w - 3, b.y + 11, "#666666", 1, "right");
    else if (r >= t.max) text("MAX", b.x + b.w - 3, b.y + 11, "#a58cff", 1, "right");
    else { const c = prCost(t); text(String(c), b.x + b.w - 3, b.y + 11, prBankN >= c ? PROG.curCol : "#666666", 1, "right"); }
    ctx.fillStyle = "#333344"; ctx.fillRect(b.x + 18, b.y + 17, b.w - 21, 1);
    ctx.fillStyle = PROG.curCol; ctx.fillRect(b.x + 18, b.y + 17, Math.round((b.w - 21) * r / t.max), 1);
  });
  if (prMsgT > 0) {                                 // the selection's name and what it does, beside its button
    const right = prSel >= 0 ? 41 : 56;
    text(prMsg.slice(0, right), 8, 197, "#62eaff");
    if (prMsg2) text(prMsg2.slice(0, right), 8, 204, "#cccccc");
  }
  if (prSel >= 0) {
    const lab = prActLabel(), live = /^(BUY|EQUIP|REMOVE)/.test(lab), afford = !/^BUY/.test(lab) || prBankN >= +lab.slice(4);
    prBox(PR_ACT.x, PR_ACT.y, PR_ACT.w, PR_ACT.h, live && afford ? "#102a36" : "#111116", live && afford ? "#52e6ff" : "#444455");
    text(lab, PR_ACT.x + PR_ACT.w / 2, PR_ACT.y + 5, live && afford ? "#62eaff" : "#777777", 1, "center");
  }
  const sk = prSockets();                            // abilities come with the ship now (Hangar): this row shows them
  text(sk ? "DEPOT CHARM SLOTS " + sk + "/" + PR_SOCKET_RANKS.length : "DEPOT CHARMS AT RANK " + PR_CHARM_RANK, 232, 150, "#a58cff", 1, "right");
  const hn = hullNow();
  text("ABILITIES", 8, 150, "#c8c0d8");
  text(hn.name + ": " + shipAbilityIds(hn).map(id => abilityById(id).name).join(" + "), 8, 162, "#ffffff");
  text("EACH FRAME CARRIES ITS OWN PAIR. SEE THE HANGAR.", 8, 172, "#8ea9c4");
  prBox(PR_BACK.x, PR_BACK.y, PR_BACK.w, PR_BACK.h, "#12121a", "#666688");
  text("BACK", PR_BACK.x + PR_BACK.w / 2, PR_BACK.y + 6, "#ffffff", 1, "center");
  const wo = prWarpOpenCount() > 0;
  prBox(PR_WARP.x, PR_WARP.y, PR_WARP.w, PR_WARP.h, "#12121a", wo ? "#666688" : "#333344");
  text("START " + prWarpLabel(), PR_WARP.x + PR_WARP.w / 2, PR_WARP.y + 6, wo ? "#ffffff" : "#666666", 1, "center");
  prBox(PR_GO.x, PR_GO.y, PR_GO.w, PR_GO.h, "#0b1725", "#62eaff");
  text("PLAY", PR_GO.x + PR_GO.w / 2, PR_GO.y + 6, "#62eaff", 1, "center");
}
// call at the end of the game's draw()
function prDraw(ready) {
  if (state === "play" || state === "dying") prDrawLv();
  if (prChoice) { prDrawCards(); return; }
  if (state === "title" && prShopOpen) { prDrawShop(); return; }
  if (state === "gameover" && ready && PROG.goY && !homeRun) text(lostText() ? "UNBANKED: " + lostText() + " LOST" : "NOTHING LOST: BANK AT DEPOTS", W / 2, PROG.goY, lostText() ? "#ff6b6b" : "#8ab8b4", 1, "center");
  if (state === "title" && ready) {
    prBox(PR_T_SHOP.x, PR_T_SHOP.y, PR_T_SHOP.w, PR_T_SHOP.h, "#0b1725", "#527087");
    prCurIcon(PR_T_SHOP.x + 4, PR_T_SHOP.y + 3);
    text("ARMORY " + prBankN, PR_T_SHOP.x + 62, PR_T_SHOP.y + 4, "#62eaff", 1, "center");
    if (prWarpOpenCount()) {
      prBox(PR_T_WARP.x, PR_T_WARP.y, PR_T_WARP.w, PR_T_WARP.h, "#0c0c14", "#8888aa");
      text("START " + prWarpLabel(), PR_T_WARP.x + PR_T_WARP.w / 2, PR_T_WARP.y + 4, "#ffffff", 1, "center");
    } else text(PROG.rankName + " " + prRank(), PR_T_WARP.x + PR_T_WARP.w / 2, PR_T_WARP.y + 4, PROG.lvCol || "#a58cff", 1, "center");
  }
}



// ---------- the Nova Fleet: frames to acquire and equip ----------
let hangarOpen = false, hangSel = -1, hangLore = false;   // hangLore: the selected frame's LORE page is up
let hangBp = false, hangPart = -1;                        // b41: the BLUEPRINT page is up; the part row picked on it
const HG_CLS_COL = { CORE: "#55eaff", FLEET: "#a58cff", PROTOTYPE: "#ff7ad9", FLAGSHIP: "#ffd23a" };
// b43: 7+ frames (the first prototype) -> 4 shorter rows of cards (hgTall false)
const hgTall = () => SHIPS.length <= 6, HG_PITCH = () => hgTall() ? 58 : 43;
const HG_CARD = i => ({ x: 6 + (i % 2) * 116, y: 29 + Math.floor(i / 2) * HG_PITCH(), w: 112, h: HG_PITCH() - (hgTall() ? 4 : 2) });
const HG_BACK = { x: 6, y: 226, w: 64, h: 18 }, HG_GO = { x: 170, y: 226, w: 64, h: 18 }, HG_ACT = { x: 74, y: 226, w: 92, h: 18 };
const HG_LORE = { x: 186, y: 204, w: 48, h: 11 };          // LORE / FLEET toggle, right of the GUN line
const HG_PANEL = { x: 6, y: 29, w: 228, h: 172 };          // the LORE page covers the frame cards
const HG_PREV = { x: 186, y: 33, w: 20, h: 18 }, HG_NEXT = { x: 210, y: 33, w: 20, h: 18 };
const PR_T_HANG = { x: 127, y: 139, w: 99, h: 15 };
function openHangar() { psSoon(0); hangarOpen = true; hangSel = -1; hangLore = false; hangBp = false; hangPart = -1; prMsgT = 0; beep(880); }
// the frame the bottom rows (and the LORE page) are about: the selected one, else the active one
const hangarShown = () => hangSel >= 0 ? hangSel : Math.max(0, SHIPS.findIndex(h => h.id === prShop.s2));
function hangarSelect(i) { hangSel = i; hangPart = -1; prMsgT = 0; beep(660); }
// b41: frames are no longer bought. A frame you don't have opens its BLUEPRINT (salvaged parts, data/salvage.js).
function hangarActLabel() {
  const h = SHIPS[hangSel];
  if (!h) return "";
  if (shipOwned(h.id)) return prShop.s2 === h.id ? "ACTIVE" : "EQUIP";
  if (!hangBp) return "BLUEPRINT";
  return shipState(h.id) === "ready" ? "ASSEMBLE " + assembleCost(h.id) : salv.track === h.id ? "TRACKED" : "TRACK";
}
// the selected frame's own button: fly it, or (blueprint page) assemble or track it
function hangarPick(i) {
  const h = SHIPS[i];
  if (!h || prShop.s2 === h.id) return;
  if (!shipOwned(h.id)) {
    if (!hangBp) { hangBp = true; hangLore = false; hangPart = -1; prMsgT = 0; beep(880); return; }
    if (shipState(h.id) === "ready") {
      const r = assemble(h.id);
      if (r !== "OK") { prSay(r, "ASSEMBLY FEE FROM THE VAULT"); beep(160, 0.1); return; }
      hangBp = false; beep(988, 0.08); beep(1318, 0.12); beep(1760, 0.14);
      prShop.s2 = h.id; prSave(); statsDirty(); prSay(h.name + " ASSEMBLED", "IT JOINS THE FLEET. NOW ACTIVE.", 3);
      return;
    }
    const t = track(h.id);
    prSay(t ? "TRACKING " + h.name : "NOT TRACKING", t ? "HALF OF ALL HULL AND ENGINE PARTS GO TO IT" : "PARTS GO TO ANY FRAME", 3); beep(t ? 988 : 660);
    return;
  }
  prShop.s2 = h.id; prSave(); statsDirty(); prSay(h.name + " READY", shipLine(h), 3); beep(1180);
}
// the BLUEPRINT page: part rows and the two FABRICATE buttons
const HG_PART = (k, n = 5) => n > 5 ? { x: 10, y: 84 + k * 16, w: 220, h: 15 } : { x: 10, y: 85 + k * 18, w: 220, h: 17 };   // b43: 6 rows for a prototype
const HG_FAB_S = { x: 10, y: 182, w: 108, h: 15 }, HG_FAB_G = { x: 122, y: 182, w: 108, h: 15 };
function hangarFab(how) {
  const h = SHIPS[hangarShown()], P = h && blueprint(h.id)[hangPart];
  if (!P || hasPart(h.id, P.id)) return;
  const r = fabricate(h.id, P.id, how);
  if (r !== "OK") { prSay(r, "TO FABRICATE " + P.name); beep(160, 0.1); return; }
  prSay(P.name + " FABRICATED", shipState(h.id) === "ready" ? "ALL PARTS IN: ASSEMBLE IT" : partsOf(h.id).length + "/" + blueprint(h.id).length + " PARTS", 3);
  beep(988, 0.08); beep(1318, 0.12);
}
// taps while the Hangar is open (q on the 240 x 256 screen); true when used
function hangarTap(q) {
  if (!hangarOpen) {
    if (state === "title" && !prShopOpen && prIn(q, PR_T_HANG)) { openHangar(); return true; }
    return false;
  }
  if (prIn(q, HG_LORE)) {                                    // open the shown frame's story, or go back to the cards
    if (!hangLore) hangSel = hangarShown();
    hangLore = !hangLore; hangBp = false; prMsgT = 0; beep(hangLore ? 880 : 660); return true;
  }
  if (hangLore || hangBp) {                                  // < > page through the fleet's stories / blueprints
    if (prIn(q, HG_PREV)) { hangarSelect((hangSel + SHIPS.length - 1) % SHIPS.length); return true; }
    if (prIn(q, HG_NEXT)) { hangarSelect((hangSel + 1) % SHIPS.length); return true; }
    if (hangBp) {
      const h = SHIPS[hangarShown()];
      if (h && !shipOwned(h.id)) {
        for (let k = 0; k < blueprint(h.id).length; k++) if (prIn(q, HG_PART(k, blueprint(h.id).length))) { hangPart = k; prMsgT = 0; beep(660); return true; }
        if (hangPart >= 0 && prIn(q, HG_FAB_S)) { hangarFab("scrap"); return true; }
        if (hangPart >= 0 && prIn(q, HG_FAB_G)) { hangarFab("gems"); return true; }
      }
    }
  } else for (let i = 0; i < SHIPS.length; i++) if (prIn(q, HG_CARD(i))) { hangarSelect(i); return true; }
  if (hangSel >= 0 && prIn(q, HG_ACT)) hangarPick(hangSel);
  else if (prIn(q, HG_BACK)) { if (hangLore) hangLore = false; else if (hangBp) hangBp = false; else hangarOpen = false; beep(660); }
  else if (prIn(q, HG_GO)) { hangarOpen = false; startGame(); }
  return true;
}
// a ship's key stats (with your Armory upgrades), for the Hangar
function hangarStatLine(h) {
  const st = computeStats({ ship: h, upgrades: prShop.r, rank: 0, mastery: masteryLv(h.id) });
  return "SPD " + Math.round(st.topSpeed) + " TRN " + st.turnRate.toFixed(1) + " GUN " + st.shots + "X" + st.fireGap.toFixed(2) +
    " RNG " + Math.round(st.shotSpeed * st.shotLife) + " ABL " + st.charges + (st.shield > 0 ? " SHLD" : "") + ((h.orbiters || []).length ? " DRN " + h.orbiters.length : "");
}
function drawHangar(p) {
  ctx.fillStyle = "rgba(3,7,18,0.97)"; ctx.fillRect(2, 8, W - 4, 246);
  prBox(5, 8, 230, 18, "#081522", "#2b7892");
  text("NOVA FLEET // HANGAR", 12, 14, "#62eaff");
  prCurIcon(176, 12); text(String(prBankN), 230, 13, PROG.curCol, 1, "right");
  text("SCRAP " + prScrap, 170, 13, "#c8902c", 1, "right");
  const cur = prShop.s2;
  if (hangLore) drawHangarLore(p, SHIPS[hangarShown()]);
  else if (hangBp) drawHangarBlueprint(p, SHIPS[hangarShown()]);
  else SHIPS.forEach((h, i) => {
    const b = HG_CARD(i), own = shipOwned(h.id), on = cur === h.id, sel = hangSel === i;
    prBox(b.x, b.y, b.w, b.h, on ? "#102a36" : "#0b1422", sel ? "#ffffff" : on ? "#52e6ff" : "#29445a");
    const T = hgTall(), bx = b.x + (T ? 56 : 42), Y = T ? [7, 17, 28, 35, 43] : [4, 12, 20, 27, 34];
    ctx.fillStyle = "#050b13"; if (T) ctx.fillRect(b.x + 3, b.y + 3, 48, 48); else ctx.fillRect(b.x + 3, b.y + 3, 35, 35);
    ctx.drawImage(shipSprite(p, sel || on ? time * 1.2 : 0, h.id), T ? b.x + 11 : b.x + 4, T ? b.y + 10 : b.y + 4, 32, 32);
    text(h.name, bx, b.y + Y[0], "#ffffff");
    text(h.cls + " FRAME", bx, b.y + Y[1], HG_CLS_COL[h.cls] || "#9a98b8");
    if (own) text("M" + masteryLv(h.id), b.x + b.w - 3, b.y + Y[1], masteryLv(h.id) >= masteryMax() ? "#ffd23a" : PLAYER_COL, 1, "right");   // ship mastery level
    text(shipAbilityIds(h).map(id => abilityById(id).label).join("+").slice(0, 13), bx, b.y + Y[2], "#ffd27a");   // its two abilities
    text("GROWTH " + Math.round((h.growth || 1) * 100) + "%", bx, b.y + Y[3], hangarGrowCol(h), 1);
    const st = shipState(h.id), tk = salv.track === h.id;
    text(on ? "ACTIVE FRAME" : own ? "UNLOCKED" : st === "ready" ? "READY TO BUILD" : (tk ? "TRACKED " : "PARTS ") + partsOf(h.id).length + "/" + blueprint(h.id).length,
      bx, b.y + Y[4], on ? "#62eaff" : own ? "#a58cff" : st === "ready" ? "#ffd23a" : tk ? "#c8902c" : "#6b7280");
  });
  // the selected (or active) frame's gun and orbiters: they come with the frame
  const hi = SHIPS[hangarShown()];
  if (hi) {
    const w = WEAPONS[hi.weapon] || WEAPONS.blaster, orbs = (hi.orbiters || []).map(orbClass).filter(Boolean).slice(0, ORB.max);
    text("GUN " + w.name, 8, 207, "#aab8ca"); if (w.tag) text(w.tag, 232, 207, "#62eaff", 1, "right");
    text("DRONES", 8, 217, "#aab8ca");
    if (!orbs.length) text("NONE", 38, 217, "#6b7280");
    orbs.forEach((id, i) => {                      // up to 4: icon and short name (ATK2, SHD1...)
      const c = ORB.classes[id], x = 38 + i * 50, img = sprite(c.sprite || "orbiter_attack1", p, false);
      ctx.drawImage(img, x, 217 + Math.round((5 - img.height) / 2));
      text(c.short || c.name, x + 9, 217, "#ffffff");
    });
  }
  if (hangSel >= 0) {
    const lab = hangarActLabel(), live = lab !== "ACTIVE", afford = !/^ASSEMBLE/.test(lab) || prBankN >= +lab.slice(9);
    prBox(HG_ACT.x, HG_ACT.y, HG_ACT.w, HG_ACT.h, live && afford ? "#102a36" : "#111116", live && afford ? "#52e6ff" : "#444455");
    text(lab, HG_ACT.x + HG_ACT.w / 2, HG_ACT.y + 7, live && afford ? "#62eaff" : "#777777", 1, "center");
  }
  const hs = SHIPS[hangarShown()];
  prBox(HG_LORE.x, HG_LORE.y, HG_LORE.w, HG_LORE.h, hangLore ? "#102a36" : "#0b1422", hangLore ? "#52e6ff" : "#527087");
  text(hangLore ? "FLEET" : "LORE", HG_LORE.x + HG_LORE.w / 2, HG_LORE.y + 3, hangLore ? "#62eaff" : "#ffffff", 1, "center");
  if (prMsgT > 0) text(prMsg, W / 2, 247, "#62eaff", 1, "center");
  else if (hs) text(hangarStatLine(hs), W / 2, 247, "#8ea9c4", 1, "center");
  prBox(HG_BACK.x, HG_BACK.y, HG_BACK.w, HG_BACK.h, "#0b1422", "#527087");
  text("BACK", HG_BACK.x + HG_BACK.w / 2, HG_BACK.y + 7, "#ffffff", 1, "center");
  prBox(HG_GO.x, HG_GO.y, HG_GO.w, HG_GO.h, "#102a36", "#52e6ff");
  text("LAUNCH", HG_GO.x + HG_GO.w / 2, HG_GO.y + 7, "#62eaff", 1, "center");
}
// growth rate color: gold for the fast growers, cyan normal, grey slow
const hangarGrowCol = h => (h.growth || 1) >= 1.2 ? "#ffd23a" : (h.growth || 1) >= 1 ? "#62eaff" : "#8ea9c4";
// a frame's LORE page: big turning sprite, name, class and its story (shipLore in data/config.js)
function drawHangarLore(p, h) {
  if (!h) return;
  const b = HG_PANEL, own = shipOwned(h.id), on = prShop.s2 === h.id;
  prBox(b.x, b.y, b.w, b.h, "#0b1422", "#52e6ff");
  ctx.fillStyle = "#050b13"; ctx.fillRect(b.x + 4, b.y + 4, 48, 48);
  ctx.drawImage(shipSprite(p, time * 1.2, h.id), b.x + 12, b.y + 12, 32, 32);
  text(h.name, b.x + 58, b.y + 6, "#ffffff", 2);
  text(h.cls + " FRAME", b.x + 58, b.y + 20, HG_CLS_COL[h.cls] || "#9a98b8");
  text(shipLine(h) || "NOVA FLEET", b.x + 58, b.y + 30, "#aab8ca");
  text(on ? "ACTIVE FRAME" : own ? "UNLOCKED" : "PARTS " + partsOf(h.id).length + "/" + blueprint(h.id).length, b.x + 58, b.y + 42, on ? "#62eaff" : own ? "#a58cff" : "#c8902c");
  const rt = shipRatings(h);                                 // FLIGHT+GUN rating: with your Armory now, and fully upgraded
  text("GROWTH " + Math.round((h.growth || 1) * 100) + "%", b.x + 58, b.y + 49, hangarGrowCol(h));
  text("RATING " + rt.now + " (MAX " + rt.max + ")", b.x + 118, b.y + 49, "#aab8ca");
  for (const [r, s] of [[HG_PREV, "<"], [HG_NEXT, ">"]]) {
    prBox(r.x, r.y, r.w, r.h, "#0b1422", "#527087");
    text(s, r.x + r.w / 2, r.y + 7, "#ffffff", 1, "center");
  }
  ctx.fillStyle = "#29445a"; ctx.fillRect(b.x + 4, b.y + 57, b.w - 8, 1);
  let y = b.y + 63;
  for (const l of wrapText([(CFG.shipLore || {})[h.id] || "NO RECORDS ON FILE."], 54)) {
    if (y > b.y + b.h - 16) break;              // the ABILITIES line sits under the story
    text(l, b.x + 6, y, "#cccccc"); y += 7;
  }
  text("ABILITIES " + shipAbilityIds(h).map(id => abilityById(id).name).join(" + "), b.x + 6, b.y + b.h - 8, "#ffd27a");
  text((SHIPS.indexOf(h) + 1) + "/" + SHIPS.length, b.x + b.w - 5, b.y + b.h - 8, "#527087", 1, "right");
}

// b41: a frame's BLUEPRINT page: its five named parts, what you have banked, where the rest drop,
// and FABRICATE (scrap or vault gems) for a missing part. ASSEMBLE / TRACK is the bottom button.
function drawHangarBlueprint(p, h) {
  if (!h) return;
  const b = HG_PANEL, own = shipOwned(h.id), bp = SALVAGE.ships[h.id], st = shipState(h.id);
  prBox(b.x, b.y, b.w, b.h, "#0b1422", "#c8902c");
  ctx.fillStyle = "#050b13"; ctx.fillRect(b.x + 4, b.y + 4, 48, 48);
  ctx.drawImage(shipSprite(p, time * 1.2, h.id), b.x + 12, b.y + 12, 32, 32);
  text(h.name, b.x + 58, b.y + 6, "#ffffff", 2);
  text("BLUEPRINT", b.x + 58, b.y + 20, "#c8902c");
  for (const [r, s] of [[HG_PREV, "<"], [HG_NEXT, ">"]]) {
    prBox(r.x, r.y, r.w, r.h, "#0b1422", "#527087");
    text(s, r.x + r.w / 2, r.y + 7, "#ffffff", 1, "center");
  }
  if (!bp) { text("NO BLUEPRINT: THE STARTER IS ALWAYS YOURS", b.x + 58, b.y + 32, "#aab8ca"); return; }
  const n = partsOf(h.id).length, all = bp.parts.length;
  text(own ? "BUILT" : st === "ready" ? "ALL PARTS IN: ASSEMBLE IT" : "SALVAGED " + n + "/" + all + (salv.track === h.id ? "  TRACKED" : ""), b.x + 58, b.y + 31, st === "ready" ? "#ffd23a" : "#aab8ca");
  text("RARE PARTS: " + bp.from, b.x + 58, b.y + 42, "#8ea9c4");
  bp.parts.forEach((P, k) => {
    const r = HG_PART(k, bp.parts.length), got = own || hasPart(h.id, P.id), sel = hangPart === k && !got;
    const held = pursePart.some(x => x[0] === h.id && x[1] === P.id);
    prBox(r.x, r.y, r.w, r.h, sel ? "#2a2010" : got ? "#102a20" : "#10141a", sel ? "#ffd23a" : got ? "#4caf5c" : "#2a3440");
    prIcon(P.icon, r.x + 8, r.y + Math.floor(r.h / 2), got ? "#b8ff6a" : P.src === "core" ? "#d58cff" : P.src === "affinity" ? "#c8902c" : "#556070");
    text(P.name, r.x + 17, r.y + (r.h > 15 ? 3 : 2), got ? "#ffffff" : "#9aa4b0");
    text(P.src === "core" ? "BOSS DROP ONLY, CAN'T BE FABRICATED" : P.src === "affinity" ? "ONLY FROM " + bp.from : isProto(h.id) ? "ANY CRATE ONCE THE CORE IS IN" : "ANY SALVAGE CRATE", r.x + 17, r.y + (r.h > 15 ? 10 : 8), P.src === "core" ? "#a58cff" : "#6b7a90");
    text(got ? "BANKED" : held ? "IN PURSE" : "MISSING", r.x + r.w - 4, r.y + (r.h > 15 ? 3 : 2), got ? "#4caf5c" : held ? "#ffd23a" : "#6b7280", 1, "right");
  });
  const P = !own && bp.parts[hangPart];
  if (P && !hasPart(h.id, P.id) && !fabCost(h.id, P.id)) text(bp.noFab ? "FLAGSHIP PARTS CAN'T BE FABRICATED" : "THE " + P.name + " ONLY DROPS FROM ITS BOSS", W / 2, 187, "#a58cff", 1, "center");
  else if (P && !hasPart(h.id, P.id)) {
    const c = fabCost(h.id, P.id), okS = prScrap >= c.scrap, okG = prBankN >= c.gems;
    prBox(HG_FAB_S.x, HG_FAB_S.y, HG_FAB_S.w, HG_FAB_S.h, okS ? "#2a2010" : "#111116", okS ? "#c8902c" : "#444455");
    text("FAB " + c.scrap + " SCRAP", HG_FAB_S.x + HG_FAB_S.w / 2, HG_FAB_S.y + 5, okS ? "#ffd23a" : "#777777", 1, "center");
    prBox(HG_FAB_G.x, HG_FAB_G.y, HG_FAB_G.w, HG_FAB_G.h, okG ? "#0d2c2a" : "#111116", okG ? "#6ffff0" : "#444455");
    text("FAB " + c.gems + " GEMS", HG_FAB_G.x + HG_FAB_G.w / 2, HG_FAB_G.y + 5, okG ? "#6ffff0" : "#777777", 1, "center");
  } else if (!own) text(st === "ready" ? "ASSEMBLY FEE " + assembleCost(h.id) + " GEMS FROM THE VAULT" : bp.noFab ? "FLAGSHIP PARTS CAN'T BE FABRICATED" : "PICK A MISSING PART TO FABRICATE IT", W / 2, 187, "#8ea9c4", 1, "center");
}
