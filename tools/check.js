// Retro Arcade check: run from the repo root with   node tools/check.js
// Needs Node and Playwright with Chromium. GitHub runs it on every pull
// request (.github/workflows/check.yml). It fails (exit code 1) when:
//  - a game, the hub or the save editor logs a JavaScript error while it
//    loads, or while a game is started with Enter and played for a few
//    seconds with the arrow keys and Space held;
//  - a game in games/ is missing its arcade-id/title/blurb meta tags, its
//    link back to the hub, its hub GAMES entry, its hub tile slot or its
//    Worker GAMES entry (score caps);
//  - a game's ACHIEVEMENTS ids differ from its hub `awards` ids or from the
//    Worker's ACHIEVEMENTS ids;
//  - a file's copy of a shared block (shared/*.js) differs from shared/
//    (fix: edit shared/<name>, then run node tools/sync-shared.js).
// Network calls (world board, profile sync) are blocked, so it never touches
// the real leaderboard. Options: --quick (skip play), --only <id>.
const fs = require("fs");
const path = require("path");
const http = require("http");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const PLAY_SECS = 6;
const args = process.argv.slice(2);
const QUICK = args.includes("--quick");
const ONLY = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;

const problems = [];
const fail = (where, msg) => problems.push(`${where}: ${msg}`);
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

// Evaluate a `const NAME = {...};` or `[...]` literal from a source file.
function literal(src, name) {
  const m = src.match(new RegExp(`const ${name} = ([\\[{])`));
  if (!m) return null;
  const open = m[1], close = open === "[" ? "]" : "}";
  let i = m.index + m[0].length - 1, depth = 0, str = null;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (str) { if (c === "\\") j++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === "`") { str = c; continue; }
    if (c === "/" && src[j + 1] === "/") { j = src.indexOf("\n", j); continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return Function(`return (${src.slice(i, j + 1)});`)();
  }
  return null;
}

const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const diff = (a, b) => {
  const miss = b.filter(x => !a.includes(x)), extra = a.filter(x => !b.includes(x));
  return [miss.length ? "missing " + miss.join(", ") : "", extra.length ? "extra " + extra.join(", ") : ""].filter(Boolean).join("; ");
};

// ---------- static checks ----------
const hubSrc = read("index.html");
const workerSrc = read("server/leaderboard-worker.js");
const hubGames = literal(hubSrc, "ALL_GAMES") || [];
const hubSlots = literal(hubSrc, "HUB_SLOTS") || [];
const wGames = literal(workerSrc, "GAMES") || {};
const wAch = literal(workerSrc, "ACHIEVEMENTS") || {};
if (!hubGames.length) fail("index.html", "could not read ALL_GAMES");
if (!Object.keys(wGames).length) fail("server/leaderboard-worker.js", "could not read GAMES");

const gameFiles = fs.readdirSync(path.join(ROOT, "games")).filter(f => f.endsWith(".html"))
  .filter(f => !ONLY || f === ONLY + ".html");
for (const f of gameFiles) {
  const where = "games/" + f, src = read(where), id = f.replace(/\.html$/, "");
  const meta = n => (src.match(new RegExp(`<meta name="arcade-${n}" content="([^"]*)"`)) || [])[1];
  if (meta("id") !== id) fail(where, `arcade-id meta is "${meta("id")}", expected "${id}"`);
  if (!meta("title")) fail(where, "missing arcade-title meta");
  if (!meta("blurb")) fail(where, "missing arcade-blurb meta");
  if (!src.includes("apple-touch-icon")) fail(where, "missing apple-touch-icon");
  if (!src.includes("../index.html")) fail(where, "no link back to the hub (../index.html)");
  const hub = hubGames.find(g => g.id === id);
  if (!hub) fail("index.html", `no ALL_GAMES entry for ${id}`);
  else if (hub.shelved) fail("index.html", `${id} is live in games/ but marked shelved`);
  if (!hubSlots.flat(Infinity).includes(id)) fail("index.html", `${id} has no HUB_SLOTS tile`);
  if (!wGames[id]) fail("server/leaderboard-worker.js", `no GAMES entry (score caps) for ${id}`);
  else if (wGames[id].shelved) fail("server/leaderboard-worker.js", `${id} is live but marked shelved`);
  const ach = literal(src, "ACHIEVEMENTS");
  if (!ach) { fail(where, "could not read ACHIEVEMENTS"); continue; }
  const ids = ach.map(a => a.id);
  if (hub && hub.awards) {
    const h = hub.awards.map(a => a.id);
    if (!sameSet(ids, h)) fail(where, "ACHIEVEMENTS vs hub awards: hub is " + diff(h, ids));
  }
  const w = Object.keys(wAch[id] || {});
  if (!sameSet(ids, w)) fail(where, "ACHIEVEMENTS vs Worker ACHIEVEMENTS: Worker is " + diff(w, ids));
}

// ---------- shared blocks ----------
for (const p of require("./sync-shared.js").checkShared()) problems.push(p);

// ---------- headless runs ----------
// Pages are served over http://localhost, like GitHub Pages serves them.
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const rel = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { rsp.writeHead(404); rsp.end(); return; }
      rsp.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(rsp);
    });
    srv.listen(0, "127.0.0.1", () => res(srv));
  });
}

(async () => {
  const srv = await serve();
  const BASE = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch();
  const pages = [...gameFiles.map(f => "games/" + f)];
  if (!ONLY || ONLY === "nova") pages.push("nova/index.html");
  if (!ONLY) pages.push("index.html", "tools/save-editor.html");
  for (const rel of pages) {
    const isGame = rel.startsWith("games/");
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route(u => u.host !== new URL(BASE).host, r => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e.stack || e).split("\n").slice(0, 3).join(" | ")));
    page.on("console", m => {
      if (m.type() !== "error") return;
      const t = m.text();
      if (/Failed to load resource|net::ERR_|ERR_FAILED|Failed to fetch/i.test(t)) return;   // blocked network
      errors.push("console: " + t);
    });
    await page.goto(BASE + rel);
    await page.waitForTimeout(800);
    let note = "loaded";
    if (isGame && !QUICK) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(400);
      const keys = ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"];
      await page.keyboard.down("Space");
      for (let t = 0; t < PLAY_SECS * 2; t++) {
        const k = keys[t % 4];
        await page.keyboard.down(k); await page.waitForTimeout(250);
        await page.keyboard.up(k); await page.waitForTimeout(250);
      }
      await page.keyboard.up("Space");
      const st = await page.evaluate(() => { try { return state; } catch (e) { return "?"; } });
      note = `played ${PLAY_SECS}s, state now "${st}"`;
      if (st === "title") fail(rel, "Enter did not start a game");
    }
    for (const e of errors) fail(rel, e);
    console.log(`${errors.length ? "FAIL" : "ok  "} ${rel} (${note})`);
    await ctx.close();
  }
  await browser.close();
  srv.close();
  if (problems.length) {
    console.log(`\n${problems.length} problem(s):`);
    for (const p of problems) console.log(" - " + p);
    process.exit(1);
  }
  console.log("\nAll checks passed.");
})().catch(e => { console.error(e); process.exit(1); });
