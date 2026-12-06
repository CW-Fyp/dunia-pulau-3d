// Pulau tambahan (Pasir Emas, Sakura, Gunung Berapi), jeti, lokasi boss/koleksi, peta dunia & tekstur dasar laut.
import * as THREE from 'three';
import { fbm, rng, registerHF, registerPlat, ground, terrainH, slope, colorAt, patchMat, GLOW, VILLAGE, CAVE, SNOW, snowK, inVillage, inCave, SEA } from './world.js';

const ss = (t) => t * t * (3 - 2 * t);
const flat = (h, d, R, y) => { if (d >= R) return h; const k = ss(Math.min(1, (1 - d / R) * 2.2)); return h + (y - h) * k; };
const C = (h) => new THREE.Color(h);

// ---------- Gabung geometri (dengan warna bucu) untuk kurangkan draw call ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
export function merge(parts) {
  const gs = parts.map(([g, m, c]) => { const x = (g.index ? g.toNonIndexed() : g.clone()); if (m) x.applyMatrix4(m); return [x, c]; });
  const n = gs.reduce((a, [g]) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0; const cc = new THREE.Color();
  for (const [g, c] of gs) { pos.set(g.attributes.position.array, o * 3); cc.set(c ?? 0xffffff); for (let i = 0; i < g.attributes.position.count; i++) col.set([cc.r, cc.g, cc.b], (o + i) * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.computeVertexNormals();
  return out;
}

export const ISLANDS = [
  { id: 'utama', name: 'Pulau Kristal', sub: 'Pulau asal — kampung, gua & gunung salji', x: 0, z: 0, r: 175 },
  { id: 'pasir', name: 'Pulau Pasir Emas', sub: 'Gurun & piramid purba — awas Kala Pasir', x: 480, z: 120, r: 115, music: 'desert' },
  { id: 'sakura', name: 'Pulau Sakura', sub: 'Kuil misteri berkabus — Hantu Kabut', x: -440, z: -250, r: 105, music: 'sakura' },
  { id: 'berapi', name: 'Pulau Gunung Berapi', sub: 'Lahar membara — Golem Magma', x: 60, z: -520, r: 125, music: 'volcano' }
];
export const islandAt = (x, z, pad = 30) => { for (const I of ISLANDS) if (Math.hypot(x - I.x, z - I.z) < I.r + pad) return I; return null; };

function maskOf(d) { let m = Math.max(0, 1 - d); return ss(m); }
const HEIGHT = {
  pasir(lx, lz, r) {
    const dd = Math.hypot(lx, lz), m = maskOf(dd / r), n = fbm(lx * .018 + 200, lz * .018 + 40), dune = (Math.sin(lx * .06 + n * 6) * .5 + .5) * 3.5;
    return flat((n * 9 + dune) * m + m * 9 - 6, dd, 26, 8);
  },
  sakura(lx, lz, r) {
    const dd = Math.hypot(lx, lz), m = maskOf(dd / r), n = fbm(lx * .02 + 500, lz * .02), hill = Math.exp(-(dd * dd) / (2 * 35 * 35)) * 14;
    return flat((n * 10 + hill) * m + m * 6 - 6, dd, 17, 17);
  },
  berapi(lx, lz, r) {
    const dd = Math.hypot(lx, lz), d = dd / r, m = maskOf(d), cone = Math.max(0, 1 - d / .85);
    let h = m * 7 - 6 + Math.pow(cone, 1.5) * 40 + fbm(lx * .03 + 90, lz * .03 + 9, 4) * 5 * m;
    if (d < .17) h -= Math.pow(1 - d / .17, .7) * 22;
    return h;
  }
};
const COL = {
  pasir: { wet: C(0xc9a86a), sand: C(0xeccb7a), dune: C(0xd9a95b), rock: C(0xc0763a), plaza: C(0xcdb48a) },
  sakura: { wet: C(0xcfc3a0), sand: C(0xf1e3c2), g1: C(0x86c46c), g2: C(0x5aa457), pink: C(0xf3b3c8), rock: C(0x8c8590), plaza: C(0xbdb2a8) },
  berapi: { wet: C(0x2c2829), sand: C(0x3a3433), rock: C(0x2e2a2c), ash: C(0x6c6461), red: C(0x6b2e1d), moss: C(0x4c5a35) }
};
function islandColor(I, h, sl, lx, lz, out) {
  const v = fbm((I.x + lx) * .05, (I.z + lz) * .05, 3), dd = Math.hypot(lx, lz), K = COL[I.id];
  if (I.id === 'pasir') {
    if (h < .4) out.copy(K.wet); else out.copy(K.sand).lerp(K.dune, v);
    if (sl > .9 && h > 1) out.lerp(K.rock, .7);
    if (dd < 22) out.lerp(K.plaza, .8);
  } else if (I.id === 'sakura') {
    if (h < .4) out.copy(K.wet); else if (h < 1.8) out.copy(K.sand); else out.copy(K.g1).lerp(K.g2, v).lerp(K.pink, Math.max(0, fbm(lx * .04 + 7, lz * .04, 3) - .55) * 2.2);
    if (sl > 1 && h > 2) out.lerp(K.rock, .6);
    if (dd < 14) out.lerp(K.plaza, .85);
  } else {
    if (h < .4) out.copy(K.wet); else if (h < 2) out.copy(K.sand); else out.copy(K.rock).lerp(K.ash, v * .8);
    if (h > 2 && h < 9 && v > .55) out.lerp(K.moss, .4);
    const d = dd / I.r; if (d < .3) out.lerp(K.red, (1 - d / .3) * .8);
  }
  if (h < -.6) out.lerp(C(0x5d7a6e), .5);
  out.offsetHSL(0, 0, (v - .5) * .05);
  return out;
}

// ---------- Rupa bumi pulau ----------
function buildTerrain(scene, I) {
  const R = I.r + 25, cs = 3.2, n = Math.ceil(R * 2 / cs), size = n * cs, x0 = I.x - size / 2, z0 = I.z - size / 2;
  const A = new Float32Array((n + 1) * (n + 1));
  let g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const lx = p.getX(i), lz = p.getZ(i), h = HEIGHT[I.id](lx, lz, I.r); p.setY(i, h); A[i] = h; }
  registerHF({ x0, z0, x1: x0 + size, z1: z0 + size, cs, n, H: A });
  g = g.toNonIndexed();
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); d.fromBufferAttribute(pos, i + 2);
    const nrm = e1.copy(b).sub(a).cross(e2.copy(d).sub(a)).normalize();
    islandColor(I, (a.y + b.y + d.y) / 3, Math.sqrt(1 - nrm.y * nrm.y) / Math.max(.2, Math.abs(nrm.y)), (a.x + b.x + d.x) / 3, (a.z + b.z + d.z) / 3, c);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 }));
  m.position.set(I.x, 0, I.z); m.receiveShadow = true; scene.add(m);
}

function landPts(I, r, count, ok, minD = 0) {
  const out = [];
  for (let i = 0; i < count * 60 && out.length < count; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * I.r, x = I.x + Math.sin(a) * d, z = I.z + Math.cos(a) * d, h = ground(x, z);
    if (!ok(x, z, h, d)) continue; if (minD && out.some(o => Math.hypot(o.x - x, o.z - z) < minD)) continue;
    out.push({ x, z, h });
  }
  return out;
}
function instanced(scene, geo, mat, pts, place, shadow = true) {
  const im = new THREE.InstancedMesh(geo, mat, pts.length), c = new THREE.Color();
  pts.forEach((p, i) => { const [m, col] = place(p, i); im.setMatrixAt(i, m); im.setColorAt(i, c.set(col ?? 0xffffff)); });
  im.castShadow = shadow; im.receiveShadow = true; scene.add(im); return im;
}

// ---------- Jeti (pelantar boleh dipijak) ----------
function buildJetty(scene, from, dir) {
  // cari pantai dari daratan ke arah laut
  let t = 0, x = from.x, z = from.z;
  while (t < 260 && ground(x, z) > .3) { t += 1; x = from.x + dir.x * t; z = from.z + dir.z * t; }
  const a = Math.atan2(dir.x, dir.z), L = 20, sx = x - dir.x * 4, sz = z - dir.z * 4;
  const cx = sx + dir.x * L / 2, cz = sz + dir.z * L / 2, y = .95;
  registerPlat({ x: cx, z: cz, a, hl: L / 2 + .3, hw: 1.7, y });
  const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = a; scene.add(g);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: .9, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 1, flatShading: true });
  for (let i = 0; i < 22; i++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(3.2, .16, .82), wood); pl.position.set((Math.random() - .5) * .08, y - .08, -L / 2 + .45 + i * .9); pl.castShadow = pl.receiveShadow = true; g.add(pl); }
  for (let i = 0; i <= 5; i++) for (const s of [-1.45, 1.45]) { const po = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, 4, 6), dark); po.position.set(s, y - 1.6, -L / 2 + i * L / 5); po.castShadow = true; g.add(po); const top = po.clone(); top.scale.y = .3; top.position.y = y + .45; g.add(top); }
  for (const s of [-1.45, 1.45]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, L), dark); rail.position.set(s, y + .75, 0); g.add(rail); }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.3, .4, .3), new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffa64a, emissiveIntensity: 1.5 })); lamp.position.set(1.45, y + 1.4, L / 2 - .2); g.add(lamp);
  const end = new THREE.Vector3(cx + dir.x * (L / 2 - 1), y, cz + dir.z * (L / 2 - 1));
  return { x: cx, z: cz, a, start: new THREE.Vector3(sx, ground(sx, sz), sz), end, dock: new THREE.Vector3(end.x + dir.x * 3.2 + dir.z * 2.6, 0, end.z + dir.z * 3.2 - dir.x * 2.6), dir: dir.clone() };
}

// ---------- Hiasan setiap pulau ----------
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, ...o });
function decorPasir(scene, I, info, world, r) {
  const add = world.addObs;
  // pokok kelapa
  const trunk = new THREE.CylinderGeometry(.18, .28, 5.5, 6, 6); trunk.translate(0, 2.75, 0);
  const tp = trunk.attributes.position; for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); tp.setX(i, tp.getX(i) + (y / 5.5) ** 2 * 1.2); }
  const parts = [[trunk, null, 0x8b6a45]];
  for (let k = 0; k < 7; k++) { const leaf = new THREE.ConeGeometry(.45, 3.2, 4); leaf.translate(0, 1.6, 0); parts.push([leaf, M4(1.2, 5.4, 0, 0, k / 7 * 6.283, 1.25, 1, 1, .25), k % 2 ? 0x4f9a3c : 0x3f8a32]); }
  parts.push([new THREE.SphereGeometry(.22, 6, 4), M4(1.1, 5.2, .2), 0x6b4a2f], [new THREE.SphereGeometry(.22, 6, 4), M4(1.3, 5.2, -.2), 0x6b4a2f]);
  const palmMat = std(0xffffff, { vertexColors: true }); patchMat(palmMat, [.03, 1.2], true);
  const palms = landPts(I, r, 45, (x, z, h, d) => h > .8 && h < 5 && d > 26, 6);
  instanced(scene, merge(parts), palmMat, palms, (p, i) => { add(p.x, p.z, .45, { tree: true, fr: 2.5, fy: p.h + 4, ft: p.h + 7 }); return [M4(p.x, p.h - .2, p.z, 0, r() * 6.28, 0, .8 + r() * .5)]; });
  // kaktus
  const cb = new THREE.CylinderGeometry(.35, .4, 3, 8); cb.translate(0, 1.5, 0);
  const arm = new THREE.CylinderGeometry(.22, .22, 1.2, 6); arm.translate(0, .6, 0);
  const cact = merge([[cb, null, 0x3f8a4a], [arm, M4(.5, 1.4, 0, 0, 0, -.2), 0x47995a], [arm, M4(.55, 1.4, 0, 0, 0, -1.57, 1, .5, 1), 0x47995a], [arm, M4(-.5, 1.8, 0, 0, 0, .2), 0x47995a], [arm, M4(-.55, 1.8, 0, 0, 0, 1.57, 1, .45, 1), 0x47995a]]);
  instanced(scene, cact, std(0xffffff, { vertexColors: true }), landPts(I, r, 26, (x, z, h, d) => h > 3 && d > 28 && slope(x, z) < .8, 8), (p) => { add(p.x, p.z, .5); return [M4(p.x, p.h - .1, p.z, 0, r() * 6.28, 0, .8 + r() * .6)]; });
  // batu pasir
  instanced(scene, new THREE.DodecahedronGeometry(1, 0), std(0xffffff), landPts(I, r, 30, (x, z, h, d) => h > 1 && d > 26, 5), (p) => { const s = .6 + r() * 2; if (s > 1) add(p.x, p.z, s); return [M4(p.x, p.h + s * .1, p.z, r() * 3, r() * 3, r() * 3, s * 1.3, s * .7, s), C(0xc98a4b).offsetHSL(0, 0, (r() - .5) * .1)]; });
  // piramid bertingkat + tiang runtuh
  const sand = std(0xd8b46a), sand2 = std(0xc49a52), gold = std(0xffcf3a, { metalness: .7, roughness: .3, emissive: 0x553300 });
  const py = new THREE.Group(); py.position.set(I.x, 8, I.z); scene.add(py);
  for (let k = 0; k < 6; k++) { const s = 18 - k * 3, b = new THREE.Mesh(new THREE.BoxGeometry(s, 2.2, s), k % 2 ? sand2 : sand); b.position.y = 1.1 + k * 2.2; b.castShadow = b.receiveShadow = true; py.add(b); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 4), gold); cap.position.y = 6 * 2.2 + 1.3; cap.rotation.y = Math.PI / 4; py.add(cap);
  const door = new THREE.Mesh(new THREE.BoxGeometry(3, 3.6, .3), std(0x2a1d12)); door.position.set(0, 1.8, 9.05); py.add(door);
  py.rotation.y = Math.atan2(info.dirJ.x, info.dirJ.z);
  add(I.x, I.z, 10.5);
  for (let k = 0; k < 8; k++) {
    const a = py.rotation.y + (k - 3.5) * .28, d = 22, x = I.x + Math.sin(a) * d, z = I.z + Math.cos(a) * d, hgt = 2 + r() * 4;
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(.6, .7, hgt, 8), sand); pil.position.set(x, ground(x, z) + hgt / 2, z); pil.rotation.z = (r() - .5) * .15; pil.castShadow = true; scene.add(pil); add(x, z, .8);
  }
  for (const s of [-1, 1]) { const a = py.rotation.y + s * .55, x = I.x + Math.sin(a) * 15, z = I.z + Math.cos(a) * 15; const ob = new THREE.Mesh(new THREE.CylinderGeometry(.35, .8, 9, 4), sand2); ob.position.set(x, ground(x, z) + 4.5, z); ob.castShadow = true; scene.add(ob); add(x, z, .9); }
}
function decorSakura(scene, I, info, world, r) {
  const add = world.addObs;
  const tr = new THREE.CylinderGeometry(.22, .38, 3, 6); tr.translate(0, 1.5, 0);
  const br = new THREE.CylinderGeometry(.1, .16, 1.8, 5); br.translate(0, .9, 0);
  const can = new THREE.IcosahedronGeometry(1.5, 0);
  const tree = merge([[tr, null, 0x4a2f2a], [br, M4(0, 2.6, 0, 0, 0, .8), 0x4a2f2a], [br, M4(0, 2.6, 0, 0, 0, -.8), 0x4a2f2a],
    [can, M4(0, 4.2, 0, 0, 0, 0, 1.3, .95, 1.3), 0xf6b4cc], [can, M4(1.4, 3.7, .3, 0, 0, 0, 1, .8, 1), 0xf8c6d6], [can, M4(-1.3, 3.8, -.3, 0, 0, 0, 1.05, .8, 1.05), 0xf2a1bd], [can, M4(0, 3.6, 1.3, 0, 0, 0, .9, .7, .9), 0xfad2df]]);
  const mat = std(0xffffff, { vertexColors: true }); patchMat(mat, [.02, 1.1], true);
  instanced(scene, tree, mat, landPts(I, r, 46, (x, z, h, d) => h > 2 && d > 18 && slope(x, z) < .8, 7), (p) => { add(p.x, p.z, .5, { tree: true, fr: 2.6, fy: p.h + 2.4, ft: p.h + 6 }); return [M4(p.x, p.h - .2, p.z, 0, r() * 6.28, 0, .85 + r() * .45), C(0xffffff).offsetHSL(0, (r() - .5) * .1, (r() - .5) * .08)]; });
  const fl = new THREE.IcosahedronGeometry(.14, 0); fl.translate(0, .3, 0); const fm = std(0xffffff, { emissive: 0x220011 }); patchMat(fm, [.12, 2.2], false);
  instanced(scene, fl, fm, landPts(I, r, 160, (x, z, h) => h > 2), (p, i) => [M4(p.x, p.h, p.z), [0xff9ec4, 0xffffff, 0xfff1a8][i % 3]], false);
  // kuil bertingkat (pagoda)
  const red = std(0xc3302b), dark = std(0x2b2330), wall = std(0xf3e9d9), goldM = std(0xffcf3a, { metalness: .7, roughness: .3, emissive: 0x553300 });
  const sh = new THREE.Group(); sh.position.set(I.x, 17, I.z); scene.add(sh); sh.rotation.y = Math.atan2(info.dirJ.x, info.dirJ.z);
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, 1, 9), std(0x9b968c)); base.position.y = .5; sh.add(base);
  for (let k = 0; k < 3; k++) {
    const s = 6.5 - k * 1.6, y = 1 + k * 3.2, body = new THREE.Mesh(new THREE.BoxGeometry(s, 2.4, s), k === 0 ? wall : red); body.position.y = y + 1.2; sh.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(s * .95, 1.4, 4), dark); roof.position.y = y + 3; roof.rotation.y = Math.PI / 4; sh.add(roof);
  }
  const sp = new THREE.Mesh(new THREE.ConeGeometry(.3, 2.2, 6), goldM); sp.position.y = 11.6; sh.add(sp);
  const dr = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, .2), red); dr.position.set(0, 2.1, 3.3); sh.add(dr);
  sh.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  add(I.x, I.z, 5.2);
  // torii sepanjang laluan dari jeti
  for (let k = 0; k < 4; k++) {
    const t = .22 + k * .17, x = I.x + (info.jetty.start.x - I.x) * t, z = I.z + (info.jetty.start.z - I.z) * t, gy = ground(x, z), a = Math.atan2(info.dirJ.x, info.dirJ.z);
    const tg = new THREE.Group(); tg.position.set(x, gy, z); tg.rotation.y = a; scene.add(tg);
    for (const s of [-1.8, 1.8]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.22, .25, 4.4, 8), red); p.position.set(s, 2.2, 0); p.castShadow = true; tg.add(p); add(x + Math.cos(a) * s, z - Math.sin(a) * s, .35); }
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, .35, .45), dark); t1.position.y = 4.5; tg.add(t1);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, .25, .3), red); t2.position.y = 3.7; tg.add(t2);
  }
  // tanglung batu bercahaya
  world.sakuraLamp = std(0xffe2a0, { emissive: 0xffa64a, emissiveIntensity: .3 });
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * 6.283, x = I.x + Math.sin(a) * 11, z = I.z + Math.cos(a) * 11, gy = ground(x, z), g = new THREE.Group(); g.position.set(x, gy, z); scene.add(g);
    const st = std(0xa39e94); const p = new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, 1.2, 6), st); p.position.y = .6; g.add(p);
    const l = new THREE.Mesh(new THREE.BoxGeometry(.6, .5, .6), world.sakuraLamp); l.position.y = 1.45; g.add(l);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(.6, .4, 4), st); rf.position.y = 1.9; rf.rotation.y = Math.PI / 4; g.add(rf); add(x, z, .4);
  }
}
function decorBerapi(scene, I, info, world, r) {
  const add = world.addObs;
  const tr = new THREE.CylinderGeometry(.15, .3, 4, 5); tr.translate(0, 2, 0);
  const b = new THREE.CylinderGeometry(.06, .12, 1.8, 4); b.translate(0, .9, 0);
  const dead = merge([[tr, null, 0x2b2522], [b, M4(0, 2.8, 0, 0, 0, .9), 0x2b2522], [b, M4(0, 3.3, 0, 0, 2, -.8), 0x2b2522], [b, M4(0, 2.2, 0, 0, 4, .7, .8), 0x2b2522]]);
  instanced(scene, dead, std(0xffffff, { vertexColors: true }), landPts(I, r, 30, (x, z, h, d) => h > 1.5 && d < I.r * .8 && d > I.r * .3, 6), (p) => { add(p.x, p.z, .35); return [M4(p.x, p.h - .2, p.z, 0, r() * 6.28, 0, .8 + r() * .5)]; });
  const hex = new THREE.CylinderGeometry(.6, .6, 1, 6); hex.translate(0, .5, 0);
  instanced(scene, hex, std(0xffffff), landPts(I, r, 70, (x, z, h, d) => h > .5 && d > I.r * .35, 2.5), (p) => { const hgt = 1 + r() * 4; if (hgt > 2.5) add(p.x, p.z, .65); return [M4(p.x, p.h - .3, p.z, 0, r(), 0, 1, hgt, 1), C(0x3a3436).offsetHSL(0, 0, r() * .06)]; });
  // tasik lahar dalam kawah + kolam lahar
  const lavaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a1a).multiplyScalar(2.2), toneMapped: false });
  world.lavaMat = lavaMat; world.lava = [];
  const lake = new THREE.Mesh(new THREE.CircleGeometry(I.r * .17 * .95, 32), lavaMat); lake.rotation.x = -Math.PI / 2; lake.position.set(I.x, 22.5, I.z); scene.add(lake);
  world.lava.push({ x: I.x, z: I.z, r: I.r * .16, y: 22.5 });
  const pools = landPts(I, r, 6, (x, z, h, d) => h > 6 && h < 22 && d > I.r * .25 && d < I.r * .6 && slope(x, z) < .6, 18);
  for (const p of pools) {
    const rr = 1.8 + r() * 1.6, m = new THREE.Mesh(new THREE.CircleGeometry(rr, 14), lavaMat); m.rotation.x = -Math.PI / 2; m.position.set(p.x, p.h + .08, p.z); scene.add(m);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.warm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 })); gl.scale.set(rr * 4, rr * 2.2, 1); gl.position.set(p.x, p.h + 1, p.z); scene.add(gl);
    world.lava.push({ x: p.x, z: p.z, r: rr, y: p.h });
  }
  const big = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.warm, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .9, fog: false })); big.scale.set(60, 30, 1); big.position.set(I.x, 30, I.z); scene.add(big);
  // asap gunung
  const n = 160, pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([(r() - .5) * 10, r(), (r() - .5) * 10], i * 3); seed[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const smoke = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uPR; varying float vA; varying float vE;
      void main(){ float t = fract(uTime * .05 + seed); vec3 p = position * (1.0 + t * 5.0); p.y = 24.0 + t * 70.0; p.x += t * t * 30.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = (60.0 + t * 260.0) * uPR * (30.0 / max(1.0, -mv.z)); vA = (1.0 - t) * smoothstep(0.0, .1, t); vE = 1.0 - smoothstep(0.0, .25, t); }`,
    fragmentShader: `varying float vA; varying float vE; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; vec3 c = mix(vec3(.32,.3,.3), vec3(1.0,.45,.15), vE); gl_FragColor = vec4(c, smoothstep(.5, .1, d) * vA * .55); }`
  }));
  smoke.position.set(I.x, 0, I.z); smoke.frustumCulled = false; scene.add(smoke); world.smoke = smoke;
}

// ---------- Binaan utama ----------
export function buildIslands(scene, world) {
  const r = rng(2024), out = { islands: {}, jetties: [], npcs: [], lairs: {}, collect: { petal: [], lava: [], egg: [] } };
  // pulau utama: jeti selatan kampung, Batu Cabaran, lokasi boss gua & salji, telur penyu
  const U = ISLANDS[0];
  const jU = buildJetty(scene, new THREE.Vector3(VILLAGE.x + 6, 0, VILLAGE.z), new THREE.Vector3(0, 0, 1));
  out.jetties.push({ island: 'utama', ...jU }); out.islands.utama = { def: U, jetty: jU };
  let best = null; for (let i = 0; i < 4000; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * SNOW.r * .75, x = SNOW.x + Math.cos(a) * d, z = SNOW.z + Math.sin(a) * d, h = ground(x, z); if (slope(x, z) < .7 && (!best || h > best.h)) best = { x, z, h }; }
  out.lairs.iceking = new THREE.Vector3(best.x, best.h, best.z);
  out.lairs.batqueen = new THREE.Vector3(CAVE.x, CAVE.y, CAVE.z);
  let ar = null; for (let i = 0; i < 6000 && !ar; i++) { const x = 40 + (r() - .5) * 90, z = 60 + (r() - .5) * 90, h = ground(x, z); if (h > 3 && h < 14 && slope(x, z) < .3 && slope(x + 6, z) < .4 && slope(x - 6, z) < .4 && !inVillage(x, z, 20) && snowK(x, z, h) < .1 && !world.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < 9)) ar = new THREE.Vector3(x, h, z); }
  out.arena = ar || new THREE.Vector3(VILLAGE.x + 30, ground(VILLAGE.x + 30, VILLAGE.z - 40), VILLAGE.z - 40);
  out.collect.egg = landPts(U, r, 5, (x, z, h) => h > .7 && h < 1.7 && !inVillage(x, z, 8) && slope(x, z) < .6, 40).map(p => new THREE.Vector3(p.x, p.h, p.z));
  // pulau lain
  for (const I of ISLANDS.slice(1)) {
    buildTerrain(scene, I);
    const dirJ = new THREE.Vector3(-I.x, 0, -I.z).normalize();
    const jetty = buildJetty(scene, new THREE.Vector3(I.x, 0, I.z), dirJ);
    const info = { def: I, jetty, dirJ };
    out.islands[I.id] = info; out.jetties.push({ island: I.id, ...jetty });
    if (I.id === 'pasir') decorPasir(scene, I, info, world, r);
    if (I.id === 'sakura') decorSakura(scene, I, info, world, r);
    if (I.id === 'berapi') decorBerapi(scene, I, info, world, r);
    const side = new THREE.Vector3(dirJ.z, 0, -dirJ.x);
    const npc = jetty.start.clone().addScaledVector(dirJ, -5).addScaledVector(side, 4); npc.y = ground(npc.x, npc.z);
    out.npcs.push({ island: I.id, pos: npc, face: Math.atan2(dirJ.x, dirJ.z) });
    const lairD = I.id === 'pasir' ? 19 : I.id === 'sakura' ? 11 : I.r * .26;
    const L = new THREE.Vector3(I.x + dirJ.x * lairD, 0, I.z + dirJ.z * lairD); L.y = ground(L.x, L.z);
    out.lairs[{ pasir: 'scorpking', sakura: 'ghostqueen', berapi: 'magmaboss' }[I.id]] = L;
    // peti harta pulau (1 emas + 1 biasa)
    const cp = landPts(I, r, 2, (x, z, h, d) => h > 2 && slope(x, z) < .6 && d > 20 && !world.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 1.5), 30);
    cp.forEach((p, i) => world.chestSpots.push({ x: p.x, z: p.z, y: p.h, gold: i === 0, id: world.chestSpots.length }));
  }
  const S = out.islands.sakura.def, B = out.islands.berapi.def;
  out.collect.petal = landPts(S, r, 6, (x, z, h, d) => h > 2 && d > 16 && slope(x, z) < .7, 22).map(p => new THREE.Vector3(p.x, p.h, p.z));
  out.collect.lava = landPts(B, r, 4, (x, z, h, d) => h > 6 && d > B.r * .3 && slope(x, z) < .8, 25).map(p => new THREE.Vector3(p.x, p.h, p.z));
  return out;
}

// ---------- Tekstur dasar laut (untuk buih/air cetek) & peta dunia ----------
export const MAP = { x0: -760, z0: -760, size: 1520, px: 600 };
export function bakeMaps(world) {
  const n = 512, data = new Uint8Array(n * n), x0 = -800, sz = 1600;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = terrainH(x0 + (i + .5) / n * sz, x0 + (j + .5) / n * sz); data[j * n + i] = Math.max(0, Math.min(255, Math.round((h + 10) / 20 * 255))); }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  world.water.material.uniforms.uHeight.value = tex; world.water.material.uniforms.uHR.value.set(x0, x0, sz);
  const P = MAP.px, c = document.createElement('canvas'); c.width = c.height = P; const g = c.getContext('2d'), img = g.createImageData(P, P), cc = new THREE.Color();
  for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
    const x = MAP.x0 + (i + .5) / P * MAP.size, z = MAP.z0 + (j + .5) / P * MAP.size, h = terrainH(x, z), k = (j * P + i) * 4;
    if (h < 0) cc.set(0x1b7fa8).lerp(C(0x0b3d5c), Math.min(1, -h / 7));
    else { const I = islandAt(x, z, 25); if (!I || I.id === 'utama') colorAt(h, 0, x, z, cc); else islandColor(I, h, 0, x - I.x, z - I.z, cc); }
    img.data[k] = cc.r * 255; img.data[k + 1] = cc.g * 255; img.data[k + 2] = cc.b * 255; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  world.worldMap = c;
}
