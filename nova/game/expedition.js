"use strict";
/* NOVA: the expedition
   A run is an expedition of CFG.expedition.sectors sectors that ends on the
   Harrow. Beating it is a win, kept on the pilot's record whatever comes next.
   At the depot after it you GO HOME (everything you carry is banked and the
   run ends on the victory screen) or DIVE DEEPER for as many sectors again. */

const EXPED = CFG.expedition;
// the last sector of an expedition (or of a dive)
const isFinale = w => w > 0 && w % EXPED.sectors === 0;
// 0 = the first expedition, 1 = the first dive below it, ...
const diveOf = w => Math.floor((Math.max(1, w) - 1) / EXPED.sectors);
// the extra rules for sector w (CFG.expedition.dives)
const diveRules = w => EXPED.dives[Math.min(diveOf(w), EXPED.dives.length - 1)];
// what the next dive adds, for the exit page
function diveWarning(w) {
  const D = diveRules(w);
  return [D.atOnce ? "+" + D.atOnce + (D.atOnce > 1 ? " ALIENS" : " ALIEN") : "", D.minHeat ? "HEAT ON EVERY GATE" : "",
    D.pair ? "PAIRED MINI BOSSES" : D.escort ? "MINI BOSS ESCORTS" : ""].filter(Boolean).join(", ");
}
const clockText = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

let homeRun = null;          // the victory screen's numbers, after GO HOME; null on any other game over
let exitOpen = false;        // the depot's GO HOME / DIVE DEEPER page is up
function expeditionStart() { homeRun = null; exitOpen = false; }

// ---------- the pilot's record, by ship: { n: wins, best: fastest first win in s (0 = none), deep: deepest sector } ----------
const winsOf = id => pilot.wins[id] || { n: 0, best: 0, deep: 0 };
function winRow(id) { return pilot.wins[id] || (pilot.wins[id] = { n: 0, best: 0, deep: 0 }); }
function expeditionReached(w) { const r = winRow(prRun.s2); if (w > r.deep) r.deep = w; }

// a boss went down: was it the end of an expedition? Each finale counts once a run, also after a RESUME.
function expeditionBoss() {
  if (!isFinale(wave) || !runSt || runSt.wn.includes(wave)) return;
  runSt.wn.push(wave);
  const r = winRow(prRun.s2), secs = Math.round(runSt.d);
  r.n++;
  // the clock only counts for a full expedition from sector 1
  const best = runSt.r0 === 1 && wave === EXPED.sectors && (!r.best || secs < r.best);
  if (best) { r.best = secs; runSt.wb = 1; }
  bannerText2 = "EXPEDITION WON"; bannerTimer = 3;
  pilotToast({ kind: "win", text: hullNow().name + " WIN " + r.n, sub: best ? "BEST TIME " + clockText(secs) : "", col: "#ffd23a" });
  pilotSave(); menuWriteSave();
}

// GO HOME: bank it all at the haul this stop pays, then end the run
function goHome() {
  const n = gemPurse, parts = pursePart.length, before = prBankN;
  bank(n);
  homeRun = { gems: prBankN - before, parts, secs: runSt ? runSt.d : 0, lost: runSt ? Object.values(runSt.dc).reduce((s, v) => s + v, 0) : 0,
    best: !!(runSt && runSt.wb) && wave === EXPED.sectors, wins: winsOf(prRun.s2).n, ship: hullNow().name };
  exitOpen = depotOpen = false; depot = null; ship = null; paths = null; clearing = false;
  shots = []; eshots = []; orbiters = []; gems = []; endEvent();
  gameOver("home");
}

// ---------- the exit page ----------
const EX_HOME = { x: 14, y: 62, w: 212, h: 62 }, EX_DIVE = { x: 14, y: 134, w: 212, h: 62 }, EX_BACK = { x: 70, y: 212, w: 100, h: 18 };
function exitTap(q) {
  if (prIn(q, EX_HOME)) goHome();
  else if (prIn(q, EX_DIVE)) { exitOpen = false; depotLeave(); }
  else if (prIn(q, EX_BACK)) { exitOpen = false; beep(660); }
}
function drawExit() {
  const carry = gemPurse > 0 || pursePart.length > 0, next = wave + EXPED.sectors;
  const parts = n => n ? " + " + n + (n > 1 ? " PARTS" : " PART") : "";
  ctx.fillStyle = "rgba(3,10,14,0.97)"; ctx.fillRect(2, 8, W - 4, 246);
  text("THE HARROW IS DOWN", W / 2, 22, "#ffd23a", 2, "center");
  text("THIS EXPEDITION IS WON. WHERE NOW?", W / 2, 42, "#ffffff", 1, "center");
  prBox(EX_HOME.x, EX_HOME.y, EX_HOME.w, EX_HOME.h, "#1a2a10", "#b8ff6a");
  text("GO HOME", W / 2, EX_HOME.y + 9, "#b8ff6a", 3, "center");
  text(carry ? "BANK " + bankValue(gemPurse) + " GEMS" + parts(pursePart.length) : "NOTHING LEFT TO BANK", W / 2, EX_HOME.y + 33, "#ffffff", 1, "center");
  text("END THE RUN WITH EVERYTHING SAFE", W / 2, EX_HOME.y + 45, "#a8c890", 1, "center");
  prBox(EX_DIVE.x, EX_DIVE.y, EX_DIVE.w, EX_DIVE.h, "#24143a", "#d58cff");
  text("DIVE DEEPER", W / 2, EX_DIVE.y + 9, "#d58cff", 3, "center");
  text("SECTORS " + (wave + 1) + " TO " + next + ", THEN THE HARROW AGAIN", W / 2, EX_DIVE.y + 29, "#ffffff", 1, "center");
  text(diveWarning(wave + 1), W / 2, EX_DIVE.y + 39, "#ff9a3a", 1, "center");
  text(carry ? "AT RISK UNTIL BANKED: " + gemPurse + " GEMS" + parts(pursePart.length) : "NOTHING AT RISK. YOUR WIN IS KEPT", W / 2, EX_DIVE.y + 49, "#c0a0d8", 1, "center");
  drawDepotButton(EX_BACK, "BACK TO DEPOT", true, "#ffffff", "#12121a");
}

// ---------- the victory screen (the game over screen after GO HOME; same buttons) ----------
function drawVictory() {
  const h = homeRun, blink = Math.floor(time * 3) % 2;
  panel(20, 32, 200, 162);
  text("SAFELY HOME", W / 2, 40, "#ffd23a", 3, "center");
  text(h.ship + "   " + h.wins + (h.wins > 1 ? " WINS" : " WIN"), W / 2, 60, "#62eaff", 1, "center");
  text("SCORE " + score, W / 2, 72, "#ffffff", 2, "center");
  if (isBest && blink) text("NEW HIGH SCORE!", W / 2, 86, "#ffd23a", 1, "center");
  [["SECTORS", String(wave)], ["TIME", clockText(h.secs)], ["SHIPS LOST", String(h.lost)],
    ["BANKED ON THE WAY HOME", h.gems + " GEMS" + (h.parts ? " + " + h.parts + (h.parts > 1 ? " PARTS" : " PART") : "")]].forEach(([l, v], i) => {
    text(l, 36, 96 + i * 9, "#9a98b8"); text(v, 204, 96 + i * 9, "#ffffff", 1, "right");
  });
  if (h.best) text("BEST TIME!", 60, 105, "#ffd23a");
}
