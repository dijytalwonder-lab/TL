// World: land plate, roads, props, buildings (construction, cutaway interiors, window glow, income), placement rules.
import * as THREE from 'three';
import { Grid, CELL } from './grid.js';
import { PropField } from '../gfx/props.js';
import { buildGround, buildRoads, buildWater, buildSeaBase, GT } from '../gfx/ground.js';
import { makeBuildingModel, makeScaffold, FY } from '../gfx/buildings.js';
import { M, rotXZ, blobTexture } from '../gfx/mat.js';
import { BUILDINGS } from '../data/buildings.js';
// (decor ids start at 1000 so grid owner ids never clash with buildings)
import { openStatus } from '../sim/schedule.js';
import { Particles } from '../gfx/fx.js';
import { clamp, damp, easeOutBack, easeOutCubic, rng } from '../core/util.js';

const LAYER_AT = { base: 0, body: 0.22, inside: 0.5, roof: 0.72, deco: 0.9 };

// Buildings with a front door / front spot need open ground in front of it. doorX (fraction of the width) mirrors the shells in gfx/buildings.js.
const DOOR_FRAC = { grocery: -0.2, supermarket: -0.2, cafe: 0.12, restaurant: 0.12 };
const needsFront = (type, def) => (def.cat !== 'decor' || type === 'fountain') && def.cat !== 'fun' && !def.waterfront && type !== 'station' && type !== 'airport';

export class Building {
  constructor(world, id, type, tx, tz, rot, o = {}) {
    this.world = world; this.id = id; this.type = type; this.def = BUILDINGS[type];
    this.level = o.level || 1; this.tx = tx; this.tz = tz; this.rot = ((rot % 4) + 4) % 4;
    this.fixed = !!o.fixed; this.isHome = !!o.home; this.seed = o.seed || (id * 31 + 7);
    this.state = o.state || 'done'; this.progress = o.progress ?? (this.state === 'done' ? 1 : 0);
    this.stock = o.stock || {}; this.stockT = 0;
    this.savedPlots = o.plots || null;   // growing crops from the save, applied when the farm plots register
    this.fw = this.rot % 2 ? this.def.d : this.def.w; this.fd = this.rot % 2 ? this.def.w : this.def.d;
    this.cx = tx + this.fw / 2; this.cz = tz + this.fd / 2;
    this.root = new THREE.Group();
    this.root.position.set(this.cx, 0, this.cz);
    this.model = null; this.inner = null; this.scaffold = null;
    this.layerShown = {}; this.layerT = {};
    this.wallK = []; this.roofK = 1; this.win = 0; this.active = false; this.litOff = (this.seed % 7) * 0.12 - 0.4;
    this.interactIds = []; this.propHandles = []; this.plotState = [];
    this.claims = new Map();   // 'spotId:seatIndex' -> who sits / stands there (no two people share a seat)
    this.smokeT = 0; this.dustT = 0;
    this.bubble = false;
    this.buildModel();
  }
  buildModel() {
    if (this.inner) { this.root.remove(this.inner); this.inner.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); }
    this.model = makeBuildingModel(this.type, this.level, this.seed);
    this.inner = this.model.group;
    this.inner.rotation.y = this.rot * Math.PI / 2;
    this.root.add(this.inner);
    this.inner.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = true; } });
    this.wallK = this.model.walls.map(() => 1);
    this.roofK = 1;
    this.layerShown = {};
    this.applyProgress(true);
  }
  // local -> world
  toWorld(lx, lz) { const [x, z] = rotXZ(lx, lz, this.rot); return [this.cx + x, this.cz + z]; }
  toLocal(wx, wz) { const [x, z] = rotXZ(wx - this.cx, wz - this.cz, (4 - this.rot) % 4); return [x, z]; }
  doorWorld(dist = 1.0) {
    const d = this.model.door, [nx, nz] = rotXZ(d.nx, d.nz, this.rot), [x, z] = this.toWorld(d.x, d.z);
    return { x: x + nx * dist, z: z + nz * dist, nx, nz, dx: x, dz: z };
  }
  spotWorld(id) {
    const s = this.model.spots.find((q) => q.id === id);
    if (!s) return null;
    const [x, z] = this.toWorld(s.x, s.z);
    return { x, z, spot: s };
  }
  seatsOf(s) { return s.seats || (s.snap ? [s.snap] : [{ x: s.x, z: s.z }]); }
  // first free seat of a spot for `who` (keeps the one they already hold); -1 when everything is taken
  claimSeat(s, who) {
    const seats = this.seatsOf(s);
    for (let i = 0; i < seats.length; i++) if (this.claims.get(s.id + ':' + i) === who) return i;
    for (let i = 0; i < seats.length; i++) if (!this.claims.has(s.id + ':' + i)) { this.claims.set(s.id + ':' + i, who); return i; }
    return -1;
  }
  freeSeat(s) { const seats = this.seatsOf(s); for (let i = 0; i < seats.length; i++) if (!this.claims.has(s.id + ':' + i)) return i; return -1; }
  releaseSeat(who) { for (const [k, v] of this.claims) if (v === who) this.claims.delete(k); }
  get done() { return this.state === 'done'; }
  get enterable() { return !!this.def.enter; }
  get isOpen() { return this.done && openStatus(this.def.hours, this.world.G.clock).open; }

  // layers appear progressively while building
  applyProgress(instant) {
    const p = this.state === 'done' ? 1 : this.progress;
    const m = this.model;
    for (const k of Object.keys(LAYER_AT)) {
      const on = p >= LAYER_AT[k] - 1e-6 || (this.state === 'done');
      const L = m.layers[k];
      if (on && !this.layerShown[k]) {
        this.layerShown[k] = true; L.visible = true;
        if (instant) { L.scale.set(1, 1, 1); L.position.y = 0; this.layerT[k] = 1; }
        else { this.layerT[k] = 0; this.world.G.audio && this.world.G.audio.sfx('hammer'); }
      } else if (!on) { this.layerShown[k] = false; L.visible = false; this.layerT[k] = 0; }
    }
    if (this.state !== 'done') {
      if (!this.scaffold) { this.scaffold = makeScaffold(this.fw > 0 ? this.model.w : 4, this.model.d, this.model.height); this.inner.add(this.scaffold); }
      this.scaffold.visible = true;
    } else if (this.scaffold) this.scaffold.visible = false;
  }
  setProgress(p) { this.progress = clamp(p, 0, 1); if (this.state !== 'done') this.applyProgress(false); }
  finish(instant = false) {
    this.state = 'done'; this.progress = 1;
    this.applyProgress(instant);
    this.registerGrid();
    this.registerInteracts();
    this.world.G.events.emit('built', this);
  }

  // ---------- grid + interactions ----------
  registerGrid() {
    const w = this.world, g = w.grid;
    this.unregisterGrid(true);
    g.blockRect(this.cx, this.cz, this.fw, this.fd, 0);
    g.setOwner(this.cx, this.cz, this.fw, this.fd, this.id, false);
    if (this.state !== 'done') { g.blockRect(this.cx, this.cz, this.fw, this.fd, 1); return; }
    const m = this.model;
    for (const b of m.blocks) {
      const [x, z] = this.toWorld(b.x, b.z);
      const sw = this.rot % 2 ? b.d : b.w, sd = this.rot % 2 ? b.w : b.d;
      g.blockRect(x, z, sw, sd, 1);
    }
    if (m.interior) {
      const i = m.interior, [x, z] = this.toWorld((i.x0 + i.x1) / 2, (i.z0 + i.z1) / 2);
      const sw = this.rot % 2 ? i.z1 - i.z0 : i.x1 - i.x0, sd = this.rot % 2 ? i.x1 - i.x0 : i.z1 - i.z0;
      g.setOwner(x, z, sw, sd, this.id, true);
    }
    // props requested by the model (park trees, benches ...)
    for (const p of m.props) {
      const [x, z] = this.toWorld(p.x, p.z);
      const h = w.props.add(p.kind, x, z, { ry: (p.ry || 0) + this.rot * Math.PI / 2, s: p.s || 1, color: p.color });
      this.propHandles.push(h);
      if (p.block) g.blockCircle(x, z, p.block, 1);
      if (p.tree) h.ud = { tree: true };
    }
  }
  unregisterGrid(keepProps) {
    const g = this.world.grid;
    g.clearOwner(this.id);
    g.blockRect(this.cx, this.cz, this.fw, this.fd, 0);
    for (const h of this.propHandles) this.world.props.remove(h);
    this.propHandles = [];
    void keepProps;
  }
  registerInteracts() {
    const w = this.world, I = w.G.interact;
    I.removeOwner(this);
    if (this.state !== 'done') {
      const c = this.doorWorld(0.3);
      I.add({ owner: this, x: this.cx, z: this.cz, r: Math.max(this.fw, this.fd) / 2 + 1.5, label: () => 'Help build (' + Math.floor(this.progress * 100) + '%)', icon: '🔨', kind: 'site', pri: 2, run: () => w.G.act.helpBuild(this), tapY: 1 });
      void c;
      return;
    }
    for (const s of this.model.spots) {
      const [x, z] = this.toWorld(s.x, s.z);
      I.add({
        owner: this, x, z, r: s.r ?? 1.1, kind: s.kind, spot: s, building: this,
        label: () => w.G.act.spotLabel(this, s), icon: s.icon, tapY: 0.9, pri: s.kind === 'work' ? -1 : 1,
        enabled: () => w.G.act.spotEnabled(this, s),
        showDisabled: true,
        hidden: () => !!(this.def.enter && w.G.player.insideId !== this.id && !s.outside),
        run: () => w.G.act.useSpot(this, s)
      });
    }
    if (this.model.plots.length) this.registerFarm();
  }
  registerFarm() {
    const w = this.world, I = w.G.interact;
    this.model.plots.forEach((pl, i) => {
      const [x, z] = this.toWorld(pl.x, pl.z);
      const st = this.plotState[i] || (this.plotState[i] = { crop: null, t: 0, watered: 0, handle: null });
      const sv = this.savedPlots && this.savedPlots[i];
      if (sv && !st.crop) { st.crop = sv.c; st.t = sv.t; st.watered = !!sv.w; w.G.act && w.G.act.refreshPlot(this, st, x, z); }   // a crop that was growing when the game was saved
      I.add({
        owner: this, x, z, r: 1.35, kind: 'plot', building: this, plot: st, tapY: 0.5, pri: 1,
        label: () => w.G.act.plotLabel(st), icon: () => w.G.act.plotIcon(st), showDisabled: true,
        enabled: () => true, run: () => w.G.act.usePlot(this, st, x, z)
      });
    });
    this.savedPlots = null;   // applied once
  }
  removeFromWorld() {
    this.world.G.interact.removeOwner(this);
    this.unregisterGrid();
    for (const st of this.plotState) if (st.handle) { this.world.props.remove(st.handle); st.handle = null; }
    this.world.group.remove(this.root);
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  // ---------- per-frame ----------
  update(dt, dtSim, ctx) {
    const w = this.world, G = w.G, m = this.model;
    // layer pop animations
    for (const k in this.layerShown) {
      if (!this.layerShown[k]) continue;
      let t = this.layerT[k] ?? 1;
      if (t < 1) {
        t = Math.min(1, t + dt / 0.55); this.layerT[k] = t;
        const L = m.layers[k], e = easeOutBack(t);
        if (k === 'roof') { L.position.y = (1 - easeOutCubic(t)) * 3.5; L.scale.set(1, 1, 1); }
        else if (k === 'deco') { const s = Math.max(0.01, e); L.scale.set(s, s, s); }
        else { L.scale.set(1, Math.max(0.01, e), 1); }
        if (t >= 1) { L.scale.set(1, 1, 1); L.position.y = 0; }
      }
    }
    if (this.state === 'building') {
      // dust + hammering while under construction
      this.dustT -= dt;
      if (this.dustT <= 0) {
        this.dustT = 0.35;
        const a = Math.random() * 6.28, r = (Math.min(this.fw, this.fd) / 2) * Math.random();
        w.fx.burst(this.cx + Math.cos(a) * r, 0.4, this.cz + Math.sin(a) * r, 0xe9dcc2, 3, 0.8, 0.8, -0.5);
      }
      return;
    }
    // windows glow by time of day / opening hours
    let target = 0;
    const night = ctx.night, lit = m.lit;
    if (lit) {
      if (lit.open) target = (this.isOpen ? 1 : 0) * clamp(night * 1.4 + (G.weather.cur.dim > 0.25 ? 0.5 : 0));
      else {
        const h = G.clock.hour, off = this.litOff;
        const evening = h >= lit.from + off && h < lit.to + off;
        const morn = lit.morning && h >= lit.morning[0] && h < lit.morning[1];
        target = ((evening || morn) ? 1 : 0) * clamp(night * 1.5 + (evening ? 0.2 : 0) + (G.weather.cur.dim > 0.25 ? 0.5 : 0));
        if (this.isHome && G.act.sleepingAtHome) target = 0;
      }
    }
    this.win = damp(this.win, target, 1.4, dt);
    m.winMat.emissiveIntensity = this.win * 1.5;
    // cutaway when the player is inside, or when the building stands between the camera and the player
    const cutting = this.active || this.occ;
    if (this.enterable && !cutting && this._cutIdle) { /* walls and roof are already fully up */ }
    else if (this.enterable) {
      const cam = G.cam, cdx = Math.sin(cam.yaw), cdz = Math.cos(cam.yaw);
      for (let i = 0; i < m.walls.length; i++) {
        const wl = m.walls[i];
        const [nx, nz] = rotXZ(wl.nx, wl.nz, this.rot);
        const face = nx * cdx + nz * cdz;
        const tgt = cutting && face > 0.25 ? (this.active ? 0.1 : 0.16) : 1;
        this.wallK[i] = damp(this.wallK[i], tgt, 9, dt);
        wl.obj.scale.y = Math.max(0.05, this.wallK[i]);
      }
      this.roofK = damp(this.roofK, cutting ? 0 : 1, 8, dt);
      this._cutIdle = !cutting && this.roofK > 0.999 && this.wallK.every((k) => k > 0.999);
      const roof = m.layers.roof;
      if (this.layerT.roof >= 1) { roof.visible = this.roofK > 0.04; roof.position.y = (1 - this.roofK) * 2.5; roof.scale.set(1, Math.max(0.05, this.roofK), 1); }
    } else if (!this.def.walk) {
      // solid buildings: lower the body to a stub and lift the roof off while they hide the player
      this.occK = damp(this.occK ?? 1, this.occ ? 0.3 : 1, 8, dt);
      const bodyDone = (this.layerT.body ?? 1) >= 1, roofDone = (this.layerT.roof ?? 1) >= 1;
      if (bodyDone && Math.abs(this.occK - 1) > 0.003) { m.layers.body.scale.y = this.occK; this._occOn = true; }
      else if (this._occOn && bodyDone) { m.layers.body.scale.y = 1; this._occOn = false; }
      if (roofDone) { const r = m.layers.roof; r.visible = this.occK > 0.9; }
    }
    for (const fn of m.anim) fn(dt, ctx.time, night);
    // chimney smoke
    if (m.smoke.length && (this.type !== 'house' || (night > 0.2 || G.clock.season === 'winter')) && this.isOpenSmoke()) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.35 + Math.random() * 0.3;
        for (const s of m.smoke) { const [x, z] = this.toWorld(s.x, s.z); w.smoke.spawn(x, s.y, z, 0.25 + G.weather.cur.wind * 0.8, 0.9, 0.05, 2.2, 0xdedede, -0.15, 0.4); }
      }
    }
  }
  isOpenSmoke() { return this.type === 'house' ? true : this.isOpen; }
  // income accrues while open; collected by tapping the bubble
  accrue(hours) {
    const inc = this.def.income;
    if (!inc || !this.done) return;
    const G = this.world.G;
    if (!this.isOpen && this.def.hours !== 'always') return;
    const kind = this.def.kind || 'indoor';
    const mul = G.weather.incomeMul(kind) * (G.festival && G.festival.current ? 1.5 : 1) * (1 + (this.level - 1) * 0.5);
    for (const k in inc) {
      const cap = inc[k] * 10 * (1 + (this.level - 1) * 0.5);
      this.stock[k] = Math.min(cap, (this.stock[k] || 0) + inc[k] * hours * mul);
    }
  }
  hasStock() { for (const k in this.stock) if (this.stock[k] >= 1) return true; return false; }
  serialize() {
    return { id: this.id, type: this.type, tx: this.tx, tz: this.tz, rot: this.rot, lvl: this.level, st: this.state, p: +this.progress.toFixed(3), fixed: this.fixed ? 1 : 0, home: this.isHome ? 1 : 0, seed: this.seed, stock: this.stock, plots: this.plotState.length ? this.plotState.map((st) => (st && st.crop ? { c: st.crop, t: Math.round(st.t * 10) / 10, w: st.watered ? 1 : 0 } : 0)) : undefined };
  }
}

export class World {
  constructor(G, def) {
    this.G = G; this.def = def;
    this.scope = G.interact.scope;
    this.group = new THREE.Group();
    this.group.name = 'world:' + def.id;
    G.scene.add(this.group);
    this.props = new PropField(this.group);
    this.buildings = new Map();
    this.decors = new Map();
    this.decorSeq = 1000;
    this.nextId = 1;
    this.roads = new Map();
    this.dashes = [];
    this.roadMesh = null; this.roadDirty = false;
    this.groundMesh = null; this.water = null;
    this.fx = new Particles(this.group, 500, 0.3, false);
    this.smoke = new Particles(this.group, 160, 0.5, false);
    this.rnd = rng(def.seed || 5);
    this.time = 0;
    this.land = null; this.grid = null;
    this.nodes = null; this.npcs = null; this.extra = [];
    this.blobs = null;
    this.onUpdate = [];
  }
  // land: rect + fn(tx,tz)->ground type
  setLand(x0, z0, W, D, fn) {
    this.land = { x0, z0, W, D, gt: new Uint8Array(W * D), fn };
    if (!this.grid) this.grid = new Grid(x0, z0, W, D);
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const t = fn(x0 + i, z0 + j);
      this.land.gt[j * W + i] = t;
      this.grid.setLandTile(x0 + i, z0 + j, !!t);
    }
    this.rebuildGround();
  }
  rebuildGround() {
    if (this.groundMesh) { this.group.remove(this.groundMesh); this.groundMesh.traverse((o) => o.geometry && o.geometry.dispose()); }
    this.groundMesh = buildGround(this.land, this.def.depth || 1.5);
    this.group.add(this.groundMesh);
    // blob under whole plate edge not needed; water below holes
    const { x0, z0, W, D } = this.land;
    if (this.water) { this.group.remove(this.water); }
    this.water = buildWater(x0 + W / 2, z0 + D / 2, W + 14, D + 14, this.def.waterY ?? -0.55);
    this.group.add(this.water);
    if (this.def.sea) {
      if (this.seaBase) this.group.remove(this.seaBase);
      this.seaBase = buildSeaBase(x0 + W / 2, z0 + D / 2, W + 14, D + 14, this.def.waterY ?? -0.55);
      this.group.add(this.seaBase);
    }
  }
  groundAt(tx, tz) { const L = this.land; if (tx < L.x0 || tz < L.z0 || tx >= L.x0 + L.W || tz >= L.z0 + L.D) return 0; return L.gt[(tz - L.z0) * L.W + (tx - L.x0)]; }
  groundY(x, z) { return this.grid.isRoad(x, z) ? 0.06 : 0; }

  // ---------- roads ----------
  addRoad(tx, tz, type = 'road') {
    if (!this.groundAt(tx, tz)) return false;
    this.roads.set(tx + ',' + tz, type);
    this.grid.setRoadTile(tx, tz, true);
    this.roadDirty = true;
    return true;
  }
  removeRoad(tx, tz) { if (this.roads.delete(tx + ',' + tz)) { this.grid.setRoadTile(tx, tz, false); this.roadDirty = true; } }
  rebuildRoads() {
    if (this.roadMesh) { this.group.remove(this.roadMesh); this.roadMesh.geometry && this.roadMesh.geometry.dispose(); }
    this.roadMesh = buildRoads(this.roads, this.dashes);
    this.group.add(this.roadMesh);
    this.roadDirty = false;
  }

  // ---------- buildings ----------
  addBuilding(type, tx, tz, rot, o = {}) {
    const id = o.id || this.nextId;
    if (id >= this.nextId) this.nextId = Math.min(999, id + 1);
    const b = new Building(this, id, type, tx, tz, rot, o);
    this.buildings.set(id, b);
    this.group.add(b.root);
    b.registerGrid();
    if (b.state === 'done') b.registerInteracts(); else b.registerInteracts();
    this.G.events.emit('buildingAdded', b);
    return b;
  }
  removeBuilding(id) {
    const b = this.buildings.get(id);
    if (!b) return;
    b.removeFromWorld();
    this.buildings.delete(id);
    this.G.events.emit('buildingRemoved', b);
  }
  buildingAt(x, z) { const id = this.grid.ownerOf(x, z); return id && id < 1000 ? this.buildings.get(id) || null : null; }
  decorAt(x, z) { const id = this.grid.ownerOf(x, z); return id >= 1000 ? this.decors.get(id) || null : null; }
  // small prop-style decorations (trees, benches, lamps, flower beds, fences)
  addDecor(type, tx, tz, rot, id) {
    const def = BUILDINGS[type], g = this.grid, P = this.props;
    const fw = rot % 2 ? def.d : def.w, fd = rot % 2 ? def.w : def.d;
    const x = tx + fw / 2, z = tz + fd / 2;
    id = id || this.decorSeq++;
    if (id >= this.decorSeq) this.decorSeq = id + 1;
    const handles = [], k = def.decor, ry = rot * Math.PI / 2;
    if (k === 'flowers') {
      for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.3; handles.push(P.add('flower', x + (rot % 2 ? 0 : o), z + (rot % 2 ? o : 0), { color: [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff, 0xb36bff][(i + id) % 5] })); }
    } else handles.push(P.add(k, x, z, { ry, s: k === 'oak' || k === 'pine' ? 1.05 : 1 }));
    g.setOwner(x, z, fw, fd, id, false);
    if (def.block) { if (k === 'bench' || k === 'fence') g.blockRect(x, z, fw * 0.9, fd * 0.4, 1); else g.blockCircle(x, z, def.block, 1); }
    handles.forEach((h) => P.pop(h, 0.5, h.s));
    const d = { id, type, def, tx, tz, rot, x, z, fw, fd, handles, isDecor: true };
    this.decors.set(id, d);
    return d;
  }
  removeDecor(id) {
    const d = this.decors.get(id);
    if (!d) return;
    for (const h of d.handles) this.props.remove(h);
    this.grid.clearOwner(id);
    this.grid.blockRect(d.x, d.z, d.fw, d.fd, 0);
    this.decors.delete(id);
  }
  serializeDecor() { return [...this.decors.values()].map((d) => ({ type: d.type, tx: d.tx, tz: d.tz, rot: d.rot })); }
  byType(type) { const a = []; for (const b of this.buildings.values()) if (b.type === type && b.done) a.push(b); return a; }
  firstOfType(type) { for (const b of this.buildings.values()) if (b.type === type && b.done) return b; return null; }
  countType(type) { let n = 0; for (const b of this.buildings.values()) if (b.type === type && b.done) n++; return n; }
  homeBuilding() { for (const b of this.buildings.values()) if (b.isHome) return b; return this.firstOfType('house'); }
  score() { let s = 0; for (const b of this.buildings.values()) if (b.done) s += (b.def.score || 0) * (1 + (b.level - 1) * 0.5); return s; }
  population() { let p = 0; for (const b of this.buildings.values()) if (b.done && b.def.pop) p += b.def.pop; return p; }

  // footprint cells must be land, unblocked, off roads, unowned. returns {ok, reason}
  canPlace(type, tx, tz, rot) {
    const def = BUILDINGS[type];
    const fw = rot % 2 ? def.d : def.w, fd = rot % 2 ? def.w : def.d, g = this.grid;
    const ix0 = (tx - g.x0) * 2, iz0 = (tz - g.z0) * 2;
    // resource nodes (trees, rocks, bushes ...) inside the footprint are cleared automatically when you build (you keep their wood / stone)
    const near = [], used = new Set(), x0w = tx - 1.8, x1w = tx + fw + 1.8, z0w = tz - 1.8, z1w = tz + fd + 1.8;
    if (this.nodes) for (const n of this.nodes.list) {
      if (n.x > x0w && n.x < x1w && n.z > z0w && n.z < z1w) near.push(n);
      if (n.x > tx - 0.1 && n.x < tx + fw + 0.1 && n.z > tz - 0.1 && n.z < tz + fd + 0.1) used.add(n);   // standing inside the footprint
    }
    const clearedCell = (ix, iz) => { const cx = g.wx(ix), cz = g.wz(iz); for (const n of near) { const r = (n.cfg.block || 0.2) + 0.15 + 0.2; if ((cx - n.x) ** 2 + (cz - n.z) ** 2 <= r * r) { used.add(n); return true; } } return false; };
    let blockedBy = null;
    for (let iz = iz0; iz < iz0 + fd * 2; iz++) for (let ix = ix0; ix < ix0 + fw * 2; ix++) {
      if (!g.inB(ix, iz)) return { ok: false, reason: 'Out of bounds' };
      const i = g.idx(ix, iz);
      if (g.void[i]) return { ok: false, reason: 'Needs solid ground' };
      if (g.road[i]) return { ok: false, reason: 'Roads are in the way' };
      if (g.owner[i]) return { ok: false, reason: 'Another building is here' };
      if (g.blocked[i] && !clearedCell(ix, iz)) blockedBy = 'Something is in the way (a fence, lamp or decoration). Remove it first.';
    }
    if (blockedBy) return { ok: false, reason: blockedBy };
    // the door needs room: open ground right in front of it (trees there are cleared like the ones under the footprint) ...
    if (needsFront(type, def)) {
      const cxl = tx + fw / 2, czl = tz + fd / 2, dxl = (DOOR_FRAC[type] || 0) * def.w;
      for (const oz of [0.3, 0.8, 1.3]) for (const ox of [-0.75, -0.25, 0.25, 0.75]) {
        const [rx, rz] = rotXZ(dxl + ox, def.d / 2 + oz, rot), ix = g.cx(cxl + rx), iz = g.cz(czl + rz);
        if (!g.inB(ix, iz) || g.void[g.idx(ix, iz)]) return { ok: false, reason: 'The door needs open ground in front of it' };
        const i = g.idx(ix, iz);
        if (g.owner[i] || (g.blocked[i] && !clearedCell(ix, iz))) return { ok: false, reason: 'Leave some room in front of the door' };
      }
    }
    // ... and nothing may be put in front of a door that already exists
    for (const ob of this.buildings.values()) {
      const dr = ob.model && ob.model.door; if (!dr || !needsFront(ob.type, ob.def)) continue;
      const [ax, az] = ob.toWorld(dr.x - 0.75, dr.z + 0.05), [bx, bz] = ob.toWorld(dr.x + 0.75, dr.z + 1.5);
      if (tx < Math.max(ax, bx) && tx + fw > Math.min(ax, bx) && tz < Math.max(az, bz) && tz + fd > Math.min(az, bz)) return { ok: false, reason: 'That would block a doorway' };
    }
    if (def.waterfront) {
      let water = false;
      for (let zz = tz - 2; zz < tz + fd + 2 && !water; zz++) for (let xx = tx - 2; xx < tx + fw + 2; xx++) if (this.def.isWater && this.def.isWater(xx, zz)) { water = true; break; }
      if (!water) return { ok: false, reason: 'The harbour must be next to the water' };
    }
    return { ok: true, clear: [...used] };
  }

  // ---------- frame ----------
  update(dt, dtSim) {
    this.time += dt;
    const G = this.G;
    const ctx = { night: G.sky.night, time: this.time };
    const hours = (dtSim * 24) / G.clock.dayLen;
    for (const b of this.buildings.values()) { b.update(dt, dtSim, ctx); if (hours > 0) b.accrue(hours); }
    if (this.roadDirty) this.rebuildRoads();
    this.props.update(dt);
    this.props.setNight(clamp(G.sky.night * 1.2));
    this.fx.update(dt); this.smoke.update(dt);
    for (const fn of this.onUpdate) fn(dt, dtSim);
    if (this.nodes) this.nodes.update(dt, dtSim);
    if (this.npcs) this.npcs.update(dt, dtSim);
  }
  dispose() {
    this.G.interact.removeScope(this.scope);
    for (const b of this.buildings.values()) b.removeFromWorld();
    this.buildings.clear();
    this.props.dispose();
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.G.scene.remove(this.group);
  }
}
export { GT, FY, CELL, blobTexture, M };
