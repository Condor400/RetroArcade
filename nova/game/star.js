"use strict";
/* NOVA: the corner star
   One dying star follows the run, fixed in the same top corner: a SUPERNOVA star, then a PULSAR, then a
   BLACK HOLE (AREAS.star.acts in data/areas.js). Each act runs up to a boss. When its last sector is
   cleared no gates open: the star changes, and the boss comes out of it. The events themselves are in
   game/events.js; this file decides which one a sector gets and plays the arrival scenes. */

const STAR = AREAS.star;
const ARRIVAL_TEXT = { supernova: "THE STAR GIVES WAY", pulsar: "THE PULSAR COLLAPSES", blackhole: "IT HAS YOU" };
let star = { side: "left", carry: null };   // its corner this run; carry: the black hole's size so far { h, dR, ate }
let arrival = null;                         // the scene: { id, t, x, y (the ship), out: the boss's sector has started }

function starReset() { star = { side: Math.random() < 0.5 ? "left" : "right", carry: null }; arrival = null; encLast = null; }
const starSave = () => ({ side: star.side, carry: star.carry });
function starLoad(s) {
  if (!s || typeof s !== "object") return;
  if (s.side === "left" || s.side === "right") star.side = s.side;
  const c = s.carry;
  star.carry = c && [c.h, c.dR, c.ate].every(Number.isFinite) ? { h: c.h, dR: c.dR, ate: c.ate } : null;
}
// a sector's place in its expedition or dive, from 1
const starPos = w => (Math.max(1, w) - 1) % EXPED.sectors + 1;
// the act a sector belongs to: { event, k: its place in the act from 0, last }, or null (a boss's sector)
function starAct(w) {
  const p = starPos(w), a = isBossWave(w) ? null : STAR.acts.find(([lo, hi]) => p >= lo && p <= hi);
  return a ? { event: a[2], k: p - a[0], last: p === a[1] } : null;
}
// the stage of event `id` for this sector (its hardest one when the dev menu runs it out of turn)
function starStage(id, E) {
  const a = starAct(wave), k = a && a.event === id ? a.k : E.stages.length - 1;
  return E.stages[Math.min(k, E.stages.length - 1)];
}
// px in from the star's corner -> a spot on the field
const starAt = ([dx, dy]) => ({ x: star.side === "left" ? dx : FW - dx, y: dy });

// the last sector of an act was cleared: gems, points and maybe a ship part
function starActPay() {
  const a = starAct(wave);
  if (!a || !a.last || !ship) return;
  earn(STAR.pay.gems, "event"); addScore(STAR.pay.points, "event");
  popup(ship.x, ship.y - 20, "STAR SURVIVED +" + STAR.pay.gems + " GEMS");
  if ((SALVAGE.sources[a.event] || {}).clear) dropCrates(a.event, ship.x, ship.y - 30);
}

// ---------- the arrival scenes ----------
// this sector is won and the next one is a boss's, with the star's act ending here
const arrivalDue = () => { const a = clearing && !depot && !paths ? starAct(wave) : null; return !!(a && a.last && isBossWave(wave + 1)); };
function startArrival() {
  const id = starAct(wave).event;
  // a run resumed after the sector was won has no event running: the scene still needs its star
  if (!evt || evt.id !== id) { evt = evMake(id, ""); evt.won = true; evt.t = 5; }
  arrival = { id, t: 0, x: ship.x, y: ship.y, out: false };
  shots = []; eshots = []; bannerTimer = 0; ship.thrust = 0; touchReset();
  if (id === "blackhole") sfx.swallow(); else sfx.pulsarWarn();
}
// one frame of it; true once the game may run on (the boss's sector has started and the light is fading)
function updateArrival(dt) {
  const A = arrival, secs = STAR.arrive[A.id];
  A.t += dt;
  if (A.out) { if (A.t >= STAR.fade) arrival = null; return true; }
  updateParticles(dt);
  if (evt) evt.T.update(evt, evt.E, dt, false);
  const c = starCentre(), k = clamp(A.t / secs, 0, 1);
  if (A.id === "blackhole") {                       // your ship spirals into it
    const d0 = Math.hypot(A.x - c.x, A.y - c.y), a = Math.atan2(A.y - c.y, A.x - c.x) + k * k * 2.6, d = d0 * (1 - k * k);
    const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
    ship.a = Math.atan2(x - ship.x, -(y - ship.y)); ship.x = x; ship.y = y;
  } else if (Math.random() < dt * 90 * k) {         // light and dust fall back into the star
    const a = rnd(0, Math.PI * 2), r = rnd(40, 150);
    particles.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2, vy: -Math.sin(a) * r * 2, life: 0.45, color: A.id === "pulsar" ? "#7fe8ff" : "#ffcf7a", nw: true });
  }
  if (A.t >= secs) arriveBoss();
  return false;
}
// the star's middle on the field (the supernova's sits just off it)
const starCentre = () => evt && evt.x != null ? { x: evt.x, y: evt.y } : starAt([16, 16]);
// the boss's sector starts behind the flash
function arriveBoss() {
  const A = arrival;
  for (const g of gems) collectGem(g);
  gems = []; endEvent(); star.carry = null;
  if (A.id === "blackhole") { ship.x = FW / 2; ship.y = PH * 0.7; ship.a = 0; }
  ship.vx = ship.vy = 0; ship.over = 0;
  setArea(area.id, []);                             // the same part of the sky, without the last gate's heat
  raiders = []; comets = []; flitters = []; particles = []; popups = []; blastRings = [];
  makeStars(); nextSector(true);
  bossT = STAR.bossSecs;
  ship.inv = Math.max(ship.inv, AREAS.safeSecs);
  A.out = true; A.t = 0;
  if (A.id === "supernova") sfx.supernova(); else sfx.cometBlast();
}
// where the boss comes from: the Spindle streaks in from the star's side, the Maw forms by its corner.
// The Harrow keeps its own entrance: you are the one who arrived.
function arrivalBoss(b) {
  if (!arrival) return;
  const left = star.side === "left";
  if (b.kind === "spindle") { b.dir = left ? 1 : -1; b.x = left ? -30 : FW + 30; }
  else if (b.kind === "maw") {
    const x = FW * (left ? 0.2 : 0.8);
    if (!ship || wdist(x, b.y, ship.x, ship.y) > 80) { b.x = b.tx = x; }
  }
}

// ---------- drawing ----------
// over the field: the scene, then the light or dark clearing from the boss's sector
function drawArrival() {
  const A = arrival;
  if (!A) return;
  const secs = STAR.arrive[A.id], k = clamp(A.t / (A.out ? STAR.fade : secs), 0, 1), far = Math.hypot(FW, PH);
  if (A.id === "blackhole") {
    // its shadow swallows the field, then opens again round your ship
    const c = A.out ? { x: FW / 2, y: PH * 0.7 } : starCentre(), r = A.out ? k * k * far : Math.pow(clamp((k - 0.35) / 0.6, 0, 1), 2) * far;
    ctx.fillStyle = "#000000"; ctx.beginPath();
    if (A.out) ctx.rect(0, TOP, FW, PH);
    ctx.arc(c.x, c.y + TOP, r, 0, Math.PI * 2, A.out); ctx.fill();
    if (r > 1 && r < far) { ctx.globalAlpha = 0.8; ctx.strokeStyle = "#ffcf7a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y + TOP, r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    return;
  }
  const nova = A.id === "supernova", col = nova ? "#fff2d0" : "#dffaff";
  if (!A.out) {
    const c = starCentre(), q = clamp((k - 0.6) / 0.4, 0, 1);
    evGlow(c.x, c.y + TOP, 60 + k * far * 0.7, [[0, rgba(nova ? "#ffcf7a" : "#7fe8ff", 0.7)], [1, "rgba(0,0,0,0)"]], k, true);
    if (!nova) for (let i = 0; i < 3; i++) { ctx.globalAlpha = k; pixRing(c.x, c.y, (1 - (k * 3 + i / 3) % 1) * 90, "#7fe8ff", 60, 1, time * 4); }   // rings falling in
    ctx.globalAlpha = q * q; ctx.fillStyle = col; ctx.fillRect(0, TOP, FW, PH); ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = Math.pow(1 - k, 1.5); ctx.fillStyle = col; ctx.fillRect(0, TOP, FW, PH);
  const c = starAt([0, 0]);                         // a harmless ring of light runs out over the new field
  ctx.globalAlpha = 1 - k; ctx.strokeStyle = nova ? "#ffb347" : "#a58cff"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(c.x, c.y + TOP, k * far, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
}
// a boss fight's sky: what the star has just become, far off in its corner. Looks only.
function drawStarBackdrop() {
  if (state === "title" || depot || !isBossWave(wave)) return;
  const nx = STAR.acts.find(([lo]) => lo > starPos(wave));
  if (!nx) return;
  const c = starAt([22, 20]), x = Math.round(c.x), y = Math.round(c.y) + TOP;
  if (nx[2] === "pulsar") {
    evGlow(x, y, 16 + hivePulse * 4, [[0, "rgba(220,250,255,0.6)"], [0.4, "rgba(110,210,255,0.25)"], [1, "rgba(30,90,255,0)"]], 0.8, true);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(x - 1, y - 1, 2, 2);
  } else {
    evGlow(x, y, 18, [[0, "rgba(255,190,110,0.5)"], [0.5, "rgba(140,70,220,0.25)"], [1, "rgba(20,0,40,0)"]], 0.8);
    ctx.fillStyle = "#000000"; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
  }
}
