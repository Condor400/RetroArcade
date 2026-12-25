"use strict";
/* =====================================================================
   NOVA ENGINE — SOUND
   Plays NOVA's sounds by name (data/sounds.js) through shared/audio.js,
   and gives every ship its own sounds.
   ===================================================================== */
// play a sound from the library (SOUNDS) or a game event (SOUND_EVENTS), both in
// data/sounds.js. pitch scales every frequency, volMul every volume.
// The same sound started again within SOUND_REPEAT_GAP seconds is skipped: ten meteors breaking
// in one frame play one crack, not ten stacked copies (louder, clipping, and ten times the voices).
const SOUND_REPEAT_GAP = 0.03, soundLast = {};
function playSound(name, pitch = 1, volMul = 1) {
  if (!actx || muted || !name) return null;
  const now = performance.now() / 1000;
  if (now - (soundLast[name] ?? -1) < SOUND_REPEAT_GAP) return null;
  soundLast[name] = now;
  const notes = SOUNDS[name] || SOUNDS[SOUND_EVENTS[name]];
  if (!notes) { warnOnce("unknown sound '" + name + "'"); return null; }
  return playNotes(notes, pitch, volMul);
}
// ----- flight sounds (b97, Connor: longer, homing sounds on the missiles): weapons[].charged.flySound -----
// Started once with the bolt and never cut: it plays to its own end, also when the bolt hits early (Connor), and
// the voice cap drops other sounds first. While CFG.flySoundMax are still playing a new bolt adds none.
let flyVoices = [];
function flySound(name) {
  if (!name || !actx) return;
  flyVoices = flyVoices.filter(v => v.end > actx.currentTime);
  if (flyVoices.length >= (CFG.flySoundMax || 2)) return;
  const v = playSound(name);
  if (v) { v.keep = true; flyVoices.push(v); }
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
for (const [id, w] of Object.entries(CFG.weapons)) {
  if (w.sound && !SOUNDS[w.sound]) warnOnce("weapon " + id + " has unknown sound '" + w.sound + "'");
  const fly = w.charged && w.charged.flySound;
  if (fly && !SOUNDS[fly]) warnOnce("weapon " + id + " has unknown flySound '" + fly + "'");
}
for (const [id, a] of Object.entries(ENEMY_DATA.alphas || {})) if (a && a.arrive && !SOUNDS[a.arrive]) warnOnce("mini boss " + id + " has unknown arrive sound '" + a.arrive + "'");
for (const [id, set] of Object.entries(HULL_SOUNDS)) for (const slot in set) if (set[slot] && !SOUNDS[set[slot]]) warnOnce("hull " + id + " has unknown " + slot + " sound '" + set[slot] + "'");
for (const h of CFG.ships) if (h.hull && !HULL_SOUNDS[h.hull]) warnOnce("ship " + h.name + " has unknown hull '" + h.hull + "'");
try { localStorage.removeItem("arcade." + GAME_ID + ".shipSounds"); } catch (e) {}   // picks from the old SOUNDS page no longer apply
