// Particle systems (sparkles, confetti, dust, leaves, fireworks) as THREE.Points with per-particle colour.
import * as THREE from 'three';
import { dotTexture } from './mat.js';

export class Particles {
  constructor(parent, max = 700, size = 0.28, additive = true) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.base = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setDrawRange(0, 0);
    this.mat = new THREE.PointsMaterial({
      size, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 1
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    parent.add(this.points);
    this.geo = g;
  }
  spawn(x, y, z, vx, vy, vz, life, color, gravity = 4, drag = 0.5) {
    if (this.n >= this.max) return;
    const i = this.n++;
    const c = new THREE.Color(color);
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.base[i * 3] = c.r; this.base[i * 3 + 1] = c.g; this.base[i * 3 + 2] = c.b;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    this.life[i] = life; this.age[i] = 0; this.grav[i] = gravity; this.drag[i] = drag;
  }
  burst(x, y, z, color, count = 16, speed = 2.2, life = 0.8, gravity = 3) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.spawn(x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + speed * 0.4, Math.sin(a) * Math.cos(e) * sp, life * (0.7 + Math.random() * 0.6), color, gravity, 1.2);
    }
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        // swap-remove
        const l = --this.n;
        if (i !== l) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[l * 3 + k]; this.vel[i * 3 + k] = this.vel[l * 3 + k];
            this.base[i * 3 + k] = this.base[l * 3 + k]; this.col[i * 3 + k] = this.col[l * 3 + k];
          }
          this.life[i] = this.life[l]; this.age[i] = this.age[l]; this.grav[i] = this.grav[l]; this.drag[i] = this.drag[l];
        }
        continue;
      }
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = 1 - this.age[i] / this.life[i];
      this.col[i * 3] = this.base[i * 3] * f; this.col[i * 3 + 1] = this.base[i * 3 + 1] * f; this.col[i * 3 + 2] = this.base[i * 3 + 2] * f;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    if (this.n > 0 || this._lastN > 0) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; }   // no GPU upload while empty
    this._lastN = this.n;
  }
}

// Rocket + burst fireworks over the town (New Year, Festival of Lights, City Day)
export class Fireworks {
  constructor(parent) {
    this.spark = new Particles(parent, 900, 0.42, true);
    this.rockets = [];
    this.active = false;
    this.palette = [0xffd23f, 0xff5d8f, 0x4ecdc4, 0xffffff];
    this.t = 0;
    this.cx = 0; this.cz = 0; this.spread = 10;
  }
  start(palette, cx, cz, spread) { this.active = true; this.palette = palette; this.cx = cx; this.cz = cz; this.spread = spread || 10; }
  stop() { this.active = false; }
  launch() {
    const a = Math.random() * Math.PI * 2, r = Math.random() * this.spread;
    this.rockets.push({ x: this.cx + Math.cos(a) * r, z: this.cz + Math.sin(a) * r, y: 1, vy: 9 + Math.random() * 3, color: this.palette[(Math.random() * this.palette.length) | 0], t: 0 });
  }
  update(dt) {
    if (this.active) {
      this.t -= dt;
      if (this.t <= 0) { this.t = 0.5 + Math.random() * 0.9; this.launch(); if (Math.random() < 0.4) this.launch(); }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.y += r.vy * dt; r.vy -= 6 * dt;
      this.spark.spawn(r.x, r.y, r.z, (Math.random() - 0.5) * 0.4, -1, (Math.random() - 0.5) * 0.4, 0.4, 0xffe9b0, 1, 1);
      if (r.vy <= 1.2 || r.y > 20) {
        this.spark.burst(r.x, r.y, r.z, r.color, 70, 5.5, 1.4, 2.4);
        this.spark.burst(r.x, r.y, r.z, 0xffffff, 18, 3, 0.9, 2.4);
        this.rockets.splice(i, 1);
        if (this.onBurst) this.onBurst();
      }
    }
    this.spark.update(dt);
  }
}
