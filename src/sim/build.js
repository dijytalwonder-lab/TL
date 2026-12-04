// Build mode: ghost placement (drag / rotate / confirm), roads, decor, progressive construction, upgrades, demolition.
import * as THREE from 'three';
import { BUILDINGS } from '../data/buildings.js';
import { makeBuildingModel } from '../gfx/buildings.js';
import { Batch, M, PAL } from '../gfx/mat.js';
import { cityLevelOf } from '../data/buildings.js';
import { clamp } from '../core/util.js';
import { spawnResidents } from '../world/home.js';

const ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, transparent: true, opacity: 0.78, depthWrite: false });
const MAX_LEVEL = 3;

function decorGhost(def) {
  const b = new Batch();
  switch (def.decor) {
    case 'oak': b.cyl(0.08, 0.12, 0.6, PAL.woodDark, 0, 0, 0, { seg: 6 }); b.ico(0.5, 0x62b846, 0, 0.98, 0, { sy: 0.9 }); break;
    case 'pine': b.cyl(0.07, 0.1, 0.4, PAL.woodDark, 0, 0, 0, { seg: 6 }); b.cone(0.55, 1.3, 0x3f8f4e, 0, 0.3, 0, { seg: 7 }); break;
    case 'flowers': b.rbox(1.8, 0.14, 0.7, 0xb8723f, 0, 0, 0, 0, { r: 0.03 }); for (let i = 0; i < 6; i++) b.sph(0.12, [0xff6b9a, 0xffd23f, 0xffffff][i % 3], -0.7 + i * 0.28, 0.24, (i % 2) * 0.2 - 0.1, { ws: 6, hs: 5 }); break;
    case 'bench': b.rbox(1.0, 0.07, 0.34, PAL.woodLight, 0, 0.3, 0, 0, { r: 0.02 }); b.rbox(1.0, 0.3, 0.06, PAL.wood, 0, 0.36, -0.15, 0, { r: 0.02 }); b.box(0.06, 0.3, 0.3, PAL.metalDark, -0.4, 0, 0); b.box(0.06, 0.3, 0.3, PAL.metalDark, 0.4, 0, 0); break;
    case 'lamp': b.cyl(0.04, 0.06, 1.5, 0x4a5362, 0, 0, 0, { seg: 6 }); b.rbox(0.28, 0.2, 0.28, 0xffe9a8, 0, 1.5, 0, 0, { r: 0.04 }); break;
    default: b.box(0.9, 0.5, 0.07, PAL.white, 0, 0, 0); b.box(0.07, 0.5, 0.07, PAL.white, -0.4, 0, 0);
  }
  return b.mesh(M.vc);
}

export class BuildMode {
  constructor(G) {
    this.G = G;
    this.active = false;
    this.tool = null;            // {kind:'building'|'road'|'erase', type}
    this.ghost = null; this.ghostRoot = new THREE.Group(); G.scene.add(this.ghostRoot);
    this.mark = null;
    this.tx = 0; this.tz = 0; this.rot = 0; this.valid = false; this.reason = '';
    this.dragging = false; this.paint = false;
    this.overlay = null; this.overlayDirty = true; this.selected = null;
    this.savedZoom = 25;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66ff88, transparent: true, opacity: 0.4, depthWrite: false }));
    m.position.y = 0.1; m.renderOrder = 4; m.visible = false; this.mark = m; G.scene.add(m);
    G.events.on('buildingAdded', () => { this.overlayDirty = true; });
    G.events.on('buildingRemoved', () => { this.overlayDirty = true; });
  }
  get world() { return this.G.world; }
  def() { return this.tool && this.tool.type ? BUILDINGS[this.tool.type] : null; }

  open() {
    const G = this.G;
    if (this.active) return;
    if (G.player.insideId) { G.ui.toast('Step outside to build!', '🏗️'); return; }
    if (G.life.age < 5) { G.ui.toast('Builders must be at least 5 years old.', '🍼'); return; }
    if (G.world.def.id !== 'home') { G.ui.toast('You can only build in your home city.', '🏠'); return; }
    this.active = true;
    G.input.buildMode = true;
    this.savedZoom = G.cam.goalDist;
    G.cam.setRange(16, 75); G.cam.setZoom(Math.max(38, G.cam.goalDist * 1.5));
    G.player.stop();
    this.buildOverlay();
    G.events.emit('buildmode', true);
    G.input.dragHandler = { down: (x, y) => this.dragDown(x, y), move: (x, y) => this.dragMove(x, y), up: () => this.dragUp() };
  }
  close() {
    const G = this.G;
    if (!this.active) return;
    this.clearTool();
    this.active = false; G.input.buildMode = false; G.input.dragHandler = null;
    G.cam.setRange(13, 46); G.cam.setZoom(this.savedZoom);
    if (this.overlay) this.overlay.visible = false;
    this.selected = null;
    G.events.emit('buildmode', false);
  }
  clearTool() {
    this.tool = null;
    this.ghostRoot.clear(); this.ghost = null; this.mark.visible = false;
    this.paint = false;
    this.G.events.emit('buildstate');
  }
  select(kind, type) {
    this.clearTool();
    this.selected = null;
    this.tool = { kind, type };
    if (kind === 'building') {
      const def = BUILDINGS[type];
      if (def.decor && type !== 'fountain') this.ghost = decorGhost(def);
      else {
        const model = makeBuildingModel(type, 1, 3);
        model.group.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
        for (const k in model.layers) { model.layers[k].visible = true; }
        this.ghost = model.group;
      }
      this.ghostRoot.add(this.ghost);
      this.rot = 0;
      // start in front of the camera target
      const t = this.G.cam.target;
      this.setPos(Math.round(t.x - this.fw() / 2), Math.round(t.z - this.fd() / 2));
    } else if (kind === 'road') { this.paint = true; }
    this.G.events.emit('buildstate');
  }
  fw() { const d = this.def(); return d ? (this.rot % 2 ? d.d : d.w) : 1; }
  fd() { const d = this.def(); return d ? (this.rot % 2 ? d.w : d.d) : 1; }
  rotate() { if (!this.ghost || !this.def()) return; this.rot = (this.rot + 1) % 4; this.setPos(this.tx, this.tz); this.G.audio.sfx('tap'); }
  setPos(tx, tz) {
    const w = this.world, g = w.grid, L = w.land;
    tx = clamp(tx, L.x0, L.x0 + L.W - this.fw()); tz = clamp(tz, L.z0, L.z0 + L.D - this.fd());
    this.tx = tx; this.tz = tz;
    const def = this.def(), fw = this.fw(), fd = this.fd();
    this.ghostRoot.position.set(tx + fw / 2, 0.02, tz + fd / 2);
    this.ghostRoot.rotation.y = this.rot * Math.PI / 2;
    const res = w.canPlace(this.tool.type, tx, tz, this.rot);
    this.valid = res.ok; this.reason = res.reason || ''; this.clearing = res.clear || [];
    // costs
    const cost = def.cost;
    this.affordable = this.G.eco.can(cost);
    this.mark.visible = true;
    this.mark.scale.set(fw, 1, fd);
    this.mark.position.set(tx + fw / 2, 0.1, tz + fd / 2);
    this.mark.material.color.set(res.ok ? 0x66ff88 : 0xff5a5a);
    ghostMat.color.set(res.ok ? 0xe8fff0 : 0xffb0b0);
    void g;
    this.G.events.emit('buildstate');
  }
  dragDown(x, y) {
    if (!this.active) return false;
    if (this.tool && this.tool.kind === 'building' && this.ghost) { this.dragging = true; this.dragMove(x, y); return true; }
    if (this.tool && (this.tool.kind === 'road' || this.tool.kind === 'erase')) { this.dragging = true; this.dragMove(x, y); return true; }
    return false;
  }
  dragMove(x, y) {
    if (!this.dragging) return;
    const p = this.G.cam.ground(x, y, 0);
    if (!p) return;
    const t = this.tool;
    if (t.kind === 'building') this.setPos(Math.round(p.x - this.fw() / 2), Math.round(p.z - this.fd() / 2));
    else if (t.kind === 'road') this.paintRoad(Math.floor(p.x), Math.floor(p.z), t.type);
    else if (t.kind === 'erase') this.eraseAt(Math.floor(p.x), Math.floor(p.z), p.x, p.z);
  }
  dragUp() { this.dragging = false; }
  // tap: select a building (info panel) when no tool, or move the ghost
  tap(x, y) {
    if (!this.active) return false;
    const p = this.G.cam.ground(x, y, 0);
    if (!p) return true;
    if (this.tool && this.tool.kind === 'building') { this.setPos(Math.round(p.x - this.fw() / 2), Math.round(p.z - this.fd() / 2)); return true; }
    if (this.tool && this.tool.kind === 'road') { this.paintRoad(Math.floor(p.x), Math.floor(p.z), this.tool.type); return true; }
    if (this.tool && this.tool.kind === 'erase') { this.eraseAt(Math.floor(p.x), Math.floor(p.z), p.x, p.z); return true; }
    const b = this.world.buildingAt(p.x, p.z);
    if (b) { this.selected = b; this.G.events.emit('buildselect', b); this.G.audio.sfx('ui'); }
    else { const d = this.world.decorAt(p.x, p.z); if (d) { this.selected = d; this.G.events.emit('buildselect', d); this.G.audio.sfx('ui'); } else { this.selected = null; this.G.events.emit('buildselect', null); } }
    return true;
  }
  paintRoad(tx, tz, type) {
    const w = this.world, G = this.G;
    const key = tx + ',' + tz;
    if (w.roads.get(key) === type) return;
    const g = w.grid, ix = (tx - g.x0) * 2, iz = (tz - g.z0) * 2;
    let ok = g.inB(ix, iz) && !g.void[g.idx(ix, iz)];
    for (let a = 0; a < 2 && ok; a++) for (let b = 0; b < 2; b++) { const i = g.idx(ix + a, iz + b); if (g.blocked[i] || g.owner[i]) ok = false; }
    if (!ok) return;
    const cost = type === 'road' ? 2 : 1;
    if (!G.eco.spend({ coins: cost })) { G.ui.toast('Not enough coins for road tiles', '🪙'); this.dragging = false; return; }
    w.addRoad(tx, tz, type);
    G.save.world.roads = G.save.world.roads.filter((r) => !(r[0] === tx && r[1] === tz));
    G.save.world.roads.push([tx, tz, type]);
    this.overlayDirty = true;
    G.audio.sfx('pop');
  }
  eraseAt(tx, tz, px, pz) {
    const w = this.world, G = this.G;
    const key = tx + ',' + tz;
    const base = w.baseRoads && w.baseRoads.has(key);
    if (w.roads.has(key) && !base) {
      const wasSaved = G.save.world.roads.some((r) => r[0] === tx && r[1] === tz);
      if (wasSaved) { w.removeRoad(tx, tz); G.save.world.roads = G.save.world.roads.filter((r) => !(r[0] === tx && r[1] === tz)); G.eco.add('coins', 1); this.overlayDirty = true; G.audio.sfx('tap'); }
    }
    void px; void pz;
  }

  // ---------- confirm / costs ----------
  confirm() {
    const G = this.G, def = this.def();
    if (!this.tool || this.tool.kind !== 'building' || !def) return;
    if (!this.valid) { G.ui.toast(this.reason || 'You cannot build here', '🚫'); G.audio.sfx('fail'); return; }
    if (!G.eco.can(def.cost)) { G.ui.toast('Not enough: ' + G.eco.missing(def.cost).map((k) => k).join(', '), '🪙'); G.audio.sfx('fail'); return; }
    if (cityLevelOf(this.world.score()) < (def.lvl || 1)) { G.ui.toast('Needs city level ' + def.lvl, '🏙️'); return; }
    G.eco.spend(def.cost);
    const type = this.tool.type;
    const clearing = (this.clearing || []).slice();
    if (clearing.length) { for (const n of clearing) this.world.nodes.clearNode(n); G.ui.toast('Cleared ' + clearing.length + ' tree' + (clearing.length > 1 ? 's/rocks' : '/rock') + ' to make room', '🪓'); }
    if (def.decor && type !== 'fountain') {
      const d = this.world.addDecor(type, this.tx, this.tz, this.rot);
      G.audio.sfx('build'); G.fx && G.fx.sparkle && G.fx.sparkle(d.x, 0.6, d.z);
      this.world.fx.burst(d.x, 0.6, d.z, 0xfff1a0, 10, 1.6, 0.8, 2);
      G.save.stats.built = (G.save.stats.built || 0) + 1; G.events.emit('built', d); G.quests.checkGoals();
      this.overlayDirty = true;
      this.setPos(this.tx, this.tz);
      return;
    }
    const b = this.world.addBuilding(type, this.tx, this.tz, this.rot, { state: 'building', progress: 0 });
    G.audio.sfx('build');
    G.ui.toast(def.name + ' is under construction! Tap it to help.', '🏗️');
    this.world.fx.burst(b.cx, 0.5, b.cz, 0xf0e0c0, 14, 2, 0.9, 1);
    this.overlayDirty = true;
    this.clearTool();
    this.buildOverlay();
  }
  cancel() { if (this.tool) this.clearTool(); else this.close(); }

  // ---------- construction progress ----------
  addProgress(b, amt) {
    b.setProgress(b.progress + amt);
    if (b.progress >= 1 && b.state !== 'done') this.complete(b);
  }
  complete(b) {
    const G = this.G;
    b.finish(false);
    G.audio.sfx('success');
    G.cam.shake(0.4);
    b.world.fx.burst(b.cx, 1.5, b.cz, 0xffe27a, 26, 3.2, 1.2, 2);
    b.world.fx.burst(b.cx, 1.5, b.cz, 0xff8fb0, 20, 2.6, 1.2, 2);
    G.save.stats.built = (G.save.stats.built || 0) + 1;
    G.ui.celebrate(b.def.name + ' is ready!', b.def.desc, b.def.icon);
    G.events.emit('builtDone', b);
    if (b.def.pop) spawnResidents(b.world, b);
    G.quests.checkGoals();
    this.overlayDirty = true;
  }
  upgradeCost(b) { const c = {}; for (const k in b.def.cost) c[k] = Math.ceil(b.def.cost[k] * 0.55 * b.level); return c; }
  canUpgrade(b) { return b.done && b.level < MAX_LEVEL && !b.def.decor && !['park', 'playground', 'farm', 'fountain'].includes(b.type); }
  upgrade(b) {
    const G = this.G;
    if (!this.canUpgrade(b)) return;
    const cost = this.upgradeCost(b);
    if (!G.eco.spend(cost)) { G.ui.toast('Not enough materials to upgrade', '🪙'); return; }
    b.level++;
    b.buildModel();
    b.state = 'done'; b.registerGrid(); b.registerInteracts();
    for (const k in b.layerT) b.layerT[k] = 0;
    G.audio.sfx('build'); G.cam.shake(0.3);
    b.world.fx.burst(b.cx, 2, b.cz, 0xffe27a, 30, 3.4, 1.2, 2);
    G.save.stats.built = (G.save.stats.built || 0) + 1;
    G.ui.celebrate(b.def.name + ' upgraded!', 'Level ' + b.level + ': more income and a fancier look', '⬆️');
    G.events.emit('built', b);
    G.quests.checkGoals();
  }
  demolish(b) {
    const G = this.G;
    if (b.fixed || b.isHome) { G.ui.toast('This building cannot be removed.', '🏠'); return; }
    if (b.isDecor) { this.world.removeDecor(b.id); for (const k in b.def.cost) G.eco.add(k, Math.floor(b.def.cost[k] / 2)); this.selected = null; G.events.emit('buildselect', null); G.audio.sfx('pop'); this.overlayDirty = true; return; }
    for (const k in b.def.cost) G.eco.add(k, Math.floor((b.def.cost[k] * (1 + (b.level - 1) * 0.5)) / 2));
    if (b.def.pop) { const n = this.world.npcs; if (n) for (const q of [...n.list]) if (q.homeId === b.id) n.remove(q); }
    this.world.removeBuilding(b.id);
    this.selected = null; G.events.emit('buildselect', null);
    G.audio.sfx('pop');
    this.overlayDirty = true;
  }

  // ---------- overlay of buildable tiles ----------
  buildOverlay() {
    const w = this.world, L = w.land, g = w.grid;
    const W = L.W, D = L.D;
    if (!this.overlay || this.overlayW !== W) {
      const c = document.createElement('canvas'); c.width = W; c.height = D;
      this.canvas = c;
      const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
      this.tex = tex;
      if (this.overlay) this.G.scene.remove(this.overlay);
      this.overlay = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      this.overlay.position.set(L.x0 + W / 2, 0.075, L.z0 + D / 2);
      this.overlay.renderOrder = 3;
      this.G.scene.add(this.overlay);
      this.overlayW = W;
    }
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, W, D);
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
      const tx = L.x0 + i, tz = L.z0 + j;
      if (!L.gt[j * W + i]) continue;
      const ix = (tx - g.x0) * 2, iz = (tz - g.z0) * 2;
      let free = true;
      for (let a = 0; a < 2 && free; a++) for (let b = 0; b < 2; b++) { const k = g.idx(ix + a, iz + b); if (g.blocked[k] || g.owner[k] || g.road[k]) { free = false; break; } }
      if (free) { ctx.fillStyle = (i + j) % 2 ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.10)'; ctx.fillRect(i, j, 1, 1); }
    }
    this.tex.needsUpdate = true;
    this.overlay.visible = true;
    this.overlayDirty = false;
  }
  update(dt, dtSim) {
    const G = this.G, w = this.world;
    if (this.active && this.overlayDirty) this.buildOverlay();
    // auto construction
    if (w && w.buildings) for (const b of w.buildings.values()) {
      if (b.state !== 'building') continue;
      b.setProgress(b.progress + dtSim / (b.def.time * 1.4));
      if (b.progress >= 1) this.complete(b);
    }
    if (this.mark.visible) this.mark.material.opacity = 0.3 + Math.sin(performance.now() / 220) * 0.1;
    void G;
  }
}
