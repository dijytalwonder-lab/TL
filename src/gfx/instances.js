// InstancedMesh wrapper with free-list ids, per-instance colour, scale pops and hide/show.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

export class InstancePool {
  constructor(parent, geometry, material, capacity, opts = {}) {
    this.cap = capacity;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = opts.cast !== false;
    this.mesh.receiveShadow = opts.receive !== false;
    this.mesh.renderOrder = opts.order || 0;
    this.items = [];          // {x,y,z,ry,s,vis,rx,sx,sy}
    this.free = [];
    this.dirty = false;
    this.colorInit = false;
    if (parent) parent.add(this.mesh);
  }
  add(x, y, z, ry = 0, s = 1, color = null) {
    let id;
    if (this.free.length) id = this.free.pop();
    else {
      if (this.items.length >= this.cap) return -1;
      id = this.items.length;
      this.items.push(null);
      this.mesh.count = this.items.length;
    }
    this.items[id] = { x, y, z, ry, s, vis: true, sx: 1, sy: 1, rx: 0, color };
    this._write(id);
    if (color !== null) this.setColor(id, color);
    else this._ensureColor(id);
    return id;
  }
  _ensureColor(id) {
    if (!this.colorInit) {
      this.colorInit = true;
      _c.set(0xffffff);
      for (let i = 0; i < this.cap; i++) this.mesh.setColorAt(i, _c);
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
  setColor(id, color) {
    this._ensureColor(id);
    _c.set(color);
    this.mesh.setColorAt(id, _c);
    this.mesh.instanceColor.needsUpdate = true;
  }
  _write(id) {
    const it = this.items[id];
    if (!it) return;
    const sc = it.vis ? it.s : 0;
    _p.set(it.x, it.y, it.z);
    _q.setFromAxisAngle(_up, it.ry);
    _s.set(sc * it.sx, sc * it.sy, sc * it.sx);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(id, _m);
    this.dirty = true;
  }
  set(id, x, y, z, ry, s) {
    const it = this.items[id]; if (!it) return;
    it.x = x; it.y = y; it.z = z;
    if (ry !== undefined) it.ry = ry;
    if (s !== undefined) it.s = s;
    this._write(id);
  }
  setScale(id, s, sx = 1, sy = 1) { const it = this.items[id]; if (!it) return; it.s = s; it.sx = sx; it.sy = sy; this._write(id); }
  setVisible(id, v) { const it = this.items[id]; if (!it || it.vis === v) return; it.vis = v; this._write(id); }
  remove(id) {
    const it = this.items[id]; if (!it) return;
    it.vis = false; this._write(id);
    this.items[id] = null;
    this.free.push(id);
    // keep matrix zero-scale so the freed slot is invisible
    _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(id, _m); this.dirty = true;
  }
  flush() {
    if (!this.dirty) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dirty = false;
  }
  dispose() { this.mesh.dispose(); if (this.mesh.parent) this.mesh.parent.remove(this.mesh); }
}
