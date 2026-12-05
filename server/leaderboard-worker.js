/* =========================================================
   RETRO ARCADE LEADERBOARD — a Cloudflare Worker
   Stores the shared high-score boards for the arcade hub.
   Paste this whole file into the Worker's code editor in the
   Cloudflare dashboard, and bind a D1 database named DB.
   The table is created automatically on the first request.

   GET  /top?games=spore-storm,hive-heist,dusk-defender   -> top scores per game
   POST /submit  {"game","name","scores":[{"s","secs"}]}
   ========================================================= */

// ---------- settings ----------
// Sites allowed to use the board from a browser.
const ALLOWED_ORIGINS = ["https://condor400.github.io"];
// Every game the board accepts. A score must be no more than
// maxRate points per second of play plus a head start of grace points.
const GAMES = {
  "spore-storm": { max: 5000000, maxRate: 400, grace: 5000 },
  "hive-heist":  { max: 5000000, maxRate: 600, grace: 10000 },
  "dusk-defender": { max: 5000000, maxRate: 300, grace: 5000 },
  "prism-pounder": { max: 5000000, maxRate: 200, grace: 10000 },
  "vortex-vanguard": { max: 5000000, maxRate: 500, grace: 15000 },
  "meteor-mayhem": { max: 5000000, maxRate: 300, grace: 5000 },
};
const TOP_N = 10;               // entries returned per game
const KEEP_PER_GAME = 300;      // older low scores beyond this are trimmed
const MAX_PER_POST = 5;         // scores accepted in one upload
const RATE_WINDOW_MIN = 10;     // minutes
const RATE_MAX = 30;            // scores one device may post per window
const MAX_PLAY_SECS = 4 * 3600; // longest believable game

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
  ]);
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

// a one-way hash of the caller's IP, so raw addresses are never stored
async function deviceTag(req) {
  const ip = req.headers.get("CF-Connecting-IP") || "unknown";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("retro-arcade:" + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---------- routes ----------
async function getTop(req, env, url) {
  const wanted = (url.searchParams.get("games") || Object.keys(GAMES).join(","))
    .split(",").filter(g => GAMES[g]).slice(0, 20);
  if (!wanted.length) return json(req, 200, { games: {} });
  const stmt = env.DB.prepare("SELECT name, score, created FROM scores WHERE game = ? ORDER BY score DESC, created ASC LIMIT ?");
  const results = await env.DB.batch(wanted.map(g => stmt.bind(g, TOP_N)));
  const games = {};
  wanted.forEach((g, i) => {
    games[g] = (results[i].results || []).map(r => ({ n: r.name, s: r.score, d: r.created }));
  });
  return json(req, 200, { games });
}

async function submit(req, env) {
  let body;
  try { body = JSON.parse(await req.text()); } catch (e) { return json(req, 400, { error: "bad json" }); }
  const rules = GAMES[body && body.game];
  if (!rules) return json(req, 400, { error: "unknown game" });
  const name = String(body.name || "");
  if (!/^[A-Z]{3}$/.test(name)) return json(req, 400, { error: "name must be 3 letters A-Z" });
  if (!Array.isArray(body.scores) || !body.scores.length) return json(req, 400, { error: "no scores" });

  const good = [];
  for (const e of body.scores.slice(0, MAX_PER_POST)) {
    const s = Number(e && e.s), secs = Number(e && e.secs);
    if (!Number.isInteger(s) || s <= 0 || s > rules.max) continue;
    if (!Number.isFinite(secs) || secs < 1 || secs > MAX_PLAY_SECS) continue;
    if (s > rules.grace + rules.maxRate * secs) continue;      // too many points for the time played
    good.push({ s, secs: Math.round(secs) });
  }
  if (!good.length) return json(req, 422, { error: "no believable scores", accepted: 0 });

  const who = await deviceTag(req);
  const now = Date.now();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM scores WHERE who = ? AND created > ?")
    .bind(who, now - RATE_WINDOW_MIN * 60000).first();
  const room = RATE_MAX - ((recent && recent.n) || 0);
  if (room <= 0) return json(req, 429, { error: "slow down" });

  const ins = env.DB.prepare("INSERT INTO scores (game, name, score, secs, created, who) VALUES (?, ?, ?, ?, ?, ?)");
  const ops = good.slice(0, room).map(e => ins.bind(body.game, name, e.s, e.secs, now, who));
  ops.push(env.DB.prepare(
    "DELETE FROM scores WHERE game = ? AND id NOT IN (SELECT id FROM scores WHERE game = ? ORDER BY score DESC LIMIT ?)"
  ).bind(body.game, body.game, KEEP_PER_GAME));
  await env.DB.batch(ops);
  return json(req, 200, { accepted: ops.length - 1 });
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(req) });
    if (!env.DB) return json(req, 500, { error: "D1 database not bound: add a D1 binding named DB" });
    const url = new URL(req.url);
    try {
      await ensureSchema(env.DB);
      if (req.method === "GET" && url.pathname === "/top") return await getTop(req, env, url);
      if (req.method === "POST" && url.pathname === "/submit") return await submit(req, env);
      if (req.method === "GET" && url.pathname === "/") return json(req, 200, { ok: true, games: Object.keys(GAMES) });
      return json(req, 404, { error: "not found" });
    } catch (e) {
      return json(req, 500, { error: "server error" });
    }
  },
};