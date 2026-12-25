"use strict";
/* NOVA: the economy (b40, Connor, Dec 17 2026)
   GEMS are the one currency. Nova Shards are gone and score no longer pays.
   - PURSE (gemPurse, game/depot.js): gems found in this run. At risk: game over or
     quitting loses the whole purse. Only purse gems pay for run upgrades at the depot.
   - VAULT (prBankN, saved in arcade.<id>.vault): banked gems. Safe forever. Pays the
     Armory and the Hangar (and later the hub's vendors). Vault gems never go into a run.
   - BANK at a Supply Depot moves purse gems to the vault.
   - HAUL: each depot you leave without banking adds ECO.haulStep to the next bank's
     multiplier (up to ECO.haulMax). Any bank resets it. Vault Interest (bankBonus) adds on top.
   Everything that earns or spends gems goes through earn() / pay() / bank() / losePurse(),
   and every shop is a VENDOR (VENDORS below): a list of offers with prices and the pocket
   they pay from. Today the menu pages and the depot screen show them; a later flyable hub
   can open the same vendors as kiosks with vendorOpen(id). econEvent() tells listeners
   (run stats, medals, a future hub display) about every gem that moves. */

let haulStops = 0;                  // depot stops left this run without banking
let gemFlow = [0, 0, 0, 0];
let lostParts = 0;                  // parts lost with the purse at the last game over / quit         // this run: gems earned, spent, banked (into the vault, after bonuses), lost
const econListeners = [];
function onEcon(fn) { econListeners.push(fn); }
function econEvent(type, data) { for (const f of econListeners) { try { f(type, data || {}); } catch (e) {} } }

// ---------- the wallet ----------
const purseGems = () => gemPurse;
const vaultGems = () => prBankN;
function econRunStart() { haulStops = 0; gemFlow = [0, 0, 0, 0]; pursePart = []; crateLog = []; }
// gems paid out: to the purse (at risk, the default) or straight into the vault (rank-ups, challenges)
function earn(n, src, to = "purse") {
  n = Math.floor(n);
  if (!(n > 0)) return 0;
  if (to === "vault") { prBankN += n; prSave(); }
  else {
    const before = gemPurse;
    gemPurse += n; gemFlow[0] += n;
    if (before < PILOT.hoard && gemPurse >= PILOT.hoard) medal("hoard");
  }
  econEvent("earn", { n, src, to });
  return n;
}
// price: { gems, from: "purse" | "vault" }
function canPay(price) { return (price.from === "vault" ? prBankN : gemPurse) >= (price.gems | 0); }
function pay(price, what) {
  const n = price.gems | 0;
  if (!canPay(price)) return false;
  if (price.from === "vault") { prBankN -= n; prSave(); }
  else { gemPurse -= n; gemFlow[1] += n; }
  econEvent("spend", { n, from: price.from, what });
  return true;
}
// HAUL multiplier for the next bank
const haulMult = () => Math.min(ECO.haulMax, 1 + ECO.haulStep * haulStops);
const haulText = () => "X" + (Math.round(haulMult() * 100) / 100);
// what banking n purse gems would put in the vault
const bankValue = n => Math.floor(Math.max(0, n) * haulMult() * (1 + S().bankBonus) + 1e-6);
// BANK: purse -> vault. Returns the gems added to the vault.
function bank(n) {
  n = Math.min(Math.floor(n), gemPurse);
  if (pursePart.length) bankParts();            // b41: every BANK also banks all the parts you carry
  if (n <= 0) { if (depot) depot.banked = true; haulStops = 0; return 0; }
  const got = bankValue(n), mult = haulMult();
  gemPurse -= n; prBankN += got; gemFlow[2] += got;
  haulStops = 0;
  if (depot) depot.banked = true;
  prSave(); statCoins(got);
  econEvent("bank", { n, got, mult });
  return got;
}
// leaving a depot: no bank at this stop raises the haul
function haulLeave(d) { if (d && !d.banked) haulStops++; }
// game over or quit: the purse is lost. Returns how many gems.
function losePurse(why) {
  const n = gemPurse;
  lostParts = loseParts();
  gemPurse = 0; gemFlow[3] += n; haulStops = 0;
  if (n > 0 || lostParts) econEvent("lose", { n, why, parts: lostParts });
  return n;
}

// ---------- vendors ----------
// where the player is: which vendors can open here ("hub" comes with the flyable hub)
const econPlace = () => depot && depotOpen ? "depot" : state === "title" ? "menu" : "run";
// offer: { id, label, desc, icon, price: { gems, from }, why ("" = can buy), buy() }
const VENDORS = {
  armory: {
    name: "NOVA ARMORY", pocket: "vault", where: ["menu", "hub"],
    open: () => prOpenShop(),
    offers: () => PROG.tracks.map((t, i) => ({ id: t.id, label: t.name, desc: t.desc, icon: t.icon,
      price: { gems: prCost(t), from: "vault" },
      why: tr(t.id) >= t.max ? "MAXED" : prTrackLocked(t) ? "RANK " + t.rank : prBankN < prCost(t) ? "NEED " + prCost(t) + " GEMS" : "",
      buy: () => prBuyTrack(i) })),
  },
  hangar: {
    name: "NOVA FLEET", pocket: "vault", where: ["menu", "hub"],
    open: () => openHangar(),
    // owned frames: EQUIP; a READY blueprint: ASSEMBLE; fabricate offers per missing part
    offers: () => SHIPS.flatMap((h, i) => shipOwned(h.id)
      ? [{ id: h.id, label: h.name, desc: shipLine(h), icon: h.sprite, price: { gems: 0, from: "vault" }, why: prShop.s2 === h.id ? "ACTIVE" : "", buy: () => hangarPick(i) }]
      : [{ id: "assemble." + h.id, label: "ASSEMBLE " + h.name, desc: partsOf(h.id).length + "/" + blueprint(h.id).length + " PARTS", price: { gems: assembleCost(h.id), from: "vault" },
           why: shipState(h.id) !== "ready" ? "PARTS MISSING" : prBankN < assembleCost(h.id) ? "NEED " + assembleCost(h.id) + " GEMS" : "", buy: () => assemble(h.id) },
         ...blueprint(h.id).filter(p => !hasPart(h.id, p.id) && fabCost(h.id, p.id)).map(p => ({ id: "fab." + h.id + "." + p.id, label: "FABRICATE " + p.name, desc: h.name, icon: p.icon,
           price: { gems: fabCost(h.id, p.id).gems, from: "vault" }, why: prBankN < fabCost(h.id, p.id).gems ? "NEED " + fabCost(h.id, p.id).gems + " GEMS" : "", buy: () => fabricate(h.id, p.id, "gems") }))]),
  },
  depot: {
    name: "SUPPLY DEPOT", pocket: "purse", where: ["depot"],
    open: null,                                  // you dock with the station (game/depot.js)
    offers: () => [
      ...depotServices().map(it => ({ id: it.id, label: it.name, desc: it.desc, price: { gems: depotCost(it), from: "purse" }, why: depotBlock(it), buy: () => depotBuy(it) })),
      ...(depot ? depot.offer || [] : []).map(o => o.part
        ? { id: "broker." + o.part.ship + "." + o.part.part, label: brokerName(o), desc: "PARTS BROKER", price: { gems: brokerCost(), from: "purse" }, why: brokerBlock(o), buy: () => depotBroker(o) }
        : o.charm
        ? { id: "charm." + o.charm.id, label: o.charm.name, desc: o.charm.desc, icon: o.charm.icon, price: { gems: charmCost(o.charm), from: "purse" }, why: charmBlock(o.charm), buy: () => charmBuy(o.charm) }
        : { id: o.item.id, label: o.item.name, desc: o.item.desc, price: { gems: depotCost(o.item), from: "purse" }, why: depotBlock(o.item), buy: () => depotBuy(o.item) }),
      { id: "bank", label: "BANK ALL", desc: "PURSE TO VAULT " + haulText(), price: { gems: 0, from: "purse" }, why: gemPurse > 0 || pursePart.length ? "" : "NOTHING TO BANK", buy: () => depotBank(gemPurse) },
    ],
  },
};
// open a vendor where the player is now; false if it can't open here
function vendorOpen(id) {
  const v = VENDORS[id];
  if (!v || !v.open || !v.where.includes(econPlace())) return false;
  v.open(); return true;
}

// ---------- run stats: gm = [earned, spent, banked, lost] ----------
onEcon((type, d) => {
  if (!runSt) return;
  const g = runSt.gm || (runSt.gm = [0, 0, 0, 0]);
  if (type === "earn" && d.to === "purse") g[0] += d.n;
  else if (type === "spend" && d.from === "purse") g[1] += d.n;
  else if (type === "bank") g[2] += d.got;
  else if (type === "lose") g[3] += d.n;
});
onEcon(type => { if (runSt && (type === "bankParts" || type === "crate")) runSt.cr = crateLog.map(r => r.slice(0, 4)); });

// ---------- salvage (b41): ships rebuilt from named parts (data/salvage.js) ----------
// Banked parts per ship: salv.parts[shipId] = [partId...]; the tracked blueprint: salv.track.
// Parts found this run ride in the purse (pursePart) until a BANK, and are lost with it.
// A ship is BUILT once it is in prShop.own (assembled, or owned before b41: no refunds or removals).
const SALV_KEY = "arcade." + GAME_ID + ".salvage";
let salv = { parts: {}, track: "" };
let pursePart = [];                 // [[shipId, partId, source]...] found this run, not banked yet
let crateLog = [];                  // this run, for run stats: [source, shipId, partId, 0 not banked (lost) / 1 kept / 2 scrap]
function salvLoad() {
  salv = { parts: {}, track: "" };
  try {
    const s = JSON.parse(localStorage.getItem(SALV_KEY) || "{}");
    if (s && s.parts && typeof s.parts === "object")
      for (const id in s.parts) if (SALVAGE.ships[id] && Array.isArray(s.parts[id])) salv.parts[id] = [...new Set(s.parts[id].filter(p => salvPart(id, p)))];
    if (s && SALVAGE.ships[s.track]) salv.track = s.track;
  } catch (e) {}
}
function salvSave() { try { localStorage.setItem(SALV_KEY, JSON.stringify({ v: 1, parts: salv.parts, track: salv.track })); } catch (e) {} }
const blueprint = id => (SALVAGE.ships[id] || { parts: [] }).parts;
const salvPart = (id, part) => blueprint(id).find(p => p.id === part);
const partsOf = id => salv.parts[id] || [];
const hasPart = (id, part) => partsOf(id).includes(part);
const salvShips = () => SHIPS.filter(h => SALVAGE.ships[h.id]);
function shipState(id) {
  if (shipOwned(id)) return "built";
  const n = partsOf(id).length, need = blueprint(id).length;
  return !need ? "locked" : n >= need ? "ready" : n > 0 ? "salvaging" : "locked";
}
const shipClass = id => { const c = (SHIPS.find(h => h.id === id) || {}).cls; return c === "PROTOTYPE" || c === "FLAGSHIP" ? c : "FLEET"; };
const assembleCost = id => SALVAGE.assemble[shipClass(id)] | 0;
const fabCost = (id, part) => { const src = (salvPart(id, part) || {}).src; return src === "core" || (SALVAGE.ships[id] || {}).noFab ? null : SALVAGE.fabricate[src === "affinity" ? "affinity" : "any"]; };   // null: a core (or any part of a noFab frame) can't be made
const isProto = id => shipClass(id) !== "FLEET";   // prototypes and the flagship: core first, then hull/engine from any crate
// frames whose hull/engine can come from any crate: unbuilt fleet frames, and prototypes once their core is banked
const poolShips = () => salvShips().filter(h => !shipOwned(h.id) && (!isProto(h.id) || blueprint(h.id).some(p => p.src === "core" && hasPart(h.id, p.id)))).map(h => h.id);
function track(id) {
  salv.track = salv.track === id ? "" : (SALVAGE.ships[id] && !shipOwned(id) ? id : "");
  salvSave(); econEvent("track", { id: salv.track });
  return salv.track;
}
// what a crate from this source holds: { ship, part, src }
function rollCrate(srcId) {
  const S0 = SALVAGE.sources[srcId] || {}, open = poolShips();
  if (S0.ship && SALVAGE.ships[S0.ship] && Math.random() < SALVAGE.affinity) {
    const ps = blueprint(S0.ship).filter(p => p.src === "affinity");
    return { ship: S0.ship, part: pickOne(ps).id, src: srcId };
  }
  // the general pool: a hull or engine, half of them for the tracked frame
  const tr = salv.track && open.includes(salv.track) ? salv.track : "";
  const ship = tr && Math.random() < SALVAGE.trackShare ? tr : pickOne(open.length ? open : Object.keys(SALVAGE.ships).filter(id => !isProto(id)));
  return { ship, part: pickOne(blueprint(ship).filter(p => p.src === "any")).id, src: srcId };
}
const pickOne = a => a[Math.floor(Math.random() * a.length)];
// a crate pickup on the field (it floats and is collected like a gem; data/salvage.js crateLife)
function dropCrate(x, y, srcId, preset) {
  if (state !== "play" && state !== "dying") return null;
  const c = preset || rollCrate(srcId);
  const g = { x: wrapX(x), y: wrapY(y), vx: rnd(-18, 18), vy: rnd(-12, 18), life: SALVAGE.crateLife, crate: c };
  gems.push(g);
  return g;
}
// crates from a source: its count (and loop extras), or a chance
function dropCrates(srcId, x, y, opt = {}) {
  const S0 = SALVAGE.sources[srcId];
  if (!S0) return 0;
  if (S0.perfect && !opt.perfect) return 0;
  if (S0.chance != null && Math.random() >= S0.chance) return 0;
  const n = (S0.crates || 1) + (opt.loop ? S0.loopCrates | 0 : 0);
  for (let k = 0; k < n; k++) dropCrate(x + rnd(-10, 10), y + rnd(-6, 6), srcId);
  let np = 0;
  for (const pr of [].concat(S0.proto || [])) {            // b69: a source can feed several prototypes / the flagship
    const P = opt.wave > pr.after && Math.random() < pr.chance ? protoCrate(pr, srcId) : null;
    if (P) { dropCrate(x + rnd(-10, 10), y + rnd(-6, 6), srcId, P); np++; }
  }
  return n + np;
}
// b43: a prototype crate: its core (core share), else its gun or a signature part. Missing parts first.
function protoCrate(pr, srcId) {
  const id = pr.ship;
  if (!SALVAGE.ships[id] || shipOwned(id)) return null;
  const core = blueprint(id).filter(p => p.src === "core"), aff = blueprint(id).filter(p => p.src === "affinity");
  const pool = Math.random() < pr.core ? core : aff, miss = pool.filter(p => !hasPart(id, p.id));
  return { ship: id, part: pickOne(miss.length ? miss : pool).id, src: srcId, proto: shipClass(id) === "FLAGSHIP" ? 2 : 1 };
}
// the ship picks up a crate: its part goes into the purse
function carryPart(c) {
  pursePart.push([c.ship, c.part, c.src]);
  crateLog.push([c.src, c.ship, c.part, 0]);
  const P = salvPart(c.ship, c.part), H = SHIPS.find(h => h.id === c.ship);
  econEvent("crate", { ship: c.ship, part: c.part, src: c.src });
  return (P ? P.name : c.part) + (H ? " (" + H.name + ")" : "");
}
// BANK: purse parts onto their blueprints, or into scrap. Returns [{ ship, part, kept, scrap }]
function bankParts() {
  const out = [];
  for (const [ship, part] of pursePart) {
    const P = salvPart(ship, part);
    if (!P) continue;
    let kept = false, sc = 0;
    if (!shipOwned(ship) && !hasPart(ship, part)) { (salv.parts[ship] = salv.parts[ship] || []).push(part); kept = true; }
    else { sc = SALVAGE.scrap[P.src] | 0; prScrap += sc; }
    const L = crateLog.find(r => r[1] === ship && r[2] === part && r[3] === 0 && !r.done);
    if (L) { L[3] = kept ? 1 : 2; L.done = 1; }
    out.push({ ship, part, kept, scrap: sc });
  }
  pursePart = [];
  if (out.length) { salvSave(); prSave(); econEvent("bankParts", { parts: out }); }
  return out;
}
// b42: the depot PARTS BROKER: a missing hull or engine, for the tracked frame if it needs one,
// else any unbuilt frame. Returns { ship, part } or null when nothing qualifies.
function brokerRoll() {
  const need = id => blueprint(id).filter(p => p.src === "any" && !hasPart(id, p.id));
  const open = poolShips().filter(id => need(id).length);
  if (!open.length) return null;
  const ship = salv.track && open.includes(salv.track) ? salv.track : pickOne(open);
  return { ship, part: pickOne(need(ship)).id };
}
const brokerCost = () => SALVAGE.broker.gems | 0;
const brokerName = o => { const P = salvPart(o.part.ship, o.part.part), H = SHIPS.find(h => h.id === o.part.ship); return (P ? P.name : o.part.part) + (H ? " (" + H.name + ")" : ""); };
function brokerBlock(o) {
  if (o.bought) return "BOUGHT";
  if (shipOwned(o.part.ship) || hasPart(o.part.ship, o.part.part)) return "HAVE IT";
  if (gemPurse < brokerCost()) return "NEED " + brokerCost() + " GEMS";
  return "";
}
// bought parts skip the purse: straight onto the blueprint
function brokerBuy(o) {
  const why = brokerBlock(o);
  if (why) return why;
  const { ship, part } = o.part;
  if (!pay({ gems: brokerCost(), from: "purse" }, "broker." + ship + "." + part)) return "NEED " + brokerCost() + " GEMS";
  (salv.parts[ship] = salv.parts[ship] || []).push(part); o.bought = true;
  crateLog.push(["broker", ship, part, 1]);
  salvSave(); econEvent("broker", { ship, part });
  return "";
}
// game over / quit: the parts in the purse are lost too. Returns how many.
function loseParts() { const n = pursePart.length; pursePart = []; return n; }
// Hangar: make a missing part from scrap or vault gems
function fabricate(id, part, payWith) {
  const P = salvPart(id, part), c = P && fabCost(id, part);
  if (!P || shipOwned(id) || hasPart(id, part)) return "";
  if (!c) return (SALVAGE.ships[id] || {}).noFab ? "CAN'T BE FABRICATED" : "BOSS DROP ONLY";
  if (payWith === "scrap") { if (prScrap < c.scrap) return "NEED " + c.scrap + " SCRAP"; prScrap -= c.scrap; }
  else if (!pay({ gems: c.gems, from: "vault" }, "fab." + id + "." + part)) return "NEED " + c.gems + " GEMS";
  (salv.parts[id] = salv.parts[id] || []).push(part);
  salvSave(); prSave(); econEvent("fabricate", { id, part, payWith });
  return "OK";
}
// Hangar: all parts banked -> pay the assembly fee and the frame joins the fleet
function assemble(id) {
  if (shipState(id) !== "ready") return "PARTS MISSING";
  const c = assembleCost(id);
  if (!pay({ gems: c, from: "vault" }, "assemble." + id)) return "NEED " + c + " GEMS";
  prShop.own.push(id);
  if (salv.track === id) salv.track = "";
  salvSave(); prSave(); econEvent("assemble", { id });
  return "OK";
}
salvLoad();
