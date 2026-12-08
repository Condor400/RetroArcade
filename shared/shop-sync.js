// ---------- synced shop progress (same block in the RPG games, the hub and the save editor) ----------
// Shop progress (currency, upgrades, charms, loadout, rank XP) follows the profile to
// every linked device through the world board (POST /progress). Merge rule:
// - each device (each browser storage) keeps its own running total of currency gained
//   minus spent and of rank XP earned; the board adds every device's totals together.
// - bought items ("L.<track>.<level>", "C.<charm>") are one shared list: upgrades never
//   go down, and an item bought on two devices before they synced is paid for once.
// - balance = all devices' totals - the price of every item on the list. It never shows
//   below 0: a double spend made offline is paid back from the next currency earned.
// - loadout (equipped charms, slots, warp start) follows the newest change; best wave = highest.
// - the save editor's edits overwrite everything (a new epoch every device adopts).
// Local keys stay as they are (arcade.<id>.bank/.shop/.rank, or .embers/.forge for
// Lantern Lair); arcade.<id>.sync remembers what was last synced, arcade.device names this storage.
const PS_GAMES = {                                 // RPG games and any fixed upgrade caps
  "dusk-defender": { caps: { life: 1 } }, "spore-storm": { caps: { life: 1, wings: 1 } }, "vortex-vanguard": { caps: { life: 1 } },
  "meteor-mayhem": { caps: { life: 1 } }, "prism-pounder": { caps: { life: 3 } }, "lantern-lair": { forge: true },
};
const PS_SET_SHOP = ["eq", "s1", "s2", "warp"], PS_SET_FORGE = ["s1", "s2"], PS_ID = /^[a-z0-9_]{1,24}$/;
var psApplying = false;
const psBusy = {}, psAgain = {};
function psGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function psPut(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function psObj(k) { try { const v = JSON.parse(psGet(k)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
const psInt = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : 0; };
const psSum = items => Object.keys(items).reduce((n, k) => n + psInt(items[k]), 0);
function psDevice() {
  let d = psGet("arcade.device");
  if (!d || !/^[a-z0-9]{8,24}$/.test(d)) { d = (Date.now().toString(36) + Math.random().toString(36).slice(2, 12)).slice(0, 20); psPut("arcade.device", d); }
  return d;
}
const psCap = (id, rec, t) => { const c = Object.assign({}, (PS_GAMES[id] || {}).caps, rec.max); return c[t] != null ? psInt(c[t]) : 20; };
// this storage's progress for one game: { bank, items: {item: price}, set, xp, best }
function psRead(id, rec) {
  const forge = !!PS_GAMES[id].forge, K = t => "arcade." + id + "." + t, cost = rec.cost || {};
  const v = { bank: Math.max(0, psInt(psGet(K(forge ? "embers" : "bank")))), items: {}, set: {}, xp: 0, best: 0 };
  const lv = (t, n) => {
    if (!PS_ID.test(t)) return;
    n = Math.min(Math.max(0, psInt(n)), psCap(id, rec, t));
    for (let i = 1; i <= n; i++) v.items["L." + t + "." + i] = Math.max(0, psInt(((cost.L || {})[t] || [])[i - 1]));
  };
  if (forge) {
    const f = psObj(K("forge"));
    for (const t in f) if (typeof f[t] === "number") lv(t, f[t]);
    for (const k of PS_SET_FORGE) if (f[k] != null) v.set[k] = f[k];
  } else {
    const s = psObj(K("shop")), r = s.r && typeof s.r === "object" ? s.r : {};
    for (const t in r) lv(t, r[t]);
    if (Array.isArray(s.own)) for (const c of s.own) if (PS_ID.test(c)) v.items["C." + c] = Math.max(0, psInt((cost.C || {})[c]));
    for (const k of PS_SET_SHOP) if (s[k] != null) v.set[k] = s[k];
  }
  const rk = psObj(K("rank"));
  v.xp = Math.max(0, psInt(rk.xp)); v.best = Math.max(0, psInt(rk.best));
  return v;
}
// write merged progress back to this storage's keys (other fields in them are kept)
function psWrite(id, rec, v) {
  const forge = !!PS_GAMES[id].forge, K = t => "arcade." + id + "." + t;
  const lv = {}, own = [];
  for (const it in v.items) {
    const m = /^L\.([a-z0-9_]+)\.(\d+)$/.exec(it);
    if (m) lv[m[1]] = Math.min(Math.max(lv[m[1]] | 0, +m[2]), psCap(id, rec, m[1]));
    else if (it.startsWith("C.")) own.push(it.slice(2));
  }
  psPut(K(forge ? "embers" : "bank"), String(Math.max(0, psInt(v.bank))));
  if (forge) {
    const f = psObj(K("forge"));
    for (const t in f) if (typeof f[t] === "number") f[t] = 0;
    Object.assign(f, lv, v.set);
    psPut(K("forge"), JSON.stringify(f));
  } else {
    const s = psObj(K("shop")), r = s.r && typeof s.r === "object" ? s.r : {};
    for (const t in r) r[t] = 0;
    Object.assign(r, lv);
    s.r = r; s.own = own;
    Object.assign(s, v.set);
    if (Array.isArray(s.eq)) s.eq = s.eq.filter(c => own.includes(c));
    psPut(K("shop"), JSON.stringify(s));
  }
  const rk = psObj(K("rank"));
  rk.xp = Math.max(0, psInt(v.xp));
  if (!forge || rk.best != null) rk.best = Math.max(0, psInt(v.best));
  psPut(K("rank"), JSON.stringify(rk));
}
const psFromState = st => ({ bank: psInt(st.E) - psSum(st.items || {}), items: st.items || {}, set: st.set || {}, xp: psInt(st.X), best: psInt(st.best) });
async function psCall(body) {
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), 9000);
  try {
    const r = await fetch(LEADERBOARD_URL.replace(/\/+$/, "") + "/progress", { method: "POST", cache: "no-store",
      headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
    return r.status === 200 ? await r.json() : null;
  } catch (e) { return null; } finally { clearTimeout(timer); }
}
// Sync one game. opts: flush() saves the game's memory to storage, reload() reads it
// back, cost = { L: {track: [prices]}, C: {charm: price} }, max = {track: top level}
// (games pass these so the hub knows prices too), adopt (save editor: take the board's
// copy over this storage's old one), reset (save editor: overwrite everyone's copy).
async function psSync(id, opts = {}) {
  if (!LEADERBOARD_URL || !PS_GAMES[id]) return false;
  const prof = psObj("arcade.profile");
  if (!prof.id || !prof.key) return false;
  if (psBusy[id]) { psAgain[id] = opts; return false; }
  psBusy[id] = true;
  let ok = false;
  try {
    for (let n = 0; n < 3; n++) {
      ok = await psRun(id, opts, prof);
      if (ok !== "again" && !psAgain[id]) break;
      if (psAgain[id]) { opts = Object.assign({}, opts, psAgain[id]); psAgain[id] = null; }
    }
  } catch (e) { ok = false; }
  psBusy[id] = false;
  return ok === true;
}
function psFlush(opts) { if (opts.flush) { psApplying = true; try { opts.flush(); } catch (e) {} psApplying = false; } }
async function psRun(id, opts, prof) {
  const RK = "arcade." + id + ".sync";
  psFlush(opts);
  const rec = psObj(RK);
  if (opts.cost) rec.cost = opts.cost;
  if (opts.max) rec.max = opts.max;
  const cur = psRead(id, rec), snap = rec.snap && rec.snap.items ? rec.snap : null;
  const base = { pid: prof.id, key: prof.key, game: id, dev: psDevice() };
  const save = () => psPut(RK, JSON.stringify(rec));
  // adopt: whatever this storage holds was never synced, so take the board's copy if it has one
  if (opts.adopt && !snap && !opts.reset) {
    const p = await psCall(Object.assign({ peek: 1 }, base));
    if (!p || !p.state) return false;
    if (p.state.devs > 0) return psApply(id, opts, rec, RK, cur, p.state, { ep: p.state.ep, e: 0, x: 0, q: 0, pend: {}, setT: 0 });
  }
  if (opts.reset) {
    const e = cur.bank + psSum(cur.items);
    const q = Math.max(psInt(rec.q) + 1, Date.now());
    const r = await psCall(Object.assign({ reset: 1, q, e, x: cur.xp, items: cur.items, set: cur.set, setT: Date.now(), best: cur.best }, base));
    if (!r || !r.state) return false;
    return psApply(id, opts, rec, RK, cur, r.state, { ep: r.state.ep, e, x: cur.xp, q, pend: {}, setT: Date.now() });
  }
  // what changed here since the last sync: count it once, into this device's totals
  const fresh = Object.keys(cur.items).filter(it => !snap || !(it in snap.items));
  const dE = cur.bank - (snap ? snap.bank : 0) + fresh.reduce((n, it) => n + cur.items[it], 0);
  const dX = cur.xp - (snap ? snap.xp : 0);
  rec.e = psInt(rec.e) + dE; rec.x = psInt(rec.x) + dX;
  rec.pend = Object.assign({}, rec.pend);
  for (const it of fresh) rec.pend[it] = cur.items[it];
  if (!snap) rec.setT = 1;                         // a first sync never overrides another device's loadout
  else if (JSON.stringify(cur.set) !== JSON.stringify(snap.set)) rec.setT = Date.now();
  rec.q = Math.max(psInt(rec.q) + 1, Date.now());
  rec.snap = cur; rec.ep = psInt(rec.ep);
  save();
  const send = () => psCall(Object.assign({ ep: rec.ep, q: rec.q, e: rec.e, x: rec.x, items: rec.pend, set: cur.set, setT: psInt(rec.setT), best: cur.best }, base));
  let r = await send();
  if (r && r.stale && r.state) {                   // the save editor reset this game: keep only the newest changes
    rec.ep = psInt(r.state.ep); rec.e = dE; rec.x = dX; rec.q = Math.max(rec.q + 1, Date.now());
    rec.pend = {}; for (const it of fresh) rec.pend[it] = cur.items[it];
    save();
    r = await send();
  }
  if (!r || !r.state || r.stale) return false;
  rec.pend = {};
  return psApply(id, opts, rec, RK, cur, r.state, null);
}
function psApply(id, opts, rec, RK, cur, st, patch) {
  psFlush(opts);
  const now = psRead(id, rec);
  if (JSON.stringify(now) !== JSON.stringify(cur)) { if (patch) return "again"; psPut(RK, JSON.stringify(rec)); return "again"; }
  if (patch) Object.assign(rec, patch);
  psWrite(id, rec, psFromState(st));
  rec.snap = psRead(id, rec);
  psPut(RK, JSON.stringify(rec));
  if (opts.reload) { psApplying = true; try { opts.reload(); } catch (e) {} psApplying = false; }
  return true;
}
