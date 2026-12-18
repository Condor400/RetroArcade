// NOVA Command Widget — Scriptable for iOS
// Reads the live NOVA leaderboard and ArcadeHub player profile.
// First run in Scriptable app: choose LINK / RELINK and enter your recovery code.
// The widget only reads data. It never submits scores or changes profile progress.

const API = "https://arcade-board.ft8c8stpzf.workers.dev";
const GAME = "nova";
const PID_KEY = "NOVA_WIDGET_PID";
const AUTH_KEY = "NOVA_WIDGET_KEY";
const CACHE_NAME = "nova-widget-cache.json";
const REFRESH_MINUTES = 15;

// Scale the visual system to the selected Home Screen widget family.
const FAMILY = config.widgetFamily;
const small = FAMILY === "small";
const medium = FAMILY === "medium";
const portraitExtraLarge = FAMILY === "extraLargePortrait";
const WIDGET_SCALE = small ? 0.88 : medium ? 0.96 : portraitExtraLarge ? 1.18 : 1.0;
function ws(n) { return Math.round(n * WIDGET_SCALE * 10) / 10; }

const C = {
  bg: "#07111F", panel: "#101F32", panel2: "#142941",
  cyan: "#55DFFF", blue: "#8CB8D9", white: "#F2F7FC",
  muted: "#7893AD", gold: "#FFD36A", green: "#68E6B0",
  line: "#29435C", red: "#FF7B83"
};

function color(hex) { return new Color(hex); }
function fmt(n) {
  n = Number(n) || 0;
  return Math.floor(n).toLocaleString("en-US");
}
function duration(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? h + "H " + m + "M" : m + "M";
}
function addText(parent, value, size, hex, font) {
  const t = parent.addText(String(value));
  const actualSize = ws(size);
  t.font = font || Font.systemFont(actualSize);
  t.fontSize = actualSize;
  t.textColor = color(hex || C.white);
  t.lineLimit = 1;
  return t;
}
function addLabel(parent, value) {
  const t = addText(parent, value, 8, C.muted, Font.semiboldSystemFont(ws(8)));
  t.minimumScaleFactor = 0.75;
  return t;
}
function spacer(parent, n) { parent.addSpacer(n == null ? ws(5) : ws(n)); }
function panel(parent, padding) {
  const s = parent.addStack();
  s.layoutVertically();
  s.backgroundColor = color(C.panel);
  s.cornerRadius = 12;
  s.setPadding(ws(padding || 10), ws(11), ws(padding || 10), ws(11));
  return s;
}
function addMetric(parent, label, value, accent) {
  const s = parent.addStack();
  s.layoutVertically();
  addLabel(s, label);
  spacer(s, 3);
  const t = addText(s, value, 19, accent || C.white, Font.boldSystemFont(19));
  t.minimumScaleFactor = 0.7;
  return s;
}
async function getJSON(path) {
  const req = new Request(API + path);
  req.method = "GET";
  req.timeoutInterval = 12;
  return await req.loadJSON();
}
async function postJSON(path, body) {
  const req = new Request(API + path);
  req.method = "POST";
  req.headers = { "Content-Type": "application/json" };
  req.body = JSON.stringify(body);
  req.timeoutInterval = 15;
  return await req.loadJSON();
}
function hasAuth() {
  return Keychain.contains(PID_KEY) && Keychain.contains(AUTH_KEY);
}
async function linkProfile() {
  const a = new Alert();
  a.title = "LINK NOVA PILOT";
  a.message = "Enter the recovery code from your ArcadeHub PROFILE screen. This links Scriptable as another trusted device. Your other devices stay linked.";
  a.addTextField("XXXX-XXXX-XXXX");
  a.addAction("LINK DEVICE");
  a.addCancelAction("CANCEL");
  const pick = await a.presentAlert();
  if (pick !== 0) return false;
  const code = a.textFieldValue(0).trim();
  if (!code) return false;
  try {
    const result = await postJSON("/restore", { code });
    if (!result.id || !result.key) throw new Error(result.error || "Profile link failed.");
    Keychain.set(PID_KEY, result.id);
    Keychain.set(AUTH_KEY, result.key);
    return true;
  } catch (e) {
    const err = new Alert();
    err.title = "LINK FAILED";
    err.message = String(e.message || e);
    err.addAction("OK");
    await err.presentAlert();
    return false;
  }
}
function readCache() {
  try {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.documentsDirectory(), CACHE_NAME);
    if (fm.fileExists(path)) return JSON.parse(fm.readString(path));
  } catch (e) {}
  return null;
}
function writeCache(data) {
  try {
    const fm = FileManager.local();
    fm.writeString(fm.joinPath(fm.documentsDirectory(), CACHE_NAME), JSON.stringify(data));
  } catch (e) {}
}
async function loadData() {
  const pid = Keychain.get(PID_KEY), key = Keychain.get(AUTH_KEY);
  const [mine, board, kills, waves, profile] = await Promise.all([
    postJSON("/mine", { pid, key }),
    getJSON("/top?games=nova"),
    getJSON("/stattop?stat=kills&games=nova"),
    getJSON("/stattop?stat=waves&games=nova"),
    getJSON("/player?id=" + encodeURIComponent(pid))
  ]);
  if (mine.error) throw new Error(mine.error);
  const data = { mine, board, kills, waves, profile, fetchedAt: Date.now() };
  writeCache(data);
  return data;
}
function statRow(mine) {
  return (mine.stats || []).find(x => x.game === GAME) || {};
}
function scoreRows(mine) {
  return (mine.scores || []).filter(x => x.game === GAME);
}
function ownRank(board, name) {
  const rows = board && board.games && board.games[GAME] || [];
  const i = rows.findIndex(x => x.n === name);
  return i < 0 ? null : i + 1;
}
function buildWidget(data, status) {
  const w = new ListWidget();
  w.backgroundColor = color(C.bg);
  w.setPadding(ws(13), ws(13), ws(12), ws(13));
  w.spacing = ws(7);
  w.url = "https://condor400.github.io/RetroArcade/nova/";

  const mine = data && data.mine || {};
  const prof = data && data.profile || {};
  const st = statRow(mine);
  const scores = scoreRows(mine);
  const best = Math.max(Number(st.best) || 0, ...scores.map(x => Number(x.score) || 0));
  const name = prof.name || mine.name || "PILOT";
  const top = data && data.board && data.board.games && data.board.games[GAME] || [];
  const rank = ownRank(data && data.board, name);
  const killsTop = data && data.kills && data.kills.games && data.kills.games[GAME] || [];
  const wavesTop = data && data.waves && data.waves.games && data.waves.games[GAME] || [];
  const kills = Number(st.kills) || 0;
  const waves = Number(st.waves) || 0;
  const unlocks = (mine.unlocks || []).filter(x => x.game === GAME).length;
  const relic = (mine.relics || []).some(x => x.game === GAME);
  const plays = Number(st.plays) || scores.length;
  const secs = Number(st.secs) || 0;

  // Compact, family-specific layouts prevent iPhone widgets from clipping.
  if (medium) {
    w.setPadding(8, 11, 8, 11);
    w.spacing = 3;
    const h = w.addStack(); h.centerAlignContent();
    addText(h, "✦  N O V A", 10, C.cyan, Font.boldSystemFont(10));
    h.addSpacer();
    addText(h, status + " / MEDIUM / R4", 6, status === "LIVE" ? C.green : C.gold, Font.boldSystemFont(6));

    spacer(w, 3);
    const p = panel(w, 7);
    const ph = p.addStack(); ph.centerAlignContent();
    const who = ph.addStack(); who.layoutVertically();
    addText(who, name, 11, C.white, Font.boldSystemFont(11));
    addText(who, "PILOT PROFILE", 6, C.cyan, Font.semiboldSystemFont(6));
    ph.addSpacer();
    addText(ph, "PERSONAL BEST", 6, C.muted, Font.boldSystemFont(6));
    spacer(p, 1);
    addText(p, fmt(best), 25, C.white, Font.boldSystemFont(25));

    spacer(w, 4);
    const m = w.addStack();
    const vals = [["RUNS",fmt(plays)],["KILLS",fmt(kills)],["WAVES",fmt(waves)]];
    for (let i=0;i<vals.length;i++) {
      if (i) m.addSpacer();
      const c = m.addStack(); c.layoutVertically();
      addLabel(c, vals[i][0]);
      addText(c, vals[i][1], 13, i===0 ? C.cyan : C.white, Font.boldSystemFont(13));
    }
    w.addSpacer();
    addText(w, "ARCADE BOARD • " + (status === "LIVE" ? "LIVE DATA" : "CACHED DATA"), 6, C.muted, Font.semiboldSystemFont(6));
    w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000);
    return w;
  }

  if (FAMILY === "large") {
    w.setPadding(10, 12, 9, 12);
    w.spacing = 4;
    const h = w.addStack(); h.centerAlignContent();
    addText(h, "✦  N O V A", 11, C.cyan, Font.boldSystemFont(11));
    h.addSpacer();
    addText(h, status + " / LARGE / R4", 7, status === "LIVE" ? C.green : C.gold, Font.boldSystemFont(7));

    spacer(w, 3);
    const identity = panel(w, 7);
    const ir = identity.addStack(); ir.centerAlignContent();
    const avatar = ir.addStack(); avatar.size = new Size(34,34);
    avatar.backgroundColor = color(C.panel2); avatar.cornerRadius = 8; avatar.centerAlignContent();
    const glyph = avatar.addText("◈"); glyph.font = Font.boldSystemFont(19); glyph.textColor = color(C.cyan);
    const who = ir.addStack(); who.layoutVertically(); who.addSpacer(1);
    addText(who, name, 14, C.white, Font.boldSystemFont(14));
    addText(who, "NOVA PILOT PROFILE", 6, C.cyan, Font.semiboldSystemFont(6));
    ir.addSpacer();
    if (relic) addText(ir, "★", 14, C.gold, Font.boldSystemFont(14));

    spacer(w, 3);
    const score = panel(w, 7);
    const sh = score.addStack(); addLabel(sh, "PERSONAL BEST"); sh.addSpacer();
    addText(sh, rank ? "WORLD #" + rank : "WORLD RANK", 7, C.gold, Font.boldSystemFont(7));
    addText(score, fmt(best), 27, C.white, Font.boldSystemFont(27));

    spacer(w, 3);
    const metrics = w.addStack();
    const vals = [["RUNS",fmt(plays)],["KILLS",fmt(kills)],["WAVES",fmt(waves)],["TIME",duration(secs)]];
    for (let i=0;i<vals.length;i++) {
      if (i) metrics.addSpacer();
      const c = metrics.addStack(); c.layoutVertically();
      addLabel(c, vals[i][0]);
      addText(c, vals[i][1], 12, i===0 ? C.cyan : C.white, Font.boldSystemFont(12));
    }

    spacer(w, 3);
    const board = panel(w, 7);
    const bh = board.addStack(); addText(bh, "WORLD SCOREBOARD", 7, C.cyan, Font.boldSystemFont(7));
    bh.addSpacer(); addText(bh, "TOP 3", 6, C.muted, Font.semiboldSystemFont(6));
    spacer(board, 3);
    const rows = top.slice(0,3);
    if (!rows.length) addText(board, "NO SCORES POSTED YET", 7, C.muted);
    for (let i=0;i<rows.length;i++) {
      const r=rows[i], line=board.addStack(); line.centerAlignContent();
      addText(line, String(i+1).padStart(2,"0"), 7, i===0 ? C.gold : C.muted, Font.boldSystemFont(7));
      line.addSpacer(6);
      const nm=line.addText(r.n || "???"); nm.font=Font.semiboldSystemFont(7); nm.textColor=color(r.n===name ? C.cyan : C.white); nm.lineLimit=1;
      line.addSpacer(); addText(line, fmt(r.s), 7, C.blue, Font.mediumSystemFont(7));
    }
    w.addSpacer();
    addText(w, "ACHIEVEMENTS " + unlocks + (relic ? "  ★ RELIC" : "") + " • " + (status==="LIVE" ? "LIVE" : "CACHED"), 6, C.muted, Font.semiboldSystemFont(6));
    w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000);
    return w;
  }

  // Header
  const head = w.addStack();
  head.centerAlignContent();
  const mark = addText(head, "✦", 18, C.cyan, Font.boldSystemFont(18));
  spacer(head, 5);
  const brand = head.addStack();
  brand.layoutVertically();
  addText(brand, "N O V A", 12, C.white, Font.boldSystemFont(12));
  addText(brand, "PILOT COMMAND", 7, C.muted, Font.semiboldSystemFont(7));
  head.addSpacer();
  const live = head.addStack();
  live.centerAlignContent();
  live.backgroundColor = color(status === "LIVE" ? "#123A36" : "#3A2B1D");
  live.cornerRadius = 7;
  live.setPadding(4, 6, 4, 6);
  addText(live, status + " / " + String(FAMILY || "APP") + " / R3", 7, status === "LIVE" ? C.green : C.gold, Font.boldSystemFont(7));

  spacer(w, 4);
  const identity = panel(w, 9);
  const idrow = identity.addStack();
  idrow.centerAlignContent();
  const avatar = identity.addStack();
  avatar.size = new Size(ws(portraitExtraLarge ? 44 : 36), ws(portraitExtraLarge ? 44 : 36));
  avatar.backgroundColor = color(C.panel2);
  avatar.cornerRadius = 9;
  avatar.centerAlignContent();
  const glyph = avatar.addText("◈"); glyph.font = Font.boldSystemFont(21); glyph.textColor = color(C.cyan);
  const idtext = idrow.addStack();
  idtext.layoutVertically();
  idtext.addSpacer(1);
  addText(idtext, name, 17, C.white, Font.boldSystemFont(17));
  addText(idtext, "NOVA PILOT PROFILE", 7, C.cyan, Font.semiboldSystemFont(7));
  idrow.addSpacer();
  if (relic) addText(idrow, "★", 16, C.gold, Font.boldSystemFont(16));

  spacer(w, 1);
  const scorePanel = panel(w, 10);
  const scoreHead = scorePanel.addStack();
  addLabel(scoreHead, "PERSONAL BEST");
  scoreHead.addSpacer();
  addText(scoreHead, rank ? "WORLD #" + rank : "WORLD TOP 10", 8, rank ? C.gold : C.muted, Font.boldSystemFont(8));
  spacer(scorePanel, 2);
  const bestSize = small ? 27 : portraitExtraLarge ? 36 : 30;
  const bestText = addText(scorePanel, fmt(best), bestSize, C.white, Font.boldSystemFont(ws(bestSize)));
  bestText.minimumScaleFactor = 0.7;
  if (small) {
    spacer(w, 2);
    const row = w.addStack();
    row.addStack().layoutVertically();
    addMetric(row, "RUNS", fmt(plays), C.cyan);
    row.addSpacer();
    addMetric(row, "KILLS", fmt(kills), C.white);
    row.addSpacer();
    addMetric(row, "WAVES", fmt(waves), C.white);
  } else {
    spacer(w, 2);
    const metrics = w.addStack();
    const m1 = metrics.addStack(); m1.layoutVertically();
    addLabel(m1, "RUNS"); addText(m1, fmt(plays), portraitExtraLarge ? 20 : 16, C.cyan, Font.boldSystemFont(ws(portraitExtraLarge ? 20 : 16)));
    metrics.addSpacer();
    const m2 = metrics.addStack(); m2.layoutVertically();
    addLabel(m2, "KILLS"); addText(m2, fmt(kills), portraitExtraLarge ? 20 : 16, C.white, Font.boldSystemFont(ws(portraitExtraLarge ? 20 : 16)));
    metrics.addSpacer();
    const m3 = metrics.addStack(); m3.layoutVertically();
    addLabel(m3, "WAVES"); addText(m3, fmt(waves), portraitExtraLarge ? 20 : 16, C.white, Font.boldSystemFont(ws(portraitExtraLarge ? 20 : 16)));
    metrics.addSpacer();
    const m4 = metrics.addStack(); m4.layoutVertically();
    addLabel(m4, "TIME"); addText(m4, duration(secs), portraitExtraLarge ? 20 : 16, C.white, Font.boldSystemFont(ws(portraitExtraLarge ? 20 : 16)));
  }

  if (!small) {
    spacer(w, 2);
    const boardPanel = panel(w, 9);
    const bh = boardPanel.addStack();
    addText(bh, "WORLD SCOREBOARD", 8, C.cyan, Font.boldSystemFont(8));
    bh.addSpacer();
    addText(bh, "TOP PILOTS", 7, C.muted, Font.semiboldSystemFont(7));
    spacer(boardPanel, 5);
    const rows = top.slice(0, medium ? 3 : 5);
    if (!rows.length) addText(boardPanel, "NO SCORES POSTED YET", 8, C.muted);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i], line = boardPanel.addStack();
      line.centerAlignContent();
      addText(line, String(i + 1).padStart(2, "0"), 8, i === 0 ? C.gold : C.muted, Font.boldSystemFont(8));
      line.addSpacer(7);
      const nm = line.addText(r.n || "???"); nm.font = Font.semiboldSystemFont(8); nm.textColor = color(r.n === name ? C.cyan : C.white); nm.lineLimit = 1;
      line.addSpacer();
      addText(line, fmt(r.s), 8, C.blue, Font.mediumSystemFont(8));
    }
    if (medium) {
      spacer(w, 2);
      const rankLine = w.addStack();
      addText(rankLine, "ACHIEVEMENTS  " + unlocks, 7, C.muted, Font.semiboldSystemFont(7));
      rankLine.addSpacer();
      addText(rankLine, relic ? "NOVA RELIC HELD" : "NOVA RELIC: —", 7, relic ? C.gold : C.muted, Font.boldSystemFont(7));
    } else {
      spacer(w, 2);
      const statLine = w.addStack();
      addText(statLine, "GLOBAL KILL LEADER", 7, C.muted, Font.semiboldSystemFont(7));
      statLine.addSpacer();
      if (killsTop[0]) addText(statLine, killsTop[0].n + "  " + fmt(killsTop[0].s), 7, C.blue, Font.semiboldSystemFont(7));
      spacer(w, 2);
      const waveLine = w.addStack();
      addText(waveLine, "GLOBAL WAVE LEADER", 7, C.muted, Font.semiboldSystemFont(7));
      waveLine.addSpacer();
      if (wavesTop[0]) addText(waveLine, wavesTop[0].n + "  " + fmt(wavesTop[0].s), 7, C.blue, Font.semiboldSystemFont(7));
      spacer(w, 2);
      const foot = w.addStack();
      addText(foot, "ACHIEVEMENTS " + unlocks + (relic ? "   ★ RELIC" : ""), 7, C.muted, Font.semiboldSystemFont(7));
    }
  }

  w.addSpacer();
  const foot = w.addStack();
  addText(foot, (status === "LIVE" ? "ARCADE BOARD • LIVE" : "CACHED DATA") + " • " + String(FAMILY || "NO FAMILY"), 6, C.muted, Font.semiboldSystemFont(6));
  foot.addSpacer();
  const when = data && data.fetchedAt ? new Date(data.fetchedAt) : null;
  addText(foot, when ? when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "NO DATA", 6, C.muted);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000);
  return w;
}

let data = null, status = "OFFLINE";
if (!config.runsInWidget) {
  const menu = new Alert();
  menu.title = "NOVA COMMAND WIDGET";
  menu.message = hasAuth() ? "Your pilot profile is linked to this device." : "Link this Scriptable install to your ArcadeHub pilot profile.";
  if (hasAuth()) menu.addAction("REFRESH / PREVIEW");
  menu.addAction("LINK / RELINK PROFILE");
  menu.addCancelAction("CANCEL");
  const choice = await menu.presentAlert();
  if (choice === (hasAuth() ? 1 : 0)) {
    const ok = await linkProfile();
    if (!ok) status = "OFFLINE";
  } else if (choice < 0) { status = "OFFLINE"; }
}
if (hasAuth()) {
  try { data = await loadData(); status = "LIVE"; }
  catch (e) {
    data = readCache();
    status = data ? "CACHED" : "OFFLINE";
    if (!config.runsInWidget) {
      const a = new Alert(); a.title = "NOVA SYNC"; a.message = String(e.message || e); a.addAction("OK"); await a.presentAlert();
    }
  }
} else {
  data = readCache();
}
const widget = buildWidget(data, status);
Script.setWidget(widget);
if (!config.runsInWidget) {
  if (config.widgetFamily === "small") await widget.presentSmall();
  else if (config.widgetFamily === "medium") await widget.presentMedium();
  else if (config.widgetFamily === "large") await widget.presentLarge();
  else if (config.widgetFamily === "extraLargePortrait") await widget.presentExtraLargePortrait();
  else await widget.presentExtraLarge();
}
Script.complete();
