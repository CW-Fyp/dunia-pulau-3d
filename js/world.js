// Dunia: pulau prosedural, kampung, air, langit siang-malam, pokok/rumput bergoyang, kunang-kunang, kristal.
import * as THREE from 'three';

export const SIZE = 440, N = 140, WATER = 0, ISLAND_R = 175;
export const SWAY = { value: 0 };           // masa untuk goyangan rumput & pokok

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

function rawHeight(x, z) {
  const d = Math.hypot(x, z) / ISLAND_R;
  let m = Math.max(0, 1 - d); m = m * m * (3 - 2 * m);
  const n = fbm(x * 0.011 + 50, z * 0.011 + 50);
  const mtn = Math.exp(-((x - 25) ** 2 + (z + 35) ** 2) / (2 * 38 * 38)) * 30;
  const hill = Math.exp(-((x + 70) ** 2 + (z - 45) ** 2) / (2 * 30 * 30)) * 12;
  return (n * 20 + mtn + hill) * m + m * 7 - 6;
}
// Kampung: di belakang pantai selatan, tanah diratakan
export const VILLAGE = (() => { let z = 160; while (rawHeight(0, z) < 3 && z > 0) z -= 1; z -= 16; return { x: 0, z, y: Math.max(3.2, rawHeight(0, z)), r: 22 }; })();
// Gua Kelawar (kubah batu di bukit barat laut, pintu menghadap kampung) & Gunung Salji (puncak tengah)
export const CAVE = (() => { const x = -68, z = 45; return { x, z, y: rawHeight(x, z), r: 15, flat: 22, gapA: Math.atan2(VILLAGE.x - x, VILLAGE.z - z), gapW: .62 }; })();
export const SNOW = { x: 18, z: -22, r: 58, h: 17 };
function flatten(h, x, z, c, R) {
  const d = Math.hypot(x - c.x, z - c.z); if (d >= R) return h;
  let k = Math.min(1, (1 - d / R) * 2.2); k = k * k * (3 - 2 * k); return h + (c.y - h) * k;
}
export function heightAt(x, z) { return flatten(flatten(rawHeight(x, z), x, z, VILLAGE, VILLAGE.r), x, z, CAVE, CAVE.flat); }
export const inCave = (x, z, pad = 0) => Math.hypot(x - CAVE.x, z - CAVE.z) < CAVE.r + pad;
export const snowK = (x, z, h) => { const d = Math.hypot(x - SNOW.x, z - SNOW.z); return d > SNOW.r ? 0 : Math.min(1, Math.max(0, (h - SNOW.h) / 5)) * Math.min(1, (SNOW.r - d) / 10); };
// dinding gua: tolak keluar/masuk kecuali di pintu
export function wallPush(x, z, rad) {
  const dx = x - CAVE.x, dz = z - CAVE.z, d = Math.hypot(dx, dz), R = CAVE.r;
  if (Math.abs(d - R) > rad + .8 || d < 1e-3) return null;
  const a = Math.atan2(dx, dz), da = Math.abs(Math.atan2(Math.sin(a - CAVE.gapA), Math.cos(a - CAVE.gapA)));
  if (da < CAVE.gapW / 2 - .05) return null;
  const nd = d < R ? R - rad - .8 : R + rad + .8;
  return [CAVE.x + dx / d * nd, CAVE.z + dz / d * nd];
}
export const inVillage = (x, z, pad = 0) => Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + pad;

// ---------- Terrain ----------
const H = new Float32Array((N + 1) * (N + 1));
const HH = SIZE / 2, CS = SIZE / N;
export const SEA = -8;                       // dasar laut antara pulau
const HFS = [], PLAT = [];                    // pulau tambahan & pelantar (jeti) yang boleh dipijak
export const registerHF = (f) => HFS.push(f);
export const registerPlat = (p) => PLAT.push(p);
function gridH(A, n, gx, gz) {
  const ix = Math.min(n - 1, Math.floor(gx)), iz = Math.min(n - 1, Math.floor(gz)), fx = gx - ix, fz = gz - iz;
  const ha = A[iz * (n + 1) + ix], hb = A[(iz + 1) * (n + 1) + ix], hd = A[iz * (n + 1) + ix + 1], hc = A[(iz + 1) * (n + 1) + ix + 1];
  return fx + fz < 1 ? ha + (hd - ha) * fx + (hb - ha) * fz : hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}
export function terrainH(x, z) {
  const gx = (x + HH) / CS, gz = (z + HH) / CS;
  if (gx >= 0 && gz >= 0 && gx < N && gz < N) return Math.max(SEA, gridH(H, N, gx, gz) - Math.max(0, Math.hypot(x, z) - 205) * .12);
  for (const f of HFS) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) return gridH(f.H, f.n, (x - f.x0) / f.cs, (z - f.z0) / f.cs);
  return SEA;
}
export function ground(x, z) {
  let h = terrainH(x, z);
  for (const p of PLAT) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * Math.sin(p.a) + dz * Math.cos(p.a)) < p.hl && Math.abs(dx * Math.cos(p.a) - dz * Math.sin(p.a)) < p.hw && p.y > h) h = p.y; }
  return h;
}
export function slope(x, z) { const e = 1.5; return Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e); }

const C = (h) => new THREE.Color(h);
const COL = { deep: C(0x7d8f74), wet: C(0xc8b47e), sand: C(0xead49a), grass1: C(0x6dbb45), grass2: C(0x3f8f35), forest: C(0x2f7a32), meadow: C(0xa9c95a), rock: C(0x8b8477), rock2: C(0x6d675f), snow: C(0xf3f6f8), dirt: C(0xc19c66), caveF: C(0x4a4552) };
export function colorAt(h, sl, x, z, out) {
  const v = fbm(x * .05, z * .05, 3) * 1.4 - .2;
  if (h < -0.6) out.copy(COL.deep).lerp(COL.wet, Math.max(0, (h + 6) / 6) * .6);
  else if (h < 0.4) out.copy(COL.wet);
  else if (h < 1.8) out.copy(COL.sand);
  else if (h < 20) out.copy(COL.grass1).lerp(COL.meadow, Math.max(0, fbm(x * .015 + 3, z * .015, 3) - .45) * 2.2).lerp(COL.grass2, v).lerp(COL.forest, Math.min(1, Math.max(0, (h - 9) / 12)));
  else if (h < 31) out.copy(COL.rock).lerp(COL.rock2, v);
  else out.copy(COL.snow);
  if (h > 2 && sl > .85 && h < 31) out.lerp(v > .5 ? COL.rock : COL.rock2, .75);
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  if (dv < 10) out.lerp(COL.dirt, Math.min(1, (1 - dv / 10) * 1.6) * .85);
  const sk = snowK(x, z, h); if (sk > 0) out.lerp(sl > 1.1 ? COL.rock2 : COL.snow, sk * (sl > 1.1 ? .5 : .95));
  const dc = Math.hypot(x - CAVE.x, z - CAVE.z); if (dc < CAVE.r + 1) out.copy(COL.caveF).lerp(COL.rock2, v * .5);
  out.offsetHSL(0, 0, (v - .5) * .06);
  return out;
}

function buildTerrain() {
  let g = new THREE.PlaneGeometry(SIZE, SIZE, N, N); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const h = heightAt(p.getX(i), p.getZ(i)); p.setY(i, h); H[i] = h; }
  g = g.toNonIndexed();
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); d.fromBufferAttribute(pos, i + 2);
    const cx = (a.x + b.x + d.x) / 3, cz = (a.z + b.z + d.z) / 3, ch = (a.y + b.y + d.y) / 3;
    const nrm = e1.copy(b).sub(a).cross(e2.copy(d).sub(a)).normalize();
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
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C(0xffffff) }, uDay: { value: 1 },
      uHeight: { value: null }, uHR: { value: new THREE.Vector3(-800, -800, 1600) }, uLagoon: { value: C(0x3fe0d0) }, uRain: { value: 0 }
    }]),
    vertexShader: `uniform float uTime; varying vec3 vW; varying float vH;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix*vec4(position,1.0);
        float h = sin(w.x*.08+uTime*1.2)*.32 + sin(w.z*.11+uTime*.9)*.28 + sin((w.x+w.z)*.045+uTime*.7)*.4;
        w.y += h; vH = h; vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uDeep, uShallow, uSunDir, uSunCol, uLagoon, uHR; uniform float uTime, uDay, uRain; uniform sampler2D uHeight; varying vec3 vW; varying float vH;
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
        // air cetek (lagun) & buih ombak di pantai
        float th = texture2D(uHeight, (vW.xz - uHR.xy) / uHR.z).r * 20.0 - 10.0;
        float depth = max(0.0, vH - th);
        float shallow = 1.0 - smoothstep(0.0, 5.5, depth);
        col = mix(col, uLagoon * (.3 + .7 * uDay), shallow * .55);
        float band = 1.0 - smoothstep(.0, 1.7, depth);
        float wv = sin(depth * 5.0 - uTime * 2.2 + sin(vW.x * .3 + vW.z * .2) * 2.0) * .5 + .5;
        float nz = sin(vW.x * 1.9 + uTime * 1.3) * sin(vW.z * 1.6 - uTime * 1.1) * .5 + .5;
        float foam = band * smoothstep(.45, .95, wv * .7 + nz * .45 + band * .35);
        col = mix(col, vec3(.95, .98, 1.0) * (.35 + .65 * uDay), clamp(foam, 0.0, 1.0) * .85);
        col *= 1.0 - uRain * .25;
        gl_FragColor = vec4(col, mix(.72 + fres*.25, .5, shallow * .45) + foam * .3);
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
        c += vec3(.85,.9,1.0) * (pow(mo, 1500.0) * 3.0 + pow(mo, 40.0) * .08) * uMoon;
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

// ---------- Goyangan angin + lutsinar bila menghalang kamera ----------
// FADE: piksel objek yang berada antara kamera & hero dibuang secara dither (nampak lutsinar), bayang kekal.
export const FADE = { cam: { value: new THREE.Vector3() }, tgt: { value: new THREE.Vector3() }, on: { value: 1 } };
export function patchMat(mat, sway, fade) {
  const amount = sway ? sway[0] : 0, freq = sway ? sway[1] : 1;
  mat.onBeforeCompile = (sh) => {
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    if (sway) {
      sh.uniforms.uSway = SWAY;
      vs = 'uniform float uSway;\n' + vs.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 ip = instanceMatrix[3].xz;
        float sw = sin(uSway*${freq.toFixed(2)} + ip.x*.21 + ip.y*.17) + .5*sin(uSway*${(freq * 2.3).toFixed(2)} + ip.x*.5);
        float hk = max(position.y, 0.0);
        transformed.x += sw * hk * ${amount.toFixed(3)};
        transformed.z += cos(uSway*${(freq * .8).toFixed(2)} + ip.y*.3) * hk * ${(amount * .6).toFixed(3)};
      #endif`);
    }
    if (fade) {
      sh.uniforms.uFadeCam = FADE.cam; sh.uniforms.uFadeTgt = FADE.tgt; sh.uniforms.uFadeOn = FADE.on;
      vs = 'varying vec3 vFadeW;\n' + vs.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fw = instanceMatrix * fw;
        #endif
        vFadeW = (modelMatrix * fw).xyz;`);
      fs = 'varying vec3 vFadeW; uniform vec3 uFadeCam, uFadeTgt; uniform float uFadeOn;\n' + fs.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uFadeOn > .5) {
          vec3 ab = uFadeTgt - uFadeCam; float t = clamp(dot(vFadeW - uFadeCam, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
          float d = length(vFadeW - (uFadeCam + ab * t));
          float f = (1.0 - smoothstep(1.1, 2.6, d)) * step(.03, t) * (1.0 - smoothstep(.9, .98, t));
          float th = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
          if (f * .82 > th) discard;
        }`);
    }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'pm' + amount + '_' + freq + '_' + (fade ? 1 : 0);
}

// ---------- Tekstur cahaya ----------
export function glowTexture(rgb) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.35, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const GLOW = {};

function scatter(r, count, tries, ok) {
  const out = [];
  for (let i = 0; i < tries && out.length < count; i++) {
    const x = (r() * 2 - 1) * ISLAND_R, z = (r() * 2 - 1) * ISLAND_R, h = ground(x, z);
    if (ok(x, z, h)) out.push({ x, z, h });
  }
  return out;
}

// ---------- Kampung ----------
function buildVillage(scene, world, addObs) {
  const V = VILLAGE, y0 = V.y, std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, ...o });
  const wood = std(0x8a5a33), woodD = std(0x5c3a22), wall = std(0xf0dfbd), roofM = std(0xa8452c), roofM2 = std(0x7a4b2a), stone = std(0x9b968c);
  for (const m of [wood, woodD, wall, roofM, roofM2]) patchMat(m, null, true);
  world.windowMats = [];
  const mk = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const roofG = new THREE.CylinderGeometry(3.4, 3.4, 6.6, 3, 1); roofG.rotateZ(Math.PI / 2); roofG.rotateX(-Math.PI / 2);

  // Rumah kampung bertiang
  const house = (x, z, rot, roofMat) => {
    const g = new THREE.Group(); g.position.set(V.x + x, y0, V.z + z); g.rotation.y = rot; scene.add(g);
    for (const [px, pz] of [[-2.6, -2], [2.6, -2], [-2.6, 2], [2.6, 2], [0, -2], [0, 2]]) mk(B(.3, 1.4, .3), woodD, px, .7, pz, g);
    mk(B(5.8, .25, 4.8), wood, 0, 1.45, 0, g);
    mk(B(5.4, 2.4, 4.4), wall, 0, 2.75, 0, g);
    for (const [px, pz] of [[-2.7, -2.2], [2.7, -2.2], [-2.7, 2.2], [2.7, 2.2]]) mk(B(.22, 2.5, .22), woodD, px, 2.75, pz, g);
    mk(B(5.6, .18, 4.6), woodD, 0, 3.98, 0, g);
    const rf = mk(roofG, roofMat, 0, 5.1, 0, g); rf.scale.set(1, .62, 1);
    mk(B(1.1, 1.9, .12), woodD, 0, 2.55, 2.22, g);
    const winM = std(0xffd38a, { emissive: 0xffb347, emissiveIntensity: 0 }); world.windowMats.push(winM);
    for (const wx of [-1.75, 1.75]) { mk(B(.9, .8, .1), winM, wx, 2.9, 2.22, g); mk(B(1.1, .12, .14), woodD, wx, 2.45, 2.25, g); }
    for (let s = 0; s < 4; s++) mk(B(1.3, .12, .45), wood, 0, .25 + s * .32, 2.65 + (3 - s) * .4, g);
    addObs(V.x + x, V.z + z, 3.2);
  };
  house(-13, -6, Math.PI / 2 - .3, roofM); house(13, -6, -Math.PI / 2 + .3, roofM2); house(-10, 10, Math.PI * .8, roofM2); house(10, 11, -Math.PI * .8, roofM);

  // Gerai Pak Dagang
  const st = new THREE.Group(); st.position.set(V.x - 5, y0, V.z - 9); scene.add(st);
  mk(B(4, 1, 1.6), wood, 0, .5, 0, st);
  for (const [px, pz] of [[-1.9, -.7], [1.9, -.7], [-1.9, .7], [1.9, .7]]) mk(B(.15, 2.8, .15), woodD, px, 1.4, pz, st);
  for (let i = 0; i < 8; i++) { const a = mk(B(.52, .08, 2.2), std(i % 2 ? 0xffffff : 0xd9343b), -1.82 + i * .52, 2.85, .15, st); a.rotation.x = -.25; }
  for (const [cx, cz, s] of [[-2.6, .9, .7], [2.5, 1.1, .6], [2.7, .3, .5]]) mk(B(s, s, s), wood, cx, s / 2, cz, st);
  for (let i = 0; i < 3; i++) { const sw = mk(B(.06, .05, 1), std([0xdfe8f2, 0xff7a2f, 0x8ff8ff][i], { emissive: [0x111111, 0x662200, 0x0a6a88][i] }), -1 + i, 1.06, -.1, st); sw.rotation.y = .4; }
  for (const [px, c] of [[1.4, 0xff4d6d], [1.65, 0x4d8dff]]) mk(new THREE.CylinderGeometry(.09, .12, .3, 8), std(c, { emissive: c, emissiveIntensity: .4 }), px, 1.15, .35, st);
  addObs(V.x - 5, V.z - 9, 2.1);
  world.npcSpots = { merchant: new THREE.Vector3(V.x - 5, y0, V.z - 10.6), elder: new THREE.Vector3(V.x + 6, y0, V.z - 7) };

  // Perigi
  const wl = new THREE.Group(); wl.position.set(V.x + 4, y0, V.z - 3); scene.add(wl);
  mk(new THREE.CylinderGeometry(1.1, 1.2, .9, 10, 1, true), std(0x9b968c, { side: THREE.DoubleSide }), 0, .45, 0, wl);
  mk(new THREE.CylinderGeometry(1, 1, .1, 10), std(0x1b5d7a, { roughness: .2 }), 0, .6, 0, wl);
  for (const px of [-1, 1]) mk(B(.15, 2.1, .15), woodD, px, 1.05, 0, wl);
  const wr = new THREE.ConeGeometry(1.6, .9, 4); wr.rotateY(Math.PI / 4); mk(wr, roofM, 0, 2.5, 0, wl);
  addObs(V.x + 4, V.z - 3, 1.3);

  // Tanglung (bercahaya waktu malam), laluan batu, pagar
  world.lanternMat = std(0xffe2a0, { emissive: 0xffa64a, emissiveIntensity: 0 });
  const lp = [[-6, 2], [6, 2], [-3, -14], [3, -14], [-16, 3], [16, 3], [-2, 17], [2, 17]];
  for (const [x, z] of lp) { const g = new THREE.Group(); g.position.set(V.x + x, y0, V.z + z); scene.add(g); mk(B(.14, 2.2, .14), woodD, 0, 1.1, 0, g); mk(B(.5, .14, .14), woodD, .2, 2.15, 0, g); mk(B(.32, .42, .32), world.lanternMat, .38, 1.85, 0, g); }
  const stoneG = new THREE.CylinderGeometry(.5, .55, .12, 7), path = new THREE.InstancedMesh(stoneG, std(0xbdb7aa), 80), m4 = new THREE.Matrix4(), r = rng(5);
  let n = 0;
  for (let i = 0; i < 26; i++) { const t = i / 26, x = V.x + Math.sin(t * 3) * 1.5 + (r() - .5) * .6, z = V.z + 20 - t * 40; if (inVillage(x, z, -1) && Math.hypot(x - V.x, z - V.z) > 7.6) { m4.makeTranslation(x, ground(x, z) + .03, z); path.setMatrixAt(n++, m4); } }
  for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283, x = V.x + Math.cos(a) * 7, z = V.z + Math.sin(a) * 7; m4.makeTranslation(x, ground(x, z) + .03, z); path.setMatrixAt(n++, m4); }
  path.count = n; path.receiveShadow = true; scene.add(path);
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * 6.283; if (Math.abs(Math.sin(a)) > .94) continue;
    const x = V.x + Math.cos(a) * 21, z = V.z + Math.sin(a) * 21, gy = ground(x, z);
    mk(B(.15, 1.1, .15), woodD, x, gy + .55, z, scene).castShadow = false;
    const rail = mk(B(.08, .1, 3.1), wood, x, gy + .8, z, scene); rail.rotation.y = -a; rail.castShadow = false;
  }
}

// ---------- Kunang-kunang (malam) / debu cahaya (siang) ----------
function buildMotes(scene) {
  const n = 240, pos = new Float32Array(n * 3), seed = new Float32Array(n), r = rng(31);
  for (let i = 0; i < n; i++) { pos.set([(r() - .5) * 70, r() * 6, (r() - .5) * 70], i * 3); seed[i] = r() * 100; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uNight: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uTime, uNight, uPR; uniform vec3 uCenter; varying float vA;
      void main(){ vec3 p = position;
        p.x += sin(uTime*.4 + seed)*2.0; p.y += sin(uTime*.7 + seed*1.3)*.8; p.z += cos(uTime*.35 + seed*.7)*2.0;
        p.xz = mod(p.xz - uCenter.xz + 35.0, 70.0) - 35.0 + uCenter.xz; p.y += uCenter.y + .3;
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
        float tw = .55 + .45*sin(uTime*3.0 + seed*7.0);
        vA = tw * mix(.3, 1.0, uNight);
        gl_PointSize = mix(2.4, 5.5, uNight) * uPR * (30.0 / max(1.0, -mv.z));
      }`,
    fragmentShader: `uniform float uNight; varying float vA;
      void main(){ float d = length(gl_PointCoord-.5); if(d>.5) discard; float a = smoothstep(.5,0.0,d)*vA;
        vec3 c = mix(vec3(1.0,.96,.8), vec3(.8,1.0,.35)*3.0, uNight); gl_FragColor = vec4(c, a); }`
  });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; scene.add(p);
  return p;
}

// ---------- Gua Kelawar ----------
function buildCave(scene, world, addObs) {
  const K = CAVE, R = K.r, r = rng(321), grp = new THREE.Group(); grp.position.set(K.x, K.y - .3, K.z); scene.add(grp);
  const g = new THREE.SphereGeometry(R, 56, 14, 0, Math.PI * 2 - K.gapW, 0, Math.PI / 2);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y < .6) continue; const k = 1 + (fbm(v.x * .22 + 3, v.z * .22 + v.y * .3, 3) - .5) * .4; p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  g.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7d7684, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(g, rockMat); dome.scale.y = .62; dome.castShadow = dome.receiveShadow = true;
  const pc = Math.PI * 2 - K.gapW / 2; dome.rotation.y = K.gapA - Math.atan2(-Math.cos(pc), Math.sin(pc)); grp.add(dome);
  // batu di kaki kubah & bingkai pintu
  const bG = new THREE.DodecahedronGeometry(1, 0), mossMat = new THREE.MeshStandardMaterial({ color: 0x6f7a5e, flatShading: true, roughness: 1 });
  for (let a = 0; a < Math.PI * 2; a += .32) {
    const da = Math.atan2(Math.sin(a - K.gapA), Math.cos(a - K.gapA)); if (Math.abs(da) < K.gapW / 2 + .05) continue;
    const b = new THREE.Mesh(bG, r() < .5 ? rockMat : mossMat), sc = 1.4 + r() * 1.6; b.scale.set(sc * 1.3, sc, sc); b.position.set(Math.sin(a) * (R + .9), sc * .3, Math.cos(a) * (R + .9)); b.rotation.set(r() * 3, r() * 3, r() * 3); b.castShadow = true; grp.add(b);
  }
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
    const a = K.gapA + side * (K.gapW / 2 + .06), b = new THREE.Mesh(bG, rockMat), sc = 2.2 - k * .4;
    b.scale.set(sc, sc * 1.3, sc); b.position.set(Math.sin(a) * (R + .6), .8 + k * 2.6, Math.cos(a) * (R + .6)); b.rotation.set(r(), r() * 3, r()); b.castShadow = true; grp.add(b);
  }
  // stalagmit (lantai) & stalaktit (siling)
  const coneG = new THREE.ConeGeometry(.55, 2.6, 6); coneG.translate(0, 1.3, 0);
  const inside = (minD = 3) => { for (let i = 0; i < 50; i++) { const a = r() * 6.283, d = minD + Math.sqrt(r()) * (R - minD - 2.2), da = Math.atan2(Math.sin(a - K.gapA), Math.cos(a - K.gapA)); if (Math.abs(da) < .5 && d > R - 7) continue; return [Math.sin(a) * d, Math.cos(a) * d]; } return [0, 0]; };
  for (let i = 0; i < 12; i++) { const [x, z] = inside(4), m = new THREE.Mesh(coneG, rockMat), sc = .6 + r() * .9; m.scale.set(sc, sc * (.8 + r()), sc); m.position.set(x, 0, z); m.castShadow = true; grp.add(m); addObs(K.x + x, K.z + z, .55 * sc); }
  for (let i = 0; i < 18; i++) { const [x, z] = inside(1), m = new THREE.Mesh(coneG, rockMat), sc = .5 + r() * .8, d = Math.hypot(x, z); m.scale.set(sc, -sc * (.7 + r()), sc); m.position.set(x, Math.sqrt(Math.max(0, R * R - d * d)) * .62 - .3, z); grp.add(m); }
  // cendawan bercahaya & bijih kristal (bloom)
  const mush = [0x5ef2ff, 0xff5ef2, 0x9dff6a];
  for (let i = 0; i < 26; i++) {
    const [x, z] = inside(2), c = mush[i % 3], sc = .5 + r() * .9, m = new THREE.Group(); m.position.set(x, 0, z); m.scale.setScalar(sc);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, .5, 6), new THREE.MeshStandardMaterial({ color: 0xe8e0d0 })); st.position.y = .25;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8 })); cap.position.y = .48;
    m.add(st, cap); grp.add(m);
  }
  const oreMat = new THREE.MeshStandardMaterial({ color: 0xb07bff, emissive: 0x8a3cff, emissiveIntensity: 1.6, flatShading: true, roughness: .2 });
  for (let i = 0; i < 7; i++) {
    const [x, z] = inside(5), cl = new THREE.Group(); cl.position.set(x, 0, z);
    for (let k = 0; k < 4; k++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(.3 + r() * .3), oreMat); o.scale.y = 2; o.position.set((r() - .5) * .8, .3, (r() - .5) * .8); o.rotation.set((r() - .5) * .8, r() * 3, (r() - .5) * .8); cl.add(o); }
    grp.add(cl);
  }
  world.caveLight = new THREE.PointLight(0x9a7bff, 0, 26, 1.3); world.caveLight.position.set(K.x, K.y + 5, K.z); scene.add(world.caveLight);
  world.walls = [K];
}

// ---------- Salji turun (aktif dekat Gunung Salji) ----------
function buildSnowfall(scene) {
  const n = 700, pos = new Float32Array(n * 3), r = rng(55);
  for (let i = 0; i < n; i++) pos.set([(r() - .5) * 60, r() * 30, (r() - .5) * 60], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uPR: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uSpd: { value: 2.2 } },
    vertexShader: `uniform float uTime, uPR, uSpd; uniform vec3 uCenter; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y - uTime * uSpd, 30.0) - 8.0 + uCenter.y;
        p.x += sin(uTime * .8 + position.z) * 1.2; p.z += cos(uTime * .6 + position.x) * 1.2;
        p.xz = mod(p.xz - uCenter.xz + 30.0, 60.0) - 30.0 + uCenter.xz;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = 3.2 * uPR * (30.0 / max(1.0, -mv.z)); vA = 1.0; }`,
    fragmentShader: `uniform float uAmt; uniform vec3 uCol; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(uCol, smoothstep(.5, .1, d) * .9 * uAmt); }`
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  return pts;
}

export function buildWorld(scene, opts) {
  const world = { obstacles: [], grid: new Map(), crystals: [], clouds: [] };
  world.terrain = buildTerrain(); scene.add(world.terrain);
  world.water = buildWater(); scene.add(world.water);
  world.sky = buildSky(); scene.add(world.sky.grp);
  GLOW.cyan = glowTexture('120,245,255'); GLOW.warm = glowTexture('255,170,80'); GLOW.white = glowTexture('255,255,255');

  world.start = new THREE.Vector3(VILLAGE.x, VILLAGE.y, VILLAGE.z + 6);
  const farStart = (x, z, d) => Math.hypot(x - world.start.x, z - world.start.z) > d;

  const r = rng(99), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const addObs = (x, z, rad, extra = {}) => { const o = { x, z, r: rad, ...extra }; world.obstacles.push(o); const k = Math.floor(x / 10) + ',' + Math.floor(z / 10); (world.grid.get(k) || world.grid.set(k, []).get(k)).push(o); };

  world.addObs = addObs;
  buildVillage(scene, world, addObs);

  // Pokok (daun bergoyang)
  const trees = scatter(r, 520, 9000, (x, z, h) => h > 2 && h < 24 && slope(x, z) < .7 && fbm(x * .02 + 9, z * .02) > .42 && !inVillage(x, z, 4) && !inCave(x, z, 6));
  const pines = trees.filter((_, i) => i % 3 !== 0), rounds = trees.filter((_, i) => i % 3 === 0);
  const trunkG = new THREE.CylinderGeometry(.22, .35, 2.2, 6); trunkG.translate(0, 1.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, flatShading: true, roughness: 1 }); patchMat(trunkMat, null, true);
  const trunk = new THREE.InstancedMesh(trunkG, trunkMat, trees.length);
  const coneG = new THREE.ConeGeometry(1.6, 3, 7); coneG.translate(0, 3.2, 0);
  const coneG2 = new THREE.ConeGeometry(1.15, 2.4, 7); coneG2.translate(0, 4.8, 0);
  const leafMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: .9 }); patchMat(leafMat, [.025, 1.1], true);
  const pine1 = new THREE.InstancedMesh(coneG, leafMat, pines.length), pine2 = new THREE.InstancedMesh(coneG2, leafMat, pines.length);
  const ballG = new THREE.IcosahedronGeometry(1.9, 0); ballG.translate(0, 3.4, 0);
  const ball = new THREE.InstancedMesh(ballG, leafMat, rounds.length);
  trees.forEach((t, i) => {
    const sc = .8 + r() * .7; q.setFromAxisAngle(up, r() * 6.28); s.set(sc, sc, sc); p.set(t.x, t.h - .2, t.z);
    m4.compose(p, q, s); trunk.setMatrixAt(i, m4); addObs(t.x, t.z, .5 * sc, { tree: true, fr: 1.9 * sc, fy: t.h + 1.6 * sc, ft: t.h + 6.2 * sc }); t.m = m4.clone();
  });
  pines.forEach((t, i) => { pine1.setMatrixAt(i, t.m); pine2.setMatrixAt(i, t.m); col.setHSL(.3 + r() * .06, .5, .26 + r() * .08); const sk = snowK(t.x, t.z, t.h + 3); if (sk > 0) col.lerp(new THREE.Color(0xe8f2f6), sk * .7); pine1.setColorAt(i, col); pine2.setColorAt(i, col); });
  rounds.forEach((t, i) => { ball.setMatrixAt(i, t.m); col.setHSL(.2 + r() * .12, .55, .38 + r() * .1); ball.setColorAt(i, col); });
  for (const im of [trunk, pine1, pine2, ball]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }

  // Batu
  const rocks = scatter(r, 140, 4000, (x, z, h) => h > .3 && !inVillage(x, z, 2) && !inCave(x, z, 3));
  const rockM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 }), rocks.length);
  rocks.forEach((t, i) => {
    const sc = .5 + r() * r() * 2.6; q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)); s.set(sc * (1 + r() * .5), sc * .7, sc); p.set(t.x, t.h + sc * .15, t.z);
    m4.compose(p, q, s); rockM.setMatrixAt(i, m4); col.setHSL(.08, .06, .5 + r() * .18); rockM.setColorAt(i, col); if (sc > .8) addObs(t.x, t.z, sc * 1.05);
  });
  rockM.castShadow = rockM.receiveShadow = true; scene.add(rockM);

  // Rumput & bunga (bergoyang)
  const gs = scatter(r, opts.grass, opts.grass * 4, (x, z, h) => h > 1.9 && h < 18 && slope(x, z) < .8 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 10 && !inCave(x, z, 2) && snowK(x, z, h) < .2);
  const grassMat = new THREE.MeshStandardMaterial({ roughness: 1 }); patchMat(grassMat, [.22, 2.2], false);
  const grassG = new THREE.ConeGeometry(.12, .7, 3); grassG.translate(0, .35, 0);
  const grassM = new THREE.InstancedMesh(grassG, grassMat, gs.length);
  gs.forEach((t, i) => { const sc = .6 + r() * .9; q.setFromEuler(new THREE.Euler((r() - .5) * .4, r() * 6, (r() - .5) * .4)); s.set(sc, sc, sc); p.set(t.x, t.h - .05, t.z); m4.compose(p, q, s); grassM.setMatrixAt(i, m4); col.setHSL(.24 + r() * .08, .6, .32 + r() * .14); grassM.setColorAt(i, col); });
  scene.add(grassM); world.grass = grassM; world.grassTotal = gs.length;
  const fl = scatter(r, 420, 3000, (x, z, h) => h > 2 && h < 14 && !inVillage(x, z, -6) && !inCave(x, z, 2));
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: .6, emissive: 0x111111 }); patchMat(flowerMat, [.12, 2.2], false);
  const flowerG = new THREE.IcosahedronGeometry(.16, 0); flowerG.translate(0, .35, 0);
  const flowerM = new THREE.InstancedMesh(flowerG, flowerMat, fl.length);
  const fcols = [0xff5d73, 0xffd23f, 0xffffff, 0xff9ff3, 0x8ecbff];
  fl.forEach((t, i) => { p.set(t.x, t.h, t.z); m4.compose(p, q.identity(), s.set(1, 1, 1)); flowerM.setMatrixAt(i, m4); flowerM.setColorAt(i, col.set(fcols[i % 5])); });
  scene.add(flowerM);

  // Awan
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x52606e, flatShading: true, roughness: 1, transparent: true, opacity: .92 });
  world.cloudMat = cloudMat;
  const cg = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) { const b = new THREE.Mesh(cg, cloudMat); const sc = 5 + r() * 6; b.scale.set(sc * 1.4, sc * .7, sc); b.position.set((k - 2) * 7 + r() * 4, r() * 3, r() * 6); g.add(b); }
    g.position.set((r() * 2 - 1) * 320, 70 + r() * 30, (r() * 2 - 1) * 320); g.userData.v = 1.5 + r() * 2;
    scene.add(g); world.clouds.push(g);
  }

  // Kristal
  const spots = [], cr = rng(4242);
  for (let t = 0; t < 20000 && spots.length < 12; t++) {
    const x = (cr() * 2 - 1) * 150, z = (cr() * 2 - 1) * 150, h = ground(x, z);
    if (h < 1.6 || slope(x, z) > .9 || !farStart(x, z, 34) || inCave(x, z, 4)) continue;
    if (spots.some(s2 => Math.hypot(s2.x - x, s2.z - z) < 42)) continue;
    spots.push({ x, z, h });
  }
  const cMat = new THREE.MeshStandardMaterial({ color: 0x5ef2ff, emissive: 0x18c8ff, emissiveIntensity: 2.2, roughness: .15, metalness: .3, flatShading: true });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x7ff6ff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beamG = new THREE.CylinderGeometry(.35, .6, 60, 8, 1, true); beamG.translate(0, 30, 0);
  const crysG = new THREE.OctahedronGeometry(.75, 0); crysG.scale(1, 1.6, 1);
  spots.forEach((sp, i) => {
    const g = new THREE.Group(); g.position.set(sp.x, sp.h, sp.z);
    const c = new THREE.Mesh(crysG, cMat); c.position.y = 1.6; c.castShadow = true; g.add(c);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW.cyan, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.set(4.5, 4.5, 1); glow.position.y = 1.6; g.add(glow);
    g.add(new THREE.Mesh(beamG, beamMat));
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.35 + r() * .2, 0), rockM.material); b.position.set(Math.cos(k * 1.7) * .9, .1, Math.sin(k * 1.7) * .9); g.add(b); }
    scene.add(g); world.crystals.push({ id: i, g, gem: c, x: sp.x, z: sp.z, taken: false });
  });

  world.motes = buildMotes(scene);
  buildCave(scene, world, addObs);
  world.snow = buildSnowfall(scene);
  // Tempat peti harta: 3 emas (dalam gua, puncak salji, pantai utara tersembunyi) + 7 biasa
  const pr = rng(777), chests = [];
  const back = CAVE.gapA + Math.PI; chests.push({ x: CAVE.x + Math.sin(back) * 9.5, z: CAVE.z + Math.cos(back) * 9.5, gold: true });
  let best = null; for (let i = 0; i < 4000; i++) { const a = pr() * 6.283, d = Math.sqrt(pr()) * SNOW.r * .8, x = SNOW.x + Math.cos(a) * d, z = SNOW.z + Math.sin(a) * d, h = ground(x, z); if (slope(x, z) < .8 && (!best || h > best.h)) best = { x, z, h }; }
  chests.push({ x: best.x, z: best.z, gold: true });
  for (let i = 0; i < 4000; i++) { const a = -Math.PI / 2 + (pr() - .5) * 1.6, d = 120 + pr() * 60, x = Math.sin(a) * d, z = Math.cos(a) * d * -1, h = ground(x, z); if (h > 1.4 && h < 3 && slope(x, z) < .5) { chests.push({ x, z, gold: true }); break; } }
  for (let i = 0; i < 6000 && chests.length < 10; i++) {
    const x = (pr() * 2 - 1) * 160, z = (pr() * 2 - 1) * 160, h = ground(x, z);
    if (h < 1.8 || slope(x, z) > .7 || inVillage(x, z, 25) || inCave(x, z, 4) || chests.some(c => Math.hypot(c.x - x, c.z - z) < 38)) continue;
    if (world.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 1.2)) continue;
    chests.push({ x, z, gold: false });
  }
  chests.forEach((c, i) => { c.id = i; c.y = ground(c.x, c.z); });
  world.chestSpots = chests;

  // Peta mini (imej statik + ikon kampung)
  const mc = document.createElement('canvas'); mc.width = mc.height = 240; const mx = mc.getContext('2d'); const img = mx.createImageData(240, 240); const cc = new THREE.Color();
  for (let j = 0; j < 240; j++) for (let i = 0; i < 240; i++) {
    const x = (i / 240 - .5) * 400, z = (j / 240 - .5) * 400, h = ground(x, z), k = (j * 240 + i) * 4;
    if (h < WATER) cc.set(0x1b7fa8).lerp(new THREE.Color(0x0b3d5c), Math.min(1, -h / 5)); else colorAt(h, 0, x, z, cc);
    img.data[k] = cc.r * 255; img.data[k + 1] = cc.g * 255; img.data[k + 2] = cc.b * 255; img.data[k + 3] = 255;
  }
  mx.putImageData(img, 0, 0);
  const vx = (VILLAGE.x + 200) * .6, vz = (VILLAGE.z + 200) * .6;
  mx.fillStyle = '#ffd166'; mx.strokeStyle = '#3a2500'; mx.lineWidth = 2; mx.beginPath();
  mx.moveTo(vx, vz - 9); mx.lineTo(vx + 9, vz); mx.lineTo(vx + 6, vz); mx.lineTo(vx + 6, vz + 7); mx.lineTo(vx - 6, vz + 7); mx.lineTo(vx - 6, vz); mx.lineTo(vx - 9, vz); mx.closePath(); mx.stroke(); mx.fill();
  const cx2 = (CAVE.x + 200) * .6, cz2 = (CAVE.z + 200) * .6;
  mx.fillStyle = '#2a2433'; mx.strokeStyle = '#d0a2ff'; mx.lineWidth = 2; mx.beginPath(); mx.arc(cx2, cz2, 8, Math.PI, 0); mx.lineTo(cx2 + 8, cz2 + 5); mx.lineTo(cx2 - 8, cz2 + 5); mx.closePath(); mx.fill(); mx.stroke();
  mx.fillStyle = '#000'; mx.beginPath(); mx.arc(cx2, cz2 + 5, 3.5, Math.PI, 0); mx.fill();
  world.mapImg = mc;
  return world;
}

export function nearObstacles(world, x, z) {
  const out = [], cx = Math.floor(x / 10), cz = Math.floor(z / 10);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = world.grid.get((cx + i) + ',' + (cz + j)); if (a) for (const o of a) out.push(o); }
  return out;
}

export function landPoint(r, cx, cz, rad, minH = 1.5) {
  for (let i = 0; i < 300; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (ground(x, z) > minH && slope(x, z) < .9 && !inVillage(x, z, 4) && !inCave(x, z, 3)) return new THREE.Vector3(x, ground(x, z), z);
  }
  return null;
}

// ---------- Kitaran siang-malam ----------
const PAL = { day: { top: C(0x2f7fd8), hor: C(0xbfe6ff) }, dawn: { top: C(0x35548a), hor: C(0xffa066) }, night: { top: C(0x070d28), hor: C(0x1a2c52) } };
const tmpA = new THREE.Color(), tmpB = new THREE.Color(), WHITE = new THREE.Color(0xffffff);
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
  if (e > -.02) { L.dir.position.copy(sun); L.dir.color.setHSL(.1, .8 * (1 - kd) + .1, .6 + .3 * kd); L.dir.intensity = 2.4 * ss(-.04, .25, e); }
  else { L.dir.position.copy(sun).negate(); L.dir.color.set(0x9db8ff); L.dir.intensity = .55 * kn; }
  L.hemi.intensity = .4 + .7 * kd + .15 * (1 - kn);
  L.hemi.color.copy(tmpA).lerp(WHITE, .45);
  const wu = world.water.material.uniforms;
  wu.uSunDir.value.copy(L.dir.position).normalize(); wu.uSunCol.value.copy(L.dir.color).multiplyScalar(e > 0 ? 1 : .4); wu.uDay.value = .35 + .65 * (1 - kn);
  world.cloudMat.emissive.setScalar(.32 * (1 - kn) + .04);
  for (const m of world.windowMats) m.emissiveIntensity = kn * 1.6 + .05;
  world.lanternMat.emissiveIntensity = kn * 3 + .1;
  world.motes.material.uniforms.uNight.value = kn;
  return { e, night: kn };
}
