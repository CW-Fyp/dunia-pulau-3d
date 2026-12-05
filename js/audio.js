// Kesan bunyi disintesis dengan WebAudio (tiada fail audio).
let ctx = null, master = null, on = true;
export function audioOn(v) { if (v !== undefined) { on = v; if (master) master.gain.value = on ? .5 : 0; } return on; }
export function unlockAudio() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = on ? .5 : 0; master.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { ctx = null; }
}
function tone(f, d, type = 'sine', v = .3, f2 = null, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(master); o.start(t); o.stop(t + d + .02);
}
function noise(d, f, v = .3, q = 1, f2 = null) {
  const t = ctx.currentTime, len = Math.max(1, Math.floor(ctx.sampleRate * d)), b = ctx.createBuffer(1, len, ctx.sampleRate), a = b.getChannelData(0);
  for (let i = 0; i < len; i++) a[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(fl).connect(g).connect(master); s.start(t);
}
export function sfx(name) {
  if (!ctx || !on) return;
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
      case 'coin': tone(1320 + Math.random() * 200, .09, 'square', .07, null); tone(1980, .12, 'sine', .08, null, .04); break;
      case 'buy': [660, 880, 1320].forEach((f, i) => tone(f, .14, 'square', .08, null, i * .05)); break;
      case 'potion': tone(400, .35, 'sine', .2, 900); noise(.3, 1500, .08, 2, 4000); break;
      case 'boom': tone(90, .45, 'sine', .45, 40); noise(.45, 700, .45, .6, 200); break;
      case 'skill': tone(520, .25, 'sawtooth', .1, 1040); noise(.25, 2500, .12, 1.5, 600); break;
      case 'shield': [523, 784, 1047].forEach((f, i) => tone(f, .5, 'sine', .14, f * 1.01, i * .03)); break;
      case 'quest': [784, 988, 1175, 1568].forEach((f, i) => tone(f, .25, 'triangle', .18, null, i * .08)); break;
      case 'deny': tone(200, .15, 'square', .08, 150); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .5, 'triangle', .22, null, i * .12)); break;
    }
  } catch (e) { }
}
