// SkyRig: time-of-day lighting + sun/moon direction, sky colours, stars, season tint, weather (clouds, rain, fog, wind, lightning, wet ground).
import * as THREE from 'three';
import { Batch, M, WIND, applySeasonTint } from './mat.js';
import { Particles } from './fx.js';
import { clamp, lerp, smooth, wrap } from '../core/util.js';
import { SEASONS } from '../sim/season.js';

const C = (h) => new THREE.Color(h);
// keyframes by hour: sun/moon colour+intensity (legacy units, x PI at runtime), hemisphere sky/ground + intensity, bg gradient, grade tint, exposure
const KF = [
  { h: 0, sc: C(0x7d93ff), si: 0.42, hs: C(0x5566b0), hg: C(0x262c55), hi: 0.62, top: C(0x070b24), bot: C(0x1a2a5c), tint: C(0xd8ecff), ex: 1.45 },
  { h: 5, sc: C(0x8aa0ff), si: 0.34, hs: C(0x5566b0), hg: C(0x262c55), hi: 0.62, top: C(0x0c1236), bot: C(0x2a3a78), tint: C(0xdcecff), ex: 1.45 },
  { h: 6.2, sc: C(0xffa066), si: 0.8, hs: C(0xffc0a8), hg: C(0x7a6a8a), hi: 0.78, top: C(0x6c7fc8), bot: C(0xffc0a0), tint: C(0xffe2cc), ex: 1.4 },
  { h: 7.6, sc: C(0xffe2b8), si: 1.1, hs: C(0xcfe6ff), hg: C(0x9aa078), hi: 0.78, top: C(0x6fb4ee), bot: C(0xd8ecff), tint: C(0xfff6ec), ex: 1.14 },
  { h: 12, sc: C(0xfff6e6), si: 1.28, hs: C(0xbfe0ff), hg: C(0xa0a880), hi: 0.8, top: C(0x58a8f0), bot: C(0xcfe9ff), tint: C(0xffffff), ex: 1.1 },
  { h: 16.4, sc: C(0xffe2b0), si: 1.18, hs: C(0xcfe0f4), hg: C(0xa89870), hi: 0.78, top: C(0x6aaeea), bot: C(0xffe6c8), tint: C(0xfff0dc), ex: 1.14 },
  { h: 18.2, sc: C(0xffa850), si: 1.0, hs: C(0xffc8a0), hg: C(0x806a70), hi: 0.78, top: C(0x8a8fd0), bot: C(0xffb070), tint: C(0xffe0c0), ex: 1.35 },
  { h: 19.4, sc: C(0xff7a5a), si: 0.55, hs: C(0xb88aa8), hg: C(0x504870), hi: 0.68, top: C(0x3c3f90), bot: C(0xe0708a), tint: C(0xffe8e8), ex: 1.4 },
  { h: 20.7, sc: C(0x8aa0ff), si: 0.4, hs: C(0x5566b0), hg: C(0x262c55), hi: 0.62, top: C(0x0f1646), bot: C(0x2c3c7a), tint: C(0xd8ecff), ex: 1.45 },
  { h: 24, sc: C(0x7d93ff), si: 0.42, hs: C(0x5566b0), hg: C(0x262c55), hi: 0.62, top: C(0x070b24), bot: C(0x1a2a5c), tint: C(0xd8ecff), ex: 1.45 }
];
const K = { sc: new THREE.Color(), si: 0, hs: new THREE.Color(), hg: new THREE.Color(), hi: 0, top: new THREE.Color(), bot: new THREE.Color(), tint: new THREE.Color(), ex: 1 };
function sampleKF(h) {
  let i = 0;
  while (i < KF.length - 2 && h >= KF[i + 1].h) i++;
  const a = KF[i], b = KF[i + 1];
  const t = smooth(0, 1, (h - a.h) / (b.h - a.h));
  K.sc.copy(a.sc).lerp(b.sc, t); K.hs.copy(a.hs).lerp(b.hs, t); K.hg.copy(a.hg).lerp(b.hg, t);
  K.top.copy(a.top).lerp(b.top, t); K.bot.copy(a.bot).lerp(b.bot, t); K.tint.copy(a.tint).lerp(b.tint, t);
  K.si = lerp(a.si, b.si, t); K.hi = lerp(a.hi, b.hi, t); K.ex = lerp(a.ex, b.ex, t);
}

const RAIN_V = `
attribute float aEnd; attribute float aSeed;
uniform float uTime, uSpeed, uSize, uHeight, uWind, uLen, uIntensity;
uniform vec3 uCenter;
varying float vA;
void main() {
  vec3 p = position;
  float fall = fract(p.y - uTime * (0.9 + aSeed * 0.5) * uSpeed / uHeight);
  vec3 w = uCenter + vec3((p.x - 0.5) * uSize, fall * uHeight, (p.z - 0.5) * uSize);
  w.x += aEnd * uWind * uLen * 0.6;
  w.y += aEnd * uLen;
  vA = step(aSeed, uIntensity) * (1.0 - aEnd * 0.55);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const RAIN_F = `
varying float vA;
void main() {
  if (vA < 0.01) discard;
  gl_FragColor = vec4(0.82, 0.9, 1.0, vA * 0.5);
}`;

function makeRain(n) {
  const pos = new Float32Array(n * 2 * 3), end = new Float32Array(n * 2), seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = Math.random(), y = Math.random(), z = Math.random(), s = Math.random();
    for (let k = 0; k < 2; k++) {
      const j = i * 2 + k;
      pos[j * 3] = x; pos[j * 3 + 1] = y; pos[j * 3 + 2] = z; end[j] = k; seed[j] = s;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: RAIN_V, fragmentShader: RAIN_F, transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uSpeed: { value: 22 }, uSize: { value: 40 }, uHeight: { value: 20 }, uWind: { value: 0 }, uLen: { value: 0.9 }, uIntensity: { value: 0 }, uCenter: { value: new THREE.Vector3() } }
  });
  const m = new THREE.LineSegments(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 8;
  m.visible = false;
  return m;
}

function makeCloud(seed) {
  const b = new Batch();
  const n = 4 + (seed % 3);
  for (let i = 0; i < n; i++) {
    const r = 1.6 + ((seed * 7 + i * 13) % 10) * 0.16;
    b.ico(r, 0xffffff, (i - n / 2) * 1.9 + ((seed + i) % 3) * 0.2, ((i % 2) * 0.5) + 0.3, ((seed * 3 + i) % 5 - 2) * 0.5, { detail: 1, sy: 0.62, ao: 0.5, gy: -0.5, fall: 2.2 });
  }
  const m = b.mesh(M.vc, { cast: false, receive: false });
  return m;
}

export class SkyRig {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.dir = new THREE.Vector3(0.5, 0.8, 0.3);
    this.night = 0;
    this.cx = 0; this.cz = 0; this.R = 24;
    this.setBounds(0, 0, 24);
    this.setShadowSize(2048);

    this.cloudGroup = new THREE.Group();
    scene.add(this.cloudGroup);
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      const m = makeCloud(i + 3);
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.2;
      m.userData = { a, r: 1.25 + (i % 4) * 0.22, y: -1.5 + (i % 5) * 1.1, sp: 0.01 + (i % 3) * 0.005, sc: 0.8 + (i % 4) * 0.25 };
      this.cloudGroup.add(m);
      this.clouds.push(m);
    }
    this.rain = makeRain(1100);
    scene.add(this.rain);
    this.leaves = new Particles(scene, 260, 0.2, false);
    this.leafT = 0;
    this._tmp = new THREE.Color();
    this.puddles = null;
  }
  setBounds(cx, cz, R) {
    this.cx = cx; this.cz = cz; this.R = R;
    const s = R * 1.12;
    const c = this.sun.shadow.camera;
    c.left = -s; c.right = s; c.top = s; c.bottom = -s; c.near = 1; c.far = R * 6;
    c.updateProjectionMatrix();
    this.shadowS = s;
    this.sun.target.position.set(cx, 0, cz);
  }
  setShadowSize(px) {
    if (this.sun.shadow.mapSize.x === px) return;
    this.sun.shadow.mapSize.set(px, px);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }
  update(dt) {
    const G = this.G, clock = G.clock, W = G.weather, wc = W.cur, post = G.post.u;
    const h = clock.hour;
    sampleKF(h);
    // --- sun / moon direction ---
    const aS = ((h - 6) / 12) * Math.PI, aM = (wrap(h - 18, 24) / 12) * Math.PI;
    const eS = Math.sin(aS), eM = Math.sin(aM);
    const wSun = smooth(-0.04, 0.22, eS);
    const dx = Math.cos(aS) * wSun + Math.cos(aM) * (1 - wSun);
    const dy = Math.max(0.2, Math.sin(aS) * wSun + Math.sin(aM) * (1 - wSun));
    this.dir.set(dx, dy, 0.4).normalize();
    // shadow frustum follows the camera (fewer shadow draw calls, sharper shadows); size changes in tiers
    const camd = G.cam.dist * G.cam._distMul;
    const want = camd < 22 ? 14 : camd < 34 ? 22 : this.R * 1.12;
    const S = Math.min(want, this.R * 1.12);
    if (S !== this.shadowS) {
      this.shadowS = S;
      const sc = this.sun.shadow.camera;
      sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.updateProjectionMatrix();
    }
    const snap = Math.max(0.5, (S * 2 / this.sun.shadow.mapSize.x) * 16);
    const fx = S >= this.R * 1.1 ? this.cx : Math.round(G.cam.target.x / snap) * snap, fz = S >= this.R * 1.1 ? this.cz : Math.round(G.cam.target.z / snap) * snap;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx + this.dir.x * this.R * 2.4, this.dir.y * this.R * 2.4, fz + this.dir.z * this.R * 2.4);
    // --- light colour / intensity ---
    const season = SEASONS[clock.season];
    this._tmp.setHex(season.sunTint);
    this.sun.color.copy(K.sc).lerp(this._tmp, 0.18 * wSun);
    this.sun.intensity = K.si * Math.PI * lerp(1, wc.light, 0.95) * (1 + W.flash * 2);
    this.hemi.color.copy(K.hs); this.hemi.groundColor.copy(K.hg);
    this.hemi.intensity = K.hi * Math.PI * (1 + wc.cloud * 0.28) + W.flash * 2.5;
    const sh = this.sun.shadow;
    if (sh.intensity !== undefined) sh.intensity = lerp(1, 0.18, clamp(wc.cloud * 0.9 + wc.dim * 0.4));
    // --- sky gradient (weather desaturates + darkens) ---
    const day = 1 - clock.night;
    const grayK = clamp(wc.cloud * 0.85 + wc.fog * 0.2);
    this._tmp.setRGB(0.5, 0.56, 0.64).multiplyScalar(lerp(0.12, 1, day) * (1 - wc.dim * 0.55));
    post.uBgTop.value.copy(K.top).lerp(this._tmp, grayK);
    this._tmp.setRGB(0.66, 0.72, 0.78).multiplyScalar(lerp(0.14, 1, day) * (1 - wc.dim * 0.4));
    post.uBgBot.value.copy(K.bot).lerp(this._tmp, grayK * 0.9);
    this._tmp.setHex(season.haze);
    post.uBgBot.value.lerp(this._tmp, 0.1 * day);
    post.uTint.value.copy(K.tint);
    post.uExposure.value = K.ex;
    post.uTime.value += dt;
    post.uFlash.value = W.flash * 0.85;
    post.uStars.value = clamp((clock.night - 0.55) * 2.2) * (1 - clamp(wc.cloud * 1.1));
    post.uFog.value = wc.fog * 0.8;
    post.uFogCol.value.copy(post.uBgBot.value).lerp(this._tmp.setRGB(0.78, 0.82, 0.86), 0.5).multiplyScalar(lerp(0.25, 1, day));
    const sunUp = smooth(-0.05, 0.14, eS) * (1 - wc.cloud * 0.85);
    post.uSun.value.set(0.5 - Math.cos(aS) * 0.42, 0.45 + Math.sin(aS) * 0.5, 0.035, sunUp);
    post.uSunCol.value.copy(K.sc);
    const moonUp = smooth(-0.05, 0.14, eM) * (1 - wc.cloud * 0.9);
    post.uMoon.value.set(0.5 + Math.cos(aM) * 0.4, 0.45 + Math.sin(aM) * 0.5, 0.028, moonUp * clock.night);
    this.night = clock.night * (1 - wc.dim * 0.0) + wc.dim * 0.18 * day;   // storms darken enough to switch lights on a bit
    // --- season tint + wetness ---
    const sb = clock.seasonBlend();
    applySeasonTint(sb.a, sb.b, sb.t);
    const wet = W.wet;
    M.ground.color.multiplyScalar(1 - wet * 0.12);
    M.road.color.setScalar(1 - wet * 0.3);
    M.road.roughness = 0.9 - wet * 0.6;
    M.puddle.opacity = clamp((wet - 0.12) * 1.1, 0, 0.78);
    if (this.puddles) this.puddles.visible = M.puddle.opacity > 0.02;
    // --- wind ---
    WIND.uTime.value += dt;
    WIND.uWind.value = wc.wind;
    // --- clouds (ring around the diorama) ---
    const camD = G.cam.dist;
    const cover = clamp(wc.cloud * 1.15);
    const cloudCol = clamp(1 - wc.dim * 1.1, 0.35, 1);
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], u = m.userData;
      u.a += dt * u.sp * (0.4 + wc.wind * 2.2);
      const vis = clamp(cover * 1.6 - (i / this.clouds.length) * 0.9 + 0.12, 0, 1);
      const rr = this.R * u.r + 6;
      m.position.set(this.cx + Math.cos(u.a) * rr, u.y, this.cz + Math.sin(u.a) * rr * 0.9);
      const s = u.sc * (0.5 + vis * 0.7) * (1 + wc.cloud * 0.4);
      m.scale.setScalar(Math.max(0.001, s * (vis > 0.02 ? 1 : 0)));
      m.visible = vis > 0.02;
    }
    this.cloudGroup.visible = true;
    void cloudCol; void camD;
    // --- rain ---
    const ru = this.rain.material.uniforms;
    this.rain.visible = wc.rain > 0.03;
    if (this.rain.visible) {
      ru.uTime.value += dt;
      ru.uIntensity.value = wc.rain;
      ru.uWind.value = wc.wind;
      ru.uSize.value = Math.max(26, G.cam.dist * 1.5);
      ru.uHeight.value = 20;
      ru.uCenter.value.set(G.cam.target.x, 0, G.cam.target.z);
    }
    // --- drifting petals / leaves ---
    this.leafT -= dt;
    const seas = clock.season;
    const leafy = wc.wind > 0.45 || (seas === 'spring' && wc.wind > 0.1) || (seas === 'winter' && wc.wind > 0.25);
    if (leafy && this.leafT <= 0 && !G.clock.fastForwarding) {
      this.leafT = 0.12 / Math.max(0.3, wc.wind);
      const t = G.cam.target;
      const col = seas === 'spring' ? 0xffb6cf : seas === 'winter' ? 0xd9a35a : seas === 'monsoon' ? 0x7bcf6a : 0xeed26a;
      this.leaves.spawn(t.x + (Math.random() - 0.5) * 24, 2 + Math.random() * 5, t.z + (Math.random() - 0.5) * 24, wc.wind * 3 + 0.5, -0.3, (Math.random() - 0.5) * 1.2, 4, col, 0.25, 0.1);
    }
    this.leaves.update(dt);
  }
  // scatter puddle discs over open ground (called after a world loads)
  setPuddles(points) {
    if (this.puddles) { this.G.scene.remove(this.puddles); this.puddles.traverse((o) => o.geometry && o.geometry.dispose()); }
    const g = new THREE.CircleGeometry(1, 14);
    g.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(g, M.puddle, Math.max(1, points.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    points.forEach((pt, i) => {
      const r = 0.35 + pt.r * 0.5;
      p.set(pt.x, pt.y + 0.07, pt.z); s.set(r * 1.3, 1, r); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pt.r * 6);
      m.compose(p, q, s); mesh.setMatrixAt(i, m);
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    M.puddle.polygonOffset = true; M.puddle.polygonOffsetFactor = -3; M.puddle.polygonOffsetUnits = -3;
    this.G.scene.add(mesh);
    this.puddles = mesh;
  }
}
