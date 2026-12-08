// Copies the shared code blocks in shared/ into every file that has them.
// Each game stays one self-contained .html file: the shared code is pasted in
// between two marker lines,
//   // ==== shared/<name>: ... ====
//   // ==== end of shared/<name> ====
// so edit the block once in shared/<name>, then run from the repo root:
//   node tools/sync-shared.js          paste every block into every file
//   node tools/sync-shared.js --check  only report files whose copy differs (exit 1)
// tools/check.js runs the --check part on every pull request.
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const FILES = () => [
  ...fs.readdirSync(path.join(ROOT, "games")).filter(f => f.endsWith(".html")).map(f => "games/" + f),
  "index.html", "tools/save-editor.html",
];
const BEGIN = /^\/\/ ==== shared\/([a-z0-9-]+\.js): .*====$/;
const END = name => `// ==== end of shared/${name} ====`;

// Returns { text, stale: [names], problems: [messages] } for one file.
function syncText(text, rel) {
  const lines = text.split("\n"), out = [], stale = [], problems = [];
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]);
    const m = BEGIN.exec(lines[i]);
    if (!m) continue;
    const name = m[1], src = path.join(ROOT, "shared", name);
    const end = lines.indexOf(END(name), i + 1);
    if (end < 0) { problems.push(`${rel}: shared/${name} has no end marker`); continue; }
    if (!fs.existsSync(src)) { problems.push(`${rel}: shared/${name} does not exist`); continue; }
    const want = fs.readFileSync(src, "utf8").replace(/\n+$/, "").split("\n");
    const have = lines.slice(i + 1, end);
    if (want.join("\n") !== have.join("\n")) stale.push(name);
    out.push(...want, lines[end]);
    i = end;
  }
  return { text: out.join("\n"), stale, problems };
}

function checkShared() {
  const problems = [];
  for (const rel of FILES()) {
    const r = syncText(fs.readFileSync(path.join(ROOT, rel), "utf8"), rel);
    problems.push(...r.problems);
    for (const n of r.stale) problems.push(`${rel}: its copy of shared/${n} differs; edit shared/${n} and run node tools/sync-shared.js`);
  }
  return problems;
}

if (require.main === module) {
  const check = process.argv.includes("--check");
  if (check) {
    const p = checkShared();
    for (const x of p) console.log(" - " + x);
    console.log(p.length ? `${p.length} problem(s)` : "Shared blocks match.");
    process.exit(p.length ? 1 : 0);
  }
  let bad = 0;
  for (const rel of FILES()) {
    const file = path.join(ROOT, rel), text = fs.readFileSync(file, "utf8");
    const r = syncText(text, rel);
    for (const x of r.problems) { console.log(" - " + x); bad++; }
    if (r.text !== text) { fs.writeFileSync(file, r.text); console.log(`updated ${rel}: ${r.stale.join(", ")}`); }
  }
  process.exit(bad ? 1 : 0);
}

module.exports = { checkShared };
