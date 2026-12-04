// Journey cutscene: the miniature world scrolls past a train, ship or biplane while the player rides.
import * as THREE from 'three';
import { makeTrain, makeShip, makePlane } from '../gfx/vehicles.js';
import { Batch, M, PAL } from '../gfx/mat.js';
import { InstancePool } from '../gfx/instances.js';
import { propGeometry } from '../gfx/props.js';
import { FORMS } from '../gfx/person.js';
import { rng } from '../core/util.js';

const ZB = 46;   // scenery wraps between -ZB and +ZB

function houseGeo(seed) {
  const b = new Batch(), w = [PAL.cream, PAL.peach, PAL.mint, PAL.sky, PAL.pink][seed % 5];
  b.rbox(1.6, 1.0, 1.3, w, 0, 0, 0, 0, { r: 0.05 });
  b.gable(1.9, 1.6, 0.8, [PAL.roofRed, PAL.roofTeal, PAL.roofBrown][seed % 3], 0, 1.0, 0, 0, { ao: 0 });
  return b.geometry();
}
function cloudGeo() {
  const b = new Batch();
  for (let i = 0; i < 5; i++) b.ico(1.0 + (i % 3) * 0.3, 0xffffff, (i - 2) * 1.2, (i % 2) * 0.3, ((i * 7) % 3 - 1) * 0.5, { detail: 1, sy: 0.6, ao: 0.4, gy: -0.6, fall: 1.8 });
  return b.geometry();
}
function fieldGeo(c) { const b = new Batch(); b.box(5, 0.2, 7, c, 0, 0, 0, 0, { ao: 0 }); return b.geometry(); }
function foamGeo() { const b = new Batch(); b.box(0.06, 0.03, 1.4, 0xffffff, 0, 0, 0, 0, { ao: 0 }); b.box(0.06, 0.03, 0.9, 0xffffff, 0.5, 0, 0.3, 0, { ao: 0 }); return b.geometry(); }
function islandGeo() { const b = new Batch(); b.ico(2.4, 0xf0dfae, 0, -0.6, 0, { detail: 1, sy: 0.35, ao: 0.2 }); b.ico(1.6, 0x6cc070, 0, 0.1, 0, { detail: 1, sy: 0.4, ao: 0.2 }); return b.geometry(); }
function buoyGeo() { const b = new Batch(); b.cone(0.22, 0.6, 0xe5483f, 0, 0, 0, { seg: 8 }); b.cyl(0.23, 0.23, 0.1, 0xffffff, 0, 0.25, 0, { seg: 8 }); return b.geometry(); }
function hillGeo(c) { const b = new Batch(); b.ico(5, c, 0, -2.5, 0, { detail: 1, sy: 0.55, ao: 0.2 }); return b.geometry(); }
function sleeperGeo() { const b = new Batch(); b.box(2.4, 0.08, 0.3, 0x7a5a3a, 0, 0, 0, 0, { ao: 0 }); return b.geometry(); }

export class Journey {
  constructor(G, mode, dest) {
    this.G = G; this.mode = mode; this.dest = dest;
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.rnd = rng(dest.n * 31 + 7);
    this.items = []; this.pools = [];
    this.t = 0; this.skip = false;
    this.dur = mode === 'train' ? 20 : mode === 'ship' ? 22 : 24;
    this.speed = mode === 'train' ? 13 : mode === 'ship' ? 7 : 22;
    this.vehicle = mode === 'train' ? makeTrain(2) : mode === 'ship' ? makeShip() : makePlane();
    this.vehicle.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.group.add(this.vehicle);
    this.build();
    // seat the player
    const P = G.player;
    P.setRide(null); P.stop();
    this.vehicle.add(P.root);
    const seat = this.vehicle.userData.seats[0];
    P.root.position.set(seat.x, seat.y, seat.z); P.root.rotation.y = 0;
    P.person.group.position.set(0, 0, 0);
    P.person.group.scale.setScalar(FORMS[P.form].scale * (mode === 'plane' ? 0.7 : 0.95));
    P.person.setPose(mode === 'ship' ? 'wave' : 'sit');
    P.snapped = true; P.mode = 'bus';
    this.prop = this.vehicle.userData.prop;
  }
  pool(geo, mat, n) { const p = new InstancePool(this.group, geo, mat, n, { cast: false }); this.pools.push(p); return p; }
  scatter(pool, n, xr, y, o = {}) {
    for (let i = 0; i < n; i++) {
      const side = this.rnd() > 0.5 ? 1 : -1, x = side * (xr[0] + this.rnd() * (xr[1] - xr[0]));
      const z = -ZB + this.rnd() * ZB * 2;
      const s = (o.s || 1) * (0.8 + this.rnd() * 0.5);
      const id = pool.add(x, y, z, this.rnd() * 6, s, o.color);
      if (id >= 0) this.items.push({ pool, id, x, y, z, ry: this.rnd() * 6, s, mul: o.mul || 1 });
    }
  }
  build() {
    const mode = this.mode, c = new THREE.Color(this.dest.color || 0x86c95e);
    const base = new Batch();
    if (mode === 'train') {
      base.rbox(34, 0.5, 130, 0x86c95e, 0, -0.5, 0, 0, { r: 0.1, ao: 0 });
      base.rbox(3.4, 0.2, 130, 0xc9c1b0, 0, -0.05, 0, 0, { r: 0.05, ao: 0 });
      base.box(0.1, 0.1, 130, 0x8a93a0, -0.7, 0.15, 0, 0, { ao: 0 }); base.box(0.1, 0.1, 130, 0x8a93a0, 0.7, 0.15, 0, 0, { ao: 0 });
      this.group.add(base.mesh(M.ground));
      const sl = this.pool(sleeperGeo(), M.vc, 60);
      for (let i = 0; i < 60; i++) { const z = -ZB + (i / 60) * ZB * 2, id = sl.add(0, 0.05, z, 0, 1); this.items.push({ pool: sl, id, x: 0, y: 0.05, z, ry: 0, s: 1, mul: 1 }); }
      const snow = this.dest.id === 'mountain';
      this.scatter(this.pool(propGeometry(snow ? 'pine' : 'oak'), M.veg, 40), 40, [3, 14], 0.05, { s: 1.1 });
      this.scatter(this.pool(propGeometry('pine'), M.veg, 24), 24, [4, 15], 0.05, { s: 1.2 });
      this.scatter(this.pool(propGeometry('bush'), M.veg, 24), 24, [2.5, 9], 0.05);
      this.scatter(this.pool(houseGeo(1), M.vc, 14), 14, [5, 12], 0.05);
      this.scatter(this.pool(houseGeo(3), M.vc, 14), 14, [6, 13], 0.05);
      this.scatter(this.pool(propGeometry('lampPost'), M.vc, 20), 20, [2, 2.2], 0.05);
      this.scatter(this.pool(hillGeo(snow ? 0xe8eff6 : 0x7cc060), M.vc, 10), 10, [13, 19], 0.0, { s: 1.6 });
      this.scatter(this.pool(propGeometry('rock'), M.vc, 14), 14, [2.5, 10], 0.05);
    } else if (mode === 'ship') {
      const wat = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3fb4e0, roughness: 0.2, metalness: 0.1 }));
      wat.position.y = -0.35; wat.receiveShadow = true; this.group.add(wat);
      this.scatter(this.pool(foamGeo(), M.vc, 60), 60, [1, 18], -0.3, { mul: 1 });
      this.scatter(this.pool(islandGeo(), M.vc, 6), 6, [9, 22], 0.0, { s: 1.4, mul: 0.9 });
      this.scatter(this.pool(propGeometry('palm'), M.veg, 10), 10, [9, 21], 0.1, { mul: 0.9, s: 1 });
      this.scatter(this.pool(buoyGeo(), M.vc, 12), 12, [3, 8], -0.2);
    } else {
      this.skyMode = true;
      this.scatter(this.pool(cloudGeo(), M.vc, 24), 24, [3, 16], -3.5, { s: 1.5, mul: 0.55 });
      this.scatter(this.pool(cloudGeo(), M.vc, 14), 14, [6, 22], -7, { s: 2.2, mul: 0.6 });
      const cols = [0x86c95e, 0xd9c35a, 0x6cb04a, 0xc89f58, 0x9cd070];
      cols.forEach((cc, i) => this.scatter(this.pool(fieldGeo(cc), M.vc, 10), 10, [0, 24], -17, { s: 1.2, mul: 1 + i * 0.0 }));
      this.scatter(this.pool(propGeometry('oak'), M.veg, 24), 24, [0, 24], -16.8, { s: 1.4 });
    }
    void c;
  }
  // returns true when finished
  update(dt) {
    const G = this.G;
    const k = this.skip ? 5 : 1;
    this.t += dt * k;
    const sp = this.speed * k;
    for (const it of this.items) {
      it.z -= sp * dt * it.mul;
      if (it.z < -ZB) it.z += ZB * 2;
      it.pool.set(it.id, it.x, it.y, it.z, it.ry, it.s);
    }
    for (const p of this.pools) p.flush();
    const t = this.t, v = this.vehicle;
    if (this.mode === 'ship') { v.position.y = Math.sin(t * 1.6) * 0.07; v.rotation.z = Math.sin(t * 1.1) * 0.035; v.rotation.x = Math.sin(t * 0.8) * 0.02; }
    else if (this.mode === 'plane') { v.position.y = Math.sin(t * 1.2) * 0.25; v.rotation.z = Math.sin(t * 0.7) * 0.1; v.rotation.x = Math.sin(t * 0.9) * 0.04; if (this.prop) this.prop.rotation.z += dt * 40; }
    else { v.position.y = Math.abs(Math.sin(t * 9)) * 0.012; for (const w of v.userData.spin || []) w.rotation.x += sp * dt * 3; }
    // camera glides around the vehicle
    const cam = G.cam;
    cam.goal.set(0, this.mode === 'plane' ? 0.5 : 0.6, this.mode === 'train' ? -2 : 0);
    cam.target.copy(cam.goal);
    cam.goalYaw = 2.35 + Math.sin(t * 0.25) * 0.45; cam.yaw = cam.goalYaw;
    cam.pitch = this.mode === 'plane' ? 0.28 : 0.4;
    cam.goalDist = this.mode === 'train' ? 26 : this.mode === 'ship' ? 22 : 21; cam.dist = cam.goalDist;
    return this.t >= this.dur;
  }
  get progress() { return Math.min(1, this.t / this.dur); }
  dispose() {
    const G = this.G, P = G.player;
    G.scene.add(P.root);
    P.person.group.scale.setScalar(FORMS[P.form].scale);
    P.snapped = false; P.mode = 'walk';
    for (const p of this.pools) p.dispose();
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    G.scene.remove(this.group);
    G.cam.pitch = 0.68;
  }
}
void THREE;
