// Bunyi & muzik disintesis WebAudio (tiada fail audio).
// Dua bas: kesan bunyi (sfx) & muzik — kelantangan berasingan. Muzik ada 6 tema yang bertukar lembut.
let ctx = null, sfxBus = null, musicBus = null, duck = null;
const V = { sound: true, music: true, musicVol: .6, sfxVol: .85 };
export function setVolumes(o) { Object.assign(V, o); applyVol(); }
export const audioOn = (v) => setVolumes({ sound: v });
function applyVol() {
  if (!ctx) return; const t = ctx.currentTime;
  sfxBus.gain.setTargetAtTime(V.sound ? V.sfxVol * .6 : 0, t, .05);
  musicBus.gain.setTargetAtTime(V.sound && V.music ? V.musicVol * .5 : 0, t, .3);
}
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
  sfxBus = ctx.createGain(); musicBus = ctx.createGain(); duck = ctx.createGain(); sfxBus.gain.value = 0; musicBus.gain.value = 0; duck.gain.value = 1;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14;
  duck.connect(musicBus); musicBus.connect(comp); sfxBus.connect(comp); comp.connect(ctx.destination);
  // gema ringan untuk muzik
  const dl = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(); dl.delayTime.value = .33; fb.gain.value = .28; wet.gain.value = .22;
  verb = ctx.createGain(); verb.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(musicBus);
  applyVol(); if (wantTheme) startLoop();
}

// ---------- Kesan bunyi ----------
const nCache = {};
function noiseBuf(sec) { const k = Math.round(sec * 20); if (!nCache[k]) { const len = Math.max(1, Math.floor(ctx.sampleRate * sec)), b = ctx.createBuffer(1, len, ctx.sampleRate), a = b.getChannelData(0); for (let i = 0; i < len; i++) a[i] = Math.random() * 2 - 1; nCache[k] = b; } return nCache[k]; }
function tone(f, d, type = 'sine', v = .3, f2 = null, delay = 0, dest = sfxBus) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(dest); o.start(t); o.stop(t + d + .02);
}
function noise(d, f, v = .3, q = 1, f2 = null) {
  const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf(d + .05);
  const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(fl).connect(g).connect(sfxBus); s.start(t); s.stop(t + d + .05);
}
export function sfx(name) {
  if (!ctx || !V.sound) return;
  try {
    switch (name) {
      case 'swing': noise(.18, 900, .35, 1.2, 3500); break;
      case 'hit': tone(220, .12, 'square', .18, 90); noise(.08, 2000, .25); break;
      case 'kill': tone(520, .1, 'triangle', .25, 900); tone(780, .14, 'triangle', .2, 1200, .07); break;
      case 'jump': tone(300, .16, 'sine', .2, 620); break;
      case 'dash': noise(.22, 500, .35, .8, 1800); break;
      case 'hurt': tone(180, .22, 'sawtooth', .2, 70); break;
      case 'pickup': [880, 1175, 1568].forEach((f, i) => tone(f, .25, 'sine', .22, null, i * .07)); break;
      case 'level': [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, 'triangle', .22, null, i * .09)); break;
      case 'bossJump': tone(120, .4, 'sine', .3, 300); break;
      case 'slam': tone(70, .5, 'sine', .5, 35); noise(.4, 300, .4, .7); break;
      case 'coin': tone(1320 + Math.random() * 200, .09, 'square', .07); tone(1980, .12, 'sine', .08, null, .04); break;
      case 'buy': [660, 880, 1320].forEach((f, i) => tone(f, .14, 'square', .08, null, i * .05)); break;
      case 'potion': tone(400, .35, 'sine', .2, 900); noise(.3, 1500, .08, 2, 4000); break;
      case 'boom': tone(90, .45, 'sine', .45, 40); noise(.45, 700, .45, .6, 200); break;
      case 'skill': tone(520, .25, 'sawtooth', .1, 1040); noise(.25, 2500, .12, 1.5, 600); break;
      case 'shield': [523, 784, 1047].forEach((f, i) => tone(f, .5, 'sine', .14, f * 1.01, i * .03)); break;
      case 'quest': [784, 988, 1175, 1568].forEach((f, i) => tone(f, .25, 'triangle', .18, null, i * .08)); break;
      case 'deny': tone(200, .15, 'square', .08, 150); break;
      case 'click': tone(1200, .05, 'square', .05); break;
      case 'chest': noise(.35, 600, .3, .8, 1400); tone(220, .3, 'triangle', .15, 440); [784, 988, 1319, 1568].forEach((f, i) => tone(f, .3, 'sine', .14, null, .25 + i * .07)); break;
      case 'bat': tone(2400 + Math.random() * 600, .06, 'square', .04, 1800); break;
      case 'golem': tone(60, .6, 'sawtooth', .25, 30); noise(.5, 200, .5, .5); break;
      case 'area': [392, 523, 659].forEach((f, i) => tone(f, .6, 'triangle', .1, null, i * .12)); break;
      case 'thunder': noise(1.6, 120, .7, .4, 50); tone(45, 1.2, 'sine', .35, 30); break;
      case 'splash': noise(.4, 900, .25, .6, 300); break;
      case 'bite': tone(900, .08, 'square', .1); tone(1300, .08, 'square', .1, null, .1); break;
      case 'fish': [523, 784, 1047, 1319].forEach((f, i) => tone(f, .18, 'triangle', .16, null, i * .06)); noise(.3, 900, .2, .6, 300); break;
      case 'mount': tone(260, .2, 'triangle', .18, 520); noise(.2, 400, .2, .8); break;
      case 'achieve': [659, 784, 988, 1319, 1568].forEach((f, i) => tone(f, .35, 'triangle', .16, null, i * .08)); break;
      case 'horn': tone(196, .9, 'sawtooth', .12, 220); tone(294, .9, 'sawtooth', .08, 330); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .5, 'triangle', .22, null, i * .12)); break;
    }
  } catch (e) { }
}

// ---------- Muzik ----------
// nota MIDI; corak 8 langkah (1/8) × 4 bar. mel: indeks skala (-1 = rehat)
const THEMES = {
  menu: { bpm: 92, chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], bass: [38, 34, 41, 36], scale: [62, 64, 65, 67, 69, 72, 74, 76], lead: 'triangle', pad: 'sawtooth', drums: 1,
    mel: [4, -1, 3, 4, 5, -1, 4, 2, 3, -1, 2, 1, 2, -1, -1, -1, 4, -1, 5, 6, 7, -1, 6, 4, 5, 4, 3, 2, 1, -1, -1, -1] },
  explore: { bpm: 100, chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]], bass: [36, 33, 29, 31], scale: [60, 62, 64, 67, 69, 72, 74, 76], lead: 'triangle', pad: 'triangle', drums: 2,
    mel: [2, 3, 4, -1, 4, 3, 2, -1, 1, 2, 3, -1, 2, -1, 0, -1, 4, 5, 6, -1, 5, 4, 3, -1, 2, 3, 2, 1, 0, -1, -1, -1] },
  night: { bpm: 70, chords: [[45, 48, 52], [40, 43, 47], [41, 45, 48], [36, 40, 43]], bass: [33, 28, 29, 24], scale: [69, 71, 72, 76, 79, 81, 84, 88], lead: 'sine', pad: 'sine', drums: 0,
    mel: [3, -1, -1, 2, -1, -1, 0, -1, 1, -1, -1, -1, -1, -1, -1, -1, 4, -1, -1, 3, -1, 2, -1, -1, 0, -1, -1, -1, -1, -1, -1, -1] },
  cave: { bpm: 60, chords: [[38, 41, 45], [38, 41, 46], [37, 40, 45], [38, 41, 45]], bass: [26, 26, 25, 26], scale: [62, 65, 68, 69, 72, 74, 77, 80], lead: 'sine', pad: 'triangle', drums: 0, drip: true,
    mel: [7, -1, -1, -1, -1, -1, 4, -1, -1, -1, -1, -1, -1, -1, -1, -1, 6, -1, -1, -1, 2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1] },
  snow: { bpm: 84, chords: [[40, 43, 47], [36, 40, 43], [43, 47, 50], [38, 42, 45]], bass: [28, 24, 31, 26], scale: [76, 78, 79, 83, 86, 88, 91, 95], lead: 'sine', pad: 'triangle', drums: 0,
    mel: [0, 2, 4, 2, 5, 4, 2, -1, 1, 3, 5, 3, 6, 5, 3, -1, 2, 4, 6, 4, 7, 6, 4, -1, 3, 2, 1, 0, -1, -1, -1, -1] },
  desert: { bpm: 96, chords: [[50, 53, 57], [49, 53, 56], [50, 53, 57], [48, 51, 55]], bass: [38, 37, 38, 36], scale: [62, 63, 66, 67, 69, 70, 73, 74], lead: 'sawtooth', pad: 'triangle', drums: 2,
    mel: [0, 1, 2, 1, 0, -1, 3, -1, 4, 3, 2, 1, 2, -1, -1, -1, 4, 5, 6, 5, 4, -1, 3, -1, 2, 1, 2, 1, 0, -1, -1, -1] },
  sakura: { bpm: 76, chords: [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 43, 47]], bass: [33, 29, 31, 28], scale: [69, 71, 72, 76, 77, 81, 83, 84], lead: 'triangle', pad: 'sine', drums: 0,
    mel: [3, -1, 4, 3, 2, -1, 0, -1, 1, -1, 2, -1, 0, -1, -1, -1, 5, -1, 4, 3, 4, -1, 2, -1, 3, -1, 1, -1, 0, -1, -1, -1] },
  volcano: { bpm: 118, chords: [[40, 43, 47], [41, 44, 48], [40, 43, 47], [38, 42, 45]], bass: [28, 29, 28, 26], scale: [64, 65, 67, 68, 71, 72, 74, 76], lead: 'sawtooth', pad: 'sawtooth', drums: 3,
    mel: [0, -1, 0, 1, 3, -1, 2, -1, 0, -1, 0, 1, 4, -1, 3, -1, 5, -1, 4, 3, 2, -1, 1, -1, 0, -1, 1, 0, -1, -1, -1, -1] },
  sea: { bpm: 88, chords: [[43, 47, 50], [40, 43, 47], [36, 40, 43], [38, 42, 45]], bass: [31, 28, 24, 26], scale: [67, 69, 71, 74, 76, 79, 81, 83], lead: 'triangle', pad: 'triangle', drums: 1,
    mel: [2, -1, 3, 4, -1, 3, 2, -1, 1, -1, 2, 3, -1, -1, -1, -1, 4, -1, 5, 6, -1, 5, 4, -1, 3, -1, 2, 1, 0, -1, -1, -1] },
  boss: { bpm: 140, chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]], bass: [38, 34, 36, 33], scale: [62, 64, 65, 67, 69, 70, 73, 74], lead: 'sawtooth', pad: 'sawtooth', drums: 3,
    mel: [7, -1, 6, 7, 4, -1, 5, 6, 4, -1, 3, 4, 2, -1, 3, -1, 7, -1, 6, 7, 4, -1, 5, 6, 7, 6, 5, 4, 6, -1, 7, -1] }
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let verb = null, timer = 0, step = 0, next = 0, cur = null, wantTheme = null, switching = false;
function note(f, t, dur, type, vol, cut = 2400, toVerb = false) {
  const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
  o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.08, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(fl).connect(g).connect(duck); if (toVerb) g.connect(verb); o.start(t); o.stop(t + dur + .05);
}
function kick(t, v = .6) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .24); o.connect(g).connect(duck); o.start(t); o.stop(t + .3); }
function hat(t, v = .06) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(.15); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .05); s.connect(f).connect(g).connect(duck); s.start(t); s.stop(t + .15); }
function snare(t, v = .2) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(.3); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .18); s.connect(f).connect(g).connect(duck); s.start(t); s.stop(t + .3); }
function schedule() {
  const T = THEMES[cur]; if (!T) return;
  const st8 = 60 / T.bpm / 2;
  if (next < ctx.currentTime - .5) next = ctx.currentTime + .05; // selepas tab tidur
  while (next < ctx.currentTime + .2) {
    const s = step % 32, bar = Math.floor(s / 8), b = s % 8, t = next, ch = T.chords[bar];
    if (b === 0) for (const n of ch) note(mtof(n), t, st8 * 8.2, T.pad, .035, 1100, true);
    if (T.drums === 0) { if (b === 0 || b === 4) note(mtof(T.bass[bar]), t, st8 * 3.8, 'sine', .14, 400); }
    else if (b % 2 === 0) note(mtof(T.bass[bar] + (b === 6 ? 7 : 0)), t, st8 * 1.8, T.drums === 3 ? 'sawtooth' : 'triangle', .16, 700);
    if (T.drums >= 1 && (b === 0 || b === 4)) kick(t, T.drums === 3 ? .7 : .45);
    if (T.drums >= 2 && (b === 2 || b === 6)) snare(t, T.drums === 3 ? .22 : .12);
    if (T.drums >= 1) hat(t + (T.drums === 2 ? st8 * .5 : 0), T.drums === 3 ? .07 : .04);
    if (T.drums === 3 && b % 2) kick(t, .35);
    const m = T.mel[s]; if (m >= 0) note(mtof(T.scale[m]), t, st8 * (T.drums ? 1.6 : 3.2), T.lead, T.lead === 'sawtooth' ? .045 : .09, T.lead === 'sawtooth' ? 2600 : 3200, true);
    if (!T.drums && b % 2 === 0 && Math.random() < .45) note(mtof(T.scale[(Math.random() * 8) | 0] + 12), t + st8 * .5, st8 * 2, 'sine', .03, 5000, true);
    if (T.drip && Math.random() < .2) note(1800 + Math.random() * 1400, t + Math.random() * st8, .12, 'sine', .05, 6000, true);
    next += st8; step++;
  }
}
function startLoop() { if (!ctx || timer) return; cur = wantTheme; next = ctx.currentTime + .1; step = 0; timer = setInterval(schedule, 40); }
// tukar tema dengan pudar lembut
export function setTheme(name) {
  if (name === wantTheme) return; wantTheme = name;
  if (!ctx) return; if (!timer) { startLoop(); return; }
  if (switching) return; switching = true;
  const t = ctx.currentTime; duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(duck.gain.value, t); duck.gain.linearRampToValueAtTime(0, t + .6);
  setTimeout(() => { switching = false; if (!ctx) return; cur = wantTheme; step = 0; next = ctx.currentTime + .05; const t2 = ctx.currentTime; duck.gain.cancelScheduledValues(t2); duck.gain.setValueAtTime(0, t2); duck.gain.linearRampToValueAtTime(1, t2 + 1.2); }, 650);
}
export const currentTheme = () => wantTheme;
