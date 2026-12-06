// Pulau Kristal — gelung utama, kamera, kawalan, HUD, kedai, misi, kawasan, peti, tetapan, simpanan.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { buildWorld, updateDayNight, ground, landPoint, rng, WATER, ISLAND_R, SWAY, inVillage, FADE, CAVE, SNOW, inCave, snowK, slope } from './world.js';
import { Player, Slime, Golem, Bat, Chest, Particles, Coins, Fireballs, NPC } from './entities.js';
import { WEAPONS, SKILLS, POTIONS, OUTFITS, QUEST_POOL, COIN_DROP, START_COINS, CHEST_REWARD, DEFAULT_KEYS, KEY_NAMES } from './items.js';
import { sfx, unlockAudio, setVolumes, setTheme, currentTheme } from './audio.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const SAVE = 'pulauKristal.v2', SAVE_V1 = 'pulauKristal.v1', SETS = 'pulauKristal.set', TOTAL = 12, TALK_R = 4.8, CHEST_R = 2.6;
const MAX = { slime: 26, golem: 5, bat: 7 };
const PAGES_URL = 'https://cw-fyp.github.io/dunia-pulau-3d/';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- Tetapan (localStorage 'pulauKristal.set') ----------
const ST = (() => {
  const old = load(SETS) || {};
  const st = Object.assign({ quality: 'auto', sound: true, music: true, musicVol: .6, sfxVol: .85, touchCtl: 'auto', tutSeen: false }, old);
  if (!('touchCtl' in old) && old.quality === 'high') st.quality = 'auto'; // tetapan v2 lama → AUTO
  st.keys = Object.assign(clone(DEFAULT_KEYS), old.keys || {});
  return st;
})();
const saveST = () => save(SETS, ST);
setVolumes(ST);
const touchOn = () => ST.touchCtl === 'on' || (ST.touchCtl === 'auto' && isTouch);

// ---------- Simpanan progres ----------
const DEF = () => ({ lvl: 1, xp: 0, crystals: [], bossDone: false, coins: START_COINS, weapons: ['kayu'], weapon: 'kayu', skills: [], potions: { hp: 1, mp: 0 }, outfits: ['merah'], outfit: 'merah', daily: null, chests: null });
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

let world, player, fx, coins, fireballs, npcs = [], chests = [];
const G = {
  state: 'loading', enemies: [], boss: null, t: .1, crystals: 0, bossDone: false, bossSpawned: false,
  spawnT: 0, yaw: 0, tyaw: 0, pitch: .24, tpitch: .24, dist: 8, tdist: isTouch ? 8.5 : 7.5, lastDrag: -9, shake: 0, r: rng(Date.now() & 0xffff), sfx,
  cd: { spin: 0, fire: 0, shield: 0 }, near: null, dirty: false, saveT: 0, coinSfxT: 0, bloomOn: true, area: '', caveK: 0, snowAmt: 0, autoLowered: false, noAuto: false, uiReturn: 'play'
};
const qNow = () => ST.quality === 'auto' ? (G.autoLowered ? 'low' : 'high') : ST.quality;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  $('rotateHint').classList.toggle('on', touchOn() && G.state === 'play' && h > w);
}
addEventListener('resize', resize);
function applyQuality() {
  const hi = qNow() === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? (isTouch ? 1.5 : 2) : (isTouch ? .85 : 1)));
  dir.castShadow = hi; G.bloomOn = hi;
  const ms = hi ? (isTouch ? 1024 : 2048) : 512;
  if (dir.shadow.mapSize.x !== ms) { dir.shadow.mapSize.set(ms, ms); if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; } }
  if (world) world.grass.count = hi ? world.grassTotal : Math.floor(world.grassTotal * .35);
  resize();
}
function applyTouch() {
  const on = touchOn(); document.body.classList.toggle('touchui', on);
  show('touch', on && ['play', 'ui', 'dying', 'pause', 'over'].includes(G.state));
  refreshSkillButtons(); G.near = null;
}

// ---------- UI kecil ----------
let toastTimer, areaTimer;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }
function areaBanner(name, sub) { const a = $('areaName'); a.querySelector('b').textContent = name; a.querySelector('small').textContent = sub; a.classList.add('show'); clearTimeout(areaTimer); areaTimer = setTimeout(() => a.classList.remove('show'), 2600); sfx('area'); }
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

// ---------- Peti harta (isi semula setiap hari) ----------
function ensureChests() { const t = today(); if (!S.chests || S.chests.date !== t) { S.chests = { date: t, opened: [] }; G.dirty = true; } for (const c of chests) c.setOpened(S.chests.opened.includes(c.id)); }
function openChest(c) {
  if (!c || c.opened) return;
  c.opened = true; c.openT = 0; c.glow.visible = false; S.chests.opened.push(c.id);
  const [a, b] = c.gold ? CHEST_REWARD.gold : CHEST_REWARD.normal, amt = a + Math.floor(Math.random() * (b - a + 1));
  sfx('chest'); G.shake = .2; coins.spawn(c.pos.clone().add(new THREE.Vector3(0, .6, 0)), amt);
  fx.burst(c.pos.clone().setY(c.pos.y + .9), c.gold ? 0xffd166 : 0xfff1d6, 30, 4, 7, 1, 1, 10, 2.5);
  let msg = (c.gold ? 'Peti emas! ' : 'Peti harta! ') + '+' + amt + ' syiling';
  if (c.gold) { const p = Math.random() < .5 ? 'hp' : 'mp'; if ((S.potions[p] || 0) < 9) { S.potions[p] = (S.potions[p] || 0) + 1; msg += ' + ' + (p === 'hp' ? 'Ubat Nyawa' : 'Ubat Mana'); } }
  toast(msg, 2600); persist(); hud(true); G.near = null;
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
  if (shopTab === 'skills') html = SKILLS.map((s, i) => {
    const own = S.skills.includes(s.id), k = keyLabel(ST.keys['skill' + (i + 1)][0]);
    const btn = own ? `<button class="buy own" disabled>Dimiliki${touchOn() ? '' : ' · kekunci ' + k}</button>` : `<button class="buy" data-act="buy" data-id="${s.id}" ${S.coins < s.price ? 'disabled' : ''}>Beli ${price(s.price)}</button>`;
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
  else if (WEAPONS.includes(item)) { if (S.weapons.includes(id)) return; S.weapons.push(id); S.weapon = id; player.setWeapon(id); $('shopTalk').textContent = `"${item.name}! Pilihan seorang wira."`; fx.burst(player.pos.clone().setY(player.pos.y + 1.5), item.trail, 24, 4, 5, .8, 1, 8, 2); }
  else if (SKILLS.includes(item)) { if (S.skills.includes(id)) return; S.skills.push(id); $('shopTalk').textContent = `"Kuasa ${item.name} kini milik awak. Guna dengan bijak."`; }
  else { if (S.outfits.includes(id)) return; S.outfits.push(id); S.outfit = id; player.setOutfit(id); $('shopTalk').textContent = '"Segak! Macam pahlawan dalam hikayat."'; }
  S.coins -= item.price; sfx('buy'); persist(); renderShop(); refreshSkillButtons(); hud(true);
}
function equip(id) {
  if (WEAPONS.some(w => w.id === id) && S.weapons.includes(id)) { S.weapon = id; player.setWeapon(id); }
  if (OUTFITS.some(o => o.id === id) && S.outfits.includes(id)) { S.outfit = id; player.setOutfit(id); }
  sfx('coin'); persist(); renderShop();
}
$('shopList').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; if (b.dataset.act === 'buy') buy(b.dataset.id); else equip(b.dataset.id); });
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { shopTab = b.dataset.tab; sfx('click'); renderShop(); }));

// ---------- Tok Penghulu ----------
function renderElder() {
  ensureDaily();
  $('elderTalk').textContent = G.bossDone ? '"Terima kasih, wira! Pulau kita aman semula. Ada peti harta tersorok di gua & gunung salji — cari!"'
    : G.bossSpawned ? '"Raja Slime sudah bangkit! Kalahkan dia sebelum pulau ini musnah!"'
      : `"Kristal suci bertaburan di seluruh pulau. Sudah ${G.crystals} daripada ${TOTAL}. Hati-hati di Gua Kelawar & Gunung Salji."`;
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

function openUi(id) { if (G.state === 'play') G.uiReturn = 'play'; G.state = 'ui'; show('talkBtn', false); show(id, true); }
function interact(n) {
  if (!n || G.state !== 'play') return;
  if (n.kind === 'chest') { openChest(n.obj); return; }
  const npc = n.obj; openUi(npc.role === 'merchant' ? 'shop' : 'elder');
  if (npc.role === 'merchant') { $('shopTalk').textContent = '"Selamat datang! Barang baik, harga patut."'; renderShop(); } else renderElder();
}
function closeUi() { for (const id of ['shop', 'elder']) show(id, false); if (G.state === 'ui') { G.state = G.uiReturn || 'play'; G.near = null; } }
$('shopClose').onclick = closeUi; $('elderClose').onclick = closeUi;
$('talkBtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); interact(G.near); });

// ---------- Musuh ----------
function pickType(x, z) {
  const d = Math.hypot(x - world.start.x, z - world.start.z), k = G.r();
  if (d < 70) return k < .85 ? 'green' : 'blue';
  if (d < 150) return k < .45 ? 'green' : k < .85 ? 'blue' : 'purple';
  return k < .25 ? 'green' : k < .6 ? 'blue' : 'purple';
}
const count = (type) => G.enemies.reduce((n, e) => n + (e.type === type || (type === 'slime' && ['green', 'blue', 'purple'].includes(e.type)) ? 1 : 0), 0);
function spawnEnemy(kind = 'slime', far = 40) {
  for (let i = 0; i < 24; i++) {
    let p = null;
    if (kind === 'slime') { p = landPoint(G.r, 0, 0, ISLAND_R * .9, 1.2); if (p && snowK(p.x, p.z, p.y) > .3) p = null; }
    else if (kind === 'golem') { const a = G.r() * 6.283, d = Math.sqrt(G.r()) * SNOW.r, x = SNOW.x + Math.cos(a) * d, z = SNOW.z + Math.sin(a) * d, h = ground(x, z); if (snowK(x, z, h) > .5 && slope(x, z) < 1) p = new THREE.Vector3(x, h, z); }
    else { const a = G.r() * 6.283, d = 2 + Math.sqrt(G.r()) * (CAVE.r - 5), x = CAVE.x + Math.sin(a) * d, z = CAVE.z + Math.cos(a) * d; p = new THREE.Vector3(x, ground(x, z), z); }
    if (!p || Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < (kind === 'bat' ? 10 : far) || inVillage(p.x, p.z, 10)) continue;
    G.enemies.push(kind === 'slime' ? new Slime(scene, pickType(p.x, p.z), p) : kind === 'golem' ? new Golem(scene, p) : new Bat(scene, p)); return;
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
G.golemSlam = (at, dmg) => {
  sfx('slam'); G.shake = Math.max(G.shake, .5); ring(at, 0x9fe8ff, 9, .45);
  fx.burst(at, 0xdff6ff, 26, 7, 6, .8, 1.2, 14, 1.5);
  const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
  if (d < 3.8 && player.pos.y - ground(player.pos.x, player.pos.z) < .9 && player.shieldT <= 0) { if (player.hurt(dmg, at, sfx)) G.onPlayerHurt(dmg); }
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
const midY = (e) => e.type === 'bat' ? e.pos.y : e.pos.y + e.T.size;
function hitEnemy(e, mult, kb = 1) {
  if (!e.alive) return;
  const crit = Math.random() < .12, real = player.dmg * mult * (crit ? 2 : 1);
  e.hit(real, player.pos, kb); sfx('hit'); G.shake = Math.max(G.shake, crit ? .3 : .16);
  const top = e.pos.clone(); top.y = midY(e) + e.T.size + .4;
  floater(top, (crit ? 'KRITIKAL ' : '') + Math.round(real * 10), crit ? '#ffd166' : '#ffffff', crit);
  const c = e.pos.clone(); c.y = midY(e);
  fx.burst(c, e.T.color, 8, 5, 4, .5, 1, 14, 1.5); fx.burst(c, player.weapon.trail, 5, 7, 3, .25, .7, 0, 2.5);
  if (!e.alive) onKill(e);
}
function onKill(e) {
  const c = e.pos.clone(); c.y = midY(e);
  sfx('kill'); fx.burst(c, e.T.color, 26, 8, 7, .9, 1.4, 14, 1.5);
  floater(c.clone().setY(c.y + e.T.size + .8), '+' + e.T.xp + ' XP', '#ffd166'); addXp(e.T.xp);
  const [a, b] = COIN_DROP[e.type]; const cp = e.pos.clone(); cp.y = Math.max(ground(cp.x, cp.z), cp.y - 1); coins.spawn(cp, a + Math.floor(Math.random() * (b - a + 1)));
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
        if (d > ev.range + e.T.size || Math.abs(midY(e) - (player.pos.y + 1)) > 2.6 + e.T.size) continue;
        const da = wrap(Math.atan2(dx, dz) - player.face);
        if (Math.abs(da) > ev.arc && d > e.T.size + .6) continue;
        hitEnemy(e, ev.mult, ev.slam ? 1.6 : 1);
      }
      if (ev.slam) { const p = player.pos.clone(); p.x += Math.sin(player.face) * 2; p.z += Math.cos(player.face) * 2; p.y = ground(p.x, p.z); ring(p, player.weapon.trail, 8, .35); fx.burst(p, 0xd9cfae, 14, 5, 3, .5); G.shake = Math.max(G.shake, .3); }
    }
    if (ev.type === 'radius') {
      for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < ev.range + e.T.size && Math.abs(midY(e) - (player.pos.y + 1)) < 3.5 + e.T.size) hitEnemy(e, ev.mult, 1.4);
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
    if (best) { d = best.pos.clone().setY(midY(best)).sub(from).normalize(); player.face = Math.atan2(d.x, d.z); }
    fireballs.launch(from, d);
  }
  if (id === 'shield') {
    player.shield(); sfx('shield'); ring(player.pos, 0x5ef2ff, 12, .5); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0x5ef2ff, 24, 6, 5, .7, 1, 6, 2.5);
    for (const e of G.enemies) if (e.alive && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 5 + e.T.size) e.hit(0, player.pos, 1.8);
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
function refreshSkillButtons() { for (const s of SKILLS) show('sk_' + s.id, touchOn() && S.skills.includes(s.id)); }

// ---------- Kekunci (boleh ditukar) ----------
function keyLabel(c) {
  if (!c) return '—';
  const m = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift K', ControlLeft: 'Ctrl', ControlRight: 'Ctrl K', AltLeft: 'Alt', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫' };
  return m[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
const keyTxt = (act) => ST.keys[act].filter(Boolean).map((c) => `<kbd>${keyLabel(c)}</kbd>`).join(' / ') || '<kbd>—</kbd>';
const isKey = (act, code) => ST.keys[act].includes(code);
const keys = new Set(), queued = { attack: false, jump: false, dash: false };
const held = (act) => ST.keys[act].some(c => c && keys.has(c));
let rebind = null;
addEventListener('keydown', (e) => {
  if (rebind) {
    e.preventDefault(); const { act, slot } = rebind; rebind = null;
    if (e.code !== 'Escape' || act === 'pause') { for (const a in ST.keys) ST.keys[a] = ST.keys[a].map(c => c === e.code ? '' : c); ST.keys[act][slot] = e.code; saveST(); sfx('click'); }
    renderKeys(); return;
  }
  keys.add(e.code);
  const bound = Object.values(ST.keys).flat().includes(e.code);
  if (bound || e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (isKey('pause', e.code)) {
    if (!$('settings').classList.contains('hidden')) { closeSettings(); return; }
    for (const id of ['soundCard', 'tutorial', 'infoCard']) if (!$(id).classList.contains('hidden')) { closeOverlay(id); return; }
    if (G.state === 'play') pause(true); else if (G.state === 'pause') pause(false); else if (G.state === 'ui') closeUi(); return;
  }
  if (G.state !== 'play') return;
  if (isKey('jump', e.code)) queued.jump = true;
  if (isKey('attack', e.code)) queued.attack = true;
  if (isKey('dash', e.code)) queued.dash = true;
  if (isKey('skill1', e.code)) useSkill('spin'); if (isKey('skill2', e.code)) useSkill('fire'); if (isKey('skill3', e.code)) useSkill('shield');
  if (isKey('potHp', e.code)) usePotion('hp'); if (isKey('potMp', e.code)) usePotion('mp');
  if (isKey('talk', e.code)) interact(G.near);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
function renderKeys() {
  $('keyList').innerHTML = Object.keys(KEY_NAMES).map(a => `<div class="krow"><span>${KEY_NAMES[a]}</span>${[0, 1].map(i => {
    const w = rebind && rebind.act === a && rebind.slot === i;
    return `<button class="kbtn ${w ? 'wait' : ''}" data-a="${a}" data-i="${i}">${w ? 'Tekan…' : keyLabel(ST.keys[a][i])}</button>`;
  }).join('')}</div>`).join('');
  for (const b of $('keyList').querySelectorAll('.kbtn')) b.onclick = () => { rebind = { act: b.dataset.a, slot: +b.dataset.i }; sfx('click'); renderKeys(); };
}
$('keyReset').onclick = () => { ST.keys = clone(DEFAULT_KEYS); rebind = null; saveST(); sfx('click'); renderKeys(); toast('Kekunci asal dipulihkan', 1400); };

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
  const k = (a) => held(a) ? 1 : 0;
  let fwd = -joy.y + k('up') - k('down'), str = joy.x + k('right') - k('left');
  const l = Math.hypot(fwd, str); if (l > 1) { fwd /= l; str /= l; }
  const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
  inp.move.x = -s * fwd + c * str; inp.move.z = -c * fwd - s * str;
  if (queued.attack || holdAttack || held('attack')) player.attack();
  inp.jump = queued.jump; inp.dash = queued.dash;
  queued.attack = queued.jump = queued.dash = false;
}

// ---------- Tetapan, bunyi, tutorial, pasang ----------
function seg(id, val, set) {
  for (const b of $(id).querySelectorAll('button')) { b.classList.toggle('on', b.dataset.v === String(val)); b.onclick = () => { set(b.dataset.v); saveST(); sfx('click'); renderSettings(); renderSoundCard(); }; }
}
function vol(id, k) { $(id).value = ST[k]; $(id).oninput = () => { ST[k] = +$(id).value; setVolumes(ST); saveST(); }; }
function renderSettings() {
  seg('sQual', ST.quality, (v) => { ST.quality = v; G.autoLowered = false; applyQuality(); });
  seg('sSound', ST.sound ? 1 : 0, (v) => { ST.sound = v === '1'; setVolumes(ST); });
  seg('sMusic', ST.music ? 1 : 0, (v) => { ST.music = v === '1'; setVolumes(ST); });
  seg('sTouch', ST.touchCtl, (v) => { ST.touchCtl = v; applyTouch(); });
  vol('sMusVol', 'musicVol'); vol('sSfxVol', 'sfxVol');
  renderKeys(); $('installNote').innerHTML = installHint();
  $('sInfo').textContent = `Grafik semasa: ${qNow() === 'high' ? 'TINGGI' : 'RENDAH'} · ${isTouch ? 'Skrin sentuh' : 'PC'} · butang atas skrin ${touchOn() ? 'ON' : 'OFF'}`;
}
function renderSoundCard() {
  seg('qSound', ST.sound ? 1 : 0, (v) => { ST.sound = v === '1'; setVolumes(ST); });
  seg('qMusic', ST.music ? 1 : 0, (v) => { ST.music = v === '1'; setVolumes(ST); });
  vol('qMusVol', 'musicVol'); vol('qSfxVol', 'sfxVol');
}
function openSettings(scrollKeys) { rebind = null; renderSettings(); show('settings', true); if (scrollKeys) setTimeout(() => $('keyHead').scrollIntoView({ block: 'start' }), 30); }
function closeSettings() { rebind = null; show('settings', false); renderShopIfOpen(); }
const renderShopIfOpen = () => { if (!$('shop').classList.contains('hidden')) renderShop(); };
function closeOverlay(id) {
  show(id, false); sfx('click');
  if (id === 'tutorial' && G.state === 'ui' && G.tutPause) { G.tutPause = false; G.state = 'play'; }
}
$('setClose').onclick = () => { sfx('click'); closeSettings(); };
$('soundOk').onclick = () => closeOverlay('soundCard');
$('iOk').onclick = () => closeOverlay('infoCard');
$('tutOk').onclick = () => { closeOverlay('tutorial'); if (!ST.tutSeen) { ST.tutSeen = true; saveST(); } };
$('soundBtn').onclick = () => { unlockAudio(); sfx('click'); renderSoundCard(); show('soundCard', true); };
$('ctlBtn').onclick = () => { sfx('click'); openSettings(true); };
$('setBtn').onclick = () => { sfx('click'); openSettings(false); };
$('btnSettings').onclick = () => { sfx('click'); openSettings(false); };
$('tutBtn').onclick = () => showTutorial(false); $('btnHelp').onclick = () => showTutorial(false);
function showTutorial(first) {
  $('tutBody').innerHTML = (touchOn() ? `
    <div><b>Jalan & kamera</b>Joystick kiri untuk jalan. Leret skrin kanan untuk pusing kamera, cubit dua jari untuk zum.</div>
    <div><b>Serang</b>Tekan butang pedang berturut-turut untuk combo 3 pukulan. Butang ⤒ lompat, » pecut.</div>
    <div><b>Kuasa & ubat</b>Butang ungu = kuasa (selepas dibeli). Botol merah/biru = ubat nyawa/mana.</div>
    <div><b>Bercakap & peti</b>Dekati NPC atau peti harta, butang kuning akan keluar.</div>`
    : `
    <div><b>Jalan</b>${keyTxt('up')} ${keyTxt('left')} ${keyTxt('down')} ${keyTxt('right')} · seret tetikus = kamera · roda = zum</div>
    <div><b>Serang</b>${keyTxt('attack')} atau klik kiri — tekan berturut untuk combo 3 pukulan. ${keyTxt('jump')} lompat · ${keyTxt('dash')} pecut</div>
    <div><b>Kuasa & ubat</b>${keyTxt('skill1')} Putaran · ${keyTxt('skill2')} Bola Api · ${keyTxt('skill3')} Perisai · ${keyTxt('potHp')} Ubat Nyawa · ${keyTxt('potMp')} Ubat Mana</div>
    <div><b>Lain-lain</b>${keyTxt('talk')} bercakap / buka peti · ${keyTxt('pause')} jeda. Tukar kekunci di Tetapan → Kekunci.</div>`) + `
    <div style="grid-column:1/-1"><b>Matlamat</b>Mula di kampung: beli senjata & kuasa di Pak Dagang, ambil misi harian Tok Penghulu. Teroka pulau, Gua Kelawar & Gunung Salji, buka peti harta, kumpul 12 kristal, kemudian kalahkan Raja Slime!</div>`;
  if (first && G.state === 'play') { G.state = 'ui'; G.tutPause = true; }
  sfx('click'); show('tutorial', true); $('tutOk').textContent = first ? 'Faham, jom main!' : 'Faham!';
}
// pemasangan PWA
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
const inPreview = () => { try { return window.self !== window.top || location.hostname.includes('claude'); } catch (e) { return true; } };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHint() {
  if (standalone()) return '✅ Game ini sedang berjalan sebagai app yang dipasang.';
  if (deferred) return 'Tekan butang di atas — pelayar akan tanya untuk pasang.';
  if (inPreview()) return `Dalam pratonton Claude, pemasangan tidak dibenarkan. Buka game di <code>${PAGES_URL}</code> (atau hosting sendiri) dahulu.`;
  return isIOS ? 'iPhone/iPad: Safari → butang Kongsi ⬆ → "Add to Home Screen".' : 'Android: Chrome → menu ⋮ → "Install app" / "Add to Home screen".';
}
function info(title, html) { $('iTitle').textContent = title; $('iBody').innerHTML = html; show('infoCard', true); }
async function doInstall() {
  unlockAudio(); sfx('click');
  if (standalone()) { info('📲 Dah dipasang', '<p>Game ini sudah berjalan sebagai app di skrin utama anda.</p>'); return; }
  if (deferred) { deferred.prompt(); let c = null; try { c = await deferred.userChoice; } catch (e) { } deferred = null; if (c && c.outcome === 'accepted') toast('📲 Game dipasang ke skrin utama!'); return; }
  const steps = isIOS
    ? '<ol><li>Buka game dalam <b>Safari</b>.</li><li>Tekan butang <b>Kongsi</b> (petak dengan anak panah ⬆).</li><li>Pilih <b>"Add to Home Screen"</b> / "Tambah ke Skrin Utama".</li><li>Tekan <b>Add</b>. Ikon Pulau Kristal muncul di skrin utama.</li></ol>'
    : '<ol><li>Buka game dalam <b>Chrome</b>.</li><li>Tekan menu <b>⋮</b> (atas kanan).</li><li>Pilih <b>"Install app"</b> atau <b>"Add to Home screen"</b>.</li><li>Tekan <b>Install</b>. Ikon Pulau Kristal muncul di skrin utama.</li></ol>';
  info('📲 Pasang di phone', (inPreview() ? `<p>Pratonton Claude tidak membenarkan pemasangan. Buka alamat ini di phone dahulu:<br><code>${PAGES_URL}</code></p>` : '') + steps + '<p>Lepas dipasang, game buka skrin penuh tanpa bar pelayar dan boleh dimain offline.</p>');
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => toast('📲 Game dipasang ke skrin utama!'));
$('installMenuBtn').onclick = doInstall; $('installSetBtn').onclick = doInstall;
try { if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !inPreview()) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
// bunyi perlukan sentuhan pertama pengguna
const firstGesture = () => { unlockAudio(); removeEventListener('pointerdown', firstGesture); removeEventListener('keydown', firstGesture); };
addEventListener('pointerdown', firstGesture); addEventListener('keydown', firstGesture);

// ---------- Aliran permainan ----------
function startGame(fresh) {
  unlockAudio();
  S = fresh ? DEF() : (loadSave() || DEF());
  player.setLevel(S.lvl); player.xp = S.xp; player.setWeapon(S.weapon); player.setOutfit(S.outfit);
  G.bossDone = !!S.bossDone; G.crystals = 0;
  for (const c of world.crystals) { c.taken = S.crystals.includes(c.id); c.g.visible = !c.taken; if (c.taken) G.crystals++; }
  for (const e of G.enemies) e.dispose(scene); G.enemies = []; G.boss = null; G.bossSpawned = false; show('bossBar', false);
  G.cd = { spin: 0, fire: 0, shield: 0 }; G.area = '';
  player.revive(world.start); player.face = Math.PI; G.yaw = G.tyaw = 0; G.pitch = G.tpitch = .24;
  for (let i = 0; i < MAX.slime; i++) spawnEnemy('slime', 35);
  for (let i = 0; i < MAX.golem; i++) spawnEnemy('golem');
  for (let i = 0; i < MAX.bat; i++) spawnEnemy('bat');
  ensureDaily(); ensureChests(); refreshQuest(); renderTracker(); persist(); hud(true);
  show('menu', false); show('hud', true); G.state = 'play'; applyTouch(); resize();
  if (G.crystals >= TOTAL && !G.bossDone) setTimeout(spawnBoss, 1500);
  else toast(fresh ? 'Selamat datang ke kampung! Jumpa Pak Dagang & Tok Penghulu' : 'Selamat kembali, Wira!', 3000);
  if (!ST.tutSeen) setTimeout(() => showTutorial(true), 600);
  if (touchOn() && isTouch) { try { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { } }
}
function pause(on) {
  if (on && (G.state === 'play' || G.state === 'ui')) { closeUi(); G.state = 'pause'; show('pause', true); persist(); }
  else if (!on && G.state === 'pause') { G.state = 'play'; show('pause', false); applyTouch(); }
}
function toMenu() { persist(); G.state = 'menu'; ['pause', 'over', 'hud', 'touch', 'shop', 'elder', 'settings', 'tutorial'].forEach(id => show(id, false)); show('menu', true); refreshMenu(); resize(); }
function refreshMenu() { const s = loadSave(); show('btnCont', !!s); if (s) $('saveLv').textContent = s.lvl; }
let overMode = 'dead';
function gameOver() { overMode = 'dead'; $('overTitle').textContent = 'Awak Tumbang!'; $('overText').textContent = 'Kristal, syiling & barang tetap selamat. Bangkit di kampung.'; $('btnRespawn').textContent = 'Bangkit Semula'; show('over', true); G.state = 'over'; }
function win() {
  G.bossDone = true; persist(); sfx('win'); overMode = 'win';
  $('overTitle').textContent = 'Pulau Diselamatkan!'; $('overText').textContent = `Raja Slime tewas. Level ${player.lvl}. +300 syiling! Teruskan meneroka, buka peti harta & selesaikan misi harian.`;
  $('btnRespawn').textContent = 'Teroka Lagi'; show('bossBar', false); refreshQuest();
  setTimeout(() => { show('over', true); G.state = 'over'; }, 1400);
}
$('btnNew').onclick = () => startGame(true);
$('btnCont').onclick = () => startGame(false);
$('pauseBtn').onclick = () => pause(true);
$('btnResume').onclick = () => pause(false);
$('btnMenu').onclick = toMenu;
$('btnRespawn').onclick = () => { show('over', false); G.state = 'play'; if (overMode === 'dead') { player.revive(world.start); G.tyaw = 0; player.face = Math.PI; } };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

// ---------- Peta mini ----------
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const S2 = 240, k = S2 / 400, P = (v) => (v + 200) * k;
  mm.save(); mm.clearRect(0, 0, S2, S2); mm.beginPath(); mm.arc(S2 / 2, S2 / 2, S2 / 2, 0, 6.283); mm.clip();
  mm.drawImage(world.mapImg, 0, 0);
  for (const e of G.enemies) if (e.alive && e !== G.boss && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 120) { mm.fillStyle = e.type === 'golem' ? '#9fe8ff' : e.type === 'bat' ? '#c77dff' : '#ff4d4d'; mm.fillRect(P(e.pos.x) - 2, P(e.pos.z) - 2, 4, 4); }
  for (const c of world.crystals) if (!c.taken) { mm.fillStyle = '#5ef2ff'; mm.beginPath(); mm.arc(P(c.x), P(c.z), 5, 0, 6.283); mm.fill(); mm.strokeStyle = '#fff'; mm.lineWidth = 1.5; mm.stroke(); }
  for (const c of chests) if (!c.opened && Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) < 30) { mm.fillStyle = '#ffcf3a'; mm.fillRect(P(c.pos.x) - 3, P(c.pos.z) - 3, 6, 6); }
  if (G.boss && G.boss.alive) { mm.fillStyle = '#b06bff'; mm.beginPath(); mm.arc(P(G.boss.pos.x), P(G.boss.pos.z), 8, 0, 6.283); mm.fill(); }
  mm.translate(P(player.pos.x), P(player.pos.z)); mm.rotate(-player.face); mm.fillStyle = '#fff'; mm.strokeStyle = '#000'; mm.lineWidth = 2;
  mm.beginPath(); mm.moveTo(0, 10); mm.lineTo(6, -6); mm.lineTo(0, -2); mm.lineTo(-6, -6); mm.closePath(); mm.stroke(); mm.fill();
  mm.restore();
}

// ---------- Kamera ----------
const camT = new THREE.Vector3(), tmp = new THREE.Vector3(), cdir = new THREE.Vector3(), pt = new THREE.Vector3();
const caveTop = (x, z) => { const d = Math.hypot(x - CAVE.x, z - CAVE.z); return CAVE.y + Math.sqrt(Math.max(0, CAVE.r * CAVE.r - d * d)) * .62 - .8; };
function updateCamera(dt) {
  const now = performance.now() / 1000, hs = Math.hypot(player.vel.x, player.vel.z);
  const behind = player.face + Math.PI;
  if (hs > 2 && now - G.lastDrag > 1.2 && player.combo < 0 && player.spinT <= 0 && Math.abs(wrap(behind - G.tyaw)) < 2.1) G.tyaw += wrap(behind - G.tyaw) * (1 - Math.exp(-dt * 1.1 * Math.min(1, hs / 8)));
  G.yaw += wrap(G.tyaw - G.yaw) * (1 - Math.exp(-dt * 14)); G.pitch = damp(G.pitch, G.tpitch, 14, dt);
  camT.x = damp(camT.x, player.pos.x + player.vel.x * .12, 9, dt); camT.z = damp(camT.z, player.pos.z + player.vel.z * .12, 9, dt); camT.y = damp(camT.y, player.pos.y + 1.6, 7, dt);
  const cp = Math.cos(G.pitch);
  cdir.set(Math.sin(G.yaw) * cp, Math.sin(G.pitch), Math.cos(G.yaw) * cp);
  // tanah & dinding/siling gua sahaja; pokok/rumah jadi lutsinar (FADE) bukan tarik kamera
  const pin = inCave(player.pos.x, player.pos.z, -1);
  let allowed = G.tdist;
  for (let i = 2; i <= 14; i++) {
    const t = i / 14 * G.tdist; pt.copy(camT).addScaledVector(cdir, t);
    if (pt.y < ground(pt.x, pt.z) + .5) { allowed = t - .5; break; }
    if (pin && (!inCave(pt.x, pt.z, -1.2) || pt.y > caveTop(pt.x, pt.z))) { allowed = t - .4; break; }
  }
  allowed = Math.max(pin ? 1.8 : 2.6, allowed);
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

// ---------- Kawasan & muzik ----------
const AREAS = { village: ['Kampung Pulau', 'Kawasan selamat — kedai & misi'], cave: ['Gua Kelawar', 'Gelap & berbahaya — kelawar & peti emas'], snow: ['Gunung Salji', 'Sejuk membeku — awas Golem Ais'], wild: ['Hutan Pulau', 'Slime merayau — kumpul kristal'] };
function updateArea(dt) {
  const p = player.pos;
  const a = inVillage(p.x, p.z, 2) ? 'village' : inCave(p.x, p.z, -.5) ? 'cave' : snowK(p.x, p.z, p.y) > .35 ? 'snow' : 'wild';
  if (a !== G.area) { const first = !G.area; G.area = a; if (!first || a !== 'village') areaBanner(...AREAS[a]); }
  G.caveK = damp(G.caveK, a === 'cave' ? 1 : 0, 3, dt);
  const sn = Math.min(1, snowK(p.x, p.z, p.y + 4) * 1.5); G.snowAmt = damp(G.snowAmt, sn, 2, dt);
}
function pickTheme(night) {
  if (G.state === 'menu' || G.state === 'loading') return 'menu';
  if (G.boss && G.boss.alive && Math.hypot(G.boss.pos.x - player.pos.x, G.boss.pos.z - player.pos.z) < 70) return 'boss';
  if (G.area === 'cave') return 'cave'; if (G.area === 'snow') return 'snow';
  return night > .5 ? 'night' : 'explore';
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
function updateNear() {
  let best = null, bd = 1e9;
  for (const n of npcs) { const d = Math.hypot(n.root.position.x - player.pos.x, n.root.position.z - player.pos.z); if (d < TALK_R && d < bd) { bd = d; best = { kind: 'npc', obj: n }; } }
  for (const c of chests) { if (c.opened) continue; const d = Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z); if (d < CHEST_R && d < bd && Math.abs(c.pos.y - player.pos.y) < 2) { bd = d; best = { kind: 'chest', obj: c }; } }
  if ((best && best.obj) !== (G.near && G.near.obj)) {
    G.near = best; show('talkBtn', !!best);
    if (best) { const k = touchOn() ? '' : keyLabel(ST.keys.talk[0]) + ' — '; $('talkBtn').textContent = k + (best.kind === 'chest' ? (best.obj.gold ? 'Buka peti emas' : 'Buka peti harta') : 'Bercakap: ' + best.obj.name); }
  }
}

// ---------- Gelung ----------
let last = performance.now(), frameN = 0, fpsAcc = 0, fpsN = 0, menuA = 0;
const snowFog = new THREE.Color(0xdfeaf2), caveFog = new THREE.Color(0x120e1c);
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
    for (const n of npcs) n.update(dt, player);
    updateNear(); updateArea(dt);
    G.spawnT -= dt; if (G.spawnT <= 0) { G.spawnT = 5; for (const k of ['slime', 'golem', 'bat']) if (count(k) < MAX[k]) spawnEnemy(k, 45); }
    if (player.dead && G.state === 'play') { G.state = 'dying'; show('talkBtn', false); setTimeout(gameOver, 1300); }
    updateCamera(dt); hud();
    if (frameN % 4 === 0) drawMinimap();
    G.saveT += dt; if (G.dirty && G.saveT > 3) { G.saveT = 0; persist(); }
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 5) { const fps = fpsN / fpsAcc; fpsAcc = fpsN = 0; if (fps < 24 && ST.quality === 'auto' && !G.autoLowered && !G.noAuto && !window.__noAuto) { G.autoLowered = true; applyQuality(); toast('Grafik AUTO: ditukar ke Rendah supaya lancar', 2500); } }
  } else if (G.state === 'dying') { player.update(dt, inp, world, fx, sfx); updateCamera(dt); }
  else if (G.state === 'ui' || G.state === 'over' || G.state === 'pause') { if (G.state === 'ui') { for (const n of npcs) n.update(dt, player); player.update(dt, { move: { x: 0, z: 0 } }, world, fx, sfx); updateCamera(dt); hud(); } }
  else if (G.state === 'menu') {
    menuA += dt * .05; const r = 150;
    camera.position.set(Math.sin(menuA) * r, 55, Math.cos(menuA) * r); camera.lookAt(0, 8, 0);
  }
  for (const c of chests) c.update(dt, fx);
  for (let i = shocks.length - 1; i >= 0; i--) { const s = shocks[i]; s.t += dt; const k = 1 + s.t * s.grow; s.m.scale.set(k, 1, k); s.m.material.opacity = Math.max(0, .9 * (1 - s.t / s.life)); if (s.t > s.life) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); } }
  fx.update(dt); updateFloaters(dt);
  // suasana kawasan: gua gelap, salji kabus putih
  const inGame = G.state !== 'menu' && G.state !== 'loading', ck = inGame ? G.caveK : 0, sk = inGame ? G.snowAmt : 0;
  if (sk > 0) L.fog.color.lerp(snowFog, sk * .5);
  if (ck > 0) { L.fog.color.lerp(caveFog, ck * .85); L.hemi.intensity *= 1 - ck * .75; L.dir.intensity *= 1 - ck * .85; }
  scene.fog.near = 70 - ck * 55; scene.fog.far = 360 - ck * 300 - sk * 160;
  world.caveLight.intensity = ck * 60 + (inGame && inCave(player.pos.x, player.pos.z, 20) ? 15 : 0);
  const focus = G.state === 'menu' ? tmp.set(0, 0, 0) : player.pos;
  const sd = dir.position.clone();
  dir.position.copy(focus).addScaledVector(sd, 140); dir.target.position.copy(focus); dir.target.updateMatrixWorld();
  torch.position.copy(player.pos).lerp(camera.position, .35); torch.position.y += 1.5; torch.intensity = Math.max(dn.night, ck) * 40;
  villageLight.intensity = dn.night * 120;
  const mu = world.motes.material.uniforms; mu.uTime.value = now / 1000; mu.uCenter.value.copy(G.state === 'menu' ? tmp.set(0, 8, 0) : player.pos); mu.uPR.value = renderer.getPixelRatio();
  const su = world.snow.material.uniforms; su.uTime.value = now / 1000; su.uCenter.value.copy(player.pos); su.uAmt.value = sk; su.uPR.value = renderer.getPixelRatio(); world.snow.visible = sk > .02;
  FADE.on.value = inGame ? 1 : 0; FADE.cam.value.copy(camera.position); FADE.tgt.value.set(player.pos.x, player.pos.y + 1.2, player.pos.z);
  if (frameN % 20 === 0) setTheme(pickTheme(dn.night));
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
    chests = world.chestSpots.map(sp => new Chest(scene, sp));
    villageLight.position.set(world.start.x, world.start.y + 5, world.start.z - 6);
    applyQuality(); refreshMenu(); G.state = 'menu'; setTheme('menu');
    renderer.compile(scene, camera);
    $('loadMsg').textContent = isTouch ? 'Tip: main dalam mod landskap.' : 'Sedia. Selamat bermain!';
  } catch (e) { $('loadMsg').textContent = 'Ralat memuatkan: ' + e.message; console.error(e); }
}, 30);

window.__game = { G, ST, get S() { return S; }, get player() { return player; }, get world() { return world; }, get npcs() { return npcs; }, get chests() { return chests; }, startGame, useSkill, usePotion, interact, openChest, buy, camera, keys, currentTheme, spawnEnemy, openSettings, showTutorial, touchOn };
