"use strict";
/* =========================================================
   NOVA — an original drifting-rock space shooter
   Spin your ship, thrust through a wraparound sky and blast
   meteors into smaller and smaller pieces.
   Edit in Textastic, play in Safari or Scriptable.
   Runs offline with local scores, progression, and settings.

   GAME CODE. Tuning and content live in the data/ files loaded
   above (NOVA_CONFIG, PALETTE, SPRITES, SOUNDS, ENEMY_DATA, LEVELS);
   this code only reads them. To add a new kind of
   behavior (a new ability type, enemy ai or projectile style),
   look for the registries marked "REGISTRY" below.
   ========================================================= */

// ---------- main update ----------
function update(dt) {
  time += dt;
  prUpdate(dt);
  if (prChoice) return;                              // boon cards are open: the game waits
  if (slide) { updateSlide(dt); return; }
  if (depotOpen) return;                             // the Supply Depot's trade screen is open (game/depot.js)            // the sector change (game/paths.js): everything waits
  updateParticles(dt);
  if (bannerTimer > 0) bannerTimer -= dt;
  updateRocks(dt);

  if (state === "title" || state === "gameover") {
    if (state === "gameover") goTimer -= dt;
    shots = moveShots(shots, dt); eshots = moveShots(eshots, dt);
    updateEnemy(dt); updateFlitters(dt); updateBoss(dt); updateComets(dt);
    return;
  }
  if (state === "dying") {
    updateEnemy(dt); updateBoss(dt); updateComets(dt); updateEvent(dt);
    updateFlitters(dt);
    subStepShots(dt);
    dieTimer -= dt;
    if (dieTimer <= 0) {
      if (lives <= 1) { lives = 0; gameOver(); return; }
      respawnWait += dt;
      if (centerClear() || respawnWait > 3) {      // wait for a clear spot in the middle
        lives--; ship = newShip(); shots = []; fireTimer = 0.2;
        for (const f of flitters) explode(f.x, f.y, ENEMY_COL.flitter[0], 4, 20);
        flitters = [];                             // the flock scatters while you were gone
        state = "play";
      }
    }
    return;
  }

  // --- play ---
  updateShip(dt);
  updateDrive(dt);
  updateLance(dt);
  updateArcField(dt);
  updateNova(dt);
  updateSeekers(dt);
  updateOrbiters(dt);
  updateFlitters(dt);
  updateEnemy(dt);
  updateBoss(dt);
  updateComets(dt);
  updateRockField(dt);
  updateEvent(dt);                                   // a sector event: black hole, pulsar, convoy... (game/events.js)
  subStepShots(dt);
  if (state !== "play") return;

  if (raidersLeft <= 0 && !boss && bossT <= 0 && !clearing) {
    clearing = true; clearTimer = 2; sfx.wave(); bannerText2 = ""; curText = "";
    clearHostiles(false);                            // weapons go quiet: nothing left alive can still hurt you
    if (evt && ship && (SALVAGE.sources[evt.id] || {}).clear) dropCrates(evt.id, ship.x, ship.y - 30);   // b41: pulsar / supernova waves can pay a ship part (b42: only "clear" sources; derelicts paid twice)
    medalSectorClear();                              // sector medals and challenges (game/pilot.js)
    if (!achStat.thrust) { unlock("still"); prFeat(FEAT.still); }
    if (!waveLost) {                                 // a clean wave
      prFeat(FEAT.clean);
      cleanRun++;
      if (cleanRun >= 3) unlock("streak3");
      if (cleanRun >= 5) unlock("streak5");
      if (cleanRun > 1) bannerText2 = cleanRun + " CLEAN IN A ROW";
    }
    const bounty = SEC().bounty | 0;                 // heat BOUNTY: gems for the depot (data/areas.js heat[].gems)
    if (bounty > 0 && ship) { earn(bounty, "bounty"); statPower("heat bounty"); popup(ship.x, ship.y - 12, "BOUNTY +" + bounty + " GEMS"); sfx.gem(); }
  }
  if (clearing && !paths && !depot) {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      if (prCardsBlock()) return;
      if (wave >= AREAS.firstChoiceWave) openPaths();  // three gates: fly into one (game/paths.js)
      else nextSector(false);
    }
  }
  if (paths) updatePaths(dt);
  if (depot) updateDepot(dt);

  // two-note pulse that speeds up as the wave's raiders run out
  if (raidersLeft > 0 || boss) {
    beatTimer -= dt;
    if (beatTimer <= 0) {
      const B = MUSIC.beat;
      beatTimer = clamp(B.base + (boss ? B.bossCounts : raidersLeft) * B.perRaider, B.min, B.max);
      beatFlip = !beatFlip;
      tone(B.notes[beatFlip ? 0 : 1], B.dur, B.wave, B.vol);
    }
  }
}

// the next wave starts. fresh: a new field (a new area), else the meteors left over stay
function nextSector(fresh) {
  clearing = false; wave++; prWaveReached(wave); statWave(wave);
  achStat.thrust = 0; waveLost = false; ironUsed = false;
  if (wave >= 10) unlock("wave10");
  if (wave >= 20) unlock("wave20");
  spriteCache.size > 3000 && spriteCache.clear(); spawnWave(!!fresh);
  medalSectorStart();
  if (!SEC().noOrbiters) fillOrbiters();           // lost orbiters return for the new sector (unless NO RESUPPLY)
  menuWriteSave();                                 // RESUME picks up from here if the app is closed (game/menu.js)
}

// ---------- screen and controller ----------
// the field was resized (engine/screen.js): move what depends on its size
function onScreenSize() {
  if (PROG.lvAt) { PROG.lvAt.x = FW - 42 - OX; PROG.lvAt.y = TOP + 2 - OY; }   // LV sits on the second row, top right (drawn with the offset)
  makeStars();
}
novaTouchInit();
layoutScreen();

// ---------- boot ----------
makeStars();
spawnWave();          // attract-mode meteors on the title screen
bannerTimer = 0;
let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  frameNo++;
  if (!paused) { update(dt); statTick(dt); }
  if (!paused) { updateAchToasts(dt); updateMedalToasts(dt); }
  touchDraw();                                  // the controller follows the stick, FIRE and the ability buttons
  draw();
  drawAchToast();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- start the menu ----------
mnu.save = menuReadSave();
if (mnu.save) menuOpen("resume");
requestAnimationFrame(menuFrameLoop);
