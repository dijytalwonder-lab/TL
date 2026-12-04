// Toy-like vehicles: bike, car, bus (open-sided so the passenger is visible), train, ship, biplane. All face +z, wheels at y=0.
import * as THREE from 'three';
import { Batch, M, PAL } from './mat.js';

const glass = new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.38 });

function wheel(r, w, color = 0x2c2f38) {
  const b = new Batch();
  b.cyl(r, r, w, color, 0, -w / 2, 0, { seg: 10, rz: Math.PI / 2, ao: 0 });
  b.cyl(r * 0.5, r * 0.5, w + 0.02, 0xd9dde3, 0, -(w + 0.02) / 2, 0, { seg: 8, rz: Math.PI / 2, ao: 0 });
  return b.mesh(M.vc);
}

// A small bicycle sized for the chibi riders (adult legs are only 0.27 long): saddle at 0.27, pedals on a turning crank, handlebars with grips.
// userData: spin (wheels), crank (group at the bottom bracket, turns with the pedals), seat (hip target), grips (hand targets), bb / crankR (pedal circle).
export function makeBike() {
  const g = new THREE.Group();
  const spin = [], R = 0.17, RED = 0xe5483f, DARK = 0x2c2f38, GREY = 0xb7c0c9;
  for (const z of [-0.31, 0.31]) {
    const t = new Batch();
    t.torus(R, 0.026, DARK, 0, 0, 0, { ry: Math.PI / 2, ao: 0 });
    t.cyl(0.006, 0.006, R * 2, GREY, 0, -R, 0, { seg: 4, ao: 0 });
    t.cyl(0.006, 0.006, R * 2, GREY, 0, -R, 0, { seg: 4, rx: Math.PI / 2, ao: 0 });
    t.cyl(0.02, 0.02, 0.06, 0x8c95a1, 0, -0.03, 0, { seg: 6, rz: Math.PI / 2, ao: 0 });   // hub
    const m = t.mesh(M.vc); m.position.set(0, R, z); g.add(m); spin.push(m);
  }
  // frame tubes lie in the plane x = 0; points are (y, z)
  const f = new Batch();
  const tube = (y1, z1, y2, z2, r, col) => { const dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dy, dz); f.cyl(r, r, len, col, 0, (y1 + y2) / 2 - len / 2, (z1 + z2) / 2, { seg: 5, rx: Math.atan2(dz, dy), ao: 0 }); };
  const BB = [0.12, 0.0], ST = [0.25, -0.08], HB = [0.27, 0.25], HT = [0.34, 0.25], RH = [R, -0.31], FH = [R, 0.31];
  tube(BB[0], BB[1], ST[0], ST[1], 0.018, RED);            // seat tube
  tube(BB[0], BB[1], HB[0], HB[1], 0.018, RED);            // down tube
  tube(0.24, -0.075, HT[0], HT[1], 0.016, RED);            // top tube
  tube(BB[0], BB[1], RH[0], RH[1], 0.014, RED);            // chain stay
  tube(ST[0], ST[1], RH[0], RH[1], 0.014, RED);            // seat stay
  tube(HB[0], HB[1], FH[0], FH[1], 0.016, DARK);           // fork
  tube(HT[0], HT[1], 0.42, 0.25, 0.014, GREY);             // stem
  f.box(0.34, 0.022, 0.022, DARK, 0, 0.41, 0.25, 0, { ao: 0 });                          // handlebar
  for (const sx of [-1, 1]) f.cyl(0.016, 0.016, 0.07, 0xffd23f, sx * 0.17, 0.4, 0.25, { seg: 6, rz: Math.PI / 2, ao: 0 });   // grips
  f.rbox(0.09, 0.03, 0.2, DARK, 0, 0.245, -0.1, 0, { r: 0.012, ao: 0 });                // saddle (top 0.275)
  f.cyl(0.02, 0.02, 0.07, 0x6a6a74, 0, 0.18, -0.08, { seg: 5, ao: 0 });                  // seat post
  f.sph(0.03, 0xfff2b0, 0, 0.36, 0.3, { ao: 0, ws: 6, hs: 5 });                          // headlamp
  g.add(f.mesh(M.vc));
  // crank: turns about the x axis at the bottom bracket; right pedal starts straight up
  const cr = 0.075, c = new Batch();
  c.cyl(0.05, 0.05, 0.012, 0x8c95a1, 0.04, 0, 0, { seg: 10, rz: Math.PI / 2, ao: 0 });  // chain ring
  c.cyl(0.012, 0.012, cr, 0x6a6a74, 0.055, 0, 0, { seg: 4, ao: 0 });                       // right crank arm (up)
  c.cyl(0.012, 0.012, cr, 0x6a6a74, -0.055, -cr, 0, { seg: 4, ao: 0 });                     // left crank arm (down)
  c.box(0.07, 0.014, 0.045, DARK, 0.085, cr, 0, 0, { ao: 0 });                             // right pedal
  c.box(0.07, 0.014, 0.045, DARK, -0.085, -cr, 0, 0, { ao: 0 });                           // left pedal
  const crank = c.mesh(M.vc); crank.position.set(0, BB[0], BB[1]); g.add(crank);
  g.userData.spin = spin;
  g.userData.crank = crank;
  g.userData.bb = { y: BB[0], z: BB[1] }; g.userData.crankR = cr;
  g.userData.seat = { x: 0, y: 0.275, z: -0.09 };
  g.userData.grips = [[-0.165, 0.4, 0.25], [0.165, 0.4, 0.25]];
  return g;
}

export function makeCar(color = 0xff6b6b) {
  const g = new THREE.Group();
  const b = new Batch();
  b.rbox(1.0, 0.32, 2.0, color, 0, 0.18, 0, 0, { r: 0.12, ao: 0.2 });
  b.rbox(0.96, 0.2, 0.7, color, 0, 0.42, 0.62, 0, { r: 0.08, ao: 0 });
  b.rbox(0.9, 0.12, 0.5, color, 0, 0.42, -0.72, 0, { r: 0.06, ao: 0 });
  b.rbox(0.9, 0.02, 0.06, 0xbfe8ff, 0, 0.62, 0.3, 0, { r: 0.01, ao: 0 });
  b.box(0.04, 0.34, 0.04, 0x2c2f38, -0.44, 0.5, 0.3, 0, { ao: 0 }); b.box(0.04, 0.34, 0.04, 0x2c2f38, 0.44, 0.5, 0.3, 0, { ao: 0 });
  b.rbox(0.7, 0.12, 0.34, 0x3a3f4c, 0, 0.42, -0.1, 0, { r: 0.04, ao: 0 });  // seat
  b.sph(0.1, 0xfff2b0, -0.32, 0.4, 1.0, { ao: 0, ws: 7, hs: 5 }); b.sph(0.1, 0xfff2b0, 0.32, 0.4, 1.0, { ao: 0, ws: 7, hs: 5 });
  b.rbox(0.9, 0.06, 0.04, 0xffffff, 0, 0.26, 1.02, 0, { r: 0.01, ao: 0 });
  b.rbox(0.18, 0.1, 0.04, 0xe5483f, -0.34, 0.4, -1.0, 0, { r: 0.01, ao: 0 }); b.rbox(0.18, 0.1, 0.04, 0xe5483f, 0.34, 0.4, -1.0, 0, { r: 0.01, ao: 0 });
  g.add(b.mesh(M.vc));
  const spin = [];
  for (const [x, z] of [[-0.52, 0.65], [0.52, 0.65], [-0.52, -0.65], [0.52, -0.65]]) { const w = wheel(0.2, 0.16); w.position.set(x, 0.2, z); g.add(w); spin.push(w); }
  g.userData.spin = spin;
  g.userData.seat = { x: 0, y: 0.46, z: -0.1 };
  return g;
}

export function makeBus(color = 0xffb02e) {
  const g = new THREE.Group();
  const b = new Batch();
  b.rbox(1.45, 0.62, 3.9, color, 0, 0.22, 0, 0, { r: 0.14, ao: 0.2 });
  b.rbox(1.47, 0.12, 3.92, 0xffffff, 0, 0.5, 0, 0, { r: 0.04, ao: 0 });
  // roof on posts (open sides: the passenger is visible)
  b.rbox(1.5, 0.12, 3.5, color, 0, 1.72, -0.15, 0, { r: 0.06, ao: 0 });
  b.rbox(1.0, 0.08, 0.12, 0xffffff, 0, 1.86, 0.9, 0, { r: 0.02, ao: 0 });
  for (const x of [-0.68, 0.68]) for (const z of [-1.7, -0.5, 0.7, 1.55]) b.box(0.07, 0.9, 0.07, 0xffffff, x, 0.84, z, 0, { ao: 0 });
  b.rbox(1.3, 0.1, 0.3, 0xffffff, 0, 1.0, 1.7, 0, { r: 0.03, ao: 0 });         // dash
  b.rbox(1.3, 0.55, 0.06, 0x2f3a4a, 0, 0.84, 1.95, 0, { r: 0.03, ao: 0 });       // front panel under glass
  b.rbox(1.0, 0.28, 0.4, 0xf2f2f2, 0, 1.78, 0.9, 0, { r: 0.04, ao: 0 });
  // seats
  for (let i = 0; i < 4; i++) for (const x of [-0.42, 0.42]) { b.rbox(0.38, 0.1, 0.4, 0xe5483f, x, 0.78, -1.5 + i * 0.7, 0, { r: 0.03, ao: 0 }); b.rbox(0.38, 0.4, 0.07, 0xe5483f, x, 0.8, -1.7 + i * 0.7, 0, { r: 0.03, ao: 0 }); }
  b.rbox(0.12, 0.1, 0.04, 0xfff2b0, -0.5, 0.3, 1.97, 0, { r: 0.01, ao: 0 }); b.rbox(0.12, 0.1, 0.04, 0xfff2b0, 0.5, 0.3, 1.97, 0, { r: 0.01, ao: 0 });
  b.rbox(0.9, 0.06, 0.04, 0x3a3f4c, 0, 0.18, 1.98, 0, { r: 0.01, ao: 0 });
  g.add(b.mesh(M.vc));
  const gl = new Batch(); gl.box(1.3, 0.62, 0.04, 0xffffff, 0, 1.08, 1.98, 0, { ao: 0 });
  const gm = gl.mesh(glass, { cast: false }); g.add(gm);
  const spin = [];
  for (const [x, z] of [[-0.74, 1.25], [0.74, 1.25], [-0.74, -1.25], [0.74, -1.25]]) { const w = wheel(0.28, 0.2); w.position.set(x, 0.28, z); g.add(w); spin.push(w); }
  g.userData.spin = spin;
  g.userData.seats = [{ x: -0.42, y: 0.82, z: -0.3 }, { x: 0.42, y: 0.82, z: -0.3 }, { x: -0.42, y: 0.82, z: 0.4 }];
  g.userData.driver = { x: -0.35, y: 0.82, z: 1.35 };
  return g;
}

// toy train: engine + open-top carriages
export function makeTrain(cars = 2) {
  const g = new THREE.Group();
  const b = new Batch();
  b.rbox(1.3, 0.9, 2.2, 0x3e7bd6, 0, 0.3, 0, 0, { r: 0.16, ao: 0.2 });
  b.rbox(1.34, 0.16, 2.24, 0xffd23f, 0, 0.55, 0, 0, { r: 0.04, ao: 0 });
  b.rbox(1.2, 0.5, 0.9, 0x2f6ac0, 0, 1.2, -0.55, 0, { r: 0.08, ao: 0 });
  b.cyl(0.28, 0.3, 0.7, 0x2c2f38, 0, 1.2, 0.65, { seg: 10, ao: 0 });
  b.cyl(0.36, 0.28, 0.14, 0xffd23f, 0, 1.88, 0.65, { seg: 10, ao: 0 });
  b.cone(0.5, 0.4, 0xe5483f, 0, 1.2, 0.95, { seg: 4, rx: Math.PI / 2, ao: 0 });
  b.sph(0.14, 0xfff2b0, 0, 0.75, 1.14, { ao: 0, ws: 7, hs: 5 });
  g.add(b.mesh(M.vc));
  const spin = [];
  for (const z of [-0.7, 0.2, 0.9]) for (const x of [-0.68, 0.68]) { const w = wheel(0.3, 0.12); w.position.set(x, 0.3, z); g.add(w); spin.push(w); }
  const seats = [];
  for (let c = 0; c < cars; c++) {
    const z = -2.5 - c * 2.6, cb = new Batch();
    const colr = c ? 0xe5483f : 0xf0a05a;
    cb.rbox(1.3, 0.6, 2.3, colr, 0, 0.3, z, 0, { r: 0.12, ao: 0.2 });
    cb.rbox(1.34, 0.1, 2.34, 0xffffff, 0, 0.62, z, 0, { r: 0.03, ao: 0 });
    for (let k = 0; k < 2; k++) { cb.rbox(1.0, 0.1, 0.5, 0xf6e7c8, 0, 0.9, z - 0.55 + k * 1.1, 0, { r: 0.03, ao: 0 }); cb.rbox(1.0, 0.5, 0.08, 0xf6e7c8, 0, 0.92, z - 0.78 + k * 1.1, 0, { r: 0.03, ao: 0 }); }
    for (const x of [-0.62, 0.62]) for (const dz of [-1.0, 1.0]) cb.box(0.06, 0.9, 0.06, 0xffffff, x, 0.7, z + dz, 0, { ao: 0 });
    cb.rbox(1.4, 0.1, 2.4, colr, 0, 1.62, z, 0, { r: 0.04, ao: 0 });
    g.add(cb.mesh(M.vc));
    for (const dz of [-0.8, 0.8]) for (const x of [-0.68, 0.68]) { const w = wheel(0.26, 0.12); w.position.set(x, 0.26, z + dz); g.add(w); spin.push(w); }
    seats.push({ x: 0, y: 0.98, z: z - 0.05 });
    // coupling
    const cp = new Batch(); cp.box(0.1, 0.1, 0.4, 0x2c2f38, 0, 0.35, z + 1.3, 0, { ao: 0 }); g.add(cp.mesh(M.vc));
  }
  g.userData.spin = spin; g.userData.seats = seats;
  return g;
}

export function makeShip() {
  const g = new THREE.Group();
  const b = new Batch();
  // tapered hull from stacked rounded boxes
  b.rbox(1.9, 0.5, 3.0, 0xe5483f, 0, -0.1, -0.4, 0, { r: 0.2, ao: 0.1 });
  b.rbox(1.6, 0.5, 2.2, 0xe5483f, 0, -0.1, 1.2, 0, { r: 0.22, ao: 0.1 });
  b.rbox(1.0, 0.4, 0.9, 0xe5483f, 0, -0.05, 2.35, 0, { r: 0.2, ao: 0.1 });
  b.rbox(2.0, 0.14, 3.2, 0xf6f0e0, 0, 0.4, -0.4, 0, { r: 0.06, ao: 0 });
  b.rbox(1.7, 0.14, 2.3, 0xf6f0e0, 0, 0.4, 1.2, 0, { r: 0.06, ao: 0 });
  b.rbox(1.4, 0.8, 1.4, 0xfafafa, 0, 0.54, -0.5, 0, { r: 0.08, ao: 0.1 });
  b.rbox(1.0, 0.6, 1.0, 0xfafafa, 0, 1.34, -0.5, 0, { r: 0.08, ao: 0 });
  for (let i = 0; i < 4; i++) { b.box(0.22, 0.2, 0.04, 0x6fb4ee, -0.5 + i * 0.33, 0.9, 0.23, 0, { ao: 0 }); }
  b.cyl(0.2, 0.25, 0.8, 0xffd23f, 0, 1.9, -0.7, { seg: 8, ao: 0 });
  b.cyl(0.21, 0.21, 0.16, 0x2c2f38, 0, 2.55, -0.7, { seg: 8, ao: 0 });
  b.cyl(0.03, 0.03, 1.4, 0xb7c0c9, 0, 1.94, 0.9, { seg: 5, ao: 0 });
  b.box(0.5, 0.3, 0.02, 0xffffff, 0.3, 3.0, 0.9, 0, { ao: 0 });
  // deck rails
  for (let i = 0; i < 6; i++) { b.box(0.04, 0.3, 0.04, 0xffffff, -0.85, 0.54, 0.4 + i * 0.35, 0, { ao: 0 }); b.box(0.04, 0.3, 0.04, 0xffffff, 0.85, 0.54, 0.4 + i * 0.35, 0, { ao: 0 }); }
  g.add(b.mesh(M.vc));
  g.userData.seats = [{ x: 0.0, y: 0.54, z: 1.5 }];
  return g;
}

export function makePlane() {
  const g = new THREE.Group();
  const b = new Batch();
  b.cap(0.34, 2.2, 0xfafafa, 0, 0.0, 0, { rx: Math.PI / 2, ao: 0.05 });
  b.sph(0.32, 0xe5483f, 0, 0.0, 1.55, { ao: 0, ws: 10, hs: 8 });
  b.rbox(3.6, 0.07, 0.8, 0xe5483f, 0, 0.35, 0.4, 0, { r: 0.03, ao: 0 });
  b.rbox(3.6, 0.07, 0.8, 0xffd23f, 0, -0.1, 0.4, 0, { r: 0.03, ao: 0 });
  for (const x of [-1.2, 1.2]) { b.box(0.05, 0.5, 0.05, 0xb98756, x, -0.1, 0.55, 0, { ao: 0 }); b.box(0.05, 0.5, 0.05, 0xb98756, x, -0.1, 0.25, 0, { ao: 0 }); }
  b.rbox(1.3, 0.06, 0.5, 0xe5483f, 0, 0.22, -1.7, 0, { r: 0.02, ao: 0 });
  b.rbox(0.07, 0.6, 0.5, 0xe5483f, 0, 0.25, -1.7, 0, { r: 0.02, ao: 0 });
  b.rbox(0.5, 0.1, 0.55, 0x2c2f38, 0, 0.32, 0.3, 0, { r: 0.04, ao: 0 });   // cockpit rim
  for (const x of [-0.4, 0.4]) b.cyl(0.14, 0.14, 0.1, 0x2c2f38, x, -0.38, 0.5, { seg: 8, rz: Math.PI / 2, ao: 0 });
  g.add(b.mesh(M.vc));
  const prop = new Batch();
  prop.box(0.08, 0.9, 0.04, 0x6a4a2a, 0, -0.45, 0, 0, { ao: 0 });
  prop.box(0.9, 0.08, 0.04, 0x6a4a2a, 0, -0.04, 0, 0, { ao: 0 });
  const pm = prop.mesh(M.vc); pm.position.set(0, 0, 1.9); g.add(pm);
  g.userData.prop = pm;
  g.userData.seats = [{ x: 0, y: 0.34, z: 0.3 }];
  return g;
}

void PAL;
