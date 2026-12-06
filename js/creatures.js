// Makhluk & objek tambahan: Kala Pasir (+ Raja Kala), tunggangan, bot, rusa, burung, penduduk kampung, koleksi, hujan, rama-rama.
import * as THREE from 'three';
import { ground, terrainH, WATER, nearObstacles, inVillage, GLOW, rng } from './world.js';
import { Foe, TYPES } from './entities.js';

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .75, flatShading: true, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const piv = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAng = (a, b, t) => a + wrap(b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------- Kala Pasir / Raja Kala ----------
export class Scorpion extends Foe {
  constructor(scene, pos, variant = 'scorpion') {
    super(); this.type = variant; this.T = TYPES[variant]; this.kb = this.T.boss ? .4 : 6;
    const shell = std(this.T.color, { metalness: .3, roughness: .45, emissive: 0xffffff, emissiveIntensity: 0 }); shell.userData.base = 0;
    const dark = std(0x3a2412), sting = std(0x9b1b1b, { emissive: 0xff2a2a, emissiveIntensity: 1.2 }); this.mats = [shell];
    const g = this.root = new THREE.Group(); g.position.copy(pos); scene.add(g);
    const body = this.body = piv(g, 0, .45, 0);
    const th = new THREE.Mesh(new THREE.SphereGeometry(.5, 10, 8), shell); th.scale.set(1, .55, 1.15); th.castShadow = true; body.add(th);
    for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.SphereGeometry(.38 - i * .06, 8, 6), shell); a.scale.set(1, .55, 1); a.position.z = -.55 - i * .32; a.castShadow = true; body.add(a); }
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 4), std(0x111111, { emissive: 0xff3322, emissiveIntensity: 2 })); e.position.set(sx * .14, .2, .5); body.add(e); }
    this.legs = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const l = piv(body, sx * .42, -.05, .25 - i * .35); const s = box(.7, .06, .06, dark, sx * .35, -.12, 0); s.rotation.z = sx * -.5; l.add(s); this.legs.push(l); }
    this.claws = [-1, 1].map(sx => { const c = piv(body, sx * .35, 0, .45); c.rotation.y = sx * .5; c.add(box(.12, .12, .6, shell, 0, 0, .3)); const p1 = box(.1, .14, .38, shell, sx * .06, 0, .72); p1.rotation.y = -sx * .3; const p2 = box(.08, .1, .3, shell, -sx * .07, 0, .7); p2.rotation.y = sx * .35; c.add(p1, p2); return c; });
    let par = piv(body, 0, .05, -1.45); this.tail = [];
    for (let i = 0; i < 5; i++) { const seg = new THREE.Mesh(new THREE.SphereGeometry(.2 - i * .02, 8, 6), shell); seg.position.z = -.25; seg.castShadow = true; par.add(seg); const nx = piv(par, 0, 0, -.32); par.rotation.x = -.55; this.tail.push(par); par = nx; }
    const st = new THREE.Mesh(new THREE.ConeGeometry(.12, .45, 6), sting); st.rotation.x = Math.PI / 2 + .6; st.position.z = -.1; par.add(st);
    if (this.T.boss) { const gold = std(0xffc42e, { metalness: .7, roughness: .25, emissive: 0x553300 }); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.07, .26, 4), gold); const a = i / 5 * 6.283; c.position.set(Math.cos(a) * .2, .38, .15 + Math.sin(a) * .2); body.add(c); } }
    this.sc = this.T.size / .9; g.scale.setScalar(this.sc);
    this.pos = g.position; this.vel = new THREE.Vector3(); this.hp = this.T.hp; this.alive = true; this.dying = 0; this.flash = 0; this.face = Math.random() * 6; this.walk = 0; this.wind = 0; this.cd = 1; this.wander = this.face; this.summonT = 6;
  }
  update(dt, pl, game) {
    if (!this.alive) return this.dieTick(dt);
    const T = this.T, dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, d = Math.hypot(dx, dz);
    const chase = d < (T.boss ? 45 : 20) && !pl.dead && !pl.boat; this.cd -= dt;
    if (T.boss && chase) { this.summonT -= dt; if (this.summonT <= 0) { this.summonT = 11; game.summonKind(T.minion, this.pos, 2); } }
    let dir = chase ? Math.atan2(dx, dz) : this.wander, sp = 0;
    if (!chase && Math.random() < dt * .3) this.wander += (Math.random() - .5) * 2;
    if (this.wind > 0) {
      this.wind -= dt; const t = 1 - this.wind / (T.boss ? .7 : .45);
      this.tail[0].rotation.x = -.55 - t * .7; for (const c of this.claws) c.rotation.x = -t * .4;
      if (this.wind <= 0) {
        this.tail[0].rotation.x = .5; this.cd = T.boss ? 1.8 : 1.5; game.sfx('swing');
        const p = this.pos.clone(); p.x += Math.sin(this.face) * 1.6 * this.sc; p.z += Math.cos(this.face) * 1.6 * this.sc;
        if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 1.8 * this.sc && Math.abs(pl.pos.y - this.pos.y) < 2.5 * this.sc && pl.shieldT <= 0 && pl.hurt(T.dmg, this.pos, game.sfx)) game.onPlayerHurt(T.dmg);
        if (T.boss) game.golemSlam(p.setY(ground(p.x, p.z)), 0, 3, 'sand');
      }
    } else {
      if (chase && d < 2.7 * this.sc && this.cd <= 0) this.wind = T.boss ? .7 : .45;
      else sp = chase ? T.speed : T.speed * .35;
      this.tail[0].rotation.x = damp(this.tail[0].rotation.x, -.55, 6, dt);
    }
    this.face = lerpAng(this.face, dir, 1 - Math.exp(-5 * dt)); this.root.rotation.y = this.face;
    this.vel.x = damp(this.vel.x, Math.sin(this.face) * sp, 6, dt); this.vel.z = damp(this.vel.z, Math.cos(this.face) * sp, 6, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (ground(nx, nz) < WATER + .3) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; }
    if (!T.boss) for (const o of nearObstacles(game.world, nx, nz)) { const ox = nx - o.x, oz = nz - o.z, dd = Math.hypot(ox, oz), m = o.r + .8; if (dd < m && dd > 1e-4) { nx = o.x + ox / dd * m; nz = o.z + oz / dd * m; } }
    if (this.home && Math.hypot(nx - this.home.x, nz - this.home.z) > 28) { nx = this.pos.x; nz = this.pos.z; this.wander += Math.PI; }
    this.pos.x = nx; this.pos.z = nz; this.pos.y = damp(this.pos.y, ground(nx, nz), 14, dt);
    const hs = Math.hypot(this.vel.x, this.vel.z); this.walk += dt * (2 + hs * 3);
    this.legs.forEach((l, i) => { l.rotation.y = Math.sin(this.walk + i * 1.3) * .35 * Math.min(1, hs + .1); });
    this.claws.forEach((c, i) => { if (this.wind <= 0) c.rotation.y = (i ? 1 : -1) * (.5 + Math.sin(this.walk * .7 + i) * .15); });
    this.flashMats(dt);
    return true;
  }
}

// ---------- Tunggangan ----------
export const MOUNT_SPEC = { kuda: { speed: 15, seat: .62 }, harimau: { speed: 19, seat: .45 } };
export function makeMount(kind) {
  const g = new THREE.Group(), tiger = kind === 'harimau';
  const hide = std(tiger ? 0xe08a2e : 0x8a5a33), dark = std(tiger ? 0x1d1b1b : 0x3b2414), light = std(tiger ? 0xf6efe4 : 0xd9c3a5), saddle = std(0x8b1e3f);
  const bodyY = tiger ? .95 : 1.15, len = tiger ? 1.9 : 2.0;
  g.add(box(tiger ? .8 : .85, tiger ? .65 : .8, len, hide, 0, bodyY, 0));
  if (tiger) for (let i = 0; i < 5; i++) g.add(box(.82, .1, .12, dark, 0, bodyY + .2, -.7 + i * .35), box(.82, .5, .1, dark, 0, bodyY - .02, -.7 + i * .35 + .05));
  g.add(box(.6, .12, .8, saddle, 0, bodyY + (tiger ? .38 : .45), -.05));
  const neck = piv(g, 0, bodyY + .2, len / 2 - .1); neck.rotation.x = tiger ? -.2 : -.7;
  neck.add(box(.45, tiger ? .5 : 1, .45, hide, 0, tiger ? .2 : .45, .1));
  const head = piv(neck, 0, tiger ? .45 : .95, .25);
  head.add(box(tiger ? .6 : .38, tiger ? .5 : .42, tiger ? .55 : .85, hide, 0, 0, tiger ? .15 : .3), box(tiger ? .4 : .3, .2, .3, light, 0, -.1, tiger ? .45 : .7));
  for (const sx of [-1, 1]) { head.add(box(.1, .18, .08, tiger ? hide : dark, sx * .16, .3, tiger ? 0 : -.05)); head.add(box(.06, .07, .02, std(0x111111), sx * (tiger ? .2 : .2), .08, tiger ? .43 : .35)); }
  if (!tiger) { const mane = box(.12, .9, .25, dark, 0, .55, -.15); neck.add(mane); }
  const legs = [];
  for (const [x, z] of [[-.3, len / 2 - .25], [.3, len / 2 - .25], [-.3, -len / 2 + .25], [.3, -len / 2 + .25]]) {
    const l = piv(g, x, bodyY - .25, z), h = bodyY - .25;
    l.add(box(.2, h * .55, .22, hide, 0, -h * .27, 0)); const kn = piv(l, 0, -h * .55, 0); kn.add(box(.17, h * .45, .18, tiger ? hide : dark, 0, -h * .22, 0), box(.22, .1, .26, dark, 0, -h * .45, .03)); l.kn = kn; legs.push(l);
  }
  const tail = piv(g, 0, bodyY + .2, -len / 2); tail.add(box(.12, .12, tiger ? 1.1 : .8, tiger ? hide : dark, 0, 0, tiger ? -.55 : -.4)); tail.rotation.x = tiger ? -.3 : .7;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const spec = MOUNT_SPEC[kind];
  return {
    kind, mesh: g, speed: spec.speed, seat: spec.seat,
    anim(ph, sr, dt) {
      const a = Math.min(1, sr * 1.2);
      legs.forEach((l, i) => { const p = ph * 2 + (i < 2 ? 0 : Math.PI * .6) + (i % 2) * .5; l.rotation.x = Math.sin(p) * .7 * a; l.kn.rotation.x = Math.max(0, Math.sin(p - 1)) * .9 * a; });
      head.rotation.x = Math.sin(ph * 2) * .1 * a; tail.rotation.y = Math.sin(ph * 1.3) * .3;
    }
  };
}

// ---------- Bot ----------
export class Boat {
  constructor(scene, at, heading) {
    const g = this.root = new THREE.Group(); scene.add(g); this.inner = piv(g, 0, 0, 0);
    const hullG = new THREE.BoxGeometry(2.4, 1, 6, 4, 2, 8), hp = hullG.attributes.position;
    for (let i = 0; i < hp.count; i++) { let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const t = (z / 3); if (t > 0) x *= 1 - t * t * .92; else x *= 1 - t * t * .25; if (y < 0) x *= .62; if (t > .6 && y > 0) y += (t - .6) * .9; hp.setXYZ(i, x, y, z); }
    hullG.computeVertexNormals();
    const wood = std(0x9a6438), dark = std(0x5c3a22), cream = std(0xf3ead8, { side: THREE.DoubleSide }), red = std(0xc0392b, { side: THREE.DoubleSide });
    const hull = new THREE.Mesh(hullG, wood); hull.position.y = .25; hull.castShadow = true; this.inner.add(hull);
    this.inner.add(box(2.2, .12, 5, dark, 0, .72, -.2), box(2.5, .14, .2, std(0xe0b100), 0, .78, -2.95));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 5.5, 8), dark); mast.position.set(0, 3.4, .6); mast.castShadow = true; this.inner.add(mast);
    const sailG = new THREE.PlaneGeometry(2.8, 3.4, 6, 6); const sp = sailG.attributes.position; for (let i = 0; i < sp.count; i++) { const x = sp.getX(i); sp.setZ(i, (1 - (x / 1.4) ** 2) * .45); } sailG.computeVertexNormals();
    this.sail = new THREE.Mesh(sailG, cream); this.sail.position.set(0, 3.7, .45); this.sail.rotation.y = Math.PI / 2; this.sail.castShadow = true; this.inner.add(this.sail);
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.82, .5), red); stripe.position.set(0, 3.0, .43); stripe.rotation.y = Math.PI / 2; this.inner.add(stripe); this.stripe = stripe;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(.8, .45), red); flag.position.set(0, 6.3, .2); flag.rotation.y = Math.PI / 2; this.inner.add(flag); this.flag = flag;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.25, .3, .25), std(0xffe2a0, { emissive: 0xffa64a, emissiveIntensity: 1.6 })); lamp.position.set(0, 1.25, 2.6); this.inner.add(lamp);
    this.pos = g.position; this.pos.copy(at); this.heading = heading; this.speed = 0; this.roll = 0; this.t = 0; this.seat = new THREE.Vector3();
  }
  update(dt, mv, driving, fx) {
    this.t += dt;
    const mag = Math.min(1, Math.hypot(mv.x, mv.z));
    if (driving && mag > .1) { this.heading = lerpAng(this.heading, Math.atan2(mv.x, mv.z), 1 - Math.exp(-1.6 * dt)); this.speed = damp(this.speed, 17 * mag, 1.2, dt); }
    else this.speed = damp(this.speed, 0, driving ? 1 : 2, dt);
    const fx2 = Math.sin(this.heading), fz2 = Math.cos(this.heading);
    let nx = this.pos.x + fx2 * this.speed * dt, nz = this.pos.z + fz2 * this.speed * dt;
    const bow = terrainH(nx + fx2 * 3.2, nz + fz2 * 3.2), mid = terrainH(nx, nz);
    if (bow > -1.05 || mid > -1.2) { nx = this.pos.x; nz = this.pos.z; this.speed *= -.25; }
    this.pos.x = nx; this.pos.z = nz;
    const turn = driving && mag > .1 ? wrap(Math.atan2(mv.x, mv.z) - this.heading) : 0;
    this.roll = damp(this.roll, Math.max(-.25, Math.min(.25, -turn * .25 * Math.min(1, this.speed / 8))) + Math.sin(this.t * 1.3) * .04, 3, dt);
    this.pos.y = WATER - .05 + Math.sin(this.t * 1.7) * .12;
    this.root.rotation.set(0, this.heading, 0); this.inner.rotation.set(Math.sin(this.t * 1.1) * .03 - this.speed * .004, 0, this.roll);
    this.sail.scale.z = .6 + Math.min(1, this.speed / 10) * .8; this.flag.rotation.y = Math.PI / 2 + Math.sin(this.t * 6) * .25;
    this.root.updateMatrixWorld(true); this.seat.set(0, .78, -2.1).applyMatrix4(this.inner.matrixWorld);
    if (this.speed > 3 && Math.random() < dt * 30) { const w = this.pos.clone(); w.x -= fx2 * 3 + (Math.random() - .5) * 2; w.z -= fz2 * 3; w.y = WATER + .1; fx.burst(w, 0xffffff, 1, 1.2, 1.2, .7, 1.1, 6, 1.2); }
  }
}

// ---------- Rusa (lari bila didekati) ----------
export class Deer {
  constructor(scene, at, r) {
    const g = this.root = new THREE.Group(); g.position.copy(at); scene.add(g); this.home = at.clone(); this.r = r;
    const fur = std(0xa0683a), lightM = std(0xf0e0c8), dark = std(0x3b2414);
    g.add(box(.5, .55, 1.2, fur, 0, 1.0, 0), box(.36, .3, .3, lightM, 0, .9, -.62));
    this.neck = piv(g, 0, 1.2, .5); this.neck.add(box(.22, .65, .22, fur, 0, .3, 0)); const head = piv(this.neck, 0, .65, .1); head.add(box(.22, .25, .45, fur, 0, 0, .15), box(.04, .04, .02, std(0x111111), -.08, .06, .3), box(.04, .04, .02, std(0x111111), .08, .06, .3));
    if (r() < .5) for (const sx of [-1, 1]) { const a = box(.04, .5, .04, dark, sx * .12, .35, 0); a.rotation.z = sx * .4; head.add(a); const t = box(.04, .25, .04, dark, sx * .2, .5, .05); t.rotation.x = .5; head.add(t); }
    this.legs = [[-.18, .4], [.18, .4], [-.18, -.42], [.18, -.42]].map(([x, z]) => { const l = piv(g, x, .78, z); l.add(box(.1, .78, .1, fur, 0, -.39, 0)); return l; });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.face = r() * 6; this.t = r() * 9; this.goal = null; this.flee = 0; this.graze = 0;
  }
  update(dt, pl, rnd) {
    const p = this.root.position, d = Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z);
    if (d > 140) return;
    this.t += dt; let sp = 0;
    if (d < 9 && !pl.boat) { this.flee = 2.5; }
    if (this.flee > 0) { this.flee -= dt; const a = Math.atan2(p.x - pl.pos.x, p.z - pl.pos.z); this.face = lerpAng(this.face, a, 1 - Math.exp(-6 * dt)); sp = 9; this.graze = 0; }
    else if (this.goal) { const a = Math.atan2(this.goal.x - p.x, this.goal.z - p.z); this.face = lerpAng(this.face, a, 1 - Math.exp(-3 * dt)); sp = 1.6; if (Math.hypot(this.goal.x - p.x, this.goal.z - p.z) < 1) { this.goal = null; this.graze = 3 + rnd() * 4; } }
    else { this.graze -= dt; if (this.graze <= 0) { const a = rnd() * 6.28, rr = rnd() * 18; this.goal = { x: this.home.x + Math.sin(a) * rr, z: this.home.z + Math.cos(a) * rr }; } }
    let nx = p.x + Math.sin(this.face) * sp * dt, nz = p.z + Math.cos(this.face) * sp * dt;
    if (ground(nx, nz) < .5 || inVillage(nx, nz, 2)) { nx = p.x; nz = p.z; this.goal = null; this.face += Math.PI * .5; }
    p.x = nx; p.z = nz; p.y = damp(p.y, ground(nx, nz), 10, dt); this.root.rotation.y = this.face;
    const ph = this.t * (sp > 5 ? 12 : 6), a = Math.min(1, sp / 3);
    this.legs.forEach((l, i) => l.rotation.x = Math.sin(ph + (i % 2 ? Math.PI : 0) + (i > 1 ? .8 : 0)) * .6 * a);
    this.neck.rotation.x = damp(this.neck.rotation.x, sp < .5 && this.graze > 0 ? 1.4 : -.1, 4, dt);
    this.root.position.y += sp > 5 ? Math.abs(Math.sin(ph)) * .25 : 0;
  }
}

// ---------- Burung berkawan ----------
export class Birds {
  constructor(scene, center, n, r) {
    this.g = new THREE.Group(); scene.add(this.g); this.center = center; this.b = [];
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .25, 0, 0, -.2, .9, .05, -.1], 3)); wg.computeVertexNormals();
    const m = std(0x2b2b33, { side: THREE.DoubleSide });
    for (let i = 0; i < n; i++) {
      const bd = new THREE.Group(); const body = box(.16, .12, .55, m); bd.add(body);
      const w1 = new THREE.Mesh(wg, m), w2 = new THREE.Mesh(wg, m); w2.scale.x = -1; bd.add(w1, w2);
      this.g.add(bd); this.b.push({ o: bd, w1, w2, ph: r() * 6, off: new THREE.Vector3((r() - .5) * 14, (r() - .5) * 4, (r() - .5) * 14) });
    }
    this.t = 0; this.rad = 55 + r() * 25; this.h = 38 + r() * 12; this.sp = .12 + r() * .06;
  }
  update(dt, near) {
    this.g.visible = near; if (!near) return;
    this.t += dt; const a = this.t * this.sp;
    for (const b of this.b) {
      const x = this.center.x + Math.sin(a) * this.rad + b.off.x, z = this.center.z + Math.cos(a) * this.rad + b.off.z;
      b.o.position.set(x, this.h + b.off.y + Math.sin(this.t + b.ph) * 1.5, z); b.o.rotation.y = a + Math.PI / 2;
      const f = Math.sin(this.t * 9 + b.ph) * .7; b.w1.rotation.z = f; b.w2.rotation.z = -f;
    }
  }
}

// ---------- Penduduk kampung berjalan ----------
export class Walker {
  constructor(scene, pts, colors) {
    const g = this.root = new THREE.Group(); scene.add(g); this.pts = pts; this.i = 0; this.wait = 0;
    const skin = std(colors.skin), shirt = std(colors.shirt), pants = std(colors.pants);
    g.add(box(.48, .6, .32, pants, 0, .55, 0), box(.52, .6, .34, shirt, 0, 1.15, 0));
    const h = new THREE.Mesh(new THREE.SphereGeometry(.24, 12, 10), skin); h.position.y = 1.7; h.castShadow = true; g.add(h);
    if (colors.hat) { const hat = new THREE.Mesh(new THREE.ConeGeometry(.45, .25, 10), std(colors.hat)); hat.position.y = 1.95; g.add(hat); }
    if (colors.basket) g.add(box(.4, .3, .3, std(0xb08850), .4, .85, .1));
    this.legs = [-.12, .12].map(x => { const l = piv(g, x, .3, 0); l.add(box(.15, .3, .16, pants, 0, -.15, 0)); return l; });
    g.position.copy(pts[0]); this.face = 0; this.t = Math.random() * 5;
  }
  update(dt) {
    this.t += dt; const p = this.root.position, tgt = this.pts[this.i];
    if (this.wait > 0) { this.wait -= dt; this.legs.forEach(l => l.rotation.x = damp(l.rotation.x, 0, 8, dt)); return; }
    const dx = tgt.x - p.x, dz = tgt.z - p.z, d = Math.hypot(dx, dz);
    if (d < .4) { this.i = (this.i + 1) % this.pts.length; this.wait = 2 + Math.random() * 4; return; }
    this.face = lerpAng(this.face, Math.atan2(dx, dz), 1 - Math.exp(-5 * dt));
    p.x += Math.sin(this.face) * 1.4 * dt; p.z += Math.cos(this.face) * 1.4 * dt; p.y = ground(p.x, p.z);
    this.root.rotation.y = this.face; this.legs.forEach((l, i) => l.rotation.x = Math.sin(this.t * 7 + i * Math.PI) * .5);
  }
}

// ---------- Barang koleksi (misi sampingan) ----------
const COLL = { petal: [0xff8fc8, 0xff5fa8], lava: [0xff7a2f, 0xff4400], egg: [0xf6f1e4, 0x000000] };
export class Collectible {
  constructor(scene, at, kind) {
    this.kind = kind; this.taken = false; const [c, e] = COLL[kind];
    const g = this.root = new THREE.Group(); g.position.copy(at); scene.add(g);
    const geo = kind === 'egg' ? new THREE.SphereGeometry(.25, 10, 8) : kind === 'lava' ? new THREE.DodecahedronGeometry(.3, 0) : new THREE.OctahedronGeometry(.25, 0);
    this.m = new THREE.Mesh(geo, std(c, { emissive: e, emissiveIntensity: kind === 'egg' ? 0 : 2 })); if (kind === 'egg') this.m.scale.y = 1.3; this.m.position.y = .5; g.add(this.m);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: kind === 'lava' ? GLOW.warm : GLOW.white, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .7 })); gl.scale.set(1.8, 1.8, 1); gl.position.y = .5; g.add(gl);
    this.t = Math.random() * 6; g.visible = false;
  }
  update(dt) { this.t += dt; this.m.rotation.y += dt * 2; this.m.position.y = .5 + Math.sin(this.t * 2) * .12; }
}

// ---------- Hujan (garis jatuh) ----------
export function makeRain(scene) {
  const n = 1400, pos = new Float32Array(n * 3), r = rng(77);
  for (let i = 0; i < n; i++) pos.set([(r() - .5) * 60, r() * 30, (r() - .5) * 60], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `uniform float uTime, uPR; uniform vec3 uCenter; void main(){ vec3 p = position; p.y = mod(p.y - uTime * 24.0, 30.0) - 6.0 + uCenter.y; p.x += p.y * .08;
      p.xz = mod(p.xz - uCenter.xz + 30.0, 60.0) - 30.0 + uCenter.xz; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 9.0 * uPR * (30.0 / max(1.0, -mv.z)); }`,
    fragmentShader: `uniform float uAmt; void main(){ vec2 c = gl_PointCoord - .5; if (abs(c.x) > .06) discard; gl_FragColor = vec4(.75, .82, .95, (1.0 - abs(c.y) * 2.0) * .55 * uAmt); }`
  }));
  pts.frustumCulled = false; scene.add(pts); return pts;
}

// ---------- Rama-rama (siang) ----------
export function makeButterflies(scene) {
  const n = 40, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), seed = new Float32Array(n), r = rng(88), cs = [0xffd23f, 0xff8fc8, 0x8ecbff, 0xffffff, 0xff9a4a], c = new THREE.Color();
  for (let i = 0; i < n; i++) { pos.set([(r() - .5) * 50, .6 + r() * 2.5, (r() - .5) * 50], i * 3); c.set(cs[i % 5]); col.set([c.r, c.g, c.b], i * 3); seed[i] = r() * 50; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 1 }, uPR: { value: 1 } },
    vertexShader: `attribute vec3 color; attribute float seed; uniform float uTime, uPR; uniform vec3 uCenter; varying vec3 vC; varying float vF;
      void main(){ vec3 p = position; p.x += sin(uTime * .5 + seed) * 3.0; p.z += cos(uTime * .4 + seed * 1.7) * 3.0; p.y += sin(uTime * 2.0 + seed) * .4;
        p.xz = mod(p.xz - uCenter.xz + 25.0, 50.0) - 25.0 + uCenter.xz; p.y += uCenter.y; vC = color; vF = abs(sin(uTime * 14.0 + seed * 3.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 7.0 * uPR * (30.0 / max(1.0, -mv.z)); }`,
    fragmentShader: `uniform float uAmt; varying vec3 vC; varying float vF; void main(){ vec2 c = gl_PointCoord - .5; c.x /= max(.15, vF); if (abs(c.x) > .5 || abs(c.y) > .35) discard; float wing = step(.08, abs(c.x)); gl_FragColor = vec4(mix(vec3(.1), vC, wing), uAmt); }`
  }));
  pts.frustumCulled = false; scene.add(pts); return pts;
}
