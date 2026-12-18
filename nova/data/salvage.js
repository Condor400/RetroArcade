"use strict";
/* =====================================================================
   NOVA: SALVAGE (b41, Connor, Dec 17 2026)
   Ships are no longer bought. Every frame but NOVA PRIME is rebuilt from
   named parts found in SALVAGE CRATES during missions.
   - A crate holds one part. It rides in your PURSE with your gems (at risk:
     game over or quitting loses it) until you BANK at a Supply Depot.
   - Each fleet frame has 5 parts: hull and engine ("any": from any crate) and
     its gun + two signature parts ("affinity": only from its favoured source).
   - A part you already have becomes SCRAP when banked. Scrap or vault gems
     FABRICATE a missing part in the Hangar.
   - With all 5 parts banked, ASSEMBLE the frame (vault gems) and it joins the fleet.
   - TRACK one blueprint in the Hangar: half of the "any" parts go to it.
   Game code: game/economy.js (salvage) and game/progress.js (Hangar).
   ===================================================================== */
const SALVAGE = {
  affinity: 0.6,          // chance a crate from a favoured source holds one of that frame's affinity parts
  trackShare: 0.5,        // share of "any" parts that go to the tracked frame
  scrap: { any: 4, affinity: 8, core: 15 },                         // scrap for a part you already have
  fabricate: { any: { scrap: 16, gems: 25 }, affinity: { scrap: 40, gems: 60 } },   // a "core" part can't be fabricated
  assemble: { FLEET: 30, PROTOTYPE: 60 },                 // vault gems to finish a frame
  // b42: the depot PARTS BROKER. About one stop in three, a row in the stock sells a missing
  // hull or engine (never a gun or signature part) for the tracked frame, else another
  // unbuilt one, for purse gems. Banked on the spot: it can't be lost. Once per stop.
  broker: { chance: 0.34, gems: 20 },
  crateLife: 20,          // seconds a crate floats before it is gone (gems: about 8)

  // where crates come from. ship: the favoured frame. crates: how many drop;
  // loopCrates: extra from the boss's second time round on; chance: odds of any crate at all.
  // perfect: only when the convoy gets through undamaged.
  sources: {
    // proto (b43): after wave `after`, a `chance` of one more crate holding a missing PROTOTYPE part:
    // its core (core share) else its gun or a signature part. A prototype's hull and engine join the
    // "any" pool only once its core is banked.
    harrow:    { name: "THE HARROW",  ship: "hull_glider",  crates: 1, loopCrates: 1,
                 proto: { ship: "hull_harbinger", after: 15, chance: 0.25, core: 0.5 } },
    maw:       { name: "THE MAW",     ship: "hull_bulwark", crates: 1, loopCrates: 1 },
    spindle:   { name: "THE SPINDLE", ship: "hull_dart",    crates: 1, loopCrates: 1 },
    elite:     { name: "ELITE RAIDERS", ship: "hull_glider", chance: 0.03 },
    convoy:    { name: "CONVOYS",     ship: "hull_hauler",  crates: 1, perfect: true },
    derelict:  { name: "DERELICTS",   ship: "hull_hauler",  crates: 1 },      // its first SCRAP container
    // clear: drops when the event's wave is cleared (b42: chance 0.5 -> 0.35 after the first export)
    pulsar:    { name: "PULSARS",     ship: "hull_wisp",    chance: 0.35, clear: true },
    supernova: { name: "SUPERNOVAS",  ship: "hull_wisp",    chance: 0.35, clear: true },
  },

  // the blueprints, by ship id: [hull, engine, gun, signature, signature]
  // (names are placeholders, rename freely; icon = a 7x7 icon from ICONS in sprites.js)
  ships: {
    hull_dart: { from: "THE SPINDLE", parts: [
      { id: "hull",   name: "FEATHERWEIGHT HULL", src: "any", icon: "shield" },
      { id: "engine", name: "COMET ENGINE",       src: "any", icon: "speed" },
      { id: "gun",    name: "RAPID BLASTER",      src: "affinity", icon: "gap" },
      { id: "prow",   name: "DRIVE PROW",         src: "affinity", icon: "drive" },
      { id: "burner", name: "AFTERBURNER",        src: "affinity", icon: "fire" } ] },
    hull_glider: { from: "THE HARROW, ELITES", parts: [
      { id: "hull",    name: "COLD-RUN HULL",      src: "any", icon: "shield" },
      { id: "engine",  name: "LOW-DRAG THRUSTERS", src: "any", icon: "speed" },
      { id: "gun",     name: "ACCELERATOR",        src: "affinity", icon: "pierce" },
      { id: "scanner", name: "DEEP-FIELD SCANNER", src: "affinity", icon: "eye" },
      { id: "uplink",  name: "CONTRACT UPLINK",    src: "affinity", icon: "raider" } ] },
    hull_wisp: { from: "PULSARS, SUPERNOVAS", parts: [
      { id: "hull",    name: "COMPACT HULL",      src: "any", icon: "shield" },
      { id: "engine",  name: "STRIKE THRUSTERS",  src: "any", icon: "speed" },
      { id: "gun",     name: "TWIN LASER",        src: "affinity", icon: "twin" },
      { id: "reactor", name: "CHARGE REACTOR",    src: "affinity", icon: "nova" },
      { id: "gyros",   name: "STRIKE GYROS",      src: "affinity", icon: "orbit" } ] },
    hull_bulwark: { from: "THE MAW", parts: [
      { id: "hull",    name: "TRIPLE-PLATE ARMOR", src: "any", icon: "shield" },
      { id: "engine",  name: "HEAVY THRUSTERS",    src: "any", icon: "speed" },
      { id: "gun",     name: "REPEATER",           src: "affinity", icon: "turret" },
      { id: "bay",     name: "SHIELD DRONE BAY",   src: "affinity", icon: "ring" },
      { id: "emitter", name: "BULWARK EMITTER",    src: "affinity", icon: "anchor" } ] },
    hull_hauler: { from: "CONVOYS, DERELICTS", parts: [
      { id: "hull",   name: "HAULER FRAME",     src: "any", icon: "shield" },
      { id: "engine", name: "HAULER ENGINES",   src: "any", icon: "speed" },
      { id: "gun",    name: "MINING LASER",     src: "affinity", icon: "beam" },
      { id: "shield", name: "SHIELD GENERATOR", src: "affinity", icon: "moon" },
      { id: "bay",    name: "SALVAGE BAY",      src: "affinity", icon: "ore" } ] },
    // b43: the first PROTOTYPE: 6 parts, the core only from the Harrow after wave 15 (never fabricated)
    hull_harbinger: { from: "THE HARROW AFTER WAVE 15", parts: [
      { id: "hull",   name: "SPECTRAL HULL",   src: "any", icon: "shield" },
      { id: "engine", name: "SHADOW DRIVE",    src: "any", icon: "speed" },
      { id: "gun",    name: "HUNTER CANNON",   src: "affinity", icon: "eye" },
      { id: "relay",  name: "RELAY ARRAY",     src: "affinity", icon: "web" },
      { id: "vanes",  name: "PHASE VANES",     src: "affinity", icon: "wing" },
      { id: "core",   name: "HARROW CORE",     src: "core", icon: "nova" } ] },
  },
};
