// Dunia: pulau prosedural, air, langit siang-malam, pokok, batu, rumput, awan, kristal.
import * as THREE from '../vendor/three.module.min.js';

export const SIZE = 440;          // lebar terrain (meter)
export const N = 140;             // grid terrain
export const WATER = 0;           // aras air
export const ISLAND_R = 175;

// ---------- Noise & rawak bertetap ----------
let SEED = 1337;
function hash(x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(SEED, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, o = 5) { let s = 0, a = .5, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, z * f); t += a; f *= 2; a *= .5; } return s / t; }
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function heightAt(x, z) {
  const d = Math.hypot(x, z) / ISLAND_R;
  let m = Math.max(0, 1 - d); m = m * m * (3 - 2 * m);
  const n = fbm(x * 0.011 + 50, z * 0.011 + 50);
  const mtn = Math.exp(-((x - 25) ** 2 + (z + 35) ** 2) / (2 * 38 * 38)) * 30;
  const hill = Math.exp(-((x + 70) ** 2 + (z - 45) ** 2) / (2 * 30 * 30)) * 12;
  return (n * 20 + mtn + hill) * m + m * 7 - 6;
}

// ---------- Terrain ----------
const H = new Float32Array((N + 1) * (N + 1));
const HH = SIZE / 2, CS = SIZE / N;
export function ground(x, z) {
  const gx = (x + HH) / CS, gz = (z + HH) / CS;
  if (gx < 0 || gz < 0 || gx >= N || gz >= N) return -6;
  const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const ha = H[iz * (N + 1) + ix], hb = H[(iz + 1) * (N + 1) + ix], hd = H[iz * (N + 1) + ix + 1], hc = H[(iz + 1) * (N + 1) + ix + 1];
  return fx + fz < 1 ? ha + (hd - ha) * fx + (hb - ha) * fz : hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}
export function slope(x, z) { const e = 1.5; return Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e); }

const C = (h) => new THREE.Color(h);
const COL = { deep: C(0x7d8f74), wet: C(0xc8b47e), sand: C(0xead49a), grass1: C(0x6dbb45), grass2: C(0x3f8f35), forest: C(0x2f7a32), meadow: C(0xa9c95a), rock: C(0x8b8477), rock2: C(0x6d675f), snow: C(0xf3f6f8) };
export function colorAt(h, sl, x, z, out) {
  const v = fbm(x * .05, z * .05, 3) * 1.4 - .2;
  if (h < -0.6) out.copy(COL.deep).lerp(COL.wet, Math.max(0, (h + 6) / 6) * .6);
  else if (h < 0.4) out.copy(COL.wet);
  else if (h < 1.8) out.copy(COL.sand);
  else if (h < 20) out.copy(COL.grass1).lerp(COL.meadow, Math.max(0, fbm(x * .015 + 3, z * .015, 3) - .45) * 2.2).lerp(COL.grass2, v).lerp(COL.forest, Math.min(1, Math.max(0, (h - 9) / 12)));
  else if (h < 31) out.copy(COL.rock).lerp(COL.rock2, v);
  else out.copy(COL.snow);
  if (h > 2 && sl > .85 && h < 31) out.lerp(v > .5 ? COL.rock : COL.rock2, .75);
  out.offsetHSL(0, 0, (v - .5) * .06);
  return out;
}

function buildTerrain() {
  let g = new THREE.PlaneGeometry(SIZE, SIZE, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const h = heightAt(p.getX(i), p.getZ(i)); p.setY(i, h); H[i] = h; }
  g = g.toNonIndexed();
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); d.fromBufferAttribute(pos, i + 2);
    const cx = (a.x + b.x + d.x) / 3, cz = (a.z + b.z + d.z) / 3, ch = (a.y + b.y + d.y) / 3;
    const nrm = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    colorAt(ch, Math.sqrt(1 - nrm.y * nrm.y) / Math.max(.2, Math.abs(nrm.y)), cx, cz, c);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95, metalness: 0 }));
  m.receiveShadow = true;
  return m;
}

// ---------- Air ----------
function buildWater() {
  const g = new THREE.PlaneGeometry(1800, 1800, 160, 160); g.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uDeep: { value: C(0x0a4a6e) }, uShallow: { value: C(0x2fc4c9) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C(0xffffff) }, uDay: { value: 1 }
    }]),
    vertexShader: `uniform float uTime; varying vec3 vW; varying float vH;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix*vec4(position,1.0);
        float h = sin(w.x*.08+uTime*1.2)*.32 + sin(w.z*.11+uTime*.9)*.28 + sin((w.x+w.z)*.045+uTime*.7)*.4;
        w.y += h; vH = h; vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uDeep, uShallow, uSunDir, uSunCol; uniform float uTime, uDay; varying vec3 vW; varying float vH;
      #include <fog_pars_fragment>
      void main(){
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if(n.y<0.0) n=-n;
        float r1 = sin(vW.x*.9+uTime*2.0)*sin(vW.z*.7-uTime*1.6);
        float r2 = sin(vW.x*2.3-uTime*2.6+vW.z*1.7);
        n = normalize(n + vec3(r1*.07+r2*.03, 0.0, r1*.05-r2*.03));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n,V),0.0), 3.0);
        vec3 col = mix(uShallow, uDeep, clamp(.25 + fres*.9, 0.0, 1.0)) * (.25 + .75*uDay);
        vec3 Hh = normalize(uSunDir + V);
        col += uSunCol * pow(max(dot(n,Hh),0.0), 140.0) * 2.2;
        col += vec3(.9) * smoothstep(.55,.95,vH) * .25 * uDay;
        gl_FragColor = vec4(col, .72 + fres*.25);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const m = new THREE.Mesh(g, mat); m.position.y = WATER; m.renderOrder = 2;
  return m;
}

// ---------- Langit ----------
function buildSky() {
  const grp = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: C(0x2f7fd8) }, uHor: { value: C(0xbfe6ff) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C(0xfff2c0) }, uMoon: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop,uHor,uSunDir,uSunCol; uniform float uMoon; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float y = d.y;
        vec3 c = y > 0.0 ? mix(uHor, uTop, pow(y, .5)) : mix(uHor, uHor*.55, min(1.0,-y*4.0));
        float s = max(dot(d, uSunDir), 0.0);
        c += uSunCol * (pow(s, 900.0)*8.0 + pow(s, 12.0)*.35);
        float mo = max(dot(d, -uSunDir), 0.0);
        c += vec3(.85,.9,1.0) * pow(mo, 1500.0) * 3.0 * uMoon;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat); sky.renderOrder = -10; grp.add(sky);
  const r = rng(7), pts = [];
  for (let i = 0; i < 1400; i++) { const th = r() * Math.PI * 2, ph = Math.acos(r() * .95); pts.push(Math.sin(ph) * Math.cos(th) * 900, Math.cos(ph) * 900, Math.sin(ph) * Math.sin(th) * 900); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.renderOrder = -9; grp.add(stars);
  return { grp, mat, stars };
}

// ---------- Objek ----------
function glowTexture(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.35, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const GLOW = { cyan: null };

function scatter(r, count, tries, ok) {
  const out = [];
  for (let i = 0; i < tries && out.length < count; i++) {
    const x = (r() * 2 - 1) * ISLAND_R, z = (r() * 2 - 1) * ISLAND_R, h = ground(x, z);
    if (ok(x, z, h)) out.push({ x, z, h });
  }
  return out;
}

export function buildWorld(scene, opts) {
  const world = { obstacles: [], grid: new Map(), crystals: [], clouds: [] };
  world.terrain = buildTerrain(); scene.add(world.terrain);
  world.water = buildWater(); scene.add(world.water);
  world.sky = buildSky(); scene.add(world.sky.grp);
  GLOW.cyan = glowTexture('120,245,255');

  // titik mula: pantai selatan
  let sz = 165; while (ground(0, sz) < 2.2 && sz > 0) sz -= 1;
  world.start = new THREE.Vector3(0, ground(0, sz - 4), sz - 4);
  const farStart = (x, z, d) => Math.hypot(x - world.start.x, z - world.start.z) > d;

  const r = rng(99), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const addObs = (x, z, rad) => { const o = { x, z, r: rad }; world.obstacles.push(o); const k = ((x / 10) | 0) + ',' + ((z / 10) | 0); (world.grid.get(k) || world.grid.set(k, []).get(k)).push(o); };

  // Pokok
  const trees = scatter(r, 520, 9000, (x, z, h) => h > 2 && h < 22 && slope(x, z) < .7 && fbm(x * .02 + 9, z * .02) > .42 && farStart(x, z, 10));
  const pines = trees.filter((_, i) => i % 3 !== 0), rounds = trees.filter((_, i) => i % 3 === 0);
  const trunkG = new THREE.CylinderGeometry(.22, .35, 2.2, 6); trunkG.translate(0, 1.1, 0);
  const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x6b4a2f, flatShading: true, roughness: 1 }), trees.length);
  const coneG = new THREE.ConeGeometry(1.6, 3, 7); coneG.translate(0, 3.2, 0);
  const coneG2 = new THREE.ConeGeometry(1.15, 2.4, 7); coneG2.translate(0, 4.8, 0);
  const leafMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: .9 });
  const pine1 = new THREE.InstancedMesh(coneG, leafMat, pines.length), pine2 = new THREE.InstancedMesh(coneG2, leafMat, pines.length);
  const ballG = new THREE.IcosahedronGeometry(1.9, 0); ballG.translate(0, 3.4, 0);
  const ball = new THREE.InstancedMesh(ballG, leafMat, rounds.length);
  trees.forEach((t, i) => {
    const sc = .8 + r() * .7; q.setFromAxisAngle(up, r() * 6.28); s.set(sc, sc, sc); p.set(t.x, t.h - .2, t.z);
    m4.compose(p, q, s); trunk.setMatrixAt(i, m4); addObs(t.x, t.z, .5 * sc); t.m = m4.clone(); t.sc = sc;
  });
  pines.forEach((t, i) => { pine1.setMatrixAt(i, t.m); pine2.setMatrixAt(i, t.m); col.setHSL(.3 + r() * .06, .5, .26 + r() * .08); pine1.setColorAt(i, col); pine2.setColorAt(i, col); });
  rounds.forEach((t, i) => { ball.setMatrixAt(i, t.m); col.setHSL(.2 + r() * .12, .55, .38 + r() * .1); ball.setColorAt(i, col); });
  for (const im of [trunk, pine1, pine2, ball]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }

  // Batu
  const rocks = scatter(r, 140, 4000, (x, z, h) => h > .3 && farStart(x, z, 8));
  const rockM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), rocks.length);
  rocks.forEach((t, i) => {
    const sc = .5 + r() * r() * 2.6; q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)); s.set(sc * (1 + r() * .5), sc * .7, sc); p.set(t.x, t.h + sc * .15, t.z);
    m4.compose(p, q, s); rockM.setMatrixAt(i, m4); col.setHSL(.08, .06, .5 + r() * .18); rockM.setColorAt(i, col); if (sc > .8) addObs(t.x, t.z, sc * 1.05);
  });
  rockM.castShadow = rockM.receiveShadow = true; scene.add(rockM);

  // Rumput & bunga
  const gs = scatter(r, opts.grass, opts.grass * 4, (x, z, h) => h > 1.9 && h < 18 && slope(x, z) < .8);
  const grassM = new THREE.InstancedMesh(new THREE.ConeGeometry(.12, .7, 3).translate(0, .3, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), gs.length);
  gs.forEach((t, i) => { const sc = .6 + r() * .9; q.setFromEuler(new THREE.Euler((r() - .5) * .5, r() * 6, (r() - .5) * .5)); s.set(sc, sc, sc); p.set(t.x, t.h, t.z); m4.compose(p, q, s); grassM.setMatrixAt(i, m4); col.setHSL(.24 + r() * .08, .6, .32 + r() * .14); grassM.setColorAt(i, col); });
  scene.add(grassM); world.grass = grassM; world.grassTotal = gs.length;
  const fl = scatter(r, 420, 3000, (x, z, h) => h > 2 && h < 14);
  const flowerM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.16, 0).translate(0, .35, 0), new THREE.MeshStandardMaterial({ roughness: .6, emissive: 0x111111 }), fl.length);
  const fcols = [0xff5d73, 0xffd23f, 0xffffff, 0xff9ff3, 0x8ecbff];
  fl.forEach((t, i) => { p.set(t.x, t.h, t.z); m4.compose(p, q.identity(), s.set(1, 1, 1)); flowerM.setMatrixAt(i, m4); flowerM.setColorAt(i, col.set(fcols[i % 5])); });
  scene.add(flowerM);

  // Awan
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x52606e, flatShading: true, roughness: 1, transparent: true, opacity: .92 });
  const cg = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(cg, cloudMat); const sc = 5 + r() * 6; b.scale.set(sc * 1.4, sc * .7, sc); b.position.set((k - 2) * 7 + r() * 4, r() * 3, r() * 6); g.add(b); }
    g.position.set((r() * 2 - 1) * 320, 70 + r() * 30, (r() * 2 - 1) * 320); g.userData.v = 1.5 + r() * 2;
    scene.add(g); world.clouds.push(g);
  }

  // Kristal
  const spots = [];
  const cr = rng(4242);
  for (let t = 0; t < 20000 && spots.length < 12; t++) {
    const x = (cr() * 2 - 1) * 150, z = (cr() * 2 - 1) * 150, h = ground(x, z);
    if (h < 1.6 || slope(x, z) > .9 || !farStart(x, z, 25)) continue;
    if (spots.some(s2 => Math.hypot(s2.x - x, s2.z - z) < 42)) continue;
    spots.push({ x, z, h });
  }
  const cMat = new THREE.MeshStandardMaterial({ color: 0x5ef2ff, emissive: 0x18c8ff, emissiveIntensity: 1.4, roughness: .15, metalness: .3, flatShading: true });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x7ff6ff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beamG = new THREE.CylinderGeometry(.35, .6, 60, 8, 1, true); beamG.translate(0, 30, 0);
  const crysG = new THREE.OctahedronGeometry(.75, 0); crysG.scale(1, 1.6, 1);
  spots.forEach((sp, i) => {
    const g = new THREE.Group(); g.position.set(sp.x, sp.h, sp.z);
    const c = new THREE.Mesh(crysG, cMat); c.position.y = 1.6; c.castShadow = true; g.add(c);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.cyan, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.set(4.5, 4.5, 1); glow.position.y = 1.6; g.add(glow);
    const beam = new THREE.Mesh(beamG, beamMat); g.add(beam);
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.35 + r() * .2, 0), rockM.material); b.position.set(Math.cos(k * 1.7) * .9, .1, Math.sin(k * 1.7) * .9); g.add(b); }
    scene.add(g); world.crystals.push({ id: i, g, gem: c, x: sp.x, z: sp.z, taken: false });
  });

  // Peta mini (imej statik)
  const mc = document.createElement('canvas'); mc.width = mc.height = 240; const mx = mc.getContext('2d'); const img = mx.createImageData(240, 240); const cc = new THREE.Color();
  for (let j = 0; j < 240; j++) for (let i = 0; i < 240; i++) {
    const x = (i / 240 - .5) * 400, z = (j / 240 - .5) * 400, h = ground(x, z), k = (j * 240 + i) * 4;
    if (h < WATER) cc.set(0x1b7fa8).lerp(new THREE.Color(0x0b3d5c), Math.min(1, -h / 5)); else colorAt(h, 0, x, z, cc);
    img.data[k] = cc.r * 255; img.data[k + 1] = cc.g * 255; img.data[k + 2] = cc.b * 255; img.data[k + 3] = 255;
  }
  mx.putImageData(img, 0, 0); world.mapImg = mc;
  return world;
}

export function nearObstacles(world, x, z) {
  const out = [], cx = (x / 10) | 0, cz = (z / 10) | 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = world.grid.get((cx + i) + ',' + (cz + j)); if (a) out.push(...a); }
  return out;
}

export function landPoint(r, cx, cz, rad, minH = 1.5) {
  for (let i = 0; i < 300; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (ground(x, z) > minH && slope(x, z) < .9) return new THREE.Vector3(x, ground(x, z), z);
  }
  return null;
}

// ---------- Kitaran siang-malam ----------
const PAL = {
  day: { top: C(0x2f7fd8), hor: C(0xbfe6ff) },
  dawn: { top: C(0x35548a), hor: C(0xffa066) },
  night: { top: C(0x060b22), hor: C(0x142446) }
};
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function updateDayNight(world, t, L) {
  const a = t * Math.PI * 2, e = Math.sin(a);
  const sun = new THREE.Vector3(Math.cos(a), e, .35).normalize();
  const kd = ss(-.05, .35, e), kn = ss(.05, -.25, e);
  tmpA.copy(PAL.dawn.top).lerp(PAL.day.top, kd).lerp(PAL.night.top, kn);
  tmpB.copy(PAL.dawn.hor).lerp(PAL.day.hor, kd).lerp(PAL.night.hor, kn);
  const u = world.sky.mat.uniforms;
  u.uTop.value.copy(tmpA); u.uHor.value.copy(tmpB); u.uSunDir.value.copy(sun); u.uMoon.value = kn;
  world.sky.stars.material.opacity = kn;
  L.fog.color.copy(tmpB);
  const sunI = 2.4 * ss(-.04, .25, e), moonI = .5 * kn;
  if (e > -.02) { L.dir.position.copy(sun); L.dir.color.setHSL(.1, .8 * (1 - kd) + .1, .6 + .3 * kd); L.dir.intensity = sunI; }
  else { L.dir.position.copy(sun).negate(); L.dir.color.set(0x9db8ff); L.dir.intensity = moonI; }
  L.hemi.intensity = .35 + .75 * kd + .15 * (1 - kn);
  L.hemi.color.copy(tmpA).lerp(new THREE.Color(0xffffff), .4);
  const wu = world.water.material.uniforms;
  wu.uSunDir.value.copy(L.dir.position).normalize(); wu.uSunCol.value.copy(L.dir.color).multiplyScalar(e > 0 ? 1 : .4); wu.uDay.value = .35 + .65 * (1 - kn);
  wu.fogColor.value.copy(tmpB);
  return { e, night: kn };
}
