"use strict";
/* =====================================================================
   NOVA ENGINE — SOUND
   Plays NOVA's sounds by name (data/sounds.js) through shared/audio.js,
   and gives every ship its own sounds.
   ===================================================================== */
// play a sound from the library (SOUNDS) or a game event (SOUND_EVENTS), both in
// data/sounds.js. pitch scales every frequency, volMul every volume.
function playSound(name, pitch = 1, volMul = 1) {
  if (!actx || muted || !name) return;
  const notes = SOUNDS[name] || SOUNDS[SOUND_EVENTS[name]];
  if (!notes) { warnOnce("unknown sound '" + name + "'"); return; }
  playNotes(notes, pitch, volMul);
}
const sfx = {};                                  // sfx.boss() etc.: every game event and every library sound
for (const k of Object.keys(SOUNDS).concat(Object.keys(SOUND_EVENTS))) sfx[k] = () => playSound(k);
for (const k in SOUND_EVENTS) if (!SOUNDS[SOUND_EVENTS[k]]) warnOnce("sound event " + k + " plays unknown sound '" + SOUND_EVENTS[k] + "'");

// ----- ship sounds: from the ship's hull class and weapon (see data/sounds.js) -----
// slots: fire, thrust, boost, hit, death, ability. ability: null = the ability's own sound.
function shipSoundName(slot, hull, fallback) {
  let own = null;
  if (hull) {
    if (slot === "fire") { const w = CFG.weapons[hull.weapon]; own = w && w.sound; }
    else own = (HULL_SOUNDS[hull.hull] || {})[slot];
  }
  return own || fallback || SHIP_SOUND_DEFAULTS[slot] || null;
}
function shipSfx(slot, fallback, pitch, volMul) { playSound(shipSoundName(slot, hullNow(), fallback), pitch, volMul); }
// check the config's names once
for (const [id, w] of Object.entries(CFG.weapons)) if (w.sound && !SOUNDS[w.sound]) warnOnce("weapon " + id + " has unknown sound '" + w.sound + "'");
for (const [id, set] of Object.entries(HULL_SOUNDS)) for (const slot in set) if (set[slot] && !SOUNDS[set[slot]]) warnOnce("hull " + id + " has unknown " + slot + " sound '" + set[slot] + "'");
for (const h of CFG.ships) if (h.hull && !HULL_SOUNDS[h.hull]) warnOnce("ship " + h.name + " has unknown hull '" + h.hull + "'");
try { localStorage.removeItem("arcade." + GAME_ID + ".shipSounds"); } catch (e) {}   // picks from the old SOUNDS page no longer apply
