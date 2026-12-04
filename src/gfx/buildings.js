// Procedural miniature buildings. Local coords: footprint centred at origin, door on +z, y up (floor top = FY).
// A Model has layers (base/body/inside/roof/deco) that pop in during construction, cutaway wall groups for enterable
// buildings, collision blocks, interaction spots and instanced-prop requests.
import * as THREE from 'three';
import { Batch, M, PAL, windowMat, labelMesh } from './mat.js';
import { BUILDINGS } from '../data/buildings.js';
import { rng } from '../core/util.js';
import { makeCivic } from './buildings2.js';

export const FY = 0.18;

const WALLS = [PAL.cream, PAL.peach, PAL.mint, PAL.sky, PAL.pink, PAL.butter, PAL.lilac, PAL.coral];
const ROOFS = [PAL.roofRed, PAL.roofBrown, PAL.roofTeal, PAL.roofBlue, PAL.roofGreen, PAL.roofOrange];

export class Model {
  constructor(type, level, seed) {
    const def = BUILDINGS[type];
    this.type = type; this.def = def; this.level = level; this.seed = seed;
    this.w = def.w; this.d = def.d;
    this.rnd = rng(seed * 7919 + 13);
    this.group = new THREE.Group();
    this.layers = {};
    for (const k of ['base', 'body', 'inside', 'roof', 'deco']) { this.layers[k] = new THREE.Group(); this.layers[k].name = k; this.group.add(this.layers[k]); }
    this.walls = [];       // {obj, nx, nz}
    this.blocks = [];      // {x,z,w,d}
    this.spots = [];       // interaction spots
    this.props = [];       // {kind,x,z,ry,s,ud}
    this.plots = [];       // farm plots
    this.anim = [];        // fn(dt, t, night)
    this.smoke = [];       // chimney smoke emitters
    this.interior = null;  // {x0,z0,x1,z1} walkable interior (enterable buildings)
    this.door = { x: 0, z: this.d / 2, nx: 0, nz: 1 };
    this.winMat = windowMat();
    this.height = 3;
    this.stageObjs = {};
  }
  block(x, z, w, d) { this.blocks.push({ x, z, w, d }); }
  spot(id, x, z, o = {}) { this.spots.push(Object.assign({ id, x, z, r: 1.1 }, o)); }
  add(layer, obj) { this.layers[layer].add(obj); return obj; }
  addBatch(layer, b, mat = M.vc, opts) { if (b.empty) return null; const m = b.mesh(mat, opts); this.layers[layer].add(m); return m; }
  sign(text, emoji, x, y, z, w, bg, fg, ry = 0) {
    const s = labelMesh(text, emoji, w, bg, fg);
    s.position.set(x, y, z); s.rotation.y = ry;
    this.layers.deco.add(s);
    return s;
  }
}

// ---- wall segment builder (cutaway-able) ----
// axis 'x' = runs along x (N/S walls), 'z' = along z (E/W). door: {off,w,h} gap centred at `off` along the wall.
function makeWall(m, o) {
  const { len, h, t, axis, color, trim } = o;
  const b = new Batch(), wb = new Batch();
  const along = (a, y, th, hh, w) => axis === 'x' ? [w, hh, th] : [th, hh, w];
  const place = (a, w) => axis === 'x' ? [a, 0] : [0, a];
  const piece = (a0, a1, y0, y1) => {
    if (a1 - a0 < 0.01) return;
    const [bw, bh, bd] = along(0, 0, t, y1 - y0, a1 - a0);
    const [px, pz] = place((a0 + a1) / 2);
    b.rbox(bw, bh, bd, color, px, y0, pz, 0, { r: 0.04, ao: 0.28, fall: 0.8 });
  };
  const door = o.door;
  if (door) {
    piece(-len / 2, door.off - door.w / 2, 0, h);
    piece(door.off + door.w / 2, len / 2, 0, h);
    piece(door.off - door.w / 2, door.off + door.w / 2, door.h, h);
    // door frame
    const [fw, fh, fd] = along(0, 0, t + 0.06, 0.08, door.w + 0.16);
    const [px, pz] = place(door.off);
    b.box(fw, 0.1, fd, trim, px, door.h - 0.1, pz, 0, { ao: 0 });
    void fh;
  } else piece(-len / 2, len / 2, 0, h);
  // plinth
  const [pw, ph, pd] = along(0, 0, t + 0.05, 0.22, len);
  const [qx, qz] = place(0);
  b.box(pw, ph, pd, o.plinth ?? trim, qx, 0, qz, 0, { ao: 0.1 });
  // windows
  for (const off of o.wins || []) {
    const ww = o.winW ?? 0.8, wh = o.winH ?? 0.8, wy = o.winY ?? 1.1;
    const [fw, fh, fd] = along(0, 0, t + 0.05, wh + 0.14, ww + 0.14);
    const [px, pz] = place(off);
    b.box(fw, fh, fd, PAL.trim, px, wy - 0.07, pz, 0, { ao: 0 });
    const [gw, gh, gd] = along(0, 0, t + 0.09, wh, ww);
    wb.box(gw, gh, gd, 0xffffff, px, wy, pz, 0, { ao: 0 });
    // mullion cross
    const [mw, mh, md] = axis === 'x' ? [0.04, wh, t + 0.11] : [t + 0.11, wh, 0.04];
    b.box(mw, mh, md, PAL.trim, px, wy, pz, 0, { ao: 0 });
    const [mw2, mh2, md2] = axis === 'x' ? [ww, 0.04, t + 0.11] : [t + 0.11, 0.04, ww];
    b.box(mw2, mh2, md2, PAL.trim, px, wy + wh / 2, pz, 0, { ao: 0 });
  }
  const g = new THREE.Group();
  const bm = b.mesh(M.vc); if (bm.isMesh) g.add(bm);
  const wm = wb.mesh(m.winMat, { cast: false }); if (wm.isMesh) g.add(wm);
  g.position.set(o.cx, FY, o.cz);
  m.layers.body.add(g);
  m.walls.push({ obj: g, nx: o.nx, nz: o.nz, base: g.scale.y });
  return g;
}

// full four-wall shell with a door on +z. returns interior geometry numbers
function enterableShell(m, o) {
  const { w, d, h } = o, t = o.t ?? 0.4;
  const doorX = o.doorX ?? 0, doorW = o.doorW ?? 1.4, doorH = o.doorH ?? 1.65;
  const wallC = o.wall, trim = o.trim ?? PAL.trim;
  // foundation + interior floor
  const bb = new Batch();
  bb.rbox(w + 0.34, 0.16, d + 0.34, PAL.concrete, 0, 0, 0, 0, { r: 0.05, ao: 0.1 });
  bb.box(w - t * 2 + 0.02, 0.025, d - t * 2 + 0.02, o.floor ?? PAL.woodLight, 0, 0.16, 0, 0, { ao: 0 });
  m.addBatch('base', bb);
  // walls
  const wx = (n, span) => { const a = []; const c = Math.max(1, Math.round(span / 2.1)); for (let i = 0; i < c; i++) a.push((-span / 2) + (span / c) * (i + 0.5)); return a; };
  makeWall(m, { cx: 0, cz: -d / 2 + t / 2, len: w, h, t, axis: 'x', color: wallC, trim, nx: 0, nz: -1, wins: o.noBackWin ? [] : wx(0, w - 1.2), winY: o.winY, winW: o.winW, winH: o.winH });
  const sw = wx(0, w - 1.2).filter((a) => Math.abs(a - doorX) > doorW / 2 + 0.7 + (o.winW ?? 0.8) / 2);
  makeWall(m, { cx: 0, cz: d / 2 - t / 2, len: w, h, t, axis: 'x', color: wallC, trim, nx: 0, nz: 1, door: { off: doorX, w: doorW, h: doorH }, wins: o.frontWins ?? sw, winY: o.winY, winW: o.winW, winH: o.winH });
  makeWall(m, { cx: w / 2 - t / 2, cz: 0, len: d - t * 2, h, t, axis: 'z', color: wallC, trim, nx: 1, nz: 0, wins: wx(0, d - 1.4).slice(0, 2), winY: o.winY, winW: o.winW, winH: o.winH });
  makeWall(m, { cx: -w / 2 + t / 2, cz: 0, len: d - t * 2, h, t, axis: 'z', color: wallC, trim, nx: -1, nz: 0, wins: wx(0, d - 1.4).slice(0, 2), winY: o.winY, winW: o.winW, winH: o.winH });
  // collision
  m.block(0, -d / 2 + t / 2, w, t);
  m.block((-w / 2 + (doorX - doorW / 2)) / 2 + (-w / 2 + (doorX - doorW / 2)) / 2 * 0 - 0, d / 2 - t / 2, (doorX - doorW / 2) - (-w / 2), t);
  m.block(((doorX + doorW / 2) + w / 2) / 2, d / 2 - t / 2, w / 2 - (doorX + doorW / 2), t);
  m.block(w / 2 - t / 2, 0, t, d - t * 2);
  m.block(-w / 2 + t / 2, 0, t, d - t * 2);
  m.interior = { x0: -w / 2 + t, z0: -d / 2 + t, x1: w / 2 - t, z1: d / 2 - t };
  m.door = { x: doorX, z: d / 2, nx: 0, nz: 1 };
  // open door leaf + mat + step
  const db = new Batch();
  db.box(0.06, doorH - 0.05, doorW * 0.82, PAL.woodDark, doorX - doorW / 2 + 0.05, 0, d / 2 + doorW * 0.42, 0, { ao: 0 });
  db.rbox(doorW + 0.3, 0.05, 0.7, 0xb8523f, doorX, 0.0, d / 2 + 0.55, 0, { r: 0.02, ao: 0 });
  db.rbox(doorW + 0.5, 0.1, 0.4, PAL.concrete, doorX, 0, d / 2 + 0.2, 0, { r: 0.03, ao: 0.1 });
  m.addBatch('deco', db);
  return { t, doorX, doorW };
}

// ---- roofs ----
function gableRoof(m, w, d, hgt, color, o = {}) {
  const b = new Batch();
  const oh = o.overhang ?? 0.45, y = FY + (o.eave ?? 2.1);
  b.gable(w + oh * 2, d + oh * 1.6, hgt, color, 0, y, 0, 0, { ao: 0 });
  b.box(w + oh * 2 + 0.05, 0.1, 0.1, 0x5a3a2a, 0, y + hgt - 0.05, 0, 0, { ao: 0 });  // ridge cap
  b.box(w + oh * 2 + 0.02, 0.1, 0.12, PAL.trim, 0, y - 0.05, (d + oh * 1.6) / 2, 0, { ao: 0 });
  b.box(w + oh * 2 + 0.02, 0.1, 0.12, PAL.trim, 0, y - 0.05, -(d + oh * 1.6) / 2, 0, { ao: 0 });
  if (o.chimney !== false) {
    b.rbox(0.4, 0.9, 0.4, 0xb25a45, w * 0.28, y + 0.2, -d * 0.12, 0, { r: 0.03, ao: 0.15, gy: y, fall: 0.5 });
    b.box(0.5, 0.08, 0.5, 0x7a4a3a, w * 0.28, y + 1.1, -d * 0.12, 0, { ao: 0 });
    m.smoke.push({ x: w * 0.28, y: y + 1.2, z: -d * 0.12 });
  }
  m.addBatch('roof', b);
  return y;
}
function flatRoof(m, w, d, y, color = 0xaeb4be, parapet = 0.35) {
  const b = new Batch();
  const pc = 0xe4ddd0;
  b.rbox(w + 0.3, 0.2, d + 0.3, color, 0, y, 0, 0, { r: 0.05, ao: 0 });
  b.rbox(w + 0.3, parapet, 0.18, pc, 0, y + 0.2, (d + 0.3) / 2 - 0.09, 0, { r: 0.03, ao: 0 });
  b.rbox(w + 0.3, parapet, 0.18, pc, 0, y + 0.2, -(d + 0.3) / 2 + 0.09, 0, { r: 0.03, ao: 0 });
  b.rbox(0.18, parapet, d + 0.3, pc, (w + 0.3) / 2 - 0.09, y + 0.2, 0, 0, { r: 0.03, ao: 0 });
  b.rbox(0.18, parapet, d + 0.3, pc, -(w + 0.3) / 2 + 0.09, y + 0.2, 0, 0, { r: 0.03, ao: 0 });
  m.addBatch('roof', b);
}
function awning(b, x, y, z, w, c1, c2, depth = 0.7, n = 6) {
  const sw = w / n;
  for (let i = 0; i < n; i++) b.box(sw, 0.06, depth, i % 2 ? c1 : c2, x - w / 2 + sw * (i + 0.5), y - 0.04 * 0, z, 0, { ao: 0, rx: 0.32 });
  b.box(w, 0.1, 0.05, c1, x, y - 0.12, z + depth / 2 + 0.02, 0, { ao: 0 });
}

// ---- furniture helpers (all in the `inside` layer) ----
const F = {
  bed(b, x, z, c = 0x7aa6e0) {
    b.rbox(1.5, 0.28, 2.1, PAL.woodDark, x, FY, z, 0, { r: 0.03, ao: 0.2 });
    b.rbox(1.38, 0.2, 1.95, 0xffffff, x, FY + 0.24, z + 0.02, 0, { r: 0.07, ao: 0.1 });
    b.rbox(1.4, 0.16, 1.1, c, x, FY + 0.34, z + 0.45, 0, { r: 0.06, ao: 0 });
    b.rbox(0.55, 0.12, 0.38, 0xfff7e8, x - 0.34, FY + 0.38, z - 0.78, 0, { r: 0.05, ao: 0 });
    b.rbox(0.55, 0.12, 0.38, 0xfff7e8, x + 0.34, FY + 0.38, z - 0.78, 0, { r: 0.05, ao: 0 });
    b.rbox(1.55, 0.7, 0.1, PAL.woodDark, x, FY, z - 1.05, 0, { r: 0.03, ao: 0.1 });
  },
  crib(b, x, z) {
    b.rbox(0.95, 0.12, 1.3, PAL.woodLight, x, FY + 0.35, z, 0, { r: 0.03, ao: 0 });
    b.rbox(0.85, 0.12, 1.2, 0xffe8f0, x, FY + 0.44, z, 0, { r: 0.05, ao: 0 });
    for (let i = -4; i <= 4; i++) { b.box(0.03, 0.5, 0.03, PAL.white, x + i * 0.105, FY + 0.45, z + 0.62, 0, { ao: 0 }); b.box(0.03, 0.5, 0.03, PAL.white, x + i * 0.105, FY + 0.45, z - 0.62, 0, { ao: 0 }); }
    for (let i = -5; i <= 5; i++) { b.box(0.03, 0.5, 0.03, PAL.white, x - 0.46, FY + 0.45, z + i * 0.11, 0, { ao: 0 }); b.box(0.03, 0.5, 0.03, PAL.white, x + 0.46, FY + 0.45, z + i * 0.11, 0, { ao: 0 }); }
    b.box(1.0, 0.04, 0.04, PAL.white, x, FY + 0.95, z + 0.62, 0, { ao: 0 }); b.box(1.0, 0.04, 0.04, PAL.white, x, FY + 0.95, z - 0.62, 0, { ao: 0 });
    for (const sx of [-0.45, 0.45]) for (const sz of [-0.62, 0.62]) b.box(0.07, 0.6, 0.07, PAL.woodLight, x + sx, FY, z + sz, 0, { ao: 0.2 });
  },
  wardrobe(b, x, z, ry = 0, c = PAL.woodLight) {
    b.rbox(0.55, 1.5, 1.3, c, x, FY, z, ry, { r: 0.04, ao: 0.25, fall: 1.2 });
    b.box(0.03, 1.3, 0.02, PAL.woodDark, x + 0.28, FY + 0.1, z, ry, { ao: 0 });
    b.sph(0.03, PAL.metal, x + 0.29, FY + 0.8, z - 0.08, { ao: 0 }); b.sph(0.03, PAL.metal, x + 0.29, FY + 0.8, z + 0.08, { ao: 0 });
  },
  table(b, x, z, w = 1.3, d = 0.85, c = PAL.woodLight) {
    b.rbox(w, 0.08, d, c, x, FY + 0.62, z, 0, { r: 0.03, ao: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.07, 0.62, 0.07, PAL.woodDark, x + sx * (w / 2 - 0.08), FY, z + sz * (d / 2 - 0.08), 0, { ao: 0.2 });
  },
  chair(b, x, z, ry = 0, c = 0xe5875a) {
    b.rbox(0.42, 0.07, 0.42, c, x, FY + 0.36, z, ry, { r: 0.03, ao: 0 });
    const s = Math.sin(ry), co = Math.cos(ry);
    b.rbox(0.42, 0.3, 0.06, c, x - s * 0.18, FY + 0.4, z - co * 0.18, ry, { r: 0.02, ao: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.05, 0.36, 0.05, PAL.woodDark, x + sx * 0.17, FY, z + sz * 0.17, 0, { ao: 0.2 });
  },
  sofa(b, x, z, ry = 0, c = 0xe87a8c, w = 1.7) {
    b.rbox(w, 0.34, 0.74, c, x, FY, z, ry, { r: 0.08, ao: 0.2 });
    const s = Math.sin(ry), co = Math.cos(ry);
    b.rbox(w, 0.38, 0.2, c, x - s * 0.28, FY + 0.2, z - co * 0.28, ry, { r: 0.07, ao: 0.1 });
    b.rbox(0.2, 0.42, 0.74, c, x + co * (w / 2 - 0.1), FY + 0.06, z - s * (w / 2 - 0.1), ry, { r: 0.06, ao: 0.1 });
    b.rbox(0.2, 0.42, 0.74, c, x - co * (w / 2 - 0.1), FY + 0.06, z + s * (w / 2 - 0.1), ry, { r: 0.06, ao: 0.1 });
    b.rbox(0.4, 0.3, 0.12, 0xffe08a, x + co * 0.4 - s * 0.16, FY + 0.34, z - s * 0.4 - co * 0.16, ry, { r: 0.05, ao: 0 });
  },
  tv(b, x, z) {
    b.rbox(1.3, 0.45, 0.42, PAL.woodDark, x, FY, z, 0, { r: 0.03, ao: 0.2 });
    b.rbox(1.0, 0.62, 0.07, 0x1d2430, x, FY + 0.5, z, 0, { r: 0.03, ao: 0 });
    b.box(0.92, 0.54, 0.02, 0x3b6a9a, x, FY + 0.54, z + 0.04, 0, { ao: 0 });
  },
  rug(b, x, z, w, d, c) { b.rbox(w, 0.025, d, c, x, FY + 0.02, z, 0, { r: 0.012, ao: 0 }); },
  counter(b, x, z, w, d, ry = 0, c = 0xf3efe6, top = 0x8d7a66, h = 0.78) {
    b.rbox(w, h, d, c, x, FY, z, ry, { r: 0.03, ao: 0.22 });
    b.rbox(w + 0.04, 0.06, d + 0.04, top, x, FY + h, z, ry, { r: 0.02, ao: 0 });
  },
  stove(b, x, z) {
    b.rbox(0.6, 0.8, 0.6, PAL.metal, x, FY, z, 0, { r: 0.03, ao: 0.2 });
    b.cyl(0.11, 0.11, 0.025, 0x2c2f38, x - 0.12, FY + 0.8, z - 0.1, { seg: 8, ao: 0 }); b.cyl(0.11, 0.11, 0.025, 0x2c2f38, x + 0.12, FY + 0.8, z + 0.1, { seg: 8, ao: 0 });
    b.cyl(0.1, 0.12, 0.14, 0xb7c0c9, x + 0.12, FY + 0.82, z + 0.1, { seg: 8, ao: 0 });
  },
  sink(b, x, z, ry = 0) {
    b.rbox(0.7, 0.78, 0.55, 0xf3efe6, x, FY, z, ry, { r: 0.03, ao: 0.2 });
    b.rbox(0.5, 0.05, 0.36, 0xcfd8e0, x, FY + 0.78, z, ry, { r: 0.02, ao: 0 });
    b.cyl(0.02, 0.02, 0.2, PAL.metal, x, FY + 0.8, z - 0.2, { seg: 5, ao: 0 });
  },
  fridge(b, x, z) {
    b.rbox(0.6, 1.4, 0.6, 0xe8eef2, x, FY, z, 0, { r: 0.06, ao: 0.2, fall: 1 });
    b.box(0.03, 0.4, 0.04, PAL.metal, x - 0.31, FY + 0.8, z + 0.1, 0, { ao: 0 }); b.box(0.03, 0.4, 0.04, PAL.metal, x - 0.31, FY + 0.3, z + 0.1, 0, { ao: 0 });
  },
  // a walk-in stall: tray, a screen at the back and the back half of the west side, and the pipe + head over the tray. The FRONT half of the west side is the doorway (she steps in there).
  shower(b, x, z) {
    b.rbox(0.95, 0.1, 0.95, 0xdce6ee, x, FY, z, 0, { r: 0.03, ao: 0 });
    b.box(0.04, 1.7, 0.04, PAL.metal, x + 0.4, FY, z - 0.4, 0, { ao: 0 });
    b.box(0.46, 0.035, 0.035, PAL.metal, x + 0.17, FY + 1.7, z - 0.4, 0, { ao: 0 });
    b.cyl(0.14, 0.14, 0.03, PAL.metal, x - 0.02, FY + 1.66, z - 0.4, { seg: 10, ao: 0 });
    b.rbox(0.95, 1.5, 0.03, 0xcfe9f6, x, FY + 0.1, z - 0.47, 0, { r: 0.01, ao: 0 });
    b.rbox(0.03, 1.5, 0.3, 0xcfe9f6, x - 0.47, FY + 0.1, z - 0.32, 0, { r: 0.01, ao: 0 });
  },
  toilet(b, x, z) {
    b.rbox(0.4, 0.36, 0.5, 0xffffff, x, FY, z, 0, { r: 0.08, ao: 0.2 });
    b.rbox(0.42, 0.34, 0.16, 0xffffff, x, FY + 0.12, z - 0.28, 0, { r: 0.05, ao: 0 });
  },
  shelf(b, x, z, w, ry = 0, d = 0.5, h = 1.3, rows = 3, rnd = Math.random) {
    b.rbox(w, h, d, 0xc9b99c, x, FY, z, ry, { r: 0.03, ao: 0.2, fall: 1 });
    const cols = [0xe5483f, 0xffd23f, 0x4caf62, 0x3e7bd6, 0xff9a3c, 0x9b6bd6, 0xf08aa4];
    const alongX = Math.abs(Math.sin(ry)) < 0.5;
    for (let r = 0; r < rows; r++) for (let i = 0; i < Math.floor(w / 0.26); i++) {
      const off = -w / 2 + 0.2 + i * 0.26;
      const px = alongX ? x + off : x, pz = alongX ? z : z + off;
      b.rbox(0.18, 0.16 + rnd() * 0.06, 0.18, cols[Math.floor(rnd() * cols.length)], px, FY + 0.12 + r * 0.38, pz + (alongX ? d / 2 - 0.02 : 0), 0, { r: 0.02, ao: 0 });
    }
  },
  plant(b, x, z, s = 1) {
    b.cyl(0.14 * s, 0.1 * s, 0.22 * s, 0xc47a3a, x, FY, z, { seg: 8, ao: 0.1 });
    b.ico(0.2 * s, 0x4caf62, x, FY + 0.38 * s, z, { detail: 0, ao: 0 });
  },
  lamp(b, x, z) {
    b.cyl(0.02, 0.02, 1.2, PAL.metalDark, x, FY, z, { seg: 5, ao: 0 });
    b.cyl(0.12, 0.17, 0.2, 0xffe9a8, x, FY + 1.18, z, { seg: 8, ao: 0 });
  },
  chest(b, x, z, ry = 0) {
    b.rbox(0.8, 0.42, 0.45, 0xe5875a, x, FY, z, ry, { r: 0.04, ao: 0.2 });
    b.rbox(0.82, 0.12, 0.47, 0xc7653c, x, FY + 0.42, z, ry, { r: 0.05, ao: 0 });
    b.sph(0.14, 0xffd23f, x - 0.2, FY + 0.58, z, { ao: 0, ws: 6, hs: 4 });
    b.box(0.2, 0.2, 0.2, 0x4caf62, x + 0.2, FY + 0.54, z, 0.4, { ao: 0 });
  }
};

// ---- HOUSE ----
function makeHouse(m) {
  const { w, d } = m, lv = m.level, r = m.rnd;
  const wall = WALLS[Math.floor(r() * WALLS.length)], roofC = ROOFS[Math.floor(r() * ROOFS.length)];
  const H = 2.15;
  enterableShell(m, { w, d, h: H, wall, doorX: 0, winW: 0.9, winH: 0.85, winY: 1.0 });
  // ---- interior layout (bedroom NW, bathroom NE, kitchen E, living centre, toys SW) ----
  const b = new Batch(), crib = new Batch(), bed = new Batch();
  F.bed(bed, -2.85, -1.55); F.crib(crib, -2.85, -1.55);
  m.block(-2.85, -1.55, 1.55, 2.15);
  F.wardrobe(b, -3.34, 0.55, 0); m.block(-3.34, 0.55, 0.56, 1.3);
  F.rug(b, -2.4, 1.85, 1.9, 1.3, 0xf2a0b5); F.chest(b, -3.15, 2.2, 0); m.block(-3.15, 2.2, 0.85, 0.5);
  // bathroom partition (half-height walls) + fixtures
  b.rbox(0.18, 1.1, 2.3, PAL.trim, 0.75, FY, -1.45, 0, { r: 0.03, ao: 0.2 });
  b.rbox(1.0, 0.5, 0.18, PAL.trim, 3.1, FY, -0.3, 0, { r: 0.03, ao: 0.2 });   // a low ledge on the kitchen side: tall enough to look like a wall, low enough not to hide the person in the shower
  m.block(0.75, -1.45, 0.2, 2.3); m.block(3.1, -0.3, 1.0, 0.2);   // wall blocks sit inside ONE grid cell (0.65..0.85) so the bathroom stays 1.5 wide and walkable
  b.rbox(2.85, 0.02, 2.0, 0xcfe4f0, 2.45, FY + 0.01, -1.5, 0, { r: 0.01, ao: 0 });
  F.sink(b, 2.0, -2.3); m.block(2.0, -2.3, 0.72, 0.56);
  F.toilet(b, 2.85, -2.3); m.block(2.85, -2.3, 0.45, 0.5);
  F.shower(b, 3.1, -1.1); m.block(3.1, -1.1, 0.96, 0.96);
  // running water (visible only while somebody showers: Activities.playShower switches it on); thin translucent streaks falling from the head onto the tray
  const spray = new THREE.Group(); spray.visible = false; spray.position.set(3.08, FY + 0.1, -1.5);
  const dropGeo = new THREE.BoxGeometry(0.026, 0.3, 0.026), dropMat = new THREE.MeshBasicMaterial({ color: 0xcdeeff, transparent: true, opacity: 0.9, depthWrite: false });
  const drops = [];
  for (let i = 0; i < 44; i++) { const d = new THREE.Mesh(dropGeo, dropMat); d.userData = { a: i * 2.399, rr: 0.03 + (i % 9) * 0.03, ph: i / 44 }; spray.add(d); drops.push(d); }
  m.layers.inside.add(spray); m.fx = { shower: spray };
  m.anim.push((dt) => {
    if (!spray.visible) return;
    for (const d of drops) { const u = d.userData; u.ph = (u.ph + dt * 1.9) % 1; const k = 0.35 + u.ph * 0.9; d.position.set(Math.cos(u.a) * u.rr * k, 1.5 - u.ph * 1.38, Math.sin(u.a) * u.rr * k + u.ph * 0.12); }
  });
  // kitchen along the east wall
  F.counter(b, 3.3, 0.55, 0.6, 0.6); m.block(3.3, 0.55, 0.62, 0.62); F.stove(b, 3.3, 0.9); F.sink(b, 3.28, 1.6, Math.PI / 2); F.fridge(b, 3.3, 2.3);
  m.block(3.3, 0.9, 0.62, 0.62); m.block(3.3, 1.6, 0.62, 0.72); m.block(3.3, 2.3, 0.62, 0.62);
  // dining
  F.table(b, 1.1, 1.5, 1.2, 0.8); F.chair(b, 1.1, 0.8, 0, 0xf0a05a); F.chair(b, 1.1, 2.2, Math.PI, 0x7fc8a0); m.block(1.1, 1.5, 1.25, 0.85);
  // living room
  F.tv(b, -0.6, -2.35); m.block(-0.6, -2.35, 1.3, 0.45);
  F.rug(b, -0.6, -1.0, 2.3, 1.5, 0x8fb8e8);
  F.sofa(b, -0.6, -0.3, Math.PI, 0xe87a8c); m.block(-0.6, -0.3, 1.7, 0.75);
  F.plant(b, 0.4, -2.3, 1.1); F.lamp(b, -1.8, -2.3);
  m.block(0.4, -2.3, 0.35, 0.35);
  m.addBatch('inside', b);
  m.stageObjs.bed = m.addBatch('inside', bed); m.stageObjs.crib = m.addBatch('inside', crib);
  // toy slots (shown when owned): ball on the rug, bear on the bed, train
  const tb = new Batch();
  tb.sph(0.16, 0xe5483f, -2.0, FY + 0.18, 1.7, { ao: 0, ws: 8, hs: 6 });
  m.stageObjs.toyBall = m.addBatch('inside', tb); m.stageObjs.toyBall.visible = false;
  const bt = new Batch();
  bt.sph(0.17, 0xc99163, -2.55, FY + 0.5, -1.0, { ao: 0, ws: 8, hs: 6 }); bt.sph(0.12, 0xc99163, -2.55, FY + 0.72, -1.0, { ao: 0, ws: 8, hs: 6 });
  bt.sph(0.05, 0xc99163, -2.65, FY + 0.82, -1.0, { ao: 0, ws: 5, hs: 4 }); bt.sph(0.05, 0xc99163, -2.45, FY + 0.82, -1.0, { ao: 0, ws: 5, hs: 4 });
  m.stageObjs.toyBear = m.addBatch('inside', bt); m.stageObjs.toyBear.visible = false;
  const tt = new Batch();
  tt.rbox(0.5, 0.16, 0.2, 0x3e7bd6, -1.55, FY + 0.03, 2.2, 0.3, { r: 0.03, ao: 0 }); tt.rbox(0.2, 0.2, 0.2, 0xe5483f, -1.25, FY + 0.03, 2.1, 0.3, { r: 0.03, ao: 0 });
  m.stageObjs.toyTrain = m.addBatch('inside', tt); m.stageObjs.toyTrain.visible = false;
  // spots (local)
  m.spot('bed', -1.75, -1.1, { kind: 'bed', label: 'Sleep', icon: '🛏️', snap: { x: -2.85, z: -1.5, pose: 'sleep', face: 0 } });
  m.spot('wardrobe', -2.55, 0.55, { kind: 'wardrobe', label: 'Wardrobe', icon: '👕' });
  m.spot('toys', -1.8, 1.55, { kind: 'toys', label: 'Play with toys', icon: '🧸' });
  m.spot('sink', 2.05, -1.55, { kind: 'brush', label: 'Brush teeth', icon: '🪥' });
  m.spot('shower', 2.35, -1.0, { kind: 'shower', label: 'Take a shower', icon: '🚿' });
  m.spot('stove', 2.6, 0.9, { kind: 'cook', label: 'Cook', icon: '🍳' });
  m.spot('dishes', 2.6, 1.6, { kind: 'clean', label: 'Wash dishes', icon: '🧽' });
  m.spot('fridge', 2.6, 2.3, { kind: 'snack', label: 'Snack', icon: '🥛' });
  const chairS = { x: 1.1, z: 2.2, pose: 'sit', face: Math.PI, h: 0.43 }, chairN = { x: 1.1, z: 0.8, pose: 'sit', face: 0, h: 0.43 };
  m.spot('table', 0.35, 1.5, { kind: 'eat', label: 'Eat', icon: '🍽️', snap: chairS, seats: [chairS, chairN] });
  const sofaL = { x: -1.0, z: -0.4, pose: 'sit', face: Math.PI, h: 0.36 }, sofaR = { x: -0.2, z: -0.4, pose: 'sit', face: Math.PI, h: 0.36 };
  m.spot('sofa', -0.6, 0.55, { kind: 'relax', label: 'Relax', icon: '📺', snap: sofaL, seats: [sofaL, sofaR] });
  m.height = H + 2.4;
  // roof / upper floors by level
  let eave = H;
  if (lv >= 2) {
    const ub = new Batch();
    ub.rbox(w - 0.2, 1.6, d - 0.2, wall, 0, FY + H, 0, 0, { r: 0.06, ao: 0.25 });
    for (const x of [-2.2, 0, 2.2]) { ub.box(0.8, 0.8, 0.06, PAL.trim, x, FY + H + 0.5, (d - 0.2) / 2 + 0.01, 0, { ao: 0 }); }
    ub.rbox(w + 0.3, 0.12, 0.7, PAL.trim, 0, FY + H + 0.0, d / 2 + 0.2, 0, { r: 0.02, ao: 0 });
    ub.rbox(1.8, 0.1, 0.55, PAL.woodDark, 1.5, FY + H + 0.35, d / 2 + 0.45, 0, { r: 0.02, ao: 0 });
    const wb = new Batch();
    for (const x of [-2.2, 0, 2.2]) wb.box(0.7, 0.7, 0.07, 0xffffff, x, FY + H + 0.55, (d - 0.2) / 2 + 0.03, 0, { ao: 0 });
    m.addBatch('roof', ub); m.addBatch('roof', wb, m.winMat, { cast: false });
    eave = H + 1.6;
    m.height += 1.6;
  }
  gableRoof(m, w - (lv >= 2 ? 0.2 : 0), d - (lv >= 2 ? 0.2 : 0), 1.5 + lv * 0.1, roofC, { eave, overhang: 0.5 });
  // exterior deco
  const db = new Batch();
  for (const x of [-2.9, -1.6, 1.6, 2.9]) { db.rbox(0.8, 0.16, 0.3, 0xb8723f, x, FY, d / 2 + 0.2 + (Math.abs(x) < 2 ? 0.5 : 0), 0, { r: 0.03, ao: 0 }); db.ico(0.14, [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff][Math.abs(Math.round(x * 3)) % 4], x - 0.2, FY + 0.28, d / 2 + 0.2 + (Math.abs(x) < 2 ? 0.5 : 0), { detail: 0, ao: 0 }); db.ico(0.12, 0x4caf62, x + 0.2, FY + 0.26, d / 2 + 0.2 + (Math.abs(x) < 2 ? 0.5 : 0), { detail: 0, ao: 0 }); }
  if (lv >= 3) {
    db.rbox(2.8, 1.9, 2.4, PAL.concrete, w / 2 + 1.5, 0, 0.2, 0, { r: 0.05, ao: 0.25 });
    db.rbox(2.9, 0.15, 2.5, roofC, w / 2 + 1.5, 1.9, 0.2, 0, { r: 0.04, ao: 0 });
    db.rbox(1.9, 1.4, 0.06, PAL.metal, w / 2 + 1.5, 0, 1.43, 0, { r: 0.02, ao: 0 });
    m.block(w / 2 + 1.5, 0.2, 2.8, 2.4);
    for (let i = 0; i < 4; i++) db.rbox(0.9, 0.05, 0.6, 0x24395f, -2.5 + i * 1.0, FY + eave + 1.35 - i * 0.0, 0, 0, { r: 0.01, ao: 0 });
  }
  m.addBatch('deco', db);
  m.lit = { from: 17.5, to: 23.2, morning: [5.5, 7.5] };
}

// ---- SHOP (grocery / supermarket / mall) ----
function makeShop(m) {
  const { w, d, type } = m;
  const r = m.rnd;
  const wall = type === 'mall' ? 0xdfe6f2 : [0xfff0c9, 0xd9f0e3, 0xffe0d0, 0xdcecf8][Math.floor(r() * 4)];
  const H = type === 'mall' ? 2.6 : 2.3;
  const stripe = type === 'grocery' ? [0x4caf62, 0xffffff] : type === 'supermarket' ? [0xe5483f, 0xffffff] : [0x7a6ee0, 0xffffff];
  const doorX = type === 'grocery' ? -w * 0.2 : 0;
  enterableShell(m, { w, d, h: H, wall, doorX, doorW: 1.6, doorH: 1.7, floor: 0xcdbb98, winW: 1.5, winH: 1.0, winY: 0.8, frontWins: [w * 0.22, w * 0.38].filter((x) => Math.abs(x - doorX) > 1.8), noBackWin: false });
  // interior
  const b = new Batch();
  const rows = type === 'supermarket' || type === 'mall' ? 3 : 2;
  const x0 = -w / 2 + 1.6, shelfW = Math.min(5.2, w - 5.2);
  for (let i = 0; i < rows; i++) {
    const z = -d / 2 + 1.0 + i * 1.35;
    F.shelf(b, x0 + shelfW / 2, z, shelfW, 0, 0.5, 1.25, 3, r);
    m.block(x0 + shelfW / 2, z, shelfW + 0.05, 0.55);
  }
  F.counter(b, w / 2 - 1.3, 0.3, 0.7, 2.4, 0, 0xfaf2e2, 0x6a8f60);
  b.rbox(0.34, 0.22, 0.3, 0x2c2f38, w / 2 - 1.3, FY + 0.84, -0.4, 0, { r: 0.03, ao: 0 });
  m.block(w / 2 - 1.3, 0.3, 0.72, 2.4);
  // produce crates
  for (let i = 0; i < 3; i++) {
    const cx = -w / 2 + 0.85, cz = d / 2 - 1.0 - i * 0.85;
    b.rbox(0.8, 0.4, 0.55, PAL.woodLight, cx, FY, cz, 0, { r: 0.03, ao: 0.2 });
    const c = [0xe5483f, 0x4caf62, 0xffa530][i];
    for (let k = 0; k < 5; k++) b.sph(0.1, c, cx - 0.28 + k * 0.14, FY + 0.46, cz + ((k % 2) - 0.5) * 0.14, { ws: 6, hs: 5, ao: 0 });
    m.block(cx, cz, 0.82, 0.57);
  }
  F.plant(b, w / 2 - 0.6, d / 2 - 0.6, 1.2); m.block(w / 2 - 0.6, d / 2 - 0.6, 0.4, 0.4);
  m.addBatch('inside', b);
  m.spot('shop', w / 2 - 2.2, 0.3, { kind: 'shop', label: 'Shop', icon: '🛒', shop: BUILDINGS[type].shop, stand: { x: w / 2 - 0.5, z: 1.9 } });
  m.spot('fresh', -w / 2 + 1.9, d / 2 - 1.5, { kind: 'fresh', label: 'Fresh Pick', icon: '🍎' });
  m.spot('work', w / 2 - 0.55, 2.0, { kind: 'work', label: 'Work shift', icon: '💼', work: 'serve' });
  m.keeper = { x: w / 2 - 0.55, z: 0.5 };
  // roof: flat with signboard
  flatRoof(m, w, d, FY + H);
  const rb = new Batch();
  rb.rbox(w * 0.6, 0.7, 0.15, stripe[0], 0, FY + H + 0.5, d / 2 - 0.05, 0, { r: 0.04, ao: 0 });
  rb.box(0.1, 0.5, 0.1, PAL.metalDark, -w * 0.25, FY + H + 0.2, d / 2 - 0.1, 0, { ao: 0 }); rb.box(0.1, 0.5, 0.1, PAL.metalDark, w * 0.25, FY + H + 0.2, d / 2 - 0.1, 0, { ao: 0 });
  m.addBatch('roof', rb);
  const rs = labelMesh(BUILDINGS[type].name, BUILDINGS[type].icon, w * 0.55, '#' + stripe[0].toString(16).padStart(6, '0'), '#ffffff');
  rs.position.set(0, FY + H + 0.5 + 0.35, d / 2 + 0.04);
  m.layers.roof.add(rs);
  // awning + exterior
  const ab = new Batch();
  awning(ab, doorX, FY + H - 0.35, d / 2 + 0.45, 2.4, stripe[0], stripe[1], 0.9, 6);
  ab.rbox(2.2, 0.6, 0.5, PAL.woodLight, w * 0.25, 0, d / 2 + 0.6, 0, { r: 0.03, ao: 0.2 });
  for (let k = 0; k < 4; k++) ab.sph(0.12, [0xe5483f, 0x4caf62, 0xffa530, 0xffd23f][k], w * 0.25 - 0.8 + k * 0.5, 0.74, d / 2 + 0.6, { ws: 6, hs: 5, ao: 0 });
  m.addBatch('deco', ab);
  m.block(w * 0.25, d / 2 + 0.6, 2.2, 0.5);
  m.height = H + 1.5;
  m.lit = { open: true };
}

// ---- CAFE / RESTAURANT ----
function makeFood(m) {
  const { w, d, type } = m;
  const wall = type === 'cafe' ? 0xf7d9c4 : 0xe9c7a4;
  const H = 2.2;
  enterableShell(m, { w, d, h: H, wall, doorX: w * 0.12, doorW: 1.4, floor: 0xc79a6b, winW: 1.2, winH: 0.95, winY: 0.9 });
  const b = new Batch();
  F.counter(b, 0, -d / 2 + 0.75, w - 2.0, 0.6, 0, 0x7a4e32, 0xf0e2c8);
  m.block(0, -d / 2 + 0.75, w - 1.98, 0.62);
  b.rbox(0.5, 0.35, 0.4, 0xb7c0c9, -1.2, FY + 0.84, -d / 2 + 0.75, 0, { r: 0.04, ao: 0 });
  b.cyl(0.14, 0.14, 0.32, 0xfaf6ee, 1.0, FY + 0.84, -d / 2 + 0.75, { seg: 8, ao: 0 });
  const nT = type === 'cafe' ? 2 : 4;
  const cols = [0xf0a05a, 0x7fc8a0, 0xe87a8c, 0x7aa6e0];
  const spots = [];
  for (let i = 0; i < nT; i++) {
    const tx = -w / 2 + 1.5 + (i % 2) * (w - 3.0) * (type === 'cafe' ? 0.9 : 1), tz = -d / 2 + 2.2 + Math.floor(i / 2) * 1.8;
    F.table(b, tx, tz, 0.9, 0.9, 0xf3e3c3); F.chair(b, tx - 0.7, tz, Math.PI / 2, cols[i % 4]); F.chair(b, tx + 0.7, tz, -Math.PI / 2, cols[(i + 1) % 4]);
    b.cyl(0.08, 0.08, 0.1, 0xffffff, tx, FY + 0.7, tz, { seg: 6, ao: 0 }); b.sph(0.05, 0xff6b9a, tx, FY + 0.84, tz, { ws: 5, hs: 4, ao: 0 });
    m.block(tx, tz, 1.0, 1.0);
    spots.push({ x: tx, z: tz });
  }
  F.plant(b, w / 2 - 0.6, d / 2 - 0.6, 1.1); m.block(w / 2 - 0.6, d / 2 - 0.6, 0.4, 0.4);
  F.plant(b, -w / 2 + 0.6, d / 2 - 0.6, 1.1); m.block(-w / 2 + 0.6, d / 2 - 0.6, 0.4, 0.4);
  m.addBatch('inside', b);
  spots.slice(0, 2).forEach((s, i) => m.spot('eat' + i, s.x, s.z + 0.8, { kind: 'eatout', label: 'Order food', icon: '🍽️', eat: BUILDINGS[type].eat, snap: { x: s.x - 0.7, z: s.z, pose: 'sit', face: Math.PI / 2 }, r: 1.0 }));
  m.spot('work', 0, -d / 2 + 1.5, { kind: 'work', label: 'Work shift', icon: '💼', work: BUILDINGS[type].work });
  m.keeper = { x: 0.3, z: -d / 2 + 0.38 };
  gableRoof(m, w, d, 1.3, type === 'cafe' ? 0x8a5a44 : 0x6a4a5a, { eave: H, chimney: type === 'restaurant' });
  const ab = new Batch();
  awning(ab, w * 0.12, FY + H - 0.3, d / 2 + 0.45, 2.2, type === 'cafe' ? 0xf08aa4 : 0xc8402b, 0xffffff, 0.9, 6);
  // outdoor tables + umbrella
  for (let i = 0; i < 2; i++) {
    const tx = -w / 2 + 1.3 + i * 1.8, tz = d / 2 + 1.1;
    ab.cyl(0.4, 0.4, 0.06, 0xf6f0e0, tx, 0.62, tz, { seg: 10, ao: 0 }); ab.cyl(0.04, 0.05, 0.62, PAL.metalDark, tx, 0, tz, { seg: 6, ao: 0.1 });
    ab.cyl(0.02, 0.02, 1.2, PAL.metalDark, tx, 0, tz - 0.3, { seg: 5, ao: 0 }); ab.cone(0.7, 0.28, [0xf08aa4, 0x7fc8a0][i], tx, 1.2, tz - 0.3, { seg: 8, ao: 0 });
    ab.rbox(0.36, 0.06, 0.36, 0xe5875a, tx - 0.62, 0.34, tz, 0, { r: 0.02, ao: 0 }); ab.box(0.05, 0.34, 0.05, PAL.woodDark, tx - 0.62, 0, tz, 0, { ao: 0.2 });
    m.block(tx, tz, 0.8, 0.8);
  }
  m.addBatch('deco', ab);
  m.sign(BUILDINGS[type].name, BUILDINGS[type].icon, w * 0.12 + 1.9, FY + 2.0, d / 2 + 0.3, 1.5, '#fff6e5', '#6a3a2a');
  m.height = H + 1.8;
  m.lit = { open: true };
}

// ---- APARTMENT ----
function makeApartment(m) {
  const { w, d } = m, r = m.rnd;
  const wall = WALLS[Math.floor(r() * WALLS.length)];
  const floors = 4 + Math.min(m.level - 1, 2);
  const fh = 1.15;
  const b = new Batch(), wb = new Batch();
  b.rbox(w + 0.34, 0.16, d + 0.34, PAL.concrete, 0, 0, 0, 0, { r: 0.05, ao: 0.1 });
  b.rbox(w, floors * fh, d, wall, 0, 0.16, 0, 0, { r: 0.08, ao: 0.3, fall: 1.2 });
  for (let f = 0; f < floors; f++) {
    for (let k = 0; k < 2; k++) {
      const x = -w * 0.22 + k * w * 0.44;
      if (f > 0 || k === 1) { wb.box(0.7, 0.55, 0.07, 0xffffff, x, 0.16 + f * fh + 0.45, d / 2 + 0.03, 0, { ao: 0 }); b.box(0.82, 0.07, 0.1, PAL.trim, x, 0.16 + f * fh + 0.38, d / 2 + 0.04, 0, { ao: 0 }); }
      wb.box(0.07, 0.55, 0.7, 0xffffff, w / 2 + 0.03, 0.16 + f * fh + 0.45, -d * 0.2 + k * d * 0.4, 0, { ao: 0 });
      wb.box(0.07, 0.55, 0.7, 0xffffff, -w / 2 - 0.03, 0.16 + f * fh + 0.45, -d * 0.2 + k * d * 0.4, 0, { ao: 0 });
    }
    if (f % 2 === 1) b.rbox(1.4, 0.1, 0.5, PAL.trim, -w * 0.22, 0.16 + f * fh, d / 2 + 0.25, 0, { r: 0.02, ao: 0 });
  }
  b.rbox(1.3, 1.5, 0.08, PAL.woodDark, -w * 0.22, 0.16, d / 2 + 0.04, 0, { r: 0.02, ao: 0 });
  b.rbox(1.8, 0.1, 0.8, 0xc8402b, -w * 0.22, 1.7, d / 2 + 0.4, 0, { r: 0.02, ao: 0 });
  m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
  m.block(0, 0, w, d);
  const rb = new Batch();
  const top = 0.16 + floors * fh;
  rb.rbox(w + 0.2, 0.18, d + 0.2, 0xcdd2d8, 0, top, 0, 0, { r: 0.04, ao: 0 });
  rb.cyl(0.4, 0.4, 0.8, 0xb98756, w * 0.25, top + 0.18, -d * 0.2, { seg: 8, ao: 0.1 }); rb.cone(0.45, 0.3, 0x7a5238, w * 0.25, top + 0.98, -d * 0.2, { seg: 8, ao: 0 });
  rb.box(0.7, 0.4, 0.7, 0xb7c0c9, -w * 0.2, top + 0.18, -d * 0.1, 0, { ao: 0 });
  m.addBatch('roof', rb);
  m.door = { x: -w * 0.22, z: d / 2, nx: 0, nz: 1 };
  m.height = top + 1.2;
  m.lit = { from: 17.5, to: 23.8, morning: [5.5, 7.5], flicker: true };
}

// Upgrades must be SEEN: houses and apartments grow floors, every other building gets flagpoles and flower planters at level 2,
// and gold-topped poles, lanterns and a red carpet at level 3 (transport hubs put theirs at the back, their front is rails / water).
const NO_FLAIR = new Set(['house', 'apartment', 'park', 'playground', 'farm', 'fountain']);
function upgradeFlair(m) {
  const { w, d } = m, lv = m.level, b = new Batch(), front = !['station', 'harbour', 'airport'].includes(m.type);
  const zz = front ? d / 2 + 0.4 : -d / 2 - 0.4, sg = front ? 1 : -1, top = lv >= 3 ? 3.7 : 2.9, door = (m.door && front) ? m.door.x : 0;
  const cols = [[0xe5483f, 0xffd23f], [0x3e7bd6, 0xffffff]];
  [-1, 1].forEach((sx, i) => {
    const x = sx * (w / 2 - 0.25);
    b.cyl(0.045, 0.06, top, PAL.metalDark, x, 0, zz, { seg: 6, ao: 0.1 });
    b.box(0.62, 0.3, 0.03, cols[i][0], x + sx * 0.33, top - 0.2, zz, 0, { ao: 0 });
    b.box(0.62, 0.12, 0.035, cols[i][1], x + sx * 0.33, top - 0.2, zz, 0, { ao: 0 });
    if (lv >= 3) b.sph(0.1, 0xffc93c, x, top + 0.08, zz, { ws: 8, hs: 6, ao: 0 });
    // flower planter beside each pole
    const px = sx * (w / 2 - 1.15);
    b.rbox(0.9, 0.24, 0.32, 0xb8723f, px, 0, zz + sg * 0.08, 0, { r: 0.03, ao: 0.1 });
    for (let k = 0; k < 4; k++) b.ico(0.12, [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff][(k + i) % 4], px - 0.3 + k * 0.2, 0.34, zz + sg * 0.08, { detail: 0, ao: 0 });
  });
  if (lv >= 3 && front) {
    b.rbox(1.3, 0.04, 1.7, 0xb8323f, door, 0.05, d / 2 + 1.25, 0, { r: 0.01, ao: 0 });           // red carpet
    for (const sx of [-1, 1]) { b.cyl(0.05, 0.06, 1.1, PAL.metalDark, door + sx * 0.85, 0, d / 2 + 1.9, { seg: 6, ao: 0.1 }); b.sph(0.15, 0xffe9a8, door + sx * 0.85, 1.18, d / 2 + 1.9, { ws: 8, hs: 6, ao: 0 }); }
  }
  m.addBatch('deco', b);
}

const GEN = {
  house: makeHouse, grocery: makeShop, supermarket: makeShop, mall: makeShop, cafe: makeFood, restaurant: makeFood, apartment: makeApartment
};

export function makeBuildingModel(type, level = 1, seed = 1) {
  const m = new Model(type, level, seed);
  const gen = GEN[type];
  if (gen) gen(m);
  else makeCivic(m, { Batch, M, PAL, FY, awning, flatRoof, gableRoof, enterableShell, makeWall, F, WALLS, ROOFS, labelMesh });
  if (level >= 2 && !NO_FLAIR.has(type)) upgradeFlair(m);
  return m;
}

// scaffold + poles shown while constructing
export function makeScaffold(w, d, h) {
  const b = new Batch();
  const hx = w / 2 + 0.2, hz = d / 2 + 0.2;
  const hh = Math.max(2, h);
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) b.cyl(0.05, 0.05, hh, 0xcaa46a, x, 0, z, { seg: 5, ao: 0.1 });
  for (let l = 1; l <= 2; l++) {
    const y = (hh / 3) * l;
    b.box(w + 0.4, 0.06, 0.06, 0xb98756, 0, y, hz, 0, { ao: 0 }); b.box(w + 0.4, 0.06, 0.06, 0xb98756, 0, y, -hz, 0, { ao: 0 });
    b.box(0.06, 0.06, d + 0.4, 0xb98756, hx, y, 0, 0, { ao: 0 }); b.box(0.06, 0.06, d + 0.4, 0xb98756, -hx, y, 0, 0, { ao: 0 });
  }
  b.box(0.05, hh, 0.05, 0xb98756, 0, 0, hz, 0.0, { ao: 0 });
  for (let i = 0; i < 4; i++) b.box(0.05, 0.05, 1.5, 0xe6c37a, -hx + i * (w + 0.4) / 3, hh * 0.33, hz, 0.6, { ao: 0 });
  // warning flags
  for (let i = 0; i < 6; i++) b.box(0.18, 0.12, 0.01, i % 2 ? 0xffd23f : 0xe5483f, -hx + i * (w + 0.4) / 5, hh - 0.2, hz + 0.02, 0, { ao: 0 });
  const m = b.mesh(M.vc);
  m.castShadow = false;
  return m;
}
export { F, WALLS, ROOFS };
