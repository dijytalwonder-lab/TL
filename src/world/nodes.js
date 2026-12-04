// Resource nodes (trees, rocks, ore, fruit, bushes, flowers, crates) and collectible pickups.
import * as THREE from 'three';
import { Batch, M, PAL } from '../gfx/mat.js';
import { InstancePool } from '../gfx/instances.js';
import { SEASONS } from '../sim/season.js';
import { RES } from '../data/items.js';
import { clamp } from '../core/util.js';

const FRUIT_COL = { spring: 0xff4f6a, summer: 0xffb020, monsoon: 0xd9c7a8, winter: 0xff8a1c };

export const NODE = {
  tree: { prop: 'oak', label: 'Chop tree', icon: '🪓', hits: 3, drops: [['wood', 2, 3]], respawn: 140, stump: true, block: 0.3, sfx: 'chop' },
  pine: { prop: 'pine', label: 'Chop pine', icon: '🪓', hits: 3, drops: [['wood', 2, 4]], respawn: 150, stump: true, block: 0.3, sfx: 'chop' },
  palm: { prop: 'palm', label: 'Chop palm', icon: '🪓', hits: 3, drops: [['wood', 2, 2], ['fruit', 1, 2]], respawn: 140, stump: true, block: 0.3, sfx: 'chop' },
  rock: { prop: 'rock', label: 'Mine rock', icon: '⛏️', hits: 3, drops: [['stone', 2, 3], ['brick', 0, 1]], respawn: 170, block: 0.55, sfx: 'mine' },
  ore: { prop: 'ore', label: 'Mine ore', icon: '⛏️', hits: 4, drops: [['metal', 1, 2], ['stone', 1, 1]], respawn: 220, block: 0.55, sfx: 'mine' },
  fruit: { prop: 'fruittree', label: 'Pick fruit', icon: '🍎', hits: 1, drops: 'season', respawn: 150, block: 0.3, sfx: 'pickup' },
  bush: { prop: 'bush', label: 'Forage', icon: '🫐', hits: 1, drops: [['fruit', 1, 2], ['seed', 0, 1]], respawn: 100, block: 0.3, sfx: 'pickup', shrink: true },
  flower: { prop: 'flower', label: 'Pick flowers', icon: '🌼', hits: 1, drops: [['deco', 1, 1]], respawn: 220, block: 0, sfx: 'pickup', shrink: true, seasonal: 'flowers' },
  crate: { prop: 'crate', label: 'Open crate', icon: '📦', hits: 2, drops: [['mat', 1, 2], ['deco', 0, 1], ['food', 0, 2]], respawn: 420, block: 0.35, sfx: 'chop' },
  barrel: { prop: 'barrel', label: 'Open barrel', icon: '🛢️', hits: 2, drops: [['metal', 0, 1], ['food', 1, 2], ['coins', 5, 10]], respawn: 420, block: 0.25, sfx: 'chop' }
};

const PK = {
  coin: (b) => b.cyl(0.15, 0.15, 0.05, 0xffc93c, 0, 0, 0, { seg: 12, rx: Math.PI / 2, ao: 0 }),
  wood: (b) => b.cyl(0.07, 0.07, 0.34, 0xb98756, 0, 0, 0, { seg: 7, rz: Math.PI / 2, ao: 0 }),
  stone: (b) => b.ico(0.15, 0xaeb3bd, 0, 0, 0, { detail: 0, ao: 0 }),
  brick: (b) => b.rbox(0.3, 0.15, 0.15, 0xd2654a, 0, -0.07, 0, 0, { r: 0.02, ao: 0 }),
  metal: (b) => b.cyl(0.14, 0.14, 0.1, 0xcfd8e2, 0, 0, 0, { seg: 6, ao: 0 }),
  mat: (b) => b.rbox(0.28, 0.2, 0.28, 0xd9b27c, 0, -0.1, 0, 0, { r: 0.03, ao: 0 }),
  veg: (b) => { b.cone(0.09, 0.3, 0xff8a2a, 0, -0.15, 0, { seg: 6, rx: Math.PI, ao: 0 }); b.cone(0.07, 0.12, 0x4caf62, 0, 0.1, 0, { seg: 5, ao: 0 }); },
  fruit: (b) => { b.sph(0.14, 0xe5483f, 0, 0, 0, { ws: 8, hs: 6, ao: 0 }); b.cyl(0.015, 0.015, 0.08, 0x4f7a2e, 0, 0.1, 0, { seg: 4, ao: 0 }); },
  food: (b) => b.rbox(0.32, 0.16, 0.18, 0xe5b878, 0, -0.08, 0, 0, { r: 0.07, ao: 0 }),
  meal: (b) => { b.cyl(0.16, 0.12, 0.1, 0xf6f0e0, 0, -0.05, 0, { seg: 10, ao: 0 }); b.sph(0.1, 0xe5875a, 0, 0.04, 0, { sy: 0.6, ws: 7, hs: 5, ao: 0 }); },
  deco: (b) => b.ico(0.15, 0xff7fb0, 0, 0, 0, { detail: 0, ao: 0 }),
  token: (b) => b.add(new THREE.OctahedronGeometry(0.17, 0), 0x6bd0ff, 0, 0, 0, 0, { ao: 0 }),
  seed: (b) => b.sph(0.1, 0x7ac55a, 0, 0, 0, { ws: 6, hs: 5, ao: 0 }),
  shell: (b) => { b.sph(0.16, 0xffd0dc, 0, 0, 0, { sy: 0.55, ws: 8, hs: 6, ao: 0 }); b.box(0.04, 0.12, 0.2, 0xfff0f4, 0, 0, 0, 0, { ao: 0 }); },
  stamp: (b) => b.rbox(0.3, 0.05, 0.3, 0xffd23f, 0, -0.02, 0, 0.4, { r: 0.02, ao: 0 })
};

export class Pickups {
  constructor(world) {
    this.w = world; this.pools = {}; this.list = []; this.t = 0; this.fullToast = 0;
  }
  pool(kind) {
    let p = this.pools[kind];
    if (!p) {
      const b = new Batch(); (PK[kind] || PK.coin)(b);
      p = this.pools[kind] = new InstancePool(this.w.group, b.geometry(), M.vc, 48, { cast: false });
    }
    return p;
  }
  spawn(kind, n, x, z, o = {}) {
    if (n <= 0) return;
    const pieces = kind === 'coins' ? Math.min(n, 4) : n;
    const per = kind === 'coins' ? Math.ceil(n / pieces) : 1;
    const pk = kind === 'coins' ? 'coin' : kind;
    for (let i = 0; i < pieces; i++) {
      const p = this.pool(pk);
      const id = p.add(x, 0.5, z, Math.random() * 6, 1);
      if (id < 0) continue;
      const a = Math.random() * 6.28, sp = o.still ? 0 : 0.7 + Math.random() * 1.2;
      this.list.push({ kind: pk, res: kind, n: per, pool: p, id, x, y: o.y ?? 0.7, z, vx: Math.cos(a) * sp, vy: o.still ? 0 : 3.2 + Math.random() * 1.5, vz: Math.sin(a) * sp, rest: !!o.still, life: o.life ?? 240, t: 0, magnet: false, ry: Math.random() * 6, color: o.color });
      if (o.color !== undefined) p.setColor(id, o.color);
    }
  }
  update(dt, dtSim, player) {
    this.t += dt;
    const G = this.w.G;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dtSim > 0 ? Math.min(dtSim, dt * 4) : 0;
      if (!p.rest) {
        p.vy -= 12 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
        const drag = Math.pow(0.98, dt * 60); p.vx *= drag; p.vz *= drag;   // the same slowing per SECOND at any frame rate (it used to be per frame, so a slow phone threw things farther)
        if (p.y <= 0.22) { p.y = 0.22; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; if (Math.abs(p.vy) < 0.6) p.rest = true; }
      }
      p.ry += dt * 2.2;
      const bob = p.rest ? Math.sin(this.t * 3 + p.ry) * 0.05 : 0;
      const dx = player.x - p.x, dz = player.z - p.z, d = Math.hypot(dx, dz);
      const near = player.mode !== 'bus' && player.visible;
      if (near && p.rest && d < 3.2 && (p.t > 0.5 || p.life < 1e8)) p.magnet = true;
      if (p.magnet && near) {
        const full = G.eco.isFull(p.res);
        if (full) { p.magnet = false; if (this.t - this.fullToast > 3 && d < 1.6) { this.fullToast = this.t; G.ui.toast('Your ' + (RES[p.res] ? RES[p.res].name.toLowerCase() : 'bag') + ' storage is full! Build a warehouse.', '📦'); } }
        else {
          const sp = 7 * dt;
          p.x += (dx / Math.max(d, 1e-3)) * Math.min(sp, d); p.z += (dz / Math.max(d, 1e-3)) * Math.min(sp, d); p.y += (0.6 - p.y) * Math.min(1, dt * 8);
          if (d < 0.5) { this.collect(p, i); continue; }
        }
      }
      if (p.t > p.life) { p.pool.remove(p.id); this.list.splice(i, 1); continue; }
      p.pool.set(p.id, p.x, p.y + bob, p.z, p.ry, p.life - p.t < 8 ? 0.5 + Math.abs(Math.sin(this.t * 10)) * 0.5 : 1);
    }
    for (const k in this.pools) this.pools[k].flush();
  }
  collect(p, idx) {
    const G = this.w.G;
    const got = G.eco.add(p.res, p.n);
    p.pool.remove(p.id);
    this.list.splice(idx, 1);
    if (got > 0) {
      G.audio.sfx(p.res === 'coins' ? 'coin' : 'pickup');
      G.ui.floatAt(p.x, 0.8, p.z, '+' + got + ' ' + (RES[p.res] ? RES[p.res].icon : ''));
      G.events.emit('collected', { res: p.res, n: got });
    }
  }
  clear() { for (const p of this.list) p.pool.remove(p.id); this.list = []; }
  dispose() { for (const k in this.pools) this.pools[k].dispose(); this.pools = {}; this.list = []; }
}

export class Nodes {
  constructor(world) {
    this.w = world; this.list = [];
    this.pickups = new Pickups(world);
  }
  add(kind, x, z, o = {}) {
    const cfg = NODE[kind];
    const w = this.w, G = w.G;
    const propKind = cfg.prop;
    const s = o.s || 0.9 + w.rnd() * 0.3;
    const handle = w.props.add(propKind, x, z, { ry: w.rnd() * 6.28, s, color: kind === 'flower' ? [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff, 0xb36bff][Math.floor(w.rnd() * 5)] : undefined });
    const node = { kind, cfg, x, z, handle, hp: cfg.hits, state: 'ready', t: 0, s, stump: null, alt: null, blossom: false };
    if (kind === 'tree' && o.blossom) { node.alt = w.props.add('blossom', x, z, { ry: handle.ry, s, noTwin: true }); node.blossom = true; }
    if (cfg.block) w.grid.blockCircle(x, z, cfg.block, 1);
    node.it = G.interact.add({
      owner: this, x, z, r: 1.15, kind: 'node', node, tapY: 0.8, pri: 0,
      label: () => (kind === 'fruit' ? 'Pick ' + SEASONS[G.clock.season].fruit.name.toLowerCase() : cfg.label),
      icon: () => (kind === 'fruit' ? SEASONS[G.clock.season].fruit.icon : cfg.icon),
      enabled: () => node.state === 'ready' && this.available(node),
      hidden: () => node.state !== 'ready' || !this.available(node),
      run: () => G.act.hitNode(node)
    });
    this.list.push(node);
    this.refresh(node);
    return node;
  }
  available(n) {
    if (n.cfg.seasonal) return SEASONS[this.w.G.clock.season][n.cfg.seasonal] > 0.3;
    return true;
  }
  // visuals for season (blossom swap, fruit colours, flowers)
  refresh(n) {
    const w = this.w, season = w.G.clock.season;
    if (n.kind === 'tree' && n.alt) {
      const spring = season === 'spring' && n.state === 'ready';
      w.props.setVisible(n.alt, spring);
      w.props.setVisible(n.handle, !spring && n.state === 'ready');
    }
    if (n.kind === 'fruit') {
      w.props.setPartColor(n.handle, 'fruitCluster', FRUIT_COL[season]);
      w.props.setPartVisible(n.handle, 'fruitCluster', n.state === 'ready');
    }
    if (n.kind === 'flower') w.props.setVisible(n.handle, n.state === 'ready' && this.available(n));
    if (n.kind === 'flower') w.props.setPartVisible(n.handle, 'bloom', n.state === 'ready' && this.available(n));
  }
  applySeason() {
    for (const n of this.list) this.refresh(n);
    this.w.props.setBlossom(this.w.G.clock.season === 'spring');
  }
  hit(n) {
    if (n.state !== 'ready') return false;
    const w = this.w, G = w.G, c = n.cfg;
    n.hp--;
    G.audio.sfx(c.sfx);
    w.props.shake(n.handle);
    if (n.alt) w.props.shake(n.alt);
    w.fx.burst(n.x, 0.8, n.z, c.sfx === 'mine' ? 0xcfd3da : 0x8ccf5a, 5, 1.6, 0.6, 5);
    if (n.hp > 0) return true;
    this.harvest(n);
    return true;
  }
  harvest(n) {
    const w = this.w, G = w.G, c = n.cfg, rnd = w.rnd;
    let drops = c.drops;
    if (drops === 'season') { const f = SEASONS[G.clock.season].fruit; drops = [[f.give, f.n, f.n]]; }
    for (const [res, lo, hi] of drops) {
      const cnt = lo + Math.floor(rnd() * (hi - lo + 1));
      if (res === 'seed' && rnd() > 0.35) continue;
      this.pickups.spawn(res, cnt, n.x, n.z);
    }
    n.state = 'cool'; n.t = c.respawn * (0.8 + rnd() * 0.4);
    G.events.emit('harvested', n.kind);
    if (c.stump) {
      w.props.setVisible(n.handle, false); if (n.alt) w.props.setVisible(n.alt, false);
      n.stump = w.props.add('stump', n.x, n.z, { s: 1 });
      w.grid.blockCircle(n.x, n.z, c.block, 0); w.grid.blockCircle(n.x, n.z, 0.2, 1);
    } else if (c.shrink) { w.props.setScale(n.handle, n.s * 0.01); }
    else if (n.kind === 'fruit') { w.props.setPartVisible(n.handle, 'fruitCluster', false); n.state = 'cool'; }
    else { w.props.setVisible(n.handle, false); w.grid.blockCircle(n.x, n.z, c.block, 0); }
    n.it.hidden = () => true;
  }
  // building on top of a node: it goes away for good and drops what chopping / mining it would have given
  clearNode(n) {
    const w = this.w, G = w.G;
    const c = n.cfg;
    if (n.state === 'ready' && c.drops && !['flower', 'bush'].includes(n.kind)) {
      let drops = c.drops;
      if (drops === 'season') { const f = SEASONS[G.clock.season].fruit; drops = [[f.give, f.n, f.n]]; }
      for (const [res, lo, hi] of drops) { const cnt = lo + Math.floor(w.rnd() * (hi - lo + 1)); if (res === 'seed' || res === 'coins') continue; this.pickups.spawn(res, cnt, n.x, n.z); }
    }
    G.interact.remove(n.it.id);
    w.props.remove(n.handle);
    if (n.alt) w.props.remove(n.alt);
    if (n.stump) w.props.remove(n.stump);
    w.grid.blockCircle(n.x, n.z, Math.max(c.block || 0.2, 0.3), 0);
    this.list = this.list.filter((q) => q !== n);
  }
  update(dt, dtSim) {
    const w = this.w;
    for (const n of this.list) {
      if (n.state !== 'cool') continue;
      n.t -= dtSim;
      if (n.t <= 0) {
        n.state = 'ready'; n.hp = n.cfg.hits;
        if (n.stump) { w.props.remove(n.stump); n.stump = null; w.grid.blockCircle(n.x, n.z, 0.2, 0); }
        if (n.cfg.block) w.grid.blockCircle(n.x, n.z, n.cfg.block, 1);
        w.props.setVisible(n.handle, true);
        w.props.pop(n.handle, 0.7, n.s);
        this.refresh(n);
        n.it.hidden = () => n.state !== 'ready' || !this.available(n);
      }
    }
    this.pickups.update(dt, dtSim, w.G.player);
  }
  clear() { for (const n of this.list) { this.w.G.interact.remove(n.it.id); } this.list = []; this.pickups.clear(); }
}
void PAL; void clamp;
