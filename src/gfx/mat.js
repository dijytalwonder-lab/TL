// Palette, shared materials and the Batch geometry merger (vertex colours + baked ground AO).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp } from '../core/util.js';
import { SEASONS } from '../sim/season.js';

export const PAL = {
  grass: 0x86c95e, grassDark: 0x6bb34a, soil: 0x8a6a4a, soilDark: 0x6e533a, sand: 0xe8d6a0, snow: 0xf4f8fb, rock: 0xa9aeb8,
  road: 0x5d6572, roadLine: 0xf3ecd2, sidewalk: 0xd9d3c6, path: 0xd8c7a0, concrete: 0xc4c9d0,
  cream: 0xf6ead2, peach: 0xf4c9a5, mint: 0xbfe3cf, sky: 0xbcd9ee, pink: 0xf3c1cc, butter: 0xf7e29a, lilac: 0xd4c6ee, coral: 0xf2a08a,
  roofRed: 0xd4574e, roofBrown: 0x9a5b3a, roofTeal: 0x3f9aa6, roofBlue: 0x4f74ad, roofGrey: 0x7d8693, roofGreen: 0x5a9a5e, roofOrange: 0xe6883c,
  white: 0xfbf8f1, trim: 0xfaf6ee, wood: 0xb98756, woodDark: 0x8a6038, woodLight: 0xd9b27c,
  glass: 0x9ad7f2, metal: 0xb7c0c9, metalDark: 0x6c7683, black: 0x2c2f38, red: 0xe5483f, blue: 0x3e7bd6, green: 0x4caf62, yellow: 0xffd23f,
  orange: 0xff9a3c, purple: 0x9b6bd6, pinkHot: 0xff6b9a, teal: 0x2fb5a8, brown: 0x7a5238,
  skin: [0xffdcbf, 0xf5c7a1, 0xd9a37a, 0xa87250, 0x7a4c32, 0x5a3724],
  hair: [0x2b1d16, 0x5a3a24, 0x9a6a3a, 0xd9b45a, 0xb8442a, 0x8a8a92, 0xeeeeee]
};

export const col = (h) => new THREE.Color(h);

// ---------- shared uniforms for wind sway ----------
export const WIND = { uTime: { value: 0 }, uWind: { value: 0.15 } };
function addSway(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = WIND.uTime;
    shader.uniforms.uWind = WIND.uWind;
    shader.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float swayH = max(transformed.y, 0.0);
      float swayPh = uTime * (1.3 + uWind * 2.2) + swayH * 0.9;
      #ifdef USE_INSTANCING
        swayPh += instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.53;
      #endif
      float swayAmp = (0.012 + uWind * 0.07) * swayH * swayH * 0.35;
      transformed.x += sin(swayPh) * swayAmp;
      transformed.z += cos(swayPh * 0.83) * swayAmp * 0.7;`
    );
  };
  mat.customProgramCacheKey = () => 'sway1';
}

export const M = {
  vc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }),
  veg: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }),
  ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
  road: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }),
  water: new THREE.MeshStandardMaterial({ color: 0x5cc4ea, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.82 }),
  puddle: new THREE.MeshStandardMaterial({ color: 0x7fb4d6, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0, depthWrite: false }),
  bulb: new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffd36a, emissiveIntensity: 0, roughness: 0.4 }),
  glowLine: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
  paper: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })
};
addSway(M.veg);
M.veg.name = 'veg';

export function windowMat() {
  return new THREE.MeshStandardMaterial({ color: 0x9fd6ee, emissive: 0xffd48a, emissiveIntensity: 0, roughness: 0.25, metalness: 0.15 });
}

// ---------- season tint on ground / foliage ----------
const _a = new THREE.Color(), _b = new THREE.Color();
export function applySeasonTint(a, b, t) {
  const sa = SEASONS[a], sb = SEASONS[b];
  M.ground.color.copy(_a.setHex(sa.ground)).lerp(_b.setHex(sb.ground), t);
  M.veg.color.copy(_a.setHex(sa.foliage)).lerp(_b.setHex(sb.foliage), t);
}

// ---------- geometry cache + Batch ----------
const GEO = new Map();
function cached(key, make) { let g = GEO.get(key); if (!g) { g = make(); GEO.set(key, g); } return g; }
const f3 = (n) => n.toFixed(3);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

export function prismGeo(L, D, H) {
  const hl = L / 2, hd = D / 2;
  const A = [-hl, 0, -hd], B = [-hl, 0, hd], C = [-hl, H, 0], Dd = [hl, 0, -hd], E = [hl, 0, hd], F = [hl, H, 0];
  const tris = [A, B, C, E, Dd, F, B, E, F, B, F, C, Dd, A, C, Dd, C, F];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}

export class Batch {
  constructor() { this.geos = []; }
  // generic: geo centred at origin; transform = translate(x,y,z) * rotY(ry) [* rx/rz] * scale
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (g.attributes.uv1) g.deleteAttribute('uv1');
    _e.set(o.rx || 0, ry, o.rz || 0, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _v.set(x, y, z);
    _m.compose(_v, _q, _s);
    g.applyMatrix4(_m);
    const pos = g.attributes.position, n = pos.count;
    const arr = new Float32Array(n * 3);
    const base = _c.set(color);
    const ao = o.ao ?? 0.3, gy = o.gy ?? 0, fall = o.fall ?? 0.7;
    const top = o.top !== undefined ? new THREE.Color(o.top) : null; // optional vertical gradient to a second colour
    const th = o.topH ?? 1;
    for (let i = 0; i < n; i++) {
      const wy = pos.getY(i);
      let k = 1;
      if (ao > 0) { const t = clamp(1 - (wy - gy) / fall, 0, 1); k = 1 - ao * t * t; }
      let r = base.r, gg = base.g, b = base.b;
      if (top) { const t = clamp((wy - y) / th, 0, 1); r += (top.r - r) * t; gg += (top.g - gg) * t; b += (top.b - b) * t; }
      arr[i * 3] = r * k; arr[i * 3 + 1] = gg * k; arr[i * 3 + 2] = b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.geos.push(g);
    return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    return this.add(cached('b' + f3(w) + f3(h) + f3(d), () => new THREE.BoxGeometry(w, h, d)), color, x, y + h / 2, z, ry, o);
  }
  rbox(w, h, d, color, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    const r = Math.min(o.r ?? 0.06, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    return this.add(cached('r' + f3(w) + f3(h) + f3(d) + f3(r), () => new RoundedBoxGeometry(w, h, d, 1, r)), color, x, y + h / 2, z, ry, o);
  }
  cyl(rt, rb, h, color, x = 0, y = 0, z = 0, o = {}) {
    const seg = o.seg ?? 10;
    return this.add(cached('c' + f3(rt) + f3(rb) + f3(h) + seg, () => new THREE.CylinderGeometry(rt, rb, h, seg)), color, x, y + h / 2, z, o.ry || 0, o);
  }
  sph(r, color, x = 0, y = 0, z = 0, o = {}) {
    const ws = o.ws ?? 10, hs = o.hs ?? 8;
    return this.add(cached('s' + f3(r) + ws + hs, () => new THREE.SphereGeometry(r, ws, hs)), color, x, y, z, o.ry || 0, o);
  }
  ico(r, color, x = 0, y = 0, z = 0, o = {}) {
    const d = o.detail ?? 1;
    return this.add(cached('i' + f3(r) + d, () => new THREE.IcosahedronGeometry(r, d)), color, x, y, z, o.ry || 0, o);
  }
  cone(r, h, color, x = 0, y = 0, z = 0, o = {}) {
    const seg = o.seg ?? 8;
    return this.add(cached('n' + f3(r) + f3(h) + seg, () => new THREE.ConeGeometry(r, h, seg)), color, x, y + h / 2, z, o.ry || 0, o);
  }
  cap(r, len, color, x = 0, y = 0, z = 0, o = {}) {
    return this.add(cached('p' + f3(r) + f3(len), () => new THREE.CapsuleGeometry(r, len, 3, 8)), color, x, y + len / 2 + r, z, o.ry || 0, o);
  }
  torus(R, r, color, x = 0, y = 0, z = 0, o = {}) {
    return this.add(cached('t' + f3(R) + f3(r), () => new THREE.TorusGeometry(R, r, 6, 14)), color, x, y, z, o.ry || 0, o);
  }
  // gable roof: ridge along local X (length L), depth D across z, ridge height H; y = eave level
  gable(L, D, H, color, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    return this.add(cached('g' + f3(L) + f3(D) + f3(H), () => prismGeo(L, D, H)), color, x, y, z, ry, Object.assign({ ao: 0 }, o));
  }
  // 4-sided pyramid (towers / hip roofs): base radius-ish r, height h
  pyramid(r, h, color, x = 0, y = 0, z = 0, ry = 0, o = {}) {
    return this.add(cached('y' + f3(r) + f3(h), () => new THREE.ConeGeometry(r, h, 4, 1)), color, x, y + h / 2, z, ry + Math.PI / 4, Object.assign({ ao: 0 }, o));
  }
  get empty() { return this.geos.length === 0; }
  geometry() {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false);
    for (const x of this.geos) x.dispose();
    this.geos = [];
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
  mesh(material = M.vc, opts = {}) {
    const g = this.geometry();
    if (!g) return new THREE.Group();
    const m = new THREE.Mesh(g, material);
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    return m;
  }
}

// ---------- canvas textures (labels / blobs) ----------
const TEX = new Map();
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
export function blobTexture() {
  return cached('tex-blob', () => {
    const c = makeCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
export function glowTexture() {
  return cached('tex-glow', () => {
    const c = makeCanvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,236,170,1)'); gr.addColorStop(0.35, 'rgba(255,210,120,0.45)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
export function dotTexture() {
  return cached('tex-dot', () => {
    const c = makeCanvas(32, 32), g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
// shop sign: emoji + name on a rounded plate
export function signTexture(text, emoji, bg = '#ffffff', fg = '#2c2f38') {
  const key = 'sign|' + text + '|' + emoji + '|' + bg + '|' + fg;
  let t = TEX.get(key);
  if (t) return t;
  const c = makeCanvas(256, 96), g = c.getContext('2d');
  g.fillStyle = bg;
  g.beginPath();
  if (g.roundRect) g.roundRect(4, 4, 248, 88, 22); else g.rect(4, 4, 248, 88);
  g.fill();
  g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.18)'; g.stroke();
  g.fillStyle = fg;
  g.textBaseline = 'middle';
  g.font = '44px sans-serif';
  g.fillText(emoji || '', 20, 50);
  g.font = 'bold 34px "Fredoka", sans-serif';
  g.fillText(text, emoji ? 80 : 24, 52);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  TEX.set(key, t);
  return t;
}
export function labelMesh(text, emoji, w = 1.6, bg, fg) {
  const mat = new THREE.MeshBasicMaterial({ map: signTexture(text, emoji, bg, fg), transparent: true });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * (96 / 256)), mat);
  return m;
}

// rotate local (x,z) by r quarter turns, same convention as THREE rotation.y = r * PI/2
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
export function rotXZ(x, z, r) {
  r = ((r % 4) + 4) % 4;
  return [x * COS[r] + z * SIN[r], -x * SIN[r] + z * COS[r]];
}
