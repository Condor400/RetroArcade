// ---------- shared world board ----------
// Each finished game goes into an outbox in localStorage. At game over this
// game posts it to the shared board right away and saves a copy of the top 10,
// so the world record shows even when offline. Scores played offline wait in
// the outbox; this game or the arcade hub posts them once back online.
const OUTBOX_KEY = "arcade." + GAME_ID + ".outbox";
const WORLD_KEY = "arcade." + GAME_ID + ".world";
const OUTBOX_MAX = 20;
let playStart = Date.now();
function queueForWorld(s) {
  const st = statsEnd(s);                           // this run's stats (kept here too, see run stats)
  if (!(s > 0)) return;
  try {
    let box = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    if (!Array.isArray(box)) box = [];
    box.push({ s, secs: Math.max(1, Math.round((Date.now() - playStart) / 1000)), t: st ? runEndT : Date.now(),
      z: new Date().getTimezoneOffset(), a: earnedThisGame.slice(0, 12), st: st || undefined });
    box.sort((a, b) => b.s - a.s);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(box.slice(0, OUTBOX_MAX)));
  } catch (e) {}
}
function loadWorldBest() {
  try {
    const a = JSON.parse(localStorage.getItem(WORLD_KEY) || "[]");
    return Array.isArray(a) && a[0] && typeof a[0].s === "number" ? { n: String(a[0].n || "???").slice(0, 3), s: a[0].s } : null;
  } catch (e) { return null; }
}
let worldBest = loadWorldBest();
const worldLine = () => "WORLD RECORD " + worldBest.n + " " + String(worldBest.s).padStart(6, "0");

// Address of the leaderboard Worker (the same as LEADERBOARD_URL in the hub,
// see server/SETUP.md). Leave it "" to keep this game offline.
const LEADERBOARD_URL = "https://arcade-board.ft8c8stpzf.workers.dev";
const BOARD_TIMEOUT = 8;            // seconds before giving up on the board
let worldBusy = false, beatWorld = false;
function readPlayer() {
  try { const v = localStorage.getItem("arcade.player") || ""; return /^[A-Z]{3}$/.test(v) ? v : ""; } catch (e) { return ""; }
}
// the hub's player profile (arcade.profile); its key signs uploads made with its initials
function profileFor(name) {
  try {
    const p = JSON.parse(localStorage.getItem("arcade.profile") || "null");
    return p && p.id && p.key && p.name === name ? { pid: p.id, key: p.key } : {};
  } catch (e) { return {}; }
}
function readOutbox() {
  try {
    const a = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    return Array.isArray(a) ? a.filter(e => e && typeof e.s === "number" && e.s > 0) : [];
  } catch (e) { return []; }
}
async function boardCall(path, opts) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) ctl.abort(); }, BOARD_TIMEOUT * 1000);
  try {
    const r = await fetch(LEADERBOARD_URL.replace(/\/+$/, "") + path,
      Object.assign({ cache: "no-store", signal: ctl ? ctl.signal : undefined }, opts));
    let body = null;
    try { body = await r.json(); } catch (e) {}
    return { status: r.status, body };
  } finally { clearTimeout(timer); }
}
// Post this game's queued scores (needs initials, set in the hub), then fetch
// the latest world top 10. Offline or failing: the outbox waits for next time.
async function syncWorld() {
  if (!LEADERBOARD_URL || worldBusy) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  worldBusy = true;
  try {
    const name = readPlayer(), box = readOutbox().sort((a, b) => b.s - a.s);
    if (name && box.length) {
      const send = box.slice(0, 5);
      // text/plain keeps this a "simple" request, so no CORS preflight is needed
      const r = await boardCall("/submit", { method: "POST", headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(Object.assign({ game: GAME_ID, name, scores: send.map(e => ({ s: Math.round(e.s), secs: Math.round(e.secs || 0),
          t: e.t, z: e.z, a: Array.isArray(e.a) ? e.a : [], st: e.st && typeof e.st === "object" ? e.st : undefined })) }, profileFor(name))) });
      if (r.status > 0 && r.status < 500 && r.status !== 429 && r.status !== 403) {   // accepted, or turned down for good (403: the hub sorts out the profile)
        const sent = new Set(send.map(e => e.t));
        try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(readOutbox().filter(e => !sent.has(e.t)))); } catch (e) {}
      }
    }
    const r = await boardCall("/top?games=" + GAME_ID, { method: "GET" });
    const list = r.status === 200 && r.body && r.body.games && r.body.games[GAME_ID];
    if (Array.isArray(list)) {
      const clean = list.filter(e => e && typeof e.s === "number").map(e => ({ n: String(e.n || "???").slice(0, 3), s: e.s, p: typeof e.p === "string" ? e.p : "" }));
      try { localStorage.setItem(WORLD_KEY, JSON.stringify(clean)); } catch (e) {}
      worldBest = loadWorldBest();
    }
  } catch (e) {}
  worldBusy = false;
}
syncWorld();

// ---------- run stats (for balancing) ----------
// The same block is in every game. The game reports what happens in a run:
// statKill(type) for each enemy defeated, statHit(cause) when a life is lost,
// statWave(n) when wave (level, floor) n starts, statPick(kind, name) for
// boons and cards, statPower(name) for power-ups and abilities used, and
// statCoins(n) for currency earned. Games can add their own numbers too:
// statAdd(name, n) adds to a named count (e.g. "mushrooms destroyed") and
// statSample(name, v) records one value per wave start (e.g. the mushrooms
// on the field), which the save editor averages. At game over statsEnd() keeps the full
// record on this device in arcade.<game-id>.runs (the save editor's STATS tab
// reads it) and returns the short summary that rides with the score to the
// world board, which keeps totals for the stat boards.
const RUNS_KEY = "arcade." + GAME_ID + ".runs";
const RUNS_KEEP = 60;               // runs kept on this device
const MULTI_SECS = 0.5;             // kills this close together count as one multi-kill
let runSt = null, runSummary = null, runEndT = 0;
function statsStart(wave, loadout) {
  runSt = { v: 1, t: Date.now(), r0: wave || 1, r: wave || 1, w: 0, d: 0, ws: 0, wk: 0, wh: 0, wt: [],
    k: 0, kt: {}, mk: 0, mc: 0, mt: -9, sk: 0, sc: 0, hits: [], dc: {}, p: [], pu: {}, c: 0, x: {}, xs: {},
    lo: Array.isArray(loadout) ? loadout.filter(Boolean).map(String).slice(0, 40) : [] };
  runSummary = null;
}
function statTick(dt) { if (runSt && dt > 0 && dt < 1) runSt.d += dt; }
function statKill(type, n = 1) {
  if (!runSt || !(n > 0)) return;
  type = String(type || "enemy").toLowerCase();
  runSt.k += n; runSt.wk += n; runSt.kt[type] = (runSt.kt[type] || 0) + n;
  runSt.sc += n; if (runSt.sc > runSt.sk) runSt.sk = runSt.sc;              // streak: kills without getting hit
  runSt.mc = runSt.d - runSt.mt <= MULTI_SECS ? runSt.mc + n : n;          // multi-kill: kills close together
  runSt.mt = runSt.d; if (runSt.mc > runSt.mk) runSt.mk = runSt.mc;
}
function statHit(cause) {
  if (!runSt) return;
  cause = String(cause || "unknown").toLowerCase();
  runSt.dc[cause] = (runSt.dc[cause] || 0) + 1; runSt.wh++; runSt.sc = 0;
  if (runSt.hits.length < 99) runSt.hits.push([cause, runSt.r, Math.round(runSt.d)]);
}
function statWave(n) {                // wave n starts: the one before it was cleared
  if (!runSt || !(n > runSt.r)) return;
  runSt.wt.push([runSt.r, Math.round(runSt.d - runSt.ws), runSt.wk, runSt.wh]);
  runSt.w += n - runSt.r; runSt.r = n; runSt.ws = runSt.d; runSt.wk = 0; runSt.wh = 0;
}
function statPick(kind, name) { if (runSt && runSt.p.length < 60) runSt.p.push([String(kind), String(name).toUpperCase(), runSt.r]); }
function statPower(name) { if (runSt) { name = String(name).toLowerCase(); runSt.pu[name] = (runSt.pu[name] || 0) + 1; } }
function statAdd(name, n = 1) { if (runSt && n > 0) { runSt.x = runSt.x || {}; name = String(name).toLowerCase(); runSt.x[name] = (runSt.x[name] || 0) + n; } }
function statSample(name, v) {        // call once per wave start, in wave order
  if (!runSt || !Number.isFinite(v)) return;
  runSt.xs = runSt.xs || {}; name = String(name).toLowerCase();
  const a = runSt.xs[name] || (runSt.xs[name] = []);
  if (a.length < 80) a.push(Math.round(v));
}
function statCoins(n) { if (runSt && n > 0) runSt.c += n; }
// game over: keep the full record here, return the summary for the world board
function statsEnd(finalScore) {
  if (!runSt) return runSummary;
  const r = runSt; runSt = null; runEndT = Date.now();          // the score's upload carries the same time
  r.wt.push([r.r, Math.round(r.d - r.ws), r.wk, r.wh, 0]);                  // the wave the run ended on (not cleared)
  const rec = { t: r.t, te: runEndT, s: finalScore | 0, secs: Math.round(r.d), r0: r.r0, r: r.r, w: r.w, k: r.k, kt: r.kt, mk: r.mk, sk: r.sk,
    dc: r.dc, hits: r.hits, waves: r.wt, p: r.p, pu: r.pu, c: r.c, lo: r.lo, x: r.x || {}, xs: r.xs || {} };
  try {
    let a = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]");
    if (!Array.isArray(a)) a = [];
    a.unshift(rec);
    localStorage.setItem(RUNS_KEY, JSON.stringify(a.slice(0, RUNS_KEEP)));
  } catch (e) {}
  runSummary = { w: r.w, r: r.r, r0: r.r0, d: Math.round(r.d), k: r.k, kt: r.kt, mk: r.mk, sk: r.sk, dc: r.dc, pu: r.pu, c: r.c,
    wt: r.wt.map(x => x[1]).slice(0, 80), p: r.p.slice(0, 40), lo: r.lo, x: r.x || {}, xs: r.xs || {} };
  return runSummary;
}
