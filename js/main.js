// Pulau Kristal — gelung utama, kamera, kawalan, HUD, simpanan.
import * as THREE from '../vendor/three.module.min.js';
import { buildWorld, updateDayNight, ground, landPoint, rng, WATER, ISLAND_R } from './world.js';
import { Player, Slime, Particles } from './entities.js';
import { sfx, unlockAudio, audioOn } from './audio.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const SAVE = 'pulauKristal.v1', SETS = 'pulauKristal.set', TOTAL = 12, MAX_ENEMY = 26;
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const settings = Object.assign({ quality: 'high', sound: true }, load(SETS) || {});
audioOn(settings.sound);

// ---------- Renderer & babak ----------
const canvas = $('game');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('loadMsg').textContent = 'Peranti ini tidak menyokong WebGL.'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfe6ff, 70, 360);
const camera = new THREE.PerspectiveCamera(60, 1, .1, 2200);
const hemi = new THREE.HemisphereLight(0xffffff, 0x5a6b3a, .9); scene.add(hemi);
const dir = new THREE.DirectionalLight(0xffffff, 2.2); dir.castShadow = true;
Object.assign(dir.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 300 });
dir.shadow.bias = -.0004; dir.shadow.normalBias = .05;
scene.add(dir, dir.target);
const torch = new THREE.PointLight(0xffc27a, 0, 20, 1.6); scene.add(torch);
const L = { hemi, dir, fog: scene.fog };

let world, player, fx;
const G = {
  state: 'loading', enemies: [], boss: null, t: .1, crystals: 0, bossDone: false, bossSpawned: false,
  spawnT: 0, yaw: 0, pitch: .24, dist: isTouch ? 8.5 : 7.5, shake: 0, r: rng(Date.now() & 0xffff), sfx,
};

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix();
  $('rotateHint').classList.toggle('on', isTouch && G.state === 'play' && h > w);
}
addEventListener('resize', resize);

function applyQuality() {
  const hi = settings.quality === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? (isTouch ? 1.5 : 2) : (isTouch ? .85 : 1)));
  dir.castShadow = hi;
  const ms = hi ? (isTouch ? 1024 : 2048) : 512;
  if (dir.shadow.mapSize.x !== ms) { dir.shadow.mapSize.set(ms, ms); if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; } }
  if (world) world.grass.count = hi ? world.grassTotal : Math.floor(world.grassTotal * .35);
  $('btnQuality').textContent = 'Grafik: ' + (hi ? 'Tinggi' : 'Rendah');
  resize();
}

// ---------- UI kecil ----------
let toastTimer;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }
const floaters = [];
function floater(pos, text, color) {
  const el = document.createElement('div'); el.className = 'fl'; el.textContent = text; el.style.color = color; $('floaters').appendChild(el);
  floaters.push({ el, p: pos.clone(), t: 0 });
  if (floaters.length > 24) { const f = floaters.shift(); f.el.remove(); }
}
const proj = new THREE.Vector3();
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; f.p.y += dt * 1.6;
    proj.copy(f.p).project(camera);
    if (f.t > .9 || proj.z > 1) { f.el.remove(); floaters.splice(i, 1); continue; }
    f.el.style.left = (proj.x * .5 + .5) * innerWidth + 'px'; f.el.style.top = (-proj.y * .5 + .5) * innerHeight + 'px'; f.el.style.opacity = 1 - f.t / .9;
  }
}
function show(id, on) { $(id).classList.toggle('hidden', !on); }

// ---------- Simpan / muat ----------
function persist() { save(SAVE, { lvl: player.lvl, xp: player.xp, crystals: world.crystals.filter(c => c.taken).map(c => c.id), bossDone: G.bossDone }); }
function refreshQuest() {
  $('quest').innerHTML = G.bossDone ? 'Pulau selamat — teroka bebas' : G.crystals >= TOTAL ? 'Kalahkan <b>Raja Slime</b>!' : `Kumpul kristal: <b id="crys">${G.crystals}</b>/${TOTAL}`;
}

// ---------- Musuh ----------
function pickType(x, z) {
  const d = Math.hypot(x - world.start.x, z - world.start.z), k = G.r();
  if (d < 70) return k < .85 ? 'green' : 'blue';
  if (d < 150) return k < .45 ? 'green' : k < .85 ? 'blue' : 'purple';
  return k < .25 ? 'green' : k < .6 ? 'blue' : 'purple';
}
function spawnEnemy(far = 40) {
  for (let i = 0; i < 20; i++) {
    const p = landPoint(G.r, 0, 0, ISLAND_R * .9, 1.2);
    if (!p || Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < far || Math.hypot(p.x - world.start.x, p.z - world.start.z) < 18) continue;
    G.enemies.push(new Slime(scene, pickType(p.x, p.z), p)); return;
  }
}
G.summon = (at) => {
  for (let i = 0; i < 2; i++) { const p = landPoint(G.r, at.x, at.z, 8, 0); if (p) { G.enemies.push(new Slime(scene, 'green', p)); fx.burst(p, 0x5bd65b, 10, 4, 4); } }
};
const shockG = new THREE.RingGeometry(.8, 1.4, 40); shockG.rotateX(-Math.PI / 2);
const shocks = [];
G.shockwave = (at) => {
  sfx('slam'); G.shake = .9;
  const m = new THREE.Mesh(shockG, new THREE.MeshBasicMaterial({ color: 0xd9b8ff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.copy(at).y += .2; scene.add(m); shocks.push({ m, t: 0 });
  fx.burst(at, 0xb38bff, 30, 12, 4, .8, 1.6);
  const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
  if (d < 9 && player.pos.y - ground(player.pos.x, player.pos.z) < .8) { if (player.hurt(25, at, sfx)) G.onPlayerHurt(25); }
};
G.onPlayerHurt = (d) => { floater(player.pos.clone().setY(player.pos.y + 2.4), '-' + d, '#ff6b81'); G.shake = Math.max(G.shake, .35); };

function spawnBoss() {
  if (G.bossSpawned || G.bossDone) return;
  const ahead = new THREE.Vector3(player.pos.x + Math.sin(player.face) * 26, 0, player.pos.z + Math.cos(player.face) * 26);
  const p = landPoint(G.r, ahead.x, ahead.z, 18, 1.5) || landPoint(G.r, player.pos.x, player.pos.z, 30, 1.5) || player.pos.clone().add(new THREE.Vector3(10, 0, 0));
  G.boss = new Slime(scene, 'boss', p); G.enemies.push(G.boss); G.bossSpawned = true;
  fx.burst(p, 0x8a3cff, 50, 10, 10, 1.2, 2); sfx('slam'); G.shake = .6;
  toast('Raja Slime telah bangkit!', 3000); show('bossBar', true); refreshQuest();
}

function addXp(n) {
  player.xp += n;
  while (player.xp >= player.xpNeed) {
    player.xp -= player.xpNeed; player.setLevel(player.lvl + 1);
    sfx('level'); toast('Naik Level ' + player.lvl + '!'); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0xffd166, 30, 6, 8, 1);
  }
}

// ---------- Input ----------
const keys = new Set(), queued = { attack: false, jump: false, dash: false }, held = { attack: false };
addEventListener('keydown', (e) => {
  if (e.repeat) { keys.add(e.code); return; }
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') { if (G.state === 'play') pause(true); else if (G.state === 'pause') pause(false); }
  if (e.code === 'Space') queued.jump = true;
  if (e.code === 'KeyJ' || e.code === 'KeyK') queued.attack = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') queued.dash = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// joystick dinamik
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, base = $('joyBase'), knob = $('joyKnob'), R = 55;
$('joyZone').addEventListener('pointerdown', (e) => {
  if (joy.id !== null) return; e.preventDefault(); joy.id = e.pointerId; $('joyZone').setPointerCapture(e.pointerId);
  joy.ox = e.clientX; joy.oy = e.clientY; base.style.left = (e.clientX - 65) + 'px'; base.style.bottom = (innerHeight - e.clientY - 65) + 'px';
});
$('joyZone').addEventListener('pointermove', (e) => {
  if (e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
  joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
});
const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; base.style.left = base.style.bottom = ''; };
$('joyZone').addEventListener('pointerup', joyEnd); $('joyZone').addEventListener('pointercancel', joyEnd);

// seret kamera
const drag = { id: null, x: 0, y: 0, moved: 0, mouse: false };
canvas.addEventListener('pointerdown', (e) => {
  if (G.state !== 'play' || drag.id !== null) return;
  drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0; drag.mouse = e.pointerType === 'mouse';
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  const k = isTouch ? .0075 : .0055;
  G.yaw -= dx * k; G.pitch = Math.min(1.15, Math.max(.06, G.pitch + dy * k * .7));
});
const dragEnd = (e) => { if (e.pointerId !== drag.id) return; if (drag.mouse && drag.moved < 6 && e.button === 0) queued.attack = true; drag.id = null; };
canvas.addEventListener('pointerup', dragEnd); canvas.addEventListener('pointercancel', dragEnd);
canvas.addEventListener('wheel', (e) => { G.dist = Math.min(15, Math.max(4, G.dist + e.deltaY * .01)); e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

for (const [id, a] of [['bAttack', 'attack'], ['bJump', 'jump'], ['bDash', 'dash']]) {
  const b = $(id);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); queued[a] = true; if (a === 'attack') held.attack = true; b.classList.add('on'); });
  const up = (e) => { if (a === 'attack') held.attack = false; b.classList.remove('on'); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
}

const inp = { move: new THREE.Vector2(), attack: false, jump: false, dash: false };
inp.move = { x: 0, z: 0 };
function readInput() {
  const k = (c) => keys.has(c) ? 1 : 0;
  let fwd = -joy.y + k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
  let str = joy.x + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
  const l = Math.hypot(fwd, str); if (l > 1) { fwd /= l; str /= l; }
  const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
  inp.move.x = -s * fwd + c * str; inp.move.z = -c * fwd - s * str;
  inp.attack = queued.attack || held.attack || keys.has('KeyJ'); inp.jump = queued.jump; inp.dash = queued.dash;
  queued.attack = queued.jump = queued.dash = false;
}

// ---------- Aliran permainan ----------
function startGame(fresh) {
  unlockAudio();
  if (fresh) save(SAVE, null);
  const s = load(SAVE);
  player.setLevel(s?.lvl || 1); player.xp = s?.xp || 0;
  G.bossDone = !!s?.bossDone; G.crystals = 0;
  for (const c of world.crystals) { c.taken = !!s?.crystals?.includes(c.id); c.g.visible = !c.taken; if (c.taken) G.crystals++; }
  for (const e of G.enemies) e.dispose(scene); G.enemies = []; G.boss = null; G.bossSpawned = false; show('bossBar', false);
  player.revive(world.start); player.face = Math.PI; G.yaw = 0; G.pitch = .24;
  for (let i = 0; i < MAX_ENEMY; i++) spawnEnemy(35);
  refreshQuest(); persist();
  show('menu', false); show('hud', true); show('touch', isTouch); G.state = 'play'; resize();
  if (G.crystals >= TOTAL && !G.bossDone) setTimeout(spawnBoss, 1500);
  else toast(G.crystals ? 'Selamat kembali, Wira!' : 'Cari 12 kristal bercahaya!', 2600);
  if (isTouch) { try { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { } }
}
function pause(on) {
  if (on && G.state === 'play') { G.state = 'pause'; show('pause', true); persist(); }
  else if (!on && G.state === 'pause') { G.state = 'play'; show('pause', false); }
}
function toMenu() {
  persist(); G.state = 'menu'; show('pause', false); show('over', false); show('hud', false); show('touch', false); show('menu', true); refreshMenu(); resize();
}
function refreshMenu() { const s = load(SAVE); show('btnCont', !!s); if (s) $('saveLv').textContent = s.lvl; }
let overMode = 'dead';
function gameOver() { overMode = 'dead'; $('overTitle').textContent = 'Awak Tumbang!'; $('overText').textContent = 'Kristal yang dikumpul tetap selamat.'; $('btnRespawn').textContent = 'Bangkit Semula'; show('over', true); G.state = 'over'; }
function win() {
  G.bossDone = true; persist(); sfx('win'); overMode = 'win';
  $('overTitle').textContent = 'Pulau Diselamatkan!'; $('overText').textContent = `Raja Slime tewas. Level ${player.lvl}. Teruskan meneroka pulau sepuas hati.`;
  $('btnRespawn').textContent = 'Teroka Lagi'; show('bossBar', false); refreshQuest();
  setTimeout(() => { show('over', true); G.state = 'over'; }, 1200);
}
$('btnNew').onclick = () => startGame(true);
$('btnCont').onclick = () => startGame(false);
$('pauseBtn').onclick = () => pause(true);
$('btnResume').onclick = () => pause(false);
$('btnMenu').onclick = toMenu;
$('btnQuality').onclick = () => { settings.quality = settings.quality === 'high' ? 'low' : 'high'; save(SETS, settings); applyQuality(); };
$('btnSound').onclick = () => { settings.sound = !settings.sound; audioOn(settings.sound); save(SETS, settings); $('btnSound').textContent = 'Bunyi: ' + (settings.sound ? 'Hidup' : 'Mati'); };
$('btnSound').textContent = 'Bunyi: ' + (settings.sound ? 'Hidup' : 'Mati');
$('btnRespawn').onclick = () => {
  show('over', false); G.state = 'play';
  if (overMode === 'dead') { player.revive(world.start); G.yaw = 0; player.face = Math.PI; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// PWA: pasang & service worker
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show('btnInstall', true); });
$('btnInstall').onclick = async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) { } deferred = null; show('btnInstall', false); };
try { if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }

// ---------- Peta mini ----------
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const S = 240, k = S / 400, P = (v) => (v + 200) * k;
  mm.save(); mm.clearRect(0, 0, S, S); mm.beginPath(); mm.arc(S / 2, S / 2, S / 2, 0, 6.283); mm.clip();
  mm.drawImage(world.mapImg, 0, 0);
  mm.fillStyle = '#ff4d4d';
  for (const e of G.enemies) if (e.alive && e !== G.boss) { mm.fillRect(P(e.pos.x) - 2, P(e.pos.z) - 2, 4, 4); }
  for (const c of world.crystals) if (!c.taken) { mm.fillStyle = '#5ef2ff'; mm.beginPath(); mm.arc(P(c.x), P(c.z), 5, 0, 6.283); mm.fill(); mm.strokeStyle = '#fff'; mm.lineWidth = 1.5; mm.stroke(); }
  if (G.boss && G.boss.alive) { mm.fillStyle = '#b06bff'; mm.beginPath(); mm.arc(P(G.boss.pos.x), P(G.boss.pos.z), 8, 0, 6.283); mm.fill(); }
  const px = P(player.pos.x), pz = P(player.pos.z), f = player.face;
  mm.translate(px, pz); mm.rotate(-f); mm.fillStyle = '#fff'; mm.strokeStyle = '#000'; mm.lineWidth = 2;
  mm.beginPath(); mm.moveTo(0, 10); mm.lineTo(6, -6); mm.lineTo(0, -2); mm.lineTo(-6, -6); mm.closePath(); mm.stroke(); mm.fill();
  mm.restore();
}

// ---------- Kamera ----------
const camT = new THREE.Vector3(), tmp = new THREE.Vector3();
function updateCamera(dt) {
  camT.lerp(tmp.set(player.pos.x, player.pos.y + 1.7, player.pos.z), 1 - Math.exp(-dt * 10));
  const cp = Math.cos(G.pitch);
  camera.position.set(camT.x + Math.sin(G.yaw) * cp * G.dist, camT.y + Math.sin(G.pitch) * G.dist, camT.z + Math.cos(G.yaw) * cp * G.dist);
  const gy = Math.max(ground(camera.position.x, camera.position.z), WATER) + .9; if (camera.position.y < gy) camera.position.y = gy;
  if (G.shake > 0) { const s = G.shake * .5; camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; G.shake = Math.max(0, G.shake - dt * 2.5); }
  camera.lookAt(camT.x, camT.y + .9, camT.z);
}

// ---------- Tempur & kutip ----------
const fwd = new THREE.Vector3();
function combat() {
  if (player.attackT >= .3 && player.attackT < 1 && !player.didHit) {
    player.didHit = true;
    for (const e of G.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d > 2.7 + e.T.size || Math.abs(e.pos.y - player.pos.y) > 2.5 + e.T.size) continue;
      let da = Math.atan2(dx, dz) - player.face; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 1.25 && d > e.T.size + .6) continue;
      const dmg = Math.round(player.dmg * 10) / 10, crit = Math.random() < .12, real = crit ? dmg * 2 : dmg;
      e.hit(real, player.pos); sfx('hit'); G.shake = Math.max(G.shake, .18);
      const top = e.pos.clone(); top.y += e.T.size * 2;
      floater(top, (crit ? 'KRITIKAL ' : '') + Math.round(real * 10), crit ? '#ffd166' : '#ffffff');
      fx.burst(top.setY(e.pos.y + e.T.size), e.T.color, 8, 5, 4, .5);
      if (!e.alive) {
        sfx('kill'); fx.burst(e.pos.clone().setY(e.pos.y + e.T.size), e.T.color, 26, 8, 7, .9, 1.4);
        floater(e.pos.clone().setY(e.pos.y + e.T.size * 2 + .6), '+' + e.T.xp + ' XP', '#ffd166'); addXp(e.T.xp); persist();
        if (e === G.boss) win();
      }
    }
  }
}
function pickups(dt, now) {
  for (const c of world.crystals) {
    if (c.taken) continue;
    c.gem.rotation.y += dt * 1.5; c.gem.position.y = 1.6 + Math.sin(now / 500 + c.id) * .25;
    if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 2 && Math.abs(player.pos.y - ground(c.x, c.z)) < 3) {
      c.taken = true; c.g.visible = false; G.crystals++;
      sfx('pickup'); fx.burst(c.g.position.clone().setY(c.g.position.y + 1.6), 0x5ef2ff, 34, 6, 8, 1.1, 1.3);
      addXp(15); refreshQuest(); persist();
      if (G.crystals >= TOTAL) { toast('Semua kristal dikumpul!', 2200); setTimeout(spawnBoss, 2200); } else toast('Kristal ' + G.crystals + '/' + TOTAL, 1400);
    }
  }
}

// ---------- Gelung ----------
let last = performance.now(), frameN = 0, fpsAcc = 0, fpsN = 0, autoLowered = false, menuA = 0;
function hud() {
  $('hpFill').style.width = (player.hp / player.maxHp * 100) + '%';
  $('hpText').textContent = Math.ceil(player.hp) + '/' + player.maxHp;
  $('xpFill').style.width = (player.xp / player.xpNeed * 100) + '%';
  $('lvl').textContent = player.lvl;
  if (G.boss) $('bossFill').style.width = Math.max(0, G.boss.hp / G.boss.T.hp * 100) + '%';
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; frameN++;
  if (!world) return;
  const playing = G.state === 'play';
  if (playing || G.state === 'menu') G.t = (G.t + dt / 300) % 1;
  const dn = updateDayNight(world, G.t, L);
  world.water.material.uniforms.uTime.value = now / 1000;
  for (const c of world.clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 380) c.position.x = -380; }

  if (playing) {
    readInput();
    player.update(dt, inp, world, fx, sfx);
    combat();
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      if (Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) > 120 && e !== G.boss) { e.root.visible = false; continue; }
      e.root.visible = true;
      if (!e.update(dt, player, G)) { e.dispose(scene); G.enemies.splice(i, 1); }
    }
    pickups(dt, now);
    G.spawnT -= dt; if (G.spawnT <= 0) { G.spawnT = 5; if (G.enemies.filter(e => e !== G.boss).length < MAX_ENEMY) spawnEnemy(45); }
    if (player.dead && G.state === 'play') { G.state = 'dying'; setTimeout(gameOver, 1300); }
    updateCamera(dt); hud();
    if (frameN % 4 === 0) drawMinimap();
    // auto turun grafik jika terlalu perlahan
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 5) { const fps = fpsN / fpsAcc; fpsAcc = fpsN = 0; if (fps < 24 && settings.quality === 'high' && !autoLowered) { autoLowered = true; settings.quality = 'low'; applyQuality(); toast('Grafik ditukar ke Rendah supaya lancar', 2500); } }
  } else if (G.state === 'dying') { player.update(dt, inp, world, fx, sfx); updateCamera(dt); }
  else if (G.state === 'menu') {
    menuA += dt * .05; const r = 150;
    camera.position.set(Math.sin(menuA) * r, 55, Math.cos(menuA) * r); camera.lookAt(0, 8, 0);
  }
  for (let i = shocks.length - 1; i >= 0; i--) { const s = shocks[i]; s.t += dt; const k = 1 + s.t * 16; s.m.scale.set(k, 1, k); s.m.material.opacity = Math.max(0, .9 - s.t * 1.8); if (s.t > .5) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); } }
  fx.update(dt); updateFloaters(dt);
  // cahaya & bayang ikut pemain
  const focus = G.state === 'menu' ? tmp.set(0, 0, 0) : player.pos;
  const sd = dir.position.clone();
  dir.position.copy(focus).addScaledVector(sd, 140); dir.target.position.copy(focus); dir.target.updateMatrixWorld();
  torch.position.copy(player.pos).lerp(camera.position, .35); torch.position.y += 1.5; torch.intensity = dn.night * 40;
  world.sky.grp.position.copy(camera.position);
  renderer.render(scene, camera);
}

// ---------- Mula ----------
resize(); applyQuality();
requestAnimationFrame(frame);
setTimeout(() => {
  try {
    world = buildWorld(scene, { grass: isTouch ? 2600 : 5200 });
    G.world = world; fx = new Particles(scene); player = new Player(scene); player.pos.copy(world.start); player.face = Math.PI;
    applyQuality(); refreshMenu(); G.state = 'menu';
    renderer.compile(scene, camera);
    $('loadMsg').textContent = isTouch ? 'Tip: main dalam mod landskap.' : 'Sedia. Selamat bermain!';
  } catch (e) { $('loadMsg').textContent = 'Ralat memuatkan: ' + e.message; console.error(e); }
}, 30);

// untuk ujian automatik
window.__game = { G, get player() { return player; }, get world() { return world; }, startGame };
