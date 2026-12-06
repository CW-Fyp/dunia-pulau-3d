// Watak & objek hidup: hero, slime, Raja Slime, NPC, syiling, bola api, partikel.
import * as THREE from 'three';
import { ground, WATER, nearObstacles, inVillage, GLOW, wallPush, CAVE, inCave } from './world.js';
import { WEAPONS, OUTFITS } from './items.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, flatShading: true, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAng = (a, b, t) => a + wrap(b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t) => 1 - (1 - t) ** 3;

// ---------- Partikel (satu InstancedMesh, warna terang untuk bloom) ----------
export class Particles {
  constructor(scene, max = 320) {
    this.max = max; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .16, .16), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.c = new THREE.Color(); this.ax = new THREE.Vector3(1, 1, 0).normalize();
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.set(0xffffff)); }
    scene.add(this.mesh);
  }
  burst(pos, color, n = 14, speed = 6, up = 5, life = .7, size = 1, grav = 14, bright = 1) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * 6.283, sp = speed * (.4 + Math.random() * .6);
      this.list.push({ p: pos.clone(), v: new THREE.Vector3(Math.cos(a) * sp, up * (.5 + Math.random()), Math.sin(a) * sp), t: 0, life: life * (.6 + Math.random() * .6), col: new THREE.Color(color).multiplyScalar(bright), size: size * (.6 + Math.random() * .8), rot: Math.random() * 6, g: grav });
    }
  }
  update(dt) {
    let i = 0;
    this.list = this.list.filter(p => (p.t += dt) < p.life);
    for (const p of this.list) {
      p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt); p.rot += dt * 8;
      const g = ground(p.p.x, p.p.z); if (p.p.y < g) { p.p.y = g; p.v.multiplyScalar(.4); p.v.y = Math.abs(p.v.y) * .3; }
      const k = p.size * (1 - p.t / p.life);
      this.q.setFromAxisAngle(this.ax, p.rot);
      this.m4.compose(p.p, this.q, this.s.set(k, k, k)); this.mesh.setMatrixAt(i, this.m4); this.mesh.setColorAt(i, p.col); i++;
    }
    for (; i < this.max; i++) this.mesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Jejak pedang (reben) ----------
class Trail {
  constructor(scene, n = 16) {
    this.n = n; this.pts = []; this.col = new THREE.Color(0xffffff);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3); this.cols = new Float32Array(n * 2 * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.cols, 3));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    this.mesh.frustumCulled = false; scene.add(this.mesh); this.geo = g;
  }
  update(active, base, tip, dt) {
    for (const p of this.pts) p.age += dt;
    if (active) this.pts.unshift({ b: base.clone(), t: tip.clone(), age: 0 });
    this.pts = this.pts.filter(p => p.age < .16).slice(0, this.n);
    const L = this.pts.length;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, L - 1)];
      if (!p) { this.pos.fill(0); this.cols.fill(0); break; }
      const k = i < L ? Math.max(0, 1 - i / Math.max(2, L - 1)) * (1 - p.age / .16) * 1.6 : 0;
      this.pos.set([p.b.x, p.b.y, p.b.z, p.t.x, p.t.y, p.t.z], i * 6);
      this.cols.set([this.col.r * k * .15, this.col.g * k * .15, this.col.b * k * .15, this.col.r * k, this.col.g * k, this.col.b * k], i * 6);
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
}

// ---------- Hero ----------
const COMBO = [
  { dur: .3, mult: 1, range: 2.9, arc: 1.3, lunge: 4, from: { sx: -1.35, sy: .7, el: -.15, wr: 1.35, ty: 1.05, tz: 0 }, to: { sx: -1.25, sy: -.7, el: -.05, wr: 1.4, ty: -1.0, tz: 0 } },
  { dur: .3, mult: 1.15, range: 2.9, arc: 1.3, lunge: 4, from: { sx: -1.0, sy: -.7, el: -.1, wr: 1.4, ty: -1.0, tz: 0 }, to: { sx: -1.2, sy: .75, el: -.05, wr: 1.35, ty: 1.15, tz: 0 } },
  { dur: .42, mult: 1.9, range: 3.3, arc: 1.0, lunge: 7, slam: true, from: { sx: -3.0, sy: 0, el: -.3, wr: 0, ty: 0, tz: -.15 }, to: { sx: -.55, sy: 0, el: 0, wr: 1.1, ty: 0, tz: .35 } }
];
export class Player {
  constructor(scene) {
    this.scene = scene;
    const g = this.root = new THREE.Group();
    this.mat = { tunic: M(0x2b6cb0), cape: M(0xc0392b, { side: THREE.DoubleSide, flatShading: false }), pants: M(0x2d3748) };
    const skin = M(0xf1c27d, { flatShading: false }), hair = M(0x3b2416), boot = M(0x4a3426), gold = M(0xe0b100, { metalness: .6, roughness: .3 }), leather = M(0x6b4423);
    const body = this.body = pivot(g, 0, 0, 0);
    this.hips = pivot(body, 0, .95, 0);
    this.hips.add(box(.5, .24, .3, this.mat.pants, 0, .02, 0));
    const torso = this.torso = pivot(this.hips, 0, .1, 0);
    torso.add(box(.56, .58, .34, this.mat.tunic, 0, .32, 0), box(.58, .08, .36, leather, 0, .06, 0), box(.12, .1, .05, gold, 0, .06, .19));
    torso.add(box(.64, .14, .38, this.mat.tunic, 0, .6, 0));
    for (const sx of [-1, 1]) { const pad = box(.22, .12, .4, gold, sx * .33, .66, 0); pad.rotation.z = sx * -.25; torso.add(pad); }
    const head = this.head = pivot(torso, 0, .92, 0);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(.27, 18, 14), skin); hm.castShadow = true; head.add(hm);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(.29, 14, 10, 0, Math.PI * 2, 0, Math.PI * .55), hair); hr.position.set(0, .03, -.03); hr.rotation.x = -.25; hr.castShadow = true; head.add(hr);
    const eyeM = M(0x1a1a1a); this.eyes = [box(.06, .08, .02, eyeM, -.09, .02, .26), box(.06, .08, .02, eyeM, .09, .02, .26)]; head.add(...this.eyes);
    const leg = (sx) => { const th = pivot(this.hips, sx * .14, 0, 0); th.add(box(.19, .46, .21, this.mat.pants, 0, -.23, 0)); const kn = pivot(th, 0, -.45, 0); kn.add(box(.17, .42, .19, this.mat.pants, 0, -.2, 0), box(.21, .15, .32, boot, 0, -.42, .05)); return { th, kn }; };
    const arm = (sx) => { const sh = pivot(torso, sx * .38, .56, 0); sh.add(box(.15, .32, .16, this.mat.tunic, 0, -.16, 0)); const el = pivot(sh, 0, -.32, 0); el.add(box(.13, .28, .14, skin, 0, -.14, 0)); const hand = pivot(el, 0, -.3, 0); const h = new THREE.Mesh(new THREE.SphereGeometry(.085, 8, 6), skin); hand.add(h); return { sh, el, hand }; };
    this.L = leg(-1); this.R = leg(1); this.AL = arm(-1); this.AR = arm(1);
    // pedang
    this.sword = pivot(this.AR.hand, 0, 0, .02);
    this.swordBase = pivot(this.sword, 0, 0, .25); this.swordTip = pivot(this.sword, 0, 0, 1.4);
    // jubah melengkung
    const capeG = new THREE.PlaneGeometry(.64, 1.05, 2, 7); capeG.translate(0, -.525, 0);
    this.capeBase = capeG.attributes.position.array.slice();
    this.cape = new THREE.Mesh(capeG, this.mat.cape); this.cape.position.set(0, .62, -.2); this.cape.castShadow = true; torso.add(this.cape);
    // perisai kristal
    this.bubble = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 2), new THREE.MeshBasicMaterial({ color: 0x5ef2ff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, wireframe: false }));
    this.bubble.position.y = 1.1; this.bubble.visible = false; g.add(this.bubble);
    this.bubbleWire = new THREE.Mesh(this.bubble.geometry, new THREE.MeshBasicMaterial({ color: 0xbff8ff, wireframe: true, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.bubbleWire.scale.setScalar(1.01); this.bubble.add(this.bubbleWire);
    scene.add(g);
    this.trail = new Trail(scene);
    this.pos = g.position; this.vel = new THREE.Vector3(); this.face = 0; this.phase = 0; this.turnRate = 0; this.land = 0;
    this.onGround = true; this.combo = -1; this.comboT = 0; this.comboQueued = false; this.comboWindow = 0; this.dashT = 0; this.dashCd = 0; this.invuln = 0; this.hurtT = 0; this.sinceHurt = 9;
    this.spinT = 0; this.castT = 0; this.shieldT = 0; this.events = [];
    this.lvl = 1; this.xp = 0; this.maxHp = 100; this.hp = 100; this.mana = 100; this.maxMana = 100; this.dead = false; this.swimming = false;
    this.weapon = WEAPONS[0]; this.wmul = 1; this.mount = null; this.boat = null; this.deepT = 0; this.setWeapon('kayu'); this.setOutfit('merah');
    this._b = new THREE.Vector3(); this._t = new THREE.Vector3();
  }
  get dmg() { return this.weapon.dmg * (this.wmul || 1) * (1 + (this.lvl - 1) * .15); }
  get xpNeed() { return 40 + (this.lvl - 1) * 30; }
  get busy() { return this.combo >= 0 || this.spinT > 0 || this.castT > 0; }
  setLevel(l) { this.lvl = l; this.maxHp = 100 + (l - 1) * 15; this.hp = this.maxHp; this.maxMana = 100 + (l - 1) * 5; this.mana = this.maxMana; }
  setWeapon(id) {
    const w = WEAPONS.find(x => x.id === id) || WEAPONS[0]; this.weapon = w;
    while (this.sword.children.length > 2) this.sword.remove(this.sword.children[2]);
    const hot = w.glow !== 0;
    const blade = M(w.blade, { metalness: w.id === 'kayu' ? 0 : .8, roughness: w.id === 'kayu' ? .9 : .2, emissive: w.glow, emissiveIntensity: hot ? 2.2 : 1 });
    const gold = M(0xe0b100, { metalness: .7, roughness: .3 }), grip = M(0x4a2c18);
    const L = w.len, b = box(.08, .035, L, blade, 0, 0, .25 + L / 2);
    const tipG = new THREE.ConeGeometry(.057, .22, 4); tipG.rotateX(Math.PI / 2); tipG.rotateZ(Math.PI / 4);
    const tip = new THREE.Mesh(tipG, blade); tip.position.z = .25 + L + .1; tip.scale.set(1, .45, 1);
    this.sword.add(b, tip, box(w.id === 'kayu' ? .24 : .36, .07, .08, w.id === 'kayu' ? grip : gold, 0, 0, .18), box(.055, .055, .24, grip, 0, 0, .02), box(.09, .09, .09, gold, 0, 0, -.12));
    if (hot) { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: w.id === 'api' ? GLOW.warm : GLOW.cyan, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .7 })); gl.scale.set(.9, .9, 1); gl.position.z = .25 + L * .6; this.sword.add(gl); }
    this.swordTip.position.z = .25 + L + .15;
    this.trail.col.set(w.trail);
  }
  setOutfit(id) { const o = OUTFITS.find(x => x.id === id) || OUTFITS[0]; this.mat.tunic.color.set(o.tunic); this.mat.cape.color.set(o.cape); this.mat.pants.color.set(o.pants); }

  attack() {
    if (this.dead || this.spinT > 0 || this.castT > 0 || this.swimming || this.mount || this.boat) return false;
    if (this.combo < 0) { this.startSwing(0); return true; }
    if (this.comboT > .45) this.comboQueued = true;
    return false;
  }
  startSwing(i) {
    this.combo = i; this.comboT = 0; this.comboQueued = false; this.didHit = false;
    const c = COMBO[i]; this.vel.x += Math.sin(this.face) * c.lunge; this.vel.z += Math.cos(this.face) * c.lunge;
    this.events.push({ type: 'swing', i });
  }
  spin() { this.spinT = .55; this.spinHits = 0; this.combo = -1; this.events.push({ type: 'swing', i: 9 }); }
  cast() { this.castT = .35; this.combo = -1; }
  shield() { this.shieldT = 5; this.invuln = Math.max(this.invuln, 5); }

  update(dt, inp, world, fx, sfx) {
    const now = performance.now() / 1000;
    if (this.dead) { this.body.rotation.x = Math.min(this.body.rotation.x + dt * 4, Math.PI / 2 - .1); this.body.position.y = damp(this.body.position.y, .2, 6, dt); this.trail.update(false, null, null, dt); return; }
    if (this.boat) { // berdiri di kemudi bot
      this.pos.copy(this.boat.seat); this.face = this.boat.heading; this.root.rotation.y = this.face; this.vel.set(0, 0, 0); this.onGround = true; this.swimming = false;
      for (const [o, v] of [[this.L.th, 0], [this.L.kn, .05], [this.R.th, 0], [this.R.kn, .05], [this.AL.sh, -.6], [this.AR.sh, -.6], [this.AL.el, -.6], [this.AR.el, -.6]]) o.rotation.x = damp(o.rotation.x, v, 10, dt);
      this.body.position.y = damp(this.body.position.y, 0, 10, dt); this.body.rotation.z = damp(this.body.rotation.z, -this.boat.roll * .5, 6, dt);
      this.mana = Math.min(this.maxMana, this.mana + dt * 5); this.trail.update(false, null, null, dt); this.root.visible = true; return;
    }
    this.dashCd -= dt; this.invuln -= dt; this.sinceHurt += dt; this.shieldT -= dt;
    this.mana = Math.min(this.maxMana, this.mana + dt * 5);
    const speedMax = this.swimming ? 4.5 : this.mount ? this.mount.speed : 8.5;
    const mv = inp.move, mag = Math.min(1, Math.hypot(mv.x, mv.z));
    // pecut
    if (inp.dash && this.dashCd <= 0 && !this.swimming) { this.dashT = .22; this.dashCd = .85; this.invuln = Math.max(this.invuln, .3); this.combo = -1; sfx('dash'); fx.burst(this.pos.clone().setY(this.pos.y + .2), 0xe8dcc0, 12, 4, 1.5, .5); if (mag > .1) this.face = Math.atan2(mv.x, mv.z); }
    // halaju licin
    let tx = mv.x * speedMax, tz = mv.z * speedMax;
    if (this.busy) { tx *= .25; tz *= .25; }
    const prevFace = this.face;
    if (this.dashT > 0) { this.dashT -= dt; this.vel.x = Math.sin(this.face) * 24; this.vel.z = Math.cos(this.face) * 24; }
    else {
      const acc = this.onGround || this.swimming ? (mag > .05 ? 38 : 26) : 10;
      this.vel.x = damp(this.vel.x, tx, acc * .25, dt); this.vel.z = damp(this.vel.z, tz, acc * .25, dt);
    }
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (mag > .1 && this.dashT <= 0 && this.combo < 0 && this.spinT <= 0) this.face = lerpAng(this.face, Math.atan2(mv.x, mv.z), 1 - Math.exp(-12 * dt));
    if (this.combo >= 0 && mag > .2 && this.comboT < .2) this.face = lerpAng(this.face, Math.atan2(mv.x, mv.z), 1 - Math.exp(-20 * dt));
    this.turnRate = damp(this.turnRate, wrap(this.face - prevFace) / Math.max(dt, 1e-3), 10, dt);
    // lompat
    if (inp.jump && (this.onGround || this.swimming) && !this.busy) { this.vel.y = this.swimming ? 7 : 11.5; this.onGround = false; sfx('jump'); fx.burst(this.pos.clone(), 0xd9cfae, 6, 2.5, 1, .35); }
    this.vel.y -= (this.vel.y > 0 ? 28 : 38) * dt;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    for (const o of nearObstacles(world, nx, nz)) {
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + .45;
      if (d < min && d > 1e-4) { nx = o.x + dx / d * min; nz = o.z + dz / d * min; }
    }
    const rr = Math.hypot(nx, nz); if (rr > 850) { nx *= 850 / rr; nz *= 850 / rr; }
    const gN = ground(nx, nz); if (gN < -4.6 && gN < ground(this.pos.x, this.pos.z) - .01) { nx = this.pos.x; nz = this.pos.z; this.vel.x *= -.2; this.vel.z *= -.2; this.deepT = 1; }
    const wp = wallPush(nx, nz, .45); if (wp) { nx = wp[0]; nz = wp[1]; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y += this.vel.y * dt;
    const g = ground(nx, nz), swimY = WATER - 1.15;
    this.swimming = g < swimY;
    const floor = this.swimming ? swimY + Math.sin(now * 2.5) * .08 : g;
    if (this.pos.y <= floor) {
      if (!this.onGround && !this.swimming) { const imp = Math.min(1, -this.vel.y / 20); this.land = Math.max(this.land, imp); if (imp > .4) fx.burst(this.pos.clone(), 0xd9cfae, 10, 3.5, 1.2, .45); }
      this.pos.y = floor; this.vel.y = 0; this.onGround = true;
    } else if (this.pos.y > floor + .08) this.onGround = false;
    if (this.sinceHurt > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 4);

    // ----- Animasi -----
    const sr = Math.min(1, hs / speedMax), air = !this.onGround && !this.swimming;
    this.phase += dt * (hs * 1.45 + (hs < .3 ? 0 : 1.5));
    const ph = this.phase, A = .95 * sr;
    const P = { lt: 0, lk: .05, rt: 0, rk: .05, als: 0, alz: -.12, ale: -.25, ars: -.35, arz: .12, are: -.7, wr: 0, ty: 0, tx: .03, tz: 0, by: 0 };
    if (air) { const up = this.vel.y > 0; Object.assign(P, { lt: -1.0, lk: 1.3, rt: up ? .35 : .1, rk: up ? .5 : .9, als: -.9, alz: -.6, ars: -.9, are: -.9, tx: -.1 }); }
    else if (this.swimming) { Object.assign(P, { lt: Math.sin(now * 6) * .5, rt: -Math.sin(now * 6) * .5, als: -2 + Math.sin(now * 4) * .9, ars: -2 - Math.sin(now * 4) * .9, alz: -.5, arz: .5, tx: .7 }); }
    else {
      P.lt = Math.sin(ph) * A; P.rt = Math.sin(ph + Math.PI) * A;
      P.lk = .05 + Math.max(0, Math.sin(ph - 1.3)) * 1.5 * sr; P.rk = .05 + Math.max(0, Math.sin(ph + Math.PI - 1.3)) * 1.5 * sr;
      P.als = -Math.sin(ph) * A * .9; P.ale = -.25 - .7 * sr; P.ars = -.35 + Math.sin(ph) * A * .5; P.are = -.7 - .3 * sr;
      P.tx = .03 + sr * .28; P.by = Math.abs(Math.cos(ph)) * .09 * sr - .04 * sr;
      if (hs < .3) { P.tx = .03 + Math.sin(now * 2) * .015; P.als = Math.sin(now * 1.7) * .05; P.ars = -.35 + Math.sin(now * 1.7 + 1) * .05; }
    }
    // serangan combo
    if (this.combo >= 0) {
      const c = COMBO[this.combo]; this.comboT += dt / c.dur;
      const t = Math.min(1, this.comboT), e = ease(Math.min(1, t * 1.15));
      for (const k of ['sx', 'sy', 'el', 'wr', 'ty', 'tz']) P['k' + k] = c.from[k] + (c.to[k] - c.from[k]) * e;
      P.ars = P.ksx; P.arz = .15; P.are = P.kel; P.wr = P.kwr; P.ty = P.kty; P.tx = .1 + P.ktz;
      P.lt = .35; P.lk = .4; P.rt = -.35; P.rk = .25; P.als = -.4; P.alz = -.5;
      this.AR.sh.rotation.y = P.ksy;
      if (t >= .4 && !this.didHit) { this.didHit = true; this.events.push({ type: 'arc', range: c.range, arc: c.arc, mult: c.mult, slam: c.slam }); }
      if (t >= 1) { if (this.comboQueued && this.combo < 2) this.startSwing(this.combo + 1); else { this.combo = -1; this.AR.sh.rotation.y = 0; } }
    } else this.AR.sh.rotation.y = damp(this.AR.sh.rotation.y, 0, 12, dt);
    if (this.spinT > 0) {
      this.spinT -= dt; const t = 1 - this.spinT / .55;
      this.body.rotation.y = t * Math.PI * 4; P.ars = -1.5; P.arz = 1.2; P.are = 0; P.wr = 1.5; P.als = -1.2; P.alz = -1.2; P.lt = .4; P.rt = -.4; P.lk = P.rk = .5; P.by = -.15;
      if ((t > .3 && this.spinHits === 0) || (t > .75 && this.spinHits === 1)) { this.spinHits++; this.events.push({ type: 'radius', range: 4.3, mult: 2 }); }
      if (this.spinT <= 0) this.body.rotation.y = 0;
    }
    if (this.castT > 0) { this.castT -= dt; const t = 1 - this.castT / .35; P.als = -1.6 * Math.min(1, t * 3); P.alz = .1; P.ale = 0; P.tx = .15; }
    if (this.dashT > 0) { P.tx = .5; P.lt = -.6; P.lk = .9; P.rt = .6; P.rk = .3; P.als = .6; P.ars = .4; }
    if (this.mount) { Object.assign(P, { lt: -1.35, lk: 1.5, rt: -1.35, rk: 1.5, als: -.7, ars: -.7, ale: -.9, are: -.9, alz: -.15, arz: .15, tx: .12 + sr * .25 }); P.by = this.mount.seat + Math.abs(Math.sin(this.phase * .9)) * .12 * sr; this.mount.anim(this.phase * .9, sr, dt); this.L.th.rotation.z = .35; this.R.th.rotation.z = -.35; }
    else { this.L.th.rotation.z = damp(this.L.th.rotation.z, 0, 10, dt); this.R.th.rotation.z = damp(this.R.th.rotation.z, 0, 10, dt); }
    this.land = Math.max(0, this.land - dt * 3.5);
    const L = this.land, k = 18;
    this.L.th.rotation.x = damp(this.L.th.rotation.x, P.lt - L * .6, k, dt); this.L.kn.rotation.x = damp(this.L.kn.rotation.x, P.lk + L * 1.1, k, dt);
    this.R.th.rotation.x = damp(this.R.th.rotation.x, P.rt - L * .6, k, dt); this.R.kn.rotation.x = damp(this.R.kn.rotation.x, P.rk + L * 1.1, k, dt);
    const ka = this.combo >= 0 || this.spinT > 0 ? 40 : 14;
    this.AL.sh.rotation.x = damp(this.AL.sh.rotation.x, P.als, k, dt); this.AL.sh.rotation.z = damp(this.AL.sh.rotation.z, P.alz, k, dt); this.AL.el.rotation.x = damp(this.AL.el.rotation.x, P.ale, k, dt);
    this.AR.sh.rotation.x = damp(this.AR.sh.rotation.x, P.ars, ka, dt); this.AR.sh.rotation.z = damp(this.AR.sh.rotation.z, P.arz, ka, dt); this.AR.el.rotation.x = damp(this.AR.el.rotation.x, P.are, ka, dt);
    this.sword.rotation.x = damp(this.sword.rotation.x, P.wr, ka, dt);
    this.torso.rotation.x = damp(this.torso.rotation.x, P.tx, 10, dt); this.torso.rotation.y = damp(this.torso.rotation.y, P.ty, ka, dt);
    this.hips.rotation.y = this.torso.rotation.y * -.3;
    if (this.spinT <= 0) this.body.rotation.y = damp(this.body.rotation.y, 0, 20, dt);
    this.body.rotation.z = damp(this.body.rotation.z, Math.max(-.3, Math.min(.3, -this.turnRate * .045 * sr)), 8, dt);
    this.body.rotation.x = damp(this.body.rotation.x, 0, 10, dt);
    this.body.position.y = damp(this.body.position.y, P.by - (this.mount ? 0 : L * .22) + (this.swimming ? -.6 : 0), 20, dt);
    this.torso.scale.y = 1 + Math.sin(now * 2) * .012 * (1 - sr);
    this.head.rotation.x = -this.torso.rotation.x * .5; this.head.rotation.y = Math.sin(now * .7) * .12 * (1 - sr);
    this.root.rotation.y = this.face;
    // kedip mata
    const blink = (now % 3.7) < .1 ? .1 : 1; for (const e of this.eyes) e.scale.y = blink;
    // jubah melengkung ikut kelajuan
    const cp = this.cape.geometry.attributes.position, base = this.capeBase, flow = .25 + sr * 1.0 + (air ? .7 : 0) + (this.dashT > 0 ? 1 : 0);
    for (let i = 0; i < cp.count; i++) { const y = base[i * 3 + 1], t = -y / 1.05, x = base[i * 3]; cp.setXYZ(i, x, y + t * t * flow * .25, -t * t * flow * .55 - t * .05 + Math.sin(now * 8 + t * 4 + x * 3) * .04 * t * (.3 + sr)); }
    cp.needsUpdate = true; this.cape.geometry.computeVertexNormals();
    // perisai
    this.bubble.visible = this.shieldT > 0;
    if (this.bubble.visible) { const s = 1 + Math.sin(now * 6) * .03; this.bubble.scale.setScalar(s); this.bubble.rotation.y += dt; this.bubble.material.opacity = .18 + (this.shieldT < 1 ? Math.sin(now * 20) * .1 : 0); }
    // jejak pedang
    this.root.updateMatrixWorld(true);
    this.swordBase.getWorldPosition(this._b); this.swordTip.getWorldPosition(this._t);
    this.trail.update(this.combo >= 0 && this.comboT > .05 && this.comboT < .9 || this.spinT > 0, this._b, this._t, dt);
    if (this.weapon.fx && Math.random() < dt * (this.busy ? 40 : 6)) fx.burst(this._t.clone(), this.weapon.fx, 1, .6, 1.5, .5, .6, -2, 2.5);
    const flash = this.invuln > 0 && this.hurtT > 0 ? (Math.sin(now * 25) > 0) : true;
    this.root.visible = flash; this.hurtT -= dt;
  }
  hurt(d, from, sfx) {
    if (this.invuln > 0 || this.dead) return false;
    this.hp -= d; this.invuln = .9; this.hurtT = .9; this.sinceHurt = 0; sfx('hurt'); this.combo = -1;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.vel.x = dx / l * 9; this.vel.z = dz / l * 9; this.vel.y = 6; this.onGround = false;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
    return true;
  }
  setMount(m) { if (this.mount) this.root.remove(this.mount.mesh); this.mount = m; if (m) this.root.add(m.mesh); }
  revive(at) { this.boat = null; this.dead = false; this.hp = this.maxHp; this.mana = this.maxMana; this.pos.copy(at); this.vel.set(0, 0, 0); this.body.rotation.set(0, 0, 0); this.invuln = 2; this.combo = -1; this.spinT = 0; this.shieldT = 0; }
}

// ---------- Slime ----------
export const TYPES = {
  green: { size: .7, hp: 3, dmg: 8, speed: 4, xp: 10, color: 0x5bd65b },
  blue: { size: .85, hp: 6, dmg: 12, speed: 5, xp: 18, color: 0x4aa3ff },
  purple: { size: 1.0, hp: 12, dmg: 18, speed: 5.5, xp: 32, color: 0xa35bff },
  boss: { size: 3.2, hp: 90, dmg: 22, speed: 3.2, xp: 250, color: 0x8a3cff },
  golem: { size: 1.25, hp: 26, dmg: 24, speed: 2.6, xp: 60, color: 0x9fe8ff },
  bat: { size: .5, hp: 2, dmg: 9, speed: 7, xp: 14, color: 0x7a4bb0 },
  sand: { size: .8, hp: 8, dmg: 14, speed: 4.5, xp: 26, color: 0xe8c15a },
  pink: { size: .8, hp: 10, dmg: 16, speed: 4.8, xp: 30, color: 0xff8fc8 },
  lava: { size: .9, hp: 14, dmg: 20, speed: 5, xp: 38, color: 0xff6a1f, em: 0xff3300 },
  magma: { size: 1.25, hp: 34, dmg: 28, speed: 2.6, xp: 75, color: 0xff7a3a, slam: 3.8 },
  scorpion: { size: .9, hp: 14, dmg: 18, speed: 5.5, xp: 40, color: 0xc9963f },
  ghost: { size: .55, hp: 6, dmg: 14, speed: 6, xp: 30, color: 0xbfe8ff },
  batqueen: { size: 1.4, hp: 150, dmg: 22, speed: 8, xp: 300, color: 0x9a4bd0, boss: true, name: 'Ratu Kelawar', minion: 'bat' },
  iceking: { size: 2.6, hp: 180, dmg: 34, speed: 2.4, xp: 350, color: 0x9fe8ff, boss: true, name: 'Raja Ais', slam: 6.5 },
  scorpking: { size: 2.2, hp: 220, dmg: 30, speed: 4.2, xp: 400, color: 0xd4a017, boss: true, name: 'Raja Kala', minion: 'scorpion' },
  ghostqueen: { size: 1.5, hp: 240, dmg: 26, speed: 7, xp: 450, color: 0xe0b8ff, boss: true, name: 'Ratu Kabut', minion: 'ghost' },
  magmaboss: { size: 3, hp: 300, dmg: 40, speed: 2.4, xp: 550, color: 0xff5a1a, boss: true, name: 'Golem Magma', slam: 7 }
};
TYPES.boss.name = 'Raja Slime'; TYPES.boss.boss = true;
const bodyG = new THREE.SphereGeometry(1, 20, 14); bodyG.translate(0, 1, 0);
const eyeW = new THREE.SphereGeometry(.2, 10, 8), eyeB = new THREE.SphereGeometry(.11, 8, 6);
const whiteM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }), blackM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2 });

export class Slime {
  constructor(scene, type, pos) {
    const T = this.T = TYPES[type]; this.type = type;
    this.mat = new THREE.MeshStandardMaterial({ color: T.color, roughness: .2, metalness: .05, transparent: true, opacity: .88, emissive: 0x000000 }); this.raid = false;
    const g = this.root = new THREE.Group(); this.inner = new THREE.Group(); g.add(this.inner);
    const b = new THREE.Mesh(bodyG, this.mat); b.castShadow = true; b.scale.set(1, .8, 1); this.inner.add(b);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6 })); hl.position.set(-.4, 1.45, .45); hl.scale.set(1, .6, .6); this.inner.add(hl);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(eyeW, whiteM); e.position.set(sx * .35, 1.05, .82); const p = new THREE.Mesh(eyeB, blackM); p.position.set(0, 0, .13); e.add(p); this.inner.add(e); }
    if (type === 'boss') {
      const gold = new THREE.MeshStandardMaterial({ color: 0xffc42e, metalness: .7, roughness: .25, emissive: 0x553300, flatShading: true });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(.55, .6, .3, 10, 1, true), gold); ring.position.y = 1.72; this.inner.add(ring);
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.13, .38, 4), gold); const a = i / 5 * 6.283; c.position.set(Math.cos(a) * .55, 2.0, Math.sin(a) * .55); this.inner.add(c); }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.12), new THREE.MeshStandardMaterial({ color: 0xff3b6b, emissive: 0xff1144, emissiveIntensity: 2 })); gem.position.set(0, 1.8, .6); this.inner.add(gem);
    }
    this.inner.scale.setScalar(T.size); g.position.copy(pos); scene.add(g);
    this.pos = g.position; this.vel = new THREE.Vector3(); this.hp = T.hp; this.hop = Math.random(); this.onGround = true;
    this.wander = Math.random() * 6.28; this.flash = 0; this.squash = 0; this.alive = true; this.dying = 0; this.face = 0;
    this.slamT = 5; this.summonT = 10; this.slamming = false;
  }
  update(dt, pl, game) {
    if (!this.alive) { this.dying += dt; const k = Math.max(0, 1 - this.dying * 4); this.inner.scale.setScalar(this.T.size * (1 + this.dying * 2)); this.mat.opacity = .88 * k; return this.dying < .25; }
    const T = this.T, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    const boss = this.type === 'boss', aggro = boss ? 80 : 22;
    let dir = this.wander;
    const chasing = dist < (this.raid ? 200 : aggro) && !pl.dead && !pl.boat && (this.raid || !inVillage(pl.pos.x, pl.pos.z, 2));
    if (chasing) dir = Math.atan2(dx, dz); else if (Math.random() < dt * .3) this.wander += (Math.random() - .5) * 2;
    this.face = lerpAng(this.face, dir, Math.min(1, dt * 6)); this.root.rotation.y = this.face;
    this.hop -= dt;
    if (boss) { this.slamT -= dt; this.summonT -= dt; }
    if (this.onGround) {
      this.vel.x *= .8; this.vel.z *= .8;
      if (boss && chasing && this.slamT <= 0) { this.vel.y = 17; const sp = Math.min(dist, 22) / 1.6; this.vel.x = Math.sin(dir) * sp; this.vel.z = Math.cos(dir) * sp; this.onGround = false; this.slamming = true; this.slamT = 5 + Math.random() * 2; game.sfx('bossJump'); }
      else if (this.hop <= 0) {
        const sp = chasing ? T.speed * 1.4 : T.speed * .5;
        this.vel.y = boss ? 7 : 5.5 + Math.random() * 2; this.vel.x = Math.sin(dir) * sp; this.vel.z = Math.cos(dir) * sp; this.onGround = false;
        this.hop = (chasing ? .45 : 1.2) + Math.random() * .6;
      }
      if (boss && this.summonT <= 0 && chasing) { this.summonT = 12; game.summon(this.pos); }
    }
    this.vel.y -= (boss ? 26 : 22) * dt;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (ground(nx, nz) < WATER - .3 || (!boss && !this.raid && inVillage(nx, nz, 1))) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; this.vel.x = this.vel.z = 0; }
    if (!boss) for (const o of nearObstacles(game.world, nx, nz)) { const ox = nx - o.x, oz = nz - o.z, d = Math.hypot(ox, oz), m = o.r + T.size * .8; if (d < m && d > 1e-4) { nx = o.x + ox / d * m; nz = o.z + oz / d * m; } }
    const wp = wallPush(nx, nz, T.size * .8); if (wp) { nx = wp[0]; nz = wp[1]; this.wander += 2; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y += this.vel.y * dt;
    const g = ground(nx, nz);
    if (this.pos.y <= g) {
      if (!this.onGround) { this.squash = boss ? .5 : .35; if (this.slamming) { this.slamming = false; game.shockwave(this.pos); } }
      this.pos.y = g; this.vel.y = 0; this.onGround = true;
    }
    this.squash = Math.max(0, this.squash - dt * 2.5);
    const st = this.onGround ? -this.squash : Math.min(.25, Math.abs(this.vel.y) * .03);
    this.inner.scale.set(T.size * (1 - st * .6), T.size * (1 + st), T.size * (1 - st * .6));
    this.flash = Math.max(0, this.flash - dt); if (this.flash > 0) this.mat.emissive.setScalar(1.2); else if (T.em) this.mat.emissive.set(T.em).multiplyScalar(.7 + Math.sin(performance.now() / 300) * .2); else this.mat.emissive.setScalar(0);
    if (dist < T.size + .55 && Math.abs(pl.pos.y - this.pos.y) < T.size * 1.8 + 1) {
      if (pl.shieldT > 0) { const l = dist || 1; this.vel.x = -dx / l * 12; this.vel.z = -dz / l * 12; this.vel.y = 5; this.onGround = false; }
      else if (pl.hurt(T.dmg, this.pos, game.sfx)) game.onPlayerHurt(T.dmg);
    }
    return true;
  }
  hit(d, from, kbMul = 1) {
    this.hp -= d; this.flash = .12;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1, kb = (this.type === 'boss' ? 3 : 10) * kbMul;
    this.vel.x = dx / l * kb; this.vel.z = dz / l * kb; this.vel.y = this.type === 'boss' ? 2 : 6; this.onGround = false; this.hop = .6;
    if (this.hp <= 0) this.alive = false;
  }
  dispose(scene) { scene.remove(this.root); this.mat.dispose(); }
}

// ---------- Syiling ----------
export class Coins {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.geo = new THREE.CylinderGeometry(.22, .22, .06, 14); this.geo.rotateX(Math.PI / 2);
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffcf3a, metalness: .9, roughness: .25, emissive: 0x7a5200, emissiveIntensity: .8 });
  }
  spawn(pos, total) {
    const pieces = Math.min(10, Math.max(1, Math.round(total / 3)));
    let left = total;
    for (let i = 0; i < pieces; i++) {
      const v = i === pieces - 1 ? left : Math.max(1, Math.floor(total / pieces)); left -= v;
      const m = new THREE.Mesh(this.geo, this.mat); m.castShadow = true; m.position.copy(pos).y += .8; this.scene.add(m);
      const a = Math.random() * 6.283, sp = 2 + Math.random() * 3;
      this.list.push({ m, v, vel: new THREE.Vector3(Math.cos(a) * sp, 6 + Math.random() * 3, Math.sin(a) * sp), t: 0 });
      if (left <= 0) break;
    }
  }
  update(dt, pl, onCollect) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i], p = c.m.position; c.t += dt;
      const dx = pl.pos.x - p.x, dy = pl.pos.y + 1 - p.y, dz = pl.pos.z - p.z, d = Math.hypot(dx, dy, dz);
      if (c.t > .45 && d < 5.5 && !pl.dead) { const k = Math.min(1, dt * (9 + (5.5 - d) * 3)); p.x += dx * k; p.y += dy * k; p.z += dz * k; }
      else { c.vel.y -= 22 * dt; p.addScaledVector(c.vel, dt); const g = ground(p.x, p.z) + .22; if (p.y < g) { p.y = g; c.vel.y = Math.abs(c.vel.y) * .45; c.vel.x *= .6; c.vel.z *= .6; } }
      c.m.rotation.y += dt * 6;
      if (d < 1 && c.t > .45) { this.scene.remove(c.m); this.list.splice(i, 1); onCollect(c.v, p.clone()); }
      else if (c.t > 40) { this.scene.remove(c.m); this.list.splice(i, 1); }
    }
  }
}

// ---------- Bola api ----------
export class Fireballs {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.geo = new THREE.IcosahedronGeometry(.38, 1);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(3), toneMapped: false });
  }
  launch(from, dir) {
    const m = new THREE.Mesh(this.geo, this.mat); m.position.copy(from);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.warm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.scale.set(2.6, 2.6, 1); m.add(glow);
    this.scene.add(m); this.list.push({ m, v: dir.clone().multiplyScalar(24), t: 0 });
  }
  update(dt, enemies, fx, explode) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i], p = f.m.position; f.t += dt; p.addScaledVector(f.v, dt); f.m.rotation.x += dt * 9;
      if (Math.random() < .9) fx.burst(p.clone(), Math.random() < .5 ? 0xff7a2f : 0xffd166, 1, .8, .5, .35, .7, -1, 2.5);
      let hit = f.t > 1.6 || p.y < ground(p.x, p.z) + .1;
      if (!hit) for (const e of enemies) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < e.T.size + .7 && Math.abs(e.pos.y + e.T.size - p.y) < e.T.size + 1.2) { hit = true; break; }
      if (hit) { this.scene.remove(f.m); this.list.splice(i, 1); explode(p.clone()); }
    }
  }
}

// ---------- NPC kampung ----------
function nameTag(text, color = '#ffd166') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 30px "Trebuchet MS", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText(text).width + 30; x.fillStyle = 'rgba(8,28,40,.75)'; x.beginPath(); x.roundRect(128 - w / 2, 10, w, 44, 22); x.fill();
  x.fillStyle = color; x.fillText(text, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(2.4, .6, 1); s.renderOrder = 20; return s;
}
export class NPC {
  constructor(scene, at, opts) {
    this.name = opts.name; this.role = opts.role;
    const g = this.root = new THREE.Group(); g.position.copy(at); scene.add(g);
    const skin = M(opts.skin || 0xd9a066, { flatShading: false }), shirt = M(opts.shirt), sarong = M(opts.sarong), hatM = M(opts.hat);
    g.add(box(.5, .7, .36, sarong, 0, .55, 0)); g.add(box(.56, .62, .36, shirt, 0, 1.22, 0));
    this.head = pivot(g, 0, 1.78, 0);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(.26, 16, 12), skin); hm.castShadow = true; this.head.add(hm);
    const eyeM = M(0x1a1a1a); this.head.add(box(.05, .07, .02, eyeM, -.09, .03, .25), box(.05, .07, .02, eyeM, .09, .03, .25));
    if (opts.beard) this.head.add(box(.3, .22, .08, M(0xeeeeee), 0, -.17, .2));
    if (opts.role === 'merchant') { const h = new THREE.Mesh(new THREE.ConeGeometry(.55, .3, 12), hatM); h.position.y = .25; h.castShadow = true; this.head.add(h); }
    else { this.head.add(box(.48, .18, .48, hatM, 0, .2, 0)); this.head.add(box(.52, .05, .52, M(0xe0b100), 0, .12, 0)); }
    this.armL = pivot(g, -.36, 1.48, 0); this.armL.add(box(.14, .55, .15, shirt, 0, -.27, 0));
    this.armR = pivot(g, .36, 1.48, 0); this.armR.add(box(.14, .55, .15, shirt, 0, -.27, 0));
    if (opts.staff) { const s = box(.07, 2, .07, M(0x6b4423), 0, -.5, .1); this.armR.add(s); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.tag = nameTag(opts.name); this.tag.position.y = 2.55; g.add(this.tag);
    this.mark = nameTag('!', '#ffdf4a'); this.mark.scale.set(1.6, .4, 1); this.mark.position.y = 3.05; this.mark.visible = false; g.add(this.mark);
    this.face = opts.face || 0; this.t = Math.random() * 10; g.rotation.y = this.face;
  }
  update(dt, pl) {
    this.t += dt; const dx = pl.pos.x - this.root.position.x, dz = pl.pos.z - this.root.position.z, d = Math.hypot(dx, dz);
    const target = d < 9 ? Math.atan2(dx, dz) : this.face;
    this.root.rotation.y = lerpAng(this.root.rotation.y, target, 1 - Math.exp(-4 * dt));
    this.armL.rotation.x = Math.sin(this.t * 1.3) * .08; this.armR.rotation.x = d < 4 ? -.5 + Math.sin(this.t * 5) * .4 : Math.sin(this.t * 1.3 + 1) * .08;
    this.head.position.y = 1.78 + Math.sin(this.t * 2) * .012;
    this.mark.position.y = 3.05 + Math.sin(this.t * 4) * .08;
    return d;
  }
}

// ---------- Kongsi: mati & kena pukul ----------
export class Foe {
  dieTick(dt) { this.dying += dt; const k = Math.max(0, 1 - this.dying * 3); this.root.scale.setScalar(Math.max(.01, k)); this.root.rotation.z += dt * 6; return this.dying < .35; }
  hit(d, from, kbMul = 1) {
    this.hp -= d; this.flash = .12;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1, kb = this.kb * kbMul;
    this.vel.x = dx / l * kb; this.vel.z = dz / l * kb; if (this.type === 'bat') this.vel.y = 3;
    if (this.hp <= 0) this.alive = false;
  }
  flashMats(dt) { this.flash = Math.max(0, this.flash - dt); for (const m of this.mats) m.emissiveIntensity = this.flash > 0 ? 2.5 : m.userData.base; }
  dispose(scene) { scene.remove(this.root); }
}

// ---------- Golem Ais (Gunung Salji): perlahan, kuat, hentak kawasan ----------
export class Golem extends Foe {
  constructor(scene, pos, variant = 'golem') {
    super(); this.type = variant; this.T = TYPES[variant]; this.kb = this.T.boss ? .4 : 2;
    const hot = variant === 'magma' || variant === 'magmaboss';
    const ice = new THREE.MeshStandardMaterial({ color: hot ? 0x3a2a24 : 0xbfeeff, emissive: hot ? 0xff4a00 : 0x2a7aa0, emissiveIntensity: hot ? .9 : .35, roughness: hot ? .8 : .15, metalness: .1, flatShading: true });
    const rock = new THREE.MeshStandardMaterial({ color: hot ? 0x241c1a : 0x6f8794, emissive: 0x000000, roughness: .9, flatShading: true });
    const eye = new THREE.MeshStandardMaterial({ color: hot ? 0xffaa33 : 0x5ef2ff, emissive: hot ? 0xffaa33 : 0x5ef2ff, emissiveIntensity: 3 });
    ice.userData.base = ice.emissiveIntensity; rock.userData.base = 0; eye.userData.base = 3; rock.emissive.set(0xffffff); rock.emissiveIntensity = 0;
    this.mats = [ice, rock];
    const g = this.root = new THREE.Group(); g.position.copy(pos); scene.add(g);
    const ico = (r2, m) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r2, 0), m); o.castShadow = true; return o; };
    this.body = new THREE.Group(); this.body.position.y = 1.5; g.add(this.body);
    const torso = ico(1, ice); torso.scale.set(1.15, 1.05, .85); this.body.add(torso);
    const head = ico(.48, rock); head.position.set(0, 1.05, .25); this.body.add(head);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(.14, .08, .05), eye); e.position.set(sx * .17, 1.1, .68); this.body.add(e); }
    for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(.18, .7, 4), ice); sp.position.set((i - 1.5) * .35, .95, -.35); sp.rotation.x = -.5; this.body.add(sp); }
    this.arms = [-1, 1].map(sx => { const a = new THREE.Group(); a.position.set(sx * 1.15, .45, 0); const up = ico(.38, rock); up.position.y = -.35; const fist = ico(.5, ice); fist.position.y = -1.05; a.add(up, fist); this.body.add(a); return a; });
    this.legs = [-1, 1].map(sx => { const l = new THREE.Group(); l.position.set(sx * .5, .85, 0); const leg = ico(.42, rock); leg.scale.set(1, 1.5, 1); leg.position.y = -.5; l.add(leg); g.add(l); return l; });
    this.sc = this.T.size / 1.25; g.scale.setScalar(this.sc);
    if (variant === 'iceking' || variant === 'magmaboss') { const gold = new THREE.MeshStandardMaterial({ color: 0xffc42e, metalness: .7, roughness: .25, emissive: 0x553300, flatShading: true }); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.1, .35, 4), gold); const a = i / 5 * 6.283; c.position.set(Math.cos(a) * .32, 1.55, .25 + Math.sin(a) * .32); this.body.add(c); } }
    this.pos = g.position; this.vel = new THREE.Vector3(); this.hp = this.T.hp; this.alive = true; this.dying = 0; this.flash = 0; this.face = 0; this.walk = 0; this.wind = 0; this.cd = 1; this.wander = Math.random() * 6;
  }
  update(dt, pl, game) {
    if (!this.alive) return this.dieTick(dt);
    const T = this.T, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    const reach = 3.4 * this.sc, chase = d < (T.boss ? 45 : 22) && !pl.dead && !pl.boat; this.cd -= dt;
    let dir = chase ? Math.atan2(dx, dz) : this.wander; if (!chase && Math.random() < dt * .2) this.wander += (Math.random() - .5) * 2;
    let sp = 0;
    if (this.wind > 0) { // angkat tangan → hentak
      this.wind -= dt; const t = 1 - this.wind / (T.boss ? 1 : .75);
      for (const a of this.arms) a.rotation.x = -2.6 * Math.min(1, t * 1.4); this.body.rotation.x = -.2 * t;
      if (this.wind <= 0) {
        for (const a of this.arms) a.rotation.x = .3; this.body.rotation.x = .25; this.cd = T.boss ? 2.6 : 2.2;
        const p = this.pos.clone(); p.x += Math.sin(this.face) * 1.6 * this.sc; p.z += Math.cos(this.face) * 1.6 * this.sc; p.y = ground(p.x, p.z);
        game.golemSlam(p, T.dmg, T.slam || 3.8, this.type);
      }
    } else {
      if (chase && d < reach && this.cd <= 0) { this.wind = T.boss ? 1 : .75; game.sfx('golem'); }
      else { sp = chase ? T.speed : T.speed * .4; for (const a of this.arms) a.rotation.x = damp(a.rotation.x, Math.sin(this.walk) * .4, 6, dt); this.body.rotation.x = damp(this.body.rotation.x, .08, 4, dt); }
    }
    this.face = lerpAng(this.face, dir, 1 - Math.exp(-3 * dt)); this.root.rotation.y = this.face;
    this.vel.x = damp(this.vel.x, Math.sin(this.face) * sp, 4, dt); this.vel.z = damp(this.vel.z, Math.cos(this.face) * sp, 4, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (ground(nx, nz) < WATER + .5 || inVillage(nx, nz, 1)) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; }
    if (!T.boss) for (const o of nearObstacles(game.world, nx, nz)) { const ox = nx - o.x, oz = nz - o.z, dd = Math.hypot(ox, oz), m = o.r + 1; if (dd < m && dd > 1e-4) { nx = o.x + ox / dd * m; nz = o.z + oz / dd * m; } }
    if (this.home && Math.hypot(nx - this.home.x, nz - this.home.z) > 28) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y = damp(this.pos.y, ground(nx, nz), 12, dt);
    const hs = Math.hypot(this.vel.x, this.vel.z); this.walk += dt * hs * 2.2;
    this.legs[0].rotation.x = Math.sin(this.walk) * .5 * Math.min(1, hs); this.legs[1].rotation.x = -Math.sin(this.walk) * .5 * Math.min(1, hs);
    this.body.position.y = 1.5 + Math.abs(Math.cos(this.walk)) * .08;
    this.flashMats(dt);
    if (d < 1.8 * this.sc && Math.abs(pl.pos.y - this.pos.y) < 2.5 * this.sc && this.wind <= 0) { if (pl.shieldT <= 0 && pl.hurt(10, this.pos, game.sfx)) game.onPlayerHurt(10); }
    return true;
  }
}

// ---------- Kelawar (Gua): terbang berpusing, menjunam ----------
export class Bat extends Foe {
  constructor(scene, pos, variant = 'bat') {
    super(); this.type = variant; this.T = TYPES[variant]; this.kb = this.T.boss ? 1 : 8;
    const ghosty = variant === 'ghost' || variant === 'ghostqueen';
    const fur = new THREE.MeshStandardMaterial({ color: 0x3b2a4f, emissive: 0xffffff, emissiveIntensity: 0, roughness: .8, flatShading: true }); fur.userData.base = 0;
    const wing = new THREE.MeshStandardMaterial({ color: 0x5a3a7a, side: THREE.DoubleSide, roughness: .7, flatShading: true });
    const eye = new THREE.MeshStandardMaterial({ color: 0xff3355, emissive: 0xff2244, emissiveIntensity: 3 });
    this.mats = [fur];
    const g = this.root = new THREE.Group(); g.position.copy(pos); g.position.y += 3; scene.add(g);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.32, 10, 8), fur); b.scale.set(1, 1.1, 1.2); b.castShadow = true; g.add(b);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(.08, .22, 4), fur); ear.position.set(sx * .14, .34, .05); g.add(ear);
      const e = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 4), eye); e.position.set(sx * .11, .08, .34); g.add(e);
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .15, 0, 0, -.25, .9, .1, -.3, .9, .1, -.3, 0, 0, .15, .7, .15, .25, .7, .15, .25, .9, .1, -.3, 1.15, -.05, -.05], 3)); wg.computeVertexNormals();
    this.wings = [-1, 1].map(sx => { const w = new THREE.Group(); w.position.x = sx * .2; const m = new THREE.Mesh(wg, wing); m.scale.x = sx; m.castShadow = true; w.add(m); g.add(w); return w; });
    if (ghosty) { // hantu kabut: badan bercahaya lutsinar + ekor
      b.material = fur.clone(); b.material.color.set(0xdff4ff); b.material.emissive.set(0x9fd8ff); b.material.emissiveIntensity = .8; b.material.transparent = true; b.material.opacity = .75; b.material.userData.base = .8; this.mats = [b.material];
      const tail = new THREE.Mesh(new THREE.ConeGeometry(.3, 1, 8), b.material); tail.rotation.x = -Math.PI / 2 - .4; tail.position.set(0, -.15, -.55); g.add(tail);
      for (const w of this.wings) w.visible = false; g.children.filter(o => o.geometry && o.geometry.type === 'ConeGeometry' && o !== tail).forEach(o => o.visible = false);
      eye.color.set(0x2a0a4a); eye.emissive.set(0x7a3cff);
    }
    this.sc = this.T.size / .5; g.scale.setScalar(this.sc);
    if (this.T.boss) { const gold = new THREE.MeshStandardMaterial({ color: 0xffc42e, metalness: .7, roughness: .25, emissive: 0x553300 }); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.04, .14, 4), gold); const a = i / 5 * 6.283; c.position.set(Math.cos(a) * .13, .42, Math.sin(a) * .13); g.add(c); } }
    this.pos = g.position; this.vel = new THREE.Vector3(); this.hp = this.T.hp; this.alive = true; this.dying = 0; this.flash = 0; this.t = Math.random() * 10; this.ang = Math.random() * 6; this.dive = 0; this.diveCd = 2 + Math.random() * 2; this.home = pos.clone(); this.face = 0; this.summonT = 6; this.ghosty = ghosty;
  }
  update(dt, pl, game) {
    if (!this.alive) { this.pos.y -= dt * 6; return this.dieTick(dt); }
    this.t += dt; const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    const T = this.T, chase = d < (T.boss ? 40 : 15) && !pl.dead && !pl.boat; this.diveCd -= dt;
    if (T.boss && chase) { this.summonT -= dt; if (this.summonT <= 0) { this.summonT = 9; game.summonKind(T.minion, this.pos, 3); } }
    if (this.ghosty) this.mats[0].opacity = .55 + Math.sin(this.t * 3) * .2;
    let tx, ty, tz;
    if (this.dive > 0) { this.dive -= dt; tx = pl.pos.x; tz = pl.pos.z; ty = pl.pos.y + 1.3; }
    else if (chase) { const rad = 4 * Math.max(1, this.sc * .5); this.ang += dt * 1.6; tx = pl.pos.x + Math.sin(this.ang) * rad; tz = pl.pos.z + Math.cos(this.ang) * rad; ty = pl.pos.y + 3 + this.sc * .4 + Math.sin(this.t * 2) * .6; if (this.diveCd <= 0) { this.dive = 1.1; this.diveCd = (T.boss ? 3.2 : 2.5) + Math.random() * 2; game.sfx('bat'); } }
    else { this.ang += dt * .8; tx = this.home.x + Math.sin(this.ang) * 4; tz = this.home.z + Math.cos(this.ang * 1.3) * 4; ty = this.home.y + 3.5 + Math.sin(this.t * 1.5) * .5; }
    const sp = this.dive > 0 ? 11 : this.T.speed;
    const ax = tx - this.pos.x, ay = ty - this.pos.y, az = tz - this.pos.z, al = Math.hypot(ax, ay, az) || 1;
    this.vel.x = damp(this.vel.x, ax / al * sp, 3, dt); this.vel.y = damp(this.vel.y, ay / al * sp, 3, dt); this.vel.z = damp(this.vel.z, az / al * sp, 3, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (inVillage(nx, nz, 2)) { nx = this.pos.x; nz = this.pos.z; this.dive = 0; }
    const wp = wallPush(nx, nz, .4); if (wp) { nx = wp[0]; nz = wp[1]; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y = Math.max(ground(nx, nz) + .6, this.pos.y + this.vel.y * dt);
    if (inCave(this.pos.x, this.pos.z)) { const dc = Math.hypot(this.pos.x - CAVE.x, this.pos.z - CAVE.z), top = CAVE.y + Math.sqrt(Math.max(0, CAVE.r * CAVE.r - dc * dc)) * .62 - 1.2; this.pos.y = Math.min(this.pos.y, top); }
    if (Math.hypot(this.vel.x, this.vel.z) > .3) this.face = lerpAng(this.face, Math.atan2(this.vel.x, this.vel.z), 1 - Math.exp(-8 * dt));
    this.root.rotation.y = this.face;
    const fl = Math.sin(this.t * (this.dive > 0 ? 30 : 18)); this.wings[0].rotation.z = fl * .9; this.wings[1].rotation.z = -fl * .9;
    this.flashMats(dt);
    if (Math.hypot(dx, dz, pl.pos.y + 1.2 - this.pos.y) < 1.1 * Math.max(1, this.sc * .6)) { if (pl.shieldT <= 0 && pl.hurt(this.T.dmg, this.pos, game.sfx)) game.onPlayerHurt(this.T.dmg); this.dive = 0; this.vel.multiplyScalar(-1); }
    return true;
  }
}

// ---------- Peti harta ----------
export class Chest {
  constructor(scene, spot) {
    this.id = spot.id; this.gold = spot.gold; this.opened = false; this.t = 0; this.openT = 0;
    const wood = new THREE.MeshStandardMaterial({ color: this.gold ? 0x7a2e2e : 0x8a5a33, roughness: .8, flatShading: true });
    const metal = new THREE.MeshStandardMaterial({ color: this.gold ? 0xffcf3a : 0x9aa3ad, metalness: .85, roughness: .3, emissive: this.gold ? 0x6b4a00 : 0x000000, emissiveIntensity: .6 });
    const g = this.root = new THREE.Group(); g.position.set(spot.x, spot.y, spot.z); g.rotation.y = spot.id * 1.7; scene.add(g);
    const base = box(1.2, .6, .8, wood, 0, .3, 0); g.add(base);
    for (const x of [-.45, .45]) g.add(box(.1, .62, .84, metal, x, .31, 0));
    this.lid = pivot(g, 0, .6, -.4);
    const lg = new THREE.CylinderGeometry(.4, .4, 1.2, 10, 1, false, 0, Math.PI); lg.rotateZ(Math.PI / 2);
    const lidM = new THREE.Mesh(lg, wood); lidM.position.z = .4; lidM.castShadow = true; this.lid.add(lidM);
    const bg = new THREE.CylinderGeometry(.42, .42, .1, 10, 1, false, 0, Math.PI); bg.rotateZ(Math.PI / 2);
    for (const x of [-.45, .45]) { const band = new THREE.Mesh(bg, metal); band.position.set(x, 0, .4); this.lid.add(band); }
    this.lid.add(box(.16, .2, .06, metal, 0, -.02, .82));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.warm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: this.gold ? .9 : .55 }));
    this.glow.scale.set(this.gold ? 3.2 : 2.2, this.gold ? 3.2 : 2.2, 1); this.glow.position.y = .7; g.add(this.glow);
    this.pos = g.position;
  }
  setOpened(o) { this.opened = o; this.openT = o ? 1 : 0; this.lid.rotation.x = o ? -1.9 : 0; this.glow.visible = !o; }
  update(dt, fx) {
    this.t += dt;
    if (this.opened && this.openT < 1) { this.openT = Math.min(1, this.openT + dt * 2); this.lid.rotation.x = -1.9 * ease(this.openT); }
    if (!this.opened) { this.glow.material.opacity = (this.gold ? .7 : .45) + Math.sin(this.t * 3) * .2; if (Math.random() < dt * (this.gold ? 6 : 3)) fx.burst(this.pos.clone().setY(this.pos.y + .8), this.gold ? 0xffd166 : 0xfff1d6, 1, .5, 1.5, .8, .5, -1, 2.5); }
  }
}
