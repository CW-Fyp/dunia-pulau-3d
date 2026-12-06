// Pulau Kristal — gelung utama & semua sistem permainan.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { buildWorld, updateDayNight, ground, landPoint, rng, WATER, SWAY, inVillage, FADE, CAVE, SNOW, inCave, snowK, slope, VILLAGE } from './world.js';
import { Player, Slime, Golem, Bat, Chest, Particles, Coins, Fireballs, NPC, TYPES } from './entities.js';
import { Scorpion, makeMount, Boat, Deer, Birds, Walker, Collectible, makeRain, makeButterflies } from './creatures.js';
import { buildIslands, bakeMaps, ISLANDS, islandAt, MAP } from './islands.js';
import { WEAPONS, SKILLS, POTIONS, OUTFITS, QUEST_POOL, COIN_DROP, START_COINS, CHEST_REWARD, DEFAULT_KEYS, KEY_NAMES, MOUNTS, UPGRADE_MAX, upgradeCost, STORY, SIDE, ACH, LOGIN, FISH } from './items.js';
import { sfx, unlockAudio, setVolumes, setTheme, currentTheme } from './audio.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const SAVE = 'pulauKristal.v2', SAVE_V1 = 'pulauKristal.v1', SETS = 'pulauKristal.set', TOTAL = 12, TALK_R = 4.8, CHEST_R = 2.6;
const PAGES_URL = 'https://cw-fyp.github.io/dunia-pulau-3d/';
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clone = (o) => JSON.parse(JSON.stringify(o));
const now = () => performance.now() / 1000;

// ---------- Tetapan ----------
const ST = (() => {
  const old = load(SETS) || {};
  const st = Object.assign({ quality: 'auto', sound: true, music: true, musicVol: .6, sfxVol: .85, touchCtl: 'auto', tutSeen: false }, old);
  if (!('touchCtl' in old) && old.quality === 'high') st.quality = 'auto';
  st.keys = Object.assign(clone(DEFAULT_KEYS), old.keys || {});
  return st;
})();
const saveST = () => save(SETS, ST);
setVolumes(ST);
const touchOn = () => ST.touchCtl === 'on' || (ST.touchCtl === 'auto' && isTouch);

// ---------- Simpanan progres ----------
const DEF = () => ({
  lvl: 1, xp: 0, crystals: [], bossDone: false, coins: START_COINS, weapons: ['kayu'], weapon: 'kayu', skills: [], potions: { hp: 1, mp: 0 }, outfits: ['merah'], outfit: 'merah', daily: null, chests: null,
  story: { i: 0 }, side: {}, stats: { kills: 0, chests: 0, fish: 0, goldfish: 0, islands: ['utama'], bosses: [], arena: 0, raid: 0 }, achClaimed: [], achSeen: [], login: null,
  wlv: {}, mounts: [], mountSel: null, bossT: {}, arenaBest: 0, collected: { egg: [], petal: [], lava: [] }
});
function loadSave() {
  const s = load(SAVE); if (s) { const o = Object.assign(DEF(), s); o.stats = Object.assign(DEF().stats, s.stats || {}); o.collected = Object.assign(DEF().collected, s.collected || {}); return o; }
  const v1 = load(SAVE_V1); if (v1) return Object.assign(DEF(), { lvl: v1.lvl || 1, xp: v1.xp || 0, crystals: v1.crystals || [], bossDone: !!v1.bossDone });
  return null;
}
let S = DEF();

// ---------- Renderer, babak, pascaproses ----------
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
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: .38 }, uSat: { value: 1.12 }, uFlash: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat, uFlash; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(.299, .587, .114)); c.rgb = mix(vec3(l), c.rgb, uSat);
      float d = distance(vUv, vec2(.5)); c.rgb *= 1.0 - smoothstep(.42, .95, d) * uVig; c.rgb += uFlash; gl_FragColor = c; }`
});
composer.addPass(grade); composer.addPass(new OutputPass());

let world, isl, player, fx, coins, fireballs, boat, npcs = [], chests = [], collectibles = [], deer = [], birds = [], walkers = [], rain, butterflies, beam, arenaObj, bobber;
const G = {
  state: 'loading', enemies: [], boss: null, t: .1, crystals: 0, bossDone: false, bossSpawned: false,
  spawnT: 0, yaw: 0, tyaw: 0, pitch: .24, tpitch: .24, pboost: 0, dist: 8, tdist: isTouch ? 8.5 : 7.5, lastDrag: -9, shake: 0, r: rng(Date.now() & 0xffff), sfx,
  cd: { spin: 0, fire: 0, shield: 0 }, near: null, nearKey: '', dirty: false, saveT: 0, coinSfxT: 0, bloomOn: true, area: '', island: 'utama', caveK: 0, snowAmt: 0, autoLowered: false, noAuto: false, uiReturn: 'play',
  ev: null, fish: null, wx: { rain: 0, target: 0, storm: false, t: 50, flash: 0, bolt: 0 }, lastNight: 0, deepToastT: 0
};
const qNow = () => ST.quality === 'auto' ? (G.autoLowered ? 'low' : 'high') : ST.quality;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const rh = touchOn() && G.state === 'play' && h > w; $('rotateHint').classList.toggle('on', rh);
  clearTimeout(G.rotT); if (rh) G.rotT = setTimeout(() => $('rotateHint').classList.remove('on'), 5000);
  resetInput();
}
addEventListener('resize', resize);
function applyQuality() {
  const hi = qNow() === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, hi ? (isTouch ? 1.5 : 2) : (isTouch ? .85 : 1)));
  dir.castShadow = hi; G.bloomOn = hi;
  const ms = hi ? (isTouch ? 1024 : 2048) : 512;
  if (dir.shadow.mapSize.x !== ms) { dir.shadow.mapSize.set(ms, ms); if (dir.shadow.map) { dir.shadow.map.dispose(); dir.shadow.map = null; } }
  if (world) world.grass.count = hi ? world.grassTotal : Math.floor(world.grassTotal * .35);
  renderer.setSize(innerWidth, innerHeight, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
}
function applyTouch() {
  const on = touchOn(); document.body.classList.toggle('touchui', on);
  show('touch', on && ['play', 'ui', 'dying', 'pause', 'over'].includes(G.state));
  refreshSkillButtons(); G.near = null; G.nearKey = '_'; resetInput();
}

// ---------- UI kecil ----------
let toastTimer, areaTimer;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }
function areaBanner(name, sub) { const a = $('areaName'); a.querySelector('b').textContent = name; a.querySelector('small').textContent = sub; a.classList.add('show'); clearTimeout(areaTimer); areaTimer = setTimeout(() => a.classList.remove('show'), 2800); sfx('area'); }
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
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Simpan ----------
function persist() {
  if (!player || !world) return;
  S.lvl = player.lvl; S.xp = player.xp; S.crystals = world.crystals.filter(c => c.taken).map(c => c.id); S.bossDone = G.bossDone;
  save(SAVE, S); G.dirty = false;
}
function refreshQuest() {
  $('quest').innerHTML = G.bossDone ? 'Raja Slime tewas — teroka kepulauan!' : G.crystals >= TOTAL ? 'Kalahkan <b>Raja Slime</b>!' : `Kumpul kristal: <b>${G.crystals}</b>/${TOTAL}`;
}

// ---------- Misi harian ----------
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const yesterday = () => ymd(new Date(Date.now() - 864e5));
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
    if (S.daily.prog[id] >= q.n) { toast('Misi harian selesai! Tuntut di Tok Penghulu', 2600); sfx('quest'); }
  }
  G.dirty = true;
}

// ---------- Cerita, sampingan, cabaran ----------
const storyStep = () => STORY[S.story.i] || null;
const npcById = (id) => npcs.find(n => n.id === id);
function storyTarget() {
  const st = storyStep(); if (!st) return null;
  if (st.type === 'talk') { const n = npcById(st.npc); return n ? n.root.position : null; }
  if (st.type === 'kill') return isl.lairs[st.boss];
  return null;
}
function storyAdvance() {
  const st = storyStep(); if (!st) return;
  if (st.reward) { S.coins += st.reward; popCoins(); floater(player.pos.clone().setY(player.pos.y + 2.6), '+' + st.reward + ' syiling', '#ffd166'); }
  S.story.i++; sfx('quest'); G.dirty = true;
  const nx = storyStep();
  if (nx) toast('★ ' + nx.text, 3200); else { toast('★ Cerita utama tamat! Kamu wira Kepulauan Kristal!', 4000); sfx('win'); checkAch(); }
  placeMail(); renderTracker(); persist(); hud(true);
}
function sideState(id) { return S.side[id] || { st: 0, n: 0 }; }
const sideOpen = (q) => !q.needStory || S.story.i >= q.needStory;
function sideProgress(kind, n = 1) {
  for (const q of SIDE) {
    if (q.kind !== kind) continue; const s = sideState(q.id); if (s.st !== 1 || s.n >= q.n) continue;
    s.n = Math.min(q.n, s.n + n); S.side[q.id] = s;
    if (s.n >= q.n) { toast(`Misi "${q.name}" selesai! Kembali kepada ${npcById(q.npc).name}`, 3000); sfx('quest'); }
    else toast(`${q.name}: ${s.n}/${q.n}`, 1300);
  }
  refreshCollectibles(); renderTracker(); G.dirty = true;
}
function statVal(a) {
  const st = S.stats;
  return { kills: st.kills, chests: st.chests, fish: st.fish, goldfish: st.goldfish, islands: st.islands.length, bosses: st.bosses.length, arena: st.arena, raid: st.raid, lvl: player.lvl, mounts: S.mounts.length, upmax: Math.max(0, ...Object.values(S.wlv)), crystals: G.crystals, story: S.story.i >= STORY.length ? 1 : 0 }[a.stat] || 0;
}
function checkAch() {
  for (const a of ACH) if (!S.achSeen.includes(a.id) && statVal(a) >= a.n) { S.achSeen.push(a.id); toast('🏆 Cabaran tercapai: ' + a.text + ' — tuntut di Jurnal', 3200); sfx('achieve'); G.dirty = true; }
}
function renderTracker() {
  if (!world || !player) return;
  const rows = [];
  const st = storyStep(); if (st) rows.push(`<li class="story"><span>★ ${esc(st.text)}</span></li>`);
  for (const q of SIDE) { const s = sideState(q.id); if (s.st === 1) rows.push(`<li class="${s.n >= q.n ? 'done' : ''}"><span>${esc(q.name)}</span><b>${s.n >= q.n ? 'Hantar!' : s.n + '/' + q.n}</b></li>`); }
  if (S.daily) for (const id of S.daily.ids.filter(id => !S.daily.claimed.includes(id))) { const q = Q(id), p = S.daily.prog[id] || 0, d = p >= q.n; rows.push(`<li class="${d ? 'done' : ''}"><span>${esc(q.text)}</span><b>${d ? 'Tuntut!' : p + '/' + q.n}</b></li>`); }
  const html = rows.slice(0, 4).join(''); if ($('tracker').innerHTML !== html) $('tracker').innerHTML = html;
  const claimable = S.daily && S.daily.ids.some(id => qDone(id) && !S.daily.claimed.includes(id));
  for (const n of npcs) {
    const storyHere = st && st.type === 'talk' && st.npc === n.id;
    const sideHere = SIDE.some(q => { if (q.npc !== n.id) return false; const s = sideState(q.id); return (s.st === 0 && sideOpen(q) && !(n.id === 'mail' && S.story.i < 3)) || (s.st === 1 && s.n >= q.n); });
    n.mark.visible = storyHere || sideHere || (n.id === 'elder' && claimable);
  }
}

// ---------- Peti harta ----------
function ensureChests() { const t = today(); if (!S.chests || S.chests.date !== t) { S.chests = { date: t, opened: [] }; G.dirty = true; } for (const c of chests) c.setOpened(S.chests.opened.includes(c.id)); }
function openChest(c) {
  if (!c || c.opened) return;
  c.opened = true; c.openT = 0; c.glow.visible = false; S.chests.opened.push(c.id); S.stats.chests++;
  const [a, b] = c.gold ? CHEST_REWARD.gold : CHEST_REWARD.normal, amt = a + Math.floor(Math.random() * (b - a + 1));
  sfx('chest'); G.shake = .2; coins.spawn(c.pos.clone().add(new THREE.Vector3(0, .6, 0)), amt);
  fx.burst(c.pos.clone().setY(c.pos.y + .9), c.gold ? 0xffd166 : 0xfff1d6, 30, 4, 7, 1, 1, 10, 2.5);
  let msg = (c.gold ? 'Peti emas! ' : 'Peti harta! ') + '+' + amt + ' syiling';
  if (c.gold) { const p = Math.random() < .5 ? 'hp' : 'mp'; if ((S.potions[p] || 0) < 9) { S.potions[p] = (S.potions[p] || 0) + 1; msg += ' + ' + (p === 'hp' ? 'Ubat Nyawa' : 'Ubat Mana'); } }
  toast(msg, 2600); checkAch(); persist(); hud(true); G.nearKey = '_';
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
const wlv = (id) => S.wlv[id] || 0;
let shopTab = 'weapons';
function renderShop() {
  $('shopCoins').textContent = S.coins;
  document.querySelectorAll('#shop .tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === shopTab));
  let html = '';
  if (shopTab === 'weapons') html = WEAPONS.map(w => {
    const own = S.weapons.includes(w.id), eq = S.weapon === w.id, lv = wlv(w.id);
    if (w.boss && !own) return `<div class="card"><div class="ic">${ICON.sword('#555')}</div><h4>${w.name}</h4><p>${w.desc} Kalahkan ${TYPES[w.boss].name} untuk dapatkan.</p><button class="buy" disabled>🔒 Ganjaran boss</button></div>`;
    const btn = eq ? `<button class="buy eqd" disabled>Sedang digunakan</button>` : own ? `<button class="buy own" data-act="equip" data-id="${w.id}">Guna</button>` : `<button class="buy" data-act="buy" data-id="${w.id}" ${S.coins < w.price ? 'disabled' : ''}>Beli ${price(w.price)}</button>`;
    return `<div class="card ${eq ? 'eq' : ''}"><div class="ic">${ICON.sword(hex(w.blade))}</div><h4>${w.name}${lv ? ' +' + lv : ''}</h4><p>${w.desc}</p>${btn}</div>`;
  }).join('');
  if (shopTab === 'forge') html = WEAPONS.filter(w => S.weapons.includes(w.id)).map(w => {
    const lv = wlv(w.id), max = lv >= UPGRADE_MAX, cost = upgradeCost(w, lv);
    return `<div class="card ${S.weapon === w.id ? 'eq' : ''}"><div class="ic">${ICON.sword(hex(w.blade))}</div><h4>${w.name} +${lv}</h4><p>Kuasa x${(w.dmg * (1 + .12 * lv)).toFixed(1)}${max ? ' · MAKSIMUM' : ' → x' + (w.dmg * (1 + .12 * (lv + 1))).toFixed(1)}</p>${max ? '<button class="buy eqd" disabled>Tahap maksimum</button>' : `<button class="buy" data-act="forge" data-id="${w.id}" ${S.coins < cost ? 'disabled' : ''}>Tempa +${lv + 1} ${price(cost)}</button>`}</div>`;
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
  if (shopTab === 'mounts') html = MOUNTS.map(m => {
    const own = S.mounts.includes(m.id), sel = S.mountSel === m.id;
    const btn = sel ? `<button class="buy eqd" disabled>Dipilih · ${touchOn() ? 'butang 🐎' : 'kekunci ' + keyLabel(ST.keys.mount[0])}</button>` : own ? `<button class="buy own" data-act="equip" data-id="${m.id}">Pilih</button>` : `<button class="buy" data-act="buy" data-id="${m.id}" ${S.coins < m.price ? 'disabled' : ''}>Beli ${price(m.price)}</button>`;
    return `<div class="card ${sel ? 'eq' : ''}"><div class="ic" style="font-size:30px">${m.id === 'kuda' ? '🐎' : '🐅'}</div><h4>${m.name}</h4><p>${m.desc}</p>${btn}</div>`;
  }).join('');
  if (shopTab === 'outfits') html = OUTFITS.map(o => {
    const own = S.outfits.includes(o.id), eq = S.outfit === o.id;
    const btn = eq ? `<button class="buy eqd" disabled>Sedang dipakai</button>` : own ? `<button class="buy own" data-act="equip" data-id="${o.id}">Pakai</button>` : `<button class="buy" data-act="buy" data-id="${o.id}" ${S.coins < o.price ? 'disabled' : ''}>Beli ${price(o.price)}</button>`;
    const sw = `<div style="width:34px;height:40px;border-radius:8px;background:linear-gradient(90deg,${hex(o.tunic)} 50%,${hex(o.cape)} 50%);box-shadow:inset 0 -10px 0 ${hex(o.pants)}"></div>`;
    return `<div class="card ${eq ? 'eq' : ''}"><div class="ic">${sw}</div><h4>${o.name}</h4><p>${o.desc}</p>${btn}</div>`;
  }).join('');
  $('shopList').innerHTML = html || '<p class="sub">Tiada barang.</p>';
}
const applyWeapon = () => { player.setWeapon(S.weapon); player.wmul = 1 + .12 * wlv(S.weapon); };
function buy(id) {
  const item = WEAPONS.find(x => x.id === id) || SKILLS.find(x => x.id === id) || POTIONS.find(x => x.id === id) || OUTFITS.find(x => x.id === id) || MOUNTS.find(x => x.id === id);
  if (!item || item.boss || S.coins < item.price) { sfx('deny'); return; }
  if (POTIONS.includes(item)) { if ((S.potions[id] || 0) >= 9) return; S.potions[id] = (S.potions[id] || 0) + 1; $('shopTalk').textContent = '"Simpan baik-baik, mungkin selamatkan nyawa!"'; }
  else if (WEAPONS.includes(item)) { if (S.weapons.includes(id)) return; S.weapons.push(id); S.weapon = id; applyWeapon(); $('shopTalk').textContent = `"${item.name}! Pilihan seorang wira."`; fx.burst(player.pos.clone().setY(player.pos.y + 1.5), item.trail, 24, 4, 5, .8, 1, 8, 2); }
  else if (SKILLS.includes(item)) { if (S.skills.includes(id)) return; S.skills.push(id); $('shopTalk').textContent = `"Kuasa ${item.name} kini milik awak. Guna dengan bijak."`; }
  else if (MOUNTS.includes(item)) { if (S.mounts.includes(id)) return; S.mounts.push(id); S.mountSel = id; $('shopTalk').textContent = `"${item.name} — setia dan laju! Tekan butang tunggang."`; sfx('mount'); }
  else { if (S.outfits.includes(id)) return; S.outfits.push(id); S.outfit = id; player.setOutfit(id); $('shopTalk').textContent = '"Segak! Macam pahlawan dalam hikayat."'; }
  S.coins -= item.price; sfx('buy'); checkAch(); persist(); renderShop(); refreshSkillButtons(); hud(true);
}
function forge(id) {
  const w = WEAPONS.find(x => x.id === id), lv = wlv(id); if (!w || lv >= UPGRADE_MAX || !S.weapons.includes(id)) return;
  const cost = upgradeCost(w, lv); if (S.coins < cost) { sfx('deny'); return; }
  S.coins -= cost; S.wlv[id] = lv + 1; if (S.weapon === id) applyWeapon();
  sfx('buy'); sfx('slam'); G.shake = .2; fx.burst(player.pos.clone().setY(player.pos.y + 1.4), 0xffa040, 30, 5, 6, .8, 1, 10, 3);
  $('shopTalk').textContent = `"Tang! Tang! ${w.name} kini +${lv + 1}!"`; checkAch(); persist(); renderShop(); hud(true);
}
function equip(id) {
  if (WEAPONS.some(w => w.id === id) && S.weapons.includes(id)) { S.weapon = id; applyWeapon(); }
  if (OUTFITS.some(o => o.id === id) && S.outfits.includes(id)) { S.outfit = id; player.setOutfit(id); }
  if (MOUNTS.some(m => m.id === id) && S.mounts.includes(id)) { S.mountSel = id; if (player.mount) player.setMount(makeMount(id)); }
  sfx('coin'); persist(); renderShop(); refreshSkillButtons();
}
$('shopList').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act; if (a === 'buy') buy(b.dataset.id); else if (a === 'forge') forge(b.dataset.id); else equip(b.dataset.id); });
document.querySelectorAll('#shop .tabs button').forEach(b => b.addEventListener('click', () => { shopTab = b.dataset.tab; sfx('click'); renderShop(); }));

// ---------- Tok Penghulu ----------
function renderElder(storySay) {
  ensureDaily();
  $('elderTalk').textContent = storySay ? `"${storySay}"` : G.bossDone ? '"Terima kasih, wira! Teroka pulau-pulau lain dengan bot di jeti selatan."'
    : G.bossSpawned ? '"Raja Slime sudah bangkit! Kalahkan dia sebelum pulau ini musnah!"'
      : `"Kristal suci bertaburan di seluruh pulau. Sudah ${G.crystals} daripada ${TOTAL}. Ikut bintang emas untuk cerita."`;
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

// ---------- Dialog NPC cerita/sampingan ----------
function dialog(name, text, buttons) {
  $('dName').textContent = name; $('dText').textContent = text;
  $('dBtns').innerHTML = ''; for (const [label, fn, primary] of buttons) { const b = document.createElement('button'); b.textContent = label; if (primary) b.className = 'primary'; b.onclick = () => { sfx('click'); fn(); }; $('dBtns').appendChild(b); }
  openUi('dialog');
}
function talkNpc(n) {
  const st = storyStep();
  if (n.role === 'merchant') { openUi('shop'); $('shopTalk').textContent = '"Selamat datang! Barang baik, harga patut."'; renderShop(); return; }
  if (n.id === 'elder') { const storyHere = st && st.type === 'talk' && st.npc === 'elder'; openUi('elder'); renderElder(storyHere ? st.say : null); if (storyHere) storyAdvance(); return; }
  if (st && st.type === 'talk' && st.npc === n.id) { dialog(n.name, '"' + st.say + '"', [['Baik, saya bantu!', () => { closeUi(); storyAdvance(); }, true]]); return; }
  const q = SIDE.find(x => x.npc === n.id), s = q && sideState(q.id);
  const greet = { mail: 'Terima kasih selamatkan saya, abang!', hassan: 'Laut tenang hari ni. Nak pancing? Pergi ke hujung jeti!', puteri: 'Selamat datang ke Pulau Sakura, wira.', tempa: 'Panas di sini! Hati-hati dengan lahar.' }[n.id] || 'Hai!';
  if (n.id === 'mail' && S.story.i < 3) { dialog(n.name, '"Tolong! Ratu Kelawar ada di sini... kalahkan dia dulu!"', [['Tunggu sekejap!', closeUi, true]]); return; }
  if (!q || !sideOpen(q)) { dialog(n.name, '"' + greet + '"', [['Tutup', closeUi, true]]); return; }
  if (s.st === 0) dialog(n.name, `"${greet} Boleh tolong saya? ${q.text}." Ganjaran: ${q.reward} syiling.`, [['Terima misi', () => { S.side[q.id] = { st: 1, n: 0 }; sfx('quest'); toast('Misi sampingan: ' + q.name, 2200); closeUi(); refreshCollectibles(); renderTracker(); persist(); }, true], ['Nanti dulu', closeUi]]);
  else if (s.st === 1 && s.n >= q.n) dialog(n.name, `"Hebat! Terima kasih banyak-banyak!" (+${q.reward} syiling)`, [['Tuntut ganjaran', () => { S.side[q.id] = { st: 2, n: q.n }; S.coins += q.reward; popCoins(); sfx('quest'); fx.burst(player.pos.clone().setY(player.pos.y + 1.5), 0xffcf3a, 24, 4, 6, .9, 1, 10, 2); closeUi(); renderTracker(); persist(); hud(true); }, true]]);
  else if (s.st === 1) dialog(n.name, `"${q.text}. Setakat ini: ${s.n}/${q.n}."`, [['Baik', closeUi, true]]);
  else dialog(n.name, '"' + greet + ' Terima kasih atas bantuan dulu!"', [['Tutup', closeUi, true]]);
}

function openUi(id) { $('rotateHint').classList.remove('on'); if (G.state === 'play') G.uiReturn = 'play'; if (G.fish) stopFish(); G.state = 'ui'; show('talkBtn', false); G.nearKey = '_'; show(id, true); resetInput(); }
function closeUi() { for (const id of ['shop', 'elder', 'dialog', 'journal', 'worldMap', 'login']) show(id, false); if (G.state === 'ui') { G.state = G.uiReturn || 'play'; G.near = null; G.nearKey = '_'; } resetInput(); }
$('shopClose').onclick = closeUi; $('elderClose').onclick = closeUi;
$('talkBtn').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (G.near) G.near.act(); });

// ---------- Musuh: kolam ikut pulau ----------
function pickType(x, z) {
  const d = Math.hypot(x - world.start.x, z - world.start.z), k = G.r();
  if (d < 70) return k < .85 ? 'green' : 'blue';
  if (d < 150) return k < .45 ? 'green' : k < .85 ? 'blue' : 'purple';
  return k < .25 ? 'green' : k < .6 ? 'blue' : 'purple';
}
function islandPoint(id, minH = 1.5) {
  const I = ISLANDS.find(i => i.id === id), j = isl.islands[id].jetty;
  for (let k = 0; k < 40; k++) {
    const a = G.r() * 6.283, d = Math.sqrt(G.r()) * I.r * .9, x = I.x + Math.sin(a) * d, z = I.z + Math.cos(a) * d, h = ground(x, z);
    if (h > minH && slope(x, z) < .9 && Math.hypot(x - j.start.x, z - j.start.z) > 14) return new THREE.Vector3(x, h, z);
  }
  return null;
}
const POOLS = [
  { id: 'slime', island: 'utama', max: 26, pt: () => { const p = landPoint(G.r, 0, 0, 160, 1.2); return p && snowK(p.x, p.z, p.y) < .3 && Math.hypot(p.x - isl.arena.x, p.z - isl.arena.z) > 14 ? p : null; }, make: (p) => new Slime(scene, pickType(p.x, p.z), p) },
  { id: 'golem', island: 'utama', max: 5, pt: () => { const a = G.r() * 6.283, d = Math.sqrt(G.r()) * SNOW.r, x = SNOW.x + Math.cos(a) * d, z = SNOW.z + Math.sin(a) * d, h = ground(x, z); return snowK(x, z, h) > .5 && slope(x, z) < 1 ? new THREE.Vector3(x, h, z) : null; }, make: (p) => new Golem(scene, p) },
  { id: 'bat', island: 'utama', max: 7, near: 10, pt: () => { const a = G.r() * 6.283, d = 2 + Math.sqrt(G.r()) * (CAVE.r - 5), x = CAVE.x + Math.sin(a) * d, z = CAVE.z + Math.cos(a) * d; return new THREE.Vector3(x, ground(x, z), z); }, make: (p) => new Bat(scene, p) },
  { id: 'sand', island: 'pasir', max: 12, pt: () => islandPoint('pasir'), make: (p) => new Slime(scene, 'sand', p) },
  { id: 'scorp', island: 'pasir', max: 6, pt: () => islandPoint('pasir', 2), make: (p) => new Scorpion(scene, p) },
  { id: 'pink', island: 'sakura', max: 10, pt: () => islandPoint('sakura'), make: (p) => new Slime(scene, 'pink', p) },
  { id: 'ghost', island: 'sakura', max: 7, pt: () => islandPoint('sakura', 2), make: (p) => new Bat(scene, p, 'ghost') },
  { id: 'lavaS', island: 'berapi', max: 10, pt: () => islandPoint('berapi', 2), make: (p) => new Slime(scene, 'lava', p) },
  { id: 'magma', island: 'berapi', max: 4, pt: () => islandPoint('berapi', 6), make: (p) => new Golem(scene, p, 'magma') }
];
const nearIsland = (id, pad = 200) => { const I = ISLANDS.find(i => i.id === id); return Math.hypot(player.pos.x - I.x, player.pos.z - I.z) < I.r + pad; };
function spawnPool(P, far = 40) {
  for (let i = 0; i < 12; i++) {
    const p = P.pt(); if (!p) continue;
    if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < (P.near || far) || inVillage(p.x, p.z, 10)) continue;
    const e = P.make(p); e.pool = P.id; G.enemies.push(e); return;
  }
}
const BOSSES = { batqueen: (p) => new Bat(scene, p, 'batqueen'), iceking: (p) => new Golem(scene, p, 'iceking'), scorpking: (p) => new Scorpion(scene, p, 'scorpking'), ghostqueen: (p) => new Bat(scene, p, 'ghostqueen'), magmaboss: (p) => new Golem(scene, p, 'magmaboss') };
function bossTick() {
  for (const id in BOSSES) {
    const L0 = isl.lairs[id]; if (!L0 || G.enemies.some(e => e.bossId === id)) continue;
    if (Math.hypot(player.pos.x - L0.x, player.pos.z - L0.z) > 60) continue;
    if (Date.now() - (S.bossT[id] || 0) < 300000) continue;
    const e = BOSSES[id](L0.clone()); e.bossId = id; e.home = L0.clone(); e.pool = 'boss'; G.enemies.push(e);
    fx.burst(L0.clone().setY(L0.y + 2), TYPES[id].color, 40, 8, 8, 1.2, 1.6, 10, 2); sfx('horn'); G.shake = .4;
    toast(`👑 ${TYPES[id].name} muncul!`, 2600);
  }
}
G.summonKind = (kind, at, n) => {
  if (G.enemies.filter(e => e.pool === 'minion').length > 8) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, p = new THREE.Vector3(at.x + Math.sin(a) * 4, 0, at.z + Math.cos(a) * 4); p.y = ground(p.x, p.z);
    const e = kind === 'scorpion' ? new Scorpion(scene, p) : kind === 'ghost' ? new Bat(scene, p, 'ghost') : kind === 'bat' ? new Bat(scene, p) : new Slime(scene, 'green', p);
    e.pool = 'minion'; G.enemies.push(e); fx.burst(p.clone().setY(p.y + 1), e.T.color, 10, 4, 4, .6, 1, 10, 1.5);
  }
};
G.summon = (at) => G.summonKind('green', at, 2);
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
G.golemSlam = (at, dmg, radius = 3.8, type = 'golem') => {
  const col = { golem: 0x9fe8ff, iceking: 0x9fe8ff, magma: 0xff7a2f, magmaboss: 0xff5a1a, sand: 0xe8c15a }[type] || 0xffffff;
  sfx('slam'); G.shake = Math.max(G.shake, radius > 5 ? .8 : .5); ring(at, col, radius * 2.4, .45);
  fx.burst(at, col, 26, radius * 1.8, 6, .8, 1.2, 14, 1.5);
  if (!dmg) return;
  const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
  if (d < radius && player.pos.y - ground(player.pos.x, player.pos.z) < .9 && player.shieldT <= 0) { if (player.hurt(dmg, at, sfx)) G.onPlayerHurt(dmg); }
};
G.onPlayerHurt = (d) => { floater(player.pos.clone().setY(player.pos.y + 2.4), '-' + d, '#ff6b81'); G.shake = Math.max(G.shake, .35); };

function spawnBoss() {
  if (G.bossSpawned || G.bossDone) return;
  const p = landPoint(G.r, player.pos.x + Math.sin(player.face) * 26, player.pos.z + Math.cos(player.face) * 26, 18, 1.5) || landPoint(G.r, player.pos.x, player.pos.z, 40, 1.5) || landPoint(G.r, 0, 0, 120, 2);
  G.boss = new Slime(scene, 'boss', p); G.boss.pool = 'boss'; G.enemies.push(G.boss); G.bossSpawned = true;
  fx.burst(p, 0x8a3cff, 50, 10, 10, 1.2, 2, 14, 2); sfx('slam'); G.shake = .6;
  toast('Raja Slime telah bangkit!', 3000); refreshQuest();
}
function addXp(n) {
  player.xp += n;
  while (player.xp >= player.xpNeed) {
    player.xp -= player.xpNeed; player.setLevel(player.lvl + 1);
    sfx('level'); toast('Naik Level ' + player.lvl + '!'); fx.burst(player.pos.clone().setY(player.pos.y + 1), 0xffd166, 36, 6, 8, 1, 1, 10, 2); ring(player.pos, 0xffd166, 12, .6); checkAch();
  }
}

// ---------- Tempur ----------
const FLY = new Set(['bat', 'ghost', 'batqueen', 'ghostqueen']);
const midY = (e) => FLY.has(e.type) ? e.pos.y : e.pos.y + e.T.size;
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
  const [a, b] = COIN_DROP[e.type] || [5, 10]; const cp = e.pos.clone(); cp.y = Math.max(ground(cp.x, cp.z), cp.y - 1); coins.spawn(cp, a + Math.floor(Math.random() * (b - a + 1)));
  S.stats.kills++; questProgress('kill', e.type === 'boss' ? 'any' : e.type);
  if (e.ev && G.ev) G.ev.kills++;
  if (e === G.boss) win();
  if (e.bossId) bossDefeated(e.bossId);
  checkAch(); G.dirty = true;
}
function bossDefeated(id) {
  S.bossT[id] = Date.now(); const T = TYPES[id];
  if (!S.stats.bosses.includes(id)) {
    S.stats.bosses.push(id); const w = WEAPONS.find(x => x.boss === id);
    if (w && !S.weapons.includes(w.id)) { S.weapons.push(w.id); setTimeout(() => { toast(`⚔️ Senjata baharu: ${w.name}! Pilih di Pak Dagang`, 4000); sfx('achieve'); }, 1400); }
  }
  toast(`👑 ${T.name} tewas!`, 2600); sfx('win'); ring(player.pos, T.color, 14, .8);
  const st = storyStep(); if (st && st.type === 'kill' && st.boss === id) setTimeout(storyAdvance, 2000);
  checkAch(); persist();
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

// ---------- Kuasa, ubat, tunggangan ----------
function useSkill(id) {
  if (G.state !== 'play' || player.dead || !S.skills.includes(id) || player.boat) return;
  if (player.mount) toggleMount();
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
function toggleMount() {
  if (G.state !== 'play' || player.dead || player.boat) return;
  if (player.mount) { player.setMount(null); sfx('mount'); fx.burst(player.pos.clone().setY(player.pos.y + .5), 0xd9cfae, 10, 3, 2, .5); return; }
  if (!S.mountSel) { toast('Beli tunggangan di Pak Dagang (tab Tunggangan)', 1800); sfx('deny'); return; }
  if (player.swimming || inCave(player.pos.x, player.pos.z)) { toast('Tak boleh menunggang di sini', 1400); sfx('deny'); return; }
  player.setMount(makeMount(S.mountSel)); sfx('mount'); fx.burst(player.pos.clone().setY(player.pos.y + .5), 0xd9cfae, 16, 4, 3, .6);
}
function refreshSkillButtons() { for (const s of SKILLS) show('sk_' + s.id, touchOn() && S.skills.includes(s.id)); show('bMount', touchOn() && !!S.mountSel); }

// ---------- Bot & jeti ----------
function landNear() {
  for (const j of isl.jetties) if (Math.hypot(j.end.x - boat.pos.x, j.end.z - boat.pos.z) < 9) return new THREE.Vector3(j.end.x - j.dir.x * 1.5, j.end.y, j.end.z - j.dir.z * 1.5);
  for (let r2 = 2.5; r2 <= 7.5; r2 += 1) for (let k = 0; k < 24; k++) {
    const a = k / 24 * 6.283, x = boat.pos.x + Math.sin(a) * r2, z = boat.pos.z + Math.cos(a) * r2, h = ground(x, z);
    if (h > .3 && slope(x, z) < 1.2) return new THREE.Vector3(x, h, z);
  }
  return null;
}
function board() { if (player.mount) player.setMount(null); player.boat = boat; boat.speed = 0; sfx('splash'); G.nearKey = '_'; toast('⛵ Belayar! Guna joystick/kekunci arah untuk kemudi', 2400); }
function disembark(p) { player.boat = null; player.pos.copy(p); player.vel.set(0, 0, 0); sfx('splash'); G.nearKey = '_'; }
function callBoat(j) { callBoatSilent(j); sfx('horn'); toast('⚓ Bot tiba di jeti', 1600); fx.burst(boat.pos.clone().setY(.3), 0xffffff, 20, 4, 3, .8, 1.2, 6, 1.2); G.nearKey = '_'; }
function callBoatSilent(j) { boat.pos.set(j.dock.x, 0, j.dock.z); boat.heading = Math.atan2(j.dir.x, j.dir.z); boat.speed = 0; }

// ---------- Memancing ----------
function startFish(j) {
  if (G.fish) return; G.fish = { st: 'wait', t: 2 + Math.random() * 3, j };
  bobber.visible = true; bobber.position.set(j.end.x + j.dir.x * 4, WATER, j.end.z + j.dir.z * 4);
  player.face = Math.atan2(j.dir.x, j.dir.z); $('fishText').textContent = 'Menunggu ikan…'; $('fishPull').classList.remove('go'); show('fishUi', true); show('talkBtn', false); G.nearKey = '_'; sfx('splash');
}
function stopFish() { G.fish = null; if (bobber) bobber.visible = false; show('fishUi', false); G.nearKey = '_'; }
function pullFish() {
  const F = G.fish; if (!F) return;
  if (F.st !== 'bite') { $('fishText').textContent = 'Terlalu awal! Tunggu…'; F.t = 1.5 + Math.random() * 2.5; F.st = 'wait'; sfx('deny'); return; }
  const tot = FISH.reduce((a, f) => a + f.w, 0); let r = Math.random() * tot, f = FISH[0]; for (const x of FISH) { r -= x.w; if (r <= 0) { f = x; break; } }
  S.coins += f.coins; S.stats.fish++; if (f.gold) S.stats.goldfish++;
  sfx('fish'); popCoins(); floater(bobber.position.clone().setY(1.5), `${f.name} +${f.coins}`, f.color);
  fx.burst(bobber.position.clone().setY(.4), 0xbfefff, 20, 3, 6, .8, 1, 12, 1.5);
  $('fishText').textContent = `Dapat ${f.name}! Tunggu lagi…`; $('fishPull').classList.remove('go');
  F.st = 'wait'; F.t = 2.5 + Math.random() * 3; sideProgress('fish'); checkAch(); persist(); hud(true);
}
$('fishPull').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pullFish(); });
$('fishStop').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); stopFish(); });
function fishTick(dt) {
  const F = G.fish; if (!F) return;
  if (Math.hypot(player.pos.x - F.j.end.x, player.pos.z - F.j.end.z) > 6 || player.boat || player.dead) { stopFish(); return; }
  F.t -= dt; bobber.position.y = WATER + .05 + Math.sin(now() * 3) * .05 - (F.st === 'bite' ? .25 : 0);
  if (F.st === 'wait' && F.t <= 0) { F.st = 'bite'; F.t = 1.1; $('fishText').textContent = 'Ikan makan umpan!'; $('fishPull').classList.add('go'); sfx('bite'); fx.burst(bobber.position.clone(), 0xffffff, 8, 2, 2, .5, .8, 8, 1.2); }
  else if (F.st === 'bite' && F.t <= 0) { F.st = 'wait'; F.t = 2 + Math.random() * 3; $('fishText').textContent = 'Ikan terlepas! Tunggu lagi…'; $('fishPull').classList.remove('go'); }
}

// ---------- Acara: Batu Cabaran & serangan malam ----------
const EVW = [['green', 'green', 'green', 'blue', 'blue', 'green'], ['blue', 'blue', 'purple', 'blue', 'purple'], ['purple', 'purple', 'purple', 'blue', 'blue', 'purple']];
function evSpawn(kind, center, rad, raid) {
  for (let k = 0; k < 10; k++) {
    const a = Math.random() * 6.283, p = new THREE.Vector3(center.x + Math.sin(a) * rad, 0, center.z + Math.cos(a) * rad); p.y = ground(p.x, p.z);
    if (p.y < 1 || slope(p.x, p.z) > 1) continue;
    const e = new Slime(scene, kind, p); e.pool = 'event'; e.ev = true; if (raid) e.raid = true; G.enemies.push(e); fx.burst(p.clone().setY(p.y + 1), e.T.color, 12, 4, 6, .7, 1.2, 10, 2); return;
  }
}
function startArena() {
  if (G.ev) return; G.ev = { type: 'arena', t: 0, dur: 120, wave: 0, kills: 0, center: isl.arena.clone() };
  sfx('horn'); toast('⚔️ Batu Cabaran bermula! 3 gelombang dalam 120 saat', 2600); arenaWave(); G.nearKey = '_';
}
function arenaWave() { const E = G.ev; for (const k of EVW[E.wave]) evSpawn(k, E.center, 9, false); }
function endEvent(ok) {
  const E = G.ev; if (!E) return;
  for (const e of G.enemies) if (e.ev && e.alive) { e.alive = false; e.dying = .2; }
  G.ev = null; show('evBar', false);
  if (!ok) { toast(E.type === 'arena' ? 'Masa tamat — cuba lagi!' : 'Penceroboh berundur... cuba lagi malam esok', 2600); sfx('deny'); return; }
  const rw = E.type === 'arena' ? 300 : 350; S.coins += rw; popCoins(); addXp(120); sfx('win');
  if (E.type === 'arena') { S.stats.arena++; const tm = Math.round(E.t); const rec = !S.arenaBest || tm < S.arenaBest; if (rec) S.arenaBest = tm; toast(`🏆 Batu Cabaran menang! ${tm}s · +${rw} syiling${rec ? ' · rekod baharu!' : ''}`, 3500); }
  else { S.stats.raid++; toast(`🏆 Kampung selamat! +${rw} syiling`, 3500); }
  fx.burst(player.pos.clone().setY(player.pos.y + 2), 0xffd166, 50, 7, 10, 1.2, 1.2, 8, 2.5); checkAch(); persist(); hud(true);
}
function startRaid() {
  if (G.ev) return; G.ev = { type: 'raid', t: 0, dur: 100, kills: 0, need: 12, center: new THREE.Vector3(VILLAGE.x, VILLAGE.y, VILLAGE.z), spawnT: 0 };
  sfx('horn'); toast('🌙 Serangan malam! Pertahankan kampung — kalahkan 12 penceroboh', 3200);
}
function evTick(dt, night) {
  if (!G.ev && night > .6 && G.lastNight <= .6 && G.island === 'utama' && Math.hypot(player.pos.x - VILLAGE.x, player.pos.z - VILLAGE.z) < 130 && player.lvl >= 2 && !player.boat && Math.random() < .65) {
    startRaid();
  }
  G.lastNight = night;
  const E = G.ev; if (!E) return;
  E.t += dt; const left = Math.max(0, E.dur - E.t);
  if (E.type === 'arena') {
    const alive = G.enemies.filter(e => e.ev && e.alive).length;
    if (alive === 0) { E.wave++; if (E.wave >= EVW.length) { endEvent(true); return; } toast(`Gelombang ${E.wave + 1}/3!`, 1400); sfx('horn'); arenaWave(); }
    $('evText').textContent = `⚔️ Batu Cabaran — gelombang ${E.wave + 1}/3 · ${Math.ceil(left)}s`;
    if (Math.hypot(player.pos.x - E.center.x, player.pos.z - E.center.z) > 45) { endEvent(false); return; }
  } else {
    E.spawnT -= dt; if (E.spawnT <= 0 && G.enemies.filter(e => e.ev && e.alive).length < 8) { E.spawnT = 7; for (let i = 0; i < 3; i++) evSpawn(Math.random() < .3 ? 'purple' : Math.random() < .5 ? 'blue' : 'green', E.center, 30, true); }
    $('evText').textContent = `🌙 Pertahankan kampung — ${E.kills}/${E.need} · ${Math.ceil(left)}s`;
    if (E.kills >= E.need) { endEvent(true); return; }
  }
  $('evFill').style.width = (left / E.dur * 100) + '%'; show('evBar', true);
  if (left <= 0) endEvent(false);
}

// ---------- Hadiah log masuk harian ----------
function checkLogin() {
  const t = today(); if (S.login && S.login.date === t) return false;
  const streak = S.login && S.login.date === yesterday() ? (S.login.streak % 7) + 1 : 1;
  $('loginDays').innerHTML = LOGIN.map((r, i) => `<div class="day ${i + 1 < streak ? 'done' : ''} ${i + 1 === streak ? 'now' : ''}">Hari ${i + 1}<b>${r.coins ? r.coins + ' 🪙' : ''}${r.hp ? ' ' + r.hp + '❤️' : ''}${r.mp ? ' ' + r.mp + '💧' : ''}</b></div>`).join('');
  $('loginClaim').onclick = () => {
    const r = LOGIN[streak - 1]; if (r.coins) S.coins += r.coins; if (r.hp) S.potions.hp = Math.min(9, (S.potions.hp || 0) + r.hp); if (r.mp) S.potions.mp = Math.min(9, (S.potions.mp || 0) + r.mp);
    S.login = { date: t, streak }; sfx('achieve'); popCoins(); closeUi(); persist(); hud(true); toast(`🎁 Hadiah hari ke-${streak} dituntut!`, 2200);
  };
  openUi('login'); return true;
}

// ---------- Jurnal ----------
let jTab = 'story';
function renderJournal() {
  $('jCoins').textContent = S.coins;
  document.querySelectorAll('#jTabs button').forEach(b => b.classList.toggle('on', b.dataset.j === jTab));
  let h = '';
  if (jTab === 'story') h = STORY.map((st, i) => `<div class="q ${i > S.story.i ? 'locked' : ''}"><div><b>${i < S.story.i ? '✅' : i === S.story.i ? '★' : '🔒'} ${esc(i <= S.story.i ? st.text : '???')}</b>${st.reward ? `<span class="tag">+${st.reward}</span>` : ''}</div></div>`).join('') + (S.story.i >= STORY.length ? '<p class="sub">🎉 Cerita utama tamat!</p>' : '');
  if (jTab === 'side') h = SIDE.map(q => { const s = sideState(q.id), n = npcById(q.npc); const st = !sideOpen(q) ? '🔒 Selamatkan Adik Mail dahulu' : s.st === 0 ? `Jumpa ${n.name}` : s.st === 1 ? (s.n >= q.n ? `Hantar kepada ${n.name}!` : `${s.n}/${q.n}`) : '✅ Selesai'; return `<div class="q"><div><b>${esc(q.name)}</b> <span class="tiny">· ${esc(q.text)} · ${q.reward} syiling</span></div><button disabled>${st}</button><div class="bar"><i style="width:${(s.st === 2 ? 1 : s.n / q.n) * 100}%"></i></div></div>`; }).join('');
  if (jTab === 'ach') h = ACH.map(a => { const v = Math.min(a.n, statVal(a)), cl = S.achClaimed.includes(a.id), done = v >= a.n; return `<div class="q"><div><b>🏆 ${esc(a.text)}</b> <span class="tiny">· ${a.reward} syiling</span></div><button data-ach="${a.id}" ${!done || cl ? 'disabled' : ''}>${cl ? 'Dituntut' : done ? 'Tuntut +' + a.reward : v + '/' + a.n}</button><div class="bar"><i style="width:${v / a.n * 100}%"></i></div></div>`; }).join('') + (S.arenaBest ? `<p class="tiny">Rekod Batu Cabaran: ${S.arenaBest}s</p>` : '');
  if (jTab === 'daily') { ensureDaily(); h = S.daily.ids.map(id => { const q = Q(id), p = S.daily.prog[id] || 0, cl = S.daily.claimed.includes(id); return `<div class="q"><div><b>${esc(q.text)}</b> <span class="tiny">· ${q.reward} syiling (tuntut di Tok Penghulu)</span></div><button disabled>${cl ? 'Dituntut' : p >= q.n ? 'Siap!' : p + '/' + q.n}</button><div class="bar"><i style="width:${p / q.n * 100}%"></i></div></div>`; }).join(''); }
  $('jBody').innerHTML = h;
}
$('jBody').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-ach]'); if (!b || b.disabled) return;
  const a = ACH.find(x => x.id === b.dataset.ach); if (!a || S.achClaimed.includes(a.id) || statVal(a) < a.n) return;
  S.achClaimed.push(a.id); S.coins += a.reward; sfx('achieve'); popCoins(); persist(); renderJournal(); hud(true);
});
document.querySelectorAll('#jTabs button').forEach(b => b.addEventListener('click', () => { jTab = b.dataset.j; sfx('click'); renderJournal(); }));
function openJournal() { if (G.state !== 'play') return; renderJournal(); openUi('journal'); }
$('journalBtn').onclick = openJournal; $('jClose').onclick = closeUi;

// ---------- Peta dunia ----------
const wm = $('wmCanvas').getContext('2d');
const toMap = (x, z, P) => [(x - MAP.x0) / MAP.size * P, (z - MAP.z0) / MAP.size * P];
function star(g, x, y, r) { g.save(); g.fillStyle = '#ffd166'; g.strokeStyle = '#3a2500'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - Math.PI / 2, rr = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
function drawWorldMap() {
  const P = 600; wm.clearRect(0, 0, P, P); wm.drawImage(world.worldMap, 0, 0, P, P);
  wm.font = 'bold 15px Trebuchet MS, sans-serif'; wm.textAlign = 'center';
  for (const I of ISLANDS) { const [x, y] = toMap(I.x, I.z, P), vis = S.stats.islands.includes(I.id), label = vis ? I.name : I.name + ' ?', w = wm.measureText(label).width + 12, ty = Math.max(14, y - I.r / MAP.size * P - 8); wm.fillStyle = 'rgba(0,0,0,.55)'; wm.fillRect(x - w / 2, ty - 15, w, 20); wm.fillStyle = vis ? '#fff' : '#9ab'; wm.fillText(label, x, ty); }
  wm.font = '16px sans-serif';
  for (const j of isl.jetties) { const [x, y] = toMap(j.end.x, j.end.z, P); wm.fillText('⚓', x, y + 5); }
  for (const id in isl.lairs) { if (Date.now() - (S.bossT[id] || 0) < 300000) continue; const [x, y] = toMap(isl.lairs[id].x, isl.lairs[id].z, P); wm.fillText('👑', x, y + 5); }
  const tg = storyTarget(); if (tg) { const [x, y] = toMap(tg.x, tg.z, P); star(wm, x, y, 10); }
  const [bx, by] = toMap(boat.pos.x, boat.pos.z, P); wm.fillText('⛵', bx, by + 5);
  const [px, py] = toMap(player.pos.x, player.pos.z, P); wm.fillStyle = '#fff'; wm.strokeStyle = '#000'; wm.lineWidth = 3; wm.beginPath(); wm.arc(px, py, 7, 0, 6.283); wm.fill(); wm.stroke();
}
function openMap() { if (G.state !== 'play') return; drawWorldMap(); openUi('worldMap'); }
$('mapBtn').onclick = openMap; $('wmClose').onclick = closeUi;
$('minimap').addEventListener('pointerdown', (e) => { e.stopPropagation(); openMap(); });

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
    if (G.fish) { stopFish(); return; }
    if (G.state === 'play') pause(true); else if (G.state === 'pause') pause(false); else if (G.state === 'ui') closeUi(); return;
  }
  if (G.state === 'ui' && ((isKey('journal', e.code) && !$('journal').classList.contains('hidden')) || (isKey('map', e.code) && !$('worldMap').classList.contains('hidden')))) { closeUi(); return; }
  if (G.state !== 'play') return;
  if (G.fish && (isKey('attack', e.code) || isKey('talk', e.code))) { pullFish(); return; }
  if (isKey('jump', e.code)) queued.jump = true;
  if (isKey('attack', e.code)) queued.attack = true;
  if (isKey('dash', e.code)) queued.dash = true;
  if (isKey('skill1', e.code)) useSkill('spin'); if (isKey('skill2', e.code)) useSkill('fire'); if (isKey('skill3', e.code)) useSkill('shield');
  if (isKey('potHp', e.code)) usePotion('hp'); if (isKey('potMp', e.code)) usePotion('mp');
  if (isKey('talk', e.code) && G.near) G.near.act();
  if (isKey('mount', e.code)) toggleMount();
  if (isKey('journal', e.code)) openJournal();
  if (isKey('map', e.code)) openMap();
});
addEventListener('keyup', (e) => keys.delete(e.code));
function renderKeys() {
  $('keyList').innerHTML = Object.keys(KEY_NAMES).map(a => `<div class="krow"><span>${KEY_NAMES[a]}</span>${[0, 1].map(i => {
    const w = rebind && rebind.act === a && rebind.slot === i;
    return `<button class="kbtn ${w ? 'wait' : ''}" data-a="${a}" data-i="${i}">${w ? 'Tekan…' : keyLabel(ST.keys[a][i])}</button>`;
  }).join('')}</div>`).join('');
  for (const b of $('keyList').querySelectorAll('.kbtn')) b.onclick = () => { rebind = { act: b.dataset.a, slot: +b.dataset.i }; sfx('click'); renderKeys(); };
}
$('keyReset').onclick = () => { ST.keys = clone(DEFAULT_KEYS); rebind = null; saveST(); sfx('click'); renderKeys(); toast('Kekunci asal dipulihkan', 1400); };

// ---------- Joystick (dengan pengaman supaya tidak tersangkut) ----------
// Punca pepijat "jalan sendiri ke depan": bila jari diangkat semasa app/tab tidak aktif (notifikasi, tukar app,
// skrin padam) atau semasa elemen tersorok, pelayar tidak menghantar 'pointerup' → joystick kekal ditolak.
// Pengaman: (1) pointerup/cancel di tahap window, (2) lostpointercapture, (3) touchend tanpa jari tinggal = reset,
// (4) reset bila tab tersorok/blur/putar skrin/buka menu, (5) sentuhan baharu bukan pada joystick ketika
// tiada jari lain = buang keadaan joystick lama.
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, base = $('joyBase'), knob = $('joyKnob'), R = 55;
let holdAttack = false, pinch = null, dragMoved = 0, dragMouse = false;
const ptrs = new Map();
function joyReset() { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; base.style.left = base.style.bottom = ''; }
function resetInput() { joyReset(); holdAttack = false; ptrs.clear(); pinch = null; keys.clear(); queued.attack = queued.jump = queued.dash = false; document.querySelectorAll('.act.on').forEach(b => b.classList.remove('on')); }
$('joyZone').addEventListener('pointerdown', (e) => {
  if (joy.id !== null) joyReset();
  e.preventDefault(); joy.id = e.pointerId; try { $('joyZone').setPointerCapture(e.pointerId); } catch (err) { }
  joy.ox = e.clientX; joy.oy = e.clientY; base.style.left = (e.clientX - 65) + 'px'; base.style.bottom = (innerHeight - e.clientY - 65) + 'px';
});
$('joyZone').addEventListener('pointermove', (e) => {
  if (e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
  joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
});
const joyEnd = (e) => { if (e.pointerId === joy.id) joyReset(); };
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('joyZone').addEventListener(ev, joyEnd);
addEventListener('pointerup', joyEnd, true); addEventListener('pointercancel', joyEnd, true);
addEventListener('touchend', (e) => { if (e.touches.length === 0) { joyReset(); holdAttack = false; ptrs.clear(); pinch = null; } }, { capture: true, passive: true });
addEventListener('touchcancel', () => resetInput(), { capture: true, passive: true });
addEventListener('touchstart', (e) => { if (e.touches.length === 1 && joy.id !== null && !(e.target.closest && e.target.closest('#joyZone'))) joyReset(); }, { capture: true, passive: true });
addEventListener('blur', resetInput); addEventListener('pagehide', resetInput); addEventListener('orientationchange', resetInput);
document.addEventListener('visibilitychange', () => { resetInput(); if (document.hidden) pause(true); });

// seret kamera + cubit zum
canvas.addEventListener('pointerdown', (e) => {
  if (G.state !== 'play') return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
  dragMoved = 0; dragMouse = e.pointerType === 'mouse';
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: G.tdist }; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; dragMoved += Math.abs(dx) + Math.abs(dy);
  if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); G.tdist = Math.min(16, Math.max(4, pinch.dist * pinch.d / Math.max(20, d))); return; }
  const k = isTouch ? .0075 : .0055;
  G.tyaw -= dx * k; G.tpitch = Math.min(1.15, Math.max(.04, G.tpitch + dy * k * .7)); G.lastDrag = now();
});
const ptrEnd = (e) => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (dragMouse && dragMoved < 6 && e.button === 0 && e.type === 'pointerup') queued.attack = true; };
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, ptrEnd);
canvas.addEventListener('wheel', (e) => { G.tdist = Math.min(16, Math.max(4, G.tdist + e.deltaY * .01)); e.preventDefault(); }, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const press = (id, fn) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); b.classList.add('on'); }); const up = () => b.classList.remove('on'); for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) b.addEventListener(ev, up); };
press('bAttack', () => { if (G.fish) { pullFish(); return; } if (player.mount) { toggleMount(); return; } queued.attack = true; holdAttack = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) $('bAttack').addEventListener(ev, () => { holdAttack = false; });
press('bJump', () => { queued.jump = true; }); press('bDash', () => { queued.dash = true; });
for (const s of SKILLS) press('sk_' + s.id, () => useSkill(s.id));
press('potHp', () => usePotion('hp')); press('potMp', () => usePotion('mp')); press('bMount', toggleMount);

const inp = { move: { x: 0, z: 0 }, jump: false, dash: false };
function readInput() {
  const k = (a) => held(a) ? 1 : 0;
  let fwd = -joy.y + k('up') - k('down'), str = joy.x + k('right') - k('left');
  const l = Math.hypot(fwd, str); if (l > 1) { fwd /= l; str /= l; }
  if (G.fish && l > .2) stopFish();
  const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
  inp.move.x = -s * fwd + c * str; inp.move.z = -c * fwd - s * str;
  if (G.fish) inp.move.x = inp.move.z = 0;
  if ((queued.attack || holdAttack || held('attack')) && !G.fish) { if (player.mount) { if (queued.attack) toggleMount(); } else player.attack(); }
  inp.jump = queued.jump; inp.dash = queued.dash && !player.mount;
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
function openSettings(scrollKeys) { rebind = null; renderSettings(); show('settings', true); resetInput(); if (scrollKeys) setTimeout(() => $('keyHead').scrollIntoView({ block: 'start' }), 30); }
function closeSettings() { rebind = null; show('settings', false); if (!$('shop').classList.contains('hidden')) renderShop(); }
function closeOverlay(id) { show(id, false); sfx('click'); if (id === 'tutorial' && G.state === 'ui' && G.tutPause) { G.tutPause = false; G.state = 'play'; setTimeout(() => { if (G.state === 'play') checkLogin(); }, 400); } resetInput(); }
$('setClose').onclick = () => { sfx('click'); closeSettings(); };
$('soundOk').onclick = () => closeOverlay('soundCard');
$('iOk').onclick = () => closeOverlay('infoCard');
$('tutOk').onclick = () => { if (!ST.tutSeen) { ST.tutSeen = true; saveST(); } closeOverlay('tutorial'); };
$('soundBtn').onclick = () => { unlockAudio(); sfx('click'); renderSoundCard(); show('soundCard', true); };
$('ctlBtn').onclick = () => { sfx('click'); openSettings(true); };
$('setBtn').onclick = () => { sfx('click'); openSettings(false); };
$('btnSettings').onclick = () => { sfx('click'); openSettings(false); };
$('tutBtn').onclick = () => showTutorial(false); $('btnHelp').onclick = () => showTutorial(false);
function showTutorial(first) {
  $('tutBody').innerHTML = (touchOn() ? `
    <div><b>Jalan & kamera</b>Joystick kiri untuk jalan. Leret skrin kanan untuk pusing kamera, cubit dua jari untuk zum.</div>
    <div><b>Serang</b>Tekan butang pedang berturut-turut untuk combo 3 pukulan. Butang ⤒ lompat, » pecut.</div>
    <div><b>Kuasa, ubat & tunggangan</b>Butang ungu = kuasa. Botol merah/biru = ubat. 🐎 = naik/turun tunggangan.</div>
    <div><b>Bercakap, peti, bot</b>Butang kuning keluar bila dekat NPC, peti, bot, jeti atau Batu Cabaran. 📜 jurnal · 🗺️ peta.</div>`
    : `
    <div><b>Jalan</b>${keyTxt('up')} ${keyTxt('left')} ${keyTxt('down')} ${keyTxt('right')} · seret tetikus = kamera · roda = zum</div>
    <div><b>Serang</b>${keyTxt('attack')} atau klik kiri (combo 3 pukulan). ${keyTxt('jump')} lompat · ${keyTxt('dash')} pecut</div>
    <div><b>Kuasa & ubat</b>${keyTxt('skill1')} ${keyTxt('skill2')} ${keyTxt('skill3')} kuasa · ${keyTxt('potHp')} ${keyTxt('potMp')} ubat · ${keyTxt('mount')} tunggangan</div>
    <div><b>Lain-lain</b>${keyTxt('talk')} bercakap / buka / naik bot · ${keyTxt('journal')} jurnal · ${keyTxt('map')} peta · ${keyTxt('pause')} jeda</div>`) + `
    <div style="grid-column:1/-1"><b>Matlamat</b>Ikut ★ cerita (tiang cahaya emas). Selamatkan Adik Mail, belayar ke 3 pulau lain, kalahkan 5 boss kawasan & Raja Slime, kumpul 12 kristal. Ada misi sampingan, peti harta, memancing di jeti, Batu Cabaran & serangan malam!</div>`;
  if (first && G.state === 'play') { G.state = 'ui'; G.tutPause = true; }
  sfx('click'); show('tutorial', true); resetInput(); $('tutOk').textContent = first ? 'Faham, jom main!' : 'Faham!';
}
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
const inPreview = () => { try { return window.self !== window.top || location.hostname.includes('claude'); } catch (e) { return true; } };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function installHint() {
  if (standalone()) return '✅ Game ini sedang berjalan sebagai app yang dipasang.';
  if (deferred) return 'Tekan butang di atas — pelayar akan tanya untuk pasang.';
  if (inPreview()) return `Dalam pratonton Claude, pemasangan tidak dibenarkan. Buka game di <code>${PAGES_URL}</code> dahulu.`;
  return isIOS ? 'iPhone/iPad: Safari → butang Kongsi ⬆ → "Add to Home Screen".' : 'Android: Chrome → menu ⋮ → "Install app" / "Add to Home screen".';
}
function info(title, html) { $('iTitle').textContent = title; $('iBody').innerHTML = html; show('infoCard', true); }
async function doInstall() {
  unlockAudio(); sfx('click');
  if (standalone()) { info('📲 Dah dipasang', '<p>Game ini sudah berjalan sebagai app di skrin utama anda.</p>'); return; }
  if (deferred) { deferred.prompt(); let c = null; try { c = await deferred.userChoice; } catch (e) { } deferred = null; if (c && c.outcome === 'accepted') toast('📲 Game dipasang ke skrin utama!'); return; }
  const steps = isIOS
    ? '<ol><li>Buka game dalam <b>Safari</b>.</li><li>Tekan butang <b>Kongsi</b> (petak dengan anak panah ⬆).</li><li>Pilih <b>"Add to Home Screen"</b>.</li><li>Tekan <b>Add</b>.</li></ol>'
    : '<ol><li>Buka game dalam <b>Chrome</b>.</li><li>Tekan menu <b>⋮</b> (atas kanan).</li><li>Pilih <b>"Install app"</b> atau <b>"Add to Home screen"</b>.</li><li>Tekan <b>Install</b>.</li></ol>';
  info('📲 Pasang di phone', (inPreview() ? `<p>Pratonton Claude tidak membenarkan pemasangan. Buka alamat ini di phone dahulu:<br><code>${PAGES_URL}</code></p>` : '') + steps + '<p>Lepas dipasang, game buka skrin penuh dan boleh dimain offline. Kemas kini masuk sendiri bila ada internet.</p>');
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => toast('📲 Game dipasang ke skrin utama!'));
$('installMenuBtn').onclick = doInstall; $('installSetBtn').onclick = doInstall;
try { if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !inPreview()) navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }
const firstGesture = () => { unlockAudio(); removeEventListener('pointerdown', firstGesture); removeEventListener('keydown', firstGesture); };
addEventListener('pointerdown', firstGesture); addEventListener('keydown', firstGesture);

// ---------- Kongsi gambar ----------
async function shareShot() {
  sfx('click');
  try {
    if (G.bloomOn) composer.render(); else renderer.render(scene, camera);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', .9));
    const file = new File([blob], 'pulau-kristal.jpg', { type: 'image/jpeg' });
    const text = `Saya Level ${player.lvl} di Pulau Kristal 3D! ${S.stats.bosses.length}/5 boss tewas. Main di ${PAGES_URL}`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Pulau Kristal 3D', text }); return; }
    if (inPreview()) throw new Error('preview');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pulau-kristal.jpg'; document.body.appendChild(a); a.click(); a.remove();
    toast('📸 Gambar disimpan', 1600);
  } catch (e) { if (e && e.name === 'AbortError') return; info('📸 Kongsi gambar', `<p>Pratonton ini tidak membenarkan simpan/kongsi gambar. Buka game di <code>${PAGES_URL}</code> untuk kongsi ke WhatsApp & media sosial.</p>`); }
}
$('btnShare').onclick = shareShot; $('btnShare2').onclick = shareShot;
$('btnStuck').onclick = () => { player.boat = null; player.setMount(null); player.pos.copy(world.start); player.vel.set(0, 0, 0); G.tyaw = 0; pause(false); toast('🆘 Dihantar pulang ke kampung', 1800); };

// ---------- Aliran permainan ----------
function startGame(fresh) {
  unlockAudio();
  S = fresh ? DEF() : (loadSave() || DEF());
  player.setLevel(S.lvl); player.xp = S.xp; applyWeapon(); player.setOutfit(S.outfit); player.setMount(null);
  G.bossDone = !!S.bossDone; G.crystals = 0;
  for (const c of world.crystals) { c.taken = S.crystals.includes(c.id); c.g.visible = !c.taken; if (c.taken) G.crystals++; }
  for (const e of G.enemies) e.dispose(scene); G.enemies = []; G.boss = null; G.bossSpawned = false; show('bossBar', false);
  G.cd = { spin: 0, fire: 0, shield: 0 }; G.area = ''; G.island = 'utama'; G.ev = null; show('evBar', false); stopFish();
  player.revive(world.start); player.face = Math.PI; G.yaw = G.tyaw = 0; G.pitch = G.tpitch = .24;
  callBoatSilent(isl.jetties[0]);
  for (const P of POOLS) if (P.island === 'utama') for (let i = 0; i < P.max; i++) spawnPool(P, 35);
  ensureDaily(); ensureChests(); placeMail(); refreshCollectibles(); refreshQuest(); renderTracker(); persist(); hud(true);
  show('menu', false); show('hud', true); G.state = 'play'; applyTouch(); resize();
  if (G.crystals >= TOTAL && !G.bossDone) setTimeout(spawnBoss, 1500);
  else toast(fresh ? 'Selamat datang! Ikut ★ — jumpa Tok Penghulu' : 'Selamat kembali, Wira!', 3000);
  if (!ST.tutSeen) setTimeout(() => showTutorial(true), 600); else setTimeout(() => { if (G.state === 'play') checkLogin(); }, 900);
  if (touchOn() && isTouch) { try { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { } }
}
function placeMail() { const m = npcById('mail'); if (!m) return; m.root.position.copy(S.story.i < 3 ? isl.mailCave : isl.mailVillage); }
function refreshCollectibles() { for (const c of collectibles) { const q = SIDE.find(s => s.kind === c.kind), s = q && sideState(q.id); c.root.visible = !!s && s.st === 1 && !S.collected[c.kind].includes(c.i); } }
function pause(on) {
  if (on && (G.state === 'play' || G.state === 'ui')) { $('rotateHint').classList.remove('on'); closeUi(); stopFish(); G.state = 'pause'; show('pause', true); persist(); resetInput(); }
  else if (!on && G.state === 'pause') { G.state = 'play'; show('pause', false); applyTouch(); }
}
function toMenu() { persist(); G.state = 'menu'; stopFish(); if (G.ev) endEvent(false); ['pause', 'over', 'hud', 'touch', 'shop', 'elder', 'settings', 'tutorial', 'dialog', 'journal', 'worldMap', 'login'].forEach(id => show(id, false)); show('menu', true); refreshMenu(); resize(); }
function refreshMenu() { const s = loadSave(); show('btnCont', !!s); if (s) $('saveLv').textContent = s.lvl; }
let overMode = 'dead';
function gameOver() { overMode = 'dead'; $('overTitle').textContent = 'Awak Tumbang!'; $('overText').textContent = 'Kristal, syiling & barang tetap selamat. Bangkit di kampung.'; $('btnRespawn').textContent = 'Bangkit Semula'; show('btnShare2', false); show('over', true); G.state = 'over'; resetInput(); if (G.ev) endEvent(false); }
function win() {
  G.bossDone = true; persist(); sfx('win'); overMode = 'win';
  $('overTitle').textContent = 'Pulau Diselamatkan!'; $('overText').textContent = `Raja Slime tewas. Level ${player.lvl}. +300 syiling! Teruskan cerita ★, belayar ke pulau lain & kalahkan semua boss kawasan.`;
  $('btnRespawn').textContent = 'Teroka Lagi'; show('btnShare2', true); refreshQuest();
  setTimeout(() => { show('over', true); G.state = 'over'; resetInput(); }, 1400);
}
$('btnNew').onclick = () => startGame(true);
$('btnCont').onclick = () => startGame(false);
$('pauseBtn').onclick = () => pause(true);
$('btnResume').onclick = () => pause(false);
$('btnMenu').onclick = toMenu;
$('btnRespawn').onclick = () => { show('over', false); G.state = 'play'; resetInput(); if (overMode === 'dead') { player.revive(world.start); G.tyaw = 0; player.face = Math.PI; } };

// ---------- Peta mini (pandangan setempat) ----------
const mm = $('minimap').getContext('2d');
function drawMinimap() {
  const S2 = 240, span = 300, k = S2 / span, cx = player.pos.x, cz = player.pos.z, P = (v, c) => S2 / 2 + (v - c) * k;
  mm.save(); mm.clearRect(0, 0, S2, S2); mm.beginPath(); mm.arc(S2 / 2, S2 / 2, S2 / 2, 0, 6.283); mm.clip();
  mm.fillStyle = '#0b3d5c'; mm.fillRect(0, 0, S2, S2);
  const ppm = MAP.px / MAP.size, sx = (cx - span / 2 - MAP.x0) * ppm, sz = (cz - span / 2 - MAP.z0) * ppm;
  mm.drawImage(world.worldMap, sx, sz, span * ppm, span * ppm, 0, 0, S2, S2);
  for (const e of G.enemies) if (e.alive && Math.abs(e.pos.x - cx) < span / 2 && Math.abs(e.pos.z - cz) < span / 2) { mm.fillStyle = e.T.boss ? '#b06bff' : '#ff4d4d'; const s = e.T.boss ? 9 : 4; mm.fillRect(P(e.pos.x, cx) - s / 2, P(e.pos.z, cz) - s / 2, s, s); }
  for (const c of world.crystals) if (!c.taken) { mm.fillStyle = '#5ef2ff'; mm.beginPath(); mm.arc(P(c.x, cx), P(c.z, cz), 5, 0, 6.283); mm.fill(); }
  for (const c of chests) if (!c.opened && Math.hypot(c.pos.x - cx, c.pos.z - cz) < 30) { mm.fillStyle = '#ffcf3a'; mm.fillRect(P(c.pos.x, cx) - 3, P(c.pos.z, cz) - 3, 6, 6); }
  mm.font = '16px sans-serif'; mm.textAlign = 'center';
  mm.fillText('⛵', P(boat.pos.x, cx), P(boat.pos.z, cz) + 6);
  const tg = storyTarget(); if (tg) { let x = P(tg.x, cx), y = P(tg.z, cz); const dx = x - S2 / 2, dy = y - S2 / 2, d = Math.hypot(dx, dy); if (d > S2 / 2 - 12) { x = S2 / 2 + dx / d * (S2 / 2 - 12); y = S2 / 2 + dy / d * (S2 / 2 - 12); } star(mm, x, y, 9); }
  mm.translate(S2 / 2, S2 / 2); mm.rotate(-player.face); mm.fillStyle = '#fff'; mm.strokeStyle = '#000'; mm.lineWidth = 2;
  mm.beginPath(); mm.moveTo(0, 10); mm.lineTo(6, -6); mm.lineTo(0, -2); mm.lineTo(-6, -6); mm.closePath(); mm.stroke(); mm.fill();
  mm.restore();
}

// ---------- Kamera ----------
const camT = new THREE.Vector3(), tmp = new THREE.Vector3(), cdir = new THREE.Vector3(), pt = new THREE.Vector3();
const caveTop = (x, z) => { const d = Math.hypot(x - CAVE.x, z - CAVE.z); return CAVE.y + Math.sqrt(Math.max(0, CAVE.r * CAVE.r - d * d)) * .62 - .8; };
function updateCamera(dt) {
  const t = now(), hs = player.boat ? boat.speed : Math.hypot(player.vel.x, player.vel.z);
  const face = player.boat ? boat.heading : player.face, behind = face + Math.PI;
  if (hs > 2 && t - G.lastDrag > 1.2 && player.combo < 0 && player.spinT <= 0 && Math.abs(wrap(behind - G.tyaw)) < 2.1) G.tyaw += wrap(behind - G.tyaw) * (1 - Math.exp(-dt * (player.boat ? .8 : 1.1) * Math.min(1, hs / 8)));
  G.yaw += wrap(G.tyaw - G.yaw) * (1 - Math.exp(-dt * 14)); G.pitch = damp(G.pitch, G.tpitch, 14, dt);
  const vx = player.boat ? Math.sin(boat.heading) * boat.speed : player.vel.x, vz = player.boat ? Math.cos(boat.heading) * boat.speed : player.vel.z;
  camT.x = damp(camT.x, player.pos.x + vx * .12, 9, dt); camT.z = damp(camT.z, player.pos.z + vz * .12, 9, dt); camT.y = damp(camT.y, player.pos.y + 1.6 + (player.mount ? .6 : 0), 7, dt);
  const want = player.boat ? Math.max(G.tdist, 12) : G.tdist, pin = inCave(player.pos.x, player.pos.z, -1);
  const pitch = G.pitch + G.pboost, cp = Math.cos(pitch);
  cdir.set(Math.sin(G.yaw) * cp, Math.sin(pitch), Math.cos(G.yaw) * cp);
  let allowed = want, groundHit = false;
  for (let i = 2; i <= 14; i++) {
    const tt = i / 14 * want; pt.copy(camT).addScaledVector(cdir, tt);
    if (pt.y < ground(pt.x, pt.z) + .5) { allowed = tt - .5; groundHit = true; break; }
    if (pin && (!inCave(pt.x, pt.z, -1.2) || pt.y > caveTop(pt.x, pt.z))) { allowed = tt - .4; break; }
  }
  // cerun curam: naikkan kamera ke atas bukit daripada terlalu rapat di belakang hero
  G.pboost = damp(G.pboost, groundHit && allowed < want * .75 && !pin ? Math.min(.55, G.pboost + .35) : 0, groundHit ? 3 : 1.5, dt);
  allowed = Math.max(pin ? 1.8 : 2.8, allowed);
  G.dist = allowed < G.dist ? damp(G.dist, allowed, 16, dt) : damp(G.dist, allowed, 2.5, dt);
  camera.position.copy(camT).addScaledVector(cdir, G.dist);
  const gy = Math.max(ground(camera.position.x, camera.position.z), WATER) + .6; if (camera.position.y < gy) camera.position.y = gy;
  if (G.shake > 0) { const s = G.shake * .5; camera.position.x += (Math.random() - .5) * s; camera.position.y += (Math.random() - .5) * s; G.shake = Math.max(0, G.shake - dt * 2.5); }
  const fov = (innerWidth < innerHeight ? 72 : 60) + (player.dashT > 0 ? 9 : 0) + Math.min(6, hs * .35);
  camera.fov = damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix();
  camera.lookAt(camT.x, camT.y + .7, camT.z);
}

// ---------- Kutip kristal & koleksi ----------
function pickups(dt, t) {
  for (const c of world.crystals) {
    if (c.taken) continue;
    c.gem.rotation.y += dt * 1.5; c.gem.position.y = 1.6 + Math.sin(t * 2 + c.id) * .25;
    if (Math.random() < dt * 3) fx.burst(c.g.position.clone().setY(c.g.position.y + 1.4), 0x7ff6ff, 1, .6, 2, .9, .5, -1.5, 2.5);
    if (Math.hypot(player.pos.x - c.x, player.pos.z - c.z) < 2 && Math.abs(player.pos.y - ground(c.x, c.z)) < 3) {
      c.taken = true; c.g.visible = false; G.crystals++;
      sfx('pickup'); fx.burst(c.g.position.clone().setY(c.g.position.y + 1.6), 0x5ef2ff, 40, 6, 8, 1.1, 1.3, 10, 2.5); ring(c.g.position, 0x5ef2ff, 10, .6);
      addXp(15); refreshQuest(); questProgress('crystal'); checkAch(); persist();
      if (G.crystals >= TOTAL) { toast('Semua kristal dikumpul!', 2200); setTimeout(spawnBoss, 2200); } else toast('Kristal ' + G.crystals + '/' + TOTAL, 1400);
    }
  }
  for (const c of collectibles) {
    if (!c.root.visible) continue; c.update(dt);
    if (Math.hypot(player.pos.x - c.root.position.x, player.pos.z - c.root.position.z) < 1.8 && !player.boat) {
      S.collected[c.kind].push(c.i); c.root.visible = false; sfx('pickup'); fx.burst(c.root.position.clone().setY(c.root.position.y + .6), 0xffffff, 20, 3, 5, .8, 1, 8, 2); sideProgress(c.kind);
    }
  }
}

// ---------- Kawasan & muzik ----------
const AREAS = { village: ['Kampung Pulau', 'Kawasan selamat — kedai, misi & jeti'], cave: ['Gua Kelawar', 'Gelap & berbahaya — Ratu Kelawar bersarang'], snow: ['Gunung Salji', 'Sejuk membeku — awas Golem Ais & Raja Ais'], wild: ['Hutan Pulau Kristal', 'Slime merayau — kumpul kristal'], sea: ['Laut Terbuka', 'Belayar ke pulau seterusnya'] };
for (const I of ISLANDS.slice(1)) AREAS[I.id] = [I.name, I.sub];
function updateArea(dt) {
  const p = player.pos, I = islandAt(p.x, p.z, 8);
  G.island = I ? I.id : 'sea';
  if (I && !S.stats.islands.includes(I.id)) { S.stats.islands.push(I.id); checkAch(); G.dirty = true; }
  const a = !I ? 'sea' : I.id !== 'utama' ? I.id : inVillage(p.x, p.z, 2) ? 'village' : inCave(p.x, p.z, -.5) ? 'cave' : snowK(p.x, p.z, p.y) > .35 ? 'snow' : 'wild';
  if (a !== G.area) { const first = !G.area; G.area = a; if (!first || a !== 'village') areaBanner(...AREAS[a]); }
  G.caveK = damp(G.caveK, a === 'cave' ? 1 : 0, 3, dt);
  const sn = Math.min(1, snowK(p.x, p.z, p.y + 4) * 1.5); G.snowAmt = damp(G.snowAmt, sn, 2, dt);
}
function pickTheme(night) {
  if (G.state === 'menu' || G.state === 'loading') return 'menu';
  if (G.ev) return 'boss';
  if (G.enemies.some(e => e.T.boss && e.alive && Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z) < 60)) return 'boss';
  if (player.boat || G.area === 'sea') return 'sea';
  if (G.area === 'cave') return 'cave'; if (G.area === 'snow') return 'snow';
  const I = ISLANDS.find(i => i.id === G.area); if (I && I.music) return I.music;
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
  let bb = null, bd = 60; for (const e of G.enemies) if (e.T.boss && e.alive) { const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z); if (d < bd) { bd = d; bb = e; } }
  show('bossBar', !!bb); if (bb) { $('bossName').textContent = '👑 ' + bb.T.name; $('bossFill').style.width = Math.max(0, bb.hp / bb.T.hp * 100) + '%'; }
  for (const s of SKILLS) { const b = $('sk_' + s.id); if (b.classList.contains('hidden')) continue; b.style.setProperty('--cd', Math.max(0, G.cd[s.id] / s.cd).toFixed(3)); b.classList.toggle('nomana', player.mana < s.mana); }
  $('bMount').classList.toggle('on', !!player.mount);
}
function updateNear() {
  let best = null, bd = 1e9;
  const cand = (d, label, act) => { if (d < bd) { bd = d; best = { label, act }; } };
  const p = player.pos;
  if (player.boat) { if (boat.speed < 4) { const lp = landNear(); if (lp) cand(0, '⬇️ Turun ke darat', () => disembark(lp)); } }
  else if (!G.fish) {
    for (const n of npcs) { const d = Math.hypot(n.root.position.x - p.x, n.root.position.z - p.z); if (d < TALK_R) cand(d, 'Bercakap: ' + n.name, () => talkNpc(n)); }
    for (const c of chests) { if (c.opened) continue; const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z); if (d < CHEST_R && Math.abs(c.pos.y - p.y) < 2) cand(d, c.gold ? 'Buka peti emas' : 'Buka peti harta', () => openChest(c)); }
    const db = Math.hypot(boat.pos.x - p.x, boat.pos.z - p.z); if (db < 5.5) cand(db, '⛵ Naik bot', board);
    for (const j of isl.jetties) { const d = Math.hypot(j.end.x - p.x, j.end.z - p.z); if (d < 4 && p.y > .5) { if (Math.hypot(boat.pos.x - j.dock.x, boat.pos.z - j.dock.z) > 25) cand(d + .5, '⚓ Panggil bot', () => callBoat(j)); else cand(d + 1, '🎣 Memancing', () => startFish(j)); } }
    const da = Math.hypot(isl.arena.x - p.x, isl.arena.z - p.z); if (da < 4.5 && !G.ev) cand(da, '⚔️ Mula Batu Cabaran', startArena);
  }
  const key = best ? best.label : '';
  if (key !== G.nearKey) { G.nearKey = key; show('talkBtn', !!best); if (best) $('talkBtn').textContent = (touchOn() ? '' : keyLabel(ST.keys.talk[0]) + ' — ') + best.label; }
  G.near = best;
}

// ---------- Cuaca ----------
const wxGray = new THREE.Color(0x6e7a86);
function weatherTick(dt, inGame) {
  const W = G.wx; W.t -= dt;
  if (W.t <= 0) { const r = Math.random(); W.target = r < .3 ? 1 : 0; W.storm = r < .1; W.t = 70 + Math.random() * 90; }
  const allow = inGame && G.area !== 'cave' && G.snowAmt < .3;
  W.rain = damp(W.rain, allow ? W.target : 0, .35, dt);
  if (W.storm && W.rain > .6) { W.bolt -= dt; if (W.bolt <= 0) { W.bolt = 6 + Math.random() * 9; W.flash = 1; setTimeout(() => sfx('thunder'), 400 + Math.random() * 1200); } }
  W.flash = Math.max(0, W.flash - dt * 3.5);
}

// ---------- Gelung ----------
let last = performance.now(), frameN = 0, fpsAcc = 0, fpsN = 0, menuA = 0;
const snowFog = new THREE.Color(0xdfeaf2), caveFog = new THREE.Color(0x120e1c), petalCol = new THREE.Color(1, .72, .85), ashCol = new THREE.Color(.42, .38, .38), white = new THREE.Color(1, 1, 1);
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (nowMs - last) / 1000); last = nowMs; frameN++;
  if (!world) return;
  const t = nowMs / 1000, playing = G.state === 'play';
  if (playing || G.state === 'menu') G.t = (G.t + dt / 300) % 1;
  SWAY.value = t;
  const dn = updateDayNight(world, G.t, L);
  world.water.material.uniforms.uTime.value = t;
  for (const c of world.clouds) { c.position.x += c.userData.v * dt; if (c.position.x > 380) c.position.x = -380; }

  if (playing) {
    readInput();
    boat.update(dt, inp.move, !!player.boat, fx);
    player.update(dt, inp, world, fx, sfx);
    if (player.mount && player.swimming) { player.setMount(null); toast('Tunggangan tak boleh berenang', 1400); }
    if (player.deepT > 0) { player.deepT = 0; if (t - G.deepToastT > 3) { G.deepToastT = t; toast('🌊 Air terlalu dalam — naik bot di jeti', 1800); } }
    resolveEvents();
    for (const k in G.cd) G.cd[k] = Math.max(0, G.cd[k] - dt);
    for (let i = G.enemies.length - 1; i >= 0; i--) {
      const e = G.enemies[i], d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
      if (d > 120 && !e.T.boss && !e.ev) { e.root.visible = false; if (d > 420) { e.dispose(scene); G.enemies.splice(i, 1); } continue; }
      e.root.visible = true;
      if (!e.update(dt, player, G)) { e.dispose(scene); G.enemies.splice(i, 1); }
    }
    fireballs.update(dt, G.enemies, fx, explode);
    coins.update(dt, player, (v) => { S.coins += v; questProgress('coins', null, v); G.dirty = true; popCoins(); if (t - G.coinSfxT > .06) { sfx('coin'); G.coinSfxT = t; } });
    pickups(dt, t);
    for (const n of npcs) n.update(dt, player);
    updateNear(); updateArea(dt); fishTick(dt); evTick(dt, dn.night);
    G.spawnT -= dt; if (G.spawnT <= 0) { G.spawnT = 4; for (const P of POOLS) if (nearIsland(P.island) && G.enemies.filter(e => e.pool === P.id).length < P.max) spawnPool(P, 45); bossTick(); }
    if (G.island === 'berapi' && world.lava && !player.boat) for (const lv of world.lava) if (Math.hypot(player.pos.x - lv.x, player.pos.z - lv.z) < lv.r && player.pos.y < lv.y + .8) { if (player.hurt(9, new THREE.Vector3(lv.x, 0, lv.z), sfx)) { G.onPlayerHurt(9); toast('🔥 Lahar panas!', 900); } }
    if (player.dead && G.state === 'play') { G.state = 'dying'; show('talkBtn', false); G.nearKey = '_'; stopFish(); setTimeout(gameOver, 1300); }
    updateCamera(dt); hud();
    if (frameN % 4 === 0) drawMinimap();
    if (frameN % 30 === 0) renderTracker();
    G.saveT += dt; if (G.dirty && G.saveT > 3) { G.saveT = 0; persist(); }
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 5) { const fps = fpsN / fpsAcc; fpsAcc = fpsN = 0; if (fps < 24 && ST.quality === 'auto' && !G.autoLowered && !G.noAuto && !window.__noAuto) { G.autoLowered = true; applyQuality(); toast('Grafik AUTO: ditukar ke Rendah supaya lancar', 2500); } }
  } else if (G.state === 'dying') { player.update(dt, inp, world, fx, sfx); updateCamera(dt); }
  else if (G.state === 'ui') { for (const n of npcs) n.update(dt, player); boat.update(dt, inp.move, false, fx); player.update(dt, { move: { x: 0, z: 0 } }, world, fx, sfx); updateCamera(dt); hud(); }
  else if (G.state === 'menu') { menuA += dt * .05; const r = 150; camera.position.set(Math.sin(menuA) * r, 55, Math.cos(menuA) * r); camera.lookAt(0, 8, 0); }
  const inGame = G.state !== 'menu' && G.state !== 'loading';
  for (const c of chests) c.update(dt, fx);
  if (inGame) { for (const d of deer) d.update(dt, player, G.r); for (const w of walkers) w.update(dt); }
  for (const b of birds) b.update(dt, inGame ? Math.hypot(b.center.x - player.pos.x, b.center.z - player.pos.z) < 260 : b === birds[0]);
  if (arenaObj) { arenaObj.rune.material.emissiveIntensity = 1.2 + Math.sin(t * 3) * .6; arenaObj.rune.rotation.z += dt * .6; }
  if (world.lavaMat) world.lavaMat.color.setRGB(2.2 + Math.sin(t * 1.5) * .3, .55 + Math.sin(t * 2.1) * .1, .12);
  if (world.smoke) { world.smoke.material.uniforms.uTime.value = t; world.smoke.material.uniforms.uPR.value = renderer.getPixelRatio(); }
  if (world.sakuraLamp) world.sakuraLamp.emissiveIntensity = dn.night * 2.5 + .3;
  if (beam) { const tg = inGame ? storyTarget() : null; beam.visible = !!tg && Math.hypot(tg.x - player.pos.x, tg.z - player.pos.z) > 6; if (tg) beam.position.set(tg.x, tg.y, tg.z); beam.material.opacity = .3 + Math.sin(t * 3) * .1; }
  for (let i = shocks.length - 1; i >= 0; i--) { const s = shocks[i]; s.t += dt; const k = 1 + s.t * s.grow; s.m.scale.set(k, 1, k); s.m.material.opacity = Math.max(0, .9 * (1 - s.t / s.life)); if (s.t > s.life) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); } }
  fx.update(dt); updateFloaters(dt);
  weatherTick(dt, inGame);
  const ck = inGame ? G.caveK : 0, sk = inGame ? G.snowAmt : 0, rn = G.wx.rain;
  if (rn > 0) { world.sky.mat.uniforms.uTop.value.lerp(wxGray, rn * .6); world.sky.mat.uniforms.uHor.value.lerp(wxGray, rn * .5); L.fog.color.lerp(wxGray, rn * .55); L.dir.intensity *= 1 - rn * .55; L.hemi.intensity *= 1 - rn * .2; }
  if (sk > 0) L.fog.color.lerp(snowFog, sk * .5);
  const lowQ = !G.bloomOn;
  if (ck > 0) { L.fog.color.lerp(caveFog, ck * .85); L.hemi.intensity *= 1 - ck * (lowQ ? .9 : .75); L.dir.intensity *= 1 - ck * (lowQ ? .98 : .85); }
  L.hemi.intensity += G.wx.flash * 2.5;
  scene.fog.near = 70 - ck * 55 - rn * 30; scene.fog.far = 360 - ck * 300 - sk * 160 - rn * 150;
  world.water.material.uniforms.uRain.value = rn;
  world.caveLight.intensity = ck * 60 + (inGame && inCave(player.pos.x, player.pos.z, 20) ? 15 : 0);
  grade.uniforms.uFlash.value = G.wx.flash * .35;
  const focus = G.state === 'menu' ? tmp.set(0, 0, 0) : player.pos;
  const sd = dir.position.clone();
  dir.position.copy(focus).addScaledVector(sd, 140); dir.target.position.copy(focus); dir.target.updateMatrixWorld();
  torch.position.copy(player.pos).lerp(camera.position, .35); torch.position.y += 1.5; torch.intensity = Math.max(dn.night, ck) * 40;
  villageLight.intensity = dn.night * 120;
  const pr = renderer.getPixelRatio();
  const mu = world.motes.material.uniforms; mu.uTime.value = t; mu.uCenter.value.copy(G.state === 'menu' ? tmp.set(0, 8, 0) : player.pos); mu.uPR.value = pr;
  // salji / kelopak sakura / abu gunung berapi — satu sistem zarah, warna berbeza
  const su = world.snow.material.uniforms, isS = inGame && G.island === 'sakura', isB = inGame && G.island === 'berapi';
  const amt = Math.max(sk, isS ? .55 : 0, isB ? .5 : 0); su.uTime.value = t; su.uCenter.value.copy(player.pos); su.uAmt.value = amt; su.uPR.value = pr;
  su.uCol.value.copy(sk > .3 ? white : isS ? petalCol : isB ? ashCol : white); su.uSpd.value = isS ? .9 : isB ? .6 : 2.2; world.snow.visible = amt > .02;
  const ru = rain.material.uniforms; ru.uTime.value = t; ru.uCenter.value.copy(player.pos); ru.uAmt.value = rn; ru.uPR.value = pr; rain.visible = rn > .02;
  const bu = butterflies.material.uniforms; bu.uTime.value = t; bu.uCenter.value.copy(player.pos); bu.uPR.value = pr; butterflies.visible = inGame && dn.night < .4 && rn < .3 && ['wild', 'village', 'sakura'].includes(G.area);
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
    isl = buildIslands(scene, world); bakeMaps(world);
    G.world = world; fx = new Particles(scene); coins = new Coins(scene); fireballs = new Fireballs(scene);
    player = new Player(scene); player.pos.copy(world.start); player.face = Math.PI;
    boat = new Boat(scene, isl.jetties[0].dock.clone(), 0); callBoatSilent(isl.jetties[0]);
    const mk = (id, at, o) => { const n = new NPC(scene, at, o); n.id = id; return n; };
    isl.mailCave = new THREE.Vector3(CAVE.x + Math.sin(CAVE.gapA + Math.PI) * 6.5, CAVE.y, CAVE.z + Math.cos(CAVE.gapA + Math.PI) * 6.5);
    isl.mailVillage = new THREE.Vector3(VILLAGE.x + 6.5, VILLAGE.y, VILLAGE.z - 1);
    npcs = [
      mk('merchant', world.npcSpots.merchant, { name: 'Pak Dagang', role: 'merchant', shirt: 0x2f8f6f, sarong: 0x7a3b8f, hat: 0xc9a25a, face: 0 }),
      mk('elder', world.npcSpots.elder, { name: 'Tok Penghulu', role: 'elder', shirt: 0xf2efe6, sarong: 0x1f4e79, hat: 0x111111, beard: true, staff: true, skin: 0xc68e5a, face: -.6 }),
      mk('mail', isl.mailCave, { name: 'Adik Mail', role: 'kid', shirt: 0xffb347, sarong: 0x2d3748, hat: 0x2f6fb0, face: 0 }),
      ...isl.npcs.map(n => n.island === 'pasir' ? mk('hassan', n.pos, { name: 'Nakhoda Hassan', role: 'npc', shirt: 0xffffff, sarong: 0x1f4e79, hat: 0x1f2a44, beard: true, face: n.face })
        : n.island === 'sakura' ? mk('puteri', n.pos, { name: 'Puteri Sakura', role: 'npc', shirt: 0xff8fc8, sarong: 0xc3302b, hat: 0xffcf3a, skin: 0xf1c9a5, face: n.face })
          : mk('tempa', n.pos, { name: 'Pak Tempa', role: 'npc', shirt: 0x5a3a22, sarong: 0x2b2522, hat: 0x8b1e1e, beard: true, staff: true, face: n.face }))
    ];
    npcById('mail').root.scale.setScalar(.75);
    chests = world.chestSpots.map(sp => new Chest(scene, sp));
    collectibles = []; for (const kind of ['egg', 'petal', 'lava']) isl.collect[kind].forEach((p, i) => { const c = new Collectible(scene, p, kind); c.i = i; collectibles.push(c); });
    { // Batu Cabaran
      const g = new THREE.Group(); g.position.copy(isl.arena); scene.add(g); const stone = new THREE.MeshStandardMaterial({ color: 0x6f6a74, roughness: .9, flatShading: true });
      const mono = new THREE.Mesh(new THREE.BoxGeometry(1.6, 4, .9), stone); mono.position.y = 2; mono.castShadow = true; g.add(mono);
      const rune = new THREE.Mesh(new THREE.TorusGeometry(.5, .08, 6, 20), new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffa020, emissiveIntensity: 1.5 })); rune.position.set(0, 2.6, .5); g.add(rune);
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, s = new THREE.Mesh(new THREE.BoxGeometry(.7, 1 + (i % 2) * .8, .5), stone); s.position.set(Math.sin(a) * 9, ground(isl.arena.x + Math.sin(a) * 9, isl.arena.z + Math.cos(a) * 9) - isl.arena.y + .5, Math.cos(a) * 9); s.rotation.y = a; s.castShadow = true; g.add(s); }
      world.addObs(isl.arena.x, isl.arena.z, 1.1); arenaObj = { g, rune };
    }
    beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, .9, 80, 10, 1, true).translate(0, 40, 0), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide })); scene.add(beam);
    bobber = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x550000 })); bobber.visible = false; scene.add(bobber);
    const r = rng(616);
    for (let i = 0; i < 9; i++) { const p = landPoint(r, -20, 20, 140, 3); if (p && snowK(p.x, p.z, p.y) < .2) deer.push(new Deer(scene, p, r)); }
    for (let i = 0; i < 5; i++) { const p = islandPoint('sakura', 3); if (p) deer.push(new Deer(scene, p, r)); }
    birds = [new Birds(scene, new THREE.Vector3(0, 0, 0), 10, r), new Birds(scene, new THREE.Vector3(-30, 0, 40), 8, r), new Birds(scene, new THREE.Vector3(480, 0, 120), 8, r), new Birds(scene, new THREE.Vector3(-440, 0, -250), 8, r)];
    const V = VILLAGE, vp = (x, z) => new THREE.Vector3(V.x + x, ground(V.x + x, V.z + z), V.z + z);
    walkers = [new Walker(scene, [vp(-3, 3), vp(-8, -2), vp(-4, -6), vp(2, -5)], { skin: 0xd9a066, shirt: 0xe05d5d, pants: 0x2d3748, hat: 0xc9a25a, basket: true }),
      new Walker(scene, [vp(4, 5), vp(9, 1), vp(6, 8), vp(0, 9)], { skin: 0xc68e5a, shirt: 0x5d8de0, pants: 0x4a3b2a })];
    rain = makeRain(scene); butterflies = makeButterflies(scene);
    applyQuality(); refreshMenu(); G.state = 'menu'; setTheme('menu');
    renderer.compile(scene, camera);
    $('loadMsg').textContent = isTouch ? 'Tip: main dalam mod landskap.' : 'Sedia. Selamat bermain!';
  } catch (e) { $('loadMsg').textContent = 'Ralat memuatkan: ' + e.message; console.error(e); }
}, 30);

window.__game = { G, ST, get S() { return S; }, get player() { return player; }, get world() { return world; }, get isl() { return isl; }, get npcs() { return npcs; }, get chests() { return chests; }, get boat() { return boat; }, get collectibles() { return collectibles; },
  startGame, useSkill, usePotion, openChest, buy, forge, camera, keys, currentTheme, openSettings, showTutorial, touchOn, talkNpc, board, disembark, callBoat, startFish, pullFish, startArena, startRaid, hitEnemy, endEvent, toggleMount, storyAdvance, openJournal, openMap, shareShot, joy, resetInput, closeUi, npcById };
