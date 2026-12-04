// Landmarks and skyline pieces for the destination worlds (generic miniature monuments, not real brands).
import * as THREE from 'three';
import { Batch, M, PAL, windowMat } from './mat.js';

// returns { group, height, radius, anim?(dt,t) }
export function makeLandmark(kind, o = {}) {
  const g = new THREE.Group(), b = new Batch();
  let height = 6, radius = 1.6, anim = null;
  switch (kind) {
    case 'tower': { // lattice-style tapered iron tower
      const c = 0x9a5a3a;
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { b.box(0.22, 2.4, 0.22, c, dx * 1.2, 0, dz * 1.2, 0, { ao: 0.2 }); }
      b.rbox(3.0, 0.2, 3.0, c, 0, 2.2, 0, 0, { r: 0.03 });
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.18, 2.6, 0.18, c, dx * 0.6, 2.3, dz * 0.6, 0, { ao: 0 });
      b.rbox(1.8, 0.18, 1.8, c, 0, 4.8, 0, 0, { r: 0.03 });
      b.box(0.3, 3.2, 0.3, c, 0, 4.9, 0, 0, { ao: 0 });
      b.cone(0.28, 0.8, 0xd9d3c6, 0, 8.1, 0, { seg: 6 });
      for (let k = 0; k < 4; k++) b.box(2.4 - k * 0.12, 0.08, 0.08, c, 0, 0.6 + k * 0.5, 1.2 - k * 0.1, 0, { ao: 0 });
      height = 9; radius = 2.2; break;
    }
    case 'clock': { // clock tower with pointed roof
      b.rbox(2.0, 0.8, 2.0, 0xd8c8a8, 0, 0, 0, 0, { r: 0.05 });
      b.rbox(1.5, 4.2, 1.5, 0xe8d8b8, 0, 0.8, 0, 0, { r: 0.05, fall: 1.5 });
      b.rbox(1.8, 1.5, 1.8, 0xdccaa0, 0, 5.0, 0, 0, { r: 0.05 });
      b.pyramid(1.5, 2.4, 0x3f7aa8, 0, 6.5, 0, 0);
      for (const [dx, dz, ry] of [[0, 0.92, 0], [0, -0.92, Math.PI], [0.92, 0, Math.PI / 2], [-0.92, 0, -Math.PI / 2]]) { b.cyl(0.55, 0.55, 0.06, 0xffffff, dx, 5.35, dz, { seg: 14, rx: Math.PI / 2, ry, ao: 0 }); b.box(0.05, 0.4, 0.05, 0x2c2f38, dx, 5.5, dz, 0, { ao: 0 }); }
      for (let k = 0; k < 4; k++) b.box(0.25, 0.6, 0.06, 0x7aa8c8, ((k % 2) - 0.5) * 0.7, 2 + Math.floor(k / 2) * 1.4, 0.77, 0, { ao: 0 });
      height = 9; radius = 1.8; break;
    }
    case 'pagoda': { // stacked curved-roof pagoda
      b.rbox(3.0, 0.4, 3.0, 0xb8b0a0, 0, 0, 0, 0, { r: 0.05 });
      for (let i = 0; i < 4; i++) {
        const w = 2.2 - i * 0.36, y = 0.4 + i * 1.25;
        b.rbox(w, 0.8, w, 0xc8402b, 0, y, 0, 0, { r: 0.04, fall: 0.8 });
        b.pyramid(w * 1.05, 0.55, 0x2f6a5a, 0, y + 0.8, 0, 0);
        b.rbox(w * 1.5, 0.1, w * 1.5, 0x2f6a5a, 0, y + 0.8, 0, 0, { r: 0.03, ao: 0 });
      }
      b.cyl(0.04, 0.04, 0.9, 0xffd23f, 0, 5.8, 0, { seg: 5, ao: 0 }); b.sph(0.12, 0xffd23f, 0, 6.8, 0, { ao: 0 });
      height = 7.2; radius = 2.0; break;
    }
    case 'windmill': {
      b.cone(1.0, 3.2, 0xf1e6d0, 0, 0, 0, { seg: 8, fall: 1.5 });
      b.cone(1.15, 0.9, 0xb8523f, 0, 3.0, 0, { seg: 8 });
      b.rbox(0.5, 0.9, 0.04, 0x7a5a3a, 0, 0.1, 0.92, 0, { r: 0.02, ao: 0 });
      b.sph(0.18, 0x7a5a3a, 0, 3.0, 0.95, { ao: 0 });
      const blades = new THREE.Group(), bb = new Batch();
      for (let k = 0; k < 4; k++) { bb.box(0.34, 2.4, 0.05, 0xfafafa, 0, 0.1, 0, 0, { ao: 0, rz: (k * Math.PI) / 2 }); bb.box(0.34, 2.4, 0.05, 0xfafafa, 0, 0.1, 0, 0, { ao: 0, rz: (k * Math.PI) / 2 + 0.0 }); }
      blades.add(bb.mesh(M.vc)); blades.position.set(0, 3.0, 1.0);
      g.add(blades);
      anim = (dt) => { blades.rotation.z += dt * 0.9; };
      height = 4.5; radius = 1.6; break;
    }
    case 'pyramid': {
      b.pyramid(3.0, 3.4, 0xe3c27a, 0, 0, 0, 0, { fall: 1.5 });
      b.rbox(0.7, 0.9, 0.2, 0x4a3a2a, 0, 0, 1.2, 0, { r: 0.02, ao: 0 });
      b.sph(0.1, 0xffd23f, 0, 3.4, 0, { ao: 0 });
      height = 3.6; radius = 2.5; break;
    }
    case 'lighthouse': {
      for (let i = 0; i < 4; i++) b.cyl(0.62 - i * 0.07, 0.7 - i * 0.07, 0.9, i % 2 ? 0xe5483f : 0xfafafa, 0, i * 0.9, 0, { seg: 10, ao: i ? 0.05 : 0.3 });
      b.cyl(0.72, 0.58, 0.16, 0x2c2f38, 0, 3.6, 0, { seg: 10, ao: 0 });
      b.cyl(0.4, 0.4, 0.55, 0xfff1b0, 0, 3.76, 0, { seg: 10, ao: 0 });
      b.cone(0.55, 0.5, 0xe5483f, 0, 4.3, 0, { seg: 10, ao: 0 });
      height = 5; radius = 0.9; break;
    }
    case 'globe': {
      b.cyl(0.9, 1.1, 0.4, 0xb8b0a0, 0, 0, 0, { seg: 10 });
      b.cyl(0.12, 0.12, 0.8, 0x7a7a8a, 0, 0.4, 0, { seg: 6 });
      const sph = new THREE.Group(), sb = new Batch();
      sb.sph(1.1, 0x3f8fdb, 0, 0, 0, { ws: 16, hs: 12, ao: 0 });
      sb.ico(0.55, 0x5cb85c, 0.55, 0.45, 0.65, { detail: 1, sy: 0.8, ao: 0 }); sb.ico(0.5, 0x5cb85c, -0.7, -0.15, 0.62, { detail: 1, sy: 0.7, ao: 0 }); sb.ico(0.45, 0x5cb85c, 0.1, -0.6, -0.9, { detail: 1, ao: 0 }); sb.ico(0.4, 0xf1f6fb, 0, 1.0, 0.2, { detail: 1, ao: 0 });
      sph.add(sb.mesh(M.vc)); sph.position.y = 2.0; g.add(sph);
      anim = (dt) => { sph.rotation.y += dt * 0.5; };
      height = 3.4; radius = 1.4; break;
    }
    case 'igloo': {
      b.sph(1.3, 0xf4f8fb, 0, 0, 0, { sy: 0.8, ws: 14, hs: 8, ao: 0.2, fall: 1 }); b.rbox(0.8, 0.7, 0.9, 0xe6eef6, 0, 0, 1.0, 0, { r: 0.3 }); b.sph(0.2, 0x4a6a8a, 0, 0.3, 1.46, { sy: 1.4, ao: 0, ws: 6, hs: 5 });
      height = 1.8; radius = 1.6; break;
    }
    case 'skyscraper': {
      const w = o.w || 2.2, d = o.d || 2.2, hgt = o.h || 8, col = o.color || 0x8fa6c4;
      b.rbox(w, hgt, d, col, 0, 0, 0, 0, { r: 0.08, ao: 0.3, fall: 2, top: o.top || 0xc8d6e6, topH: hgt });
      b.rbox(w * 0.7, 0.5, d * 0.7, 0xd8dee6, 0, hgt, 0, 0, { r: 0.05, ao: 0 });
      if (o.spire) { b.cyl(0.06, 0.1, 1.6, 0xb7c0c9, 0, hgt + 0.5, 0, { seg: 5, ao: 0 }); }
      const wb = new Batch(), rows = Math.floor(hgt / 0.9);
      for (let r = 1; r < rows; r++) for (let k = 0; k < 3; k++) {
        const x = (k - 1) * w * 0.28, y = r * 0.9;
        wb.box(w * 0.2, 0.42, 0.06, 0xffffff, x, y, d / 2 + 0.02, 0, { ao: 0 });
        wb.box(w * 0.2, 0.42, 0.06, 0xffffff, x, y, -d / 2 - 0.02, 0, { ao: 0 });
        wb.box(0.06, 0.42, d * 0.2, 0xffffff, w / 2 + 0.02, y, (k - 1) * d * 0.28, 0, { ao: 0 });
        wb.box(0.06, 0.42, d * 0.2, 0xffffff, -w / 2 - 0.02, y, (k - 1) * d * 0.28, 0, { ao: 0 });
      }
      const mat = windowMat();
      g.add(wb.mesh(mat, { cast: false }));
      g.userData.winMat = mat;
      height = hgt + 1; radius = Math.max(w, d) / 2 + 0.2; break;
    }
    case 'neon': {
      b.cyl(0.05, 0.06, 2.6, PAL.metalDark, 0, 0, 0, { seg: 5, ao: 0.1 });
      b.rbox(1.5, 0.7, 0.1, o.color || 0xff3d8a, 0, 2.2, 0, 0, { r: 0.04, ao: 0 });
      height = 3; radius = 0.4; break;
    }
    default: b.rbox(1, 1, 1, 0xcccccc);
  }
  const mesh = b.mesh(M.vc);
  g.add(mesh);
  return { group: g, height, radius, anim };
}

// wooden bridge plank mesh between (x0,z0) and (x1,z1) tiles (axis aligned)
export function makeBridge(w, d) {
  const b = new Batch();
  b.rbox(w, 0.18, d, PAL.woodLight, 0, -0.08, 0, 0, { r: 0.04, ao: 0 });
  const along = w > d;
  const n = Math.floor((along ? w : d) / 0.4);
  for (let i = 0; i < n; i++) {
    const p = -(along ? w : d) / 2 + 0.2 + i * 0.4;
    if (along) b.box(0.03, 0.02, d, PAL.woodDark, p, 0.1, 0, 0, { ao: 0 }); else b.box(w, 0.02, 0.03, PAL.woodDark, 0, 0.1, p, 0, { ao: 0 });
  }
  for (const s of [-1, 1]) {
    if (along) { b.box(w, 0.07, 0.07, PAL.wood, 0, 0.5, s * (d / 2 - 0.05), 0, { ao: 0 }); for (let i = 0; i <= 4; i++) b.box(0.07, 0.5, 0.07, PAL.wood, -w / 2 + 0.1 + (i * (w - 0.2)) / 4, 0.05, s * (d / 2 - 0.05), 0, { ao: 0.1 }); }
    else { b.box(0.07, 0.07, d, PAL.wood, s * (w / 2 - 0.05), 0.5, 0, 0, { ao: 0 }); for (let i = 0; i <= 4; i++) b.box(0.07, 0.5, 0.07, PAL.wood, s * (w / 2 - 0.05), 0.05, -d / 2 + 0.1 + (i * (d - 0.2)) / 4, 0, { ao: 0.1 }); }
  }
  return b.mesh(M.vc);
}
