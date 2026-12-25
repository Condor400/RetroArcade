"use strict";
/* =====================================================================
   Retro Arcade: audio shared by every game. Web Audio chiptune blips:
   tone() and noise() play one note, playNotes() plays a sound written
   as a list of notes (see a game's sounds file). Muting is shared by
   every game (arcade.muted). Browsers only allow sound after a tap, so
   call unlockAudio() from a touch handler.
   ===================================================================== */
let actx = null, muted = false, noiseBuf = null;
// Voice cap: at most AUDIO_MAX_VOICES sounds play at once (a game can set it lower or higher).
// A sound is everything one playNotes() call starts, with all its parts, or one lone tone() or noise().
// A big chain of explosions used to start dozens of oscillators together, which crackles on iOS.
// When full, the sound that ends soonest is faded out fast (5 ms), all its parts together, to make room.
let AUDIO_MAX_VOICES = 16;
let voices = [];                                 // { end, parts: [{ end, g, srcs }] } for every sound still playing or waiting to
let voiceGrab = null;                            // while set (playNotes), new notes join this sound instead of making their own
// fade a note's gain p to silence from wherever it is now. cancelScheduledValues alone drops the
// fade-out ramp in progress, so the note would snap back to full volume first and come out louder.
function gainHush(p, now, fade) {
  if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now);
  else { const v = p.value; p.cancelScheduledValues(now); p.setValueAtTime(v, now); }
  p.setTargetAtTime(0, now, fade);
}
function voiceRoom() {
  const now = actx.currentTime;
  voices = voices.filter(v => v.end > now);
  while (voices.length >= AUDIO_MAX_VOICES) {
    let k = 0;                                   // the soonest to end, but a sound marked keep only if all are
    for (let i = 1; i < voices.length; i++) if (!voices[i].keep === !voices[k].keep ? voices[i].end < voices[k].end : voices[k].keep) k = i;
    for (const p of voices.splice(k, 1)[0].parts) {
      try { gainHush(p.g.gain, now, 0.005); for (const x of p.srcs) x.stop(now + 0.03); } catch (e) {}
    }
  }
}
function voiceTake(t, end, g, srcs) {
  const part = { end, g, srcs };
  if (voiceGrab) { voiceGrab.parts.push(part); voiceGrab.end = Math.max(voiceGrab.end, end); return; }
  voiceRoom();
  voices.push({ end, parts: [part] });
}
try { muted = localStorage.getItem("arcade.muted") === "1"; } catch (e) {}
function unlockAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
  } catch (e) {}
}
function tone(freq, dur, type = "square", vol = 0.05, slideTo = null, delay = 0, fx = null) {
  if (!actx || muted) return;
  const t = actx.currentTime + delay, end = t + dur + 0.02;
  const o = actx.createOscillator(), g = actx.createGain(), srcs = [o];
  if (type === "pulse") o.setPeriodicWave(pulseWave(fx && fx.pw));
  else o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  if (!fx) {                                     // a plain note: the same graph as always
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(actx.destination);
  } else {
    let out = o;
    if (fx.detune) {                             // CHORUS: a second copy a few cents sharp, both a bit quieter
      const o2 = actx.createOscillator(), mix = actx.createGain();
      if (type === "pulse") o2.setPeriodicWave(pulseWave(fx.pw)); else o2.type = type;
      o2.frequency.setValueAtTime(freq, t);
      if (slideTo) o2.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      o2.detune.value = fx.detune;
      mix.gain.value = 0.6;
      o.connect(mix); o2.connect(mix); out = mix; srcs.push(o2);
    }
    const pitched = srcs.slice();
    if (fx.fm) {                                 // FM: a sine at fmRatio x the pitch wobbles the pitch fm x the pitch deep
      const ratio = fx.fmRatio || 2, m = actx.createOscillator(), mg = actx.createGain();
      m.type = "sine";
      m.frequency.setValueAtTime(freq * ratio, t);
      mg.gain.setValueAtTime(freq * fx.fm, t);
      if (slideTo) { m.frequency.exponentialRampToValueAtTime(slideTo * ratio, t + dur); mg.gain.exponentialRampToValueAtTime(slideTo * fx.fm, t + dur); }
      m.connect(mg);
      for (const s of pitched) mg.connect(s.frequency);
      srcs.push(m);
    }
    if (fx.vib) srcs.push(lfo(fx.vibRate || 6, fx.vib, pitched.map(s => s.detune), t));   // VIBRATO: the pitch wobbles vib cents, vibRate times a second
    g.gain.value = 0;
    voiceFx(out, g, fx, t, dur, vol, srcs);
  }
  voiceTake(t, end, g, srcs);
  for (const s of srcs) { s.start(t); s.stop(end); }
}
function noise(dur, vol = 0.12, freq = 2000, delay = 0, fx = null) {
  if (!actx || muted) return;
  if (!noiseBuf) {
    noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.6), actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = actx.currentTime + delay;
  const src = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(), srcs = [src];
  src.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = freq;
  if (!fx) {
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(actx.destination);
  } else {
    if (fx.fType) f.type = fx.fType;
    if (fx.q) f.Q.value = fx.q;
    if (fx.sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(fx.sweep, t + dur); }   // FILTER SWEEP
    if (dur > 0.6) src.loop = true;              // the noise buffer is 0.6 s long
    src.connect(f);
    g.gain.value = 0;
    voiceFx(f, g, fx, t, dur, vol, srcs);
  }
  voiceTake(t, t + dur, g, srcs);
  for (const s of srcs) { s.start(t); s.stop(t + dur); }
}
// ---------- note effects (only built for notes that ask for them) ----------
// a sine LFO, depth deep, into every param in params
function lfo(rate, depth, params, t) {
  const l = actx.createOscillator(), lg = actx.createGain();
  l.type = "sine"; l.frequency.value = rate; lg.gain.value = depth;
  l.connect(lg);
  for (const p of params) lg.connect(p);
  return l;
}
// from: the sound so far. Adds CRUSH/DRIVE, TREMOLO and the envelope, ending in g (the note's own volume,
// which the voice cap fades: so nothing may feed g.gain but the envelope).
function voiceFx(from, g, fx, t, dur, vol, srcs) {
  let out = from;
  if (fx.crush || fx.drive) { const w = actx.createWaveShaper(); w.curve = shaperCurve(fx.crush || 0, fx.drive || 0); out.connect(w); out = w; }
  if (fx.trem) {                                 // TREMOLO: the volume dips by trem (0-1) tremRate times a second
    const d = Math.min(1, fx.trem), tg = actx.createGain();
    tg.gain.value = 1 - d / 2;
    srcs.push(lfo(fx.tremRate || 8, d / 2, [tg.gain], t));
    out.connect(tg); out = tg;
  }
  out.connect(g).connect(actx.destination);
  envelope(g.gain, t, dur, vol, fx);
}
// ENVELOPE. atk: fade-in time. Without sus the note dies away over its length, as every note always has.
// With sus (0-1): fade in, fall to sus x vol over dec, hold, then fade out over the last rel seconds.
function envelope(p, t, dur, vol, fx) {
  const a = Math.min(fx.atk || 0, dur * 0.9);
  if (a) { p.setValueAtTime(0, t); p.linearRampToValueAtTime(vol, t + a); }
  else p.setValueAtTime(vol, t);
  if (fx.sus == null) { p.exponentialRampToValueAtTime(0.0001, t + dur); return; }
  const rel = Math.min(fx.rel != null ? fx.rel : 0.06, dur - a), dec = Math.min(fx.dec != null ? fx.dec : 0.06, dur - a - rel);
  const s = Math.max(0.0001, vol * Math.min(1, fx.sus));
  if (dec > 0) p.exponentialRampToValueAtTime(s, t + a + dec);
  p.setValueAtTime(s, t + dur - rel);
  p.exponentialRampToValueAtTime(0.0001, t + dur);
}
// PULSE wave: a square whose high part is pw (0.05-0.5) of each cycle. 0.5 is a square; thinner sounds nasal.
const pulseWaves = {};
function pulseWave(pw) {
  const d = Math.round(Math.min(0.5, Math.max(0.02, pw || 0.25)) * 100) / 100;
  if (pulseWaves[d]) return pulseWaves[d];
  const N = 64, re = new Float32Array(N), im = new Float32Array(N);
  for (let k = 1; k < N; k++) { re[k] = 2 * Math.sin(Math.PI * k * d) / (Math.PI * k) * Math.cos(Math.PI * k * d); im[k] = 2 * Math.sin(Math.PI * k * d) / (Math.PI * k) * Math.sin(Math.PI * k * d); }
  return pulseWaves[d] = actx.createPeriodicWave(re, im);
}
// CRUSH: bits (1-8) of loudness steps, for a grainy 8-bit edge. DRIVE (1-30): soft clipping, for grit.
const shaperCurves = {};
function shaperCurve(bits, drive) {
  const key = bits + "/" + drive;
  if (shaperCurves[key]) return shaperCurves[key];
  const N = 1024, c = new Float32Array(N), steps = bits ? Math.pow(2, Math.round(bits)) / 2 : 0, k = Math.max(1, drive);
  for (let i = 0; i < N; i++) {
    let x = i / (N - 1) * 2 - 1;
    if (drive) x = Math.tanh(k * x) / Math.tanh(k);
    if (steps) x = Math.round(x * steps) / steps;
    c[i] = x;
  }
  return shaperCurves[key] = c;
}
const NOTE_FX = ["pw", "vib", "trem", "fm", "detune", "atk", "sus", "fType", "sweep", "q", "crush", "drive"];
const hasFx = n => NOTE_FX.some(k => n[k] != null);
// play a list of notes together: { tone, dur, wave, vol, slide, at },
// { noise, vol, filter, at } or { arp: [Hz...], dur, wave, vol, step, slide, at }.
// Any note can also carry effects (see the top of data/sounds.js): pw, vib/vibRate, trem/tremRate,
// fm/fmRatio, detune, atk/dec/sus/rel, fType/sweep/q (noise), echo/echoes/echoVol, crush, drive.
// pitch scales every frequency, volMul every volume. Returns the sound ({ end, parts }): set keep on it and
// the voice cap makes room with other sounds first.
function playNotes(notes, pitch = 1, volMul = 1) {
  if (!actx || muted || !notes) return null;
  voiceRoom();
  const grab = voiceGrab = { end: 0, parts: [] };
  try { playNoteList(notes, pitch, volMul); } finally { voiceGrab = null; }
  if (grab.parts.length) voices.push(grab);
  return grab;
}
function playNoteList(notes, pitch, volMul) {
  for (const n of notes) {
    playNote(n, n.at || 0, (n.vol != null ? n.vol : 0.05) * volMul, pitch);
    if (n.echo) {                                // ECHO: echoes repeats (default 2), echo s apart, each echoVol (default 0.5) as loud
      const k = Math.min(8, n.echoes || 2), ev = n.echoVol != null ? n.echoVol : 0.5;
      for (let i = 1, v = (n.vol != null ? n.vol : 0.05) * volMul; i <= k; i++) playNote(n, (n.at || 0) + i * n.echo, v * Math.pow(ev, i), pitch);
    }
  }
}
function playNote(n, at, vol, pitch) {
  const fx = hasFx(n) ? n : null;
  if (n.noise != null) noise(n.noise, vol, n.filter || 2000, at, fx);
  else if (n.arp) n.arp.forEach((f, i) => tone(f * pitch, n.dur, n.wave || "square", vol, n.slide ? f * pitch * n.slide : null, at + i * (n.step || 0), fx));
  else tone(n.tone * pitch, n.dur, n.wave || "square", vol, n.slide ? n.slide * pitch : null, at, fx);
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
