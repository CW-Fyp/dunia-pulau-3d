// Watak: hero, slime, Raja Slime, partikel.
import * as THREE from '../vendor/three.module.min.js';
import { ground, WATER, nearObstacles, ISLAND_R } from './world.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, flatShading: true, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const lerpAng = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

// ---------- Partikel (satu InstancedMesh) ----------
export class Particles {
  constructor(scene, max = 260) {
    this.max = max; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .16, .16), new THREE.MeshBasicMaterial({ toneMapped: false }), max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.set(0xffffff)); }
    scene.add(this.mesh);
  }
  burst(pos, color, n = 14, speed = 6, up = 5, life = .7, size = 1) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const a = Math.random() * 6.283, sp = speed * (.4 + Math.random() * .6);
      this.list.push({ p: pos.clone(), v: new THREE.Vector3(Math.cos(a) * sp, up * (.5 + Math.random()), Math.sin(a) * sp), t: 0, life: life * (.6 + Math.random() * .6), col: color, size: size * (.6 + Math.random() * .8), rot: Math.random() * 6 });
    }
  }
  update(dt) {
    let i = 0;
    this.list = this.list.filter(p => (p.t += dt) < p.life);
    for (const p of this.list) {
      p.v.y -= 14 * dt; p.p.addScaledVector(p.v, dt); p.rot += dt * 8;
      const g = ground(p.p.x, p.p.z); if (p.p.y < g) { p.p.y = g; p.v.multiplyScalar(.4); p.v.y = Math.abs(p.v.y) * .3; }
      const k = p.size * (1 - p.t / p.life);
      this.q.setFromAxisAngle(this.s.set(1, 1, 0).normalize(), p.rot);
      this.m4.compose(p.p, this.q, this.s.set(k, k, k)); this.mesh.setMatrixAt(i, this.m4); this.mesh.setColorAt(i, this.c.set(p.col)); i++;
    }
    for (; i < this.max; i++) this.mesh.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

// ---------- Hero ----------
export class Player {
  constructor(scene) {
    const g = this.root = new THREE.Group();
    const tunic = M(0x2b6cb0), skin = M(0xf1c27d, { flatShading: false }), hair = M(0x3b2416), pants = M(0x2d3748), boot = M(0x4a3426), gold = M(0xe0b100, { metalness: .6, roughness: .3 }), steel = M(0xdfe8f2, { metalness: .8, roughness: .2, emissive: 0x223344 });
    const body = this.body = new THREE.Group(); g.add(body);
    body.add(box(.5, .26, .3, pants, 0, .98, 0));
    const torso = box(.56, .62, .34, tunic, 0, 1.38, 0); body.add(torso);
    body.add(box(.58, .08, .36, gold, 0, 1.1, 0));
    body.add(box(.62, .14, .38, tunic, 0, 1.66, 0));
    const head = this.head = new THREE.Group(); head.position.set(0, 1.95, 0); body.add(head);
    const hm = new THREE.Mesh(new THREE.SphereGeometry(.27, 16, 12), skin); hm.castShadow = true; head.add(hm);
    const hr = new THREE.Mesh(new THREE.SphereGeometry(.29, 12, 8, 0, Math.PI * 2, 0, Math.PI * .55), hair); hr.position.set(0, .03, -.03); hr.rotation.x = -.25; hr.castShadow = true; head.add(hr);
    const eye = M(0x1a1a1a); head.add(box(.06, .08, .02, eye, -.09, .02, .26), box(.06, .08, .02, eye, .09, .02, .26));
    const mkLimb = (x, y, w, h, mat, endMat) => { const p = new THREE.Group(); p.position.set(x, y, 0); p.add(box(w, h, w + .02, mat, 0, -h / 2, 0)); if (endMat) p.add(box(w + .04, .16, w + .14, endMat, 0, -h - .02, .04)); body.add(p); return p; };
    this.legL = mkLimb(-.14, .92, .18, .62, pants, boot); this.legR = mkLimb(.14, .92, .18, .62, pants, boot);
    this.armL = mkLimb(-.37, 1.62, .14, .5, tunic); this.armR = mkLimb(.37, 1.62, .14, .5, tunic);
    for (const a of [this.armL, this.armR]) { const h = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), skin); h.position.y = -.55; a.add(h); }
    const sw = new THREE.Group(); sw.position.set(0, -.56, .02);
    sw.add(box(.07, .03, 1.15, steel, 0, 0, .68), box(.32, .06, .07, gold, 0, 0, .1), box(.05, .05, .22, M(0x5a3a22), 0, 0, -.06));
    this.armR.add(sw); this.sword = sw;
    const capeG = new THREE.PlaneGeometry(.62, 1.0, 1, 5); capeG.translate(0, -.5, 0);
    this.cape = new THREE.Mesh(capeG, M(0xc0392b, { side: THREE.DoubleSide, flatShading: false })); this.cape.position.set(0, 1.68, -.2); this.cape.castShadow = true; body.add(this.cape);
    // jejak pedang
    const trailG = new THREE.RingGeometry(1.1, 2.6, 24, 1, -1.1, 2.2); trailG.rotateX(-Math.PI / 2); trailG.rotateY(-Math.PI / 2);
    this.trail = new THREE.Mesh(trailG, new THREE.MeshBasicMaterial({ color: 0xbff8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.position.y = 1.2; g.add(this.trail);
    scene.add(g);
    this.pos = g.position; this.vel = new THREE.Vector3(); this.face = 0; this.phase = 0;
    this.onGround = true; this.attackT = 1; this.attackCd = 0; this.dashT = 0; this.dashCd = 0; this.invuln = 0; this.hurtT = 0; this.sinceHurt = 9;
    this.lvl = 1; this.xp = 0; this.maxHp = 100; this.hp = 100; this.dead = false; this.swimming = false;
  }
  get dmg() { return 1 + (this.lvl - 1) * .5; }
  get xpNeed() { return 40 + (this.lvl - 1) * 30; }
  setLevel(l) { this.lvl = l; this.maxHp = 100 + (l - 1) * 15; this.hp = this.maxHp; }

  update(dt, inp, world, fx, sfx) {
    const speedMax = this.swimming ? 4.5 : 8;
    const mv = inp.move; // vektor dunia (x,z) panjang 0..1
    const mag = Math.min(1, Math.hypot(mv.x, mv.z));
    if (this.dead) { this.body.rotation.x = Math.min(this.body.rotation.x + dt * 4, Math.PI / 2 - .1); return; }
    // dash
    this.dashCd -= dt; this.attackCd -= dt; this.invuln -= dt; this.sinceHurt += dt;
    if (inp.dash && this.dashCd <= 0 && !this.swimming) { this.dashT = .22; this.dashCd = .9; this.invuln = Math.max(this.invuln, .3); sfx('dash'); fx.burst(this.pos.clone().setY(this.pos.y + .2), 0xe8dcc0, 10, 4, 1.5, .5); }
    let vx, vz;
    if (this.dashT > 0) { this.dashT -= dt; const sp = 24; vx = Math.sin(this.face) * sp; vz = Math.cos(this.face) * sp; }
    else { vx = mv.x * speedMax; vz = mv.z * speedMax; if (this.attackT < .6) { vx *= .35; vz *= .35; } }
    if (mag > .1 && this.dashT <= 0) this.face = lerpAng(this.face, Math.atan2(mv.x, mv.z), Math.min(1, dt * 14));
    // lompat & graviti
    if (inp.jump && (this.onGround || this.swimming)) { this.vel.y = this.swimming ? 7 : 11; this.onGround = false; sfx('jump'); }
    this.vel.y -= 30 * dt;
    let nx = this.pos.x + vx * dt, nz = this.pos.z + vz * dt;
    // halangan (pokok/batu)
    for (const o of nearObstacles(world, nx, nz)) {
      const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + .45;
      if (d < min && d > 1e-4) { nx = o.x + dx / d * min; nz = o.z + dz / d * min; }
    }
    const rr = Math.hypot(nx, nz); if (rr > ISLAND_R + 30) { nx *= (ISLAND_R + 30) / rr; nz *= (ISLAND_R + 30) / rr; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y += this.vel.y * dt;
    const g = ground(nx, nz), swimY = WATER - 1.15;
    this.swimming = g < swimY;
    const floor = this.swimming ? swimY + Math.sin(performance.now() / 400) * .08 : g;
    if (this.pos.y <= floor) { if (!this.onGround && this.vel.y < -14) fx.burst(this.pos.clone(), 0xd9cfae, 8, 3, 1, .4); this.pos.y = floor; this.vel.y = 0; this.onGround = true; }
    else if (this.pos.y > floor + .05) this.onGround = false;
    // serang
    if (inp.attack && this.attackCd <= 0) { this.attackT = 0; this.attackCd = .38; this.didHit = false; sfx('swing'); }
    if (this.attackT < 1) this.attackT = Math.min(1, this.attackT + dt / .3);
    // regen
    if (this.sinceHurt > 4 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + dt * 4);
    // animasi
    const moving = Math.hypot(vx, vz) / speedMax;
    this.phase += dt * (4 + moving * 7);
    const sw = Math.sin(this.phase) * .85 * Math.min(1, moving);
    this.root.rotation.y = this.face;
    if (this.onGround || this.swimming) { this.legL.rotation.x = sw; this.legR.rotation.x = -sw; }
    else { this.legL.rotation.x = -.6; this.legR.rotation.x = .3; }
    this.armL.rotation.x = -sw * .7; this.armL.rotation.z = -.12;
    const at = this.attackT;
    if (at < 1) { const e = 1 - (1 - at) ** 3; this.armR.rotation.x = -2.7 + e * 3.5; this.armR.rotation.z = .35 - e * .5; this.body.rotation.y = .5 - e * 1.0; }
    else { this.armR.rotation.x = sw * .7 - .25; this.armR.rotation.z = .12; this.body.rotation.y *= .8; }
    this.trail.material.opacity = at < 1 ? (1 - at) * .7 : 0;
    this.trail.rotation.y = -.6 + at * 1.2;
    this.body.position.y = (this.onGround ? Math.abs(Math.sin(this.phase)) * .06 * moving : 0) + (this.swimming ? -.55 : 0);
    this.body.rotation.x = this.dashT > 0 ? .35 : this.body.rotation.x * .8;
    this.cape.rotation.x = .15 + moving * .55 + Math.sin(this.phase * 1.3) * .08 + (this.onGround ? 0 : .5);
    this.head.rotation.y = Math.sin(this.phase * .3) * .05;
    const flash = this.invuln > 0 && this.hurtT > 0 ? (Math.sin(performance.now() / 40) > 0) : true;
    this.root.visible = flash; this.hurtT -= dt;
  }
  hurt(d, from, sfx) {
    if (this.invuln > 0 || this.dead) return false;
    this.hp -= d; this.invuln = .9; this.hurtT = .9; this.sinceHurt = 0; sfx('hurt');
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.pos.x += dx / l * 1.2; this.pos.z += dz / l * 1.2; this.vel.y = 6; this.onGround = false;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; }
    return true;
  }
  revive(at) { this.dead = false; this.hp = this.maxHp; this.pos.copy(at); this.vel.set(0, 0, 0); this.body.rotation.set(0, 0, 0); this.invuln = 2; }
}

// ---------- Slime ----------
export const TYPES = {
  green: { size: .7, hp: 3, dmg: 8, speed: 4, xp: 10, color: 0x5bd65b },
  blue: { size: .85, hp: 5, dmg: 12, speed: 5, xp: 18, color: 0x4aa3ff },
  purple: { size: 1.0, hp: 9, dmg: 18, speed: 5.5, xp: 32, color: 0xa35bff },
  boss: { size: 3.2, hp: 70, dmg: 22, speed: 3.2, xp: 250, color: 0x8a3cff }
};
const bodyG = new THREE.SphereGeometry(1, 20, 14); bodyG.translate(0, 1, 0);
const eyeW = new THREE.SphereGeometry(.2, 10, 8), eyeB = new THREE.SphereGeometry(.11, 8, 6);
const whiteM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .3 }), blackM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2 });

export class Slime {
  constructor(scene, type, pos) {
    const T = this.T = TYPES[type]; this.type = type;
    this.mat = new THREE.MeshStandardMaterial({ color: T.color, roughness: .25, metalness: .05, transparent: true, opacity: .9, emissive: 0x000000 });
    const g = this.root = new THREE.Group(); this.inner = new THREE.Group(); g.add(this.inner);
    const b = new THREE.Mesh(bodyG, this.mat); b.castShadow = true; b.scale.set(1, .8, 1); this.inner.add(b);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(eyeW, whiteM); e.position.set(sx * .35, 1.05, .82); const p = new THREE.Mesh(eyeB, blackM); p.position.set(0, 0, .13); e.add(p); this.inner.add(e); }
    if (type === 'boss') {
      const gold = new THREE.MeshStandardMaterial({ color: 0xffc42e, metalness: .7, roughness: .25, emissive: 0x332200, flatShading: true });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(.55, .6, .3, 10, 1, true), gold); ring.position.y = 1.72; this.inner.add(ring);
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.13, .38, 4), gold); const a = i / 5 * 6.283; c.position.set(Math.cos(a) * .55, 2.0, Math.sin(a) * .55); this.inner.add(c); }
    }
    this.inner.scale.setScalar(T.size); g.position.copy(pos); scene.add(g);
    this.pos = g.position; this.vel = new THREE.Vector3(); this.hp = T.hp; this.hop = Math.random(); this.onGround = true;
    this.wander = Math.random() * 6.28; this.flash = 0; this.squash = 0; this.alive = true; this.dying = 0; this.face = 0;
    this.slamT = 5; this.summonT = 10; this.slamming = false;
  }
  update(dt, pl, game) {
    if (!this.alive) { this.dying += dt; const k = Math.max(0, 1 - this.dying * 4); this.inner.scale.setScalar(this.T.size * (1 + this.dying * 2)); this.mat.opacity = .9 * k; return this.dying < .25; }
    const T = this.T, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    const boss = this.type === 'boss', aggro = boss ? 80 : 22;
    let dir = this.wander;
    const chasing = dist < aggro && !pl.dead;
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
    if (ground(nx, nz) < WATER - .3) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; this.vel.x = this.vel.z = 0; }
    for (const o of nearObstacles(game.world, nx, nz)) { const ox = nx - o.x, oz = nz - o.z, d = Math.hypot(ox, oz), m = o.r + T.size * .8; if (d < m && d > 1e-4 && !boss) { nx = o.x + ox / d * m; nz = o.z + oz / d * m; } }
    this.pos.x = nx; this.pos.z = nz; this.pos.y += this.vel.y * dt;
    const g = ground(nx, nz);
    if (this.pos.y <= g) {
      if (!this.onGround) { this.squash = boss ? .5 : .35; if (this.slamming) { this.slamming = false; game.shockwave(this.pos); } }
      this.pos.y = g; this.vel.y = 0; this.onGround = true;
    }
    this.squash = Math.max(0, this.squash - dt * 2.5);
    const st = this.onGround ? -this.squash : Math.min(.25, Math.abs(this.vel.y) * .03);
    this.inner.scale.set(T.size * (1 - st * .6), T.size * (1 + st), T.size * (1 - st * .6));
    this.flash = Math.max(0, this.flash - dt); this.mat.emissive.setScalar(this.flash > 0 ? .8 : 0);
    // sentuhan dengan pemain
    if (dist < T.size + .55 && Math.abs(pl.pos.y - this.pos.y) < T.size * 1.8 + 1) { if (pl.hurt(T.dmg, this.pos, game.sfx)) game.onPlayerHurt(T.dmg); }
    return true;
  }
  hit(d, from) {
    this.hp -= d; this.flash = .12;
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1, kb = this.type === 'boss' ? 3 : 10;
    this.vel.x = dx / l * kb; this.vel.z = dz / l * kb; this.vel.y = this.type === 'boss' ? 2 : 6; this.onGround = false; this.hop = .6;
    if (this.hp <= 0) this.alive = false;
  }
  dispose(scene) { scene.remove(this.root); this.mat.dispose(); }
}
