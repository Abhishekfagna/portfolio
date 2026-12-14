// All sound is made live with the Web Audio API. No audio files to download.
import { voiceId } from './lines.js';

const KEY = 'walkthrough.sound';
let ctx = null, master = null, musicBus = null, musicFilter = null, noiseBuf = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* private mode */ }
let musicTimer = 0, nextBar = 0, bar = 0, mood = 0, indoors = false;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function ensure() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = on ? 0.9 : 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = 5200;
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.5;
  musicBus.connect(musicFilter).connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return true;
}

// Browsers only allow sound after a tap, click or key press.
function unlock() {
  if (!on || !ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  startMusic();
}
for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
});

const ready = () => on && ctx && ctx.state === 'running';

function tone(freq, t, dur, { type = 'sine', vol = 0.2, to = null, attack = 0.008, out = master } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.03);
}
function noise(t, dur, { vol = 0.2, type = 'lowpass', from = 800, to = null, q = 0.8 } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.03);
}

// ---- music: a soft, slow loop that changes key at each stop ----------------
const CHORDS = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]];   // I  vi  IV  V
const ROOTS = [60, 62, 57];                                                       // one key per stop
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const BEAT = 60 / 82;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function scheduleBar(t) {
  const root = ROOTS[mood % ROOTS.length], ch = CHORDS[bar % 4];
  tone(midi(root - 24 + ch[0]), t, BEAT * 3.6, { type: 'sine', vol: 0.16, attack: 0.05, out: musicBus });
  ch.forEach((n, i) => tone(midi(root + n), t + i * 0.035, BEAT * 3.4, { type: 'triangle', vol: 0.035, attack: 0.3, out: musicBus }));
  for (let i = 0; i < 8; i++) {
    if (rnd() < (i % 2 ? 0.35 : 0.7)) {
      const n = root + 12 + SCALE[Math.floor(rnd() * SCALE.length)];
      tone(midi(n), t + i * BEAT * 0.5, 0.5, { type: 'sine', vol: 0.06, attack: 0.006, out: musicBus });
      tone(midi(n) * 2, t + i * BEAT * 0.5, 0.22, { type: 'sine', vol: 0.014, attack: 0.004, out: musicBus });
    }
  }
  bar++;
}
function startMusic() {
  if (musicTimer || !ctx) return;
  nextBar = ctx.currentTime + 0.15;
  musicTimer = setInterval(() => {
    if (!ready()) return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
    while (nextBar < ctx.currentTime + 0.6) { scheduleBar(nextBar); nextBar += BEAT * 4; }
  }, 200);
}

// ---- voice: recorded lines from the audio folder ---------------------------
// tools/make-voice.mjs makes one file per line and lists them in audio/manifest.json.
// A line with no file is simply not spoken (the caption still shows).
let have = {}, playing = null, gestured = false;
fetch('audio/manifest.json').then((r) => (r.ok ? r.json() : null)).then((m) => { have = m?.lines || {}; }).catch(() => {});
addEventListener('pointerdown', () => { gestured = true; }, { passive: true });
addEventListener('keydown', () => { gestured = true; }, { passive: true });
addEventListener('touchend', () => { gestured = true; }, { passive: true });
const duck = (down) => { if (ctx) musicBus.gain.setTargetAtTime((indoors ? 0.36 : 0.5) * (down ? 0.3 : 1), ctx.currentTime, 0.15); };
function hush() {
  if (!playing) return;
  const a = playing;
  playing = null;
  a.onended = a.onerror = null;
  a.pause();
  duck(false);
}
function speak(text, onend) {
  const id = voiceId(text);
  if (!on || !gestured || !have[id]) return false;
  hush();
  const a = new Audio(`audio/${id}.mp3`);
  const end = () => { if (playing === a) { playing = null; duck(false); } onend?.(); };
  a.onended = end; a.onerror = end;
  playing = a;
  duck(true);
  a.play().catch(end);
  return true;
}

// ---- the sounds -----------------------------------------------------------
let stepFlip = false;
export const sound = {
  get on() { return on; },
  speak,
  hush,
  get hasVoice() { return Object.keys(have).length > 0; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
    if (on) unlock(); else hush();
    if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
    return on;
  },
  // which stop we are on, and whether we are indoors (music goes soft and muffled inside)
  scene(leg, inside) {
    mood = leg; indoors = inside;
    if (ctx) {
      musicFilter.frequency.setTargetAtTime(inside ? 1100 : 5200, ctx.currentTime, 0.4);
      musicBus.gain.setTargetAtTime(inside ? 0.36 : 0.5, ctx.currentTime, 0.4);
    }
  },
  step(run = 0) {
    if (!ready()) return;
    const t = ctx.currentTime;
    stepFlip = !stepFlip;
    if (indoors) {
      noise(t, 0.05, { vol: 0.09, type: 'bandpass', from: stepFlip ? 1700 : 1450, q: 2.5 });
      tone(stepFlip ? 190 : 170, t, 0.06, { vol: 0.07, to: 90 });
    } else {
      noise(t, 0.09, { vol: 0.1 + run * 0.04, from: stepFlip ? 650 : 540, to: 220 });
      tone(stepFlip ? 120 : 105, t, 0.07, { vol: 0.06, to: 60 });
    }
  },
  hop() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(300, t, 0.2, { type: 'triangle', vol: 0.16, to: 760 });
  },
  pop() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(620, t, 0.09, { type: 'sine', vol: 0.11, to: 940 });
  },
  card() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(midi(76), t, 0.22, { type: 'triangle', vol: 0.09 });
    tone(midi(81), t + 0.09, 0.3, { type: 'triangle', vol: 0.09 });
  },
  whoosh() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.75, { vol: 0.16, type: 'bandpass', from: 260, to: 2600, q: 1.2 });
  },
  door() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.5, { vol: 0.07, type: 'bandpass', from: 900, to: 400, q: 3 });
    tone(midi(84), t + 0.1, 0.5, { vol: 0.07 });
    tone(midi(79), t + 0.3, 0.7, { vol: 0.07 });
  },
  arrive() {
    if (!ready()) return;
    const t = ctx.currentTime, root = ROOTS[mood % ROOTS.length] + 12;
    [0, 4, 7, 12, 16].forEach((n, i) => tone(midi(root + n), t + i * 0.085, 0.7, { type: 'triangle', vol: 0.13 }));
    for (let i = 0; i < 6; i++) tone(midi(root + 24 + [0, 4, 7, 12, 7, 16][i]), t + 0.45 + i * 0.06, 0.25, { vol: 0.045 });
    noise(t, 0.5, { vol: 0.05, type: 'highpass', from: 5000 });
  },
};
