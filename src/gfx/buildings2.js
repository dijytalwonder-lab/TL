// Civic / industry / transport / leisure building generators (exterior-style). Called from makeBuildingModel(type).
import * as THREE from 'three';
import { Batch as B, M as MAT, PAL as P, labelMesh as label } from './mat.js';

export function makeCivic(m, H) {
  const g = GEN[m.type];
  if (g) g(m, H);
  else generic(m, H);
}

function windowsGrid(wb, b, x0, x1, y, z, rows, cols, face = 'z', ww = 0.55, wh = 0.55) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = cols === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) / (cols - 1)) * c;
    const yy = y + r * 1.15;
    if (face === 'z') { b.box(ww + 0.12, wh + 0.12, 0.08, P.trim, x, yy - 0.06, z, 0, { ao: 0 }); wb.box(ww, wh, 0.1, 0xffffff, x, yy, z + 0.01, 0, { ao: 0 }); }
    else { b.box(0.08, wh + 0.12, ww + 0.12, P.trim, z, yy - 0.06, x, 0, { ao: 0 }); wb.box(0.1, wh, ww, 0xffffff, z + 0.01 * Math.sign(z), yy, x, 0, { ao: 0 }); }
  }
}
function doorFront(b, x, d, w = 1.2, h = 1.6, c = P.woodDark) {
  b.rbox(w, h, 0.1, c, x, 0.16, d / 2 + 0.03, 0, { r: 0.02, ao: 0 });
  b.rbox(w + 0.5, 0.12, 0.5, P.concrete, x, 0, d / 2 + 0.25, 0, { r: 0.03, ao: 0.1 });
}
function foundation(b, w, d) { b.rbox(w + 0.34, 0.16, d + 0.34, P.concrete, 0, 0, 0, 0, { r: 0.05, ao: 0.1 }); }
function flag(b, x, z, c = 0xe5483f) {
  b.cyl(0.03, 0.03, 2.2, P.metal, x, 0, z, { seg: 5, ao: 0.1 });
  b.box(0.55, 0.32, 0.02, c, x + 0.3, 1.75, z, 0, { ao: 0 });
}
function frontSpot(m, id, kind, labelTxt, icon, x = 0, extra = {}) { m.spot(id, x, m.d / 2 + 1.0, Object.assign({ kind, label: labelTxt, icon, r: 1.6 }, extra)); }
function crossSign(b, x, y, z, s = 1) {
  b.rbox(0.7 * s, 0.7 * s, 0.06, 0xffffff, x, y, z, 0, { r: 0.04, ao: 0 });
  b.box(0.42 * s, 0.14 * s, 0.07, 0xe5483f, x, y + 0.28 * s, z, 0, { ao: 0 });
  b.box(0.14 * s, 0.42 * s, 0.07, 0xe5483f, x, y + 0.14 * s, z, 0, { ao: 0 });
}

const GEN = {
  school(m, H) {
    const { w, d } = m, r = m.rnd;
    const college = m.type === 'college';
    const b = new B(), wb = new B(), rb = new B();
    const wall = college ? 0xe9d6bb : 0xf6dca8;
    foundation(b, w, d);
    const cw = 4.4, ch = 2.5;
    b.rbox(cw, ch, d - 0.6, wall, 0, 0.16, -0.1, 0, { r: 0.06, ao: 0.3, fall: 1.2 });
    b.rbox(3.0, 1.9, d - 1.4, wall, -(cw / 2 + 1.5), 0.16, -0.3, 0, { r: 0.06, ao: 0.3 });
    b.rbox(3.0, 1.9, d - 1.4, wall, cw / 2 + 1.5, 0.16, -0.3, 0, { r: 0.06, ao: 0.3 });
    const fz = (d - 0.6) / 2 - 0.1;
    windowsGrid(wb, b, -1.5, 1.5, 0.95, fz + 0.03, 2, 3);
    windowsGrid(wb, b, -(cw / 2 + 2.4), -(cw / 2 + 0.6), 0.85, (d - 1.4) / 2 - 0.3 + 0.03, 1, 2);
    windowsGrid(wb, b, cw / 2 + 0.6, cw / 2 + 2.4, 0.85, (d - 1.4) / 2 - 0.3 + 0.03, 1, 2);
    doorFront(b, 0, d - 0.6 - 0.2, 1.6, 1.7, 0x8a5a38);
    m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
    // roofs + clock tower
    rb.gable(cw + 0.7, d - 0.1, 1.2, P.roofRed, 0, 0.16 + ch, -0.1, 0, { ao: 0 });
    rb.rbox(3.2, 0.2, d - 1.1, 0xd0d4da, -(cw / 2 + 1.5), 0.16 + 1.9, -0.3, 0, { r: 0.04, ao: 0 });
    rb.rbox(3.2, 0.2, d - 1.1, 0xd0d4da, cw / 2 + 1.5, 0.16 + 1.9, -0.3, 0, { r: 0.04, ao: 0 });
    rb.rbox(1.3, 1.3, 1.3, wall, 0, 0.16 + ch + 0.9, -0.1, 0, { r: 0.05, ao: 0 });
    rb.pyramid(1.1, 1.0, P.roofRed, 0, 0.16 + ch + 2.2, -0.1, 0, { ao: 0 });
    if (college) rb.sph(0.9, 0xc9d8e8, 0, 0.16 + ch + 2.1, -0.1, { sy: 0.9, ao: 0 });
    const clk = new B();
    clk.cyl(0.4, 0.4, 0.06, 0xffffff, 0, 0, 0, { seg: 14, ao: 0 });
    m.addBatch('roof', rb);
    const cm = clk.mesh(MAT.vc); cm.rotation.x = Math.PI / 2; cm.position.set(0, 0.16 + ch + 1.55, 0.58); m.layers.roof.add(cm);
    const db = new B(); flag(db, -(w / 2 - 0.5), d / 2 + 0.7); flag(db, w / 2 - 0.5, d / 2 + 0.7, 0x3e7bd6);
    for (let i = 0; i < 2; i++) { db.box(0.1, 0.6, 0.1, P.metalDark, -1.6 + i * 3.2, 0, d / 2 + 0.9, 0, { ao: 0 }); db.rbox(0.7, 0.35, 0.08, 0x3a7a4a, -1.6 + i * 3.2, 0.7, d / 2 + 0.9, 0, { r: 0.02, ao: 0 }); }
    m.addBatch('deco', db);
    m.sign(college ? 'College' : 'School', college ? '🎓' : '🏫', 0, 0.16 + 2.2, d / 2 - 0.4, 1.6, '#fff6e5', '#5a3a1a');
    m.block(0, -0.1, w - 0.2, d - 0.8);
    frontSpot(m, 'class', 'school', 'Attend class', '📚');
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    m.height = 5; m.lit = { open: true }; void r; void H;
  },
  clinic(m) { medical(m, false); },
  hospital(m) { medical(m, true); },
  park(m) {
    const { w, d } = m;
    const b = new B();
    b.rbox(w, 0.07, d, 0x9bd66a, 0, 0, 0, 0, { r: 0.03, ao: 0 });
    b.rbox(w - 0.8, 0.08, 1.3, P.path, 0, 0, 0, 0, { r: 0.03, ao: 0 });
    b.rbox(1.3, 0.08, d - 0.8, P.path, 0, 0, 0, 0, { r: 0.03, ao: 0 });
    b.cyl(1.35, 1.35, 0.1, P.path, 0, 0.06, 0, { seg: 16, ao: 0 });
    m.addBatch('base', b);
    const fm = fountainMesh(); fm.position.set(0, 0.1, 0); m.layers.deco.add(fm);
    m.anim.push((dt, t, night) => fm.userData.anim(dt, t, night));
    m.block(0, 0, 1.9, 1.9);
    const rnd = m.rnd;
    for (const [x, z, ry] of [[-2.1, 1.0, 0], [2.1, -1.0, Math.PI], [1.0, 2.1, -Math.PI / 2], [-1.0, -2.1, Math.PI / 2]]) m.props.push({ kind: 'bench', x, z, ry });
    const hw = w / 2 - 0.7, hd = d / 2 - 0.7;
    for (const [x, z] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd], [-hw + 0.2, 0.4 * hd], [hw - 0.2, -0.4 * hd]]) m.props.push({ kind: rnd() > 0.55 ? 'blossom' : 'oak', x, z, ry: rnd() * 6, s: 1 + rnd() * 0.25, block: 0.3, tree: true });
    for (let i = 0; i < 9; i++) m.props.push({ kind: 'flower', x: (rnd() - 0.5) * (w - 1.4), z: (rnd() - 0.5) * (d - 1.4), color: [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff, 0xb36bff][i % 5], s: 1, flower: true, skipPath: true });
    m.props.push({ kind: 'lamp', x: -hw + 0.4, z: 0.2, ry: 0 }, { kind: 'lamp', x: hw - 0.4, z: -0.2, ry: 0 });
    m.spot('fountain', 0, 1.6, { kind: 'park', label: 'Relax by the fountain', icon: '⛲', r: 1.5 });
    m.spot('seasonal', -w / 2 + 1.6, d / 2 - 1.6, { kind: 'seasonal', label: 'Seasonal fun', icon: '🌼', r: 1.3 });
    m.spot('bench0', -1.6, 1.4, { kind: 'bench', label: 'Sit on the bench', icon: '🪑', r: 1.1, snap: { x: -2.1, z: 1.0, pose: 'sit', face: 0, h: 0.37 } });
    m.spot('bench1', 1.6, -1.5, { kind: 'bench', label: 'Sit on the bench', icon: '🪑', r: 1.1, snap: { x: 2.1, z: -1.0, pose: 'sit', face: Math.PI, h: 0.37 } });
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    m.height = 2.6;
  },
  playground(m) {
    const { w, d } = m;
    const b = new B();
    b.rbox(w, 0.1, d, 0xf0dcA0 & 0xffffff, 0, 0, 0, 0, { r: 0.05, ao: 0 });
    b.rbox(w, 0.22, 0.14, P.woodLight, 0, 0, d / 2 - 0.07, 0, { r: 0.02, ao: 0 });
    b.rbox(w, 0.22, 0.14, P.woodLight, 0, 0, -d / 2 + 0.07, 0, { r: 0.02, ao: 0 });
    b.rbox(0.14, 0.22, d, P.woodLight, w / 2 - 0.07, 0, 0, 0, { r: 0.02, ao: 0 });
    b.rbox(0.14, 0.22, d, P.woodLight, -w / 2 + 0.07, 0, 0, 0, { r: 0.02, ao: 0 });
    m.addBatch('base', b);
    const sb = new B();
    // swing frame
    const sx = -1.2, sz = -1.3;
    for (const dx of [-1.1, 1.1]) { sb.cyl(0.05, 0.05, 1.9, 0xe5483f, sx + dx, 0.1, sz - 0.4, { seg: 6, rz: 0.2 * Math.sign(dx), ao: 0.1 }); sb.cyl(0.05, 0.05, 1.9, 0xe5483f, sx + dx, 0.1, sz + 0.4, { seg: 6, rz: 0.2 * Math.sign(dx), ao: 0.1 }); }
    sb.cyl(0.06, 0.06, 2.4, 0xc8402b, sx, 1.95, sz, { seg: 6, rz: Math.PI / 2, ao: 0 });
    // slide
    sb.rbox(0.9, 0.12, 0.9, P.woodLight, 1.6, 1.0, -1.0, 0, { r: 0.02, ao: 0 });
    for (const dx of [-0.4, 0.4]) for (const dz of [-0.4, 0.4]) sb.box(0.07, 1.0, 0.07, 0x3e7bd6, 1.6 + dx, 0.1, -1.0 + dz, 0, { ao: 0.1 });
    sb.rbox(0.8, 0.08, 2.2, 0xffd23f, 1.6, 0.55, 0.45, 0, { r: 0.02, ao: 0, rx: 0.45 });
    sb.rbox(0.9, 0.5, 0.7, 0x3e7bd6, 1.6, 1.1, -1.0, 0, { r: 0.06, ao: 0 });
    // ladder up the back of the tower
    for (const dx of [-0.22, 0.22]) sb.box(0.05, 1.62, 0.05, 0xb8723f, 1.6 + dx, 0.0, -1.52, 0, { ao: 0.1 });
    for (let k = 0; k < 6; k++) sb.box(0.5, 0.04, 0.05, 0xb8723f, 1.6, 0.18 + k * 0.26, -1.52, 0, { ao: 0 });
    m.addBatch('body', sb);
    m.block(1.6, -1.0, 1.1, 1.1); m.block(sx - 1.1, sz, 0.2, 1.0); m.block(sx + 1.1, sz, 0.2, 1.0);
    // swinging seats + seesaw (animated pivots)
    const seats = [];
    for (const dx of [-0.5, 0.5]) {
      const pv = new THREE.Group(); pv.position.set(sx + dx, 1.95, sz);
      const q = new B(); q.cyl(0.015, 0.015, 1.5, P.metal, -0.1, -1.5, 0, { seg: 4, ao: 0 }); q.cyl(0.015, 0.015, 1.5, P.metal, 0.1, -1.5, 0, { seg: 4, ao: 0 });
      q.rbox(0.36, 0.05, 0.22, 0xffd23f, 0, -1.55, 0, 0, { r: 0.02, ao: 0 });
      pv.add(q.mesh(MAT.vc)); m.layers.body.add(pv); seats.push(pv);
    }
    const sw = new THREE.Group(); sw.position.set(-0.6, 0.45, 1.3);
    const sq = new B(); sq.rbox(2.4, 0.08, 0.3, 0xff9a3c, 0, 0, 0, 0, { r: 0.02, ao: 0 }); sq.box(0.3, 0.45, 0.3, P.metalDark, 0, -0.45, 0, 0, { ao: 0.2 });
    sw.add(sq.mesh(MAT.vc)); m.layers.body.add(sw);
    m.block(-0.6, 1.3, 0.5, 0.5);
    // nothing moves by itself: the swings and the seesaw only move while somebody rides them (userData.amp is set by Activities.playRide), then settle back to rest
    m.rides = { swing: seats, seesaw: sw };
    const settle = (o, axis, dt) => { const u = o.userData; if (u.amp !== undefined) { u.ph = (u.ph || 0) + dt * (o === sw ? 1.9 : 2.4); o.rotation[axis] = Math.sin(u.ph) * u.amp; } else { o.rotation[axis] *= Math.max(0, 1 - dt * 2.2); if (Math.abs(o.rotation[axis]) < 0.002) o.rotation[axis] = 0; } };
    m.anim.push((dt) => { for (const sp of seats) settle(sp, 'x', dt); settle(sw, 'z', dt); });
    m.spot('swing0', sx - 0.5, sz + 1.0, { kind: 'play', ride: 'swing', seat: 0, label: 'Swing!', icon: '🎠', r: 1.0 });
    m.spot('swing1', sx + 0.5, sz + 1.0, { kind: 'play', ride: 'swing', seat: 1, label: 'Swing!', icon: '🎠', r: 1.0 });
    m.spot('slide', 1.6, -2.0, { kind: 'play', ride: 'slide', label: 'Slide!', icon: '🛝', r: 1.2 });   // at the foot of the ladder
    m.spot('seesaw', -0.6, 2.0, { kind: 'play', ride: 'seesaw', label: 'Seesaw', icon: '🎡', r: 1.3 });
    m.props.push({ kind: 'bench', x: 2.0, z: 2.3, ry: Math.PI }, { kind: 'bush', x: -2.4, z: 2.4, ry: 0 }, { kind: 'bush', x: 2.5, z: 1.2 });
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    m.height = 2.4;
  },
  farm(m) {
    const { w, d } = m;
    const b = new B();
    b.rbox(w, 0.06, d, 0x93c765, 0, 0, 0, 0, { r: 0.03, ao: 0 });
    const xs = [-2, 0, 2], zs = [-0.95, 0.95];
    for (const z of zs) for (const x of xs) {
      b.rbox(1.6, 0.16, 1.5, 0x8a5a3a, x, 0.04, z, 0, { r: 0.05, ao: 0.1 });
      b.rbox(1.5, 0.03, 1.4, 0x6e4528, x, 0.18, z, 0, { r: 0.015, ao: 0 });
      for (let i = 0; i < 3; i++) b.rbox(0.05, 0.03, 1.3, 0x5a381f, x - 0.5 + i * 0.5, 0.2, z, 0, { r: 0.01, ao: 0 });
      m.plots.push({ x, z });
      m.block(x, z, 1.62, 1.52);
    }
    for (let i = 0; i < 9; i++) { b.box(0.07, 0.5, 0.07, P.woodLight, -w / 2 + 0.1 + i * (w - 0.2) / 8, 0.04, d / 2 - 0.05, 0, { ao: 0.2 }); b.box(0.07, 0.5, 0.07, P.woodLight, -w / 2 + 0.1 + i * (w - 0.2) / 8, 0.04, -d / 2 + 0.05, 0, { ao: 0.2 }); }
    b.box(w, 0.06, 0.05, P.woodLight, 0, 0.3, -d / 2 + 0.05, 0, { ao: 0 });
    b.cyl(0.25, 0.25, 0.4, 0xc47a3a, w / 2 - 0.4, 0.04, d / 2 - 0.4, { seg: 9, ao: 0.2 });
    b.cyl(0.21, 0.21, 0.02, 0x4a9fd8, w / 2 - 0.4, 0.44, d / 2 - 0.4, { seg: 9, ao: 0 });
    m.addBatch('base', b);
    // scarecrow
    const sc = new B();
    sc.cyl(0.04, 0.04, 1.2, P.woodDark, -w / 2 + 0.4, 0, -d / 2 + 0.4, { seg: 5, ao: 0.1 });
    sc.box(0.9, 0.06, 0.06, P.woodDark, -w / 2 + 0.4, 0.85, -d / 2 + 0.4, 0, { ao: 0 });
    sc.sph(0.17, 0xe8c27a, -w / 2 + 0.4, 1.3, -d / 2 + 0.4, { ao: 0 }); sc.cone(0.26, 0.2, 0xb98756, -w / 2 + 0.4, 1.4, -d / 2 + 0.4, { ao: 0 });
    sc.rbox(0.4, 0.5, 0.2, 0x4f7ad8, -w / 2 + 0.4, 0.55, -d / 2 + 0.4, 0, { r: 0.04, ao: 0 });
    m.addBatch('deco', sc);
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    m.height = 1.5;
  },
  factory(m) {
    const { w, d } = m;
    const b = new B(), wb = new B(), rb = new B();
    foundation(b, w, d);
    b.rbox(w - 2.2, 2.6, d - 0.8, 0xc9aa86, -1.1, 0.16, -0.1, 0, { r: 0.06, ao: 0.3, fall: 1.2 });
    b.rbox(2.0, 1.9, d - 2.4, 0xd9d3c6, w / 2 - 1.2, 0.16, 0.6, 0, { r: 0.06, ao: 0.3 });
    for (let i = 0; i < 3; i++) { b.rbox(1.5, 1.6, 0.08, 0x6c7683, -3.0 + i * 2.2, 0.16, (d - 0.8) / 2 - 0.1 + 0.05, 0, { r: 0.02, ao: 0 }); for (let k = 0; k < 4; k++) b.box(1.4, 0.04, 0.02, 0x555f6c, -3.0 + i * 2.2, 0.4 + k * 0.35, (d - 0.8) / 2 - 0.1 + 0.1, 0, { ao: 0 }); }
    windowsGrid(wb, b, w / 2 - 1.7, w / 2 - 0.7, 1.0, (d - 2.4) / 2 + 0.6 + 0.01, 1, 2);
    b.cyl(0.35, 0.45, 3.6, 0xc8402b, w / 2 - 0.9, 0.16, -d / 2 + 1.0, { seg: 10, ao: 0.2, fall: 1.5 });
    b.cyl(0.37, 0.37, 0.25, P.white, w / 2 - 0.9, 3.2, -d / 2 + 1.0, { seg: 10, ao: 0 });
    b.cyl(0.3, 0.38, 3.0, 0xc8402b, w / 2 - 1.7, 0.16, -d / 2 + 0.7, { seg: 10, ao: 0.2, fall: 1.5 });
    b.cyl(0.32, 0.32, 0.2, P.white, w / 2 - 1.7, 2.7, -d / 2 + 0.7, { seg: 10, ao: 0 });
    m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
    for (let i = 0; i < 3; i++) { rb.gable(d - 0.6, 2.2, 0.9, 0x7d8693, -2.9 + i * 2.2 + 0.0, 0.16 + 2.6, -0.1, Math.PI / 2, { ao: 0 }); }
    rb.rbox(2.2, 0.2, d - 2.2, 0x7d8693, w / 2 - 1.2, 0.16 + 1.9, 0.6, 0, { r: 0.04, ao: 0 });
    m.addBatch('roof', rb);
    m.smoke.push({ x: w / 2 - 0.9, y: 3.7, z: -d / 2 + 1.0 }, { x: w / 2 - 1.7, y: 3.2, z: -d / 2 + 0.7 });
    const db = new B();
    for (let i = 0; i < 3; i++) db.rbox(0.8, 0.5, 0.5, [0x3e7bd6, 0xe5483f, 0x4caf62][i], -w / 2 + 0.7 + i * 0.9, 0, d / 2 + 0.5, 0, { r: 0.03, ao: 0.2 });
    m.addBatch('deco', db);
    m.sign('Factory', '🏭', 0.5, 0.16 + 2.2, (d - 0.8) / 2 + 0.3, 1.6, '#fff0d0', '#5a3a1a');
    m.block(-1.1, -0.1, w - 2.2, d - 0.8); m.block(w / 2 - 1.2, 0.6, 2.0, d - 2.4);
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    frontSpot(m, 'work', 'work', 'Work shift', '💼', 0, { work: 'sort' });
    m.height = 4; m.lit = { open: true };
  },
  warehouse(m) {
    const { w, d } = m;
    const b = new B(), rb = new B();
    foundation(b, w, d);
    b.rbox(w - 0.4, 2.3, d - 0.4, 0xbfc9d4, 0, 0.16, 0, 0, { r: 0.06, ao: 0.3, fall: 1.2 });
    for (let i = 0; i < 2; i++) { b.rbox(2.2, 1.9, 0.08, 0x7d8693, -1.7 + i * 3.4, 0.16, (d - 0.4) / 2 + 0.03, 0, { r: 0.02, ao: 0 }); for (let k = 0; k < 6; k++) b.box(2.1, 0.03, 0.02, 0x5c6572, -1.7 + i * 3.4, 0.3 + k * 0.3, (d - 0.4) / 2 + 0.09, 0, { ao: 0 }); }
    m.addBatch('body', b);
    rb.gable(w + 0.3, d + 0.2, 1.2, 0x5f7a94, 0, 0.16 + 2.3, 0, 0, { ao: 0 });
    m.addBatch('roof', rb);
    const db = new B();
    for (let i = 0; i < 4; i++) db.rbox(0.6, 0.5, 0.5, PAL_W[i % 3], -w / 2 + 0.6 + i * 0.7, 0, d / 2 + 0.6, 0, { r: 0.03, ao: 0.2 });
    db.rbox(1.2, 0.12, 1.2, P.woodLight, w / 2 - 0.9, 0, d / 2 + 0.7, 0, { r: 0.02, ao: 0 });
    m.addBatch('deco', db);
    m.sign('Warehouse', '📦', 0, 0.16 + 2.2, (d - 0.4) / 2 + 0.2, 1.7, '#fff0d0', '#3a4a5a');
    m.block(0, 0, w - 0.3, d - 0.3);
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    frontSpot(m, 'work', 'work', 'Work shift', '💼', 0, { work: 'sort' });
    m.height = 4; m.lit = { open: true };
  },
  terminal(m) {
    const { w, d } = m;
    const b = new B();
    foundation(b, w, d);
    b.rbox(w - 0.6, 0.2, d - 1.0, 0x6fa8dc, 0, 2.3, -0.1, 0, { r: 0.05, ao: 0 });
    for (const x of [-w / 2 + 0.5, w / 2 - 0.5]) for (const z of [-d / 2 + 0.5, d / 2 - 1.0]) b.cyl(0.07, 0.07, 2.2, P.metalDark, x, 0.16, z, { seg: 6, ao: 0.1 });
    b.rbox(w - 1.0, 1.3, 0.06, 0xbfe4f5, 0, 0.3, -d / 2 + 0.5, 0, { r: 0.02, ao: 0 });
    b.rbox(2.2, 0.08, 0.5, P.woodLight, -1.2, 0.52, -d / 2 + 0.95, 0, { r: 0.02, ao: 0 });
    b.box(0.06, 0.4, 0.4, P.metalDark, -2.2, 0.16, -d / 2 + 0.95, 0, { ao: 0 }); b.box(0.06, 0.4, 0.4, P.metalDark, -0.2, 0.16, -d / 2 + 0.95, 0, { ao: 0 });
    for (let i = 0; i < w - 1; i++) b.box(0.5, 0.01, 0.12, P.roadLine, -w / 2 + 0.9 + i, 0.17, d / 2 - 0.1, 0, { ao: 0 });
    b.cyl(0.04, 0.04, 2.0, P.metal, w / 2 - 0.3, 0, d / 2 + 0.3, { seg: 5, ao: 0.1 }); b.rbox(0.55, 0.45, 0.05, 0x3e7bd6, w / 2 - 0.3, 1.8, d / 2 + 0.3, 0, { r: 0.02, ao: 0 });
    m.addBatch('body', b);
    m.sign('Bus Terminal', '🚌', 0, 2.65, d / 2 - 1.0, 2.0, '#3e7bd6', '#ffffff');
    m.block(-w / 2 + 0.5, -d / 2 + 0.5, 0.2, 0.2); m.block(w / 2 - 0.5, -d / 2 + 0.5, 0.2, 0.2);
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    frontSpot(m, 'info', 'businfo', 'Bus timetable', '🚌', 0);
    m.height = 3; m.lit = { open: true };
  },
  station(m) {
    const { w, d } = m;
    const b = new B(), wb = new B(), rb = new B();
    foundation(b, w, d);
    b.rbox(w * 0.55, 2.3, 2.6, 0xe9d3b0, 0, 0.16, -d / 2 + 1.5, 0, { r: 0.06, ao: 0.3, fall: 1.2 });
    windowsGrid(wb, b, -1.6, 1.6, 1.0, -d / 2 + 2.8 + 0.01, 1, 3, 'z', 0.7, 0.8);
    b.rbox(1.3, 1.6, 0.1, P.woodDark, 0, 0.16, -d / 2 + 2.82, 0, { r: 0.02, ao: 0 });
    b.rbox(w, 0.28, 1.7, 0xcfc8b8, 0, 0.16, d / 2 - 1.2, 0, { r: 0.04, ao: 0.1 });
    for (let i = 0; i < 4; i++) b.cyl(0.07, 0.07, 1.9, 0x5c6572, -w / 2 + 1.2 + i * (w - 2.4) / 3, 0.44, d / 2 - 0.5, { seg: 6, ao: 0.1 });
    // rails
    b.box(w, 0.07, 0.07, P.metalDark, 0, 0.16, d / 2 - 0.1 + 0.0, 0, { ao: 0 }); b.box(w, 0.07, 0.07, P.metalDark, 0, 0.16, d / 2 + 0.3, 0, { ao: 0 });
    for (let i = 0; i < w * 2; i++) b.box(0.12, 0.05, 0.7, 0x7a5a3a, -w / 2 + 0.25 + i * 0.5, 0.13, d / 2 + 0.1, 0, { ao: 0 });
    m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
    rb.gable(w * 0.55 + 0.6, 3.2, 1.2, 0x8a5a44, 0, 0.16 + 2.3, -d / 2 + 1.5, 0, { ao: 0 });
    rb.rbox(w - 0.6, 0.14, 2.0, 0x4f74ad, 0, 2.4, d / 2 - 1.1, 0, { r: 0.04, ao: 0 });
    m.addBatch('roof', rb);
    // parked train
    const tr = new B();
    tr.rbox(2.2, 0.8, 0.7, 0x3e7bd6, -w / 2 + 2.6, 0.24, d / 2 + 0.1, 0, { r: 0.12, ao: 0.1 });
    tr.rbox(1.0, 0.5, 0.72, 0xffd23f, -w / 2 + 1.8, 1.0, d / 2 + 0.1, 0, { r: 0.08, ao: 0 });
    for (let c = 0; c < 2; c++) { tr.rbox(2.1, 0.75, 0.68, c ? 0xe5483f : 0xf0a05a, -w / 2 + 5.0 + c * 2.2, 0.24, d / 2 + 0.1, 0, { r: 0.1, ao: 0.1 }); for (let k = 0; k < 4; k++) tr.box(0.3, 0.28, 0.02, 0xbfe4f5, -w / 2 + 4.3 + c * 2.2 + k * 0.45, 0.62, d / 2 + 0.46, 0, { ao: 0 }); }
    for (let i = 0; i < 9; i++) tr.cyl(0.13, 0.13, 0.06, 0x2c2f38, -w / 2 + 1.9 + i * 0.72, 0.17, d / 2 - 0.2, { seg: 8, rx: Math.PI / 2, ao: 0 });
    m.addBatch('deco', tr);
    m.sign('Railway Station', '🚉', 0, 0.16 + 2.55, -d / 2 + 2.9, 1.9, '#fff6e5', '#4a3a2a');
    m.block(0, -d / 2 + 1.5, w * 0.55, 2.6); m.block(0, d / 2 - 0.2, w - 0.4, 0.4);   // building + the rail strip (the platform in between stays walkable)
    m.door = { x: 0, z: -d / 2 + 2.8, nx: 0, nz: 1 };   // the real door in the building front: you arrive on the platform
    frontSpot(m, 'travel', 'travel', 'Take the train', '🚆', 0, { travel: 'train', r: 1.8 }); m.spots[m.spots.length - 1].z = d / 2 - 2.0 + 0.1;
    m.height = 4; m.lit = { open: true };
  },
  harbour(m) {
    const { w, d } = m;
    const b = new B();
    b.rbox(w, 0.2, d - 2.4, 0xcdbfa0, 0, 0, -1.2, 0, { r: 0.04, ao: 0.1 });
    b.rbox(w - 1.0, 0.25, 2.6, 0xb98756, 0, 0.0, d / 2 - 1.4, 0, { r: 0.03, ao: 0.1 });
    for (let i = 0; i < w - 1; i++) b.box(0.03, 0.01, 2.5, 0x8a6038, -w / 2 + 1 + i, 0.26, d / 2 - 1.4, 0, { ao: 0 });
    for (let i = 0; i < 6; i++) b.cyl(0.1, 0.1, 0.8, 0x7a5a3a, -w / 2 + 0.8 + i * (w - 1.6) / 5, -0.5, d / 2 - 0.1, { seg: 6, ao: 0.1 });
    for (const x of [-w / 2 + 1.5, w / 2 - 1.5]) b.cyl(0.1, 0.12, 0.3, 0x2c2f38, x, 0.25, d / 2 - 0.2, { seg: 6, ao: 0 });
    // shed + crane
    b.rbox(3.2, 1.7, 2.2, 0xc88f6a, -w / 2 + 2.2, 0.2, -d / 2 + 1.6, 0, { r: 0.05, ao: 0.3 });
    b.gable(3.6, 2.6, 0.8, 0x6a7f94, -w / 2 + 2.2, 1.9, -d / 2 + 1.6, 0, { ao: 0 });
    b.box(0.2, 3.4, 0.2, 0xe5483f, w / 2 - 1.4, 0.2, -0.8, 0, { ao: 0.1 }); b.box(0.2, 0.2, 3.0, 0xe5483f, w / 2 - 1.4, 3.5, 0.5, 0, { ao: 0 });
    b.box(0.03, 2.0, 0.03, P.metalDark, w / 2 - 1.4, 1.5, 1.6, 0, { ao: 0 }); b.rbox(0.5, 0.4, 0.5, 0xffd23f, w / 2 - 1.4, 1.1, 1.6, 0, { r: 0.04, ao: 0 });
    for (let i = 0; i < 3; i++) b.rbox(0.7, 0.5, 0.5, [0x3e7bd6, 0xe5483f, 0x4caf62][i], 0.2 + i * 0.8, 0.2, -1.4, 0, { r: 0.03, ao: 0.2 });
    m.addBatch('body', b);
    // moored boat
    const bt = new B();
    bt.rbox(2.6, 0.5, 0.9, 0xf2f2f2, 0, 0.0, 0, 0, { r: 0.2, ao: 0.1 });
    bt.rbox(2.6, 0.12, 0.92, 0xe5483f, 0, 0.0, 0, 0, { r: 0.05, ao: 0 });
    bt.rbox(1.0, 0.5, 0.7, 0xffffff, -0.2, 0.5, 0, 0, { r: 0.08, ao: 0 }); bt.rbox(0.9, 0.2, 0.72, 0x7bb7e8, -0.2, 0.62, 0, 0, { r: 0.04, ao: 0 });
    bt.cyl(0.03, 0.03, 1.0, P.metal, 0.5, 0.5, 0, { seg: 5, ao: 0 });
    const boat = bt.mesh(MAT.vc); boat.position.set(-w / 2 + 3.4, -0.18, d / 2 + 0.9); m.layers.deco.add(boat);
    m.anim.push((dt, t) => { boat.position.y = -0.18 + Math.sin(t * 1.3) * 0.04; boat.rotation.z = Math.sin(t * 0.9) * 0.03; });
    m.sign('Harbour', '⚓', 0, 1.2, d / 2 - 2.9, 1.5, '#3e7bd6', '#ffffff');
    m.block(0, -1.2, w, d - 2.4);
    m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
    m.spot('travel', 0, d / 2 - 1.2, { kind: 'travel', label: 'Board a ship', icon: '🚢', travel: 'ship', r: 1.8 });
    m.height = 4; m.lit = { open: true };
  },
  airport(m) {
    const { w, d } = m;
    const b = new B(), wb = new B(), rb = new B();
    foundation(b, w, d);
    b.rbox(w - 0.2, 0.06, 2.8, 0x6c7580, 0, 0.14, d / 2 - 1.5, 0, { r: 0.02, ao: 0 });
    for (let i = 0; i < w - 1; i++) b.box(0.7, 0.01, 0.1, 0xf6f6f6, -w / 2 + 0.9 + i * 1.0, 0.2, d / 2 - 1.5, 0, { ao: 0 });
    b.rbox(7.0, 2.2, 3.0, 0xe6edf4, -1.5, 0.16, -d / 2 + 2.0, 0, { r: 0.08, ao: 0.25, fall: 1.2 });
    for (let i = 0; i < 5; i++) wb.box(1.0, 0.9, 0.08, 0xffffff, -4 + i * 1.3, 0.8, -d / 2 + 3.52, 0, { ao: 0 });
    b.cyl(0.45, 0.55, 3.6, 0xf2f2f2, w / 2 - 1.8, 0.16, -d / 2 + 1.6, { seg: 10, ao: 0.2, fall: 1.5 });
    b.cyl(0.9, 0.7, 0.9, 0x7fc0e8, w / 2 - 1.8, 3.76, -d / 2 + 1.6, { seg: 10, ao: 0 });
    b.cone(1.05, 0.5, 0xe5483f, w / 2 - 1.8, 4.66, -d / 2 + 1.6, { seg: 10, ao: 0 });
    m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
    rb.rbox(7.4, 0.22, 3.4, 0x6c8fb8, -1.5, 0.16 + 2.2, -d / 2 + 2.0, 0, { r: 0.05, ao: 0 });
    m.addBatch('roof', rb);
    // parked plane
    const pl = new B();
    pl.cap(0.32, 2.6, 0xfafafa, 0, 0.3, 0, { rz: Math.PI / 2, ao: 0.05 });
    pl.rbox(0.8, 0.06, 4.0, 0xe5483f, 0.2, 0.52, 0, 0, { r: 0.02, ao: 0 });
    pl.rbox(0.5, 0.9, 0.06, 0xe5483f, -1.5, 0.6, 0, 0, { r: 0.02, ao: 0 });
    pl.rbox(0.5, 0.05, 1.3, 0xe5483f, -1.5, 0.75, 0, 0, { r: 0.02, ao: 0 });
    for (let k = 0; k < 6; k++) pl.sph(0.07, 0x7fc0e8, 0.4 - k * 0.32, 0.68, 0.3, { ao: 0, ws: 5, hs: 4 });
    pl.cyl(0.09, 0.09, 0.2, 0x2c2f38, 0.5, 0.0, 0.5, { seg: 6, ao: 0 });
    const plane = pl.mesh(MAT.vc); plane.position.set(w / 2 - 4.5, 0.16, d / 2 - 1.5); m.layers.deco.add(plane);
    m.sign('Airport', '✈️', -1.5, 0.16 + 2.6, -d / 2 + 3.6, 1.8, '#3e7bd6', '#ffffff');
    m.block(-1.5, -d / 2 + 2.0, 7.0, 3.0); m.block(w / 2 - 1.8, -d / 2 + 1.6, 1.2, 1.2);
    m.door = { x: -1.5, z: -d / 2 + 3.5, nx: 0, nz: 1 };
    m.spot('travel', -1.5, -d / 2 + 4.4, { kind: 'travel', label: 'Board a plane', icon: '✈️', travel: 'plane', r: 1.8 });
    m.height = 5.5; m.lit = { open: true };
  },
  fountain(m) {
    const f = fountainMesh();
    m.layers.deco.add(f);
    m.anim.push((dt, t, night) => f.userData.anim(dt, t, night));
    m.block(0, 0, 1.7, 1.7);
    m.spot('fountain', 0, 1.35, { kind: 'park', label: 'Sit by the fountain', icon: '⛲', r: 1.3 });
    m.door = { x: 0, z: 1, nx: 0, nz: 1 };
    m.height = 1.6;
  }
};
const PAL_W = [0x3e7bd6, 0xe5483f, 0xf0a05a];

function medical(m, big) {
  const { w, d } = m;
  const b = new B(), wb = new B(), rb = new B();
  foundation(b, w, d);
  const floors = big ? 3 : 2, fh = 1.15;
  b.rbox(w - 0.4, floors * fh + 0.4, d - 0.5, 0xf4f6f8, 0, 0.16, 0, 0, { r: 0.08, ao: 0.3, fall: 1.4 });
  if (big) b.rbox(2.6, floors * fh + 1.4, d - 0.3, 0xe6ecf2, w / 2 - 2.0, 0.16, 0, 0, { r: 0.08, ao: 0.25, fall: 1.4 });
  for (let f = 0; f < floors; f++) windowsGrid(wb, b, -w / 2 + 1.2, w / 2 - (big ? 3.8 : 1.2), 0.9 + f * fh, (d - 0.5) / 2 + 0.01, 1, big ? 3 : 2, 'z', 0.7, 0.6);
  b.rbox(1.6, 0.14, 0.9, 0x3e7bd6, 0, 1.75, (d - 0.5) / 2 + 0.4, 0, { r: 0.03, ao: 0 });
  b.rbox(1.2, 1.5, 0.08, 0xbfe4f5, 0, 0.16, (d - 0.5) / 2 + 0.03, 0, { r: 0.02, ao: 0 });
  crossSign(b, 0, floors * fh - 0.2, (d - 0.5) / 2 + 0.06, 0.8);
  m.addBatch('body', b); m.addBatch('body', wb, m.winMat, { cast: false });
  rb.rbox(w - 0.1, 0.2, d, 0xcdd2d8, 0, 0.16 + floors * fh + 0.4, 0, 0, { r: 0.04, ao: 0 });
  if (big) { rb.cyl(1.0, 1.0, 0.08, 0x6c7683, -w / 2 + 2.2, 0.16 + floors * fh + 0.6, 0, { seg: 14, ao: 0 }); rb.box(0.14, 0.02, 0.7, 0xffffff, -w / 2 + 2.2 - 0.3, 0.16 + floors * fh + 0.66, 0, 0, { ao: 0 }); rb.box(0.14, 0.02, 0.7, 0xffffff, -w / 2 + 2.2 + 0.3, 0.16 + floors * fh + 0.66, 0, 0, { ao: 0 }); rb.box(0.7, 0.02, 0.14, 0xffffff, -w / 2 + 2.2, 0.16 + floors * fh + 0.66, 0, 0, { ao: 0 }); }
  m.addBatch('roof', rb);
  const db = new B(); db.rbox(1.6, 0.12, 0.7, P.concrete, 0, 0, d / 2 + 0.3, 0, { r: 0.03, ao: 0 });
  db.cyl(0.2, 0.2, 0.28, 0xffffff, 1.4, 0, d / 2 + 0.6, { seg: 8, ao: 0.1 }); db.sph(0.14, 0xff6b9a, 1.4, 0.38, d / 2 + 0.6, { ao: 0, ws: 6, hs: 4 });
  m.addBatch('deco', db);
  m.block(0, 0, w - 0.3, d - 0.6);
  m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
  frontSpot(m, 'heal', 'heal', big ? 'Hospital check-up' : 'Clinic check-up', '🩺', 0);
  m.height = floors * fh + 1.5; m.lit = { open: true };
}

function generic(m) {
  const { w, d } = m;
  const b = new B();
  b.rbox(w, 2.2, d, 0xdddddd, 0, 0, 0, 0, { r: 0.08 });
  m.addBatch('body', b);
  m.block(0, 0, w, d);
  m.door = { x: 0, z: d / 2, nx: 0, nz: 1 };
  m.height = 3;
}

// A two-tier fountain. Nothing shares a height with anything else (the old pool surface was coplanar with the basin's top face, which z-fought into shimmering streaks):
// pool bed 0.26 < water 0.32 < rim 0.385; upper bowl 1.04 < water 1.06 < rim 1.11.
// The water MOVES: a jet shoots up from the nozzle and falls back into the upper bowl, the upper bowl spills over its lip in a veil of streaming water (scrolling streak texture)
// plus falling drops that splash into the pool, and ripples spread on both surfaces. One InstancedMesh for all drops, one veil, five ripple rings: ~8 draw calls.
// g.userData.anim(dt, t, night) is called every frame by the building (m.anim).
export function fountainMesh() {
  const g = new THREE.Group();
  const stone = 0xdad5c8, lip = 0xe6e1d4;
  const b = new B();
  b.cyl(0.97, 1.0, 0.26, stone, 0, 0, 0, { seg: 20, ao: 0.2 });                                                     // basin body: its top face is the pool bed
  b.add(new THREE.TorusGeometry(0.88, 0.085, 6, 20), lip, 0, 0.3, 0, 0, { rx: Math.PI / 2, ao: 0 });               // rounded rim
  b.cyl(0.14, 0.2, 0.7, stone, 0, 0.26, 0, { seg: 10, ao: 0.1 });                                                  // pedestal
  b.cyl(0.42, 0.14, 0.14, stone, 0, 0.9, 0, { seg: 16, ao: 0 });                                                   // upper bowl
  b.add(new THREE.TorusGeometry(0.37, 0.05, 6, 16), lip, 0, 1.06, 0, 0, { rx: Math.PI / 2, ao: 0 });                // its lip
  b.cyl(0.045, 0.07, 0.2, stone, 0, 1.04, 0, { seg: 8, ao: 0 });                                                   // nozzle
  g.add(b.mesh(MAT.vc));
  const wb = new B();
  wb.cyl(0.82, 0.82, 0.02, 0x6fc3ee, 0, 0.3, 0, { seg: 24, ao: 0 });                                               // pool surface
  wb.cyl(0.33, 0.33, 0.02, 0x6fc3ee, 0, 1.04, 0, { seg: 16, ao: 0 });                                              // upper bowl surface
  wb.cyl(0.026, 0.034, 0.1, 0xbfe9ff, 0, 1.2, 0, { seg: 6, ao: 0 });                                               // the column leaving the nozzle
  g.add(wb.mesh(MAT.water, { cast: false }));

  // ---- falling water ----
  const baseDrop = new THREE.Color(0xe3f5ff), baseVeil = new THREE.Color(0xdff3ff);
  const dropMat = new THREE.MeshBasicMaterial({ color: baseDrop.clone(), transparent: true, opacity: 0.92, depthWrite: false });
  const NJ = 16, NS = 20, NK = 3;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 6, 4), dropMat, NJ + NS * NK);
  drops.frustumCulled = false; g.add(drops);
  // veil: an open cone from the upper lip (r 0.43, y 1.03) down to the pool (r 0.55, y 0.31) wearing a streak texture that scrolls downwards
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128;
  const cx = cv.getContext('2d'); cx.fillStyle = 'rgba(255,255,255,0.16)'; cx.fillRect(0, 0, 64, 128);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 30; i++) {
    const x = rnd() * 64, w = 1 + rnd() * 2.6, y0 = rnd() * 128, len = 28 + rnd() * 70, a = 0.35 + rnd() * 0.55;
    for (const dy of [0, -128]) { const gr = cx.createLinearGradient(0, y0 + dy, 0, y0 + dy + len); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(x, y0 + dy, w, len); }
  }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  const veilMat = new THREE.MeshBasicMaterial({ map: tex, color: baseVeil.clone(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.55, 0.72, 32, 1, true), veilMat); veil.position.y = 0.67; g.add(veil);
  // ripples
  const rings = [], ringGeo = new THREE.RingGeometry(0.93, 1, 40); ringGeo.rotateX(-Math.PI / 2);
  const mkRing = (y, r0, r1, per, off) => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.position.y = y; m.userData = { r0, r1, per, off }; g.add(m); rings.push(m); };
  for (let i = 0; i < 3; i++) mkRing(0.333, 0.5, 0.8, 1.7, i / 3);
  for (let i = 0; i < 2; i++) mkRing(1.072, 0.06, 0.31, 1.1, i / 2);
  const dummy = new THREE.Object3D();
  let clock = 0;
  g.userData.anim = (dt, t, night = 0) => {
    clock += dt;
    let n = 0;
    // the jet: each drop is thrown up from the nozzle (y 1.26) with its own speed and sideways drift and falls back into the upper bowl
    for (let i = 0; i < NJ; i++) {
      const vy = 1.5 + (i % 4) * 0.13, hs = 0.05 + (i % 5) * 0.045, T = (vy + Math.sqrt(vy * vy + 2.28)) / 6;
      const tt = ((clock / T + i / NJ) % 1) * T, a = i * 2.399;
      dummy.position.set(Math.cos(a) * hs * tt, 1.26 + vy * tt - 3 * tt * tt, Math.sin(a) * hs * tt);
      dummy.scale.set(1, 0.9 + Math.abs(vy - 6 * tt) * 0.35, 1); dummy.updateMatrix(); drops.setMatrixAt(n++, dummy.matrix);
    }
    // the spill: drops leave the upper lip and fall (accelerating, drifting outwards) into the pool
    const TF = 0.487;
    for (let j = 0; j < NS; j++) {
      const a = j / NS * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let k = 0; k < NK; k++) {
        const tt = ((clock / TF + k / NK + j * 0.137) % 1) * TF, r = 0.43 + 0.25 * tt;
        dummy.position.set(ca * r, 1.03 - 3 * tt * tt, sa * r);
        dummy.scale.set(1, 1 + 6 * tt * 0.4, 1); dummy.updateMatrix(); drops.setMatrixAt(n++, dummy.matrix);
      }
    }
    drops.instanceMatrix.needsUpdate = true;
    tex.offset.y = (tex.offset.y + dt * 1.6) % 1;
    const k = 1 - 0.55 * night;   // dimmer at night
    dropMat.color.copy(baseDrop).multiplyScalar(k); veilMat.color.copy(baseVeil).multiplyScalar(k);
    for (const m of rings) { const u = m.userData, p = (clock / u.per + u.off) % 1; m.scale.setScalar(u.r0 + (u.r1 - u.r0) * p); m.material.opacity = 0.6 * Math.sin(Math.PI * p) * k; }
    void t;
  };
  g.userData.anim(0, 0, 0);   // fill the instance matrices once so the first frame is not empty
  return g;
}
void label;
