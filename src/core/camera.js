// Isometric-style orbit camera: narrow-FOV perspective (reads as "miniature"), follow target, zoom, rotate, shake.
import * as THREE from 'three';
import { clamp, damp, dampAngle } from './util.js';

const _v = new THREE.Vector3(), _r = new THREE.Raycaster();

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.target = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.yaw = Math.PI * 0.25; this.goalYaw = this.yaw;
    this.pitch = 0.68;
    this.dist = 25; this.goalDist = 25;
    this.minDist = 13; this.maxDist = 46;
    this.shakeAmt = 0;
    this.distMul = 1; this._distMul = 1;   // interior / bus tweaks
    this.w = 1; this.h = 1;
  }
  resize(w, h) {
    this.w = w; this.h = h;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  setRange(min, max) { this.minDist = min; this.maxDist = max; this.goalDist = clamp(this.goalDist, min, max); }
  rotate(d) { this.goalYaw += d; }
  snapYaw(step = Math.PI / 4) { this.goalYaw = Math.round(this.goalYaw / step) * step; }
  zoomBy(f) { this.goalDist = clamp(this.goalDist * f, this.minDist, this.maxDist); }
  setZoom(d) { this.goalDist = clamp(d, this.minDist, this.maxDist); }
  pan(dx, dz) { this.goal.x += dx; this.goal.z += dz; }
  snap(x, y, z) { this.goal.set(x, y, z); this.target.copy(this.goal); this.dist = this.goalDist; this.yaw = this.goalYaw; this._place(0); }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  update(dt) {
    this.target.x = damp(this.target.x, this.goal.x, 7, dt);
    this.target.y = damp(this.target.y, this.goal.y, 7, dt);
    this.target.z = damp(this.target.z, this.goal.z, 7, dt);
    this.yaw = dampAngle(this.yaw, this.goalYaw, 9, dt);
    this.dist = damp(this.dist, this.goalDist, 8, dt);
    this._distMul = damp(this._distMul, this.distMul, 3, dt);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    this._place(dt);
  }
  _place() {
    const d = this.dist * this._distMul;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const c = this.cam;
    c.position.set(this.target.x + Math.sin(this.yaw) * cp * d, this.target.y + sp * d, this.target.z + Math.cos(this.yaw) * cp * d);
    if (this.shakeAmt > 0.001) {
      c.position.x += (Math.random() - 0.5) * this.shakeAmt * 0.4;
      c.position.y += (Math.random() - 0.5) * this.shakeAmt * 0.4;
    }
    c.lookAt(this.target);
    c.updateMatrixWorld();
  }
  // world -> CSS pixels (returns null when behind the camera)
  project(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.cam);
    if (_v.z > 1 || _v.z < -1) return null;
    out.x = (_v.x * 0.5 + 0.5) * this.w;
    out.y = (-_v.y * 0.5 + 0.5) * this.h;
    out.z = _v.z;
    return out;
  }
  // CSS pixel -> point on the plane y = planeY (or null)
  ground(px, py, planeY = 0, out = new THREE.Vector3()) {
    _v.set((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1, 0.5);
    _r.setFromCamera({ x: _v.x, y: _v.y }, this.cam);
    const o = _r.ray.origin, d = _r.ray.direction;
    if (Math.abs(d.y) < 1e-5) return null;
    const t = (planeY - o.y) / d.y;
    if (t < 0) return null;
    return out.set(o.x + d.x * t, planeY, o.z + d.z * t);
  }
  // forward / right vectors on the ground plane (for joystick -> world movement)
  forward(out = { x: 0, z: 0 }) { out.x = -Math.sin(this.yaw); out.z = -Math.cos(this.yaw); return out; }
  right(out = { x: 0, z: 0 }) { out.x = Math.cos(this.yaw); out.z = -Math.sin(this.yaw); return out; }
}
