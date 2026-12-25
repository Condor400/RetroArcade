/* =========================================================
   RETRO ARCADE LEADERBOARD — a Cloudflare Worker
   Stores the shared high-score boards, player profiles,
   achievements, trophies and world-record relics for the arcade.
   Deployed automatically by Cloudflare Workers Builds when this
   file changes on main (see wrangler.toml and SETUP.md); it uses
   the D1 database "arcade-board", bound as DB.
   Tables are created (and old ones upgraded) automatically.

   GET  /top?games=spore-storm,hive-heist     -> top scores per game
   POST /submit  {"game","name","scores":[{"s","secs","t","z","a":[ids],"st":{run stats}}],"pid","key"}
   GET  /stattop?stat=kills|waves|multi|streak&games=a,b   -> top players per game by run stats;
                 game "arcade" = all games together (kills/waves summed, multi/streak best)
   POST /player  {"name","avatar","color"}     -> new profile {id,key,code}
   POST /restore {"code"}                      -> {id,key,name,...} links one more device to a profile
   POST /profile {"pid","key","name"?,"avatar"?,"color"?}
   GET  /player?id=...  or  ?name=ABC          -> public profile
   POST /mine    {"pid","key","runs"?:1}       -> the caller's own scores, unlocks, stats, relics, hidden flag
                 (runs: 1 adds the caller's saved run summaries, for the save editor's STATS tab)
   POST /mine/edit {"pid","key","hidden"?,"delScores"?:[ids],"delGames"?:[game],
                 "delUnlocks"?:[{"game","ach"}],"resetStats"?:[game],"delRelics"?:[game],
                 "delRuns"?:[game]}   (resetStats also clears that game's run summaries)
                 -> changes ONLY the caller's own rows (save editor, tools/save-editor.html)
   POST /gift    {"pid","key","to":"ABC","game","gift":{...}}   -> GIFT_SENDERS only: queue a gift for a player
   POST /gift/sent {"pid","key"}  /gift/cancel {"pid","key","id"} -> GIFT_SENDERS only: sent gifts, take one back
   POST /gifts   {"pid","key"}                 -> gifts waiting for the caller
   POST /gifts/claim {"pid","key","ids":[...]} -> the caller's hub added them to its saves
   POST /progress {"pid","key","game","dev","ep","q","e","x","items":{item:cost},"set","setT","best"}
                 -> syncs shop progress (currency, upgrades, charms, rank XP) across the
                    caller's devices and returns the merged state; "peek":1 only reads,
                    "reset":1 (save editor) replaces it all and starts a new epoch
   POST /career  {"pid","key","career":{...}}  -> saves the caller's NOVA career (sent by NOVA.js in Scriptable)
   GET  /career?name=ABC                       -> {name,at,career} for the Home Screen widget; career is null
                 when there is none. Always 200: the widget app rejects a widget whose request gets a 404
   ========================================================= */

// ---------- settings ----------
// Anti-cheat switch. false = off: no points-per-second caps, no 4-hour game
// limit, no posting or unlock rate limits, and achievements are taken as the
// phone reports them. The caps below stay in place: set true to switch it all
// back on. Always on either way: known game ids, 3-letter A-Z initials, whole
// positive scores, and the profile key check (nobody can post as someone else).
const ANTI_CHEAT = false;
// Profile ids that may send gifts (currency, upgrades, shop items) to other
// players from the save editor. Connor's CBS profile (2026-12-07).
const GIFT_SENDERS = ["52tjvcaodtsait0d"];
const GIFT_MAX_COINS = 1000000;  // most currency one gift can carry
const GIFTS_WAITING_MAX = 50;    // unclaimed gifts one player can have
// Sites allowed to use the board from a browser.
const ALLOWED_ORIGINS = ["https://condor400.github.io"];
// Every game the board accepts. A score must be no more than
// maxRate points per second of play plus a head start of grace points.
// shelved: true = the game is offline for now; its scores are kept, but
// "every game" trophies only count the live games. Delete the flag to restore.
const GAMES = {
  "spore-storm": { max: 5000000, maxRate: 520, grace: 21000 },      // upgrades + warp start (2026-12-06)
  "hive-heist":  { max: 5000000, maxRate: 600, grace: 10000 },
  "dusk-defender": { max: 5000000, maxRate: 400, grace: 19000 },    // upgrades + warp start (2026-12-06)
  "prism-pounder": { max: 5000000, maxRate: 280, grace: 50000 },
  "vortex-vanguard": { max: 5000000, maxRate: 650, grace: 60000 },  // upgrades + warp start (2026-12-06)
  "meteor-mayhem": { max: 5000000, maxRate: 900, grace: 90000 },    // upgrades, warp start, raiders + Harrow, bigger iPad field (2026-12-08)
  "nova": { max: 5000000, maxRate: 900, grace: 90000 },               // standalone Nova browser build
  "lantern-lair": { max: 5000000, maxRate: 400, grace: 10000 },
  "turf-thunder": { max: 5000000, maxRate: 800, grace: 20000, shelved: true },
  "burrow-bound": { max: 5000000, maxRate: 200, grace: 5000, shelved: true },
};
// Each game's achievements: id -> [least score, least seconds of play] the
// game it was earned in must show. Must match the ids in each game file.
const ACHIEVEMENTS = {
  "spore-storm": {
    bronze: [10000, 0], silver: [40000, 0], gold: [100000, 0],
    crawler: [100, 5], clean: [300, 20], wave10: [3000, 120], spores: [500, 60], extra: [0, 0],
    seedstorm: [100, 10], frenzy: [60, 2], streak3: [1000, 60], streak5: [2000, 120], wave20: [10000, 600],
    cellar: [0, 0], deeproots: [0, 0],
  },
  "hive-heist": {
    bronze: [10000, 0], silver: [40000, 0], gold: [100000, 0],
    feast: [3000, 20], clean: [2000, 40], mazes: [8000, 180], flower: [1000, 60], level10: [20000, 400],
  },
  "dusk-defender": {
    bronze: [5000, 0], silver: [20000, 0], gold: [60000, 0],
    mother: [2000, 90], comet: [300, 10], clean: [600, 20], twinboss: [500, 40], wave10: [4000, 300],
    moonstrike: [300, 10], skewer: [60, 10], streak3: [2000, 60], streak5: [4000, 120], wave20: [15000, 600],
    foundry: [0, 0], fullfoundry: [0, 0],
  },
  "prism-pounder": {
    bronze: [10000, 0], silver: [30000, 0], gold: [80000, 0],
    clean: [500, 20], triple: [200, 10], capsules: [1000, 60], creep: [500, 20], level8: [5000, 300],
    beambreak: [200, 10], facet: [0, 0], mastercut: [0, 0],
  },
  "meteor-mayhem": {
    bronze: [10000, 0], silver: [40000, 0], gold: [100000, 0],
    needle: [1000, 30], gems: [3000, 60], still: [500, 15], warps: [500, 40], wave10: [8000, 300],
    nova: [200, 10], slide: [300, 5], streak3: [2000, 60], streak5: [4000, 120], wave20: [60000, 600],
    salvage: [0, 0], fullsalvage: [0, 0],
  },
  "nova": {
    bronze: [10000, 0], silver: [40000, 0], gold: [100000, 0],
    needle: [1000, 30], gems: [3000, 60], still: [500, 15], warps: [500, 40], wave10: [8000, 300],
    nova: [200, 10], slide: [300, 5], streak3: [2000, 60], streak5: [4000, 120], wave20: [60000, 600],
    salvage: [0, 0], fullsalvage: [0, 0],
  },
  "vortex-vanguard": {
    bronze: [20000, 0], silver: [80000, 0], gold: [200000, 0],
    rescue: [1000, 30], wingmates: [2000, 60], perfect: [3000, 60], clean: [1000, 20], wave12: [20000, 400],
    fanfare: [1000, 10], chain: [500, 5], streak3: [3000, 60], streak5: [6000, 120], wave20: [40000, 600],
    hangar: [0, 0], acehangar: [0, 0],
  },
  "lantern-lair": {
    bronze: [5000, 0], silver: [20000, 0], gold: [60000, 0],
    matron: [3000, 60], unsinged: [100, 10], outflank: [300, 60], elite: [300, 40], level10: [2000, 120],
    wildfire: [200, 20], hoarder: [1000, 120], streak3: [500, 40], streak5: [1000, 80], room20: [15000, 600],
  },
  "turf-thunder": {
    bronze: [20000, 0], silver: [75000, 0], gold: [200000, 0],
    bomb: [300, 10], breakaway: [500, 10], fourth: [500, 20], clean: [5000, 15], td5: [25000, 120],
  },
  "burrow-bound": {
    bronze: [5000, 0], silver: [20000, 0], gold: [50000, 0],
    carrot: [400, 10], clean: [2000, 40], quick: [400, 4], clover: [150, 5], level6: [10000, 240],
  },
};
const TOP_N = 10;               // entries returned per game
const KEEP_PER_GAME = 300;      // older low scores beyond this are trimmed
const MAX_PER_POST = 5;         // scores accepted in one upload
const RATE_WINDOW_MIN = 10;     // minutes
const RATE_MAX = 30;            // scores one device may post per window
const MAX_PLAY_SECS = 4 * 3600; // longest believable game
const UNLOCKS_PER_DAY = 20;     // achievements one player may earn per day
const NEW_PROFILES_PER_DAY = 5; // profiles one device may make per day
const AVATARS = 16, COLORS = 12;
const MAX_DEVICES = 10;         // devices one profile can be linked on; the oldest unused drops off
// Run stats (balancing): each score may carry a small summary of its run ("st").
// One row per run in "runs" (only the newest RUNS_KEEP per player and game are
// kept) and running totals in "stats", which the stat boards read. The free D1
// plan allows 100,000 row writes and 5 million row reads a day: a run costs a
// handful of writes and the boards read only the small "stats" table.
const RUNS_KEEP = 200;          // run summaries kept per player per game
const RUNS_RETURNED = 1000;     // most run summaries /mine sends back
const STAT_BOARDS = { kills: "SUM", waves: "SUM", multi: "MAX", streak: "MAX" };

// ---------- helpers ----------
let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      game TEXT NOT NULL,
      name TEXT NOT NULL,
      score INTEGER NOT NULL,
      secs INTEGER NOT NULL,
      created INTEGER NOT NULL,
      who TEXT NOT NULL)`),
    db.prepare("CREATE INDEX IF NOT EXISTS scores_board ON scores (game, score DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS scores_who ON scores (who, created)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      avatar INTEGER NOT NULL DEFAULT 0,
      color INTEGER NOT NULL DEFAULT 0,
      keyhash TEXT NOT NULL,
      codehash TEXT NOT NULL UNIQUE,
      created INTEGER NOT NULL,
      who TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS unlocks (
      pid TEXT NOT NULL, game TEXT NOT NULL, ach TEXT NOT NULL,
      created INTEGER NOT NULL, score INTEGER NOT NULL, secs INTEGER NOT NULL,
      PRIMARY KEY (pid, game, ach))`),
    db.prepare("CREATE INDEX IF NOT EXISTS unlocks_day ON unlocks (pid, created)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS stats (
      pid TEXT NOT NULL, game TEXT NOT NULL,
      plays INTEGER NOT NULL, secs INTEGER NOT NULL, best INTEGER NOT NULL, last INTEGER NOT NULL,
      PRIMARY KEY (pid, game))`),
    // one row per extra device linked with the recovery code (the first device's key is players.keyhash)
    db.prepare(`CREATE TABLE IF NOT EXISTS devices (
      pid TEXT NOT NULL, keyhash TEXT NOT NULL PRIMARY KEY,
      created INTEGER NOT NULL, last INTEGER NOT NULL)`),
    db.prepare("CREATE INDEX IF NOT EXISTS devices_pid ON devices (pid, last)"),
    db.prepare("CREATE TABLE IF NOT EXISTS days (pid TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (pid, day))"),
    db.prepare(`CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_pid TEXT NOT NULL, from_pid TEXT NOT NULL, game TEXT NOT NULL,
      data TEXT NOT NULL, created INTEGER NOT NULL, claimed INTEGER)`),
    db.prepare("CREATE INDEX IF NOT EXISTS gifts_to ON gifts (to_pid, claimed)"),
    // synced shop progress: each device's running totals, the shared list of bought items, loadout
    db.prepare(`CREATE TABLE IF NOT EXISTS prog_dev (
      pid TEXT NOT NULL, game TEXT NOT NULL, dev TEXT NOT NULL,
      e INTEGER NOT NULL, x INTEGER NOT NULL, q INTEGER NOT NULL,
      PRIMARY KEY (pid, game, dev))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS prog_item (
      pid TEXT NOT NULL, game TEXT NOT NULL, item TEXT NOT NULL, cost INTEGER NOT NULL,
      PRIMARY KEY (pid, game, item))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS prog_meta (
      pid TEXT NOT NULL, game TEXT NOT NULL, ep INTEGER NOT NULL,
      setj TEXT NOT NULL, sett INTEGER NOT NULL, best INTEGER NOT NULL,
      PRIMARY KEY (pid, game))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pid TEXT NOT NULL, game TEXT NOT NULL, created INTEGER NOT NULL,
      score INTEGER NOT NULL, data TEXT NOT NULL)`),
    db.prepare("CREATE INDEX IF NOT EXISTS runs_pid ON runs (pid, game, created)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS relics (
      pid TEXT NOT NULL, game TEXT NOT NULL, first INTEGER NOT NULL,
      PRIMARY KEY (pid, game))`),
    // one NOVA career per player, replaced each time NOVA.js sends it
    db.prepare("CREATE TABLE IF NOT EXISTS careers (pid TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)"),
  ]);
  // scores made before profiles existed have no pid column: add it once
  try { await db.prepare("ALTER TABLE scores ADD COLUMN pid TEXT").run(); } catch (e) {}
  // hidden = 1: the player's scores are kept but left off the boards and out of relics
  try { await db.prepare("ALTER TABLE players ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0").run(); } catch (e) {}
  // cab = the cabinet look (trim, bezel, backdrop) shared by the player's devices, as JSON with its change time t
  try { await db.prepare("ALTER TABLE players ADD COLUMN cab TEXT").run(); } catch (e) {}
  // run-stat totals for the stat boards
  for (const c of Object.keys(STAT_BOARDS))
    try { await db.prepare(`ALTER TABLE stats ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`).run(); } catch (e) {}
  schemaReady = true;
}

function corsHeaders(req) {
  const origin = req.headers.get("Origin") || "";
  const h = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.includes(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}
function json(req, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders(req) },
  });
}
async function readBody(req) {
  try { const b = JSON.parse(await req.text()); return b && typeof b === "object" ? b : null; } catch (e) { return null; }
}
async function sha(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
// a one-way hash of the caller's IP, so raw addresses are never stored
async function deviceTag(req) {
  const ip = req.headers.get("CF-Connecting-IP") || "unknown";
  return (await sha("retro-arcade:" + ip)).slice(0, 24);
}
function randomText(len, alphabet) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s;
}
// recovery codes skip look-alike characters (0/O, 1/I/L)
const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newCode() {
  const raw = randomText(12, CODE_CHARS);
  return raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8);
}
function cleanCode(c) { return String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
const validName = n => /^[A-Z]{3}$/.test(n);
const clampInt = (v, lo, hi, dflt) => Number.isInteger(v) && v >= lo && v <= hi ? v : dflt;

// the profile a signed request belongs to, or null
async function signedPlayer(env, body) {
  const pid = String(body.pid || ""), key = String(body.key || "");
  if (!/^[a-z0-9]{8,40}$/.test(pid) || key.length < 20 || key.length > 80) return null;
  const p = await env.DB.prepare("SELECT * FROM players WHERE id = ?").bind(pid).first();
  if (!p) return null;
  const h = await sha("key:" + key);
  if (p.keyhash === h) return p;
  const d = await env.DB.prepare("SELECT last FROM devices WHERE keyhash = ? AND pid = ?").bind(h, pid).first();
  if (!d) return null;
  if (Date.now() - d.last > 3600000)                       // note when the device was last used, at most hourly
    await env.DB.prepare("UPDATE devices SET last = ? WHERE keyhash = ?").bind(Date.now(), h).run();
  return p;
}

// ---------- scores ----------
async function getTop(req, env, url) {
  const wanted = (url.searchParams.get("games") || Object.keys(GAMES).join(","))
    .split(",").filter(g => GAMES[g]).slice(0, 20);
  if (!wanted.length) return json(req, 200, { games: {} });
  const stmt = env.DB.prepare(
    `SELECT s.name, s.score, s.created, COALESCE(s.pid, p.id) AS pid, p.avatar, p.color
     FROM scores s LEFT JOIN players p ON p.id = s.pid OR (s.pid IS NULL AND p.name = s.name)
     WHERE s.game = ? AND COALESCE(p.hidden, 0) = 0 ORDER BY s.score DESC, s.created ASC LIMIT ?`);
  const results = await env.DB.batch(wanted.map(g => stmt.bind(g, TOP_N)));
  const games = {};
  wanted.forEach((g, i) => {
    games[g] = (results[i].results || []).map(r => {
      const e = { n: r.name, s: r.score, d: r.created };
      if (r.pid) { e.p = r.pid; e.av = r.avatar || 0; e.c = r.color || 0; }
      return e;
    });
  });
  return json(req, 200, { games });
}

// who holds a game's #1 score right now: a player id, or null
async function recordHolder(env, game) {
  const r = await env.DB.prepare(
    `SELECT COALESCE(s.pid, p.id) AS pid FROM scores s
     LEFT JOIN players p ON p.id = s.pid OR (s.pid IS NULL AND p.name = s.name)
     WHERE s.game = ? AND COALESCE(p.hidden, 0) = 0 ORDER BY s.score DESC, s.created ASC LIMIT 1`).bind(game).first();
  return (r && r.pid) || null;
}

// ---------- run stats ----------
// A run summary from a game, cut down to plain small numbers and short names.
// Every field is optional: games that track less just send less.
const statKey = k => String(k).toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().slice(0, 20);
const statName = n => String(n).toUpperCase().replace(/[^A-Z0-9 .!'+-]/g, "").slice(0, 24);
const statInt = (v, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, hi) : 0; };
function cleanCounts(o, maxKeys) {
  const out = {};
  if (!o || typeof o !== "object" || Array.isArray(o)) return out;
  for (const k of Object.keys(o).slice(0, maxKeys)) { const key = statKey(k), n = statInt(o[k], 1e7); if (key && n) out[key] = (out[key] || 0) + n; }
  return out;
}
function cleanSamples(o) {
  const out = {};
  if (!o || typeof o !== "object" || Array.isArray(o)) return out;
  for (const k of Object.keys(o).slice(0, 8)) { const key = statKey(k); if (key && Array.isArray(o[k])) out[key] = o[k].slice(0, 80).map(v => statInt(v, 1e6)); }
  return out;
}
function cleanRunStats(st) {
  if (!st || typeof st !== "object" || Array.isArray(st)) return null;
  const r = {
    w: statInt(st.w, 10000),            // waves / levels / floors cleared
    r: statInt(st.r, 10000),            // wave reached
    r0: statInt(st.r0, 10000),          // wave the run started on (warp start)
    d: statInt(st.d, 1e6),              // seconds actually played
    k: statInt(st.k, 1e7),              // enemies defeated
    kt: cleanCounts(st.kt, 24),         // ...by enemy type
    mk: statInt(st.mk, 10000),          // best multi-kill
    sk: statInt(st.sk, 1e6),            // best streak (kills without getting hit)
    dc: cleanCounts(st.dc, 16),         // lives lost, by cause
    pu: cleanCounts(st.pu, 24),         // power-ups picked up
    c: statInt(st.c, 1e9),              // currency earned
    wt: Array.isArray(st.wt) ? st.wt.slice(0, 80).map(v => statInt(v, 1e5)) : [],   // seconds spent on each wave
    p: Array.isArray(st.p) ? st.p.slice(0, 40).filter(x => Array.isArray(x)).map(x => [statKey(x[0]), statName(x[1]), statInt(x[2], 10000)]).filter(x => x[0] && x[1]) : [],
    lo: Array.isArray(st.lo) ? st.lo.slice(0, 40).map(statName).filter(Boolean) : [],   // loadout taken in
    x: cleanCounts(st.x, 12),           // the game's own counts (e.g. mushrooms destroyed)
    xs: cleanSamples(st.xs),            // the game's own per-wave-start values (e.g. mushrooms on the field)
  };
  return r;
}
// GET /stattop: the best players per game on one run stat (hidden players left off)
async function getStatTop(req, env, url) {
  const stat = url.searchParams.get("stat") || "";
  if (!STAT_BOARDS[stat]) return json(req, 400, { error: "unknown stat" });
  const wanted = (url.searchParams.get("games") || Object.keys(GAMES).join(","))
    .split(",").filter(g => GAMES[g] || g === "arcade").slice(0, 20);
  const one = env.DB.prepare(
    `SELECT p.id, p.name, p.avatar, p.color, s.${stat} AS v FROM stats s JOIN players p ON p.id = s.pid
     WHERE s.game = ? AND s.${stat} > 0 AND p.hidden = 0 ORDER BY v DESC, s.last ASC LIMIT ?`);
  const all = env.DB.prepare(
    `SELECT p.id, p.name, p.avatar, p.color, ${STAT_BOARDS[stat]}(s.${stat}) AS v FROM stats s JOIN players p ON p.id = s.pid
     WHERE p.hidden = 0 GROUP BY p.id HAVING v > 0 ORDER BY v DESC LIMIT ?`);
  if (!wanted.length) return json(req, 200, { stat, games: {} });
  const results = await env.DB.batch(wanted.map(g => g === "arcade" ? all.bind(TOP_N) : one.bind(g, TOP_N)));
  const games = {};
  wanted.forEach((g, i) => {
    games[g] = (results[i].results || []).map(r => ({ n: r.name, s: r.v, p: r.id, av: r.avatar || 0, c: r.color || 0 }));
  });
  return json(req, 200, { stat, games });
}

async function submit(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const rules = GAMES[body.game];
  if (!rules) return json(req, 400, { error: "unknown game" });
  const name = String(body.name || "");
  if (!validName(name)) return json(req, 400, { error: "name must be 3 letters A-Z" });
  if (!Array.isArray(body.scores) || !body.scores.length) return json(req, 400, { error: "no scores" });

  // initials that belong to a profile can only be used by that profile
  const me = body.pid ? await signedPlayer(env, body) : null;
  if (body.pid && !me) return json(req, 403, { error: "profile key not accepted" });
  if (me && me.name !== name) return json(req, 403, { error: "name does not match profile" });
  if (!me) {
    const owner = await env.DB.prepare("SELECT id FROM players WHERE name = ?").bind(name).first();
    if (owner) return json(req, 403, { error: "those initials belong to a profile" });
  }

  const now = Date.now();
  const good = [];
  for (const e of body.scores.slice(0, MAX_PER_POST)) {
    const s = Number(e && e.s), secs = Number(e && e.secs);
    if (!Number.isSafeInteger(s) || s <= 0) continue;
    if (!Number.isFinite(secs) || secs < 0 || secs > 1e9) continue;   // plain data sanity
    if (ANTI_CHEAT) {
      if (s > rules.max || secs < 1 || secs > MAX_PLAY_SECS) continue;
      if (s > rules.grace + rules.maxRate * secs) continue;    // too many points for the time played
    }
    let t = Number(e.t);
    if (!Number.isFinite(t) || t > now + 60000 || t < now - 60 * 86400000) t = now;
    const z = clampInt(Number(e.z), -900, 900, 0);             // the phone's time zone, in minutes
    const a = Array.isArray(e.a) ? e.a.map(String).slice(0, 12) : [];
    good.push({ s, secs: Math.round(secs), t, z, a, st: cleanRunStats(e.st) });
  }
  if (!good.length) return json(req, 422, { error: "no believable scores", accepted: 0 });

  const who = await deviceTag(req);
  let keep = good;
  if (ANTI_CHEAT) {
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM scores WHERE who = ? AND created > ?")
      .bind(who, now - RATE_WINDOW_MIN * 60000).first();
    const room = RATE_MAX - ((recent && recent.n) || 0);
    if (room <= 0) return json(req, 429, { error: "slow down" });
    keep = good.slice(0, room);
  }

  const ops = [];
  const ins = env.DB.prepare("INSERT INTO scores (game, name, score, secs, created, who, pid) VALUES (?, ?, ?, ?, ?, ?, ?)");
  for (const e of keep) ops.push(ins.bind(body.game, name, e.s, e.secs, now, who, me ? me.id : null));
  ops.push(env.DB.prepare(
    "DELETE FROM scores WHERE game = ? AND id NOT IN (SELECT id FROM scores WHERE game = ? ORDER BY score DESC LIMIT ?)"
  ).bind(body.game, body.game, KEEP_PER_GAME));

  let unlocked = [];
  if (me) {
    const statOp = env.DB.prepare(
      `INSERT INTO stats (pid, game, plays, secs, best, last) VALUES (?, ?, 1, ?, ?, ?)
       ON CONFLICT (pid, game) DO UPDATE SET plays = plays + 1, secs = secs + excluded.secs,
         best = MAX(best, excluded.best), last = excluded.last`);
    const dayOp = env.DB.prepare("INSERT OR IGNORE INTO days (pid, day) VALUES (?, ?)");
    const unlockOp = env.DB.prepare(
      "INSERT OR IGNORE INTO unlocks (pid, game, ach, created, score, secs) VALUES (?, ?, ?, ?, ?, ?)");
    const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM unlocks WHERE pid = ? AND created > ?")
      .bind(me.id, now - 86400000).first();
    let unlockRoom = ANTI_CHEAT ? UNLOCKS_PER_DAY - ((today && today.n) || 0) : Infinity;
    const defs = ACHIEVEMENTS[body.game] || {};
    const runOp = env.DB.prepare("INSERT INTO runs (pid, game, created, score, data) VALUES (?, ?, ?, ?, ?)");
    const runStatOp = env.DB.prepare(
      "UPDATE stats SET kills = kills + ?, waves = waves + ?, multi = MAX(multi, ?), streak = MAX(streak, ?) WHERE pid = ? AND game = ?");
    let ran = false;
    for (const e of keep) {
      ops.push(statOp.bind(me.id, body.game, e.secs, e.s, now));
      if (e.st) {
        ops.push(runOp.bind(me.id, body.game, e.t, e.s, JSON.stringify(e.st)));
        ops.push(runStatOp.bind(e.st.k, e.st.w, e.st.mk, e.st.sk, me.id, body.game));
        ran = true;
      }
      const local = e.t - e.z * 60000;                          // the player's own clock
      ops.push(dayOp.bind(me.id, Math.floor(local / 86400000)));
      const hour = Math.floor(local / 3600000) % 24;
      const wanted = e.a.filter(id => defs[id]);
      // score badges are earned by the score itself, even if the phone missed them
      for (const id of Object.keys(defs)) if (["bronze", "silver", "gold"].includes(id) && e.s >= defs[id][0]) wanted.push(id);
      for (const id of new Set(wanted)) {
        const [minScore, minSecs] = defs[id];
        if (ANTI_CHEAT && (e.s < minScore || e.secs < minSecs)) continue;
        if (unlockRoom <= 0) continue;
        ops.push(unlockOp.bind(me.id, body.game, id, now, e.s, e.secs));
        unlocked.push(id); unlockRoom--;
      }
      if (hour >= 0 && hour < 4) ops.push(unlockOp.bind(me.id, "arcade", "night-owl", now, e.s, e.secs));
    }
    if (ran) ops.push(env.DB.prepare(   // keep only this player's newest RUNS_KEEP runs of this game
      "DELETE FROM runs WHERE pid = ? AND game = ? AND id NOT IN (SELECT id FROM runs WHERE pid = ? AND game = ? ORDER BY created DESC LIMIT ?)"
    ).bind(me.id, body.game, me.id, body.game, RUNS_KEEP));
  }
  await env.DB.batch(ops);

  // a new #1 hands this game's relic to its holder
  let relic = false;
  const holder = await recordHolder(env, body.game);
  if (holder) {
    await env.DB.prepare("INSERT OR IGNORE INTO relics (pid, game, first) VALUES (?, ?, ?)").bind(holder, body.game, now).run();
    relic = !!(me && holder === me.id);
  }
  return json(req, 200, { accepted: keep.length, unlocked, relic });
}

// ---------- profiles ----------
async function newPlayer(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const name = String(body.name || "");
  if (!validName(name)) return json(req, 400, { error: "name must be 3 letters A-Z" });
  const who = await deviceTag(req);
  const now = Date.now();
  const made = await env.DB.prepare("SELECT COUNT(*) AS n FROM players WHERE who = ? AND created > ?")
    .bind(who, now - 86400000).first();
  if (made && made.n >= NEW_PROFILES_PER_DAY) return json(req, 429, { error: "slow down" });
  const taken = await env.DB.prepare("SELECT id FROM players WHERE name = ?").bind(name).first();
  if (taken) return json(req, 409, { error: "taken" });

  const id = randomText(16, "abcdefghijklmnopqrstuvwxyz0123456789".slice(0, 32));
  const key = randomText(40, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_");
  const code = newCode();
  const avatar = clampInt(Number(body.avatar), 0, AVATARS - 1, 0);
  const color = clampInt(Number(body.color), 0, COLORS - 1, 0);
  try {
    await env.DB.prepare(
      "INSERT INTO players (id, name, avatar, color, keyhash, codehash, created, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, name, avatar, color, await sha("key:" + key), await sha("code:" + cleanCode(code)), now, who).run();
  } catch (e) {
    return json(req, 409, { error: "taken" });
  }
  return json(req, 200, { id, key, code, name, avatar, color });
}

async function restore(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const code = cleanCode(body.code);
  if (code.length !== 12) return json(req, 400, { error: "a code has 12 letters and numbers" });
  const p = await env.DB.prepare("SELECT * FROM players WHERE codehash = ?").bind(await sha("code:" + code)).first();
  if (!p) return json(req, 404, { error: "code not found" });
  const key = randomText(40, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_");
  // a new key for this device only: every device already linked keeps working
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO devices (pid, keyhash, created, last) VALUES (?, ?, ?, ?)").bind(p.id, await sha("key:" + key), now, now),
    env.DB.prepare(`DELETE FROM devices WHERE pid = ? AND keyhash NOT IN
      (SELECT keyhash FROM devices WHERE pid = ? ORDER BY last DESC LIMIT ?)`).bind(p.id, p.id, MAX_DEVICES - 1),
  ]);
  return json(req, 200, { id: p.id, key, name: p.name, avatar: p.avatar, color: p.color });
}

function cleanCab(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const out = { t: Math.round(Number(o.t)) };
  if (!Number.isFinite(out.t) || out.t <= 0) return null;
  for (const k of ["trim", "bezel", "back"]) if (typeof o[k] === "string" && /^[a-z0-9-]{1,16}$/.test(o[k])) out[k] = o[k];
  return out;
}
function parseCab(s) { try { return s ? cleanCab(JSON.parse(s)) : null; } catch (e) { return null; } }
async function editProfile(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const name = body.name === undefined ? me.name : String(body.name);
  if (!validName(name)) return json(req, 400, { error: "name must be 3 letters A-Z" });
  if (name !== me.name) {
    const taken = await env.DB.prepare("SELECT id FROM players WHERE name = ?").bind(name).first();
    if (taken) return json(req, 409, { error: "taken" });
  }
  const avatar = clampInt(Number(body.avatar), 0, AVATARS - 1, me.avatar);
  const color = clampInt(Number(body.color), 0, COLORS - 1, me.color);
  const ops = [env.DB.prepare("UPDATE players SET name = ?, avatar = ?, color = ? WHERE id = ?").bind(name, avatar, color, me.id)];
  // the cabinet look: the newest change wins
  const cab = cleanCab(body.cab), old = parseCab(me.cab);
  if (cab && cab.t > ((old && old.t) || 0)) ops.push(env.DB.prepare("UPDATE players SET cab = ? WHERE id = ?").bind(JSON.stringify(cab), me.id));
  // old board entries follow the new initials
  if (name !== me.name) ops.push(env.DB.prepare("UPDATE scores SET name = ? WHERE pid = ?").bind(name, me.id));
  try { await env.DB.batch(ops); } catch (e) { return json(req, 409, { error: "taken" }); }
  return json(req, 200, { id: me.id, name, avatar, color });
}

// ---------- the save editor: a player's own rows only ----------
// A score is the caller's when it carries their profile id, or (made before
// profiles existed) carries no id and their initials: the same rule /top uses
// to show whose score it is. Nothing here can reach another player's rows.
const MINE = "(pid = ? OR (pid IS NULL AND name = ?))";
async function mineReport(env, me, withRuns) {
  const [sc, u, st, r] = await env.DB.batch([
    env.DB.prepare(`SELECT id, game, score, secs, created FROM scores WHERE ${MINE} ORDER BY game, score DESC LIMIT 2000`).bind(me.id, me.name),
    env.DB.prepare("SELECT game, ach, created FROM unlocks WHERE pid = ?").bind(me.id),
    env.DB.prepare("SELECT game, plays, secs, best, last, kills, waves, multi, streak FROM stats WHERE pid = ?").bind(me.id),
    env.DB.prepare("SELECT game, first FROM relics WHERE pid = ?").bind(me.id),
  ]);
  let runs;
  if (withRuns) {
    const rr = await env.DB.prepare("SELECT id, game, created, score, data FROM runs WHERE pid = ? ORDER BY created DESC LIMIT ?")
      .bind(me.id, RUNS_RETURNED).all();
    runs = (rr.results || []).map(x => { let d = {}; try { d = JSON.parse(x.data); } catch (e) {} return { id: x.id, game: x.game, t: x.created, s: x.score, st: d }; });
  }
  const p = await env.DB.prepare("SELECT hidden FROM players WHERE id = ?").bind(me.id).first();
  return { id: me.id, name: me.name, hidden: !!(p && p.hidden), giver: GIFT_SENDERS.includes(me.id),
    scores: sc.results || [], unlocks: u.results || [], stats: st.results || [], relics: r.results || [],
    ...(runs ? { runs } : {}) };
}
async function mine(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  return json(req, 200, await mineReport(env, me, !!body.runs));
}
async function mineEdit(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const list = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
  const gameIds = v => list(v, 50).map(String).filter(g => GAMES[g] || g === "arcade");
  const ops = [], touched = new Set();
  if (typeof body.hidden === "boolean")
    ops.push(env.DB.prepare("UPDATE players SET hidden = ? WHERE id = ?").bind(body.hidden ? 1 : 0, me.id));
  const delScore = env.DB.prepare(`DELETE FROM scores WHERE id = ? AND ${MINE}`);
  const ids = list(body.delScores, 500).map(Number).filter(Number.isSafeInteger);
  if (ids.length) {
    const rows = await env.DB.prepare(`SELECT DISTINCT game FROM scores WHERE ${MINE} AND id IN (${ids.map(() => "?").join(",")})`)
      .bind(me.id, me.name, ...ids).all();
    for (const r of rows.results || []) touched.add(r.game);
  }
  for (const id of ids) ops.push(delScore.bind(id, me.id, me.name));
  for (const g of gameIds(body.delGames)) {
    ops.push(env.DB.prepare(`DELETE FROM scores WHERE game = ? AND ${MINE}`).bind(g, me.id, me.name));
    touched.add(g);
  }
  const delUnlock = env.DB.prepare("DELETE FROM unlocks WHERE pid = ? AND game = ? AND ach = ?");
  for (const u of list(body.delUnlocks, 200))
    if (u && typeof u === "object") ops.push(delUnlock.bind(me.id, String(u.game || ""), String(u.ach || "")));
  for (const g of gameIds(body.resetStats)) {
    ops.push(env.DB.prepare("DELETE FROM stats WHERE pid = ? AND game = ?").bind(me.id, g));
    ops.push(env.DB.prepare("DELETE FROM runs WHERE pid = ? AND game = ?").bind(me.id, g));
  }
  for (const g of gameIds(body.delRuns)) {           // forget run stats only: scores and plays stay
    ops.push(env.DB.prepare("DELETE FROM runs WHERE pid = ? AND game = ?").bind(me.id, g));
    ops.push(env.DB.prepare("UPDATE stats SET kills = 0, waves = 0, multi = 0, streak = 0 WHERE pid = ? AND game = ?").bind(me.id, g));
  }
  for (const g of gameIds(body.delRelics)) ops.push(env.DB.prepare("DELETE FROM relics WHERE pid = ? AND game = ?").bind(me.id, g));
  if (ops.length) await env.DB.batch(ops);
  // hiding or deleting can change who holds a record: the new holder gets that relic
  if (typeof body.hidden === "boolean") for (const g of Object.keys(GAMES)) touched.add(g);
  const now = Date.now();
  for (const g of touched) {
    const holder = await recordHolder(env, g);
    if (holder) await env.DB.prepare("INSERT OR IGNORE INTO relics (pid, game, first) VALUES (?, ?, ?)").bind(holder, g, now).run();
  }
  return json(req, 200, await mineReport(env, me, !!body.runs));
}

// ---------- gifts: GIFT_SENDERS give currency and shop items; the player's hub adds them ----------
// gift = { store: "shop" | "forge", coins, ranks: {trackId: level}, charms: [ids], warp, all: bool }
// Ranks only ever raise a level; the game itself clamps to its own maximums and known ids.
function cleanGift(g) {
  if (!g || typeof g !== "object") return null;
  const id = v => typeof v === "string" && /^[a-z0-9_-]{1,24}$/.test(v);
  const out = { store: g.store === "forge" ? "forge" : "shop" };
  const coins = Number(g.coins);
  if (Number.isSafeInteger(coins) && coins > 0) out.coins = Math.min(coins, GIFT_MAX_COINS);
  if (g.ranks && typeof g.ranks === "object") {
    const r = {};
    for (const k of Object.keys(g.ranks).slice(0, 30)) { const n = Number(g.ranks[k]); if (id(k) && Number.isInteger(n) && n > 0 && n <= 20) r[k] = n; }
    if (Object.keys(r).length) out.ranks = r;
  }
  if (Array.isArray(g.charms)) { const c = g.charms.filter(id).slice(0, 30); if (c.length) out.charms = c; }
  const warp = Number(g.warp);
  if (Number.isInteger(warp) && warp > 0 && warp <= 10) out.warp = warp;
  if (g.all === true) out.all = true;
  return out.coins || out.ranks || out.charms || out.warp ? out : null;
}
async function sender(env, body) {
  const me = await signedPlayer(env, body);
  return me && GIFT_SENDERS.includes(me.id) ? me : null;
}
async function sendGift(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await sender(env, body);
  if (!me) return json(req, 403, { error: "not allowed to send gifts" });
  if (!GAMES[body.game]) return json(req, 400, { error: "unknown game" });
  const to = String(body.to || "");
  if (!validName(to)) return json(req, 400, { error: "initials are 3 letters A-Z" });
  const p = await env.DB.prepare("SELECT id, name FROM players WHERE name = ?").bind(to).first();
  if (!p) return json(req, 404, { error: "no player with those initials" });
  const gift = cleanGift(body.gift);
  if (!gift) return json(req, 400, { error: "empty gift" });
  const waiting = await env.DB.prepare("SELECT COUNT(*) AS n FROM gifts WHERE to_pid = ? AND claimed IS NULL").bind(p.id).first();
  if (waiting && waiting.n >= GIFTS_WAITING_MAX) return json(req, 429, { error: "too many gifts waiting" });
  await env.DB.prepare("INSERT INTO gifts (to_pid, from_pid, game, data, created) VALUES (?, ?, ?, ?, ?)")
    .bind(p.id, me.id, body.game, JSON.stringify(gift), Date.now()).run();
  return json(req, 200, { ok: true, to: p.name });
}
async function sentGifts(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await sender(env, body);
  if (!me) return json(req, 403, { error: "not allowed to send gifts" });
  const r = await env.DB.prepare(`SELECT g.id, g.game, g.data, g.created, g.claimed, p.name AS too FROM gifts g
    LEFT JOIN players p ON p.id = g.to_pid WHERE g.from_pid = ? ORDER BY g.id DESC LIMIT 100`).bind(me.id).all();
  return json(req, 200, { gifts: (r.results || []).map(x => ({ id: x.id, game: x.game, to: x.too || "???", gift: JSON.parse(x.data), created: x.created, claimed: x.claimed })) });
}
async function cancelGift(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await sender(env, body);
  if (!me) return json(req, 403, { error: "not allowed to send gifts" });
  await env.DB.prepare("DELETE FROM gifts WHERE id = ? AND from_pid = ? AND claimed IS NULL").bind(Number(body.id) || 0, me.id).run();
  return sentGifts(new Request(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(body) }), env);
}
async function myGifts(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const r = await env.DB.prepare(`SELECT g.id, g.game, g.data, g.created, p.name AS sender FROM gifts g
    LEFT JOIN players p ON p.id = g.from_pid WHERE g.to_pid = ? AND g.claimed IS NULL ORDER BY g.id LIMIT ?`).bind(me.id, GIFTS_WAITING_MAX).all();
  return json(req, 200, { gifts: (r.results || []).map(x => ({ id: x.id, game: x.game, from: x.sender || "???", gift: JSON.parse(x.data), created: x.created })) });
}
async function claimGifts(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isSafeInteger).slice(0, GIFTS_WAITING_MAX);
  const st = env.DB.prepare("UPDATE gifts SET claimed = ? WHERE id = ? AND to_pid = ? AND claimed IS NULL");
  if (ids.length) await env.DB.batch(ids.map(id => st.bind(Date.now(), id, me.id)));
  return json(req, 200, { ok: true });
}

// ---------- synced shop progress ----------
// Merge rule, so no device's progress is lost and nothing is paid for twice:
// - every device (browser storage) sends its own running totals: e = currency it
//   gained (play, gifts, edits) minus what it spent, plus the price of the items it
//   added; x = rank XP it earned. Only that device writes its row (newest q wins).
// - bought items ("L.<track>.<level>" or "C.<charm>") are one shared list: an item
//   bought on two devices is on the list (and paid for) once.
// - balance = sum of e - sum of item prices; upgrade level = highest level on the list.
// - loadout (equipped charms, slots, warp) = the latest change; best wave = highest.
// - reset (save editor) wipes the game's rows and starts a new epoch (ep); a device on
//   an old epoch gets stale:1 and the new state, then sends only its newest changes.
const PROG_INT = 1e9;
async function progState(env, pid, game) {
  const [m, d, it] = await env.DB.batch([
    env.DB.prepare("SELECT ep, setj, sett, best FROM prog_meta WHERE pid = ? AND game = ?").bind(pid, game),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(e), 0) AS e, COALESCE(SUM(x), 0) AS x FROM prog_dev WHERE pid = ? AND game = ?").bind(pid, game),
    env.DB.prepare("SELECT item, cost FROM prog_item WHERE pid = ? AND game = ?").bind(pid, game),
  ]);
  const meta = (m.results || [])[0] || null, sums = (d.results || [])[0] || { n: 0, e: 0, x: 0 };
  const items = {};
  for (const r of it.results || []) items[r.item] = r.cost;
  let set = {};
  try { set = meta ? JSON.parse(meta.setj) : {}; } catch (e) {}
  return { ep: meta ? meta.ep : 0, devs: sums.n, E: sums.e, X: sums.x, items, set, setT: meta ? meta.sett : 0, best: meta ? meta.best : 0 };
}
async function progress(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const game = String(body.game || "");
  if (!GAMES[game]) return json(req, 400, { error: "unknown game" });
  const dev = String(body.dev || "");
  if (!/^[a-z0-9]{8,24}$/.test(dev)) return json(req, 400, { error: "bad device" });
  if (body.peek) return json(req, 200, { state: await progState(env, me.id, game) });
  const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };
  const e = int(body.e, -PROG_INT, PROG_INT), x = int(body.x, -PROG_INT, PROG_INT), q = int(body.q, 0, 1e15);
  const best = int(body.best, 0, 100000), setT = int(body.setT, 0, 1e15);
  const items = [];
  if (body.items && typeof body.items === "object")
    for (const k of Object.keys(body.items).slice(0, 300))
      if (/^(L\.[a-z0-9_]{1,24}\.\d{1,2}|C\.[a-z0-9_]{1,24})$/.test(k)) items.push([k, int(body.items[k], 0, 1000000)]);
  let setj = "{}";
  if (body.set && typeof body.set === "object" && !Array.isArray(body.set)) { setj = JSON.stringify(body.set); if (setj.length > 1000) setj = "{}"; }
  const meta = await env.DB.prepare("SELECT ep FROM prog_meta WHERE pid = ? AND game = ?").bind(me.id, game).first();
  const ep = meta ? meta.ep : 0;
  const addItem = env.DB.prepare("INSERT OR IGNORE INTO prog_item (pid, game, item, cost) VALUES (?, ?, ?, ?)");
  if (body.reset) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM prog_dev WHERE pid = ? AND game = ?").bind(me.id, game),
      env.DB.prepare("DELETE FROM prog_item WHERE pid = ? AND game = ?").bind(me.id, game),
      env.DB.prepare("INSERT OR REPLACE INTO prog_meta (pid, game, ep, setj, sett, best) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(me.id, game, ep + 1, setj, Date.now(), best),
      env.DB.prepare("INSERT INTO prog_dev (pid, game, dev, e, x, q) VALUES (?, ?, ?, ?, ?, ?)").bind(me.id, game, dev, e, x, q),
      ...items.map(([k, c]) => addItem.bind(me.id, game, k, c)),
    ]);
    return json(req, 200, { state: await progState(env, me.id, game) });
  }
  if (int(body.ep, 0, PROG_INT) !== ep) return json(req, 200, { stale: 1, state: await progState(env, me.id, game) });
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO prog_meta (pid, game, ep, setj, sett, best) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (pid, game) DO UPDATE SET
        setj = CASE WHEN excluded.sett > prog_meta.sett THEN excluded.setj ELSE prog_meta.setj END,
        sett = MAX(excluded.sett, prog_meta.sett), best = MAX(excluded.best, prog_meta.best)`)
      .bind(me.id, game, ep, setj, setT, best),
    env.DB.prepare(`INSERT INTO prog_dev (pid, game, dev, e, x, q) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (pid, game, dev) DO UPDATE SET e = excluded.e, x = excluded.x, q = excluded.q WHERE excluded.q > prog_dev.q`)
      .bind(me.id, game, dev, e, x, q),
    ...items.map(([k, c]) => addItem.bind(me.id, game, k, c)),
  ]);
  return json(req, 200, { state: await progState(env, me.id, game) });
}

// arcade trophies, worked out here from what the board has accepted
function trophies(unlocks, stats, dayCount, relicsHeld) {
  const games = Object.keys(GAMES).filter(g => !GAMES[g].shelved);   // live games only
  const has = (g, a) => unlocks.some(u => u.game === g && u.ach === a);
  const played = games.filter(g => stats.some(s => s.game === g && s.plays > 0)).length;
  const secs = stats.reduce((n, s) => n + s.secs, 0);
  const count = unlocks.filter(u => games.includes(u.game)).length;
  const total = games.reduce((n, g) => n + Object.keys(ACHIEVEMENTS[g] || {}).length, 0);
  const shelf = tier => games.every(g => has(g, tier));
  const t = [];
  if (played >= games.length) t.push("rookie");
  if (dayCount >= 7) t.push("regular");
  if (secs >= 3 * 3600) t.push("marathon");
  if (shelf("bronze")) t.push("bronze-shelf");
  if (shelf("silver")) t.push("silver-shelf");
  if (shelf("gold")) t.push("gold-shelf");
  if (count >= 24) t.push("achiever");
  if (count >= total) t.push("completionist");
  if (relicsHeld > 0) t.push("champion");
  if (has("arcade", "night-owl")) t.push("night-owl");
  return t;
}

async function getPlayer(req, env, url) {
  const id = url.searchParams.get("id"), name = url.searchParams.get("name");
  let p = null;
  if (id) p = await env.DB.prepare("SELECT * FROM players WHERE id = ?").bind(id).first();
  else if (name && validName(name)) p = await env.DB.prepare("SELECT * FROM players WHERE name = ?").bind(name).first();
  if (!p) return json(req, 404, { error: "no such player" });
  const [u, s, d, r, recent] = await env.DB.batch([
    env.DB.prepare("SELECT game, ach, created FROM unlocks WHERE pid = ?").bind(p.id),
    env.DB.prepare("SELECT game, plays, secs, best, last FROM stats WHERE pid = ?").bind(p.id),
    env.DB.prepare("SELECT COUNT(*) AS n FROM days WHERE pid = ?").bind(p.id),
    env.DB.prepare("SELECT game, first FROM relics WHERE pid = ?").bind(p.id),
    env.DB.prepare("SELECT day FROM days WHERE pid = ? ORDER BY day DESC LIMIT 400").bind(p.id),
  ]);
  // the run of consecutive days (on the player's own clock) ending at the last day played;
  // the hub decides whether that run is still alive (last day is today or yesterday)
  const dayList = (recent.results || []).map(x => x.day);
  let streak = 0;
  while (streak < dayList.length && dayList[streak] === dayList[0] - streak) streak++;
  const unlocks = u.results || [], stats = s.results || [];
  const relics = {};
  for (const row of r.results || []) {
    if (!GAMES[row.game]) continue;
    relics[row.game] = (await recordHolder(env, row.game)) === p.id ? "held" : "past";
  }
  const held = Object.values(relics).filter(v => v === "held").length;
  const out = {
    id: p.id, name: p.name, avatar: p.avatar, color: p.color, created: p.created, cab: parseCab(p.cab),
    days: (d.results && d.results[0] && d.results[0].n) || 0,
    streak, streakDay: dayList.length ? dayList[0] : null,
    stats: {}, unlocks: {}, relics,
    trophies: trophies(unlocks, stats, (d.results && d.results[0] && d.results[0].n) || 0, held),
  };
  for (const row of stats) out.stats[row.game] = { plays: row.plays, secs: row.secs, best: row.best, last: row.last };
  for (const row of unlocks) (out.unlocks[row.game] = out.unlocks[row.game] || {})[row.ach] = row.created;
  return json(req, 200, out);
}

// ---------- NOVA career (Home Screen widget) ----------
// Only known fields, small numbers and plain text are kept. Kept apart from scores, stats and trophies.
const careerText = v => String(v || "").toUpperCase().replace(/[^A-Z0-9 .!'+%-]/g, "").trim().slice(0, 40);
function cleanCareer(c) {
  if (!c || typeof c !== "object" || Array.isArray(c) || !c.ship || typeof c.ship !== "object") return null;
  const list = (v, n) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object").slice(0, n);
  const part = v => Math.min(1, Math.max(0, Number(v) || 0));
  return {
    xp: statInt(c.xp, 1e9), rank: statInt(c.rank, 1000) || 1, title: careerText(c.title), into: statInt(c.into, 1e9), need: statInt(c.need, 1e9) || 1,
    best: statInt(c.best, 10000), hi: statInt(c.hi, 1e9), wins: statInt(c.wins, 1e6),
    kills: statInt(c.kills, 1e9), runs: statInt(c.runs, 1e7), secs: statInt(c.secs, 1e9), medals: statInt(c.medals, 1e7),
    ship: {
      name: careerText(c.ship.name), lv: statInt(c.ship.lv, 100) || 1, max: !!c.ship.max, part: part(c.ship.part),
      px: (Array.isArray(c.ship.px) ? c.ship.px : []).filter(p => Array.isArray(p) && /^#[0-9a-f]{6}$/.test(p[2]))
        .slice(0, 400).map(p => [statInt(p[0], 31), statInt(p[1], 31), p[2]]),
    },
    chal: list(c.chal, 3).map(q => ({ text: careerText(q.text), n: statInt(q.n, 1e9), of: statInt(q.of, 1e9) || 1 })),
    fleet: list(c.fleet, 12).map(h => ({ name: careerText(h.name), lv: statInt(h.lv, 100) || 1, own: !!h.own })),
  };
}
async function saveCareer(req, env) {
  const body = await readBody(req);
  if (!body) return json(req, 400, { error: "bad json" });
  const me = await signedPlayer(env, body);
  if (!me) return json(req, 403, { error: "profile key not accepted" });
  const career = cleanCareer(body.career);
  if (!career) return json(req, 400, { error: "no career" });
  const at = Date.now();
  await env.DB.prepare("INSERT INTO careers (pid, at, data) VALUES (?, ?, ?) ON CONFLICT (pid) DO UPDATE SET at = excluded.at, data = excluded.data")
    .bind(me.id, at, JSON.stringify(career)).run();
  return json(req, 200, { ok: true, name: me.name, at });
}
async function getCareer(req, env, url) {
  const name = String(url.searchParams.get("name") || "").trim().toUpperCase();
  const row = validName(name) ? await env.DB.prepare(
    "SELECT p.name, c.at, c.data FROM players p LEFT JOIN careers c ON c.pid = p.id WHERE p.name = ?").bind(name).first() : null;
  return json(req, 200, { name, found: !!row, at: (row && row.at) || null, career: row && row.data ? JSON.parse(row.data) : null });
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
    if (!env.DB) return json(req, 500, { error: "D1 database not bound: add a D1 binding named DB" });
    const url = new URL(req.url);
    try {
      await ensureSchema(env.DB);
      if (req.method === "GET" && url.pathname === "/top") return await getTop(req, env, url);
      if (req.method === "GET" && url.pathname === "/stattop") return await getStatTop(req, env, url);
      if (req.method === "POST" && url.pathname === "/submit") return await submit(req, env);
      if (req.method === "POST" && url.pathname === "/player") return await newPlayer(req, env);
      if (req.method === "POST" && url.pathname === "/restore") return await restore(req, env);
      if (req.method === "POST" && url.pathname === "/profile") return await editProfile(req, env);
      if (req.method === "GET" && url.pathname === "/player") return await getPlayer(req, env, url);
      if (req.method === "POST" && url.pathname === "/mine") return await mine(req, env);
      if (req.method === "POST" && url.pathname === "/mine/edit") return await mineEdit(req, env);
      if (req.method === "POST" && url.pathname === "/gift") return await sendGift(req, env);
      if (req.method === "POST" && url.pathname === "/gift/sent") return await sentGifts(req, env);
      if (req.method === "POST" && url.pathname === "/gift/cancel") return await cancelGift(req, env);
      if (req.method === "POST" && url.pathname === "/gifts") return await myGifts(req, env);
      if (req.method === "POST" && url.pathname === "/gifts/claim") return await claimGifts(req, env);
      if (req.method === "POST" && url.pathname === "/progress") return await progress(req, env);
      if (req.method === "POST" && url.pathname === "/career") return await saveCareer(req, env);
      if (req.method === "GET" && url.pathname === "/career") return await getCareer(req, env, url);
      if (req.method === "GET" && url.pathname === "/") return json(req, 200, { ok: true, games: Object.keys(GAMES), profiles: true });
      return json(req, 404, { error: "not found" });
    } catch (e) {
      return json(req, 500, { error: "server error" });
    }
  },
};
