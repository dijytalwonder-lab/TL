// Festival + birthday decorations (bunting, string lights, lanterns, balloons, umbrellas, pumpkins, Christmas tree, fireworks),
// festival tokens (collectibles) and the festival stall.
import * as THREE from 'three';
import { Batch, M, PAL, dotTexture } from '../gfx/mat.js';
import { Fireworks } from '../gfx/fx.js';
import { activeFestival, FESTIVALS } from '../sim/festivals.js';
import { clamp } from '../core/util.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function pennantGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.12, 0, 0, 0.12, 0, 0, 0, -0.28, 0], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  return g;
}

export class FestivalSystem {
  constructor(G) {
    this.G = G;
    this.current = null;
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.fw = new Fireworks(G.scene);
    this.fw.onBurst = () => G.audio.sfx('firework');
    this.items = [];          // disposable decor
    this.glow = [];           // materials whose opacity follows night
    this.balloons = null;
    this.tokenKey = '';
    this.birthdayDay = -1;
    this.tick = 0;
    this.strands = [];
    G.events.on('birthday', (age) => this.birthday(age));
    G.events.on('day', () => { if (this.birthdayDay >= 0 && G.clock.absDay > this.birthdayDay) this.clearBirthday(); });
  }
  clear() {
    for (const it of this.items) { this.group.remove(it); it.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    this.items = []; this.glow = []; this.fw.stop(); this.balloons = null;
    this.clearProps();
    if (this.stallIt) { this.G.interact.remove(this.stallIt.id); this.stallIt = null; }
    if (this.stallCells) { this.stallGrid.unblockCells(this.stallCells); this.stallCells = null; this.stallGrid = null; }
  }
  // ---- strands between lamp posts ----
  makeStrands(world) {
    const L = (world.anchors && world.anchors.lamps) || [];
    const strands = [];
    for (let i = 0; i < L.length; i++) {
      let best = -1, bd = 1e9;
      for (let j = 0; j < L.length; j++) {
        if (i === j) continue;
        const d = Math.hypot(L[i][0] - L[j][0], L[i][1] - L[j][1]);
        if (d < bd && d > 3 && d < 8.5) { bd = d; best = j; }
      }
      if (best >= 0 && !strands.some((s) => (s.a === best && s.b === i) || (s.a === i && s.b === best))) strands.push({ a: i, b: best });
    }
    return strands.map((s) => ({ x1: L[s.a][0], z1: L[s.a][1], x2: L[s.b][0], z2: L[s.b][1] }));
  }
  inst(geo, mat, n, setter) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { setter(i, _p, _q, _s, _c); _m.compose(_p, _q, _s); m.setMatrixAt(i, _m); m.setColorAt(i, _c); }
    m.frustumCulled = false; m.castShadow = false;
    this.group.add(m); this.items.push(m);
    return m;
  }
  apply(f) {
    const G = this.G, world = G.world;
    this.clear();
    if (!f || world.def.id !== 'home') return;
    const pal = f.palette, strands = this.makeStrands(world);
    this.strands = strands;
    const sag = (t) => Math.sin(t * Math.PI) * 0.35;
    const pts = (s, n) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return [s.x1 + (s.x2 - s.x1) * t, 2.05 - sag(t), s.z1 + (s.z2 - s.z1) * t, t]; });
    const has = (k) => f.decor.includes(k);
    if (has('bunting')) {
      const all = []; strands.forEach((s) => pts(s, 9).forEach((p) => all.push(p)));
      this.inst(pennantGeo(), M.paper, all.length, (i, p, q, sc, c) => { const a = all[i]; p.set(a[0], a[1], a[2]); q.setFromEuler(new THREE.Euler(0, 0, 0)); sc.set(1, 1, 1); c.set(pal[i % pal.length]); });
    }
    if (has('lights') || has('lanterns')) {
      const lan = has('lanterns');
      const all = []; strands.forEach((s) => pts(s, lan ? 7 : 14).forEach((p) => all.push(p)));
      const geo = lan ? new THREE.CylinderGeometry(0.1, 0.12, 0.22, 7) : new THREE.SphereGeometry(0.07, 6, 5);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      this.inst(geo, mat, all.length, (i, p, q, sc, c) => { const a = all[i]; p.set(a[0], a[1] - (lan ? 0.2 : 0.05), a[2]); sc.set(1, 1, 1); q.identity(); c.set(lan ? [0xffa22a, 0xff7a2a, 0xffc34a][i % 3] : pal[i % pal.length]); });
      this.glow.push(mat);
      // lights on house eaves
      for (const b of world.buildings.values()) {
        if (!b.done || !['house', 'cafe', 'grocery', 'school'].includes(b.type)) continue;
        const n = 8, y = (b.model.height || 3) * 0.55;
        const row = [];
        for (let i = 0; i < n; i++) { const [x, z] = b.toWorld(-b.model.w / 2 + (b.model.w * (i + 0.5)) / n, b.model.d / 2 + 0.25); row.push([x, y, z]); }
        const mm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), mat, n);
        row.forEach((r, i) => { _p.set(r[0], r[1], r[2]); _q.identity(); _s.set(1, 1, 1); _m.compose(_p, _q, _s); mm.setMatrixAt(i, _m); mm.setColorAt(i, _c.set(pal[i % pal.length])); });
        mm.frustumCulled = false; this.group.add(mm); this.items.push(mm);
      }
    }
    if (has('balloons') || has('flags')) {
      const spots = [[-1, 1.0], [5.5, 1.0], [-5, -1.5], [10.4, -4], [-10.4, 4], [0, 10.4], [3, -1.2]];
      const bg = new THREE.SphereGeometry(0.24, 8, 7);
      const balloons = []; spots.forEach((s, k) => { for (let i = 0; i < 4; i++) balloons.push([s[0] + (i - 1.5) * 0.25, 2.1 + (i % 2) * 0.35, s[1] + (k % 2) * 0.2]); });
      const m = this.inst(bg, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 }), balloons.length, (i, p, q, sc, c) => { const a = balloons[i]; p.set(a[0], a[1], a[2]); sc.set(1, 1.2, 1); q.identity(); c.set(pal[i % pal.length]); });
      m.userData.tick = (t) => { /* gentle bob via matrix would need updates; keep static */ void t; };
      for (const s of spots) { const b = new Batch(); b.cyl(0.015, 0.015, 1.9, 0xffffff, s[0], 0, s[1], { seg: 3, ao: 0 }); const mesh = b.mesh(M.vc); this.group.add(mesh); this.items.push(mesh); }
    }
    if (has('umbrellas')) {
      const all = []; strands.forEach((s) => pts(s, 5).forEach((p) => all.push(p)));
      this.inst(new THREE.ConeGeometry(0.34, 0.2, 9), M.paper.clone ? new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }) : M.paper, all.length, (i, p, q, sc, c) => { const a = all[i]; p.set(a[0], a[1] - 0.25, a[2]); sc.set(1, 1, 1); q.identity(); c.set(pal[i % pal.length]); });
    }
    if (has('tree')) {
      const b = new Batch(), a = world.anchors.park;
      b.cyl(0.15, 0.2, 0.5, PAL.woodDark, a.x, 0, a.z - 0.0, { seg: 6 });
      b.cone(1.1, 1.2, 0x2f8f4f, a.x, 0.45, a.z, { seg: 8 }); b.cone(0.85, 1.1, 0x38a05a, a.x, 1.25, a.z, { seg: 8 }); b.cone(0.6, 1.0, 0x45b068, a.x, 1.95, a.z, { seg: 8 });
      b.sph(0.14, 0xffd23f, a.x, 3.0, a.z, { ao: 0 });
      for (let i = 0; i < 18; i++) { const t = i / 18; const ang = t * 18; const r = 1.0 - t * 0.85; b.sph(0.07, pal[i % pal.length], a.x + Math.cos(ang) * r, 0.7 + t * 2.1, a.z + Math.sin(ang) * r, { ao: 0, ws: 5, hs: 4 }); }
      for (let i = 0; i < 5; i++) b.rbox(0.35, 0.3, 0.35, pal[i % pal.length], a.x + Math.cos(i * 1.3) * 1.5, 0, a.z + Math.sin(i * 1.3) * 1.5, i, { r: 0.04, ao: 0.2 });
      const m = b.mesh(M.vc); this.group.add(m); this.items.push(m);
    }
    if (has('pumpkins')) {
      const a = world.anchors.park;
      this.propHandles = [];
      for (let i = 0; i < 9; i++) this.propHandles.push(world.props.add(i % 3 === 0 ? 'hay' : 'pumpkin', a.x - 3.5 + i * 0.9, a.z + 4.8 + (i % 2) * 0.5, { ry: i, s: 1 + (i % 3) * 0.2 }));
    }
    // fireworks
    if (has('fireworks')) { const a = world.anchors.center; this.fw.palette = pal; this.fw.cx = a.x; this.fw.cz = a.z; this.fw.spread = 12; }
    // stall + tokens
    this.addStall(f);
    this.spawnTokens(f);
  }
  addStall(f) {
    const G = this.G, world = G.world, a = world.anchors.park;
    const b = new Batch();
    b.gable(2.0, 1.6, 0.8, pal0(f), a.x + 2.8, 1.3, a.z + 3.6, 0, { ao: 0 });
    b.rbox(1.8, 0.8, 0.8, PAL.woodLight, a.x + 2.8, 0, a.z + 3.6, 0, { r: 0.04, ao: 0.2 });
    for (const dx of [-0.9, 0.9]) b.box(0.07, 1.3, 0.07, PAL.wood, a.x + 2.8 + dx, 0, a.z + 4.3, 0, { ao: 0.1 });
    for (let i = 0; i < 5; i++) b.sph(0.1, f.palette[i % f.palette.length], a.x + 2.2 + i * 0.3, 0.9, a.z + 3.55, { ao: 0, ws: 6, hs: 5 });
    const m = b.mesh(M.vc); this.group.add(m); this.items.push(m);
    this.stallGrid = world.grid; this.stallCells = world.grid.blockRectTracked(a.x + 2.8, a.z + 3.6, 1.8, 0.9);   // released again in clear()
    this.stallIt = G.interact.add({ owner: this, x: a.x + 2.8, z: a.z + 4.5, r: 1.6, kind: 'festival', label: () => f.name + ' stall', icon: f.icon, tapY: 1, pri: 2, run: () => G.ui.openFestival(f) });
    this.stallBlock = [a.x + 2.8, a.z + 3.6];
  }
  spawnTokens(f) {
    const G = this.G, world = G.world, key = f.id + G.clock.date.year;
    if (G.save.festival.spawned === key) return;
    G.save.festival.spawned = key;
    const a = world.anchors.park;
    for (let i = 0; i < 10; i++) {
      const p = world.grid.randomFree(world.rnd, 60, 0.5);
      const x = i < 4 ? a.x + (Math.random() - 0.5) * 6 : p ? p[0] : a.x, z = i < 4 ? a.z + (Math.random() - 0.5) * 6 : p ? p[1] : a.z;
      world.nodes.pickups.spawn('token', 1, x, z, { still: true, life: 1500, y: 0.5, color: f.palette[i % f.palette.length] });
    }
    G.ui.toast(f.name + '! Find glowing tokens around town.', f.icon);
  }
  clearProps() { if (this.propHandles) { for (const h2 of this.propHandles) { try { this.G.world.props.remove(h2); } catch { /* world already disposed */ } } this.propHandles = null; } }
  // ---- birthdays ----
  birthday(age) {
    const G = this.G;
    G.audio.sfx('birthday');
    const coins = Math.max(10, Math.floor(age) * 2);
    G.eco.add('coins', coins);
    G.life.addNeed('fun', 40);
    G.ui.celebrate('Happy Birthday, ' + G.save.name + '! You are ' + age + ' 🎂', '+' + coins + ' 🪙 from family and friends', '🎂');
    this.birthdayDay = G.clock.absDay;
    this.birthdayDecor(true);
  }
  birthdayDecor(on) {
    const G = this.G, world = G.world;
    if (this.bday) { this.group.remove(this.bday); this.bday.traverse((o) => o.geometry && o.geometry.dispose()); this.bday = null; }
    if (!on || world.def.id !== 'home') return;
    const hb = world.homeBuilding();
    if (!hb) return;
    const b = new Batch(), d = hb.doorWorld(0.9);
    const cols = [0xff5d8f, 0xffd23f, 0x4ecdc4, 0xb36bff, 0xff9a3c];
    // balloons stand to the SIDES of the front door (never in front of it or inside the house)
    const tx = -d.nz, tz = d.nx;
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1, off = 1.7 + (i >> 1) * 0.4, fwd = 0.4 + (i % 3) * 0.35;
      const px = d.x + tx * side * off + d.nx * fwd, pz = d.z + tz * side * off + d.nz * fwd;
      b.sph(0.22, cols[i % 5], px, 1.9 + (i % 3) * 0.3, pz, { sy: 1.2, ao: 0, ws: 8, hs: 6 });
      b.cyl(0.01, 0.01, 1.5, 0xffffff, px, 0.4 + (i % 3) * 0.3, pz, { seg: 3, ao: 0 });
    }
    const m = b.mesh(M.vc, { cast: false }); this.group.add(m); this.bday = m;
  }
  clearBirthday() { this.birthdayDay = -1; this.birthdayDecor(false); }
  markers() { return []; }

  update(dt) {
    const G = this.G;
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 1;
      const f = activeFestival(G.clock);
      const id = f ? f.id : '';
      if ((this.current ? this.current.id : '') !== id || this.needReapply) {
        if (this.current && !f) this.clearProps();
        this.current = f; this.needReapply = false;
        this.apply(f);
      }
    }
    const f = this.current;
    // fireworks windows
    if (f && f.decor.includes('fireworks')) {
      const h = G.clock.hour;
      const show = (h >= 20.5 && h < 22) || (f.id === 'newyear' && (h >= 23.6 || h < 0.8));
      if (show && !this.fw.active) this.fw.active = true; else if (!show && this.fw.active) this.fw.active = false;
    } else if (this.fw.active) this.fw.active = false;
    this.fw.update(dt);
    if (this.bday) this.bday.visible = !G.player.insideId;   // balloons never float in front of the camera indoors
    const night = clamp(G.sky.night * 1.3);
    for (const m of this.glow) m.opacity = 0.35 + night * 0.65;
  }
  dispose() { this.clear(); this.G.scene.remove(this.group); }
}
function pal0(f) { return f.palette[0]; }
void FESTIVALS; void dotTexture;
