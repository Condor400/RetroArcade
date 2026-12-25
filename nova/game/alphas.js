"use strict";
/* NOVA: alphas (b65 mini bosses, from the alien rework doc)
   An alpha is an oversized Vetch that leads the sectors in ENEMY_DATA.alphas.schedule,
   with the normal aliens still flying. One flies at a time, or both together deep in a dive (CFG.expedition.dives), and the wave isn't won until they are down.
   An alpha steers clear of a black hole's pull and of pulsar beams, and a beam
   that does catch it only scorches it (pulsarDmg; the Gyre takes nothing). Nothing can pull or pin an alpha.
   b87 (Connor): your abilities hurt an alpha whose entry says abilities: true (the Gyre), by their boss numbers
   (bossDamage, at most bossHits); the others still shrug them off.
   THE GYRE (Connor's saucer): a living disc that dogfights you. It flies like your ship (heading, thrust, top speed,
   turn rate) but faster and with a wider turn, works round behind you, and when it has you lined up its rim cores
   spin up (the red tell), it fires a short aimed burst and boosts past. Then it must swing round: that wide turn is
   your window.
   b70 THE BROOD MATRON: a slow, heavy mother that hangs back. Three egg sacs on its back each hatch a larva swarm
   every few seconds (left alone, swarms grow into Drones). Shots on its body glance off while a sac is left; pop a
   sac and it reels; pop all three and its core opens for a few seconds. Miss the window and the sacs grow back.
   b70 THE SIEGE BEETLE: a domed beetle that always turns its armoured face to you. Hits on the front glance off;
   the sides hurt it and the glowing rear vent hurts it double. It turns slower than you can circle it, and it stops
   turning while it charges and fires its one heavy shot: that is when you swing round behind it.
   b82 (Connor): the mini bosses are the fast hunters, the Gyre and THE STALKER (a cloaked Ravager alpha: it circles you
   as a shimmer your shots pass through, then decloaks, flares red and lunges; after each lunge it hangs dazed and solid,
   and a lunge into a meteor hurts it). The Matron and the Beetle became BIG ELITES (ENEMY_DATA.alphas.bigElites): they
   share the same slot but turn up by chance on waves with no boss or mini boss, a little weaker.
   Each type is an entry in ALPHA_TYPES: spawn, update, hit (a player shot), draw. Tuning: ENEMY_DATA.alphas. */
const ALPHA = ENEMY_DATA.alphas;
let alphaMate = null, alphaQ = [];   // alphaMate: the second mini boss of a paired wave (only while `alpha` is one); alphaQ: kinds still to come
let alpha = null, alphaT = 0, alphaNext = null, bigLast = null;   // alphaNext: the big elite planned for this wave (b82)
const BIG = ALPHA && ALPHA.bigElites;
const alphaList = () => alphaMate ? [alpha, alphaMate] : alpha ? [alpha] : [];
// the mini bosses that lead wave w: none, the scheduled one, or both on a dive that pairs them
function alphaKinds(w) {
  const k = ALPHA && !isBossWave(w) && ALPHA.schedule[starPos(w)];
  return !k || !ALPHA_TYPES[k] ? [] : diveRules(w).pair ? ALPHA.order : [k];
}
// which visit of `kind` wave w is, from the schedule (so a resumed run agrees)
function alphaVisit(kind, w) { let n = 1; for (let k = 1; k < w; k++) if (alphaKinds(k).includes(kind)) n++; return Math.min(n, ALPHA.visitMax); }
// at each new wave: does an alpha lead it? (b82: else, maybe a big elite joins it)
function planAlpha() {
  alpha = alphaMate = null; alphaNext = null; alphaT = 0; alphaQ = [];
  if (state === "title") return;
  alphaQ = alphaKinds(wave).slice();
  if (alphaQ.length) {
    alphaT = rnd(ALPHA.delay[0], ALPHA.delay[1]);
    return;
  }
  if (BIG && wave >= BIG.fromWave && !isBossWave(wave) && Math.random() < Math.min(BIG.max, BIG.chance + BIG.perWave * (wave - BIG.fromWave)) * SEC().elites) {
    const ks = BIG.kinds.length > 1 ? BIG.kinds.filter(k => k !== bigLast) : BIG.kinds;
    alphaNext = bigLast = ks[Math.floor(Math.random() * ks.length)];
    alphaT = rnd(BIG.delay[0], BIG.delay[1]);
  }
}
const isBigElite = kind => !!BIG && BIG.kinds.includes(kind);
const alphaBusy = () => !!alpha || alphaT > 0;
const angTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function spawnAlpha(kind) {
  kind = kind || alphaNext || alphaQ.shift() || ALPHA.order[0];
  // b82: a big elite takes its elite numbers (hp, points, gems, xp) over its alpha entry; its visit goes by the wave
  const elite = isBigElite(kind), D = elite ? Object.assign({}, ALPHA[kind], BIG[kind]) : ALPHA[kind], T = ALPHA_TYPES[kind];
  const visit = elite ? 1 + Math.floor(Math.max(0, wave - BIG.fromWave) / BIG.hpEvery) : alphaVisit(kind, wave), hp = D.hp + D.hpStep * (visit - 1), P = entrySpot();
  const g = { kind, D, x: P.horiz ? P.x - P.dx * 6 : P.x, y: P.y, vx: P.dx * D.enter, vy: P.dy * D.enter, hp, max: hp, t: 0, st: "in", stT: 0,
    flash: 0, pcool: 0, in: !P.horiz, rage: false, touched: false, visit, elite };
  if (alpha) alphaMate = g; else alpha = g;
  T.spawn(g, D);
  if (alphaQ.length) alphaT = EXPED.pairSecs;
  if (!elite) alphaEscort(diveRules(wave).escort);
  codexSee("alpha." + kind); statAlphaStart(kind, hp);
  if (elite) codexSee("bigelite");
  bannerText = elite ? "ELITE " + D.name.replace(/^THE /, "") : D.name; bannerText2 = ""; bannerTimer = 1.2;   // a short call-out, no boss fanfare
  const snd = playSound(D.arrive || "comet");
  if (snd && D.arrive) snd.keep = true;                    // a busy fight can't cut its entrance short
}
// elites that fly in with a mini boss; the wave waits for them too
function alphaEscort(n) {
  for (let k = 0; k < n; k++) {
    const at = raiders.length;
    spawnEnemy(raiderKind());
    raidersLeft += raiders.length - at;
    if (raiders[at] && !raiders[at].elite) makeElite(raiders[at]);
  }
}
const ALPHA_RUNS = ["fire", "ram", "lunge"];   // the states that are an attack run (run stats)
function updateAlpha(dt) {
  if (alphaT > 0 && state === "play" && !clearing) { alphaT -= dt; if (alphaT <= 0 && !alphaMate) spawnAlpha(); }
  for (const a of alphaList()) flyAlpha(a, dt);
}
function flyAlpha(a, dt) {
  a.t += dt; a.stT -= dt;
  if (a.flash > 0) a.flash -= dt;
  if (a.pcool > 0) a.pcool -= dt;
  const st = a.st;
  ALPHA_TYPES[a.kind].update(a, a.D, dt, ship && ship.alive && state === "play");
  if (a.st !== st && ALPHA_RUNS.includes(a.st)) statAlphaAdd(a.kind, "runs");
  if (!alphaList().includes(a)) return;
  if (!a.in && a.x > 0 && a.x < FW && a.y > 0 && a.y < PH) a.in = true;
  if (a.in) { a.x = wrapX(a.x); a.y = wrapY(a.y); }
}
// a push away from the black hole's pull and from pulsar beams; a live beam that catches it scorches it
function alphaAvoid(g, G) {
  let ax = 0, ay = 0;
  for (const v of evRuns()) {
    if (v.won) continue;
    if (v.id === "blackhole") {
      const R = v.R * G.holeAvoid, dx = wdx(g.x - v.x), dy = wdy(g.y - v.y), d = Math.hypot(dx, dy) || 0.01;
      if (d < R) { const k = (1 - d / R) * 2.5; ax += dx / d * k; ay += dy / d * k; }
    } else if (v.id === "pulsar" && (v.ph === "warn" || v.ph === "on")) {
      const W = v.E.beamW / 2;
      for (let k = 0; k < v.stage.beams; k++) {
        const a = v.a + k * Math.PI, bx = Math.cos(a), by = Math.sin(a), q = onRay(v.x, v.y, bx, by, g.x, g.y);
        if (q.t <= 0 || q.t > (v.len[k] || 0) + G.r) continue;
        if (q.d < W + G.r + G.beamAvoid) {               // sidestep away from the beam's line
          const side = Math.sign(bx * wdy(g.y - v.y) - by * wdx(g.x - v.x)) || 1, k2 = (1 - q.d / (W + G.r + G.beamAvoid)) * 2;
          ax += -by * side * k2; ay += bx * side * k2;
        }
        if (v.ph === "on" && G.pulsarDmg > 0 && q.d < W + G.r && g.pcool <= 0) {   // caught: scorched, not destroyed
          g.pcool = G.pulsarCool; spark(g.x, g.y, "#bff4ff", 10, 50); statBy = "event"; alphaDamage(g, G.pulsarDmg, false); statBy = "";
        }
      }
    }
  }
  return [ax, ay];
}
// blends the avoid push into a wanted heading
function alphaSteer(g, G, want) {
  const [ax, ay] = alphaAvoid(g, G);
  if (!ax && !ay) return want;
  const w = Math.min(1, Math.hypot(ax, ay));
  return Math.atan2(Math.sin(want) * (1 - w) + ay, Math.cos(want) * (1 - w) + ax);
}
// one aimed alpha shot (never held back by the aliens' shot limit)
function alphaFire(g, a, spd, big) {
  eshots.push({ x: g.x, y: g.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: RAID.shotLife * ENEMY_DATA.bossShotLife, k: g.kind, big: big || 0 });
  sfx.eshot();
}
// b87: the alpha your abilities can hurt right now (its entry has abilities: true), or null
const alphaAb = () => alphaList().find(g => g.in && g.D.abilities) || null;
// an ability hits it (never charges your buttons)
function abHitAlpha(dmg) { const g = alphaAb(); if (g) alphaDamage(g, dmg, false); }
// a player shot (or orbiter shot) vs the alpha; ability bolts pass by one that shrugs off abilities. true if it was used up.
const alphaShot = (s, W, T, chg) => alphaList().some(g => alphaShotAt(g, s, W, T, chg));
function alphaShotAt(g, s, W, T, chg) {
  if (!g.in || (s.ab && !g.D.abilities)) return false;
  const res = ALPHA_TYPES[g.kind].hit(g, g.D, s);    // 0: missed; "glance": sparked off; a number: that many x damage
  const mine = statBy === "gun" || statBy === "sig";    // run stats: your own rounds that came close, and that hit
  if (mine && !(s.near && s.near.has(g)) && wdist(s.x, s.y, g.x, g.y) < g.D.r + 1 + (s.pad || 0) + STAT_NEAR && !(g.kind === "stalker" && !stalkerSolid(g))) {
    (s.near = s.near || new Set()).add(g); statAlphaAdd(g.kind, "near");
  }
  if (!res) return false;
  if (mine) statAlphaAdd(g.kind, "hits");
  s.life = 0;
  if (s.cap) { if (s.cap.n >= s.cap.max) { explode(s.x, s.y, "#8a8aa0", 2, 20); return true; } s.cap.n++; }   // an ability's spent bolts fizzle, as on a boss
  if (res === "glance") { spark(s.x, s.y, "#ffffff", 4, 40, 0.25); sfx.bump(); return true; }
  if (s.burst) sigBoom(s);
  if (T && T.splash) splashAt(s.x, s.y, T.splash, chg, null, T);
  if (res.sac) { matronSacHit(g, g.D, res.sac, s); return true; }
  alphaDamage(g, ((s.dmg || 1) + gunBonus(W, s.l0 ? s.l0 - s.life : 0, true)) * res, chg);
  return true;
}
function alphaDamage(g, dmg, chg) {
  statDamage(g.kind, Math.min(dmg, g.hp)); g.hp -= dmg; g.flash = 0.1; sfx.raiderHit();
  if (!g.rage && g.hp <= g.max / 2 && g.hp > 0) {         // phase 2
    g.rage = true; explode(g.x, g.y, "#ffffff", 16, 50);
    bannerText = g.D.rageText || ""; bannerText2 = ""; bannerTimer = g.D.rageText ? 1.2 : 0;
  }
  if (g.hp <= 0) killAlpha(g, chg);
}
function killAlpha(g, chg = true) {
  const G = g.D, pts = G.points * g.visit, col = ENEMY_COL[g.kind][0];
  for (let k = 0; k < 3; k++) explode(g.x + rnd(-6, 6), g.y + rnd(-3, 3), k % 2 ? "#ffffff" : col, 22, 65);
  for (let k = 0; k < G.gems; k++) gems.push({ x: wrapX(g.x + rnd(-8, 8)), y: wrapY(g.y + rnd(-4, 4)), vx: rnd(-25, 25), vy: rnd(-25, 25), life: gemLife() + ENEMY_DATA.bossGemLife });
  popup(g.x, g.y - 8, addScore(pts, "alpha")); statKill(g.kind); statAlphaEnd(g.kind, true); statPower(g.kind + " down"); prXP(G.xp);
  if (chg) chargeSlot1(CFG.charge.boss);
  if (!g.touched) medal(g.kind, g.x, g.y);
  const T = ALPHA_TYPES[g.kind];
  if (T.die) T.die(g, G);
  popup(g.x, g.y - 16, G.down); sfx.big();   // b66: a kill callout, not a boss banner
  if (g === alpha) alpha = alphaMate;
  alphaMate = null;
}
// a hit on your ship while an alpha flies spoils its no-hit medal (the Matron's medal goes by its brood instead)
function alphaHurt() { for (const g of alphaList()) if (!ALPHA_TYPES[g.kind].ownMedal) g.touched = true; }
function drawAlpha() { alphaList().forEach(drawOneAlpha); }
function drawOneAlpha(g) {
  const G = g.D, T = ALPHA_TYPES[g.kind], m = G.r * 2 + 4;
  for (const ox of [0, -FW, FW]) for (const oy of [0, -PH, PH]) {
    const x = g.x + ox, y = g.y + oy;
    if (x < -m || x > FW + m || y < -m || y > PH + m) continue;
    T.body(g, G, x, y);
  }
  if (g.tell) drawTell(g.x, g.y, G.r, g.tellK || 0);
  // b66 (Connor: more mini, less boss): no boss hull bar; a small one under it while it is hurt
  if (g.hp < g.max && state !== "title" && !(T.hideBar && T.hideBar(g))) {
    const w = 14, x = Math.round(g.x - w / 2), y = Math.round(g.y + G.r * (G.barY || 0.45) + 4) + TOP;
    ctx.fillStyle = "#333333"; ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = T.barRed && T.barRed(g) ? "#ff3048" : ENEMY_COL[g.kind][0]; ctx.fillRect(x, y, Math.round(w * clamp(g.hp / g.max, 0, 1)), 1);
  }
}
const ALPHA_TYPES = {};

// ======================= THE GYRE =======================
ALPHA_TYPES.gyre = {
  spawn(g, G) { Object.assign(g, { spin: 0, cool: rnd(G.firstRun[0], G.firstRun[1]), n: 0, ft: 0 }); },
  hit: (g, G, s) => wdist(s.x, s.y, g.x, g.y) < G.r + 1 + (s.pad || 0) ? 1 : 0,
  body: (g, G, x, y) => gyreBody(g, G, x, y),
  update(g, G, dt, live) {
    if (g.cool > 0 && g.st === "stalk") g.cool -= dt;
    const rage = g.rage, sp0 = Math.hypot(g.vx, g.vy), head = sp0 > 1 ? Math.atan2(g.vy, g.vx) : 0;
    g.spin += dt * G.spin * (rage ? G.rageSpin : 1) * (g.st === "tell" ? 3 : 1);
    let top = G.top * (rage ? G.rageTop : 1), turn = G.turn, thrust = 1, want = head;
    const dx = live ? wdx(ship.x - g.x) : 0, dy = live ? wdy(ship.y - g.y) : 0, d = Math.hypot(dx, dy), toShip = Math.atan2(dy, dx);
    const shotSpd = RAID.shotSpeed * G.shotSpeed * SEC().shotSpeed;
    g.tell = g.st === "tell" || g.st === "ramTell"; g.tellK = 1 - g.stT / (g.st === "ramTell" ? G.ramTell : G.tell);
    if (g.st === "in") {                                   // flying in: straight onto the field
      want = g.in ? head : Math.atan2(PH / 2 - g.y, FW / 2 - g.x);
      if (g.t > G.enterSecs) g.st = "stalk";
    } else if (!live) {                                    // no ship: it loops lazily
      want = head + 0.8; thrust = 0.6;
    } else if (g.st === "stalk") {                         // work round behind you (where your nose isn't)
      const bx = ship.x - Math.sin(ship.a) * G.behind + ship.vx * G.leadSecs, by = ship.y + Math.cos(ship.a) * G.behind + ship.vy * G.leadSecs;
      want = Math.atan2(wdy(by - g.y), wdx(bx - g.x));     // b81: no silent beeline at closeIn any more
      if (g.cool <= 0 && d < G.ramFrom && !(d < G.range && Math.abs(angTo(head, toShip)) < G.lineUp)) {
        g.st = "ramTell"; g.stT = G.ramTell; tellSound();  // b81: close behind you, it warns, then rams
      } else if (g.cool <= 0 && d < G.range && Math.abs(angTo(head, toShip)) < G.lineUp) {   // lined up: the tell
        g.st = "tell"; g.stT = G.tell; tellSound();
      }
    } else if (g.st === "ramTell") {                       // b81: rim flashes red, it eases off and lines up the ram
      want = toShip; thrust = G.ramTellThrust;
      if (g.stT <= 0) { g.st = "ram"; g.stT = G.ramSecs; }
    } else if (g.st === "ram") {                           // the charge: fast, turning slowly
      want = toShip; top *= G.ramMul; turn *= G.ramTurn;
      if (g.stT <= 0) { g.st = "swing"; g.stT = G.swingSecs; }
    } else if (g.st === "breakOff") {                      // b81: after a ram lands it flies clear of you for a while
      want = Math.atan2(-dy, -dx);
      if (g.stT <= 0) { g.st = "stalk"; g.cool = rnd(G.gap[0], G.gap[1]) * (rage ? G.rageGap : 1); }
    } else if (g.st === "tell") {                          // rim cores spin up: it eases off and lines up the run
      want = bossAim(g, shotSpd, G.lead); thrust = G.tellThrust;
      if (g.stT <= 0) { g.st = "fire"; g.n = G.burst + (rage ? G.rageBurst : 0); g.ft = 0; }
    } else if (g.st === "fire") {                          // a short aimed burst
      want = bossAim(g, shotSpd, G.lead); g.ft -= dt;
      if (g.ft <= 0 && g.n > 0) { g.n--; g.ft = G.burstGap; alphaFire(g, want, shotSpd); }
      if (g.n <= 0) { g.st = "boost"; g.stT = G.boostSecs; }
    } else if (g.st === "boost") {                         // boosts straight past you
      top *= G.boostMul; turn *= G.boostTurn;
      if (Math.random() < dt * 50) particles.push({ x: g.x - Math.cos(head) * 8, y: g.y - Math.sin(head) * 8, vx: -g.vx * 0.3, vy: -g.vy * 0.3, life: 0.3, color: Math.random() < 0.5 ? "#ffffff" : G.col[0] });
      if (g.stT <= 0) { g.st = "swing"; g.stT = G.swingSecs; }
    } else if (g.st === "swing") {                         // the overshoot: a wide turn back round (your window)
      want = toShip; turn *= G.swingTurn;
      if (g.stT <= 0) { g.st = "stalk"; g.cool = rnd(G.gap[0], G.gap[1]) * (rage ? G.rageGap : 1); }
    }
    want = alphaSteer(g, G, want);                         // it keeps clear of gravity wells and pulsar beams (Connor)
    // flight: like your ship, a heading that turns at most turn rad/s and a speed that eases toward top
    const h = head + clamp(angTo(head, want), -turn * dt, turn * dt);
    const sp = sp0 + clamp(top * thrust - sp0, -G.brake * dt, G.accel * dt);
    g.vx = Math.cos(h) * sp; g.vy = Math.sin(h) * sp;
    g.x += g.vx * dt; g.y += g.vy * dt;
    // ramming you hurts (it shrugs it off and bounces clear)
    if (live && g.in && g.t > G.enterSecs && ship.inv <= 0 && !paths && !novaShield() && ship.warping <= 0 && wdist(g.x, g.y, realShip().x, realShip().y) < G.r + shipR() - 1) {   // b83: your real ship, not a Holo Decoy
      const a = Math.atan2(wdy(g.y - ship.y), wdx(g.x - ship.x));
      g.vx = Math.cos(a) * sp; g.vy = Math.sin(a) * sp;
      hurtReal("gyre");
      g.st = "breakOff"; g.stT = G.breakSecs;            // b81: no second ram straight after the respawn
    }
  },
};
// the saucer: a chitin disc seen at a tilt, a ring of glowing cores spinning round its rim, a dome on top
function gyreBody(g, G, x, y) {
  const C = G.col, rx = G.r + 1, ry = Math.round(G.r * 0.45), cy = Math.round(y) + TOP, cx = Math.round(x), hit = g.flash > 0;
  ctx.fillStyle = hit ? "#ffffff" : "#2c2350";                  // the disc
  for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); ctx.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
  ctx.fillStyle = hit ? "#ffffff" : "#cbb8ff";                  // its light rim (dark art vanishes in space)
  for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1); }
  ctx.fillStyle = hit ? "#ffffff" : "#6a54a8";                  // the dome
  ctx.fillRect(cx - 2, cy - ry - 1, 5, 2); ctx.fillRect(cx - 1, cy - ry - 2, 3, 1);
  ctx.fillStyle = hivePulse > 0.3 ? "#ffffff" : C[2]; ctx.fillRect(cx - 1, cy - ry - 1, 3, 1);
  const n = G.cores, tell = g.st === "tell", on = Math.floor(time * 16) % 2;
  for (let k = 0; k < n; k++) {                                 // rim cores, the near half bright
    const a = g.spin + k / n * Math.PI * 2, s = Math.sin(a), px = Math.round(cx + Math.cos(a) * (rx - 1)), py = Math.round(cy + s * (ry - 0.5));
    ctx.globalAlpha = s > 0 ? 1 : 0.45;
    ctx.fillStyle = tell || g.st === "ramTell" ? (on ? "#ffffff" : "#ff3048") : g.rage && on ? "#ffffff" : C[0];
    ctx.fillRect(px, py, s > 0 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
}

// ======================= b70 THE BROOD MATRON =======================
// its sacs sit round its back (sacAng rad either side of straight behind it), sacOut px from its middle
const matronHead = g => g.hd || 0;
function matronSacPos(g, G, k) {
  const a = matronHead(g) + Math.PI + (k - (G.sacs - 1) / 2) * G.sacAng;
  return { x: g.x + Math.cos(a) * G.sacOut, y: g.y + Math.sin(a) * G.sacOut };
}
function matronGrowSacs(g, G) {
  g.sacs = []; for (let k = 0; k < G.sacs; k++) g.sacs.push({ hp: G.sacHp, hatch: rnd(G.firstHatch[0], G.firstHatch[1]) + k * G.hatchStep, flash: 0 });
}
const matronSacsLeft = g => g.sacs.filter(s => s.hp > 0).length;
function matronSacHit(g, G, sac, s) {
  sac.hp -= 1; sac.flash = 0.1; sfx.raiderHit();
  g.stag = Math.max(g.stag || 0, G.staggerSecs || 0);   // b79: every hit makes it falter
  if (sac.hp > 0) return;
  const P = matronSacPos(g, G, g.sacs.indexOf(sac));
  explode(P.x, P.y, ENEMY_COL.flitter[0], 14, 45); explode(P.x, P.y, "#ffffff", 6, 25); sfx.chip();
  popup(P.x, P.y - 6, addScore(G.sacPoints, "alpha"));
  g.stun = G.stunSecs; g.tell = false; g.st = "drift"; g.stT = 0;   // it reels: no move, no spit
  if (!matronSacsLeft(g)) {                          // the last one: its core opens
    g.open = G.openSecs; bannerText = "ITS CORE IS OPEN"; bannerText2 = ""; bannerTimer = 1;
  }
}
ALPHA_TYPES.matron = {
  ownMedal: true,                                    // BROOD BREAKER: none of its brood grew into a Drone
  spawn(g, G) { Object.assign(g, { hd: Math.atan2(g.vy, g.vx), band: rnd(G.band[0], G.band[1]), side: Math.random() < 0.5 ? -1 : 1, nz: rnd(0, 50),
    stun: 0, open: 0, cool: rnd(G.firstSpit[0], G.firstSpit[1]), broods: [] }); matronGrowSacs(g, G); },
  barRed: g => g.open > 0,
  hit(g, G, s) {
    const pad = s.pad || 0;
    for (let k = 0; k < g.sacs.length; k++) {
      const sac = g.sacs[k]; if (sac.hp <= 0) continue;
      const P = matronSacPos(g, G, k);
      if (wdist(s.x, s.y, P.x, P.y) < G.sacR + 1 + (G.sacPad || 0) + pad) return { sac };
    }
    if (wdist(s.x, s.y, g.x, g.y) >= G.r + 1 + pad) return 0;
    g.stag = Math.max(g.stag || 0, G.staggerSecs || 0);   // b79: a hit on its body (even a glance) makes it falter
    return g.open > 0 ? (wdist(s.x, s.y, g.x, g.y) < G.coreR + 1 + pad ? G.coreMul : 1) : "glance";   // shut: its hide turns shots
  },
  body: (g, G, x, y) => matronBody(g, G, x, y),
  update(g, G, dt, live) {
    for (const s of g.sacs) if (s.flash > 0) s.flash -= dt;
    if (g.stun > 0) g.stun -= dt;
    if (g.stag > 0) g.stag -= dt;
    if (g.open > 0) { g.open -= dt; if (g.open <= 0) { matronGrowSacs(g, G); explode(g.x, g.y, ENEMY_COL.flitter[0], 10, 30); sfx.flock(); popup(g.x, g.y - 12, "THE SACS GROW BACK"); } }
    // its brood: a swarm of its own that matured spoils BROOD BREAKER
    g.broods = g.broods.filter(fl => { if (fl.grew) g.touched = true; return flitters.some(f => !f.dead && f.fl === fl); });
    const busy = g.stun > 0 || g.open > 0;
    // hatching: each sac in turn lets a larva swarm go
    if (!busy && g.st !== "in" && state === "play" && !clearing) for (let k = 0; k < g.sacs.length; k++) {
      const sac = g.sacs[k]; if (sac.hp <= 0) continue;
      sac.hatch -= dt * (g.rage ? G.rageHatch : 1);
      if (sac.hatch <= 0) {
        sac.hatch = rnd(G.hatchEvery[0], G.hatchEvery[1]);
        const P = matronSacPos(g, G, k), a = matronHead(g) + Math.PI + rnd(-0.6, 0.6);
        if (flitters.length < G.larvaCap) { g.broods.push(makeSwarm(P.x, P.y, G.hatchN, Math.cos(a) * 18, Math.sin(a) * 18)); sfx.flock(); explode(P.x, P.y, ENEMY_COL.flitter[2], 5, 20); }
      }
    }
    // the spit: tell, then one slow aimed glob
    g.tell = false;
    const shotSpd = RAID.shotSpeed * G.shotSpeed * SEC().shotSpeed, d = live ? wdist(g.x, g.y, ship.x, ship.y) : 999;
    if (live && !busy && g.st !== "in") {
      if (g.st === "tell") {
        g.tell = true; g.tellK = 1 - g.stT / G.tell;
        if (g.stT <= 0) { alphaFire(g, bossAim(g, shotSpd, G.lead), shotSpd, 1); g.st = "drift"; g.cool = rnd(G.gap[0], G.gap[1]) * (g.rage ? G.rageGap : 1); }
      } else if ((g.cool -= dt) <= 0 && d < G.range) { g.st = "tell"; g.stT = G.tell; tellSound(); }
    }
    // movement: heavy and slow, it keeps its distance band and drifts round you
    let want, top = G.top;
    if (g.st === "in") { want = g.in ? Math.atan2(g.vy, g.vx) : Math.atan2(PH / 2 - g.y, FW / 2 - g.x); if (g.t > G.enterSecs) g.st = "drift"; }
    else if (live) {
      const t = g.nz + time * G.wanderRate, nz = Math.sin(t * 0.9) * 0.6 + Math.sin(t * 1.7 + 2) * 0.4;
      const a = Math.atan2(wdy(g.y - ship.y), wdx(g.x - ship.x)) + g.side * G.orbit + nz * G.wander;
      const gx = ship.x + Math.cos(a) * g.band, gy = ship.y + Math.sin(a) * g.band;
      want = Math.atan2(wdy(gy - g.y), wdx(gx - g.x));
      if (d < G.band[0] * 0.7) top *= G.backOff;     // too close: it hurries off
    } else want = Math.atan2(g.vy, g.vx) + 0.5;
    if (busy) top *= g.open > 0 ? G.openSlow : 0.1;  // reeling or open: barely moves
    if (g.st === "tell") top *= 0.4;
    want = alphaSteer(g, G, want);
    const held = g.stun > 0 || g.stag > 0;           // b79: stunned or faltering, it can't turn (its sacs hold still)
    hiveTurn(g, want, held ? 0 : G.turn, top, G.accel, dt);
    g.x += g.vx * dt; g.y += g.vy * dt;
    // it faces where it flies, turning slowly (so its sacs swing round behind it)
    if (!held && Math.hypot(g.vx, g.vy) > 4) g.hd += clamp(angTo(g.hd, Math.atan2(g.vy, g.vx)), -G.faceTurn * dt, G.faceTurn * dt);
  },
  die(g) {                                           // its brood dies with it
    for (const f of flitters) if (!f.dead && g.broods.includes(f.fl)) { f.dead = true; explode(f.x, f.y, ENEMY_COL.flitter[2], 4, 16); }
    flitters = flitters.filter(f => !f.dead);
  },
};
// a swollen chitin body (an oval along its heading), a crest, its core at the front, and its egg sacs on its back
function matronBody(g, G, x, y) {
  const C = G.col, hit = g.flash > 0, h = matronHead(g), c = Math.cos(h), s = Math.sin(h), cx = Math.round(x), cy = Math.round(y) + TOP;
  const rx = G.r + 1, ry = G.r * 0.68, open = g.open > 0, stun = g.stun > 0;
  for (let j = -rx; j <= rx; j++) for (let i = -rx; i <= rx; i++) {   // the body, turned to its heading
    const u = i * c + j * s, v = -i * s + j * c, q = (u / rx) ** 2 + (v / ry) ** 2;
    if (q > 1) continue;
    ctx.fillStyle = hit ? "#ffffff" : q > 0.72 ? "#cbb8ff" : (u < -2 && ((u + v * 2) & 3) === 0) ? "#4a3a7a" : "#2c2350";
    ctx.fillRect(cx + i, cy + j, 1, 1);
  }
  // the core at its front: a slit while shut, wide and flickering while open
  const fx = Math.round(cx + c * (G.r * 0.45)), fy = Math.round(cy + s * (G.r * 0.45)), on = Math.floor(time * 14) % 2;
  if (open) { ctx.fillStyle = on ? "#ffffff" : C[0]; ctx.fillRect(fx - 2, fy - 2, 5, 5); ctx.fillStyle = "#ff3048"; ctx.fillRect(fx - 1, fy - 1, 3, 3); ctx.fillStyle = "#ffffff"; ctx.fillRect(fx, fy, 1, 1); }
  else { ctx.fillStyle = stun ? (on ? "#ffffff" : C[1]) : hivePulse > 0.3 ? "#ffffff" : C[0]; ctx.fillRect(fx - 1, fy, 3, 1); ctx.fillRect(fx, fy - 1, 1, 3); }
  // egg sacs: glowing larva-green bulbs that swell before they hatch
  for (let k = 0; k < g.sacs.length; k++) {
    const sac = g.sacs[k]; if (sac.hp <= 0) continue;
    const P = matronSacPos(g, G, k), px = Math.round(P.x - g.x + x), py = Math.round(P.y - g.y + y) + TOP;
    const swell = sac.hatch < 1.2 && !stun && !open ? 1 : 0, r = G.sacR + swell * (on ? 1 : 0);
    const FC = ENEMY_COL.flitter;
    ctx.fillStyle = sac.flash > 0 ? "#ffffff" : sac.hp < G.sacHp ? FC[1] : FC[0];
    ctx.fillRect(px - r + 1, py - r, r * 2 - 1, r * 2 + 1); ctx.fillRect(px - r, py - r + 1, r * 2 + 1, r * 2 - 1);
    ctx.fillStyle = sac.flash > 0 ? "#ffffff" : FC[2]; ctx.fillRect(px - 1, py - 1, 1, 1);
    if (sac.hp < G.sacHp) { ctx.fillStyle = FC[3]; ctx.fillRect(px, py, 1, 1); ctx.fillRect(px + 1, py - 1, 1, 1); }   // cracked
  }
  // b79: stunned: stars wheel over its head
  if (stun) for (let k = 0; k < 3; k++) {
    const a = time * 5 + k * 2.094, sx = Math.round(cx + Math.cos(a) * (G.r + 2)), sy = Math.round(cy - G.r + Math.sin(a) * 2);
    ctx.fillStyle = (k + Math.floor(time * 8)) % 2 ? "#ffffff" : "#ffe14a";
    ctx.fillRect(sx, sy - 1, 1, 3); ctx.fillRect(sx - 1, sy, 3, 1);
  }
  // while open: a countdown ring round the core
  if (open) pixRing(cx, cy - TOP, G.r + 3, C[0], Math.max(4, Math.round(24 * g.open / G.openSecs)), 1, time * 3);
}

// ======================= b70 THE SIEGE BEETLE =======================
ALPHA_TYPES.beetle = {
  spawn(g, G) { Object.assign(g, { a: Math.atan2(g.vy, g.vx), band: rnd(G.band[0], G.band[1]), side: Math.random() < 0.5 ? -1 : 1, nz: rnd(0, 50),
    cool: rnd(G.firstShot[0], G.firstShot[1]), n: 0, ft: 0, recoil: 0 }); },
  hit(g, G, s) {
    if (wdist(s.x, s.y, g.x, g.y) >= G.r + 1 + (s.pad || 0)) return 0;
    const off = Math.abs(angTo(g.a, Math.atan2(wdy(s.y - g.y), wdx(s.x - g.x))));   // 0: dead ahead, PI: right behind
    return off < G.shellArc ? "glance" : off > Math.PI - G.ventArc ? G.ventMul : 1;
  },
  body: (g, G, x, y) => beetleBody(g, G, x, y),
  update(g, G, dt, live) {
    if (g.recoil > 0) g.recoil -= dt;
    const dx = live ? wdx(ship.x - g.x) : 0, dy = live ? wdy(ship.y - g.y) : 0, d = Math.hypot(dx, dy), toShip = Math.atan2(dy, dx);
    const shotSpd = RAID.shotSpeed * G.shotSpeed * SEC().shotSpeed;
    g.tell = false;
    // its face: turns toward you, slower than you can circle it, and not at all while it charges, fires or recoils
    const locked = g.st === "tell" || g.st === "fire" || g.recoil > 0;
    if (g.st === "in") { g.a = Math.atan2(g.vy, g.vx); if (g.t > G.enterSecs) g.st = "walk"; }
    else if (live && !locked) g.a += clamp(angTo(g.a, toShip), -G.turn * (g.rage ? G.rageTurn : 1) * dt, G.turn * (g.rage ? G.rageTurn : 1) * dt);
    // the heavy shot: tell, then one (two below half hp) slow heavy rounds straight down its face
    if (live && g.st !== "in") {
      if (g.st === "walk") { if ((g.cool -= dt) <= 0 && d < G.range && Math.abs(angTo(g.a, toShip)) < G.aimArc) { g.st = "tell"; g.stT = G.tell; tellSound(); } }
      else if (g.st === "tell") { g.tell = true; g.tellK = 1 - g.stT / G.tell; if (g.stT <= 0) { g.st = "fire"; g.n = G.shots + (g.rage ? G.rageShots : 0); g.ft = 0; } }
      else if (g.st === "fire") {
        g.ft -= dt;
        if (g.ft <= 0 && g.n > 0) {
          g.n--; g.ft = G.shotGap; alphaFire(g, g.a, shotSpd, 2);
          g.vx -= Math.cos(g.a) * G.kick; g.vy -= Math.sin(g.a) * G.kick;   // the kick shoves it back
        }
        if (g.n <= 0) { g.st = "walk"; g.recoil = G.recoilSecs; g.cool = rnd(G.gap[0], G.gap[1]) * (g.rage ? G.rageGap : 1); }
      }
    }
    // movement: a slow walk to its distance band, sidling round you; its face does the turning
    let want = g.a, top = G.top;
    if (g.st === "in") { want = g.in ? Math.atan2(g.vy, g.vx) : Math.atan2(PH / 2 - g.y, FW / 2 - g.x); top = G.enter; }
    else if (live) {
      const t = g.nz + time * G.wanderRate, nz = Math.sin(t * 0.8) * 0.6 + Math.sin(t * 1.9 + 1) * 0.4;
      const a = Math.atan2(wdy(g.y - ship.y), wdx(g.x - ship.x)) + g.side * G.orbit + nz * G.wander;
      want = Math.atan2(wdy(ship.y + Math.sin(a) * g.band - g.y), wdx(ship.x + Math.cos(a) * g.band - g.x));
      if (g.st === "tell" || g.st === "fire") top *= 0.2;   // it plants its feet to fire
    }
    want = alphaSteer(g, G, want);
    hiveTurn(g, want, G.walkTurn, top, G.accel, dt);
    g.x += g.vx * dt; g.y += g.vy * dt;
  },
};
// a domed beetle seen from above: a thick armoured front plate (bright), a dark back with a seam, the glowing rear vent
function beetleBody(g, G, x, y) {
  const C = G.col, hit = g.flash > 0, c = Math.cos(g.a), s = Math.sin(g.a), cx = Math.round(x), cy = Math.round(y) + TOP, R = G.r + 1;
  const on = Math.floor(time * 14) % 2, locked = g.st === "tell" || g.st === "fire" || g.recoil > 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const u = i * c + j * s, v = -i * s + j * c, q = (u / R) ** 2 + (v / (R * 0.82)) ** 2;   // u: along its face, v: across
    if (q > 1) continue;
    let col;
    if (hit) col = "#ffffff";
    else if (u > R * 0.25) col = q > 0.7 ? "#ffffff" : u > R * 0.55 ? C[2] : "#cbb8ff";        // the armoured face: bright plates
    else if (u < -R * 0.6 && Math.abs(v) < 2.2) col = locked && on ? "#ffffff" : C[0];         // the rear vent glows (brighter when it is open to you)
    else if (Math.abs(v) < 0.5) col = "#6a54a8";                                                // the seam down its back
    else col = q > 0.72 ? "#9a86d8" : "#2c2350";
    ctx.fillStyle = col; ctx.fillRect(cx + i, cy + j, 1, 1);
  }
  if (!hit) {                                        // two mandible stubs past its face, and its eye glowing on the beat
    ctx.fillStyle = "#cbb8ff";
    for (const k of [-1, 1]) ctx.fillRect(Math.round(cx + c * (R + 1) - s * k * 2.5), Math.round(cy + s * (R + 1) + c * k * 2.5), 1, 1);
    ctx.fillStyle = g.tell ? (on ? "#ffffff" : "#ff3048") : hivePulse > 0.3 ? "#ffffff" : C[0];
    ctx.fillRect(Math.round(cx + c * R * 0.4), Math.round(cy + s * R * 0.4), 1, 1);
  }
}

// ======================= b82 THE STALKER =======================
// states: in -> stalk (cloaked) -> tell (decloaked, red ring, aiming) -> lunge -> daze -> stalk ...
// g.cloak: 1 fully cloaked .. 0 fully seen (eases at cloakSecs). Cloaked, it is phased: shots pass through, it can't ram.
const stalkerSolid = g => g.st === "tell" || g.st === "lunge" || g.st === "daze" || g.st === "in";
ALPHA_TYPES.stalker = {
  spawn(g, G) { Object.assign(g, { a: Math.atan2(g.vy, g.vx), band: rnd(G.band[0], G.band[1]), side: Math.random() < 0.5 ? -1 : 1, nz: rnd(0, 50),
    cool: rnd(G.firstRun[0], G.firstRun[1]), cloak: 0, left: 0, la: 0 }); },
  hit: (g, G, s) => stalkerSolid(g) && wdist(s.x, s.y, g.x, g.y) < G.r + 1 + (s.pad || 0) ? 1 : 0,
  hideBar: g => g.cloak > 0.5,                       // no hull bar giving it away while it hides
  body: (g, G, x, y) => stalkerBody(g, G, x, y),
  update(g, G, dt, live) {
    const dx = live ? wdx(ship.x - g.x) : 0, dy = live ? wdy(ship.y - g.y) : 0, d = Math.hypot(dx, dy);
    const cloaked = g.st === "stalk";
    g.cloak = clamp(g.cloak + (cloaked ? 1 : -4) * dt / G.cloakSecs, 0, 1);   // it decloaks fast, cloaks slowly
    g.tell = false;
    let want = g.a, top = G.top, turn = G.turn;
    if (g.st === "in") {                                   // flying in, seen, then it fades out
      want = g.in ? Math.atan2(g.vy, g.vx) : Math.atan2(PH / 2 - g.y, FW / 2 - g.x); top = G.enter;
      if (g.t > G.enterSecs) g.st = "stalk";
    } else if (!live) {                                    // no ship: it prowls lazily, hidden
      if (g.st !== "stalk") g.st = "stalk";
      want = Math.atan2(g.vy, g.vx) + 0.6; top *= 0.5;
    } else if (g.st === "stalk") {                         // circling you at its band, cloaked
      if (g.cool > 0) g.cool -= dt;
      const t = g.nz + time * G.wanderRate, nz = Math.sin(t * 0.9) * 0.6 + Math.sin(t * 2.1 + 1) * 0.4;
      const a = Math.atan2(wdy(g.y - ship.y), wdx(g.x - ship.x)) + g.side * G.orbit + nz * G.wander;
      want = Math.atan2(wdy(ship.y + Math.sin(a) * g.band - g.y), wdx(ship.x + Math.cos(a) * g.band - g.x));
      if (g.cool <= 0 && d < G.range) { g.st = "tell"; g.stT = G.tell; g.left = G.rageLunges && g.rage ? G.rageLunges : 1; tellSound(); }
    } else if (g.st === "tell") {                          // decloaked: it brakes and aims (the red ring)
      g.tell = true; g.tellK = 1 - g.stT / (g.left > 0 && g.tellLen ? g.tellLen : G.tell);
      top *= G.tellSlow; want = bossAim(g, G.lunge, G.lead);
      g.la = want;
      if (g.stT <= 0) {                                    // the lunge: straight down the line it aimed, a little past you
        g.st = "lunge"; g.stT = clamp((d + G.overshoot) / G.lunge, G.lungeMin, G.lungeMax);
        g.vx = Math.cos(g.la) * G.lunge; g.vy = Math.sin(g.la) * G.lunge; sfx.bump();
      }
    } else if (g.st === "lunge") {
      g.vx = Math.cos(g.la) * G.lunge; g.vy = Math.sin(g.la) * G.lunge;
      if (Math.random() < dt * 60) particles.push({ x: g.x, y: g.y, vx: -g.vx * 0.15 + rnd(-10, 10), vy: -g.vy * 0.15 + rnd(-10, 10), life: 0.3, color: Math.random() < 0.5 ? "#ffffff" : G.col[0] });
      const i = hitRock(g.x, g.y, G.r - 1);              // lured into a meteor: it smashes the rock and hurts itself
      if (i >= 0) {
        statBy = "lure"; scoreBreak(i, g.vx * 0.3, g.vy * 0.3, "nocharge");
        explode(g.x, g.y, G.col[0], 12, 45); popup(g.x, g.y - 10, "SMASH!");
        stalkerDaze(g, G, G.rockDaze);
        alphaDamage(g, G.rockDmg, false); statBy = "";
        return;
      }
      if (g.stT <= 0) {
        if (--g.left > 0) { g.st = "tell"; g.stT = g.tellLen = G.rageTell; tellSound(); }   // below half hp: again
        else stalkerDaze(g, G, G.dazeSecs);
      }
    } else if (g.st === "daze") {                          // spent: it hangs there, solid and slow (your window)
      top *= G.dazeSlow; turn *= 0.3;
      if (g.stT <= 0) { g.st = "stalk"; g.tellLen = 0; g.cool = rnd(G.gap[0], G.gap[1]) * (g.rage ? G.rageGap : 1); }
    }
    if (g.st !== "lunge") {
      want = alphaSteer(g, G, want);
      hiveTurn(g, want, turn, top, G.accel, dt);
      if (Math.hypot(g.vx, g.vy) > 4) g.a = Math.atan2(g.vy, g.vx);
      if (g.st === "tell") g.a = g.la;                     // its mandibles point down the line it will take
    } else g.a = g.la;
    g.x += g.vx * dt; g.y += g.vy * dt;
    // its ram: only while it is solid (tell, lunge); hitting you ends the lunge and it breaks off, dazed
    if (live && g.in && (g.st === "lunge" || g.st === "tell") && ship.inv <= 0 && !paths && !novaShield() && ship.warping <= 0 && wdist(g.x, g.y, realShip().x, realShip().y) < G.r + shipR() - 1) {   // b83: your real ship, not a Holo Decoy
      stalkerDaze(g, G, G.dazeSecs);
      const a = Math.atan2(wdy(g.y - ship.y), wdx(g.x - ship.x));
      g.vx = Math.cos(a) * 60; g.vy = Math.sin(a) * 60;
      hurtReal("stalker");
    }
  },
};
function stalkerDaze(g, G, secs) {
  g.st = "daze"; g.stT = secs; g.left = 0; g.tell = false;
  const sp = Math.hypot(g.vx, g.vy), k = sp > 40 ? 40 / sp : 1; g.vx *= k; g.vy *= k;
}
// a hooked Ravager grown long: a pointed chitin body along its heading, two hooked mandibles ahead, an amber-red core.
// Cloaked: only a faint shimmer of its rim. Dazed: stars wheel over it.
function stalkerBody(g, G, x, y) {
  const C = G.col, hit = g.flash > 0, c = Math.cos(g.a), s = Math.sin(g.a), cx = Math.round(x), cy = Math.round(y) + TOP, R = G.r + 1;
  const seen = 1 - g.cloak, on = Math.floor(time * 14) % 2;
  if (seen < 0.05) {                                 // fully cloaked: a few rim pixels shimmer where it is
    ctx.fillStyle = "#cbb8ff";
    for (let k = 0; k < 4; k++) {
      const a = time * 3 + k * 1.57 + g.nz, f = Math.sin(time * 9 + k * 1.7);
      if (f < 0) continue;
      ctx.globalAlpha = 0.35 + 0.45 * f;
      ctx.fillRect(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R * 0.6), 1, 1);
    }
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = 0.15 + 0.85 * seen;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const u = i * c + j * s, v = -i * s + j * c;     // u: along its heading, v: across
    const half = (R * 0.55) * (1 - Math.max(0, u) / (R + 0.5)) * (u < -R * 0.6 ? (R + u) / (R * 0.4) : 1);   // a dart: wide at the shoulders, pointed at the nose
    if (Math.abs(v) > half + 0.2 || u > R || u < -R) continue;
    ctx.fillStyle = hit ? "#ffffff" : Math.abs(v) > half - 0.9 ? "#cbb8ff" : (Math.abs(v) < 0.6 && u < -1) ? "#6a54a8" : "#2c2350";
    ctx.fillRect(cx + i, cy + j, 1, 1);
  }
  if (!hit) {
    ctx.fillStyle = "#cbb8ff";                       // two hooked mandibles past its nose
    for (const k of [-1, 1]) {
      ctx.fillRect(Math.round(cx + c * (R - 1) - s * k * 2.5), Math.round(cy + s * (R - 1) + c * k * 2.5), 1, 1);
      ctx.fillRect(Math.round(cx + c * (R + 1) - s * k * 1.5), Math.round(cy + s * (R + 1) + c * k * 1.5), 1, 1);
    }
    ctx.fillStyle = g.tell ? (on ? "#ffffff" : "#ff3048") : g.st === "lunge" ? "#ffffff" : hivePulse > 0.3 ? C[2] : C[0];   // its core
    const fx = Math.round(cx + c * 1.5), fy = Math.round(cy + s * 1.5);
    ctx.fillRect(fx - 1, fy, 2, 1); ctx.fillRect(fx, fy - 1, 1, 2);
  }
  ctx.globalAlpha = 1;
  if (g.st === "daze") for (let k = 0; k < 3; k++) {   // dazed: stars wheel over it
    const a = time * 5 + k * 2.094, sx = Math.round(cx + Math.cos(a) * (G.r + 2)), sy = Math.round(cy - G.r + Math.sin(a) * 2);
    ctx.fillStyle = (k + Math.floor(time * 8)) % 2 ? "#ffffff" : "#ffe14a";
    ctx.fillRect(sx, sy - 1, 1, 3); ctx.fillRect(sx - 1, sy, 3, 1);
  }
}
