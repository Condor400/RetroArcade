"use strict";
/* NOVA: profile
   The PROFILE page in the game menu: a pilot ID card and service record,
   and the save tools: BACK UP (copy the whole save as text), RESTORE (paste
   one back) and ERASE (wipe every bit of progress). Settings (sound, stick
   side, sensitivity, controller color, dev settings) are never touched.

   Which keys are "progress": every arcade.<GAME_ID>.* key except the ones in
   PROFILE_KEEP, so saves added later are backed up and erased too. */

const PROFILE_PREFIX = "arcade." + GAME_ID + ".";
// arcade.<id>.* keys that are settings or one-time fixes, not progress
const PROFILE_KEEP = k => k === padLayoutKey() || k.indexOf(PROFILE_PREFIX + "refund.") === 0;
const PROFILE_CORE = [PR_BANK_KEY, PR_SHOP_KEY, PR_RANK_KEY, PILOT_KEY];   // a backup needs one of these
const PROFILE_ERASE_WAIT = 1.2;      // seconds before ERASE EVERYTHING can be tapped
const PROFILE_SURE_SECS = 3;         // the second tap must come this soon after the first

function profileKeys() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(PROFILE_PREFIX) === 0 && !PROFILE_KEEP(k)) out.push(k);
    }
  } catch (e) {}
  return out.sort();
}

// load every save back into the running game (after an erase or a restore)
function profileReload() {
  prLoad();
  pilot = { medals: {}, chal: [], mast: {}, seen: 0, codex: {} };
  pilotLoad(); pilotSave();
  scores = loadScores(); hi = scores[0] || 0; isBest = false;
  unlocked = {};
  try { const u = JSON.parse(localStorage.getItem(UNLOCK_KEY) || "{}"); if (u && typeof u === "object" && !Array.isArray(u)) unlocked = u; } catch (e) {}
  earnedThisGame = []; achStat = {};
  mnu.save = null;
  statsDirty();
  profRec = null;
}
function profileErase() {
  for (const k of profileKeys()) { try { localStorage.removeItem(k); } catch (e) {} }
  profileReload();
}
function profileExportText() {
  const data = {};
  for (const k of profileKeys()) { try { data[k] = localStorage.getItem(k); } catch (e) {} }
  return JSON.stringify({ app: "NOVA", version: 2, exportedAt: new Date().toISOString(), data });
}
// restore a backup: version 2 (this page) or version 1 (the old dev profile editor). Returns an error or "".
function profileImportText(raw) {
  let obj;
  try { obj = JSON.parse(String(raw || "").trim()); } catch (e) { return "THAT ISN'T A NOVA SAVE (IT COULDN'T BE READ)."; }
  const d = obj && obj.data;
  if (!obj || obj.app !== "NOVA" || (obj.version !== 1 && obj.version !== 2) || !d || typeof d !== "object") return "THAT ISN'T A NOVA SAVE.";
  const put = {};
  for (const k in d) {
    if (k.indexOf(PROFILE_PREFIX) !== 0 || PROFILE_KEEP(k) || d[k] == null) continue;
    put[k] = typeof d[k] === "string" && obj.version === 2 ? d[k] : JSON.stringify(d[k]);
  }
  if (!PROFILE_CORE.some(k => k in put)) return "THAT SAVE HAS NO NOVA PROGRESS IN IT.";
  for (const k of profileKeys()) { try { localStorage.removeItem(k); } catch (e) {} }
  try { for (const k in put) localStorage.setItem(k, put[k]); } catch (e) { profileReload(); return "COULDN'T WRITE THE SAVE ON THIS DEVICE."; }
  profileReload();
  return "";
}

// ---------- the service record (counted once a second while the page is up) ----------
let profRec = null;
const PROF_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function profRecord() {
  if (profRec && Date.now() - profRec.at < 1000) return profRec;
  let runs = [];
  try { const a = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]"); if (Array.isArray(a)) runs = a; } catch (e) {}
  const first = runs.reduce((m, r) => r && r.t > 0 && r.t < m ? r.t : m, Infinity);
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const charmIds = PROG.charms.map(c => c.id);
  profRec = {
    at: Date.now(),
    since: Number.isFinite(first) ? (d => PROF_MONTHS[d.getMonth()] + " " + d.getFullYear())(new Date(first)) : "",
    medals: sum(Object.keys(pilot.medals), k => pilot.medals[k] | 0),
    ach: Object.keys(unlocked).filter(id => ACHIEVEMENTS.some(a => a.id === id)).length,
    fleet: SHIPS.filter(h => shipOwned(h.id)).length,
    charms: prShop.own.filter(id => charmIds.includes(id)).length,
    armory: sum(PROG.tracks, t => tr(t.id)), armoryMax: sum(PROG.tracks, t => t.max),
    codex: Object.keys(pilot.codex).length,
    mastered: SHIPS.filter(h => masteryLv(h.id) >= masteryMax()).length,
  };
  return profRec;
}

// ---------- the page ----------
// pick an option (BACK UP, RESTORE, ERASE), then its own button below does it
const PROF_OPTS = [
  { id: "backup", label: "BACK UP", go: "COPY MY SAVE",
    text: "COPIES YOUR WHOLE SAVE AS TEXT. PASTE IT IN NOTES (OR ANYWHERE) TO KEEP IT SAFE, OR TO MOVE IT TO ANOTHER DEVICE." },
  { id: "restore", label: "RESTORE", go: "PASTE A SAVE", title: true,
    text: "PASTE A BACKUP TO LOAD IT. IT REPLACES ALL THE PROGRESS ON THIS DEVICE, SO BACK UP FIRST IF YOU WANT TO KEEP IT." },
  { id: "erase", label: "ERASE", go: "ERASE EVERYTHING", title: true, red: true,
    text: "WIPES VAULT GEMS, SALVAGE, FLEET, ARMORY, CHARMS, PILOT RANK, MEDALS, MASTERY, CHALLENGES, CODEX, SCORES, ACHIEVEMENTS, RUNS AND YOUR SAVED GAME. IT CAN'T BE UNDONE." },
];
const PROF_RED = "#ff5a5a", PROF_VIOLET = "#a58cff";
const PB = {
  opt: i => ({ x: 12 + i * 74, y: 162, w: 68, h: 18 }),
  go: { x: 12, y: 226, w: 216, h: 17 },
};
const prof = { sel: -1, selT: 0, sure: 0, msg: "", msgCol: "#ffffff", msgT: 0 };
function profSelect(i) { prof.sel = i; prof.selT = mnu.t; prof.sure = 0; prof.msg = ""; }
function profSay(s, col) { prof.msg = s; prof.msgCol = col || "#62eaff"; prof.msgT = mnu.t; }

function profStar(x, y, col) {          // the rank star, 2x
  mg.fillStyle = col;
  mg.fillRect(x + 6, y, 2, 14); mg.fillRect(x, y + 6, 14, 2); mg.fillRect(x + 4, y + 4, 6, 6);
}
function profileDraw(col) {
  menuFrame("PROFILE", col);
  const ri = prRankInfo(), rec = profRecord(), dim = "#8a8aa0";
  // the pilot ID card
  mBox(12, 30, 216, 44, mixHex(PROF_VIOLET, "#000000", 0.35), "#0c0a1a");
  profStar(18, 36, PROF_VIOLET);
  mText(rankTitle(ri.rank), 38, 35, PROF_VIOLET, 2);
  mText("RANK " + ri.rank, 222, 37, "#ffffff", 1, "right");
  mg.fillStyle = "#26263a"; mg.fillRect(38, 51, 184, 3);
  mg.fillStyle = PROF_VIOLET; mg.fillRect(38, 51, Math.round(184 * clamp(ri.into / ri.need, 0, 1)), 3);
  mText(Math.floor(ri.into) + " / " + ri.need + " XP", 38, 58, dim, 1);
  mText(rec.since ? "FLYING SINCE " + rec.since : "NEW PILOT", 222, 58, dim, 1, "right");
  // the service record
  mText("SERVICE RECORD", 12, 80, col, 1);
  mg.fillStyle = mixHex(col, "#000000", 0.5); mg.fillRect(12, 86, 216, 1);
  const left = [["VAULT GEMS", prBankN, PROG.curCol || "#62eaff"], ["HIGH SCORE", hi], ["BEST WAVE", prBest],
    ["MEDALS", rec.medals], ["ACHIEVEMENTS", rec.ach + "/" + ACHIEVEMENTS.length]];
  const right = [["FLEET", rec.fleet + "/" + SHIPS.length], ["CHARM SLOTS", prSockets() + "/" + PR_SOCKET_RANKS.length],
    ["ARMORY", rec.armory + "/" + rec.armoryMax], ["CODEX", rec.codex + "/" + CODEX.length], ["MASTERED", rec.mastered + "/" + SHIPS.length]];
  left.forEach(([l, v, c], i) => { mText(l, 14, 91 + i * 11, dim, 1); mText(String(v), 114, 91 + i * 11, c || "#ffffff", 1, "right"); });
  right.forEach(([l, v], i) => { mText(l, 126, 91 + i * 11, dim, 1); mText(String(v), 226, 91 + i * 11, "#ffffff", 1, "right"); });
  // the save tools
  mText("SAVE DATA", 12, 150, col, 1);
  mg.fillStyle = mixHex(col, "#000000", 0.5); mg.fillRect(12, 156, 216, 1);
  PROF_OPTS.forEach((o, i) => {
    const b = PB.opt(i), on = prof.sel === i, c = o.red ? PROF_RED : col;
    mButton(b.x, b.y, b.w, b.h, o.label, c, on);
  });
  const o = PROF_OPTS[prof.sel], locked = o && o.title && menuPlaying();
  let lines, lineCol = "#cccccc";
  if (prof.msg && mnu.t - prof.msgT < 6) { lines = wrapText([prof.msg], 52); lineCol = prof.msgCol; }
  else if (locked) { lines = wrapText(["LEAVE THE MISSION FIRST: RETURN TO TITLE, THEN OPEN PROFILE FROM THE TITLE SCREEN'S MENU."], 52); lineCol = "#ffcc40"; }
  else if (o) lines = wrapText([o.text], 52);
  else { lines = wrapText(["PICK AN OPTION ABOVE. YOUR SETTINGS (SOUND, CONTROLS, COLOR) ARE NEVER CHANGED BY THESE."], 52); lineCol = dim; }
  lines.slice(0, 5).forEach((l, i) => mText(l, 14, 186 + i * 7, lineCol, 1));
  // the button that does it
  const g = PB.go;
  if (!o) return;
  const wait = o.id === "erase" && mnu.t - prof.selT < PROFILE_ERASE_WAIT;
  if (locked || wait) { mBox(g.x, g.y, g.w, g.h, "#444444", "#000000"); mText(o.go, g.x + g.w / 2, g.y + 6, "#555555", 1, "center"); return; }
  const sure = prof.sure && mnu.t - prof.sure < PROFILE_SURE_SECS;
  mButton(g.x, g.y, g.w, g.h, sure ? "TAP AGAIN TO ERASE IT ALL" : o.go, o.red ? PROF_RED : col, sure || !o.red);
}
function profileTap(q) {
  for (let i = 0; i < PROF_OPTS.length; i++) if (inR(q, PB.opt(i).x, PB.opt(i).y, PB.opt(i).w, PB.opt(i).h)) { profSelect(i); beep(880); return; }
  const o = PROF_OPTS[prof.sel], g = PB.go;
  if (!o || !inR(q, g.x, g.y, g.w, g.h)) return;
  if (o.title && menuPlaying()) return;
  if (o.id === "backup") { beep(1046); profIO("backup"); }
  else if (o.id === "restore") { beep(1046); profIO("restore"); }
  else {
    if (mnu.t - prof.selT < PROFILE_ERASE_WAIT) return;
    if (!prof.sure || mnu.t - prof.sure >= PROFILE_SURE_SECS) { prof.sure = mnu.t; beep(660); return; }
    profileErase();
    prof.sel = -1; prof.sure = 0;
    profSay("ALL PROGRESS ERASED. A FRESH START, PILOT.", PROF_RED);
    beep(440);
  }
}

// ---------- backup / restore panel (real text box, so the iPad can copy and paste) ----------
let profBox = null;
// kind "backup" or "restore"; opt (a copy box for other text, like the dev menu's run export): { title, note, text }
function profIO(kind, opt) {
  if (profBox) profBox.remove();
  const col = menuHud(), box = document.createElement("div");
  box.className = "nova-io";
  box.style.cssText = "position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;" +
    "background:rgba(0,0,0,0.8);-webkit-touch-callout:default;font:bold 13px Menlo,monospace;color:#fff";
  const backup = kind === "backup" || !!opt;
  box.innerHTML =
    '<div style="width:min(92vw,560px);background:#060a14;border:2px solid ' + col + ';padding:14px;box-sizing:border-box">' +
    '<div style="color:' + col + ';margin-bottom:8px">' + (opt ? opt.title : backup ? "BACK UP YOUR SAVE" : "RESTORE A SAVE") + "</div>" +
    '<div style="color:#aab;margin-bottom:8px;font-weight:normal">' + (opt ? opt.note : backup
      ? "Tap COPY, then paste it somewhere safe, like a note. To load it later, use PROFILE, RESTORE."
      : "Paste a NOVA backup below (or tap PASTE), then tap RESTORE. This replaces all progress on this device.") + "</div>" +
    '<textarea spellcheck="false" autocomplete="off" autocapitalize="off" style="width:100%;height:32vh;box-sizing:border-box;' +
    'background:#000;color:#9fe;border:1px solid #445;font:11px Menlo,monospace;-webkit-user-select:text;user-select:text;touch-action:auto"></textarea>' +
    '<div class="msg" style="min-height:18px;margin:6px 0;color:#ffcc40;font-weight:normal"></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end">' +
    (backup ? '<button data-act="copy">COPY</button>' : '<button data-act="paste">PASTE</button><button data-act="restore">RESTORE</button>') +
    '<button data-act="close">' + (backup ? "DONE" : "CANCEL") + "</button></div></div>";
  box.querySelectorAll("button").forEach(b => b.style.cssText = "font:bold 13px Menlo,monospace;padding:9px 14px;background:#000;color:" +
    (b.dataset.act === "close" ? "#fff" : col) + ";border:2px solid " + (b.dataset.act === "close" ? "#666" : col) + ";border-radius:0");
  document.body.appendChild(box);
  profBox = box;
  const ta = box.querySelector("textarea"), msg = box.querySelector(".msg");
  const say = (s, c) => { msg.textContent = s; msg.style.color = c || "#ffcc40"; };
  if (backup) ta.value = opt ? opt.text : profileExportText();
  const close = () => { box.remove(); if (profBox === box) profBox = null; };
  box.addEventListener("click", e => {
    const act = e.target && e.target.dataset && e.target.dataset.act;
    if (act === "close") { close(); beep(440); }
    else if (act === "copy") {
      const fallback = () => {
        ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
        let ok = false; try { ok = document.execCommand("copy"); } catch (err) {}
        say(ok ? "COPIED. NOW PASTE IT SOMEWHERE SAFE." : "SELECT ALL THE TEXT AND COPY IT.", ok ? "#62eaff" : null);
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(() => say("COPIED. NOW PASTE IT SOMEWHERE SAFE.", "#62eaff"), fallback);
        else fallback();
      } catch (err) { fallback(); }
      beep(1046);
    } else if (act === "paste") {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(t => { ta.value = t; say(""); }, () => say("TAP AND HOLD IN THE BOX, THEN PASTE."));
        else say("TAP AND HOLD IN THE BOX, THEN PASTE.");
      } catch (err) { say("TAP AND HOLD IN THE BOX, THEN PASTE."); }
    } else if (act === "restore") {
      if (!ta.value.trim()) { say("PASTE A BACKUP FIRST."); return; }
      const err = profileImportText(ta.value);
      if (err) { say(err, PROF_RED); beep(330); return; }
      close(); prof.sel = -1; profSay("SAVE RESTORED. WELCOME BACK, " + rankTitle() + ".", "#62eaff"); beep(1046);
    }
  });
}

MENU_VIEWS.profile = { draw: profileDraw, tap: profileTap };
MENU_ITEMS.splice(MENU_ITEMS.length - 1, 0, ["PROFILE", () => { prof.sel = -1; prof.msg = ""; profRec = null; menuGo("profile"); }]);   // before RETURN TO TITLE
