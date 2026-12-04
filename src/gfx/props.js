// Prop geometry factories (merged, vertex coloured) + PropField (instanced trees, rocks, lamps, crops ...).
import * as THREE from 'three';
import { Batch, M, PAL, glowTexture } from './mat.js';
import { InstancePool } from './instances.js';
import { easeOutBack } from '../core/util.js';

const CACHE = {};
const geo = (name, fn) => CACHE[name] || (CACHE[name] = fn(new Batch()));
const G = {
  oak: () => geo('oak', (b) => {
    b.cyl(0.08, 0.13, 0.6, PAL.woodDark, 0, 0, 0, { seg: 6, ao: 0.15 });
    b.ico(0.52, 0x62b846, 0, 0.98, 0, { sy: 0.92, gy: 0.35, fall: 0.9, ao: 0.4 });
    b.ico(0.36, 0x7ccd58, 0.3, 1.24, 0.08, { gy: 0.35, fall: 0.9, ao: 0.25 });
    b.ico(0.34, 0x58ac40, -0.27, 1.12, -0.14, { gy: 0.35, fall: 0.9, ao: 0.3 });
    return b.geometry();
  }),
  blossom: () => geo('blossom', (b) => {
    b.cyl(0.08, 0.13, 0.6, PAL.woodDark, 0, 0, 0, { seg: 6, ao: 0.15 });
    b.ico(0.52, 0xf6a8c2, 0, 0.98, 0, { sy: 0.92, gy: 0.35, fall: 0.9, ao: 0.3 });
    b.ico(0.36, 0xffc6d8, 0.3, 1.24, 0.08, { gy: 0.35, fall: 0.9, ao: 0.2 });
    b.ico(0.34, 0xf091b0, -0.27, 1.12, -0.14, { gy: 0.35, fall: 0.9, ao: 0.25 });
    return b.geometry();
  }),
  pine: () => geo('pine', (b) => {
    b.cyl(0.07, 0.1, 0.4, PAL.woodDark, 0, 0, 0, { seg: 6, ao: 0.15 });
    b.cone(0.58, 0.85, 0x3f8f4e, 0, 0.3, 0, { seg: 7, gy: 0.3, fall: 1, ao: 0.35 });
    b.cone(0.45, 0.75, 0x4aa05a, 0, 0.8, 0, { seg: 7, ao: 0.1 });
    b.cone(0.32, 0.65, 0x56b066, 0, 1.28, 0, { seg: 7, ao: 0 });
    return b.geometry();
  }),
  palm: () => geo('palm', (b) => {
    for (let i = 0; i < 6; i++) b.cyl(0.075 - i * 0.005, 0.09 - i * 0.005, 0.34, 0xb98a5a, Math.sin(i * 0.5) * 0.06 + i * 0.03, i * 0.32, 0, { seg: 6, ao: i ? 0 : 0.25 });
    const topX = 0.18, topY = 1.95;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.sph(0.4, 0x4cae52, topX + Math.cos(a) * 0.34, topY - 0.05, Math.sin(a) * 0.34, { sx: 1.2, sy: 0.13, sz: 0.34, ry: -a, rz: -0.38, ao: 0 });
    }
    b.sph(0.1, 0x8a5a2b, topX - 0.06, topY - 0.15, 0.07, { ao: 0 });
    b.sph(0.1, 0x8a5a2b, topX + 0.07, topY - 0.15, -0.05, { ao: 0 });
    return b.geometry();
  }),
  bush: () => geo('bush', (b) => {
    b.ico(0.34, 0x5fb447, 0, 0.26, 0, { sy: 0.8, gy: 0, fall: 0.6, ao: 0.4 });
    b.ico(0.24, 0x74c455, 0.26, 0.2, 0.1, { sy: 0.8, ao: 0.35 });
    b.ico(0.22, 0x54a83f, -0.22, 0.2, -0.1, { sy: 0.8, ao: 0.35 });
    return b.geometry();
  }),
  rock: () => geo('rock', (b) => {
    b.ico(0.42, 0xa8adb7, 0, 0.26, 0, { detail: 0, sy: 0.72, sx: 1.15, ry: 0.5, gy: 0, fall: 0.5, ao: 0.4 });
    b.ico(0.26, 0xb9bec8, 0.34, 0.14, 0.18, { detail: 0, sy: 0.7, ry: 1.2, ao: 0.3 });
    b.ico(0.2, 0x959aa6, -0.3, 0.1, -0.2, { detail: 0, sy: 0.7, ry: 2.1, ao: 0.3 });
    return b.geometry();
  }),
  ore: () => geo('ore', (b) => {
    b.ico(0.42, 0x8f95a3, 0, 0.26, 0, { detail: 0, sy: 0.72, sx: 1.15, ry: 0.5, ao: 0.4 });
    b.ico(0.24, 0x9aa0ad, 0.32, 0.14, 0.2, { detail: 0, sy: 0.7, ry: 1.2, ao: 0.3 });
    b.box(0.1, 0.18, 0.1, 0xd7e6f2, 0.08, 0.34, 0.26, 0.4, { ao: 0 });
    b.box(0.08, 0.14, 0.08, 0xc3d9ec, -0.18, 0.3, 0.24, 1.1, { ao: 0 });
    b.box(0.09, 0.16, 0.09, 0xd7e6f2, 0.3, 0.24, -0.18, 0.2, { ao: 0 });
    return b.geometry();
  }),
  stump: () => geo('stump', (b) => {
    b.cyl(0.18, 0.22, 0.26, PAL.woodDark, 0, 0, 0, { seg: 8, ao: 0.3 });
    b.cyl(0.15, 0.15, 0.02, 0xdcb98a, 0, 0.26, 0, { seg: 8, ao: 0 });
    return b.geometry();
  }),
  log: () => geo('log', (b) => {
    b.cyl(0.11, 0.11, 0.7, PAL.wood, 0, 0.11, 0.1, { seg: 8, rz: Math.PI / 2, ry: 0.3, ao: 0.3 });
    b.cyl(0.11, 0.11, 0.7, PAL.woodLight, 0.02, 0.11, -0.12, { seg: 8, rz: Math.PI / 2, ry: -0.2, ao: 0.3 });
    b.cyl(0.11, 0.11, 0.7, PAL.wood, 0, 0.3, 0, { seg: 8, rz: Math.PI / 2, ry: 0.05, ao: 0.1 });
    return b.geometry();
  }),
  crate: () => geo('crate', (b) => {
    b.rbox(0.56, 0.5, 0.56, PAL.woodLight, 0, 0, 0, 0, { r: 0.04, ao: 0.3 });
    b.box(0.6, 0.06, 0.06, PAL.wood, 0, 0.08, 0.28, 0, { ao: 0 });
    b.box(0.6, 0.06, 0.06, PAL.wood, 0, 0.38, 0.28, 0, { ao: 0 });
    b.box(0.06, 0.5, 0.06, PAL.wood, 0.28, 0, 0.28, 0, { ao: 0 });
    b.box(0.06, 0.5, 0.06, PAL.wood, -0.28, 0, 0.28, 0, { ao: 0 });
    return b.geometry();
  }),
  bricks: () => geo('bricks', (b) => {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.rbox(0.3, 0.12, 0.16, i % 2 ? 0xc9573f : 0xd2654a, -0.17 + i * 0.17 + (j % 2) * 0.05, j * 0.12, 0, 0, { r: 0.015, ao: 0.2 });
    b.rbox(0.3, 0.12, 0.16, 0xc9573f, 0, 0.24, 0, 0.15, { r: 0.015, ao: 0 });
    return b.geometry();
  }),
  barrel: () => geo('barrel', (b) => {
    b.cyl(0.2, 0.2, 0.46, 0xc47a3a, 0, 0, 0, { seg: 9, ao: 0.3 });
    b.cyl(0.21, 0.21, 0.05, PAL.metalDark, 0, 0.1, 0, { seg: 9, ao: 0 });
    b.cyl(0.21, 0.21, 0.05, PAL.metalDark, 0, 0.32, 0, { seg: 9, ao: 0 });
    return b.geometry();
  }),
  hay: () => geo('hay', (b) => {
    b.cyl(0.3, 0.3, 0.5, 0xe5c25a, 0, 0.3, 0, { seg: 10, rz: Math.PI / 2, ao: 0.3 });
    b.cyl(0.305, 0.305, 0.04, 0xcfa43a, 0.12, 0.3, 0, { seg: 10, rz: Math.PI / 2, ao: 0 });
    return b.geometry();
  }),
  pumpkin: () => geo('pumpkin', (b) => {
    b.sph(0.22, 0xf08a1c, 0, 0.17, 0, { sy: 0.75, ao: 0.3 });
    b.cyl(0.03, 0.04, 0.1, 0x4f7a2e, 0, 0.28, 0, { seg: 5, ao: 0 });
    return b.geometry();
  }),
  bench: () => geo('bench', (b) => {
    b.rbox(1.0, 0.07, 0.34, PAL.woodLight, 0, 0.3, 0, 0, { r: 0.02, ao: 0 });
    b.rbox(1.0, 0.3, 0.06, PAL.wood, 0, 0.36, -0.15, 0, { r: 0.02, ao: 0 });
    b.box(0.06, 0.3, 0.3, PAL.metalDark, -0.42, 0, 0, 0, { ao: 0.3 });
    b.box(0.06, 0.3, 0.3, PAL.metalDark, 0.42, 0, 0, 0, { ao: 0.3 });
    return b.geometry();
  }),
  lampPost: () => geo('lampPost', (b) => {
    b.cyl(0.075, 0.09, 0.14, PAL.metalDark, 0, 0, 0, { seg: 8, ao: 0.2 });
    b.cyl(0.035, 0.05, 1.45, 0x4a5362, 0, 0.14, 0, { seg: 8, ao: 0.25 });
    b.rbox(0.26, 0.07, 0.26, 0x4a5362, 0, 1.55, 0, 0, { r: 0.02, ao: 0 });
    b.pyramid(0.22, 0.14, 0x4a5362, 0, 1.78, 0, 0, { ao: 0 });
    return b.geometry();
  }),
  fence: () => geo('fence', (b) => {
    b.box(0.07, 0.5, 0.07, PAL.white, -0.46, 0, 0, 0, { ao: 0.25 });
    b.box(1.0, 0.07, 0.04, PAL.white, 0, 0.14, 0, 0, { ao: 0.1 });
    b.box(1.0, 0.07, 0.04, PAL.white, 0, 0.34, 0, 0, { ao: 0 });
    return b.geometry();
  }),
  mailbox: () => geo('mailbox', (b) => {
    b.box(0.06, 0.4, 0.06, PAL.woodDark, 0, 0, 0, 0, { ao: 0.2 });
    b.rbox(0.26, 0.2, 0.18, PAL.blue, 0, 0.4, 0, 0, { r: 0.05, ao: 0 });
    b.box(0.04, 0.12, 0.02, PAL.red, 0.14, 0.5, 0, 0, { ao: 0 });
    return b.geometry();
  }),
  tuft: () => geo('tuft', (b) => {
    b.cone(0.03, 0.2, 0x5fb447, 0, 0, 0, { seg: 4, ao: 0.2 });
    b.cone(0.03, 0.26, 0x74c455, 0.05, 0, 0.02, { seg: 4, ao: 0.2 });
    b.cone(0.03, 0.16, 0x58ac40, -0.04, 0, -0.03, { seg: 4, ao: 0.2 });
    return b.geometry();
  }),
  bloom: () => geo('bloom', (b) => {
    b.sph(0.085, 0xffffff, 0, 0.26, 0, { sy: 0.7, ws: 7, hs: 5, ao: 0 });
    return b.geometry();
  }),
  fruitCluster: () => geo('fruitCluster', (b) => {
    b.sph(0.075, 0xffffff, 0.3, 1.05, 0.28, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.075, 0xffffff, -0.28, 0.95, 0.3, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.075, 0xffffff, 0.05, 1.3, 0.34, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.075, 0xffffff, -0.36, 1.12, -0.12, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.075, 0xffffff, 0.34, 1.2, -0.22, { ws: 6, hs: 5, ao: 0 });
    return b.geometry();
  }),
  cropLeaf: () => geo('cropLeaf', (b) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.cone(0.05, 0.3, i % 2 ? 0x5fbf48 : 0x72cf55, Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, { seg: 4, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35, ao: 0.2 });
    }
    return b.geometry();
  }),
  cropFruit: () => geo('cropFruit', (b) => {
    b.sph(0.085, 0xffffff, 0.08, 0.1, 0.04, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.085, 0xffffff, -0.07, 0.1, 0.07, { ws: 6, hs: 5, ao: 0 });
    b.sph(0.085, 0xffffff, 0.0, 0.1, -0.09, { ws: 6, hs: 5, ao: 0 });
    return b.geometry();
  }),
  tent: () => geo('tent', (b) => {
    b.gable(1.2, 1.0, 0.7, 0xe94f4f, 0, 0.5, 0, 0, { ao: 0 });
    b.box(0.06, 0.55, 0.06, PAL.wood, -0.5, 0, 0.42, 0, { ao: 0.1 });
    b.box(0.06, 0.55, 0.06, PAL.wood, 0.5, 0, 0.42, 0, { ao: 0.1 });
    b.box(1.1, 0.35, 0.5, PAL.woodLight, 0, 0, -0.1, 0, { ao: 0.3 });
    return b.geometry();
  })
};

function lampGlowGeo(r) {
  const g = new THREE.PlaneGeometry(r * 2, r * 2);
  g.rotateX(-Math.PI / 2);
  return g;
}
function bulbGeo() { const g = new THREE.SphereGeometry(0.11, 8, 6); g.translate(0, 1.54, 0); return g; }

let glowMat = null;
export function lampGlowMaterial() {
  if (!glowMat) glowMat = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  return glowMat;
}

// kind -> [geometryFn, material, capacity, castShadow]
const KINDS = {
  oak: [G.oak, M.veg, 260, true], blossom: [G.blossom, M.veg, 120, true], pine: [G.pine, M.veg, 200, true], palm: [G.palm, M.veg, 80, true],
  bush: [G.bush, M.veg, 200, true], rock: [G.rock, M.vc, 120, true], ore: [G.ore, M.vc, 60, true], stump: [G.stump, M.vc, 60, true],
  log: [G.log, M.vc, 40, true], crate: [G.crate, M.vc, 60, true], bricks: [G.bricks, M.vc, 40, true], barrel: [G.barrel, M.vc, 40, true],
  hay: [G.hay, M.vc, 30, true], pumpkin: [G.pumpkin, M.vc, 60, true], bench: [G.bench, M.vc, 40, true], lampPost: [G.lampPost, M.vc, 60, true],
  fence: [G.fence, M.vc, 260, true], mailbox: [G.mailbox, M.vc, 20, true], tuft: [G.tuft, M.veg, 400, false], bloom: [G.bloom, M.vc, 400, false],
  fruitCluster: [G.fruitCluster, M.vc, 60, false], cropLeaf: [G.cropLeaf, M.veg, 120, false], cropFruit: [G.cropFruit, M.vc, 120, false],
  tent: [G.tent, M.vc, 20, true]
};

export function propGeometry(kind) { return KINDS[kind][0](); }

// compound props are made of several instanced parts
const PARTS = {
  flower: [['tuft'], ['bloom', true]],
  lamp: [['lampPost'], ['lampBulb'], ['lampGlow']],
  fruittree: [['oak'], ['fruitCluster', true]],
  crop: [['cropLeaf'], ['cropFruit', true]]
};

export class PropField {
  constructor(parent) {
    this.root = new THREE.Group();
    this.root.name = 'props';
    parent.add(this.root);
    this.pools = {};
    this.handles = new Set();
    this.tweens = [];
    this.lampGlows = [];
  }
  pool(kind) {
    let p = this.pools[kind];
    if (p) return p;
    if (kind === 'lampBulb') p = new InstancePool(this.root, bulbGeo(), M.bulb, 80, { cast: false });
    else if (kind === 'lampGlow') p = new InstancePool(this.root, lampGlowGeo(1.7), lampGlowMaterial(), 80, { cast: false, receive: false, order: 5 });
    else {
      const k = KINDS[kind];
      if (!k) throw new Error('unknown prop kind ' + kind);
      p = new InstancePool(this.root, k[0](), k[1], k[2], { cast: k[3] });
    }
    this.pools[kind] = p;
    return p;
  }
  // add a (possibly compound) prop at x,z. o: {y, ry, s, color}
  add(kind, x, z, o = {}) {
    const y = o.y || 0, ry = o.ry || 0, s = o.s || 1;
    const names = PARTS[kind] || [[kind]];
    const h = { kind, x, y, z, ry, s, vis: true, parts: [], ud: o.ud || null };
    for (const [pk, tinted] of names) {
      const pool = this.pool(pk);
      const id = pool.add(x, pk === 'lampGlow' ? 0.04 : y, z, ry, pk === 'lampGlow' ? 1 : s, tinted ? (o.color ?? 0xffffff) : null);
      if (id >= 0) h.parts.push({ pool, id, pk });
      if (pk === 'lampGlow') this.lampGlows.push(h);
    }
    this.handles.add(h);
    // blossom trees only bloom in spring: a plain tree takes their place the rest of the year
    if (kind === 'blossom' && !o.noTwin) { h.twin = this.add('oak', x, z, { y, ry, s, noTwin: true }); this.setVisible(h.twin, false); }
    return h;
  }
  setBlossom(on) {
    for (const h of this.handles) if (h.kind === 'blossom' && h.twin) { this.setVisible(h, on); this.setVisible(h.twin, !on); }
  }
  setVisible(h, v) { h.vis = v; for (const p of h.parts) if (p.pk !== 'fruitCluster' && p.pk !== 'cropFruit' && p.pk !== 'bloom') p.pool.setVisible(p.id, v); }
  setPartVisible(h, pk, v) { for (const p of h.parts) if (p.pk === pk) p.pool.setVisible(p.id, v); }
  setPartColor(h, pk, color) { for (const p of h.parts) if (p.pk === pk) p.pool.setColor(p.id, color); }
  setScale(h, s, sx = 1, sy = 1) { h.s = s; for (const p of h.parts) if (p.pk !== 'lampGlow') p.pool.setScale(p.id, s, sx, sy); }
  move(h, x, z, ry) { h.x = x; h.z = z; if (ry !== undefined) h.ry = ry; for (const p of h.parts) p.pool.set(p.id, x, p.pk === 'lampGlow' ? 0.04 : h.y, z, h.ry); }
  remove(h) { if (h.twin) { this.remove(h.twin); h.twin = null; } for (const p of h.parts) p.pool.remove(p.id); this.handles.delete(h); h.parts.length = 0; }
  // scale pop-in (after planting / spawning) and shake (when hit)
  pop(h, dur = 0.5, base = h.s) { this.tweens.push({ h, t: 0, dur, type: 'pop', base }); this.setScale(h, 0.01); }
  shake(h, dur = 0.25) { this.tweens.push({ h, t: 0, dur, type: 'shake', base: h.s }); }
  update(dt) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      if (tw.type === 'pop') this.setScale(tw.h, Math.max(0.01, tw.base * easeOutBack(k)));
      else {
        const w = Math.sin(k * Math.PI * 4) * (1 - k) * 0.16;
        this.setScale(tw.h, tw.base, 1 + w, 1 - w * 0.6);
        if (k >= 1) this.setScale(tw.h, tw.base);
      }
      if (k >= 1) this.tweens.splice(i, 1);
    }
    for (const k in this.pools) this.pools[k].flush();
  }
  setNight(n) { lampGlowMaterial().opacity = n * 0.9; M.bulb.emissiveIntensity = n * 1.6; }
  dispose() { for (const k in this.pools) this.pools[k].dispose(); this.pools = {}; this.handles.clear(); this.root.parent && this.root.parent.remove(this.root); }
}

