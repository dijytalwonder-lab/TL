// The controllable person: joystick + tap-to-walk (A*), age-based leash, bike / car riding, snap poses for activities.
import * as THREE from 'three';
import { Person, FORMS, lookFor, formOfAge } from '../gfx/person.js';
import { makeBike, makeCar } from '../gfx/vehicles.js';
import { PAL } from '../gfx/mat.js';
import { SEASONS, CLOTHES } from '../sim/season.js';
import { FY } from '../gfx/buildings.js';
import { dampAngle, damp, clamp, angDiff } from '../core/util.js';

export class Player {
  constructor(G) {
    this.G = G;
    this.root = new THREE.Group();
    G.scene.add(this.root);
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0;
    this.insideId = 0;
    this.mode = 'walk';          // walk | ride | bus | busy
    this.frozen = false;
    this.rideKind = null; this.rideMesh = null;
    this.path = null; this.arrive = null; this.stall = 0;
    this.speedNow = 0;
    this.visible = true;
    this.leashT = 0;
    this.person = null;
    this.wasMoving = false;
    this.snapped = false;
  }
  look() {
    const D = this.G.save, clothes = SEASONS[this.G.clock.season].clothes;
    return lookFor({
      age: this.G.life.age, gender: D.gender, skin: D.skin, hair: PAL.hair[D.gender === 'f' ? 1 : 0], shirt: D.outfit.shirt, season: clothes, hat: D.outfit.hat,
      pants: D.gender === 'f' ? 0x6a5a9a : 0x3f4a6a, shoes: 0x4a3a30
    });
  }
  init() {
    if (this.person) { this.root.remove(this.person.group); }
    this.person = new Person(this.look());
    this.root.add(this.person.group);
  }
  refreshLook() {
    if (!this.person) return this.init();
    this.person.setLook(this.look());
  }
  get form() { return formOfAge(this.G.life.age); }
  get speedBase() {
    const f = FORMS[this.form].speed;
    const life = this.G.life;
    let s = f;
    if (life.needs.energy < 12) s *= 0.78;
    if (life.needs.hunger < 8) s *= 0.9;
    s *= this.G.weather.walkSlow;
    if (this.rideKind === 'bike') s *= 1.75;
    if (this.rideKind === 'car') s *= 3.4;
    return s;
  }
  teleport(x, z, yaw) {
    this.x = x; this.z = z; if (yaw !== undefined) this.yaw = yaw;
    this.path = null; this.arrive = null;
    const w = this.G.world;
    if (w && w.grid) this.insideId = w.grid.insideOf(x, z);   // so "inside a building" is never stale after a teleport (bus stop, arrival ...)
    this.root.position.set(x, this.y, z);
    this.root.rotation.y = this.yaw;
  }
  setRide(kind) {
    if (this.rideKind === kind) return;
    if (this.rideMesh) { this.root.remove(this.rideMesh); this.rideMesh = null; }
    this.rideKind = kind;
    if (kind) {
      this.rideMesh = kind === 'bike' ? makeBike() : makeCar(0xff6b6b);
      this.root.add(this.rideMesh);
      this.rideMesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      const seat = this.rideMesh.userData.seat;
      if (kind === 'bike') {   // a bike sized to the rider: the hips sit on the saddle
        const sc = FORMS[this.form].scale; this.rideMesh.scale.setScalar(sc);
        this.person.group.position.set(seat.x * sc, sc * (seat.y + 0.02 - this.person.baseY), seat.z * sc);
      } else this.person.group.position.set(seat.x, seat.y - (FORMS[this.form].scale * 0.27 * (kind === 'car' ? 1.2 : 1)), seat.z);
      this.person.setPose(kind === 'bike' ? 'ride' : 'drive');
      this.mode = 'ride'; this.carV = 0;
    } else {
      this.person.group.position.set(0, 0, 0);
      this.person.setPose('idle');
      this.mode = 'walk';
    }
    this.G.events.emit('ride', kind);
  }
  // ---- walking ----
  walkTo(x, z, cb) {
    const w = this.G.world;
    const p = w.grid.findPath(this.x, this.z, x, z, { r: 0.25, roadOnly: this.rideKind === 'car' });
    if (!p) { this.G.ui.toast("Can't get there from here", '🚧'); return false; }
    this.path = p; this.arrive = cb || null; this.stall = 0; this.goal = { x, z }; this.repathed = false;
    return true;
  }
  stop() { this.path = null; this.arrive = null; }
  inRange(x, z) {
    const A = this.G.life.abilities;
    if (A.range === 'all') return true;
    const w = this.G.world, hb = w.homeBuilding && w.homeBuilding();
    if (!hb || w.def.id !== 'home') return true;
    if (A.range === 'house') return w.grid.insideOf(x, z) === hb.id;
    return Math.hypot(x - hb.cx, z - hb.cz) < Math.max(hb.fw, hb.fd) / 2 + 6.5;
  }
  // on the bike: wheels and cranks turn with the speed, the feet follow the pedals, the hands hold the grips (each limb points at its target and stretches a little)
  poseBike(dt) {
    const bk = this.rideMesh, U = bk.userData, p = this.person, f = p.form, sc = bk.scale.x, down = (this._down = this._down || new THREE.Vector3(0, -1, 0)), dir = (this._dir = this._dir || new THREE.Vector3());
    const turn = this.speedNow * dt / (0.17 * sc);
    for (const s of U.spin) s.rotation.x += turn;
    this.crank = (this.crank || 0) + turn * 0.45;
    U.crank.rotation.x = this.crank;
    const gp = p.group.position, L = p.baseY, torsoH = 0.3 * f.torso, armL = 0.26 * f.arms, lean = 0.42, c = Math.cos(lean), sn = Math.sin(lean);
    const hipY = gp.y + L * sc, hipZ = gp.z, cr = U.crankR * sc, bbY = U.bb.y * sc, bbZ = U.bb.z * sc;
    for (const [leg, s] of [[p.legR, 1], [p.legL, -1]]) {       // right pedal starts straight up, the left one is opposite
      const py = bbY + s * cr * Math.cos(this.crank), pz = bbZ + s * cr * Math.sin(this.crank);
      const dy = (hipY - py) / sc, dz = (pz - hipZ) / sc;
      leg.rotation.set(-Math.atan2(dz, dy), 0, 0);
      leg.scale.y = Math.min(1.3, Math.max(0.7, Math.hypot(dy, dz) / L));
    }
    p.torso.rotation.x = lean;
    const shY = L + (torsoH - 0.03) * c, shZ = (torsoH - 0.03) * sn;
    for (const [arm, s] of [[p.armR, 1], [p.armL, -1]]) {
      const g = U.grips[s > 0 ? 1 : 0];
      const dy = (g[1] * sc - gp.y) / sc - shY, dz = (g[2] * sc - gp.z) / sc - shZ;
      dir.set(0, dy * c + dz * sn, -dy * sn + dz * c);           // into the leaning torso's frame
      const len = dir.length();
      arm.quaternion.setFromUnitVectors(down, dir.normalize());
      arm.scale.y = Math.min(1.3, Math.max(0.75, len / (armL + 0.01)));
    }
  }
  // put the person at an exact spot with a pose (bed, chair ...). null releases.
  snap(x, z, o) {
    if (!o) { this.snapped = false; this.snapSpeed = 0; this.person.setPose(this.rideKind ? 'ride' : 'idle'); this.person.group.position.set(0, 0, 0); this.person.group.rotation.set(0, 0, 0); return; }
    this.snapped = true;
    this.snapSpeed = o.speed || 0;     // a scripted walk (into the shower): the legs swing at this ground speed
    this.x = x; this.z = z; this.yaw = o.face ?? this.yaw;
    this.snapY = o.y ?? 0;
    this.person.setPose(o.pose || 'idle');
    this.path = null;
  }
  // a car STEERS: it turns toward where the stick points (slowly when crawling, quicker when rolling), drives along its heading with some inertia,
  // slows for sharp turns, reverses when the stick is pulled behind it, brakes for people and traffic ahead, and has a car-sized footprint.
  driveCar(dt, dx, dz, mag, grid, w) {
    const max = this.speedBase;
    let want = 0, steer = 0;
    if (mag > 0.05) {
      const da = angDiff(this.yaw, Math.atan2(dx, dz)), back = Math.abs(da) > 2.4;
      steer = back ? 0 : da;
      want = (back ? -0.4 : Math.max(0, Math.cos(da))) * max * (0.4 + 0.6 * mag);
    }
    if (want > 0.1 && this.somethingAhead(w)) want = 0;
    this.carV = (this.carV || 0) + (want - (this.carV || 0)) * Math.min(1, dt * (want === 0 ? 5 : 2.2));
    const rate = 2.8 * Math.min(1, 0.3 + Math.abs(this.carV) / (max * 0.5));
    this.yaw += Math.max(-rate * dt, Math.min(rate * dt, steer));
    const [nx, nz] = grid.move(this.x, this.z, Math.sin(this.yaw) * this.carV * dt, Math.cos(this.yaw) * this.carV * dt, 0.24, true);   // roads are one tile (1.0) wide: any bigger radius cannot fit
    const moved = Math.hypot(nx - this.x, nz - this.z) / Math.max(dt, 1e-4);
    if (moved < Math.abs(this.carV) * 0.3) this.carV *= 0.5;       // bumped into something: lose speed
    this.x = nx; this.z = nz;
    if (this.path) { if (mag > 0.01 && moved < 0.6) { this.stall += dt; if (this.stall > 1.5) { this.path = null; this.arrive = null; this.stall = 0; } } else this.stall = 0; }
    return moved;
  }
  somethingAhead(w) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const hit = (px, pz, half) => { const dx = px - this.x, dz = pz - this.z, f = dx * fx + dz * fz, l = dx * rx + dz * rz; return f > 0.3 && f < 2.1 && Math.abs(l) < half; };
    if (w.npcs) for (const n of w.npcs.list) if (!n.hidden && hit(n.x, n.z, 0.75)) return true;
    const b = w.bus;
    if (b) { if (b.bus.running && !b.rider && hit(b.bus.x, b.bus.z, 0.95)) return true; for (const c of b.cars) if (c.g.visible && hit(c.g.position.x, c.g.position.z, 0.85)) return true; }
    return false;
  }
  // nobody walks through anybody: people and the player are pushed apart to arm's length. Free people step aside (and walk back to their post later); seated or carrying people do not move.
  separateFromPeople(grid, w) {
    const list = w.npcs && w.npcs.list;
    if (!list || this.mode === 'bus') return;
    // on a scripted walk or standing under the shower she is not pushed around herself (she is placed), but nobody stands in her way: free people are moved aside
    const scripted = this.snapped && (this.snapSpeed > 0.05 || this.person.pose === 'wash');
    if (this.snapped && !scripted) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const circles = this.rideKind === 'car' ? [[0.55, 0.9], [-0.55, 0.9]] : this.rideKind === 'bike' ? [[0, 0.62]] : [[0, 0.5]];   // [offset along the heading, distance to keep from a person's centre]
    for (const n of list) {
      if (n.hidden) continue;
      for (const [off, keep] of circles) {
        const cx = this.x + fx * off, cz = this.z + fz * off, dx = cx - n.x, dz = cz - n.z, d = Math.hypot(dx, dz);
        if (d >= keep) continue;
        const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, ov = keep - d, fixed = n.pose === 'sit' || n.carer;
        if (!fixed) { const k = scripted ? 1.2 : 0.5; const [qx, qz] = grid.move(n.x, n.z, -nx * ov * k, -nz * ov * k, 0.2); n.x = qx; n.z = qz; n.bumped = scripted ? 4 : 1.2; }
        if (scripted) continue;
        const [px, pz] = grid.move(this.x, this.z, nx * ov * (fixed ? 1 : 0.5), nz * ov * (fixed ? 1 : 0.5), 0.24);
        this.x = px; this.z = pz;
      }
    }
  }
  update(dt) {
    const G = this.G, w = G.world, grid = w.grid, p = this.person;
    if (!p) return;
    if (this.mode === 'bus') { this.speedNow = 0; p.update(dt, 0); return; }
    let dx = 0, dz = 0, mag = 0;
    const frozen = this.frozen || this.snapped || this.mode === 'busy';
    const mv = G.input.vector();
    if (!frozen) {
      if (mv.mag > 0.04) {
        this.path = null; this.arrive = null;
        const f = G.cam.forward(), r = G.cam.right();
        dx = r.x * mv.x + f.x * mv.y; dz = r.z * mv.x + f.z * mv.y; mag = Math.min(1, mv.mag);
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      } else if (this.path && this.path.length) {
        const t = this.path[0];
        const ex = t.x - this.x, ez = t.z - this.z, d = Math.hypot(ex, ez);
        const last = this.path.length === 1;
        if (d < (this.rideKind === 'car' ? 0.8 : last ? 0.12 : 0.28)) {
          this.path.shift();
          if (!this.path.length) { this.path = null; const cb = this.arrive; this.arrive = null; if (cb) cb(); }
        } else { dx = ex / d; dz = ez / d; mag = last ? clamp(d * 3, 0.3, 1) : 1; }
      }
    }
    let moved = 0;
    if (this.rideKind === 'car' && !frozen) moved = this.driveCar(dt, dx, dz, mag, grid, w);
    else if (mag > 0.01) {
      const sp = this.speedBase * (0.4 + 0.6 * mag);
      const [nx, nz] = grid.move(this.x, this.z, dx * sp * dt, dz * sp * dt, 0.24, this.rideKind === 'car');
      if (this.inRange(nx, nz)) {
        moved = Math.hypot(nx - this.x, nz - this.z) / dt;
        this.x = nx; this.z = nz;
      } else if (G.clock.hour !== undefined) {
        this.leashT -= dt;
        if (this.leashT <= 0) { this.leashT = 4; G.ui.toast(G.life.abilities.range === 'house' ? 'You are still a baby: stay in the house!' : "You're too little to go that far!", '🍼'); }
        this.path = null;
      }
      // stalled against an obstacle while following a path
      if (this.path && moved < sp * 0.25) { this.stall += dt; if (this.stall > 0.7 && !this.repathed && this.goal) { const np = grid.findPath(this.x, this.z, this.goal.x, this.goal.z, { r: 0.25, roadOnly: this.rideKind === 'car' }); this.repathed = true; this.stall = 0; if (np && np.length) this.path = np; } else if (this.stall > 1.2) { this.path = null; this.arrive = null; this.stall = 0; } } else this.stall = 0;
      if (dx !== 0 || dz !== 0) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 14, dt);
    }
    this.separateFromPeople(grid, w);
    // wedged inside something solid (a building put down on her, a tree that grew, a teleport that landed in a bush): no direction is free so she could never walk out.
    // After a moment she is lifted to the nearest free floor (anything she can reach by walking is free for her radius, so this never fires in normal play).
    if (!this.snapped && !this.frozen && this.mode === 'walk' && this.mode !== 'bus') {
      if (!grid.circleFree(this.x, this.z, 0.2)) {
        this.wedge = (this.wedge || 0) + dt;
        if (this.wedge > 0.4) { const f = grid.nearestFree(this.x, this.z, 4, 0.25); if (f) { this.x = f[0]; this.z = f[1]; } this.wedge = 0; }
      } else this.wedge = 0;
    }
    if (this.snapped) moved = this.snapSpeed || 0;
    // standing up from a seat: the body slides from the seat to the spot in front of it (the root is already there) with a little walking step
    const so = this.stepOff;
    if (so) {
      so.t += dt; const k = Math.min(1, so.t / so.dur), e = k * k * (3 - 2 * k), wx = so.ox * (1 - e), wz = so.oz * (1 - e), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      if (this.snapped || this.mode === 'busy' || this.rideKind) { this.stepOff = null; p.group.position.set(0, 0, 0); }
      else { p.group.position.set(wx * cy - wz * sy, 0, wx * sy + wz * cy); moved = Math.max(moved, 1.8 * (1 - k) + 0.3); if (k >= 1) { this.stepOff = null; p.group.position.set(0, 0, 0); } }
    }
    this.speedNow = damp(this.speedNow, moved, 12, dt);
    // building transitions
    const id = this.snapped ? this.insideId : grid.insideOf(this.x, this.z);
    if (id !== this.insideId) {
      const old = this.insideId;
      this.insideId = id;
      if (id && this.rideKind) this.setRide(null);
      G.events.emit('inside', { id, old });
    }
    // height
    const ty = this.snapped ? this.snapY : (this.insideId ? FY : w.groundY(this.x, this.z));
    this.y = damp(this.y, ty, 14, dt);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
    // pose + animation
    if (!this.snapped && this.mode !== 'busy') {
      if (this.rideKind) p.setPose(this.rideKind === 'bike' ? 'ride' : 'drive');
      else if (this.form === 'baby') p.setPose('crawl');
      else p.setPose('idle');
    }
    p.update(dt, this.speedNow);
    if (this.rideKind === 'bike' && this.rideMesh) this.poseBike(dt);
    else if (this.rideMesh) {
      const spin = this.rideMesh.userData.spin;
      if (spin) for (const s of spin) s.rotation.x += this.speedNow * dt * 3.2;
    }
    // umbrella in the rain when outdoors
    const rain = G.weather.cur.rain > 0.2 && !this.insideId && G.save.owned.umbrella && this.form !== 'baby' && !this.snapped;
    if (p.umbOn !== rain) p.setUmbrella(rain);
  }
}
void THREE; void CLOTHES;
