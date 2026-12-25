"use strict";
/* NOVA: player
   Game state and the player's ship. */

// ---------- game state ----------
let state = "title", paused = false, time = 0;
let score = 0, lives = START_LIVES, wave = 1, nextLife = EXTRA_LIFE_EVERY;
let scores = loadScores(), hi = scores[0] || 0, isBest = false;
let ship = null, rocks = [], shots = [], eshots = [], raiders = [], mines = [], comets = [], boss = null, gems = [];
let particles = [], popups = [];
let fireTimer = 0, warpTimer = 0, enemyTimer = 0, bossT = 0, cometTimer = 0, guardUp = false, guardSrc = "ship";   // guardSrc: where the shield came from (ship/plate/orbiter), for run stats
let raidersLeft = 0, rockTimer = 0;
let clearing = false, clearTimer = 0, bannerText = "", bannerText2 = "", bannerTimer = 0, curText = "";
let dieTimer = 0, goTimer = 0, respawnWait = 0;
let beatTimer = 0, beatFlip = false, thrustSnd = 0;
let warpRequest = false;                       // the WARP ability (its config entry) was used: jump at the next update
let stars = [];
// abilities, clean-wave streak, orbiters and Flitters
let cleanRun = 0, waveLost = false, lastUsed = false, ironUsed = false;
let ironTimer = 0, lastLightTimer = 0, gemOrbCount = 0;                  // gems collected toward restoring a lost orbiter
let slotCharges = [CFG.charge.start, CFG.charge.start], slotKills = [0, 0], nova = null, novaId = 0, seekers = [];
let lance = null;
let orbiters = [], flitters = [], flitQ = 0, flitTimer = 0;
let breakTimes = [], gemsGot = 0;

const pal = () => areaPal();                   // the sector's area picks the colors (game/paths.js)
// derived values (the stats themselves come from S(), see "SHIP STATS")
const fireGap = () => S().fireGap;
const shotMax = () => S().shots;
const s1Max = () => S().charges;
const slotCharged = () => true;                // every active weapon/ability charges through combat
const weaponPower = () => S().abilityPower;
const s1Need = () => S().chargeNeed;
const gemChance = () => S().gemChance;
const gemPoints = () => S().gemPoints;
const gemLife = () => S().gemLife;
const shipR = () => S().hitRadius;
const shipSpeed = () => ship && ship.alive ? Math.hypot(ship.vx, ship.vy) : 0;
// speed bonus: [fraction of top speed, points multiplier] (CFG.speedBonus)
const speedMul = () => { const v = shipSpeed() / S().topSpeed, b = CFG.speedBonus.find(([min]) => v >= min); return b ? b[1] : 1; };
// the WARP ability's cooldown. b19: the charge stats shorten it in step (chargeNeed vs its base),
// so Nova Reactor, Resonance Array and mastery help a Warp button as much as a charge button
const warpGap = () => (ABILITIES.find(a => a.type === "warp") || { cooldown: 15 }).cooldown * S().chargeNeed / CFG.stats.chargeNeed.base;
const runScore = () => Math.max(0, score - prRun.bonus);   // raiders sharpen with this run's points, not the warp bonus
const gunWeapon = () => WEAPONS[hullNow().weapon] || WEAPONS.blaster;
const canAct = () => state === "play" && ship && ship.alive && ship.warping <= 0 && !paused && !clearing && !prChoice && !paths && !slide;

function makeStars() {
  stars = [];
  for (let i = 0, n = Math.round(60 * FW * PH / 240 / 248); i < n; i++) stars.push({ x: (Math.random() * FW) | 0, y: (Math.random() * PH) | 0, tw: Math.random() * 6, b: Math.random() < 0.2 });
}

// ---------- ship ----------
// does the ship's own shield start up here? (every wave and every respawn, unless the sector is NO SHIELD)
const shipShieldReady = () => S().shield > 0 && !SEC().noShield;
function newShip() {
  return { x: FW / 2, y: PH / 2, vx: 0, vy: 0, a: 0, thrust: 0, inv: INVULN_TIME, warping: 0, alive: true,
    fuel: S().fuel, fuelWait: 0, dry: false };                // every new ship starts with a full tank
}
// ---------- fuel (CFG.fuel) ----------
// Throttle above cruise burns the tank; at or below cruise it refills (fastest when
// coasting). Run it dry and the throttle is held at cruise until the tank is back to
// `restart` full, so you can always steer and limp along, just not at full burn.
const FUEL = CFG.fuel;
// Braking is cheap: thrust against your drift burns only (1 - brakeSave) as much,
// scaled by how squarely the nose points against it, so a flip-and-burn stop
// doesn't drain the tank. Once the drift turns around the burn is full price.
function brakeCost(s) {
  const sp = Math.hypot(s.vx, s.vy);
  if (sp < FUEL.brakeMinSpeed) return 1;
  const opp = -(Math.sin(s.a) * s.vx - Math.cos(s.a) * s.vy) / sp;   // 1 = nose straight against the drift
  return opp > 0 ? 1 - FUEL.brakeSave * opp : 1;
}
function fuelThrottle(s, want, dt, st) {
  const cap = st.fuel;
  if (!(s.fuel >= 0)) s.fuel = cap;
  if (s.fuel > cap) s.fuel = cap;                       // the tank shrank (it never does today, but stats can)
  const thr = s.dry ? Math.min(want, FUEL.cruise) : want;
  if (thr > FUEL.cruise) {                              // burning
    const use = Math.min(s.fuel, thr * brakeCost(s) * dt);
    s.fuel -= use; s.fuelWait = FUEL.delay;
    statFuel(use, 0, s.fuel <= 0);
    if (s.fuel <= 0) { s.fuel = 0; s.dry = true; beep(180, 0.09); }
  } else {                                              // cruising or coasting: refill
    if (s.fuelWait > 0) s.fuelWait -= dt;
    else s.fuel = Math.min(cap, s.fuel + st.fuelRegen * (thr > 0 ? FUEL.trickle : 1) * dt);
    if (s.dry) { statFuel(0, dt, false); if (s.fuel >= cap * FUEL.restart) s.dry = false; }
  }
  return thr;
}
const fuelFrac = () => ship && ship.alive ? clamp(ship.fuel / S().fuel, 0, 1) : 1;
// ---------- ship physics (b57, CFG.physics; see the notes there) ----------
const PHYS = CFG.physics;
const shipMass = () => { const h = hullNow(); return h.mass || PHYS.mass[h.hull] || 1; };
// the engine power that just holds topSpeed against (thrusting) drag: P = D(top) x top
const shipPower = st => { const k = st.drag / CFG.stats.drag.base, v = st.topSpeed; return (PHYS.dragLin + PHYS.dragQuad * v) * k * v * v; };
// One step on relativistic momentum p = γmv: drag along the drift, engine force along the nose
// (at most power / speed while it pushes along the drift), then back to velocity v = p / sqrt(m² + p²/c²),
// which can never reach c. Other code (black hole, wormholes, knockback) still just sets vx/vy.
function physicsMove(s, st, thrust, dt) {
  const c = PHYS.c, m = shipMass(), vmax = c * 0.995;
  let sp = Math.hypot(s.vx, s.vy);
  if (sp > vmax) { s.vx *= vmax / sp; s.vy *= vmax / sp; sp = vmax; }
  const g = 1 / Math.sqrt(1 - sp * sp / (c * c));
  let px = g * m * s.vx, py = g * m * s.vy;
  if (sp > 0) {
    const k = st.drag / CFG.stats.drag.base * (thrust > 0 ? 1 : 1 + st.coastBrake)     // coastBrake: coast to a stop sooner
      * (s.over > 0 && sp > st.topSpeed ? s.overDrag : 1);                              // b55: a slingshot's boost carries
    const dp = Math.min(g * m * sp, (PHYS.dragLin + PHYS.dragQuad * sp) * k * sp * dt);   // a force, same on any mass; never drags you backwards
    px -= s.vx / sp * dp; py -= s.vy / sp * dp;
  }
  if (thrust > 0) {
    const hx = Math.sin(s.a), hy = -Math.cos(s.a), along = s.vx * hx + s.vy * hy;
    let F = st.thrust * thrust;
    if (along > 0) F = Math.min(F, shipPower(st) / along);    // P = F·v: only pushing along the drift costs power
    px += hx * F * dt; py += hy * F * dt;
  }
  const n = Math.sqrt(m * m + (px * px + py * py) / (c * c));
  s.vx = px / n; s.vy = py / n;
}
function steer(dt) {
  const s = ship;
  let thrust = 0;
  const st = S(), stick = touchStick();       // the thumb stick (shared/touch.js), in logical px
  if (stick) {
    const { dx, dy, len } = stick;
    if (len > STICK_DEAD) {
      // turn toward the drag direction, quickly but not instantly
      const want = Math.atan2(dx, -dy);
      let diff = want - s.a;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const step = st.turnRate * CTL.stickTurnRatio * dt * (drive ? drive.A.turnMul || 1 : 1);   // b29b: Comet Drive turns slower
      s.a += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
      if (len > STICK_THRUST && Math.abs(diff) < CTL.thrustAngle)
        thrust = Math.max(thrust, clamp((len - STICK_THRUST) / (STICK_FULL - STICK_THRUST), CTL.minThrust, 1));
    }
  }
  s.a = Math.atan2(Math.sin(s.a), Math.cos(s.a));
  if (drive) {                                 // COMET DRIVE (b29): nose-first at its own speed, no cap, no drag, no fuel
    const A = drive.A, left = A.secs - drive.t, ease = A.exitSecs > 0 ? clamp(left / A.exitSecs, 0, 1) : 1;
    const v = st.topSpeed + (A.speed - st.topSpeed) * ease;   // b29b: the last exitSecs slow to top speed, no jolt at the end
    s.vx = Math.sin(s.a) * v; s.vy = -Math.cos(s.a) * v; s.thrust = 0;
    s.x = wrapX(s.x + s.vx * dt); s.y = wrapY(s.y + s.vy * dt);
    return;
  }
  thrust = fuelThrottle(s, thrust, dt, st);    // the fuel tank may hold the throttle back
  s.thrust = thrust;
  if (thrust > 0) achStat.thrust = 1;
  if (PHYS.on) physicsMove(s, st, thrust, dt);   // b57: mass, engine power and c (CFG.physics)
  if (PHYS.on && s.over > 0) {                 // b63: a slingshot never carries you past top speed + its allowance
    const sp = Math.hypot(s.vx, s.vy), cap = st.topSpeed + s.over;
    if (sp > cap) { s.vx *= cap / sp; s.vy *= cap / sp; }
  }
  if (thrust > 0) {
    if (!PHYS.on) {
      s.vx += Math.sin(s.a) * st.thrust * thrust * dt;
      s.vy -= Math.cos(s.a) * st.thrust * thrust * dt;
    }
    thrustSnd -= dt;
    if (thrustSnd <= 0) { thrustSnd = 0.07; shipSfx("thrust", null, 1, thrust); }
    exhaustEmbers(s, thrust, dt);              // b77: sparks off the engines (game/draw.js)
  }
  if (!PHYS.on) {                              // the old model: hard cap at top speed, flat drag
    const sp = Math.hypot(s.vx, s.vy);
    const top = st.topSpeed + (s.over || 0);    // b55: s.over = speed a black hole's slingshot lets you carry past top speed
    if (sp > top) { s.vx *= top / sp; s.vy *= top / sp; }
    const fast = s.over > 0 && sp > st.topSpeed;
    const k = Math.exp(-st.drag * (thrust > 0 ? 1 : 1 + st.coastBrake) * (fast ? s.overDrag : 1) * dt);   // coastBrake: coast to a stop sooner
    s.vx *= k; s.vy *= k;
  }
  if (s.over > 0) {                            // it shrinks as you slow, and wears off once out of the pull
    if (s.overHold > 0) s.overHold -= dt;
    s.over = Math.max(0, Math.min(s.over, Math.hypot(s.vx, s.vy) - st.topSpeed) - (s.overHold > 0 ? 0 : s.overDecay * dt));
  }
  s.x = wrapX(s.x + s.vx * dt); s.y = wrapY(s.y + s.vy * dt);
}
function updateShip(dt) {
  const s = ship;
  if (ironTimer > 0) ironTimer = Math.max(0, ironTimer - dt);
  if (lastLightTimer > 0) lastLightTimer = Math.max(0, lastLightTimer - dt);
  if (s.inv > 0) s.inv -= dt;
  if (warpTimer > 0) warpTimer -= dt;
  if (wingTimer > 0) wingTimer -= dt;                  // the wing racks re-arm, firing or not (b89)
  if (s.warping > 0) {
    s.warping -= dt;
    const t = s.warpTo;                                // jumping beside an enemy: land where it is now, not where it was
    if (t && (t.o === boss ? boss : t.o.dead !== true && (raiders.includes(t.o) || flitters.includes(t.o)))) { s.x = wrapX(t.o.x + t.dx); s.y = wrapY(t.o.y + t.dy); }
    if (s.warping <= 0) {
      s.inv = Math.max(s.inv, PLR.warpInvulnSecs); explode(s.x, s.y, pal().plHi, 14, 40);
      startMiniNova(s.warpA, s.x, s.y); s.warpA = null; s.warpTo = null;   // lands with a mini nova (b17)
    }
    return;
  }
  steer(dt);
  if (warpRequest && warpTimer <= 0) doWarp(warpRequest);
  warpRequest = false;
  fireTimer -= dt;
  if (touchFireHeld() && fireTimer <= 0 && !paths) fire();   // no shooting while the gates are open
}
// the main gun: the ship's weapon (CFG.weapons) shaped by its stats
// b80: gun muzzles come from the sprite: every "N" pixel (data/sprites.js), left to right, cached per hull.
// Each is {x: across, y: back} from the sprite's center, in sprite pixels. Two or more: the gun fires from them in turn.
const gunMountCache = new Map();
function gunMounts() {
  const hull = hullNow() || {};
  let m = gunMountCache.get(hull.id);
  if (m) return m;
  const def = SPR[hull.sprite] || SPR.ship_arrow, n = def.rows.length, half = (n - 1) / 2;
  m = [];
  for (let c = 0; c < n; c++) for (let y = 0; y < n; y++) if (def.rows[y][c] === "N") m.push({ x: c - half, y: y - half });
  gunMountCache.set(hull.id, m);
  return m;
}
// b89 (Connor: signature bolts like the missiles under a jet's wings): the two wing racks, {x: across, y: back} from
// the sprite's center: CFG.wingBolts.out of the way to the wingtip, on the sprite's widest row. ships[].wings overrides it.
const wingMountCache = new Map();
function wingMount() {
  const hull = hullNow() || {};
  let m = hull.wings || wingMountCache.get(hull.id);
  if (m) return m;
  const rows = (SPR[hull.sprite] || SPR.ship_arrow).rows, half = (rows.length - 1) / 2;
  m = { x: 0, y: 0 };
  rows.forEach((r, y) => {
    const w = half - Math.min(r.search(/[^. ]/) < 0 ? half : r.search(/[^. ]/), half);
    if (w > m.x) m = { x: w, y: y - half };
  });
  m.x = Math.max(1, Math.round(m.x * CFG.wingBolts.out));
  wingMountCache.set(hull.id, m);
  return m;
}
// where the next signature bolt hangs (side -1 left, 1 right), on the field
function wingAt(s, side) {
  const m = wingMount(), sin = Math.sin(s.a), cos = Math.cos(s.a);
  return { x: wrapX(s.x + cos * m.x * side - sin * m.y), y: wrapY(s.y + sin * m.x * side + cos * m.y) };
}
let gunVolley = 0;                                                    // numbers each trigger pull; its rounds carry it (s.vol)
let gunSide = 1, gunMuzzle = 0, wingTimer = 0, wingSide = -1;         // wingTimer: seconds until the next signature bolt is armed; wingSide: the wing it leaves
// true when the next round takes a signature bolt with it: once it has re-armed, or always in a weapon cache (b38) or OVERDRIVE
const boltReady = w => !!(w && w.charged) && (overdrive > 0 || !!abOver || wingTimer <= 0);
// charged.rearm is for the base fire gap: whatever makes the ship fire faster re-arms its bolts faster too
const rearmSecs = C => (C.rearm || 0) * S().fireGap / STAT_DEFS.fireGap.base;
// b49 (Connor): seconds until a shot at (x, y) moving (vx, vy) leaves the field (before it wraps)
function edgeSecs(x, y, vx, vy) {
  const tx = vx > 0 ? (FW - x) / vx : vx < 0 ? -x / vx : Infinity, ty = vy > 0 ? (PH - y) / vy : vy < 0 ? -y / vy : Infinity;
  return Math.max(0, Math.min(tx, ty));
}
// a shot's life: a charged shot with toEdge (the Nova Bolt) always reaches the edge, then keeps what life it has left
function shotLifeFor(C, life, x, y, vx, vy) {
  return C && C.toEdge ? Math.max(life, edgeSecs(x, y, vx, vy)) : life;
}
// one shot of gun w from (x, y); C: its signature bolt (w.charged), else a normal round
function gunShot(w, C, x, y, a) {
  const s = ship, st = S(), spd = st.shotSpeed * (w.speedMul || 1) * (C ? C.speedMul || 1 : 1);
  const vx = s.vx + Math.sin(a) * spd, vy = s.vy - Math.cos(a) * spd, nv = C && C.name === "NOVA BOLT";
  const life = shotLifeFor(C, st.shotLife * (w.lifeMul || 1) * (C ? C.lifeMul || 1 : 1), x, y, vx, vy);
  shots.push({ x, y, vx, vy, life, l0: life, look: (C && C.look) || w.look || "bolt",
    dmg: st.damage + (C ? C.dmg | 0 : 0), nc: w.chargesAbility === false || !!abOver, g: 1,
    pr: (C ? C.pierceHits : w.pierceHits) | 0, pad: C ? C.pad || 0 : 0, burst: C ? C.burst : null, vol: gunVolley,
    nvFx: nv ? 1 : 0, nvPhase: nv ? rnd(0, Math.PI * 2) : 0, nvEmit: 0.025, fx: C && C.fx || null, c: C, w });   // w: the gun, for its traits in collide() (game/combat.js)
}
// The gun fires its round, and if a signature bolt is armed it drops off a wing with it, left and right in turn. Bolts
// re-arm on their own clock (charged.rearm), firing or not, so after a pause the next shot always has one (b89, Connor). Rounds and bolts each have their own room on screen (the SHOTS stat), so a long-lived bolt
// never holds the gun up; a pair or fan (count 2+) takes the room of one shot until its last round is gone (b96, Connor); a bolt with no room waits on its rack for the next round.
function fire() {
  const s = ship, st = S(), w = gunWeapon(), room = st.shots + (abOver ? abOver.A.extraShots || 0 : 0);   // b83: OVERDRIVE lets a few more fly
  const C = w.charged, only = !!C && !!C.only;   // only: a gun of nothing but signature bolts (NOVA LAUNCHER)
  const flying = bolts => new Set(shots.filter(x => !x.o && !!x.c === bolts).map(x => x.vol)).size;
  if (flying(only) >= room) return;
  fireTimer = st.fireGap * (w.gapMul || 1) * (abOver ? abOver.A.gapMul || 1 : 1);
  gunVolley++;
  const bolt = C && (only || boltReady(w)) && (only || flying(true) < room);
  if (!only) {
    // where a round leaves: the sprite's gun muzzles in turn (b80), else the nose (TWIN LASER: left and right of it in turn)
    const mounts = gunMounts(), mz = mounts.length ? mounts[gunMuzzle++ % mounts.length] : null, n = Math.max(1, w.count || 1);
    const side = mz ? mz.x : w.alternate ? (gunSide = -gunSide) * w.alternate : 0, ahead = mz ? 1 - mz.y : 6;
    for (let i = 0; i < n; i++) {
      const a = s.a + (n > 1 ? (i / (n - 1) - 0.5) * (w.spread || 0) : 0);
      gunShot(w, null, wrapX(s.x + Math.sin(a) * ahead + Math.cos(a) * side), wrapY(s.y - Math.cos(a) * ahead + Math.sin(a) * side), a);
    }
    statShot(n);
    shipSfx("fire", w.sound);
  }
  if (bolt) {
    const q = wingAt(s, wingSide);
    gunShot(w, C, q.x, q.y, s.a);
    statShot(1, true);
    playSound(C.sound); flySound(C.flySound);
    if (!sigLaunch(shots[shots.length - 1], s)) explode(q.x, q.y, C.burst || "#ffffff", 4, 30);
    wingSide = -wingSide; wingTimer = rearmSecs(C);
  }
}
// Warp (the WARP ability, A = its config entry): jump beside an enemy and land with a mini nova.
// Each enemy on screen (raiders and Flitters, else the boss) offers 8 spots A.landGap px off its
// edge; the spot with the most clearance wins, with a bonus for every other enemy the landing
// blast would catch. No enemy: the safest of a dozen random spots (the old warp).
function warpClear(x, y, skip, cap = 40) {            // px of clear space around (x, y), capped
  let d = cap;
  for (const r of rocks) d = Math.min(d, wdist(x, y, r.x, r.y) - ROCK_SIZES[r.size] / 2);
  for (const f of flitters) if (f !== skip && !f.dead) d = Math.min(d, wdist(x, y, f.x, f.y) - 4);
  for (const e of raiders) if (e !== skip) d = Math.min(d, wdist(x, y, e.x, e.y) - 10);
  if (boss && boss !== skip) d = Math.min(d, wdist(x, y, boss.x, boss.y) - bossDef().h - 6);
  for (const m of mines) d = Math.min(d, wdist(x, y, m.x, m.y) - 4);
  for (const e of eshots) if (e.life > 0) d = Math.min(d, wdist(x, y, e.x, e.y) - 6);
  return d;
}
function warpBeside(A) {
  const foes = [];
  for (const e of raiders) if (raiderSafe(e) && e.x >= 0 && e.x <= FW) foes.push({ o: e, r: enemyRadius(e) });
  for (const f of flitters) if (!f.dead && f.age > FLIT_SAFE) foes.push({ o: f, r: 2 });
  const al = alphaAb(); if (al) foes.push({ o: al, r: al.D.r });   // b87: the Gyre
  if (!foes.length && boss && boss.entered && !boss.ghost) foes.push({ o: boss, r: bossDef().h });
  let best = null, bestS = -1e9;
  for (const { o, r } of foes.slice(0, 16)) {
    const gap = r + (A.landGap || 16), a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      const a = a0 + k * Math.PI / 4, x = wrapX(o.x + Math.cos(a) * gap), y = wrapY(o.y + Math.sin(a) * gap);
      if (y < 12 || y > PH - 12) continue;           // not half off the top or bottom
      let caught = 0;
      for (const f of foes) if (f.o !== o && wdist(x, y, f.o.x, f.o.y) - f.r < (A.radius || 0)) caught++;
      const sc = warpClear(x, y, o) + 8 * Math.min(caught, 4);
      if (sc > bestS) { bestS = sc; best = { x, y, o, dx: x - o.x, dy: y - o.y }; }   // o: keep beside it while the jump lasts
    }
  }
  return best;
}
function doWarp(A) {
  const s = ship, at = A && A.x != null ? A : null, ab = at ? null : A && A.type === "warp" ? A : null;
  let best = at ? { x: wrapX(at.x), y: wrapY(at.y) } : ab ? warpBeside(ab) : null, bestD = best ? 999 : -1;
  for (let i = 0; i < (best ? 0 : 12); i++) {
    const x = rnd(16, FW - 16), y = rnd(16, PH - 16);
    const d = warpClear(x, y, null, 999);
    if (d > bestD) { bestD = d; best = { x, y }; }
  }
  s.warpA = ab;                                       // the mini nova goes off when the jump lands
  s.warpTo = best.o ? best : null;
  explode(s.x, s.y, pal().plHi, 14, 40);
  s.x = best.x; s.y = best.y; s.vx = s.vy = 0;
  s.warping = PLR.warpSecs; warpTimer = warpGap(); medalWarp();
  achCount("warps", CFG.achievementGoals.warps, "warps");
  shipSfx("boost");
}
