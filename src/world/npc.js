// NPC residents with daily routines (roles x weekday/weekend x hour), weather + festival reactions, and chat.
import * as THREE from 'three';
import { Person, FORMS, lookFor, formOfAge, SHIRTS } from '../gfx/person.js';
import { PAL } from '../gfx/mat.js';
import { SEASONS } from '../sim/season.js';
import { goalAt } from '../sim/schedule.js';
import { FY } from '../gfx/buildings.js';
import { dampAngle, damp, rng, hashStr } from '../core/util.js';

import { STAFF, STAFF_LINES, STAFF_MAX, staffCount, staffName } from './staff.js';
const SHIRT_KEYS = Object.keys(SHIRTS);

export class NPC {
  constructor(mgr, def) {
    this.mgr = mgr; this.def = def;
    this.id = def.id; this.name = def.name; this.role = def.role; this.baseRole = def.role;
    this.baseAge = def.age; this.offset = def.followPlayer ? def.age - mgr.G.life.age : null;
    this.gender = def.gender || 'm';
    this.homeId = def.homeId || 0; this.workId = def.workId || 0;
    this.staffType = def.staffType || ''; this.bumped = 0;
    this.x = def.x || 0; this.z = def.z || 0; this.y = 0; this.yaw = Math.random() * 6.28;
    this.person = new Person(this.look());
    this.root = new THREE.Group();
    this.root.add(this.person.group);
    mgr.world.group.add(this.root);
    this.hidden = false; this.insideId = 0;
    this.path = null; this.goal = ''; this.target = null; this.thinkT = Math.random() * 2;
    this.wait = 0; this.pose = 'idle'; this.speedNow = 0; this.talking = 0;
    this.spd = 0.9 + (hashStr(def.id) % 21) / 100;       // 0.90 - 1.10: siblings do not walk in lockstep
    this.lastForm = this.person.look.form;
    this.rnd = rng(def.id.length * 977 + 3);
    this.it = null;
  }
  get age() { return this.offset !== null ? this.mgr.G.life.age + this.offset : this.baseAge; }
  look() {
    const d = this.def, form = formOfAge(this.age);
    const clothes = SEASONS[this.mgr.G.clock.season].clothes;
    return lookFor({
      form, gender: this.gender, skin: d.skin ?? 1, hair: d.hair ?? PAL.hair[0], shirt: d.shirt || 'sky', season: clothes, pants: d.pants ?? 0x3f4a6a,
      apron: d.apron, glasses: d.glasses, hat: d.hat || '', shoes: 0x4a3a30
    });
  }
  refreshLook() { this.person.setLook(this.look()); }
  setHidden(h) { this.hidden = h; this.root.visible = !h; if (h && this.stepOff) { this.stepOff = null; this.person.group.position.set(0, 0, 0); } }
  place(x, z) { this.x = x; this.z = z; this.root.position.set(x, this.y, z); }
  get building() { return this.insideId ? this.mgr.world.buildings.get(this.insideId) : null; }

  // ---------- goals ----------
  think() {
    if (this.carer) return;   // busy lifting and carrying the baby
    if (this.role === 'staff') { const sg = this.staffGoal(); if (sg !== this.goal) this.setGoal(sg); return; }   // at the post while the building is open
    const G = this.mgr.G, clock = G.clock, W = G.weather;
    let goal = goalAt(this.role, clock.dayType, clock.hour);
    // Mum and Dad never leave a baby alone: they stay home (asleep at night, in the house by day)
    if (this.def.followPlayer && this.role === 'family' && G.life.age < 3) goal = clock.hour >= 21 || clock.hour < 6 ? 'sleep' : 'home';
    // festivals draw everyone to the park in the evening
    if (G.festival && G.festival.current && clock.hour >= 16.5 && clock.hour < 22 && goal !== 'sleep') goal = 'park';
    // bad weather: stay in
    if ((goal === 'park' || goal === 'stroll') && (W.cur.rain > 0.6 || W.storm)) goal = 'home';
    if (this.role === 'shopkeeper' && goal === 'work') { const b = this.mgr.world.buildings.get(this.workId); if (!b || !b.done) goal = 'park'; }
    if (goal !== this.goal) this.setGoal(goal);
  }
  // a parent comes to the baby (appearing from another room if they were out of sight), then waits there for the lift
  startCare(P) {
    const w = this.mgr.world, grid = w.grid, home = w.buildings.get(this.homeId);
    if (this.pose === 'sit' && !this.hidden) this.standUp();
    this.carer = true; this.pose = 'idle'; this.seatH = undefined; this.talking = 0;
    if (home) home.releaseSeat(this.id);
    if (this.hidden) { const f = grid.nearestFree(P.x + 1.6, P.z + 0.4, 4, 0.25) || [P.x + 1.2, P.z]; this.place(f[0], f[1]); this.setHidden(false); this.insideId = 0; }
    this.target = { x: P.x, z: P.z, stay: true }; this.goTo(this.target);
  }
  endCare() { this.carer = false; this.goal = null; this.thinkT = 0; this.path = null; this.target = null; }   // goal = null: think() sends them back to their usual place
  setGoal(goal) {
    const mgr = this.mgr, w = mgr.world;
    this.goal = goal;
    const oldHome = w.buildings.get(this.homeId);
    if (oldHome) oldHome.releaseSeat(this.id);
    this.seatH = undefined;
    // leaving a building: reappear at its door
    if (this.hidden && this.insideId) {
      const b = w.buildings.get(this.insideId);
      if (b) { const d = b.doorWorld(0.8), j = (hashStr(this.id) % 11 - 5) * 0.16; this.place(d.x - d.nz * j + d.nx * 0.1 * (hashStr(this.id) % 3), d.z + d.nx * j + d.nz * 0.1 * (hashStr(this.id) % 3)); }   // step out side by side, not on one spot
      this.setHidden(false); this.insideId = 0;
    }
    if (this.mgr.G.clock.fastForwarding) { this.teleportToGoal(); return; }
    const t = this.resolve(goal);
    this.target = t;
    this.goTo(t);
  }
  resolve(goal) {
    const mgr = this.mgr, w = mgr.world;
    const find = (type) => { const l = w.byType(type); return l.length ? l[Math.floor(this.rnd() * l.length)] : null; };
    const doorOf = (b, enter) => { if (!b) return null; const d = b.doorWorld(1.0); return { x: d.x, z: d.z, enter: enter ? b.id : 0, b }; };
    const home = w.buildings.get(this.homeId);
    switch (goal) {
      case 'sleep': return home ? doorOf(home, true) : this.wander();
      case 'home':
        if (this.role === 'family' && home && home.done && home.model.interior) return this.homeSpot(home);
        return home ? doorOf(home, true) : this.wander();
      case 'school': { const s = find('school') || find('college'); return s ? doorOf(s, true) : this.parkSpot(); }
      case 'work': {
        const b = w.buildings.get(this.workId) || find('grocery') || find('cafe');
        if (!b) return this.parkSpot();
        if (this.role === 'shopkeeper' && b.model.keeper) { const [x, z] = b.toWorld(b.model.keeper.x, b.model.keeper.z); return { x, z, face: b.rot * Math.PI / 2 + Math.PI, stay: true, b }; }
        return doorOf(b, true);
      }
      case 'post': { const b = w.buildings.get(this.workId); return b && b.model ? this.postOf(b) : this.wander(); }
      case 'off': { const b = w.buildings.get(this.workId); return b ? doorOf(b, true) : this.wander(); }
      case 'lunch': case 'restaurant': return doorOf(find('restaurant') || find('cafe') || find('grocery'), true) || this.parkSpot();
      case 'market': return doorOf(find('grocery') || find('supermarket'), true) || this.parkSpot();
      case 'mall': return doorOf(find('mall') || find('grocery'), true) || this.parkSpot();
      case 'park': return this.parkSpot();
      default: return this.wander();
    }
  }
  // ---- building staff ----
  staffGoal() {
    const b = this.mgr.world.buildings.get(this.workId);
    if (!b || !b.done) return 'off';
    const h = b.def.hours;
    if (h && h !== 'always') return b.isOpen ? 'post' : 'off';
    const sh = (STAFF[this.staffType] || {}).shift || [6, 21], hr = this.mgr.G.clock.hour;   // always-open places: the staff work a day shift
    return hr >= sh[0] && hr < sh[1] ? 'post' : 'off';
  }
  // where this person stands at work: behind the counter if the building has one, otherwise beside the main interaction spot (never on it)
  postOf(b) {
    const g = this.mgr.world.grid, sd = STAFF[this.staffType] || {}, idx = this.def.staffIdx || 0, inside = b.def.enter ? b.id : 0;
    const kp = b.model.keeper;
    if (kp) { const [x, z] = b.toWorld(kp.x + idx * 0.9, kp.z); return { x, z, face: b.rot * Math.PI / 2 + Math.PI, stay: true, inside, b }; }
    const sp = b.spotWorld(sd.spot) || (b.model.spots[0] && b.spotWorld(b.model.spots[0].id));
    const base = sp ? { x: sp.x, z: sp.z } : b.doorWorld(1.5), a = b.rot * Math.PI / 2, off = 1.4 + idx * 0.9;
    const f = g.nearestFree(base.x + Math.cos(a) * off, base.z + Math.sin(a) * off, 3, 0.25) || [base.x, base.z];
    return { x: f[0], z: f[1], face: Math.atan2(base.x - f[0], base.z - f[1]), stay: true, inside, b };
  }
  // somewhere inside the home: every seat / spot is claimed by one person only (Mum and Dad never share a chair)
  homeSpot(home) {
    const h = this.mgr.G.clock.hour;
    const pref = (h >= 18 && h < 20.5) ? ['table', 'sofa'] : (h >= 6 && h < 9) ? ['stove', 'table', 'sofa'] : ['sofa', 'stove', 'dishes', 'table'];
    home.releaseSeat(this.id);
    const start = Math.floor(this.rnd() * pref.length);
    for (let k = 0; k < pref.length; k++) {
      const sp = home.spotWorld(pref[(start + k) % pref.length]);
      if (!sp) continue;
      const idx = home.claimSeat(sp.spot, this.id);
      if (idx < 0) continue;
      const seat = home.seatsOf(sp.spot)[idx];
      if (seat.pose === 'sit') { const [x, z] = home.toWorld(seat.x, seat.z); return { x, z, pose: 'sit', face: seat.face + home.rot * Math.PI / 2, stay: true, inside: home.id, seatH: seat.h ?? 0.43 }; }
      const f = this.mgr.world.grid.nearestFree(sp.x, sp.z, 1.6, 0.22) || [sp.x, sp.z];   // stand beside the counter, not inside it
      return { x: f[0], z: f[1], face: home.rot * Math.PI / 2, stay: true, inside: home.id };
    }
    const d = home.doorWorld(1);   // everything is taken: they are in another room
    return { x: d.x, z: d.z, enter: home.id };
  }
  parkSpot() {
    const w = this.mgr.world, parks = w.byType('park');
    if (parks.length) {
      const p = parks[Math.floor(this.rnd() * parks.length)];
      for (let i = 0; i < 8; i++) {
        const x = p.cx + (this.rnd() - 0.5) * (p.fw - 2), z = p.cz + (this.rnd() - 0.5) * (p.fd - 2);
        if (w.grid.circleFree(x, z, 0.3)) return { x, z, wander: { cx: p.cx, cz: p.cz, r: Math.min(p.fw, p.fd) / 2 - 1.2 } };
      }
    }
    return this.wander();
  }
  wander() {
    const w = this.mgr.world;
    const p = w.grid.randomFree(this.rnd, 40, 0.8);
    return p ? { x: p[0], z: p[1], wander: null } : { x: this.x, z: this.z };
  }
  // getting up from a chair / sofa: step out in front of (or beside) the seat, eased over a moment - never walk off from inside the furniture
  standUp() {
    const P = this.mgr.G.player;
    const c = this.mgr.world.grid.standUpSpot(this.x, this.z, this.yaw, (x, z) => (!P.snapped && Math.hypot(P.x - x, P.z - z) < 0.55) || this.mgr.list.some((o) => o !== this && !o.hidden && Math.hypot(o.x - x, o.z - z) < 0.55));   // not onto somebody else
    this.pose = 'idle'; this.seatH = undefined;
    if (!c) return;
    this.stepOff = { ox: this.x - c[0], oz: this.z - c[1], t: 0, dur: 0.3 + 0.35 * Math.hypot(this.x - c[0], this.z - c[1]) };
    this.place(c[0], c[1]);
    this.stepVisual(0);   // the body stays on the seat this very frame, even when this was called from outside update()
  }
  stepVisual(k) {
    const so = this.stepOff; if (!so) return;
    const e = k * k * (3 - 2 * k), wx = so.ox * (1 - e), wz = so.oz * (1 - e), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.person.group.position.set(wx * cy - wz * sy, 0, wx * sy + wz * cy);
  }
  goTo(t) {
    if (!t) return;
    const w = this.mgr.world;
    if (this.pose === 'sit') this.standUp();
    // standing up from a sofa / chair: step out of the furniture's collision box first
    if (!w.grid.circleFree(this.x, this.z, 0.2)) { const f = w.grid.nearestFree(this.x, this.z, 3, 0.22); if (f) this.place(f[0], f[1]); }
    const p = w.grid.findPath(this.x, this.z, t.x, t.z, { r: 0.25 });
    this.path = p;
    if (!p) { if (t.enter) { this.arrive(t); } }
  }
  teleportToGoal() {
    const t = this.resolve(this.goal);
    this.target = t; this.path = null;
    if (!t) return;
    this.place(t.x, t.z);
    this.arrive(t);
    this.mgr.spreadOut(this);   // two people never land on exactly the same spot (e.g. everybody put back after a trip)
  }
  arrive(t) {
    const w = this.mgr.world;
    this.path = null;
    if (t.enter) {
      const b = w.buildings.get(t.enter);
      this.insideId = t.enter; this.setHidden(true);
      if (b) { const d = b.doorWorld(0.4); this.place(d.x, d.z); }
      return;
    }
    if (t.inside) this.insideId = t.inside;
    this.pose = t.pose || 'idle';
    this.seatH = t.pose === 'sit' ? t.seatH : undefined;
    if (t.face !== undefined) this.yaw = t.face;
    if (t.stay) this.wait = 1e9;
    else this.wait = 4 + this.rnd() * 10;
    if (t.wander !== undefined) this.wanderCfg = t.wander;
    // sit on a nearby bench sometimes
    if (this.goal === 'park' && this.rnd() < 0.35) {
      const pk = w.buildings.get(this.parkId || 0);
      void pk;
    }
  }
  // ---------- frame ----------
  update(dt, dtSim) {
    const G = this.mgr.G;
    if (!this.root.parent) return;
    this.thinkT -= dtSim;
    if (this.thinkT <= 0) { this.thinkT = 1.5 + Math.random(); this.think(); }
    if (this.hidden) return;
    const grid = this.mgr.world.grid;
    let moved = 0;
    const sdt = Math.min(dtSim, 0.25);
    if (this.talking > 0) { this.talking -= dt; if (this.pose !== 'sit') this.pose = 'talk'; }   // people on a chair / sofa keep sitting while they chat
    else if (this.path && this.path.length) {
      const f = FORMS[this.person.look.form];
      const tx = this.path[0];
      const ex = tx.x - this.x, ez = tx.z - this.z, d = Math.hypot(ex, ez);
      if (d < 0.2) { this.path.shift(); if (!this.path.length) { this.path = null; this.arrive(this.target); } }
      else {
        const sp = f.speed * 0.6 * this.spd;
        const [nx, nz] = grid.move(this.x, this.z, (ex / d) * sp * sdt, (ez / d) * sp * sdt, 0.2);
        moved = Math.hypot(nx - this.x, nz - this.z) / Math.max(sdt, 1e-4);
        this.x = nx; this.z = nz;
        this.yaw = dampAngle(this.yaw, Math.atan2(ex, ez), 10, dt);
        this.pose = 'idle';
        if (moved < sp * 0.1) { this.stuck = (this.stuck || 0) + sdt; if (this.stuck > 2.5) { this.stuck = 0; this.path = null; this.place(this.x, this.z); this.wait = 1; } } else this.stuck = 0;
      }
    } else {
      if (this.bumped > 0) { this.bumped -= dt; if (this.bumped <= 0 && this.target && this.target.stay && !this.carer && Math.hypot(this.x - this.target.x, this.z - this.target.z) > 0.6) this.goTo(this.target); }   // shoved aside: walk back to the post
      this.wait -= sdt;
      if (this.wait <= 0 && this.target && !this.target.stay && !this.target.enter) {
        // wander a little around the park / street
        const c = this.wanderCfg;
        let x, z;
        if (c) { const a = Math.random() * 6.28, r = Math.random() * c.r; x = c.cx + Math.cos(a) * r; z = c.cz + Math.sin(a) * r; }
        else { const p = this.mgr.world.grid.randomFree(this.rnd, 20, 0.7); if (p) { x = p[0]; z = p[1]; } }
        if (x !== undefined) { this.target = Object.assign({}, this.target, { x, z }); this.goTo(this.target); }
        this.wait = 6 + Math.random() * 10;
      }
      if (this.pose !== 'sit' && this.pose !== 'talk') this.pose = 'idle';
    }
    // never stack on top of another visible person: gentle push-apart
    if (this.pose !== 'sit') for (const o of this.mgr.list) {
      if (o === this || o.hidden || o.pose === 'sit') continue;
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz);
      if (d < 0.5) {
        const push = (0.5 - d) * 6 * Math.min(dt, 0.1), nx = d > 1e-3 ? dx / d : (this.id < o.id ? 1 : -1), nz = d > 1e-3 ? dz / d : 0.3;
        const [px, pz] = grid.move(this.x, this.z, nx * push, nz * push, 0.2); this.x = px; this.z = pz;
      }
    }
    const so = this.stepOff;   // standing up: the body slides from the seat to the spot in front of it (the root is already there)
    if (so) {
      so.t += dt; const k = Math.min(1, so.t / so.dur);
      this.stepVisual(k); moved = Math.max(moved, 1.6 * (1 - k) + 0.3);
      if (k >= 1) { this.stepOff = null; this.person.group.position.set(0, 0, 0); }
    }
    this.speedNow = damp(this.speedNow, moved, 10, dt);
    // y: floor when inside a building
    const inside = grid.insideOf(this.x, this.z);
    let ty = inside ? FY : this.mgr.world.groundY(this.x, this.z);
    // seated: hips rest on the seat instead of sinking into the chair
    if (this.pose === 'sit' && this.seatH !== undefined) ty += Math.max(0, this.seatH - this.person.baseY * 0.62 * this.person.form.scale) + 0.055 * this.person.form.scale;
    this.y = damp(this.y, ty, 12, dt);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
    this.person.setPose(this.pose === 'sit' ? 'sit' : this.pose === 'talk' ? 'talk' : 'idle');
    // umbrella outdoors in rain
    const rain = G.weather.cur.rain > 0.25 && !inside;
    if (this.person.umbOn !== rain) this.person.setUmbrella(rain);
    this.person.update(dt, this.speedNow);
  }
  dispose() { this.mgr.world.group.remove(this.root); }
}

const LINES = {
  // {name} is replaced with the player's name
  family: [
    'Did you brush your teeth, {name}? Good!', 'Dinner will be ready soon, {name}.', 'I am so proud of you, {name}.', 'Remember to be kind to the neighbours.', 'Want a hug, {name}? Come here!'
  ],
  child: ['Hi {name}! Wanna play tag?', 'I love the swings!', 'Shh, I am hunting for treasure.', 'My teacher says clouds are made of tiny drops.', 'Race you to the park, {name}!'],
  worker: ['Hello {name}! Busy day, but a good one.', 'This town is growing so fast!', 'I could use a coffee.', 'Have you seen the new buildings, {name}?'],
  elder: ['Ah, {name}! In my day this was all fields.', 'Take it slow, dear. Life is long.', 'The park is my favourite spot.', 'Oh, the stories I could tell you, {name}.'],
  shopkeeper: ['Fresh vegetables today, {name}!', 'Come in, come in!', 'Everything is on the shelf, take your time.'],
  teacher: ['Education opens every door, {name}.', 'Do your homework and you will go far!', 'Curiosity is a superpower.'],
  nightowl: ['The stars are lovely tonight, {name}.', 'I like the quiet streets after midnight.']
};

export class NPCManager {
  constructor(world) { this.world = world; this.G = world.G; this.list = []; this.byId = new Map(); this.lastDay = -1; this.limit = 34; this._syncT = 0; }
  add(def) {
    if (this.list.length >= this.limit) return null;
    const n = new NPC(this, def);
    this.list.push(n); this.byId.set(n.id, n);
    const G = this.G;
    n.it = G.interact.add({
      owner: this, x: 0, z: 0, r: 1.5, kind: 'npc', npc: n, tapY: 0.8, pri: 3,
      pos: () => ({ x: n.x, z: n.z }), hidden: () => n.hidden,
      label: () => 'Talk to ' + n.name + (n.def.title ? ' · ' + n.def.title : ''), icon: () => (n.role === 'family' ? '🤗' : '💬'), run: () => G.act.talk(n)
    });
    n.setGoal(n.role === 'staff' ? n.staffGoal() : goalAt(n.role, G.clock.dayType, G.clock.hour));
    if (n.goal) n.teleportToGoal();
    // never appear exactly on top of someone else (random spawn points can coincide)
    if (!n.hidden) for (const o of this.list) { if (o === n || o.hidden) continue; if (Math.hypot(o.x - n.x, o.z - n.z) < 0.6) { const f = this.world.grid.nearestFree(n.x + 0.9, n.z + 0.3, 3, 0.25); if (f) n.place(f[0], f[1]); } }
    return n;
  }
  // nudge a person off anybody standing (almost) on the same spot
  spreadOut(n) {
    if (n.hidden || n.pose === 'sit') return;
    for (const o of this.list) {
      if (o === n || o.hidden) continue;
      if (Math.hypot(o.x - n.x, o.z - n.z) < 0.6) { const f = this.world.grid.nearestFree(n.x + 0.9, n.z + 0.3, 3, 0.25); if (f) n.place(f[0], f[1]); break; }
    }
  }
  remove(n) { const hb = this.world.buildings.get(n.homeId); if (hb) hb.releaseSeat(n.id); this.G.interact.remove(n.it.id); n.dispose(); this.list = this.list.filter((q) => q !== n); this.byId.delete(n.id); }
  // after the player was away: put everybody where their routine says they should be now
  resync() {
    const G = this.G;
    for (const n of this.list) {
      n.path = null; n.insideId = 0; n.hidden = false; n.root.visible = true; n.wait = 0;
      n.goal = n.role === 'staff' ? n.staffGoal() : goalAt(n.role, G.clock.dayType, G.clock.hour);
      n.teleportToGoal();
    }
  }
  lines(n) { return (n.staffType && STAFF_LINES[n.staffType]) || LINES[n.role] || LINES.worker; }
  // every finished building gets the people it needs (see staff.js); they come and go as buildings are built, upgraded and demolished
  syncStaff() {
    const w = this.world, G = this.G;
    if (w !== G.homeWorld) return;
    // everybody who is wanted, most important first: one staff member per building, then one resident per house, then the extra staff / residents of bigger buildings; the cap cuts from the end
    const entries = [];
    for (const b of w.buildings.values()) {
      const sd = STAFF[b.type]; if (!sd || !b.done) continue;
      const have = this.list.filter((q) => !q.def.derived && (sd.resident ? q.homeId === b.id : q.workId === b.id)).length;   // the starting cast already lives / works in some buildings
      for (let k = 0, need = staffCount(sd, b.level) - have; k < need; k++) entries.push({ id: 'st_' + b.id + '_' + k, b, sd, k, pr: (sd.resident ? 1 : 0) + (k > 0 ? 2 : 0) });
    }
    entries.sort((a, c) => a.pr - c.pr || a.b.id - c.b.id || a.k - c.k);
    const want = new Map(entries.slice(0, STAFF_MAX).map((e) => [e.id, e]));
    for (const n of [...this.list]) if (n.def.derived && !want.has(n.id)) this.remove(n);
    for (const [id, q] of want) {
      if (this.byId.has(id)) continue;
      const h = hashStr(id), sd = q.sd, role = sd.resident ? sd.roles[q.k % sd.roles.length] : 'staff';
      const def = { id, derived: true, name: staffName(id, h), gender: h % 2 ? 'f' : 'm', role, age: role === 'child' ? 6 + (h % 8) : role === 'elder' ? 64 + (h % 12) : 24 + (h % 30),
        homeId: sd.resident ? q.b.id : 0, workId: sd.resident ? 0 : q.b.id, staffType: sd.resident ? '' : q.b.type, staffIdx: q.k, title: sd.resident ? '' : sd.title,
        shirt: sd.shirt || SHIRT_KEYS[h % SHIRT_KEYS.length], apron: !!sd.apron, glasses: !!sd.glasses || h % 6 === 0, hat: sd.hat || '', hair: PAL.hair[h % PAL.hair.length], skin: 1 + (h % 3) };
      this.add(def);
    }
  }
  update(dt, dtSim) {
    const G = this.G;
    // role changes with age (once per game day) + seasonal clothes (staggered)
    if (G.clock.absDay !== this.lastDay) { this.lastDay = G.clock.absDay; for (const n of this.list) this.reroll(n); }
    this._syncT -= dt; if (this._syncT <= 0) { this._syncT = 2.5; this.syncStaff(); }
    for (const n of this.list) n.update(dt, dtSim);
    this._lookQ = this._lookQ || 0; this._lookT = (this._lookT || 0) - dt;
    if (this.list.length && this._lookT <= 0) { this._lookT = 0.5; const n = this.list[this._lookQ++ % this.list.length]; n.refreshLook(); }
  }
  reroll(n) {
    const a = n.age;
    if (n.baseRole === 'child' || n.baseRole === 'worker' || n.baseRole === 'elder') n.role = a < 20 ? 'child' : a < 60 ? 'worker' : 'elder';
    else if ((n.baseRole === 'shopkeeper' || n.baseRole === 'teacher' || n.baseRole === 'family') && a >= 66) n.role = 'elder';
    else n.role = n.baseRole;
  }
  setNight() { /* reserved */ }
  dispose() { for (const n of this.list) { this.G.interact.remove(n.it.id); n.dispose(); } this.list = []; this.byId.clear(); }
}
void SHIRT_KEYS;
