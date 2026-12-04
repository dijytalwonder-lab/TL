// Collision + pathfinding grid. Cell = 0.5 world units. Coordinates are world x/z; the grid covers tile rect [x0, x0+W) x [z0, z0+D).
export const CELL = 0.5;
// where somebody who was sitting stands up, tried in this order: [metres in front of the seat, metres to the right of it]
const STAND_EXITS = [[0.62, 0], [-0.62, 0], [0.5, 0.5], [0.5, -0.5], [0, 0.7], [0, -0.7], [0.9, 0], [-0.9, 0], [0, 1.0], [0, -1.0]];

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, s = i; if (l < a.length && a[l].f < a[s].f) s = l; if (r < a.length && a[r].f < a[s].f) s = r; if (s === i) break; [a[s], a[i]] = [a[i], a[s]]; i = s; } }
    return top;
  }
}

export class Grid {
  constructor(x0, z0, W, D) {
    this.x0 = x0; this.z0 = z0; this.W = W; this.D = D;
    this.cw = W * 2; this.cd = D * 2;
    this.n = this.cw * this.cd;
    this.blocked = new Uint8Array(this.n);   // 1 = solid (props, walls, furniture)
    this.void = new Uint8Array(this.n);      // 1 = no land (water / outside the plate)
    this.road = new Uint8Array(this.n);      // 1 = road / path
    this.owner = new Uint16Array(this.n);    // building id occupying a footprint cell
    this.inside = new Uint16Array(this.n);   // building id for walkable INTERIOR cells
    this.void.fill(1);
  }
  cx(x) { return Math.floor((x - this.x0) / CELL); }
  cz(z) { return Math.floor((z - this.z0) / CELL); }
  inB(ix, iz) { return ix >= 0 && iz >= 0 && ix < this.cw && iz < this.cd; }
  idx(ix, iz) { return iz * this.cw + ix; }
  wx(ix) { return this.x0 + (ix + 0.5) * CELL; }
  wz(iz) { return this.z0 + (iz + 0.5) * CELL; }
  solid(ix, iz) { if (!this.inB(ix, iz)) return true; const i = this.idx(ix, iz); return this.blocked[i] === 1 || this.void[i] === 1; }
  isLand(x, z) { const ix = this.cx(x), iz = this.cz(z); return this.inB(ix, iz) && this.void[this.idx(ix, iz)] === 0; }
  isRoad(x, z) { const ix = this.cx(x), iz = this.cz(z); return this.inB(ix, iz) && this.road[this.idx(ix, iz)] === 1; }
  insideOf(x, z) { const ix = this.cx(x), iz = this.cz(z); return this.inB(ix, iz) ? this.inside[this.idx(ix, iz)] : 0; }
  ownerOf(x, z) { const ix = this.cx(x), iz = this.cz(z); return this.inB(ix, iz) ? this.owner[this.idx(ix, iz)] : 0; }

  // tile-based land mask
  setLandTile(tx, tz, land) {
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const ix = (tx - this.x0) * 2 + a, iz = (tz - this.z0) * 2 + b;
      if (this.inB(ix, iz)) this.void[this.idx(ix, iz)] = land ? 0 : 1;
    }
  }
  setRoadTile(tx, tz, on) {
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      const ix = (tx - this.x0) * 2 + a, iz = (tz - this.z0) * 2 + b;
      if (this.inB(ix, iz)) this.road[this.idx(ix, iz)] = on ? 1 : 0;
    }
  }
  // block a world rect (centre cx,cz size w,d); `mode` 1 = block, 0 = clear
  blockRect(cxw, czw, w, d, mode = 1) {
    const ix0 = Math.floor((cxw - w / 2 - this.x0 + 1e-4) / CELL), ix1 = Math.ceil((cxw + w / 2 - this.x0 - 1e-4) / CELL) - 1;
    const iz0 = Math.floor((czw - d / 2 - this.z0 + 1e-4) / CELL), iz1 = Math.ceil((czw + d / 2 - this.z0 - 1e-4) / CELL) - 1;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) if (this.inB(ix, iz)) this.blocked[this.idx(ix, iz)] = mode;
  }
  // block a rect but remember which cells it NEWLY blocked, so they can be released again without touching other solids
  blockRectTracked(cxw, czw, w, d) {
    const ix0 = Math.floor((cxw - w / 2 - this.x0 + 1e-4) / CELL), ix1 = Math.ceil((cxw + w / 2 - this.x0 - 1e-4) / CELL) - 1;
    const iz0 = Math.floor((czw - d / 2 - this.z0 + 1e-4) / CELL), iz1 = Math.ceil((czw + d / 2 - this.z0 - 1e-4) / CELL) - 1;
    const added = [];
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) if (this.inB(ix, iz)) { const i = this.idx(ix, iz); if (!this.blocked[i]) { this.blocked[i] = 1; added.push(i); } }
    return added;
  }
  unblockCells(list) { for (const i of list) this.blocked[i] = 0; }
  blockCircle(x, z, r, mode = 1) {
    const ix0 = this.cx(x - r), ix1 = this.cx(x + r), iz0 = this.cz(z - r), iz1 = this.cz(z + r);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      if (!this.inB(ix, iz)) continue;
      const dx = this.wx(ix) - x, dz = this.wz(iz) - z;
      if (dx * dx + dz * dz <= (r + 0.15) * (r + 0.15)) this.blocked[this.idx(ix, iz)] = mode;
    }
  }
  setOwner(cxw, czw, w, d, id, interior) {
    const ix0 = Math.floor((cxw - w / 2 - this.x0 + 1e-4) / CELL), ix1 = Math.ceil((cxw + w / 2 - this.x0 - 1e-4) / CELL) - 1;
    const iz0 = Math.floor((czw - d / 2 - this.z0 + 1e-4) / CELL), iz1 = Math.ceil((czw + d / 2 - this.z0 - 1e-4) / CELL) - 1;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) if (this.inB(ix, iz)) { const i = this.idx(ix, iz); this.owner[i] = id; if (interior) this.inside[i] = id; }
  }
  clearOwner(id) {
    for (let i = 0; i < this.n; i++) { if (this.owner[i] === id) this.owner[i] = 0; if (this.inside[i] === id) this.inside[i] = 0; }
  }

  // circle vs solid cells
  circleFree(x, z, r, roadOnly = false) {
    const ix0 = this.cx(x - r), ix1 = this.cx(x + r), iz0 = this.cz(z - r), iz1 = this.cz(z + r);
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      let bad = this.solid(ix, iz);
      if (!bad && roadOnly && !(this.inB(ix, iz) && this.road[this.idx(ix, iz)] === 1)) bad = true;
      if (!bad) continue;
      const cxm = this.x0 + ix * CELL, czm = this.z0 + iz * CELL;
      const nx = Math.max(cxm, Math.min(x, cxm + CELL)), nz = Math.max(czm, Math.min(z, czm + CELL));
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
  // slide-move; returns [x, z]
  move(x, z, dx, dz, r, roadOnly = false) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / (r * 0.7)));
    const sx = dx / steps, sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      if (this.circleFree(x + sx, z, r, roadOnly)) x += sx;
      if (this.circleFree(x, z + sz, r, roadOnly)) z += sz;
    }
    return [x, z];
  }
  lineClear(ax, az, bx, bz, r) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.2));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.circleFree(ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
    return true;
  }
  // nearest standing point to (x,z) within maxR (world units), or null: the point itself if free, else the closest free CELL CENTRE
  // (a free cell's centre is always standable for r <= 0.25, so even one-cell-wide gaps and spots inside furniture are found)
  nearestFree(x, z, maxR = 6, r = 0.25) {
    if (this.circleFree(x, z, r)) return [x, z];
    const ix0 = this.cx(x - maxR), ix1 = this.cx(x + maxR), iz0 = this.cz(z - maxR), iz1 = this.cz(z + maxR);
    let best = null, bd = maxR * maxR + 1e-6;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      if (this.solid(ix, iz)) continue;
      const px = this.wx(ix), pz = this.wz(iz), dd = (px - x) * (px - x) + (pz - z) * (pz - z);
      if (dd >= bd) continue;
      if (this.circleFree(px, pz, r)) { bd = dd; best = [px, pz]; }
    }
    return best;
  }
  // where a person who was sitting at (x,z) facing `yaw` stands up: in front of the seat (a bench, a sofa), else behind or beside it (a chair pulled up to a table);
  // free floor in the same room, snapped to a free cell within a step of the ideal spot, at least 0.45 from the seat. null when nothing fits.
  // `taken(x, z)` (optional) says a spot is already occupied by somebody else (two people on one sofa must not step onto the same cell); if every spot is taken the first fit is used anyway.
  standUpSpot(x, z, yaw, taken) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), room = this.insideOf(x, z);
    let first = null;
    for (const [d, side] of STAND_EXITS) {
      const c = this.nearestFree(x + fx * d + rx * side, z + fz * d + rz * side, 0.35, 0.24);
      if (!c || Math.hypot(c[0] - x, c[1] - z) < 0.45 || this.insideOf(c[0], c[1]) !== room) continue;
      if (!first) first = c;
      if (!taken || !taken(c[0], c[1])) return c;
    }
    return first;
  }
  // A* over cells (8-way, no corner cutting, mild penalty next to walls) then string-pulled
  findPath(sx, sz, tx, tz, opts = {}) {
    const r = opts.r ?? 0.25, roadOnly = !!opts.roadOnly;
    const s = this.nearestFree(sx, sz, 3, r), t = this.nearestFree(tx, tz, opts.snap ?? 4, r);
    if (!s || !t) return null;
    const six = this.cx(s[0]), siz = this.cz(s[1]), tix = this.cx(t[0]), tiz = this.cz(t[1]);
    if (six === tix && siz === tiz) return [{ x: t[0], z: t[1] }];
    const cw = this.cw, N = this.n;
    const g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = new Heap();
    const si = this.idx(six, siz), ti = this.idx(tix, tiz);
    g[si] = 0; open.push({ i: si, f: 0 });
    const pass = (ix, iz) => { if (this.solid(ix, iz)) return false; if (roadOnly && !(this.inB(ix, iz) && this.road[this.idx(ix, iz)] === 1)) return false; return true; };
    const near = (ix, iz) => this.solid(ix - 1, iz) || this.solid(ix + 1, iz) || this.solid(ix, iz - 1) || this.solid(ix, iz + 1);
    let iter = 0;
    const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    let found = false;
    while (open.size && iter++ < 9000) {
      const cur = open.pop();
      if (closed[cur.i]) continue;
      closed[cur.i] = 1;
      if (cur.i === ti) { found = true; break; }
      const ix = cur.i % cw, iz = (cur.i / cw) | 0;
      for (const [dx, dz, c] of DIRS) {
        const nx = ix + dx, nz = iz + dz;
        if (!pass(nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!pass(ix + dx, iz) || !pass(ix, iz + dz))) continue;
        const ni = this.idx(nx, nz);
        if (closed[ni]) continue;
        const ng = g[cur.i] + c + (near(nx, nz) ? 0.7 : 0);
        if (ng < g[ni]) {
          g[ni] = ng; from[ni] = cur.i;
          const hx = Math.abs(nx - tix), hz = Math.abs(nz - tiz);
          open.push({ i: ni, f: ng + (hx + hz) + (1.414 - 2) * Math.min(hx, hz) });
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let i = ti; i !== -1; i = from[i]) cells.push({ x: this.wx(i % cw), z: this.wz((i / cw) | 0) });
    cells.reverse();
    // string pulling
    const out = [];
    let anchor = { x: s[0], z: s[1] }, k = 0;
    while (k < cells.length) {
      let far = k;
      // shortcuts keep 0.1 of clearance from walls (a route that grazes a corner at exactly the body radius makes the walker slide into the wall and stall);
      // in one-cell corridors no shortcut qualifies and the route simply follows the cell centres
      for (let j = cells.length - 1; j > k; j--) { if (this.lineClear(anchor.x, anchor.z, cells[j].x, cells[j].z, r + 0.1)) { far = j; break; } }
      out.push(cells[far]);
      anchor = cells[far];
      k = far + 1;
    }
    out[out.length - 1] = { x: t[0], z: t[1] };
    return out;
  }
  // random free land point (optionally on roads)
  randomFree(rnd, tries = 40, roadBias = 0) {
    for (let i = 0; i < tries; i++) {
      const ix = Math.floor(rnd() * this.cw), iz = Math.floor(rnd() * this.cd);
      if (this.solid(ix, iz)) continue;
      const onRoad = this.road[this.idx(ix, iz)] === 1;
      if (roadBias > 0 && !onRoad && rnd() < roadBias) continue;
      if (this.owner[this.idx(ix, iz)]) continue;
      return [this.wx(ix), this.wz(iz)];
    }
    return null;
  }
}
