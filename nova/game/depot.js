"use strict";
/* NOVA: Supply Depots and the gem purse
   Gems you collect in a run are counted (GEMS on the HUD). Once every 5 waves,
   when a boss wave is cleared (b47; it was the wave before), you go down to a SUPPLY DEPOT: a calm
   stop with a station. Fly into it to spend gems on SERVICES (always on sale)
   and this stop's random STOCK of upgrades and charms (AREAS.depot in
   data/areas.js), and BANK gems into the vault (game/economy.js: b40, unbanked gems
   are lost at game over). LEAVE takes you up to the next wave's three gates (game/paths.js). */

const DEPOT = AREAS.depot, DEPOT_ITEM = Object.fromEntries(DEPOT.items.map(d => [d.id, d]));
const DEPOT_SERVICES = DEPOT.items.filter(d => d.give), DEPOT_STOCK = DEPOT.items.filter(d => !d.give);
let gemPurse = 0;              // the PURSE: gems held this run, at risk until banked (game/economy.js)
let runBuffs = {};             // depot items bought this run: { id: count }
let depotPlate = false;        // BARRIER PLATE: a shield when the next sector starts
let depot = null;              // the station, during a depot stop: { x, y, t, back, offer, px, py }
let depotOpen = false, depotSel = -1, depotMsg = "", depotMsgT = 0;
let depotSeen = [];            // stock keys offered at the last stop (seen again less often)
// Dec 21 2026 (Connor): the INTEL page, contracts and HOLD
let depotTab = 0;              // 0 TRADE, 1 INTEL (the next boss, its counter item, contracts)
let depotIntel = null;         // the boss kind whose counter item you bought (used up when that boss dies)
let depotJob = null;           // the contract you took: { id, n, done }, paid at the next depot
let depotHold = null;          // a stock row (stockKey) kept for the next stop

function depotRunStart() { gemPurse = 0; runBuffs = {}; depotPlate = false; depot = null; depotOpen = false; depotSeen = []; depotTab = 0; depotIntel = null; depotJob = null; depotHold = null; }
// does this ship have what an item or charm needs? (needs: "orbiters", "wingmen")
const depotFits = x => x.needs === "wingmen" ? shipAbilityIds(hullNow()).some(id => abilityById(id).type === "wing")   // b94
  : x.needs !== "orbiters" || shipOrbiters().length > 0;
// the services on sale for this ship (no DRONE REFIT on a ship without orbiters)
const depotServices = () => DEPOT_SERVICES.filter(depotFits);
// stat mods from depot items (read by computeStats)
function depotMods(acc, buffs) {
  for (const id in buffs) if (DEPOT_ITEM[id] && DEPOT_ITEM[id].mods) addMods(acc, DEPOT_ITEM[id].mods, buffs[id] | 0, "depot " + id);
}
function gemGot() { earn(1, "pickup"); }   // game/economy.js (the GEM HOARD medal is checked there)

// ---------- the depot stop ----------
// back: where to return to (the sector and its three gates); none = open new gates here
function openDepotSector(back) {
  rocks = []; raiders = []; boss = null; bossT = 0; flitQ = 0; cometDue = false; cometLeft = 0; raidersLeft = 0;
  // b33: lower down the field, so you fly down to it, and it docks the moment the slide ends (it used to
  // wait 0.6 s more, and a fast ship could pass through it before it was live)
  const y = Math.round(Math.min(PH - DEPOT.stationR - 12, Math.max(PH * DEPOT.stationY, AREAS.enterPx + DEPOT.stationGap)));
  depot = { x: FW / 2, y, t: 0, cool: 0, back: back || null, offer: null, restocks: 0, px: null, py: null };
  // b42: about one stop in three the PARTS BROKER takes the last stock row (data/salvage.js broker)
  const br = Math.random() < SALVAGE.broker.chance ? brokerRoll() : null;
  const held = holdOffer(); depotHold = null;          // the row you held last stop comes first (once)
  depot.offer = [...(held ? [held] : []), ...stockOffer(depotSeen, DEPOT.stockOffer - (br ? 1 : 0) - (held ? 1 : 0), held ? [stockKey(held)] : []), ...(br ? [{ part: br }] : [])];
  depotSeen = depot.offer.map(stockKey);
  const paid = jobSettle(); depot.jobs = jobOffer(); depot.taken = -1; depotTab = 0;
  clearing = true; clearTimer = 0; curText = "";
  clearHostiles(false);
  bannerText = area.depot ? area.name : "SUPPLY DEPOT"; bannerText2 = paid ? "CONTRACT PAID: +" + paid + " GEMS" : "FLY INTO THE STATION"; bannerTimer = 2.2;
}
function updateDepot(dt) {
  const d = depot;
  d.t += dt;
  if (slide || depotOpen || !ship || !ship.alive || ship.warping > 0) { d.px = null; return; }
  const px = d.px, py = d.py; d.px = ship.x; d.py = ship.y;
  if (stationHit(d, px, py)) {     // docked: the trade screen opens, the game waits
    depotOpen = true; depotSel = -1; depotMsgT = 0;
    ship.vx = ship.vy = 0; ship.thrust = 0; touchReset();
    beep(660, 0.08); beep(990, 0.1);
  }
}
// is the ship on the station, or did it cross it since last frame (a fast ship moves several px a frame)?
function stationHit(d, px, py) {
  const R = DEPOT.stationR + 3;
  if (wdist(ship.x, ship.y, d.x, d.y) < R) return true;
  if (px == null) return false;
  const mx = ship.x - px, my = ship.y - py, L2 = mx * mx + my * my;
  if (!L2 || L2 > 80 * 80) return false;                         // no move, or a screen wrap
  const k = clamp(((d.x - px) * mx + (d.y - py) * my) / L2, 0, 1);
  return Math.hypot(px + mx * k - d.x, py + my * k - d.y) < R;
}
// undock and leave: back up to the three gates you came from
function depotLeave() {
  depotOpen = false; beep(660);
  haulLeave(depot);                                  // no bank at this stop: the next bank pays more (game/economy.js)
  const back = depot.back;
  depot = null;
  if (back) { returnFromDepot(back); return; }
  explode(ship.x, ship.y, "#6ffff0", 24, 50); explode(ship.x, ship.y, "#ffffff", 10, 30);
  ship.y = wrapY(ship.y + 30); ship.inv = Math.max(ship.inv, 0.6);   // drift clear of where the station was
  openPaths();
}
const depotCost = it => Math.round(it.cost * (1 + DEPOT.costStep * (runBuffs[it.id] | 0)));
// OVERCHARGE has nothing to do: every charge button is full and a WARP button is ready (b19: a WARP
// button never holds charges, so it used to count as never full)
const overchargeFull = () => [0, 1].every(i => { const A = slotAbility(i); return !A || (A.cooldown ? warpTimer <= 0 : slotCharges[i] >= s1Max()); });
// why an item can't be bought right now ("" if it can)
function depotBlock(it) {
  if ((runBuffs[it.id] | 0) >= it.max) return "MAXED";
  if (it.give === "life" && lives >= MAX_LIVES) return "SHIPS FULL";
  if (it.give === "orbiters" && !missingOrbiters().length) return "NO ORBITERS LOST";
  if (it.give === "charge" && overchargeFull()) return "ALREADY FULL";
  if (it.give === "shield" && depotPlate) return "ALREADY FITTED";
  if (gemPurse < depotCost(it)) return "NEED " + depotCost(it) + " GEMS";
  return "";
}
function depotBuy(it) {
  const why = depotBlock(it);
  if (why) { depotSay(why); beep(160, 0.1); return; }
  const c = depotCost(it);
  pay({ gems: c, from: "purse" }, it.id); runBuffs[it.id] = (runBuffs[it.id] | 0) + 1;
  if (depotHold === "i." + it.id) depotHold = null;
  if (it.give === "life") lives = Math.min(lives + 1, MAX_LIVES);
  if (it.give === "charge") { slotCharges = [s1Max(), s1Max()]; slotKills = [0, 0]; warpTimer = 0; }   // b19: readies WARP too
  if (it.give === "orbiters") fillOrbiters();
  if (it.give === "shield") depotPlate = true;
  statsDirty(); statPick("depot", it.name); statDepot(it.id, c);
  if (it.mods && it.mods.fuel && ship) { ship.fuel = S().fuel; ship.dry = false; }   // a FUEL CELL fills the tank too
  if (depot && !depot.medal) { depot.medal = true; medal("depot"); }   // once per stop
  pilotEvent("spend", c);
  depotSay(it.name + " FITTED"); beep(988, 0.08); beep(1318, 0.12);
}
function depotSay(m) { depotMsg = m; depotMsgT = 2; }
// BANK: purse gems into the vault, times the haul multiplier (game/economy.js)
function depotBank(n) {
  n = Math.min(n, gemPurse);
  const np = pursePart.length;
  if (n <= 0 && !np) { depotSay("NOTHING TO BANK"); beep(160, 0.1); return; }
  const mult = haulMult(), got = bank(n);
  if (n <= 0) { depotSay("BANKED " + np + (np > 1 ? " PARTS" : " PART") + ". SEE THE HANGAR"); beep(880, 0.06); beep(1175, 0.08); return; }
  depotSay("BANKED " + n + (got !== n ? " -> " + got : "") + " GEMS" + (np ? " + " + np + (np > 1 ? " PARTS" : " PART") : "") + ". VAULT " + prBankN + (mult > 1 ? " (X" + Math.round(mult * 100) / 100 + ")" : ""));
  beep(880, 0.06); beep(1175, 0.08); beep(1568, 0.1);
}

// ---------- this stop's STOCK: stockOffer rows from the stat items not yet maxed and
// the charms (CFG.charms) not yet fitted, that suit this ship. Entries: { charm } or { item }.
// b36: charms only while a charm slot is free (at most stockCharms of them), and what was
// offered last time (seen) is repeatWeight as likely. ----------
const stockKey = o => o.part ? "p." + o.part.ship + "." + o.part.part : o.charm ? "c." + o.charm.id : "i." + o.item.id;
function stockOffer(seen, rows = DEPOT.stockOffer, skip = []) {
  seen = seen || [];
  const w = o => seen.includes(stockKey(o)) ? DEPOT.repeatWeight : 1;
  const items = DEPOT_STOCK.filter(it => (runBuffs[it.id] | 0) < it.max && depotFits(it) && !skip.includes("i." + it.id)).map(item => ({ item }));
  const freeSlots = prSockets() - prRun.charms.length;
  const charms = freeSlots > 0 ? PROG.charms.filter(c => !prRun.charms.includes(c.id) && depotFits(c) && !skip.includes("c." + c.id)).map(charm => ({ charm })) : [];
  // weighted pick without replacement
  const take = (pool, n) => {
    const out = [];
    while (pool.length && out.length < n) {
      let r = Math.random() * pool.reduce((t, o) => t + w(o), 0), k = 0;
      while (k < pool.length - 1 && (r -= w(pool[k])) > 0) k++;
      out.push(pool.splice(k, 1)[0]);
    }
    return out;
  };
  // up to stockCharms charms; more only if there aren't enough items to fill the rows
  const pickC = take(charms, Math.min(rows, Math.max(DEPOT.stockCharms, rows - items.length)));
  const pickI = take(items, rows - pickC.length);
  return [...pickI, ...pickC];     // items first, charms below
}
// RESTOCK: reroll this stop's stock for gems (the current rows are less likely to come back)
const restockCost = () => DEPOT.restockCost + DEPOT.restockStep * (depot ? depot.restocks : 0);
function restockBlock() {
  const left = DEPOT_STOCK.filter(it => (runBuffs[it.id] | 0) < it.max && depotFits(it)).length +
    (prSockets() > prRun.charms.length ? PROG.charms.filter(c => !prRun.charms.includes(c.id) && depotFits(c)).length : 0);
  if (left <= (depot.offer || []).filter(o => !o.part).length) return "NOTHING NEW";
  if (gemPurse < restockCost()) return "NEED " + restockCost() + " GEMS";
  return "";
}
function depotRestock() {
  const why = restockBlock();
  if (why) { depotSay(why === "NOTHING NEW" ? "NO OTHER STOCK TO SHOW" : why); beep(160, 0.1); return; }
  const c = restockCost();
  pay({ gems: c, from: "purse" }, "restock"); depot.restocks++;
  const br = depot.offer.filter(o => o.part);          // b42: the broker's row stays
  const hd = depot.offer.filter(o => !o.part && stockKey(o) === depotHold);   // and so does a HELD row
  depot.offer = [...hd, ...stockOffer(depot.offer.map(stockKey), DEPOT.stockOffer - br.length - hd.length, hd.map(stockKey)), ...br];
  depotSeen = [...new Set([...depotSeen, ...depot.offer.map(stockKey)])];   // all of this stop's rows count as seen next stop
  if (depotSel >= 100) depotSel = -1;
  statDepot("restock", c); pilotEvent("spend", c);
  depotSay("NEW STOCK"); beep(740, 0.06); beep(880, 0.08);
}
// b42: the PARTS BROKER row (game/economy.js brokerBuy: purse gems, banked on the spot)
function depotBroker(o) {
  const why = brokerBuy(o);
  if (why) { depotSay(why === "HAVE IT" ? "ALREADY ON THE BLUEPRINT" : why); beep(160, 0.1); return; }
  statDepot("broker", brokerCost()); pilotEvent("spend", brokerCost());
  if (depot && !depot.medal) { depot.medal = true; medal("depot"); }
  depotSay(brokerName(o) + " BANKED"); beep(988, 0.08); beep(1318, 0.12);
}
const charmCost = c => (c.gems | 0) + DEPOT.charmStep * prRun.charms.length;
function charmBlock(c) {
  if (prRun.charms.includes(c.id)) return "FITTED";
  if (prSockets() <= 0) return "RANK " + PR_CHARM_RANK;
  if (prRun.charms.length >= prSockets()) return "SLOTS FULL";
  if (gemPurse < charmCost(c)) return "NEED " + charmCost(c) + " GEMS";
  return "";
}
function charmBuy(c) {
  const why = charmBlock(c);
  if (why) { depotSay(why === "SLOTS FULL" ? "CHARM SLOTS FULL (MORE AT HIGHER RANK)" : why.startsWith("RANK") ? "CHARMS UNLOCK AT PILOT RANK " + PR_CHARM_RANK : why); beep(160, 0.1); return; }
  const cost = charmCost(c);
  pay({ gems: cost, from: "purse" }, "charm." + c.id); prRun.charms.push(c.id);
  if (depotHold === "c." + c.id) depotHold = null;
  statsDirty(); statPick("charm", c.name); statDepot("charm." + c.id, cost);
  if (depot && !depot.medal) { depot.medal = true; medal("depot"); }
  pilotEvent("spend", cost);
  depotSay(c.name + " FITTED"); beep(988, 0.08); beep(1318, 0.12); beep(1760, 0.1);
}

// ---------- INTEL (Dec 21 2026, Connor): the next boss, and one counter item for that fight ----------
const INTEL = DEPOT.intel || {};
const nextBossWave = () => (Math.floor(wave / BOSS.every) + 1) * BOSS.every;
const intelKind = () => bossKind(nextBossWave());
// the counter item bought for this boss kind (spawnBoss reads it), or null
const intelFor = kind => depotIntel === kind && INTEL[kind] ? INTEL[kind] : null;
function intelUsed(kind) { if (depotIntel === kind) depotIntel = null; }
function intelBlock() {
  const k = intelKind(), I = INTEL[k];
  if (!I) return "NONE";
  if (depotIntel === k) return "READY";
  if (gemPurse < INTEL.cost) return "NEED " + INTEL.cost + " GEMS";
  return "";
}
function intelBuy() {
  const why = intelBlock(), k = intelKind();
  if (why) { depotSay(why === "READY" ? "ALREADY LOADED FOR THIS FIGHT" : why); beep(160, 0.1); return; }
  pay({ gems: INTEL.cost, from: "purse" }, "intel." + k); depotIntel = k;
  statPick("depot", INTEL[k].name); statDepot("intel." + k, INTEL.cost); pilotEvent("spend", INTEL.cost);
  if (depot && !depot.medal) { depot.medal = true; medal("depot"); }
  depotSay(INTEL[k].name + " LOADED FOR " + bossDef({ kind: k }).short); beep(988, 0.08); beep(1318, 0.12);
}

// ---------- CONTRACTS: take one job, finish it before the next depot, which pays it ----------
const JOBS = DEPOT.jobs || [], JOB = Object.fromEntries(JOBS.map(j => [j.id, j]));
function jobOffer() {
  const pool = JOBS.slice(), out = [];
  while (pool.length && out.length < (DEPOT.jobOffer | 0)) out.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
  return out;
}
function jobEvent(ev, n) {
  const j = depotJob, J = j && JOB[j.id];
  if (!J || j.done || J.ev !== ev) return;
  j.n = Math.min(J.need, j.n + Math.max(1, n | 0));
  if (j.n < J.need) return;
  j.done = true;
  pilotToast({ kind: "chal", text: "CONTRACT DONE", sub: "+" + J.gems + " GEMS AT THE NEXT DEPOT", col: "#ffd23a" });
  beep(1046, 0.08); beep(1568, 0.16);
}
// at a depot: pay a finished job into the purse; returns the gems paid (0 = none or not finished)
function jobSettle() {
  const j = depotJob, J = j && JOB[j.id];
  depotJob = null;
  depot.jobLast = J ? { id: j.id, n: j.n, paid: j.done ? J.gems : 0 } : null;
  if (!J || !j.done) return 0;
  earn(J.gems, "contract"); statAdd("contract " + j.id, J.gems);
  return J.gems;
}
function jobTake(k) {
  const J = depot.jobs[k];
  if (!J) return;
  if (depot.taken === k) { depotSay("ALREADY TAKEN"); beep(160, 0.1); return; }
  depotJob = { id: J.id, n: 0, done: false }; depot.taken = k;
  depotSay("JOB TAKEN: PAID AT THE NEXT DEPOT"); beep(880, 0.06); beep(1175, 0.08);
}
const jobLine = () => { const J = depotJob && JOB[depotJob.id]; return J ? "JOB: " + J.desc + (depotJob.done ? " DONE" : " " + depotJob.n + "/" + J.need) : ""; };

// ---------- HOLD: keep one stock row for the next stop ----------
// the held row as a stock entry, if it can still be offered (not maxed, not fitted, a free charm slot)
function holdOffer() {
  const k = depotHold || "", id = k.slice(2);
  if (k.startsWith("i.")) { const it = DEPOT_ITEM[id]; return it && !it.give && (runBuffs[id] | 0) < it.max && depotFits(it) ? { item: it } : null; }
  if (k.startsWith("c.")) { const c = PROG.charms.find(x => x.id === id); return c && !prRun.charms.includes(id) && prSockets() > prRun.charms.length && depotFits(c) ? { charm: c } : null; }
  return null;
}
function depotHoldTap() {
  const p = depotSel >= 100 ? depotPick() : null;
  if (!p || p.part) { depotSay(p ? "PARTS CAN'T BE HELD" : "SELECT A STOCK ROW TO HOLD"); beep(160, 0.1); return; }
  const k = stockKey(p);
  if (depotHold === k) { depotHold = null; depotSay("HOLD OFF"); beep(520, 0.06); return; }
  depotHold = k; depotSay("HELD: IT WILL BE IN STOCK AT THE NEXT STOP"); beep(740, 0.06); beep(988, 0.08);
}

// ---------- the before -> after line for a stat item ----------
let depotPrevKey = "", depotPrevTxt = "";
const statFmt = v => Math.abs(v) >= 20 ? String(Math.round(v)) : Math.abs(v) >= 2 ? v.toFixed(1) : v.toFixed(3);
function depotPreview(it) {
  if (!it.mods || (runBuffs[it.id] | 0) >= it.max) return it.desc;
  const key = it.id + JSON.stringify(runBuffs) + prRun.charms.join() + hullNow().id;
  if (key === depotPrevKey) return depotPrevTxt;
  const now = S(), after = computeStats(statOpts({ ...runBuffs, [it.id]: (runBuffs[it.id] | 0) + 1 })), names = DEPOT.statNames || {};
  depotPrevKey = key;
  return depotPrevTxt = Object.keys(it.mods).map(id => (names[id] || (STAT_DEFS[id] && STAT_DEFS[id].label) || id.toUpperCase()) + " " + statFmt(now[id]) + " -> " + statFmt(after[id])).join("  ");
}

// ---------- the trade screen (240 x 256): tabs TRADE (SERVICES, then this stop's STOCK) and INTEL ----------
// depotSel: 0.. a service row, 100 + k a stock row (TRADE); 200 the counter item, 300 + k a contract (INTEL); -1 nothing
const DP_TAB = [{ x: 6, y: 30, w: 112, h: 14 }, { x: 122, y: 30, w: 112, h: 14 }];
const DP_ROW = i => ({ x: 6, y: 55 + i * 17, w: 228, h: 16 });
const DP_CHARM = k => ({ x: 6, y: 134 + k * 18, w: 228, h: 17 });
const DP_INTEL = { x: 6, y: 88, w: 228, h: 18 }, DP_JOB = k => ({ x: 6, y: 140 + k * 20, w: 228, h: 18 });
const DP_BANK5 = { x: 140, y: 10, w: 40, h: 16 }, DP_BANKALL = { x: 182, y: 10, w: 51, h: 16 };   // in the title bar
const DP_LEAVE = { x: 6, y: 230, w: 50, h: 18 }, DP_HOLD = { x: 60, y: 230, w: 54, h: 18 }, DP_RESTOCK = { x: 118, y: 230, w: 56, h: 18 }, DP_BUY = { x: 178, y: 230, w: 56, h: 18 };
const depotPick = () => { const sv = depotServices(); return depotSel >= 200 ? null : depotSel >= 100 ? (depot.offer || [])[depotSel - 100] : sv[depotSel] ? { item: sv[depotSel] } : null; };
function depotTap(q) {
  if (exitOpen) { exitTap(q); return; }
  if (prIn(q, DP_LEAVE)) { if (isFinale(wave)) { exitOpen = true; beep(660); } else depotLeave(); return; }   // after a finale: GO HOME or DIVE DEEPER (game/expedition.js)
  if (prIn(q, DP_BANK5)) { depotBank(5); return; }
  if (prIn(q, DP_BANKALL)) { depotBank(gemPurse); return; }
  for (let t = 0; t < 2; t++) if (prIn(q, DP_TAB[t])) { if (depotTab !== t) { depotTab = t; depotSel = -1; depotMsgT = 0; beep(660); } return; }
  if (depotTab === 1) {                              // INTEL: the counter item and the contracts
    if (prIn(q, DP_BUY)) { if (depotSel === 200) intelBuy(); else if (depotSel >= 300) jobTake(depotSel - 300); return; }
    if (prIn(q, DP_INTEL) && INTEL[intelKind()]) { depotSel = 200; depotMsgT = 0; beep(660); return; }
    for (let k = 0; k < (depot.jobs || []).length; k++) if (prIn(q, DP_JOB(k))) { depotSel = 300 + k; depotMsgT = 0; beep(660); return; }
    return;
  }
  const p = depotPick();
  if (prIn(q, DP_RESTOCK)) { depotRestock(); return; }
  if (prIn(q, DP_HOLD)) { depotHoldTap(); return; }
  if (p && prIn(q, DP_BUY)) { if (p.part) depotBroker(p); else if (p.charm) charmBuy(p.charm); else depotBuy(p.item); return; }
  for (let i = 0; i < depotServices().length; i++) if (prIn(q, DP_ROW(i))) { depotSel = i; depotMsgT = 0; beep(660); return; }
  for (let k = 0; k < (depot.offer || []).length; k++) if (prIn(q, DP_CHARM(k))) { depotSel = 100 + k; depotMsgT = 0; beep(660); return; }
}
// one item row (a service, or a stat item in the stock)
function drawDepotItem(it, b, sel) {
  const n = runBuffs[it.id] | 0, why = depotBlock(it);
  prBox(b.x, b.y, b.w, b.h, sel ? "#0d2c2a" : "#10161a", sel ? "#6ffff0" : "#2a3a40");
  text(it.name, b.x + 5, b.y + 3, why && !why.startsWith("NEED") ? "#777777" : "#ffffff");
  text(it.desc, b.x + 5, b.y + 10, "#8ab8b4");
  text(why === "MAXED" ? "MAX" : depotCost(it) + " GEMS", b.x + b.w - 4, b.y + 3, why.startsWith("NEED") ? "#666666" : "#6ffff0", 1, "right");
  for (let k = 0; k < Math.min(it.max, 9); k++) { ctx.fillStyle = k < n ? "#6ffff0" : "#26363a"; ctx.fillRect(b.x + b.w - 5 - (Math.min(it.max, 9) - k) * 5, b.y + 11, 4, 3); }
}
function drawDepotButton(b, label, on, col, fill) {
  prBox(b.x, b.y, b.w, b.h, on ? fill : "#111116", on ? col : "#444455");
  text(label, b.x + b.w / 2, b.y + 7, on ? col : "#777777", 1, "center");
}
function drawDepotScreen() {
  if (exitOpen) { drawExit(); return; }
  if (depotMsgT > 0) depotMsgT -= 1 / 60;
  ctx.fillStyle = "rgba(3,10,14,0.96)"; ctx.fillRect(2, 8, W - 4, 246);
  prBox(5, 8, 230, 20, "#06201f", "#2bb8a8");
  text("SUPPLY DEPOT", 12, 15, "#6ffff0");
  text("GEMS " + gemPurse + (haulMult() > 1 ? " " + haulText() : ""), 136, 15, haulMult() > 1 ? "#ffd23a" : "#6ffff0", 1, "right");
  const bk = gemPurse > 0 || pursePart.length > 0;   // BANK 5 / BANK ALL (b40); either one banks every part (b41)
  prBox(DP_BANK5.x, DP_BANK5.y, DP_BANK5.w, DP_BANK5.h, bk ? "#1a2a10" : "#111116", bk ? "#b8ff6a" : "#444455");
  text("BANK 5", DP_BANK5.x + DP_BANK5.w / 2, DP_BANK5.y + 5, bk ? "#b8ff6a" : "#777777", 1, "center");
  prBox(DP_BANKALL.x, DP_BANKALL.y, DP_BANKALL.w, DP_BANKALL.h, bk ? "#1a2a10" : "#111116", bk ? "#b8ff6a" : "#444455");
  text("BANK ALL", DP_BANKALL.x + DP_BANKALL.w / 2, DP_BANKALL.y + 5, bk ? "#b8ff6a" : "#777777", 1, "center");
  // the tabs; INTEL blinks while this stop's contracts wait for you to take one
  const jobsNew = (depot.jobs || []).length && depot.taken < 0;
  ["TRADE", "INTEL AND JOBS"].forEach((l, t) => {
    const b = DP_TAB[t], on = depotTab === t;
    prBox(b.x, b.y, b.w, b.h, on ? "#0d2c2a" : "#0a1214", on ? "#6ffff0" : "#2a3a40");
    text(l, b.x + b.w / 2, b.y + 5, on ? "#ffffff" : "#8ab8b4", 1, "center");
    if (t === 1 && jobsNew && !on && Math.floor(time * 3) % 2) { ctx.fillStyle = "#ffd23a"; ctx.fillRect(b.x + b.w - 8, b.y + 5, 3, 3); }
  });
  if (depotTab === 1) drawDepotIntel(); else drawDepotTrade();
  drawDepotButton(DP_LEAVE, "LEAVE", true, "#ffffff", "#12121a");
}
function drawDepotTrade() {
  text("SERVICES", 8, 47, "#6ffff0");
  text("VAULT " + prBankN + (gemPurse > 0 ? "  BANK ALL: " + gemPurse + " -> " + bankValue(gemPurse) : "") + (pursePart.length ? "  PARTS " + pursePart.length : ""), 232, 47, "#b8ff6a", 1, "right");
  depotServices().forEach((it, i) => drawDepotItem(it, DP_ROW(i), depotSel === i));
  // this stop's stock: stat items and charms at random, for the rest of the run
  const offer = depot.offer || [], slots = prSockets();
  text("THIS STOP'S STOCK", 8, 126, "#6ffff0");
  text(slots ? "CHARMS " + prRun.charms.length + "/" + slots + (prRun.charms.length >= slots ? " FULL" : "") : "CHARMS AT RANK " + PR_CHARM_RANK, 232, 126, "#e0b0ff", 1, "right");
  if (!offer.length) text("NOTHING LEFT TO STOCK", W / 2, 142, "#777777", 1, "center");
  offer.forEach((o, k) => {
    const b = DP_CHARM(k), sel = depotSel === 100 + k;
    if (o.item) drawDepotItem(o.item, b, sel);
    else if (o.part) {                              // b42: the parts broker
      const why = brokerBlock(o), P = salvPart(o.part.ship, o.part.part), H = SHIPS.find(h => h.id === o.part.ship);
      prBox(b.x, b.y, b.w, b.h, sel ? "#2a2410" : "#17140c", sel ? "#ffd23a" : "#4a4020");
      prIcon(P ? P.icon : "shield", b.x + 7, b.y + 9, why && !why.startsWith("NEED") ? "#555555" : "#ffd23a");
      text(P ? P.name : o.part.part, b.x + 15, b.y + 3, why && !why.startsWith("NEED") ? "#777777" : "#ffffff");
      text("PARTS BROKER: " + (H ? H.name : "") + (salv.track === o.part.ship ? " (TRACKED)" : ""), b.x + 15, b.y + 10, "#c8b080");
      text(why === "BOUGHT" || why === "HAVE IT" ? why : "PART " + brokerCost() + " GEMS", b.x + b.w - 4, b.y + 3, why ? "#666666" : "#ffd23a", 1, "right");
    } else {
      const c = o.charm, why = charmBlock(c);
      prBox(b.x, b.y, b.w, b.h, sel ? "#24163a" : "#14101c", sel ? "#e0b0ff" : "#3a2a50");
      prIcon(c.icon, b.x + 7, b.y + 9, why && !why.startsWith("NEED") ? "#555555" : "#e0b0ff");
      text(c.name, b.x + 15, b.y + 3, why && !why.startsWith("NEED") ? "#777777" : "#ffffff");
      text(c.desc, b.x + 15, b.y + 10, "#b8a0c8");
      text(why === "FITTED" ? "FITTED" : "CHARM " + charmCost(c) + " GEMS", b.x + b.w - 4, b.y + 3, why ? "#666666" : "#e0b0ff", 1, "right");
    }
    if (!o.part && stockKey(o) === depotHold) {     // HELD for the next stop: a gold edge
      ctx.fillStyle = "#ffd23a"; ctx.fillRect(b.x + 1, b.y + 1, 2, b.h - 2); ctx.fillRect(b.x + 1, b.y + b.h - 2, b.w - 2, 1);
    }
  });
  if (prRun.charms.length) text(prRun.charms.map(id => (PROG.charms.find(c => c.id === id) || { name: id }).name).join(", ").slice(0, 56), W / 2, 209, "#a58cff", 1, "center");
  const p = depotPick();
  if (depotMsgT > 0) text(depotMsg, W / 2, 219, "#6ffff0", 1, "center");
  else text(p ? (p.part ? "BANKED ON THE SPOT: SAFE EVEN IF YOU DIE" : p.charm ? "CHARM: LASTS THE WHOLE RUN" : depotPreview(p.item)) : "SELECT AN ITEM, THEN BUY IT", W / 2, 219, p && p.item && p.item.mods ? "#ffffff" : "#8ab8b4", 1, "center");
  const canHold = p && depotSel >= 100 && !p.part, held = canHold && stockKey(p) === depotHold;
  drawDepotButton(DP_HOLD, held ? "UNHOLD" : "HOLD", canHold, "#ffd23a", "#2a2410");
  const rw = restockBlock();
  drawDepotButton(DP_RESTOCK, rw === "NOTHING NEW" ? "NO STOCK" : "RESTOCK " + restockCost(), !rw, "#e0b0ff", "#14101c");
  if (p) {
    const why = p.part ? brokerBlock(p) : p.charm ? charmBlock(p.charm) : depotBlock(p.item), ok = !why;
    drawDepotButton(DP_BUY, ok ? "BUY " + (p.part ? brokerCost() : p.charm ? charmCost(p.charm) : depotCost(p.item)) : why === "NO ORBITERS LOST" ? "NONE LOST" : why === "ALREADY FITTED" ? "FITTED" : why.startsWith("NEED") ? "NEED " + why.split(" ")[1] : why, ok, "#6ffff0", "#0d2c2a");
  }
}
// INTEL: the next boss, what to do against it, its counter item; then this stop's contracts
function drawDepotIntel() {
  const k = intelKind(), D = bossDef({ kind: k }), I = INTEL[k], col = (ENEMY_COL[k] || ENEMY_COL.boss)[0];
  text("NEXT BOSS", 8, 48, "#6ffff0");
  text("WAVE " + nextBossWave(), 232, 48, "#8ab8b4", 1, "right");
  text(D.name, 8, 57, col, 2);
  (I && I.hint || []).forEach((l, i) => text(l, 8, 72 + i * 7, "#b8c8cc"));
  if (I) {
    const b = DP_INTEL, why = intelBlock(), sel = depotSel === 200;
    prBox(b.x, b.y, b.w, b.h, sel ? "#2a1418" : "#18100f", sel ? col : "#4a3030");
    prIcon("eye", b.x + 7, b.y + 9, why === "READY" ? "#b8ff6a" : col);
    text(I.name, b.x + 15, b.y + 3, "#ffffff");
    text(I.desc, b.x + 15, b.y + 10, "#d8b0a8");
    text(why === "READY" ? "READY" : INTEL.cost + " GEMS", b.x + b.w - 4, b.y + 3, why === "READY" ? "#b8ff6a" : why ? "#666666" : col, 1, "right");
  }
  text("FOR THIS FIGHT ONLY. USED UP WHEN IT DIES.", W / 2, 110, "#777788", 1, "center");
  text("CONTRACTS", 8, 122, "#ffd23a");
  text("PAID INTO GEMS AT THE NEXT DEPOT", 232, 122, "#8a7a50", 1, "right");
  const L = depot.jobLast, LJ = L && JOB[L.id];
  if (LJ) text("LAST JOB: " + LJ.name + (L.paid ? "  PAID +" + L.paid + " GEMS" : "  FAILED " + L.n + "/" + LJ.need), 8, 131, L.paid ? "#b8ff6a" : "#ff7a6a");
  (depot.jobs || []).forEach((J, j) => {
    const b = DP_JOB(j), sel = depotSel === 300 + j, taken = depot.taken === j;
    prBox(b.x, b.y, b.w, b.h, sel ? "#2a2410" : "#17140c", taken ? "#b8ff6a" : sel ? "#ffd23a" : "#4a4020");
    text(J.name, b.x + 5, b.y + 3, "#ffffff");
    text(J.desc, b.x + 5, b.y + 10, "#c8b080");
    text(taken ? "TAKEN" : "+" + J.gems + " GEMS", b.x + b.w - 4, b.y + 3, taken ? "#b8ff6a" : "#ffd23a", 1, "right");
  });
  text("ONE JOB AT A TIME. FINISH IT BEFORE THE NEXT DEPOT.", W / 2, 186, "#777788", 1, "center");
  if (depotMsgT > 0) text(depotMsg, W / 2, 219, "#6ffff0", 1, "center");
  else if (depotJob) text(jobLine(), W / 2, 219, "#ffd23a", 1, "center");
  else text("SELECT THE COUNTER ITEM OR A JOB", W / 2, 219, "#8ab8b4", 1, "center");
  if (depotSel === 200 && I) { const why = intelBlock(); drawDepotButton(DP_BUY, !why ? "BUY " + INTEL.cost : why === "READY" ? "READY" : "NEED " + INTEL.cost, !why, col, "#2a1418"); }
  else if (depotSel >= 300) { const t = depot.taken === depotSel - 300; drawDepotButton(DP_BUY, t ? "TAKEN" : "TAKE JOB", !t, "#ffd23a", "#2a2410"); }
}
// the station on the field: a hub with turning arms and blinking lights (sized from DEPOT.stationR)
function drawStation() {
  const d = depot, x = Math.round(d.x), y = Math.round(d.y) + TOP, a = d.t * 0.8, R = DEPOT.stationR;
  const arm = R - 1, hub = Math.round(R * 0.4), dot = R >= 16 ? 3 : 2;
  for (let k = 0; k < 4; k++) {                        // four arms
    const c = Math.cos(a + k * Math.PI / 2), s = Math.sin(a + k * Math.PI / 2);
    for (let r = hub; r <= arm; r++) { ctx.fillStyle = r >= arm - 1 ? (Math.floor(d.t * 4 + k) % 2 ? "#ffffff" : "#6ffff0") : "#4a6a70"; ctx.fillRect(Math.round(x + c * r - dot / 2), Math.round(y + s * r - dot / 2), dot, dot); }
  }
  ctx.fillStyle = "#2a4a50"; ctx.fillRect(x - hub, y - hub, hub * 2 + 1, hub * 2 + 1);
  ctx.fillStyle = "#6ffff0"; ctx.fillRect(x - hub + 1, y - hub + 1, hub * 2 - 1, hub * 2 - 1);
  ctx.fillStyle = "#e8fffd"; ctx.fillRect(x - 1, y - 1, 3, 3);
  if (Math.floor(d.t * 2) % 2) pixRing(d.x, d.y, R + 3 + Math.sin(d.t * 3), "#6ffff0", 40);
}
