// Pulau Kristal — gelung utama, kamera, kawalan, HUD, kedai, misi, simpanan.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { buildWorld, updateDayNight, ground, landPoint, rng, WATER, ISLAND_R, SWAY, nearObstacles, inVillage } from './world.js';
import { Player, Slime, Particles, Coins, Fireballs, NPC } from './entities.js';
import { WEAPONS, SKILLS, POTIONS, OUTFITS, QUEST_POOL, COIN_DROP, START_COINS } from './items.js';
import { sfx, unlockAudio, audioOn } from './audio.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const SAVE = 'pulauKristal.v2', SAVE_V1 = 'pulauKristal.v1', SETS = 'pulauKristal.set', TOTAL = 12, MAX_ENEMY = 26, TALK_R = 4.8;
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const settings = Object.assign({ quality: 'high', sound: true }, load(SETS) || {});
audioOn(settings.sound);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------- Simpanan ----------
const DEF = () => ({ lvl: 1, xp: 0, crystals: [], bossDone: false, coins: START_COINS, weapons: ['kayu'], weapon: 'kayu', skills: [], potions: { hp: 1, mp: 0 }, outfits: ['merah'], outfit: 'merah', daily: null });
function loadSave() {
  const s = load(SAVE); if (s) return Object.assign(DEF(), s);
  const v1 = load(SAVE_V1); if (v1) return Object.assign(DEF(), { lvl: v1.lvl || 1, xp: v1.xp || 0, crystals: v1.crystals || [], bossDone: !!v1.bossDone });
  return null;
}
let S = DEF();

// ---------- Renderer, babak, bloom ----------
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
const villageLight = new THREE.PointLight(0xffa64a, 0, 34, 1.4); scene.add(villageLight);
const L = { hemi, dir, fog: scene.fog };
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .45, .85); composer.addPass(bloom);
composer.addPass(new OutputPass());

let world, player, fx, coins, fireballs, npcs = [];
const G = {
  state: 'loading', enemies: [], boss: null, t: .1, crystals: 0, bossDone: false, bossSpawned: false,
  spawnT: 0, yaw: 0, tyaw: 0, pitch: .24, tpitch: .24, dist: 8, tdist: isTouch ? 8.5 : 7.5, lastDrag: -9, shake: 0, r: rng(Date.now() & 0xffff), sfx,
  cd: { spin: 0, fire: 0, shield: 0 }, nearNpc: null, dirty: false, saveT: 0, coinSfxT: 0, bloomOn: true
};

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  $('rotateHint').classList.toggle('on', isTouch && G.state === 'play' && h > w);
}
addEventListener('resize', resize);

function applyQuality() {
  const hi = settings.quality === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? (isTouch ? 1.5 : 2) : (isTouch ? .85 : 1)));
  dir.castShadow = hi; G.bloomOn = hi;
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
function floater(pos, text, color, crit) {
  const el = document.createElement('div'); el.className = 'fl' + (crit ? ' crit' : ''); el.textContent = text; el.style.color = color; $('floaters').appendChild(el);
  floaters.push({ el, p: pos.clone(), t: 0, dx: (Math.random() - .5) * .8 });
  if (floaters.length > 28) { const f = floaters.shift(); f.el.remove(); }
}
const proj = new THREE.Vector3();
function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i]; f.t += dt; f.p.y += dt * (2.2 - f.t * 2); f.p.x += f.dx * dt;
    proj.copy(f.p).project(camera);
    if (f.t > .9 || proj.z > 1) { f.el.remove(); floaters.splice(i, 1); continue; }
    const sc = f.t < .12 ? .6 + f.t / .12 * .6 : 1.2 - Math.min(.2, (f.t - .12));
    f.el.style.left = (proj.x * .5 + .5) * innerWidth + 'px'; f.el.style.top = (-proj.y * .5 + .5) * innerHeight + 'px';
    f.el.style.opacity = 1 - Math.max(0, f.t - .5) / .4; f.el.style.transform = `translate(-50%,-50%) scale(${sc})`;
  }
}
function show(id, on) { $(id).classList.toggle('hidden', !on); }
function popCoins() { const c = document.querySelector('.hud-left .coins'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }

// ---------- Simpan ----------
function persist() {
  if (!player || !world) return;
  S.lvl = player.lvl; S.xp = player.xp; S.crystals = world.crystals.filter(c => c.taken).map(c => c.id); S.bossDone = G.bossDone;
  save(SAVE, S); G.dirty = false;
}
function refreshQuest() {
  $('quest').innerHTML = G.bossDone ? 'Pulau selamat — teroka bebas' : G.crystals >= TOTAL ? 'Kalahkan <b>Raja Slime</b>!' : `Kumpul kristal: <b>${G.crystals}</b>/${TOTAL}`;
}

// ---------- Misi harian ----------
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const hashStr = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
function ensureDaily() {
  const t = today(); if (S.daily && S.daily.date === t) return;
  const r = rng(hashStr(t)), remain = TOTAL - G.crystals;
  const pool = QUEST_POOL.filter(q => (!q.needSkill || S.skills.length) && (!q.needCrystal || remain >= q.needCrystal)).map(q => q.id);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  S.daily = { date: t, ids: pool.slice(0, 3), prog: {}, claimed: [] }; G.dirty = true;
}
const Q = (id) => QUEST_POOL.find(q => q.id === id);
const qDone = (id) => (S.daily.prog[id] || 0) >= Q(id).n;
function questProgress(type, what, n = 1) {
  ensureDaily();
  for (const id of S.daily.ids) {
    const q = Q(id); if (!q || q.type !== type || S.daily.claimed.includes(id)) continue;
    if (type === 'kill' && q.what !== 'any' && q.what !== what) continue;
    const before = S.daily.prog[id] || 0; if (before >= q.n) continue;
    S.daily.prog[id] = Math.min(q.n, before + n);
    if (S.daily.prog[id] >= q.n) { toast('Misi selesai! Tuntut di Tok Penghulu', 2600); sfx('quest'); }
  }
  G.dirty = true; renderTracker();
}
function renderTracker() {
  if (!S.daily) { $('tracker').innerHTML = ''; return; }
  $('tracker').innerHTML = S.daily.ids.filter(id => !S.daily.claimed.includes(id)).map(id => {
    const q = Q(id), p = S.daily.prog[id] || 0, d = p >= q.n;
    return `<li class="${d ? 'done' : ''}"><span>${q.text}</span><b>${d ? 'Tuntut!' : p + '/' + q.n}</b></li>`;
  }).join('');
  const claimable = S.daily.ids.some(id => qDone(id) && !S.daily.claimed.includes(id));
  const elder = npcs.find(n => n.role === 'elder'); if (elder) elder.mark.visible = claimable;
}

// ---------- Kedai ----------
const ICON = {
  sword: (c) => `<svg viewBox="0 0 24 24" style="color:${c}"><path d="M4 20l3-3m0 0l9-9 3-4-4 3-9 9m1 1l-2-2m10-6l3 3"/></svg>`,
  spin: '<svg viewBox="0 0 24 24" style="color:#c9a7ff"><path d="M12 4a8 8 0 1 1-7.4 5M4 4v5h5"/></svg>',
  fire: '<svg viewBox="0 0 24 24" style="color:#ff9a4a"><path d="M12 21c4 0 6-3 6-6 0-4-4-6-4-10-2 2-3 4-3 6-1-1-2-2-2-3-2 2-3 4-3 7 0 3 2 6 6 6z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" style="color:#7ff6ff"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/></svg>'
};
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const price = (p) => `<span class="coin"></span>${p}`;
let shopTab = 'weapons';
function renderShop() {
  $('shopCoins').textContent = S.coins;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === shopTab));
  let html = '';
  if (shopTab === 'weapons') html = WEAPONS.map(w => {
    const own = S.weapons.includes(w.id), eq = S.weapon === w.id;
    const btn = eq ? `<button class="buy eqd" disabled>Sedang digunakan</button>` : own ? `<button class="buy own" data-act="equip" data-id="${w.id}">Guna</button>` : `<button class="buy" data-act="buy" data-id="${w.id}" ${S.coins < w.price ? 'disabled' : ''}>Beli ${price(w.price)}</button>`;
    return `<div class="card ${eq ? 'eq' : ''}"><div class="ic">${ICON.sword(hex(w.blade))}</div><h4>${w.name}</h4><p>${w.desc}</p>${btn}</div>`;
  }).join('');
  if (shopTab === 'skills') html = SKILLS.map(s => {
    const own = S.skills.includes(s.id);
    const btn = own ? `<button class="buy own" disabled>Dimiliki · kekunci ${s.key}</button>` : `<button class="buy" data-act="buy" data-id="${s.id}" ${S.coins < s.price ? 'disabled' : ''}>Beli ${price(s.price)}</button>`;
    return `<div class="card"><div class="ic">${ICON[s.icon]}</div><h4>${s.name}</h4><p>${s.desc} Mana ${s.mana}, rehat ${s.cd}s.</p>${btn}</div>`;
  }).join('');
  if (shopTab === 'potions') html = POTIONS.map(p => {
    const n = S.potions[p.id] || 0, full = n >= 9;
    return `<div class="card"><div class="ic"><span class="flask ${p.id}"></span></div><h4>${p.name}</h4><p>${p.desc} Ada: ${n}</p><button class="buy" data-act="buy" data-id="${p.id}" ${S.coins < p.price || full ? 'disabled' : ''}>${full ? 'Penuh' : 'Beli ' + price(p.price)}</button></div>`;
  }).join('');
  if (shopTab === 'outfits') html = OUTFITS.map(o => {
    const own = S.outfits.includes(o.id), eq = S.outfit === o.id;
    const btn = eq ? `<button class="buy eqd" disabled>Sedang dipakai</button>` : own ? `<button class="buy own" data-act="equip" data-id="${o.id}">Pakai</button>` : `<button class="buy" data-act="buy" data-id="${o.id}" ${S.coins < o.price ? 'disabled' : ''}>Beli ${price(o.price)}</button>`;
    const sw = `<div style="width:34px;height:40px;border-radius:8px;background:linear-gradient(90deg,${hex(o.tunic)} 50%,${hex(o.cape)} 50%);box-shadow:inset 0 -10px 0 ${hex(o.pants)}"></div>`;
    return `<div class="card ${eq ? 'eq' : ''}"><div class="ic">${sw}</div><h4>${o.name}</h4><p>${o.desc}</p>${btn}</div>`;
  }).join('');
  $('shopList').innerHTML = html;
}
function buy(id) {
  const item = WEAPONS.find(x => x.id === id) || SKILLS.find(x => x.id === id) || POTIONS.find(x => x.id === id) || OUTFITS.find(x => x.id === id);
  if (!item || S.coins < item.price) { sfx('deny'); return; }
  if (POTIONS.includes(item)) { if ((S.potions[id] || 0) >= 9) return; S.potions[id] = (S.potions[id] || 0) + 1; $('shopTalk').textContent = '"Simpan baik-baik, mungkin selamatkan nyawa!"'; }
  else if (WEAPONS.includes(item)) { S.weapons.push(id); S.weapon = id; player.setWeapon(id); $('shopTalk').textContent = `"${item.name}! Pilihan seorang wira."`; fx.burst(player.pos.clone().setY(player.pos.y + 1.5), item.trail, 24, 4, 5, .8, 1, 8, 2); }
  else if (SKILLS.includes(item)) { S.skills.push(id); $('shopTalk').textContent = `"Kuasa ${item.name} kini milik awak. Guna dengan bijak."`; }
  else { S.outfits.push(id); S.outfit = id; player.setOutfit(id); $('shopTalk').textContent = '"Segak! Macam pahlawan dalam hikayat."'; }
  S.coins -= item.price; sfx('buy'); persist(); renderShop(); refreshSkillButtons(); hud(true);
}
function equip(id) {
  if (WEAPONS.some(w => w.id === id) && S.weapons.includes(id)) { S.weapon = id; player.setWeapon(id); }
  if (OUTFITS.some(o => o.id === id) && S.outfits.includes(id)) { S.outfit = id; player.setOutfit(id); }
  sfx('coin'); persist(); renderShop();
}
$('shopList').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; if (b.dataset.act === 'buy') buy(b.dataset.id); else equip(b.dataset.id); });
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { shopTab = b.dataset.tab; renderShop(); }));

// ---------- Tok Penghulu ----------
function renderElder() {
  ensureDaily();
  $('elderTalk').textContent = G.bossDone ? '"Terima kasih, wira! Pulau kita aman semula. Teruskan bantu orang kampung."'
    : G.bossSpawned ? '"Raja Slime sudah bangkit! Kalahkan dia sebelum pulau ini musnah!"'
      : `"Kristal suci bertaburan di seluruh pulau. Kumpul kesemuanya, wira. Sudah ${G.crystals} daripada ${TOTAL}."`;
  $('dailyList').innerHTML = S.daily.ids.map(id => {
    const q = Q(id), p = S.daily.prog[id] || 0, cl = S.daily.claimed.includes(id), d = p >= q.n;
    return `<div class="q"><div><b>${q.text}</b> <span class="tiny">· ganjaran ${q.reward} syiling</span></div>
      <button data-claim="${id}" ${!d || cl ? 'disabled' : ''}>${cl ? 'Dituntut' : d ? 'Tuntut +' + q.reward : p + '/' + q.n}</button>
      <div class="bar"><i style="width:${p / q.n * 100}%"></i></div></div>`;
  }).join('');
}
$('dailyList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-claim]'); if (!b || b.disabled) return;
  const id = b.dataset.claim, q = Q(id); if (!qDone(id) || S.daily.claimed.includes(id)) return;
  S.daily.claimed.push(id); S.coins += q.reward; sfx('quest'); popCoins();
  fx.burst(player.pos.clone().setY(player.pos.y + 1.5), 0xffcf3a, 24, 4, 6, .9, 1, 10, 2);
  persist(); renderElder(); renderTracker(); hud(true);
});

function openNpc(n) {
  if (!n || G.state !== 'play') return;
  G.state = 'ui'; show('talkBtn', false);
  if (n.role === 'merchant') { $('shopTalk').textContent = '"Selamat datang! Barang baik, harga patut."'; renderShop(); show('shop', true); }
  else { renderElder(); show('elder', true); }
}
function closeUi() { show('shop', false); show('elder', false); if (G.state === 'ui') G.state = 'play'; }
$('shopClose').onclick = closeUi; $('elderClose').onclick = closeUi;
$('talkBtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); openNpc(G.nearNpc); });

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
    if (!p || Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < far || inVillage(p.x, p.z, 10)) continue;
    G.enemies.push(new Slime(scene, pickType(p.x, p.z), p)); return;
  }
}
G.summon = (at) => { for (let i = 0; i < 2; i++) { const p = landPoint(G.r, at.x, at.z, 8, 0); if (p) { G.enemies.push(new Slime(scene, 'green', p)); fx.burst(p, 0x5bd65b, 10, 4, 4); } } };
const shockG = new THREE.RingGeometry(.8, 1.4, 40); shockG.rotateX(-Math.PI / 2);
const shocks = [];
function ring(at, color, grow = 16, life = .5) {
  const m = new THREE.Mesh(shockG, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.position.copy(at); m.position.y += .2; scene.add(m); shocks.push({ m, t: 0, grow, life });
}
G.shockwave = (at) => {
  sfx('slam'); G.shake = .9; ring(at, 0xb38bff);
  fx.burst(at, 0xb38bff, 30, 12, 4, .8, 1.6, 14, 1.5);
  const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
  if (d < 9 && player.pos.y - ground(player.pos.x, player.pos.z) < .8 && player.shieldT <= 0) { if (player.hurt(25, at, sfx)) G.onPlayerHurt(25); }
};
G.onPlayerHurt = (d) => { floater(player.pos.clone().setY(player.pos.y + 2.4), '-' + d, '#ff6b81'); G.shake = Math.max(G.shake, .35); };

function spawnBoss() {
  if (G.bossSpawned || G.bossDone) return;
  const ahead = new THREE.Vector3(player.pos.x + Math.sin(player.face) * 26, 0, player.pos.z + Math.cos(player.face) * 26);
  const p = landPoint(G.r, ahead.x, ahead.z, 18, 1.5) || landPoint(G.r, player.pos.x, player.pos.z, 40, 1.5) || landPoint(G.r, 0, 0, 120, 2);
  G.boss = new Slime(scene, 'boss', p); G.enemies.push(G.boss); G.bossSpawned = true;
  fx.burst(p, 0x8a3cff, 50, 10, 10, 1.2, 2, 14, 2); sfx('slam'); G.shake = .6;
  toast('Raja Slime telah bangkit!', 3000); show('bossBar', true); refreshQuest();
}
function addXp(n) {
  player.xp += n;
  while (player.xp >= player.xpNeed) {
    player.xp -= player.xpNeed; player.setLevel(player.lvl + 1);
    sfx('level'); toast('Naik Level ' + player.lvl + '!'); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0xffd166, 36, 6, 8, 1, 1, 10, 2); ring(player.pos, 0xffd166, 12, .6);
  }
}

// ---------- Tempur ----------
function hitEnemy(e, mult, kb = 1) {
  if (!e.alive) return;
  const crit = Math.random() < .12, real = player.dmg * mult * (crit ? 2 : 1);
  e.hit(real, player.pos, kb); sfx('hit'); G.shake = Math.max(G.shake, crit ? .3 : .16);
  const top = e.pos.clone(); top.y += e.T.size * 2;
  floater(top, (crit ? 'KRITIKAL ' : '') + Math.round(real * 10), crit ? '#ffd166' : '#ffffff', crit);
  fx.burst(e.pos.clone().setY(e.pos.y + e.T.size), e.T.color, 8, 5, 4, .5, 1, 14, 1.5);
  fx.burst(e.pos.clone().setY(e.pos.y + e.T.size), player.weapon.trail, 5, 7, 3, .25, .7, 0, 2.5);
  if (!e.alive) onKill(e);
}
function onKill(e) {
  sfx('kill'); fx.burst(e.pos.clone().setY(e.pos.y + e.T.size), e.T.color, 26, 8, 7, .9, 1.4, 14, 1.5);
  floater(e.pos.clone().setY(e.pos.y + e.T.size * 2 + .6), '+' + e.T.xp + ' XP', '#ffd166'); addXp(e.T.xp);
  const [a, b] = COIN_DROP[e.type]; coins.spawn(e.pos, a + Math.floor(Math.random() * (b - a + 1)));
  questProgress('kill', e.type === 'boss' ? 'any' : e.type);
  if (e === G.boss) win();
  G.dirty = true;
}
function resolveEvents() {
  for (const ev of player.events) {
    if (ev.type === 'swing') sfx('swing');
    if (ev.type === 'arc') {
      for (const e of G.enemies) {
        if (!e.alive) continue;
        const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z, d = Math.hypot(dx, dz);
        if (d > ev.range + e.T.size || Math.abs(e.pos.y - player.pos.y) > 2.5 + e.T.size) continue;
        const da = wrap(Math.atan2(dx, dz) - player.face);
        if (Math.abs(da) > ev.arc && d > e.T.size + .6) continue;
        hitEnemy(e, ev.mult, ev.slam ? 1.6 : 1);
      }
      if (ev.slam) { const p = player.pos.clone(); p.x += Math.sin(player.face) * 2; p.z += Math.cos(player.face) * 2; p.y = ground(p.x, p.z); ring(p, player.weapon.trail, 8, .35); fx.burst(p, 0xd9cfae, 14, 5, 3, .5); G.shake = Math.max(G.shake, .3); }
    }
    if (ev.type === 'radius') {
      for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < ev.range + e.T.size) hitEnemy(e, ev.mult, 1.4);
      ring(player.pos, player.weapon.trail, 10, .35);
    }
  }
  player.events.length = 0;
}
function explode(p) {
  sfx('boom'); G.shake = Math.max(G.shake, .5); ring(p, 0xff7a2f, 12, .45);
  fx.burst(p, 0xff7a2f, 30, 9, 6, .8, 1.4, 8, 2.5); fx.burst(p, 0xffd166, 16, 6, 8, .6, 1, 8, 3);
  for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 3.6 + e.T.size) hitEnemy(e, 3, 1.6);
}

// ---------- Kuasa & ubat ----------
function useSkill(id) {
  if (G.state !== 'play' || player.dead || !S.skills.includes(id)) return;
  const s = SKILLS.find(x => x.id === id);
  if (G.cd[id] > 0) return;
  if (player.mana < s.mana) { toast('Mana tak cukup', 900); sfx('deny'); return; }
  player.mana -= s.mana; G.cd[id] = s.cd; questProgress('skill');
  if (id === 'spin') { player.spin(); sfx('skill'); }
  if (id === 'fire') {
    player.cast(); sfx('skill');
    let d = new THREE.Vector3(Math.sin(player.face), 0, Math.cos(player.face)), best = null, bd = 26;
    for (const e of G.enemies) { if (!e.alive) continue; const v = e.pos.clone().sub(player.pos); const l = Math.hypot(v.x, v.z); if (l < bd && Math.abs(wrap(Math.atan2(v.x, v.z) - player.face)) < .8) { bd = l; best = e; } }
    const from = player.pos.clone().add(new THREE.Vector3(Math.sin(player.face) * .9, 1.4, Math.cos(player.face) * .9));
    if (best) { d = best.pos.clone().add(new THREE.Vector3(0, best.T.size, 0)).sub(from).normalize(); player.face = Math.atan2(d.x, d.z); }
    fireballs.launch(from, d);
  }
  if (id === 'shield') {
    player.shield(); sfx('shield'); ring(player.pos, 0x5ef2ff, 12, .5); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0x5ef2ff, 24, 6, 5, .7, 1, 6, 2.5);
    for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 5 + e.T.size) { e.hit(0, player.pos, 1.8); }
  }
}
function usePotion(id) {
  if (G.state !== 'play' || player.dead) return;
  if (!(S.potions[id] > 0)) { toast(id === 'hp' ? 'Tiada Ubat Nyawa — beli di Pak Dagang' : 'Tiada Ubat Mana — beli di Pak Dagang', 1400); sfx('deny'); return; }
  if (id === 'hp' && player.hp >= player.maxHp) return; if (id === 'mp' && player.mana >= player.maxMana) return;
  S.potions[id]--; sfx('potion');
  if (id === 'hp') { const h = Math.round(player.maxHp * .6); player.hp = Math.min(player.maxHp, player.hp + h); floater(player.pos.clone().setY(player.pos.y + 2.4), '+' + h, '#7dff9a'); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0xff6b81, 20, 3, 5, .8, .8, -3, 2); }
  else { player.mana = player.maxMana; fx.burst(player.pos.clone().setY(player.pos.y + 1), 0x6b9bff, 20, 3, 5, .8, .8, -3, 2); }
  G.dirty = true; hud(true);
}
function refreshSkillButtons() { for (const s of SKILLS) show('sk_' + s.id, isTouch && S.skills.includes(s.id)); }

// ---------- Input ----------
const keys = new Set(), queued = { attack: false, jump: false, dash: false };
addEventListener('keydown', (e) => {
  keys.add(e.code); if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (G.state === 'play') pause(true); else if (G.state === 'pause') pause(false); else if (G.state === 'ui') closeUi(); }
  if (G.state !== 'play') return;
  if (e.code === 'Space') queued.jump = true;
  if (e.code === 'KeyJ' || e.code === 'KeyK') queued.attack = true;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') queued.dash = true;
  if (e.code === 'Digit1') useSkill('spin'); if (e.code === 'Digit2') useSkill('fire'); if (e.code === 'Digit3') useSkill('shield');
  if (e.code === 'KeyQ') usePotion('hp'); if (e.code === 'KeyR') usePotion('mp');
  if (e.code === 'KeyE') openNpc(G.nearNpc);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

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

// seret kamera + cubit zum
const ptrs = new Map(); let pinch = null, dragMoved = 0, dragMouse = false;
canvas.addEventListener('pointerdown', (e) => {
  if (G.state !== 'play') return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
  dragMoved = 0; dragMouse = e.pointerType === 'mouse';
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: G.tdist }; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; dragMoved += Math.abs(dx) + Math.abs(dy);
  if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); G.tdist = Math.min(15, Math.max(4, pinch.dist * pinch.d / Math.max(20, d))); return; }
  const k = isTouch ? .0075 : .0055;
  G.tyaw -= dx * k; G.tpitch = Math.min(1.15, Math.max(.04, G.tpitch + dy * k * .7)); G.lastDrag = performance.now() / 1000;
});
const ptrEnd = (e) => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (dragMouse && dragMoved < 6 && e.button === 0) queued.attack = true; };
canvas.addEventListener('pointerup', ptrEnd); canvas.addEventListener('pointercancel', ptrEnd);
canvas.addEventListener('wheel', (e) => { G.tdist = Math.min(15, Math.max(4, G.tdist + e.deltaY * .01)); e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const press = (id, fn) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); b.classList.add('on'); }); const up = () => b.classList.remove('on'); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); };
let holdAttack = false;
press('bAttack', () => { queued.attack = true; holdAttack = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('bAttack').addEventListener(ev, () => { holdAttack = false; });
press('bJump', () => { queued.jump = true; }); press('bDash', () => { queued.dash = true; });
for (const s of SKILLS) press('sk_' + s.id, () => useSkill(s.id));
press('potHp', () => usePotion('hp')); press('potMp', () => usePotion('mp'));

const inp = { move: { x: 0, z: 0 }, jump: false, dash: false };
function readInput() {
  const k = (c) => keys.has(c) ? 1 : 0;
  let fwd = -joy.y + k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
  let str = joy.x + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
  const l = Math.hypot(fwd, str); if (l > 1) { fwd /= l; str /= l; }
  const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
  inp.move.x = -s * fwd + c * str; inp.move.z = -c * fwd - s * str;
  if (queued.attack || holdAttack || keys.has('KeyJ')) player.attack();
  inp.jump = queued.jump; inp.dash = queued.dash;
  queued.attack = queued.jump = queued.dash = false;
}

// ---------- Aliran permainan ----------
function startGame(fresh) {
  unlockAudio();
  S = fresh ? DEF() : (loadSave() || DEF());
  player.setLevel(S.lvl); player.xp = S.xp; player.setWeapon(S.weapon); player.setOutfit(S.outfit);
  G.bossDone = !!S.bossDone; G.crystals = 0;
  for (const c of world.crystals) { c.taken = S.crystals.includes(c.id); c.g.visible = !c.taken; if (c.taken) G.crystals++; }
  for (const e of G.enemies) e.dispose(scene); G.enemies = []; G.boss = null; G.bossSpawned = false; show('bossBar', false);
  G.cd = { spin: 0, fire: 0, shield: 0 };
  player.revive(world.start); player.face = Math.PI; G.yaw = G.tyaw = 0; G.pitch = G.tpitch = .24;
  for (let i = 0; i < MAX_ENEMY; i++) spawnEnemy(35);
  ensureDaily(); refreshQuest(); renderTracker(); refreshSkillButtons(); persist(); hud(true);
  show('menu', false); show('hud', true); show('touch', isTouch); G.state = 'play'; resize();
  if (G.crystals >= TOTAL && !G.bossDone) setTimeout(spawnBoss, 1500);
  else toast(fresh ? 'Selamat datang ke kampung! Jumpa Pak Dagang & Tok Penghulu' : 'Selamat kembali, Wira!', 3000);
  if (isTouch) { try { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { } }
}
function pause(on) {
  if (on && (G.state === 'play' || G.state === 'ui')) { closeUi(); G.state = 'pause'; show('pause', true); persist(); }
  else if (!on && G.state === 'pause') { G.state = 'play'; show('pause', false); }
}
function toMenu() { persist(); G.state = 'menu'; ['pause', 'over', 'hud', 'touch', 'shop', 'elder'].forEach(id => show(id, false)); show('menu', true); refreshMenu(); resize(); }
function refreshMenu() { const s = loadSave(); show('btnCont', !!s); if (s) $('saveLv').textContent = s.lvl; }
let overMode = 'dead';
function gameOver() { overMode = 'dead'; $('overTitle').textContent = 'Awak Tumbang!'; $('overText').textContent = 'Kristal, syiling & barang tetap selamat. Bangkit di kampung.'; $('btnRespawn').textContent = 'Bangkit Semula'; show('over', true); G.state = 'over'; }
function win() {
  G.bossDone = true; persist(); sfx('win'); overMode = 'win';
  $('overTitle').textContent = 'Pulau Diselamatkan!'; $('overText').textContent = `Raja Slime tewas. Level ${player.lvl}. +300 syiling! Teruskan meneroka & selesaikan misi harian.`;
  $('btnRespawn').textContent = 'Teroka Lagi'; show('bossBar', false); refreshQuest();
  setTimeout(() => { show('over', true); G.state = 'over'; }, 1400);
}
$('btnNew').onclick = () => startGame(true);
$('btnCont').onclick = () => startGame(false);
$('pauseBtn').onclick = () => pause(true);
$('btnResume').onclick = () => pause(false);
$('btnMenu').onclick = toMenu;
$('btnQuality').onclick = () => { settings.quality = settings.quality === 'high' ? 'low' : 'high'; save(SETS, settings); applyQuality(); };
$('btnSound').onclick = () => { settings.sound = !settings.sound; audioOn(settings.sound); save(SETS, settings); $('btnSound').textContent = 'Bunyi: ' + (settings.sound ? 'Hidup' : 'Mati'); };
$('btnSound').textContent = 'Bunyi: ' + (settings.sound ? 'Hidup' : 'Mati');
$('btnRespawn').onclick = () => { show('over', false); G.state = 'play'; if (overMode === 'dead') { player.revive(world.start); G.tyaw = 0; player.face = Math.PI; } };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show('btnInstall', true); });
$('btnInstall').onclick = async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) { } deferred = null; show('btnInstall', false); };
try { if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }

// ---------- Peta mini ----------
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const S2 = 240, k = S2 / 400, P = (v) => (v + 200) * k;
  mm.save(); mm.clearRect(0, 0, S2, S2); mm.beginPath(); mm.arc(S2 / 2, S2 / 2, S2 / 2, 0, 6.283); mm.clip();
  mm.drawImage(world.mapImg, 0, 0);
  mm.fillStyle = '#ff4d4d';
  for (const e of G.enemies) if (e.alive && e !== G.boss) mm.fillRect(P(e.pos.x) - 2, P(e.pos.z) - 2, 4, 4);
  for (const c of world.crystals) if (!c.taken) { mm.fillStyle = '#5ef2ff'; mm.beginPath(); mm.arc(P(c.x), P(c.z), 5, 0, 6.283); mm.fill(); mm.strokeStyle = '#fff'; mm.lineWidth = 1.5; mm.stroke(); }
  if (G.boss && G.boss.alive) { mm.fillStyle = '#b06bff'; mm.beginPath(); mm.arc(P(G.boss.pos.x), P(G.boss.pos.z), 8, 0, 6.283); mm.fill(); }
  mm.translate(P(player.pos.x), P(player.pos.z)); mm.rotate(-player.face); mm.fillStyle = '#fff'; mm.strokeStyle = '#000'; mm.lineWidth = 2;
  mm.beginPath(); mm.moveTo(0, 10); mm.lineTo(6, -6); mm.lineTo(0, -2); mm.lineTo(-6, -6); mm.closePath(); mm.stroke(); mm.fill();
  mm.restore();
}

// ---------- Kamera ----------
const camT = new THREE.Vector3(), tmp = new THREE.Vector3(), cdir = new THREE.Vector3(), pt = new THREE.Vector3();
function updateCamera(dt) {
  const now = performance.now() / 1000, hs = Math.hypot(player.vel.x, player.vel.z);
  // ikut belakang hero bila berjalan (kecuali bila pemain baru pusing kamera / lari ke arah kamera)
  const behind = player.face + Math.PI;
  if (hs > 2 && now - G.lastDrag > 1.2 && player.combo < 0 && player.spinT <= 0 && Math.abs(wrap(behind - G.tyaw)) < 2.1) G.tyaw += wrap(behind - G.tyaw) * (1 - Math.exp(-dt * 1.1 * Math.min(1, hs / 8)));
  G.yaw += wrap(G.tyaw - G.yaw) * (1 - Math.exp(-dt * 14)); G.pitch = damp(G.pitch, G.tpitch, 14, dt);
  camT.x = damp(camT.x, player.pos.x + player.vel.x * .12, 9, dt); camT.z = damp(camT.z, player.pos.z + player.vel.z * .12, 9, dt); camT.y = damp(camT.y, player.pos.y + 1.6, 7, dt);
  const cp = Math.cos(G.pitch);
  cdir.set(Math.sin(G.yaw) * cp, Math.sin(G.pitch), Math.cos(G.yaw) * cp);
  // elak terlindung pokok & tanah
  let allowed = G.tdist;
  outer: for (let i = 2; i <= 12; i++) {
    const t = i / 12 * G.tdist; pt.copy(camT).addScaledVector(cdir, t);
    if (pt.y < ground(pt.x, pt.z) + .5) { allowed = t - .5; break; }
    for (const o of nearObstacles(world, pt.x, pt.z)) if (o.tree && Math.hypot(pt.x - o.x, pt.z - o.z) < o.fr * .75 && pt.y > o.fy && pt.y < o.ft) { allowed = t - .7; break outer; }
  }
  allowed = Math.max(3.6, allowed);
  G.dist = allowed < G.dist ? damp(G.dist, allowed, 16, dt) : damp(G.dist, allowed, 2.5, dt);
  camera.position.copy(camT).addScaledVector(cdir, G.dist);
  const gy = Math.max(ground(camera.position.x, camera.position.z), WATER) + .6; if (camera.position.y < gy) camera.position.y = gy;
  if (G.shake > 0) { const s = G.shake * .5; camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; G.shake = Math.max(0, G.shake - dt * 2.5); }
  const fov = (innerWidth < innerHeight ? 72 : 60) + (player.dashT > 0 ? 9 : 0) + Math.min(4, hs * .4);
  camera.fov = damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix();
  camera.lookAt(camT.x, camT.y + .7, camT.z);
}

// ---------- Kutip kristal ----------
function pickups(dt, now) {
  for (const c of world.crystals) {
    if (c.taken) continue;
    c.gem.rotation.y += dt * 1.5; c.gem.position.y = 1.6 + Math.sin(now / 500 + c.id) * .25;
    if (Math.random() < dt * 3) fx.burst(c.g.position.clone().setY(c.g.position.y + 1.4), 0x7ff6ff, 1, .6, 2, .9, .5, -1.5, 2.5);
    if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 2 && Math.abs(player.pos.y - ground(c.x, c.z)) < 3) {
      c.taken = true; c.g.visible = false; G.crystals++;
      sfx('pickup'); fx.burst(c.g.position.clone().setY(c.g.position.y + 1.6), 0x5ef2ff, 40, 6, 8, 1.1, 1.3, 10, 2.5); ring(c.g.position, 0x5ef2ff, 10, .6);
      addXp(15); refreshQuest(); questProgress('crystal'); persist();
      if (G.crystals >= TOTAL) { toast('Semua kristal dikumpul!', 2200); setTimeout(spawnBoss, 2200); } else toast('Kristal ' + G.crystals + '/' + TOTAL, 1400);
    }
  }
}

// ---------- HUD ----------
let lastCoins = -1;
function hud(force) {
  $('hpFill').style.width = (player.hp / player.maxHp * 100) + '%';
  $('hpText').textContent = Math.ceil(player.hp) + '/' + player.maxHp;
  $('mpFill').style.width = (player.mana / player.maxMana * 100) + '%';
  $('xpFill').style.width = (player.xp / player.xpNeed * 100) + '%';
  $('lvl').textContent = player.lvl;
  if (S.coins !== lastCoins || force) { $('coinText').textContent = S.coins; lastCoins = S.coins; }
  $('potHpN').textContent = S.potions.hp || 0; $('potMpN').textContent = S.potions.mp || 0;
  if (G.boss) $('bossFill').style.width = Math.max(0, G.boss.hp / G.boss.T.hp * 100) + '%';
  for (const s of SKILLS) { const b = $('sk_' + s.id); if (b.classList.contains('hidden')) continue; b.style.setProperty('--cd', Math.max(0, G.cd[s.id] / s.cd).toFixed(3)); b.classList.toggle('nomana', player.mana < s.mana); }
}

// ---------- Gelung ----------
let last = performance.now(), frameN = 0, fpsAcc = 0, fpsN = 0, autoLowered = false, menuA = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; frameN++;
  if (!world) return;
  const playing = G.state === 'play';
  if (playing || G.state === 'menu') G.t = (G.t + dt / 300) % 1;
  SWAY.value = now / 1000;
  const dn = updateDayNight(world, G.t, L);
  world.water.material.uniforms.uTime.value = now / 1000;
  for (const c of world.clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 380) c.position.x = -380; }

  if (playing) {
    readInput();
    player.update(dt, inp, world, fx, sfx);
    resolveEvents();
    for (const k in G.cd) G.cd[k] = Math.max(0, G.cd[k] - dt);
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i];
      if (Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) > 120 && e !== G.boss) { e.root.visible = false; continue; }
      e.root.visible = true;
      if (!e.update(dt, player, G)) { e.dispose(scene); G.enemies.splice(i, 1); }
    }
    fireballs.update(dt, G.enemies, fx, explode);
    coins.update(dt, player, (v) => { S.coins += v; questProgress('coins', null, v); G.dirty = true; popCoins(); if (now - G.coinSfxT > 60) { sfx('coin'); G.coinSfxT = now; } });
    pickups(dt, now);
    // NPC & butang bercakap
    let near = null, nd = TALK_R;
    for (const n of npcs) { const d = n.update(dt, player); if (d < nd) { nd = d; near = n; } }
    if (near !== G.nearNpc) { G.nearNpc = near; show('talkBtn', !!near); if (near) $('talkBtn').textContent = (isTouch ? 'Bercakap: ' : 'E — Bercakap: ') + near.name; }
    G.spawnT -= dt; if (G.spawnT <= 0) { G.spawnT = 5; if (G.enemies.filter(e => e !== G.boss).length < MAX_ENEMY) spawnEnemy(45); }
    if (player.dead && G.state === 'play') { G.state = 'dying'; show('talkBtn', false); setTimeout(gameOver, 1300); }
    updateCamera(dt); hud();
    if (frameN % 4 === 0) drawMinimap();
    G.saveT += dt; if (G.dirty && G.saveT > 3) { G.saveT = 0; persist(); }
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 5) { const fps = fpsN / fpsAcc; fpsAcc = fpsN = 0; if (fps < 24 && settings.quality === 'high' && !autoLowered && !G.noAuto) { autoLowered = true; settings.quality = 'low'; applyQuality(); toast('Grafik ditukar ke Rendah supaya lancar', 2500); } }
  } else if (G.state === 'dying') { player.update(dt, inp, world, fx, sfx); updateCamera(dt); }
  else if (G.state === 'ui') { for (const n of npcs) n.update(dt, player); player.update(dt, { move: { x: 0, z: 0 } }, world, fx, sfx); updateCamera(dt); hud(); }
  else if (G.state === 'menu') {
    menuA += dt * .05; const r = 150;
    camera.position.set(Math.sin(menuA) * r, 55, Math.cos(menuA) * r); camera.lookAt(0, 8, 0);
  }
  for (let i = shocks.length - 1; i >= 0; i--) { const s = shocks[i]; s.t += dt; const k = 1 + s.t * s.grow; s.m.scale.set(k, 1, k); s.m.material.opacity = Math.max(0, .9 * (1 - s.t / s.life)); if (s.t > s.life) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); } }
  fx.update(dt); updateFloaters(dt);
  const focus = G.state === 'menu' ? tmp.set(0, 0, 0) : player.pos;
  const sd = dir.position.clone();
  dir.position.copy(focus).addScaledVector(sd, 140); dir.target.position.copy(focus); dir.target.updateMatrixWorld();
  torch.position.copy(player.pos).lerp(camera.position, .35); torch.position.y += 1.5; torch.intensity = dn.night * 40;
  villageLight.intensity = dn.night * 120;
  const mu = world.motes.material.uniforms; mu.uTime.value = now / 1000; mu.uCenter.value.copy(G.state === 'menu' ? tmp.set(0, 8, 0) : player.pos); mu.uPR.value = renderer.getPixelRatio();
  world.sky.grp.position.copy(camera.position);
  if (G.bloomOn) composer.render(); else renderer.render(scene, camera);
}

// ---------- Mula ----------
resize(); applyQuality();
requestAnimationFrame(frame);
setTimeout(() => {
  try {
    world = buildWorld(scene, { grass: isTouch ? 2600 : 5200 });
    G.world = world; fx = new Particles(scene); coins = new Coins(scene); fireballs = new Fireballs(scene);
    player = new Player(scene); player.pos.copy(world.start); player.face = Math.PI;
    npcs = [
      new NPC(scene, world.npcSpots.merchant, { name: 'Pak Dagang', role: 'merchant', shirt: 0x2f8f6f, sarong: 0x7a3b8f, hat: 0xc9a25a, face: 0 }),
      new NPC(scene, world.npcSpots.elder, { name: 'Tok Penghulu', role: 'elder', shirt: 0xf2efe6, sarong: 0x1f4e79, hat: 0x111111, beard: true, staff: true, skin: 0xc68e5a, face: -.6 })
    ];
    villageLight.position.set(world.start.x, world.start.y + 5, world.start.z - 6);
    applyQuality(); refreshMenu(); G.state = 'menu';
    renderer.compile(scene, camera);
    $('loadMsg').textContent = isTouch ? 'Tip: main dalam mod landskap.' : 'Sedia. Selamat bermain!';
  } catch (e) { $('loadMsg').textContent = 'Ralat memuatkan: ' + e.message; console.error(e); }
}, 30);

window.__game = { G, get S() { return S; }, get player() { return player; }, get world() { return world; }, get npcs() { return npcs; }, startGame, useSkill, usePotion, openNpc, buy, camera };
