// Timetabled bus loop: stops, dwell, boarding with a fare, plus a couple of ambient cars (more at day, one at night).
import * as THREE from 'three';
import { makeBus, makeCar } from '../gfx/vehicles.js';
import { Batch, M, PAL } from '../gfx/mat.js';
import { busRunning } from '../sim/schedule.js';
import { dampAngle, damp } from '../core/util.js';
import { FORMS } from '../gfx/person.js';

const FARE = 2;
const CRUISE = 3.6;
const LANE = 0.5;

function stopSignMesh() {
  const b = new Batch();
  b.cyl(0.04, 0.05, 1.6, PAL.metalDark, 0, 0, 0, { seg: 6, ao: 0.2 });
  b.rbox(0.62, 0.34, 0.06, 0x3e7bd6, 0, 1.45, 0, 0, { r: 0.04, ao: 0 });
  b.rbox(0.26, 0.2, 0.08, 0xffffff, -0.12, 1.45, 0, 0, { r: 0.03, ao: 0 });
  b.rbox(0.8, 0.07, 0.4, PAL.woodLight, 0.8, 0.34, -0.1, 0, { r: 0.02, ao: 0 });
  b.box(0.06, 0.34, 0.3, PAL.metalDark, 0.5, 0, -0.1, 0, { ao: 0 }); b.box(0.06, 0.34, 0.3, PAL.metalDark, 1.1, 0, -0.1, 0, { ao: 0 });
  return b.mesh(M.vc);
}

export class BusSystem {
  constructor(world, route) {
    this.w = world; this.G = world.G;
    this.pts = route.pts;
    this.stops = route.stops;
    // cumulative lengths
    this.len = [0];
    for (let i = 0; i < this.pts.length; i++) {
      const a = this.pts[i], b = this.pts[(i + 1) % this.pts.length];
      this.len.push(this.len[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.L = this.len[this.pts.length];
    for (const s of this.stops) s.s = this.project(s.rx ?? s.x, s.rz ?? s.z);
    this.group = new THREE.Group();
    world.group.add(this.group);
    this.bus = { g: makeBus(), s: this.stops[0].s - 8, speed: 0, state: 'drive', dwell: 0, atStop: null, yaw: 0, x: 0, z: 0, running: true };
    this.bus.g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
    this.group.add(this.bus.g);
    this.cars = [];
    const cc = [0xff6b6b, 0x4f9eea, 0x8bd16b];
    for (let i = 0; i < 3; i++) {
      const g = makeCar(cc[i]); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.group.add(g);
      this.cars.push({ g, s: (this.L / 3) * i + 10, speed: 2.6 + i * 0.3, x: 0, z: 0, yaw: 0, on: i < 2 });
    }
    this.rider = false; this.boardStop = null; this.wantOff = false; this.waitingAt = null; this.nextStop = this.stops[0];
    // stop props + interactables
    for (const st of this.stops) {
      const m = stopSignMesh();
      m.position.set(st.x, 0, st.z); m.rotation.y = st.face || 0;
      m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.group.add(m);
      this.w.grid.blockCircle(st.x, st.z, 0.2, 1);
      this.G.interact.add({
        owner: this, x: st.x + (st.ix || 0), z: st.z + (st.iz || 0), r: 1.5, kind: 'busstop', stop: st, tapY: 1, pri: 2,
        label: () => this.stopLabel(st), icon: '🚌', showDisabled: true, enabled: () => true,
        run: () => this.G.act.busStop(st)
      });
    }
    this.update(0, 0);
  }
  project(x, z) {
    let best = 0, bd = 1e9;
    for (let i = 0; i < this.pts.length; i++) {
      const a = this.pts[i], b = this.pts[(i + 1) % this.pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
      const px = a[0] + dx * t, pz = a[1] + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < bd) { bd = d; best = this.len[i] + Math.sqrt(l2) * t; }
    }
    return best;
  }
  at(s) {
    s = ((s % this.L) + this.L) % this.L;
    let i = 0;
    while (i < this.pts.length - 1 && this.len[i + 1] <= s) i++;
    const a = this.pts[i], b = this.pts[(i + 1) % this.pts.length];
    const l = this.len[i + 1] - this.len[i], t = l ? (s - this.len[i]) / l : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  // pose with lane offset + smoothed corners; dir=+1 forward, -1 backwards
  pose(s, dir) {
    const p0 = this.at(s - 0.7 * dir), p1 = this.at(s + 0.7 * dir), pa = this.at(s + 1.6 * dir), pb = this.at(s - 1.6 * dir);
    const hx = pa[0] - pb[0], hz = pa[1] - pb[1], hl = Math.hypot(hx, hz) || 1;
    const fx = hx / hl, fz = hz / hl;
    const cx = (p0[0] + p1[0]) / 2, cz = (p0[1] + p1[1]) / 2;
    return { x: cx + -fz * LANE, z: cz + fx * LANE, yaw: Math.atan2(fx, fz) };
  }
  stopLabel(st) {
    const G = this.G, b = this.bus;
    if (!busRunning(G.clock)) return 'No buses at night (first bus 5:30)';
    if (!G.weather.serviceOk('bus')) return G.weather.serviceNote('bus');
    if (b.state === 'dwell' && b.atStop === st.id) return 'Board the bus (' + FARE + '🪙)';
    const eta = this.eta(st);
    return 'Wait for the bus (' + st.name + ', ~' + Math.round(eta) + 's)';
  }
  eta(st) {
    const b = this.bus; let d = st.s - b.s; if (d < 0) d += this.L;
    return d / CRUISE + 2;
  }
  canBoard(st) { const b = this.bus; return b.running && b.state === 'dwell' && b.atStop === st.id; }
  board(st) {
    const G = this.G, P = G.player, b = this.bus;
    const free = G.life.age < 5;
    if (!free) { if (!G.eco.spend({ coins: FARE })) { G.ui.toast('You need ' + FARE + ' coins for a ticket', '🪙'); return false; } G.audio.sfx('buy'); }
    P.setRide(null);
    this.rider = true; this.boardStop = st.id; this.wantOff = false; this.waitingAt = null; this.rideStops = 0;
    P.mode = 'bus'; P.stop();
    const seat = b.g.userData.seats[0];
    P.person.group.position.set(seat.x, seat.y - 0.0, seat.z);
    P.person.group.rotation.y = 0;
    P.person.group.scale.setScalar(FORMS[P.form].scale * 0.9);
    P.person.setPose('sit');
    P.root.position.set(0, 0, 0); P.root.rotation.y = 0;
    b.g.add(P.root);
    P.root.position.set(0, 0, 0);
    G.events.emit('bus', st);
    G.audio.sfx('horn');
    return true;
  }
  alight(st) {
    const G = this.G, P = G.player;
    if (!this.rider) return;
    this.rider = false;
    G.scene.add(P.root);
    P.person.group.position.set(0, 0, 0);
    P.mode = 'walk';
    P.person.group.scale.setScalar(FORMS[P.form].scale);
    P.person.setPose('idle');
    const sp = st || this.stops.find((s) => s.id === this.bus.atStop) || this.stops[0];
    const f = this.w.grid.nearestFree(sp.x + (sp.ox || 0), sp.z + (sp.oz || 0), 3, 0.25) || [sp.x, sp.z];
    P.teleport(f[0], f[1]);
    G.cam.snap(f[0], 0, f[1]);
    G.events.emit('alight', sp);
    G.audio.sfx('door');
  }
  update(dt, dtSim) {
    const G = this.G, b = this.bus, clock = G.clock;
    const run = busRunning(clock) && G.weather.serviceOk('bus');
    if (run !== b.running && !this.rider) { b.running = run; b.g.visible = run; }
    if (this.rider) { b.running = true; b.g.visible = true; }
    if (b.running && dtSim > 0) {
      if (clock.fastForwarding && !this.rider) { b.s += CRUISE * Math.min(dtSim, 60); }
      else {
        let steps = Math.max(1, Math.ceil(dtSim / 0.12));
        const sd = dtSim / steps;
        while (steps-- > 0) this.step(sd);
      }
    }
    const pz = this.pose(b.s, 1);
    b.x = damp(b.x || pz.x, pz.x, 30, Math.max(dt, 0.0001)); b.z = damp(b.z || pz.z, pz.z, 30, Math.max(dt, 0.0001));
    b.yaw = dampAngle(b.yaw, pz.yaw, 10, dt);
    b.g.position.set(b.x, 0, b.z); b.g.rotation.y = b.yaw;
    const spin = b.g.userData.spin;
    for (const w of spin) w.rotation.x += b.speed * dt * 3.2;
    b.g.position.y = Math.sin(this.w.time * 14) * 0.006 * Math.min(1, b.speed);
    // the bus waits for anybody standing in front of it (never drives through people)
    // (a passenger waiting at the stop is never in the way; anybody else who stands in the road for long is nudged aside)
    const bb = b.running && b.state === 'drive' && !clock.fastForwarding ? this.blocker(b.x, b.z, b.yaw, 3.4, 0.75, null, false, !!this.waitingAt) : null;
    b.hold = !!bb; b.holdT = bb ? (b.holdT || 0) + dt : 0;
    if (bb && bb.person && bb.person !== G.player && b.holdT > 5) this.clearWay(bb.person, b.yaw);
    // ambient cars
    const night = clock.night;
    this.cars.forEach((c, i) => {
      const want = i === 0 ? true : i === 1 ? night < 0.7 : night < 0.4;
      c.g.visible = want;
      if (!want) return;
      // cars brake for people in their way and queue behind the car in front; somebody who stands in the road for ages is nudged aside
      // spacing along the route: the car ahead on the same loop (never closer than 1.4, brakes from 3.4) - works round corners, where the forward box would miss it
      let gap = 1e9;
      for (const o of this.cars) { if (o !== c && o.g.visible) gap = Math.min(gap, (((c.s - o.s) % this.L) + this.L) % this.L); }
      const blk = clock.fastForwarding ? null : (this.blocker(c.g.position.x, c.g.position.z, c.g.rotation.y, 2.6, 0.7, c, true) || (gap < 3.4 ? { car: true } : null));
      c.v = (c.v ?? 1) + ((blk ? 0 : 1) - (c.v ?? 1)) * Math.min(1, dt * 5);
      c.hold = blk ? (c.hold || 0) + dt : 0;
      if (blk && blk.person && blk.person !== G.player && c.hold > 6) this.clearWay(blk.person, c.g.rotation.y);
      if (gap < 1.4 && !clock.fastForwarding) c.v = 0;
      c.s -= c.speed * c.v * dtSim;
      const p = this.pose(c.s, -1);
      c.g.position.set(p.x, 0, p.z); c.g.rotation.y = p.yaw + Math.PI;
      for (const w of c.g.userData.spin) w.rotation.x -= c.speed * dt * 3;
    });
    // riders: camera follows, UI info
    if (this.rider) {
      G.player.x = b.x; G.player.z = b.z; G.player.y = 0;
      G.cam.goal.set(b.x, 0, b.z);
    }
    // waiting passengers board automatically
    if (this.waitingAt && b.state === 'dwell' && b.atStop === this.waitingAt) {
      const st = this.stops.find((s) => s.id === this.waitingAt);
      this.waitingAt = null;
      if (st && Math.hypot(G.player.x - st.x, G.player.z - st.z) < 5) this.board(st);
    }
  }
  // the first person (or, if cars is true, the car ahead) inside a box in front of a vehicle; null when the way is clear
  blocker(x, z, yaw, len, half, skip, cars, noPlayer) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const hit = (px, pz, hw = half) => { const dx = px - x, dz = pz - z, f = dx * fx + dz * fz, l = dx * rx + dz * rz; return f > -0.8 && f < len && Math.abs(l) < hw; };
    const P = this.G.player;
    // somebody standing at a bus stop is on the kerb (the standing spot is 1.0 beside the lane): a resident's push must not put her "in the lane" and hold the bus up for good - only the road itself counts there
    if (!noPlayer && !this.rider && P.visible && P.mode !== 'bus' && hit(P.x, P.z, this.stops.some((s) => Math.hypot(P.x - s.x, P.z - s.z) < 1.8) ? Math.min(half, 0.5) : half)) return { person: P };
    const npcs = this.w.npcs;
    if (npcs) for (const n of npcs.list) if (!n.hidden && hit(n.x, n.z)) return { person: n };
    if (cars) {
      const mi = this.cars.indexOf(skip);
      for (const c of this.cars) {
        if (c === skip || !c.g.visible) continue;
        const dx = c.g.position.x - x, dz = c.g.position.z - z, f = dx * fx + dz * fz, l = dx * rx + dz * rz;
        if (f > 0.2 && f < len + 0.8 && Math.abs(l) < 0.9) return { car: c };             // the car ahead in the same lane
        // crossings / merges: a car gives way to a lower-numbered car that is close and not behind it. Waiting only ever goes from higher to lower numbers (and never to a car behind), so cars can never wait for each other in a circle.
        if (this.cars.indexOf(c) < mi && Math.hypot(dx, dz) < 1.35 && f > -0.6) return { car: c };
      }
      const bb = this.bus; if (bb.running && Math.hypot(bb.x - x, bb.z - z) < 0.8) return { bus: true };   // ... and everybody gives way to the bus (oncoming lanes pass 1.0 apart)
    }
    return null;
  }
  clearWay(n, yaw) {
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), g = this.w.grid;
    for (const side of [1, -1]) { const f = g.nearestFree(n.x + rx * side * 1.8, n.z + rz * side * 1.8, 2, 0.25); if (f && !g.isRoad(f[0], f[1])) { n.path = null; n.place(f[0], f[1]); return; } }
  }
  step(dt) {
    const b = this.bus;
    if (b.state === 'dwell') {
      b.speed = 0; b.dwell -= dt;
      if (b.dwell <= 0) { b.state = 'drive'; b.atStop = null; }
      return;
    }
    // next stop distance
    let best = null, bd = 1e9;
    for (const st of this.stops) { let d = st.s - b.s; if (d < 0.05) d += this.L; if (d < bd) { bd = d; best = st; } }
    this.nextStop = best;
    const target = b.hold ? 0 : Math.min(CRUISE, 0.5 + bd * 1.2);
    b.speed += (target - b.speed) * Math.min(1, dt * (b.hold ? 6 : 3));
    b.s += b.speed * dt;
    if (bd < 0.18 && best) {
      b.state = 'dwell'; b.dwell = 9; b.atStop = best.id; b.speed = 0; b.s = best.s;
      this.G.audio.sfx('horn');
      if (this.rider) {
        this.rideStops = (this.rideStops || 0) + 1;
        if (this.wantOff) { this.alight(best); this.G.events.emit('trip'); }
        else this.G.events.emit('busDwell', best);
      }
    }
  }
  dispose() { this.G.interact.removeOwner(this); this.w.group.remove(this.group); }
}
void THREE;
