"use strict";
/* NOVA: shared Cloudflare world board.
   Scores use the existing Arcade profile (arcade.player / arcade.profile),
   but all Nova scores and outbox data have their own GAME_ID namespace. */
const LEADERBOARD_URL = "https://arcade-board.ft8c8stpzf.workers.dev";
const BOARD_TIMEOUT = 8;
const OUTBOX_KEY = "arcade." + GAME_ID + ".outbox";
const WORLD_KEY = "arcade." + GAME_ID + ".world";
const OUTBOX_MAX = 20;
let worldBest = loadWorldBest();
let worldBusy = false;
let worldAgain = false;

function readPlayer() {
  try {
    const v = localStorage.getItem("arcade.player") || "";
    return /^[A-Z]{3}$/.test(v) ? v : "";
  } catch (e) { return ""; }
}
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
function loadWorldBest() {
  try {
    const a = JSON.parse(localStorage.getItem(WORLD_KEY) || "[]");
    return Array.isArray(a) && a[0] && typeof a[0].s === "number"
      ? { n: String(a[0].n || "???").slice(0, 3), s: a[0].s } : null;
  } catch (e) { return null; }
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
function queueForWorld(s, run) {
  if (!(s > 0)) return;
  try {
    let box = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    if (!Array.isArray(box)) box = [];
    box.push({
      s: Math.round(s),
      secs: Math.max(1, Math.round(run && run.d || (Date.now() - playStart) / 1000)),
      t: runEndT || Date.now(),
      z: new Date().getTimezoneOffset(),
      a: earnedThisGame.slice(0, 20),
      st: run && typeof run === "object" ? run : undefined
    });
    box.sort((a, b) => b.s - a.s);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(box.slice(0, OUTBOX_MAX)));
  } catch (e) {}
}
async function syncWorld() {
  if (worldBusy) { worldAgain = true; return; }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  worldBusy = true;
  try {
    const name = readPlayer();
    const box = readOutbox().sort((a, b) => b.s - a.s);
    if (name && box.length) {
      const send = box.slice(0, 5);
      const r = await boardCall("/submit", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(Object.assign({
          game: GAME_ID, name,
          scores: send.map(e => ({
            s: Math.round(e.s), secs: Math.round(e.secs || 0), t: e.t, z: e.z,
            a: Array.isArray(e.a) ? e.a : [],
            st: e.st && typeof e.st === "object" ? e.st : undefined
          }))
        }, profileFor(name)))
      });
      if (r.status > 0 && r.status < 500 && r.status !== 429 && r.status !== 403) {
        const sent = new Set(send.map(e => e.t));
        try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(readOutbox().filter(e => !sent.has(e.t)))); } catch (e) {}
      }
    }
    const r = await boardCall("/top?games=" + GAME_ID, { method: "GET" });
    const list = r.status === 200 && r.body && r.body.games && r.body.games[GAME_ID];
    if (Array.isArray(list)) {
      const clean = list.filter(e => e && typeof e.s === "number")
        .map(e => ({ n: String(e.n || "???").slice(0, 3), s: e.s, p: typeof e.p === "string" ? e.p : "" }));
      try { localStorage.setItem(WORLD_KEY, JSON.stringify(clean)); } catch (e) {}
      worldBest = loadWorldBest();
    }
  } catch (e) {}
  worldBusy = false;
  if (worldAgain) { worldAgain = false; syncWorld(); }
}
window.addEventListener("online", syncWorld);
syncWorld();
