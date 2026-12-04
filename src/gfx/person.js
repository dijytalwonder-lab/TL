// Chibi person rig: merged vertex-coloured body parts on pivots, age forms (baby..elder), seasonal clothing, poses.
import * as THREE from 'three';
import { Batch, M, PAL } from './mat.js';
import { CLOTHES } from '../sim/season.js';
import { blobTexture } from './mat.js';

// age forms: scale = overall height, head = head size factor, arm/leg proportions
export const FORMS = {
  baby: { scale: 0.46, head: 1.28, legs: 0.5, arms: 0.55, torso: 0.8, speed: 1.1 },
  toddler: { scale: 0.6, head: 1.2, legs: 0.7, arms: 0.7, torso: 0.9, speed: 2.1 },
  child: { scale: 0.74, head: 1.14, legs: 0.85, arms: 0.85, torso: 0.95, speed: 2.7 },
  teen: { scale: 0.9, head: 1.04, legs: 1, arms: 1, torso: 1, speed: 3.3 },
  adult: { scale: 1, head: 1, legs: 1, arms: 1, torso: 1, speed: 3.5 },
  elder: { scale: 0.95, head: 1, legs: 0.92, arms: 0.95, torso: 0.95, speed: 2.5 }
};
export function formOfAge(age) {
  if (age < 3) return 'baby';
  if (age < 6) return 'toddler';
  if (age < 13) return 'child';
  if (age < 20) return 'teen';
  if (age < 60) return 'adult';
  return 'elder';
}

export const SHIRTS = {
  sky: 0x6bb7e8, rose: 0xf08aa4, mint: 0x7fd6a8, sun: 0xffc94a, lilac: 0xb99be8, coral: 0xf08a6a, navy: 0x3f5f9a, cream: 0xf3e4c4, red: 0xe5483f, teal: 0x2fb5a8
};
export const HATS = { '': 0, cap: 0xe5483f, beanie: 0x6bb7e8, crown: 0xffd23f, straw: 0xe5c27a };

const CACHE = new Map();

// build merged geometries for each part (cached by look key)
function buildParts(look) {
  const key = JSON.stringify(look);
  let p = CACHE.get(key);
  if (p) return p;
  const f = FORMS[look.form];
  const skin = look.skin, hairC = look.hair, shirt = look.shirt, pants = look.pants;
  const cl = CLOTHES[look.season] || CLOTHES.light;
  const girl = look.gender === 'f';
  const hr = 0.2 * f.head;                 // head radius
  const legH = 0.27 * f.legs, torsoH = 0.3 * f.torso, armL = 0.26 * f.arms;
  const parts = {};

  // ---- head ----
  let b = new Batch();
  b.sph(hr, skin, 0, 0, 0, { sy: 0.97, ao: 0, ws: 14, hs: 10 });
  // eyes + highlights, blush, mouth
  const ey = 0.02 * f.head, ez = hr * 0.88, ex = hr * 0.36;
  b.sph(0.034 * f.head, 0x2b2230, -ex, ey, ez * 0.96, { sx: 0.8, sy: 1.15, sz: 0.5, ao: 0, ws: 8, hs: 6 });
  b.sph(0.034 * f.head, 0x2b2230, ex, ey, ez * 0.96, { sx: 0.8, sy: 1.15, sz: 0.5, ao: 0, ws: 8, hs: 6 });
  b.sph(0.011 * f.head, 0xffffff, -ex + 0.01, ey + 0.016, ez * 1.02, { ao: 0, ws: 5, hs: 4 });
  b.sph(0.011 * f.head, 0xffffff, ex + 0.01, ey + 0.016, ez * 1.02, { ao: 0, ws: 5, hs: 4 });
  b.sph(0.03 * f.head, 0xff9fa8, -ex * 1.55, -0.04 * f.head, ez * 0.9, { sx: 1, sy: 0.6, sz: 0.3, ao: 0, ws: 6, hs: 4 });
  b.sph(0.03 * f.head, 0xff9fa8, ex * 1.55, -0.04 * f.head, ez * 0.9, { sx: 1, sy: 0.6, sz: 0.3, ao: 0, ws: 6, hs: 4 });
  b.sph(0.03 * f.head, 0xb2403f, 0, -0.065 * f.head, ez * 0.97, { sx: 1.3, sy: 0.5, sz: 0.35, ao: 0, ws: 6, hs: 4 });
  b.sph(0.045 * f.head, skin, -hr * 0.97, -0.01, 0, { sx: 0.5, sy: 1, sz: 0.9, ao: 0, ws: 6, hs: 4 });   // ears
  b.sph(0.045 * f.head, skin, hr * 0.97, -0.01, 0, { sx: 0.5, sy: 1, sz: 0.9, ao: 0, ws: 6, hs: 4 });
  // hair
  if (look.form === 'baby') {
    b.sph(0.045, hairC, 0, hr * 0.95, hr * 0.15, { ao: 0, ws: 6, hs: 4, sy: 1.4 });
  } else if (look.form === 'elder') {
    b.sph(hr * 1.04, 0xe4e4ea, 0, hr * 0.08, -hr * 0.1, { sy: 0.88, sz: 1.0, ao: 0, ws: 12, hs: 8 });
    b.sph(hr * 0.5, 0xe4e4ea, -hr * 0.85, -hr * 0.1, -hr * 0.1, { ao: 0, ws: 7, hs: 5 });
    b.sph(hr * 0.5, 0xe4e4ea, hr * 0.85, -hr * 0.1, -hr * 0.1, { ao: 0, ws: 7, hs: 5 });
    b.sph(hr * 0.5, skin, 0, hr * 0.45, hr * 0.7, { sx: 1.5, sy: 0.7, sz: 0.6, ao: 0, ws: 7, hs: 5 });   // forehead patch (receding hairline)
    b.sph(0.05, 0xf0f0f4, 0, -0.1 * f.head, hr * 0.8, { sx: 2, sy: 0.7, sz: 0.5, ao: 0, ws: 6, hs: 4 }); // moustache
  } else {
    b.sph(hr * 1.07, hairC, 0, hr * 0.12, -hr * 0.1, { sy: 0.9, ao: 0, ws: 12, hs: 8 });
    // fringe
    b.sph(hr * 0.62, hairC, 0, hr * 0.5, hr * 0.62, { sx: 1.4, sy: 0.55, sz: 0.55, ao: 0, ws: 8, hs: 6 });
    if (girl) {
      b.sph(hr * 0.5, hairC, -hr * 1.0, -hr * 0.45, -hr * 0.1, { sy: 1.5, ao: 0, ws: 7, hs: 5 });
      b.sph(hr * 0.5, hairC, hr * 1.0, -hr * 0.45, -hr * 0.1, { sy: 1.5, ao: 0, ws: 7, hs: 5 });
      b.sph(hr * 0.38, hairC, 0, hr * 1.0, -hr * 0.2, { ao: 0, ws: 8, hs: 6 });   // bun
      b.sph(0.03, 0xff6b9a, 0.0, hr * 0.98, hr * 0.15, { ao: 0, ws: 5, hs: 4 });
    } else if (look.form === 'teen' || look.form === 'adult') {
      b.sph(hr * 0.4, hairC, 0, hr * 0.8, hr * 0.15, { sx: 1.2, sy: 0.6, ao: 0, ws: 7, hs: 5 });
    }
  }
  if (look.form === 'elder' || look.glasses) {
    b.torus(0.04 * f.head, 0.006, 0x3a3a46, -ex, ey, ez * 1.02, { ao: 0 });
    b.torus(0.04 * f.head, 0.006, 0x3a3a46, ex, ey, ez * 1.02, { ao: 0 });
    b.box(0.03, 0.006, 0.006, 0x3a3a46, 0, ey + 0.01, ez * 1.03, 0, { ao: 0 });
  }
  // seasonal / chosen headwear
  if (look.hat === 'cap') { b.sph(hr * 1.1, HATS.cap, 0, hr * 0.28, 0, { sy: 0.62, ao: 0, ws: 10, hs: 6 }); b.box(0.16, 0.012, 0.12, HATS.cap, 0, hr * 0.38, hr * 0.95, 0, { ao: 0 }); }
  else if (look.hat === 'beanie' || cl.beanie && !look.hat && look.form !== 'baby') { b.sph(hr * 1.1, HATS.beanie, 0, hr * 0.32, -0.005, { sy: 0.66, ao: 0, ws: 10, hs: 6 }); b.sph(0.04, 0xffffff, 0, hr * 1.02, 0, { ao: 0, ws: 6, hs: 4 }); }
  else if (look.hat === 'crown') { b.cyl(hr * 0.55, hr * 0.65, 0.07, HATS.crown, 0, hr * 0.78, 0, { seg: 6, ao: 0 }); }
  else if (look.hat === 'straw' || cl.sunhat && !look.hat && look.form !== 'baby') { b.cyl(hr * 1.45, hr * 1.45, 0.012, HATS.straw, 0, hr * 0.62, 0, { seg: 14, ao: 0 }); b.cyl(hr * 0.75, hr * 0.8, 0.08, HATS.straw, 0, hr * 0.62, 0, { seg: 12, ao: 0 }); }
  else if (look.hat === 'hard') { b.sph(hr * 1.1, 0xffd23f, 0, hr * 0.32, 0, { sy: 0.62, ao: 0, ws: 10, hs: 6 }); b.box(0.2, 0.014, 0.12, 0xffd23f, 0, hr * 0.38, hr * 0.7, 0, { ao: 0 }); }
  parts.head = b;

  // ---- torso ----
  b = new Batch();
  const tw = 0.27 * (look.form === 'baby' ? 1.05 : 1);
  const coat = cl.jacket && look.form !== 'baby';
  const topCol = coat ? (look.jacket ?? 0xd9703a) : shirt;
  b.rbox(tw, torsoH, 0.19, topCol, 0, 0, 0, 0, { r: 0.06, ao: 0.18, gy: 0, fall: 0.25 });
  if (coat) { b.box(0.03, torsoH * 0.95, 0.02, 0x8a4a22, 0, 0.01, 0.1, 0, { ao: 0 }); b.rbox(tw * 1.03, 0.05, 0.2, 0xb55d2c, 0, 0, 0, 0, { r: 0.02, ao: 0 }); }
  if (cl.scarf && look.form !== 'baby') { b.torus(0.085, 0.032, 0xe5483f, 0, torsoH, 0, { rx: Math.PI / 2, ao: 0 }); b.box(0.06, 0.15, 0.03, 0xe5483f, 0.05, torsoH - 0.14, 0.1, 0, { ao: 0 }); }
  if (look.apron) b.rbox(tw * 0.8, torsoH * 0.9, 0.04, 0xffffff, 0, 0, 0.1, 0, { r: 0.02, ao: 0 });
  if (look.form === 'baby') { b.sph(0.05, 0xffffff, 0, 0.1, 0.1, { sy: 0.6, sz: 0.4, ao: 0 }); }
  // rain: raincoat hood hint
  if (look.season === 'rain' && look.form !== 'baby') b.rbox(tw * 1.05, torsoH, 0.2, 0xffd23f, 0, 0, 0, 0, { r: 0.06, ao: 0.1 });
  parts.torso = b;

  // ---- legs (one geometry, mirrored by placement) ----
  b = new Batch();
  const short = cl.shorts && look.form !== 'baby';
  const pc = look.form === 'baby' ? shirt : pants;
  b.cap(0.055, legH * 0.62, short ? skin : pc, 0, -legH, 0, { ao: 0 });
  b.cap(0.055, legH * 0.45, short ? skin : pc, 0, -legH * 0.95, 0, { ao: 0 });
  if (short) b.cap(0.06, legH * 0.28, pc, 0, -legH * 0.45, 0, { ao: 0 });
  b.sph(0.065, look.shoes ?? 0x4a3a30, 0, -legH, 0.035, { sy: 0.7, sz: 1.3, ao: 0, ws: 8, hs: 6 });
  parts.leg = b;

  // ---- arms ----
  b = new Batch();
  const sleeve = cl.sleeve ? (coat ? topCol : shirt) : skin;
  b.cap(0.043, armL * 0.62, sleeve, 0, -armL, 0, { ao: 0 });
  b.cap(0.045, armL * 0.3, cl.sleeve ? sleeve : skin, 0, -armL * 0.55, 0, { ao: 0 });
  b.sph(0.05, skin, 0, -armL - 0.01, 0, { ao: 0, ws: 7, hs: 5 });
  parts.arm = b;

  p = { parts, f, legH, torsoH, armL, hr };
  CACHE.set(key, p);
  return p;
}

const _bm = new THREE.MeshBasicMaterial({ map: null, transparent: true, depthWrite: false });
let shadowMat = null;

export class Person {
  constructor(look) {
    this.look = Object.assign({ form: 'adult', gender: 'm', skin: PAL.skin[1], hair: PAL.hair[0], shirt: SHIRTS.sky, pants: 0x3f4a6a, season: 'light', hat: '' }, look);
    this.group = new THREE.Group();
    this.root = new THREE.Group();     // animated body root (crawl / sleep tilt)
    this.group.add(this.root);
    this.phase = Math.random() * 6.28;
    this.pose = 'idle';
    this.t = 0;
    this.speed = 0;
    this.attach = {};                  // umbrella, cane, bag, ...
    this.build();
  }
  build() {
    const old = this.root.children.slice();
    old.forEach((c) => { this.root.remove(c); });
    const P = buildParts(this.look);
    this.form = P.f;
    const mk = (batchKey) => {
      // each Person needs its own mesh sharing the cached geometry
      const b = P.parts[batchKey];
      if (!b._geo) b._geo = b.geometry();
      const m = new THREE.Mesh(b._geo, M.vc);
      m.castShadow = true; m.receiveShadow = false;
      return m;
    };
    const legH = P.legH, torsoH = P.torsoH;
    this.hips = new THREE.Group(); this.hips.position.y = legH; this.root.add(this.hips);
    this.torso = new THREE.Group(); this.hips.add(this.torso); this.torso.add(mk('torso'));
    this.headG = new THREE.Group(); this.headG.position.y = torsoH + P.hr * 0.92; this.torso.add(this.headG); this.headG.add(mk('head'));
    const shoulderX = 0.165 * (this.look.form === 'baby' ? 1.05 : 1);
    this.armL = new THREE.Group(); this.armL.position.set(-shoulderX, torsoH - 0.03, 0); this.torso.add(this.armL); this.armL.add(mk('arm'));
    this.armR = new THREE.Group(); this.armR.position.set(shoulderX, torsoH - 0.03, 0); this.torso.add(this.armR); this.armR.add(mk('arm'));
    this.legL = new THREE.Group(); this.legL.position.set(-0.075, 0, 0); this.hips.add(this.legL); this.legL.add(mk('leg'));
    this.legR = new THREE.Group(); this.legR.position.set(0.075, 0, 0); this.hips.add(this.legR); this.legR.add(mk('leg'));
    // soft blob shadow (contact AO) under the feet
    if (!this.blob) {
      if (!shadowMat) shadowMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
      this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat);
      this.blob.position.y = 0.03; this.blob.renderOrder = 1;
      this.group.add(this.blob);
    }
    this.blob.scale.setScalar(0.62 * this.form.scale + 0.2);
    this.baseY = legH;
    this.group.scale.setScalar(this.form.scale);
    // accessories
    this.cane = null;
    if (this.look.form === 'elder') {
      const cb = new Batch();
      cb.cyl(0.015, 0.015, 0.52, 0x8a6038, 0, 0, 0, { seg: 5, ao: 0 });
      cb.torus(0.04, 0.012, 0x8a6038, 0.035, 0.52, 0, { ao: 0 });
      this.cane = cb.mesh(M.vc, { receive: false });
      this.cane.position.set(0, -P.armL - 0.02, 0.05);
      this.armR.add(this.cane);
    }
    this._makeUmbrella(P);
    this.setUmbrella(false);
  }
  _makeUmbrella(P) {
    if (this.umb) { this.umb.parent && this.umb.parent.remove(this.umb); }
    // the hand grips the pole in front of the chest; the pole leans back so the striped canopy sits right over the head whatever the arm is doing
    const rx = -0.95, rz = -0.18;
    this.umbArm = [rx, rz];
    this.armR.rotation.set(rx, 0, rz); this.armR.updateMatrix();
    const hand = new THREE.Vector3(0, -(P.armL + 0.01), 0).applyMatrix4(this.armR.matrix);   // grip point in torso space
    const R = 0.5, Hc = 0.26, rimY = P.torsoH + P.hr * 1.5;                                  // canopy radius / height; the rim hangs just above the eyes
    const centre = new THREE.Vector3(0.03, rimY, 0.04);
    const axis = centre.clone().sub(hand), L = axis.length(); axis.normalize();
    const c1 = [0xe5483f, 0x3e7bd6, 0xffd23f, 0x4caf62, 0xb36bff, 0xff7aa8][(Math.random() * 6) | 0];
    const ub = new Batch();
    ub.cyl(0.014, 0.014, L + 0.05, 0x5c5c68, 0, 0, 0, { seg: 6, ao: 0 });                    // pole
    ub.sph(0.03, 0x8a6038, 0, 0, 0, { ws: 6, hs: 4, ao: 0 });                                // wooden knob in the hand
    ub.add(new THREE.SphereGeometry(R, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), c1, 0, L, 0, 0, { sy: Hc / R, ao: 0 });   // canopy
    for (let k = 0; k < 8; k += 2) ub.add(new THREE.SphereGeometry(R * 1.012, 4, 8, k * Math.PI / 4, Math.PI / 4, 0, Math.PI / 2), 0xffffff, 0, L, 0, 0, { sy: Hc / R, ao: 0 });   // white panels
    ub.sph(0.03, 0x5c5c68, 0, L + Hc, 0, { ws: 6, hs: 4, ao: 0 });                         // tip
    this.umb = ub.mesh(M.paper, { receive: false });
    this.umb.position.copy(hand);
    this.umb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    this.torso.add(this.umb);
  }
  setUmbrella(on) { this.umbOn = on; this.umb.visible = on; if (this.cane) this.cane.visible = !on; }
  // change look (season, outfit, form ...) -> rebuild only if something changed
  setLook(patch) {
    let changed = false;
    for (const k in patch) if (this.look[k] !== patch[k]) { this.look[k] = patch[k]; changed = true; }
    if (changed) { const u = this.umbOn; this.build(); this.setUmbrella(u); }
  }
  setPose(p) { this.pose = p; }
  // advance animation. speed = ground speed (units/s); poses: idle walk crawl sit sleep work eat wave cheer carry
  update(dt, speed = 0) {
    this.t += dt;
    const pose = this.pose, f = this.form;
    const walking = speed > 0.15 && (pose === 'idle' || pose === 'walk');
    const sw = walking ? Math.min(1, speed / (f.speed * 0.8)) : 0;
    this.phase += dt * (walking ? 4 + speed * 2.2 : 1.5);
    const ph = this.phase, s = Math.sin(ph);
    const bob = Math.abs(Math.sin(ph)) * 0.035 * sw;
    const r = this.root;
    r.rotation.set(0, 0, 0); r.position.set(0, 0, 0);
    this.hips.position.y = this.baseY + bob;
    this.torso.rotation.set(0, 0, 0); this.headG.rotation.set(0, 0, 0);
    this.legL.rotation.set(0, 0, 0); this.legR.rotation.set(0, 0, 0); this.armL.rotation.set(0, 0, 0); this.armR.rotation.set(0, 0, 0);
    this.legL.scale.set(1, 1, 1); this.legR.scale.set(1, 1, 1); this.armL.scale.set(1, 1, 1); this.armR.scale.set(1, 1, 1);
    if (this.cane) this.cane.visible = !this.umbOn && pose !== 'ride' && pose !== 'drive';   // both hands are busy on a bike / wheel / umbrella   // (the bike rider's limbs stretch to the pedals / grips)
    const stoop = this.look.form === 'elder' ? 0.16 : 0;
    this.torso.rotation.x = stoop;
    if (pose === 'crawl') {
      const moving = speed > 0.1;
      this.torso.rotation.x = 1.28; this.hips.position.y = this.baseY * 0.55 + 0.02;
      this.headG.rotation.x = -0.9;
      const k = moving ? Math.sin(ph * 0.9) * 0.55 : 0;
      this.armL.rotation.x = -1.4 + k; this.armR.rotation.x = -1.4 - k;
      this.legL.rotation.x = -0.9 - k; this.legR.rotation.x = -0.9 + k;
    } else if (pose === 'sit') {
      this.hips.position.y = this.baseY * 0.62;
      this.legL.rotation.x = -1.45; this.legR.rotation.x = -1.45;
      this.armL.rotation.x = -0.5; this.armR.rotation.x = -0.5;
      this.headG.rotation.y = Math.sin(this.t * 0.7) * 0.2;
    } else if (pose === 'sleep') {
      r.rotation.x = -Math.PI / 2; r.position.y = 0.16; r.position.z = 0.0;
      this.torso.rotation.x = 0; this.hips.position.y = 0.1;
      this.armL.rotation.z = 0.15; this.armR.rotation.z = -0.15;
      this.torso.scale.y = 1 + Math.sin(this.t * 2) * 0.02;
    } else if (pose === 'work') {
      const a = Math.sin(this.t * 9);
      this.armR.rotation.x = -1.6 + a * 0.9; this.armL.rotation.x = -0.4;
      this.torso.rotation.x = 0.15 + stoop; this.legL.rotation.x = 0.1; this.legR.rotation.x = -0.1;
    } else if (pose === 'eat') {
      const a = Math.sin(this.t * 6);
      this.armR.rotation.x = -2.0 + a * 0.18; this.armL.rotation.x = -0.3;
      this.headG.rotation.x = 0.1 + Math.max(0, a) * 0.14;
    } else if (pose === 'wave') {
      this.armR.rotation.z = -2.5 + Math.sin(this.t * 10) * 0.35;
      this.armL.rotation.x = Math.sin(ph) * 0.1;
    } else if (pose === 'cheer') {
      const j = Math.abs(Math.sin(this.t * 7));
      this.hips.position.y = this.baseY + j * 0.12;
      this.armL.rotation.z = 2.5 + j * 0.3; this.armR.rotation.z = -2.5 - j * 0.3;
      this.legL.rotation.x = j * 0.3; this.legR.rotation.x = -j * 0.3;
    } else if (pose === 'ride') {
      this.legL.rotation.x = -0.9 + Math.sin(this.t * 8 * Math.min(1, speed / 3)) * 0.5 * Math.min(1, speed);
      this.legR.rotation.x = -0.9 - Math.sin(this.t * 8 * Math.min(1, speed / 3)) * 0.5 * Math.min(1, speed);
      this.armL.rotation.x = -1.0; this.armR.rotation.x = -1.0;
      this.torso.rotation.x = 0.25;
    } else if (pose === 'drive') {
      this.hips.position.y = this.baseY * 0.62;
      this.legL.rotation.x = -1.45; this.legR.rotation.x = -1.45;
      this.armL.rotation.x = -1.2; this.armR.rotation.x = -1.2;
    } else if (pose === 'talk') {
      this.armR.rotation.x = -0.6 + Math.sin(this.t * 5) * 0.4;
      this.headG.rotation.x = Math.sin(this.t * 4) * 0.06;
    } else if (pose === 'umbrella') {
      this.armR.rotation.x = -0.9;
    } else if (pose === 'wash') {
      // standing under the shower, both hands scrubbing the hair, head tipped back into the water
      const a = Math.sin(this.t * 8);
      this.armL.rotation.x = -2.7 + a * 0.35; this.armR.rotation.x = -2.7 - a * 0.35;
      this.armL.rotation.z = 0.3; this.armR.rotation.z = -0.3;
      this.headG.rotation.x = -0.16; this.torso.rotation.z = Math.sin(this.t * 4) * 0.03;
    } else {
      // idle / walk
      this.legL.rotation.x = s * 0.75 * sw; this.legR.rotation.x = -s * 0.75 * sw;
      this.armL.rotation.x = -s * 0.6 * sw; this.armR.rotation.x = s * 0.6 * sw;
      if (!walking) { this.torso.rotation.z = Math.sin(this.t * 1.6) * 0.012; this.headG.rotation.y = Math.sin(this.t * 0.6 + this.phase) * 0.12; }
      if (this.umbOn) this.armR.rotation.x = -0.7;
    }
    if (this.umbOn && pose !== 'sleep' && pose !== 'cheer' && pose !== 'wave') this.armR.rotation.set(this.umbArm[0], 0, this.umbArm[1]);   // holding the umbrella: the arm does not swing
  }
  face(angle) { this.group.rotation.y = angle; }
  dispose() { this.group.parent && this.group.parent.remove(this.group); }
}

export function lookFor(opts) {
  return {
    form: opts.form || formOfAge(opts.age ?? 30), gender: opts.gender || 'm',
    skin: PAL.skin[opts.skin ?? 1], hair: opts.hair ?? PAL.hair[0], shirt: SHIRTS[opts.shirt] ?? opts.shirtColor ?? SHIRTS.sky,
    pants: opts.pants ?? 0x3f4a6a, season: opts.season || 'light', hat: opts.hat || '', jacket: opts.jacket, apron: opts.apron, glasses: opts.glasses, shoes: opts.shoes
  };
}
void _bm;
