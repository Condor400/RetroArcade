"use strict";
/* =====================================================================
   Retro Arcade: audio shared by every game. Web Audio chiptune blips:
   tone() and noise() play one note, playNotes() plays a sound written
   as a list of notes (see a game's sounds file). Muting is shared by
   every game (arcade.muted). Browsers only allow sound after a tap, so
   call unlockAudio() from a touch handler.
   ===================================================================== */
let actx = null, muted = false, noiseBuf = null;
try { muted = localStorage.getItem("arcade.muted") === "1"; } catch (e) {}
function unlockAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
  } catch (e) {}
}
function tone(freq, dur, type = "square", vol = 0.05, slideTo = null, delay = 0) {
  if (!actx || muted) return;
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.12, freq = 2000, delay = 0) {
  if (!actx || muted) return;
  if (!noiseBuf) {
    noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.6), actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = actx.currentTime + delay;
  const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  src.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(actx.destination);
  src.start(t); src.stop(t + dur);
}
// play a list of notes together: { tone, dur, wave, vol, slide, at },
// { noise, vol, filter, at } or { arp: [Hz...], dur, wave, vol, step, slide, at }.
// pitch scales every frequency, volMul every volume.
function playNotes(notes, pitch = 1, volMul = 1) {
  if (!actx || muted || !notes) return;
  for (const n of notes) {
    const at = n.at || 0, vol = (n.vol != null ? n.vol : 0.05) * volMul;
    if (n.noise != null) noise(n.noise, vol, n.filter || 2000, at);
    else if (n.arp) n.arp.forEach((f, i) => tone(f * pitch, n.dur, n.wave || "square", vol, n.slide ? f * pitch * n.slide : null, at + i * (n.step || 0)));
    else tone(n.tone * pitch, n.dur, n.wave || "square", vol, n.slide ? n.slide * pitch : null, at);
  }
}
// a short square blip for menus and buttons
function beep(freq, dur = 0.06) { tone(freq, dur, "square", 0.04); }
function toggleMute() {
  muted = !muted;
  try { localStorage.setItem("arcade.muted", muted ? "1" : "0"); } catch (e) {}
}
// iOS keeps audio locked until a touch ends: unlock on every tap
window.addEventListener("pointerdown", unlockAudio, true);
window.addEventListener("touchend", unlockAudio, true);
