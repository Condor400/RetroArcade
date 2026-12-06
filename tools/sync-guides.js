// Copies each game's in-game HOW TO PLAY pages (text and character cards, with
// the cards' pixel art) into the hub's GUIDES block, so the hub's HOW TO tab
// shows exactly what the games show. Run from the repo root after changing a
// game's MENU.howTo or its sprites:   node tools/sync-guides.js
// Needs Node and Playwright with Chromium.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const HUB = path.join(ROOT, "index.html");
const KEYS = ".ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&*+-=?@^~";

(async () => {
  const hub = fs.readFileSync(HUB, "utf8");
  const ids = [...hub.matchAll(/^\s+id: "([a-z-]+)",\s*\n\s+title:/gm)].map(m => m[1]);
  const browser = await chromium.launch();
  const out = {};
  for (const id of ids) {
    const file = path.join(ROOT, "games", id + ".html");
    if (!fs.existsSync(file)) continue;
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("file://" + file);
    await page.waitForTimeout(500);
    out[id] = await page.evaluate((KEYS) => {
      const pages = [];
      for (const pg of MENU.howTo || []) {
        if (pg.text) { pages.push({ title: pg.title, text: pg.text.slice() }); continue; }
        if (!pg.cards) continue;
        const cards = pg.cards.map(c => {
          const o = { name: c.name };
          if (c.pts) o.pts = c.pts;
          if (c.boss) o.boss = true;
          if (c.fps) o.fps = c.fps;
          if (c.scale) o.scale = c.scale;
          if (c.col) o.col = typeof c.col === "function" ? c.col() : c.col;
          o.lines = (c.lines || []).slice();
          let a = null;
          try { a = c.art ? c.art() : null; } catch (e) { a = null; }
          if (a) {
            const frames = Array.isArray(a) ? a : [a];
            const colors = {}, keyOf = new Map();
            let w = 0, h = 0;
            frames.forEach(f => { w = Math.max(w, f.width); h = Math.max(h, f.height); });
            o.art = { colors, frames: frames.map(f => {
              const d = f.getContext("2d").getImageData(0, 0, f.width, f.height).data;
              const rows = [];
              for (let y = 0; y < h; y++) {
                let r = "";
                for (let x = 0; x < w; x++) {
                  if (x >= f.width || y >= f.height) { r += "."; continue; }
                  const i = (y * f.width + x) * 4;
                  if (d[i + 3] < 16) { r += "."; continue; }
                  const ch = d[i + 3] > 240 ? [d[i], d[i + 1], d[i + 2]] : [d[i], d[i + 1], d[i + 2], d[i + 3]];   // see-through pixels keep their alpha
                  const hex = "#" + ch.map(v => v.toString(16).padStart(2, "0")).join("");
                  let k = keyOf.get(hex);
                  if (!k) { k = KEYS[keyOf.size + 1]; if (!k) throw new Error("too many colors"); keyOf.set(hex, k); colors[k] = hex; }
                  r += k;
                }
                rows.push(r.replace(/\.+$/, ""));
              }
              return rows;
            }) };
          }
          return o;
        });
        pages.push({ title: pg.title, cards });
      }
      return pages;
    }, KEYS);
    if (errors.length) console.error(id + ": page errors:\n  " + errors.join("\n  "));
    await page.close();
  }
  await browser.close();

  // one compact line per frame, so the block stays readable in an editor
  let js = "const GUIDES = {\n";
  for (const [id, pages] of Object.entries(out)) {
    js += "  " + JSON.stringify(id) + ": [\n";
    for (const pg of pages) {
      if (pg.text) {
        js += "    { title: " + JSON.stringify(pg.title) + ", text: [\n";
        for (const l of pg.text) js += "      " + JSON.stringify(l) + ",\n";
        js += "    ] },\n";
        continue;
      }
      js += "    { title: " + JSON.stringify(pg.title) + ", cards: [\n";
      for (const c of pg.cards) {
        const { art, ...rest } = c;
        js += "      { " + Object.entries(rest).map(([k, v]) => k + ": " + JSON.stringify(v)).join(", ");
        if (art) {
          js += ",\n        art: { colors: " + JSON.stringify(art.colors) + ", frames: [\n";
          for (const f of art.frames) js += "          " + JSON.stringify(f.join("|")) + ",\n";
          js += "        ] } },\n";
        } else js += " },\n";
      }
      js += "    ] },\n";
    }
    js += "  ],\n";
  }
  js += "};";
  const START = "// <guides> (made by tools/sync-guides.js: edit the games, then run it)\n";
  const END = "\n// </guides>";
  const a = hub.indexOf(START), b = hub.indexOf(END);
  if (a < 0 || b < 0) { console.error("No <guides> markers in index.html"); process.exit(1); }
  fs.writeFileSync(HUB, hub.slice(0, a + START.length) + js + hub.slice(b));
  console.log("Updated GUIDES for: " + Object.keys(out).join(", "));
})();
