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
  if (arrival && !updateArrival(dt)) return;         // the corner star brings a boss in (game/star.js): everything waits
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
    updateEnemy(dt); updateBoss(dt); updateComets(dt); statBy = "event"; updateEvent(dt); statBy = "";
    updateFlitters(dt);
    subStepShots(dt);
    dieTimer -= dt;
    if (dieTimer <= 0) {
      if (lives <= 1) { lives = 0; gameOver(); return; }
      respawnWait += dt;
      if (centerClear() || respawnWait > PLR.respawn.maxWait) {      // wait for a clear spot in the middle
        lives--; ship = newShip(); statLaunch(); shots = []; fireTimer = PLR.respawn.fireDelay; wingTimer = 0;
        if (shipShieldReady()) { guardUp = true; guardSrc = "ship"; }   // the new ship comes with its shield up
        if (!SEC().noOrbiters) fillOrbiters();     // and its full set of orbiters (unless NO RESUPPLY)
        for (const f of flitters) explode(f.x, f.y, ENEMY_COL.flitter[0], 4, 20);
        flitters = [];                             // the flock scatters while you were gone
        state = "play";
      }
    }
    return;
  }

  // --- play ---
  updateShip(dt);
  if (!clearing && !paths && !depot) statFlight(dt);     // run stats: how you fly the fight
  updateDrive(dt);
  updateLance(dt);
  updateArcField(dt);
  updateNova(dt);
  updateSeekers(dt);
  updateCustomFx(dt);                                // custom abilities (custom/abilities/*.js)
  updateOverdrive(dt);                               // b83: Overdrive, Holo Decoy, Wingmen (game/abilities.js)
  updateDecoy(dt);
  updateWingmen(dt);
  updateOrbiters(dt);
  updateFlitters(dt);
  asDecoy(updateEnemy, dt);                          // b83: with a Holo Decoy out, the aliens and alphas see it as your ship
  updateBoss(dt);
  asDecoy(updateAlpha, dt);                          // b65/b70: the alpha mini boss (game/alphas.js)
  updateComets(dt);
  updateRockField(dt);
  statBy = "event"; updateEvent(dt); statBy = "";    // a sector event: black hole, pulsar, convoy... (game/events.js)
  updateStasis(dt);                                  // b83: Stasis Field pins what it holds, after everything else moved
  subStepShots(dt);
  if (state !== "play") return;

  if (raidersLeft <= 0 && !boss && bossT <= 0 && !alphaBusy() && !clearing) {
    clearing = true; clearTimer = PLR.waveClearSecs; sfx.wave(); bannerText2 = ""; curText = "";
    clearHostiles(false);                            // weapons go quiet: nothing left alive can still hurt you
    starActPay();                                    // the last sector of the corner star's act pays (game/star.js)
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
      if (arrivalDue()) startArrival();              // no gates before a boss: the star brings it (game/star.js)
      else if (wave >= AREAS.firstChoiceWave) openPaths();  // three gates: fly into one (game/paths.js)
      else nextSector(false);
    }
  }
  if (paths) updatePaths(dt);
  if (depot) updateDepot(dt);

  // the hive's heartbeat (b62): a low two-note pulse that speeds up as the wave's aliens run out; every alien core glows on it
  if (raidersLeft > 0 || boss) {
    beatTimer -= dt;
    if (beatTimer <= 0) {
      const B = MUSIC.beat;
      beatTimer = clamp(B.base + (boss ? B.bossCounts : raidersLeft) * B.perRaider, B.min, B.max);
      beatFlip = !beatFlip;
      const f = B.notes[beatFlip ? 0 : 1];
      if (!evHush()) tone(f, B.dur, B.wave, B.vol, B.slide ? f * B.slide : null);   // b64: silent in a supernova's last breath
      if (!beatFlip) hivePulse = 1;
      evBeat(beatFlip);                              // b64: the pulsar fires on it, the supernova throbs to it (game/events.js)
    }
  }
}

// the next wave starts. fresh: a new field (a new area), else the meteors left over stay
function nextSector(fresh) {
  clearing = false; wave++; prWaveReached(wave); expeditionReached(wave); statWave(wave);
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
  screenWatch(now);                             // re-fit if the window changed without a resize event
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
