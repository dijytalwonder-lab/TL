// Activities: everything that happens when the player uses a spot, node, plot, NPC, bus stop or construction site.
import { BUILDINGS, canAfford } from '../data/buildings.js';
import { RES, EAT, SHOPS } from '../data/items.js';
import { SEASONS, CROPS } from './season.js';
import { openStatus, TIMETABLE } from './schedule.js';
import { rotXZ } from '../gfx/mat.js';
import { clamp, angDiff } from '../core/util.js';
import { FY } from '../gfx/buildings.js';
import { FORMS } from '../gfx/person.js';

const CROP_ICON = { empty: '🕳️' };

export class Activities {
  constructor(G) {
    this.G = G;
    this.timedJob = null;
    this.sleepingAtHome = false;
    this.buildCool = 0;
    this.sleeping = false;
  }
  // ---------------- helpers ----------------
  get ui() { return this.G.ui; }
  say(msg, icon) { this.G.ui.toast(msg, icon); }
  need(k, v) { this.G.life.addNeed(k, v); }
  ev(name, n) { this.G.quests.event(name, n); }
  age() { return this.G.life.age; }
  // reason string if the player cannot do this kind of thing yet
  reason(kind) {
    const a = this.age();
    const baby = a < 3, toddler = a < 6, young = a < 13;
    switch (kind) {
      case 'brush': case 'shower': case 'eat': case 'relax': case 'sink': return baby && !this._careGo ? 'Mum and Dad help you with that. You are still a baby!' : '';
      case 'cook': case 'clean': case 'snack': return toddler ? 'You are too little for that! Ask Mum or Dad.' : '';
      case 'fresh': case 'shop': case 'eatout': return toddler ? 'You are too little to go shopping alone.' : '';
      case 'work': return young ? 'You can work from age 13. Try chores for pocket money!' : '';
      case 'wardrobe': return baby ? 'Mum picks your clothes, baby!' : '';
      case 'play': return baby ? 'Playgrounds are for walking kids. Try the toys at home!' : '';
      default: return '';
    }
  }
  busy() { return !!this.timedJob || this.sleeping || this.G.mg.active || this.G.ui.modalOpen || (!!this.care && !this._careGo); }

  // ---------------- timed activity framework ----------------
  // opts: {label, icon, secs, hours, pose, snap:{x,z,y,pose,face}, face, onDone, effects:{energy..}}
  timed(o) {
    const G = this.G, P = G.player;
    if (this.timedJob) return false;
    P.setRide(null);
    P.stop();
    P.mode = 'busy';
    // sitting down: swing the camera round to see the person from the front (restored when they get up)
    if (o.snap && (o.snap.pose || o.pose) === 'sit' && o.snap.face !== undefined) {
      const cam = G.cam;
      if (this.camYawBefore === undefined) this.camYawBefore = cam.goalYaw;
      cam.goalYaw = cam.goalYaw + angDiff(cam.goalYaw, o.snap.face + 0.55);
    }
    if (o.claim) { o.claim.b.claims.set(o.claim.s.id + ':' + o.claim.idx, 'player'); this.claimB = o.claim.b; }
    if (o.snap) P.snap(o.snap.x, o.snap.z, { pose: o.snap.pose || o.pose, face: o.snap.face, y: o.snap.y });
    else if (o.follow) { const f = o.follow(0, o.secs || 3); if (f) P.snap(f.x, f.z, { pose: f.pose || o.pose, face: f.face, y: f.y, speed: f.speed }); }   // the person rides something that moves (or walks a scripted route)
    else { P.person.setPose(o.pose || 'work'); if (o.face !== undefined) P.yaw = o.face; }
    this.timedJob = { o, t: 0, secs: o.secs || 3 };
    if (o.hours) G.clock.skipHours(o.hours, o.secs || 3);
    G.ui.progress(o.label, o.icon, 0, () => this.cancelTimed());
    return true;
  }
  cancelTimed() {
    const j = this.timedJob; if (!j) return;
    this.timedJob = null;
    this.G.clock.ff = null;
    this.release();
    if (j.o.cleanup) j.o.cleanup();
    this.G.ui.progressEnd();
  }
  release() {
    const P = this.G.player, grid = this.G.world.grid;
    const wasSnapped = P.snapped, sat = wasSnapped && P.person.pose === 'sit';
    if (this.claimB) { this.claimB.releaseSeat('player'); this.claimB = null; }
    if (this.camYawBefore !== undefined) { const cam = this.G.cam; cam.goalYaw = cam.goalYaw + angDiff(cam.goalYaw, this.camYawBefore); this.camYawBefore = undefined; }
    P.snap(null);
    P.mode = 'walk';
    P.person.setPose('idle');
    P.person.group.position.set(0, 0, 0);
    // standing up from a seat (park bench, sofa, chair, swing): she steps out in FRONT of it (behind it when the front is blocked, e.g. a chair pulled up to a table),
    // never inside the furniture - and the step is eased over a moment instead of popping.
    if (sat) {
      const npcs = this.G.world.npcs, x0 = P.x, z0 = P.z, c = grid.standUpSpot(x0, z0, P.yaw, (x, z) => !!npcs && npcs.list.some((o) => !o.hidden && Math.hypot(o.x - x, o.z - z) < 0.55));   // not onto somebody else
      if (c) { P.x = c[0]; P.z = c[1]; P.root.position.set(c[0], P.y, c[1]); P.stepOff = { ox: x0 - c[0], oz: z0 - c[1], t: 0, dur: 0.3 + 0.35 * Math.hypot(x0 - c[0], z0 - c[1]) }; }
    }
    // getting up from a bed / sofa / chair: step out of the furniture's collision box, otherwise the player is stuck inside it
    if (wasSnapped || !this.G.world.grid.circleFree(P.x, P.z, 0.22)) {
      const f = this.G.world.grid.nearestFree(P.x, P.z, 4, 0.25);
      if (f) { P.x = f[0]; P.z = f[1]; P.root.position.set(f[0], P.y, f[1]); }
    }
  }
  update(dt, dtSim) {
    if (this.care) this.updateCare(dt);
    const j = this.timedJob;
    if (j) {
      j.t += dt;
      if (j.o.follow) { const f = j.o.follow(j.t, j.secs); if (f) this.G.player.snap(f.x, f.z, { pose: f.pose || j.o.pose, face: f.face, y: f.y, speed: f.speed }); }
      this.G.ui.progress(j.o.label, j.o.icon, clamp(j.t / j.secs));
      if (j.t >= j.secs) {
        this.timedJob = null;
        this.G.ui.progressEnd();
        const o = j.o;
        if (o.effects) for (const k in o.effects) this.need(k, o.effects[k]);
        this.release();
        if (o.cleanup) o.cleanup();
        if (o.onDone) o.onDone();
      }
    }
    this.buildCool -= dt;
    this.updatePlots(dtSim);
  }

  // ---------------- playground: she sits on the swing, climbs the ladder and slides down sitting, sits on the seesaw end ----------------
  playRide(b, s) {
    const G = this.G, P = G.player, R = b.model.rides, face = b.rot * Math.PI / 2;
    const hipsH = () => { const pp = P.person; return pp.baseY * 0.62 * pp.form.scale + 0.055 * pp.form.scale; };   // root height = seat surface - hip height
    const at = (obj, lx, ly, lz) => { obj.updateWorldMatrix(true, false); const e = obj.matrixWorld.elements; return { x: e[0] * lx + e[4] * ly + e[8] * lz + e[12], y: e[1] * lx + e[5] * ly + e[9] * lz + e[13], z: e[2] * lx + e[6] * ly + e[10] * lz + e[14] }; };
    const done = () => { this.ev('play'); this.ev('park'); this.ev('ride'); G.audio.sfx('pop'); };
    if (s.ride === 'swing') {
      const seat = R.swing[s.seat], u = seat.userData;
      return this.timed({ label: 'Swinging', icon: '🎠', secs: 7, hours: 0.5, pose: 'sit', effects: { fun: 32, energy: -4 },
        follow: (t, secs) => { u.amp = Math.min(0.78, 0.1 + t * 0.2) * Math.min(1, (secs - t) / 1.4); const q = at(seat, 0, -1.5, 0); return { x: q.x, z: q.z, y: q.y - hipsH(), face, pose: 'sit' }; },   // the swing slows to rest before she gets off
        cleanup: () => { u.amp = undefined; u.ph = 0; }, onDone: done });
    }
    if (s.ride === 'seesaw') {
      const sw = R.seesaw, u = sw.userData;
      return this.timed({ label: 'Seesawing', icon: '🎡', secs: 6, hours: 0.5, pose: 'sit', effects: { fun: 28, energy: -4 },
        follow: (t, secs) => { u.amp = Math.min(0.24, 0.05 + t * 0.07) * Math.min(1, (secs - t) / 1.2); const q = at(sw, 0.95, 0.08, 0); return { x: q.x, z: q.z, y: q.y - hipsH(), face: face - Math.PI / 2, pose: 'sit' }; },
        cleanup: () => { u.amp = undefined; u.ph = 0; }, onDone: done });
    }
    // slide: up the ladder at the back, onto the roof of the tower, shuffle to the edge, drop onto the slide and ride it down sitting
    const ramp = (z) => 0.59 - (z - 0.45) * Math.tan(0.45) + 0.045;   // height of the slide surface at local z (see the model)
    return this.timed({ label: 'Sliding', icon: '🛝', secs: 5.2, hours: 0.4, pose: 'work', effects: { fun: 34, energy: -6 },
      follow: (t) => {
        let lz, ly, pose = 'sit';
        if (t < 1.7) { lz = -1.8; ly = (t / 1.7) * 1.55; pose = 'work'; }                                          // climbing the ladder
        else if (t < 2.3) { const k = (t - 1.7) / 0.6; lz = -1.8 + k * 0.8; ly = 1.6; }                           // onto the roof of the tower
        else if (t < 2.8) { const k = (t - 2.3) / 0.5; lz = -1.0 + k * 0.45; ly = 1.6 - k * (1.6 - ramp(-0.55)); }   // shuffle to the edge and drop onto the top of the slide
        else if (t < 4.5) { const k = (t - 2.8) / 1.7; lz = -0.55 + k * k * 2.1; ly = ramp(lz); }                   // slide down, speeding up
        else { lz = 1.7; ly = 0; pose = 'idle'; }                                                                  // stand up at the bottom
        const [x, z] = b.toWorld(1.6, lz);
        return { x, z, y: pose === 'sit' ? ly - hipsH() : ly, face, pose };
      }, onDone: done });
  }

  // ---------------- the shower: she steps in through the doorway of the stall, climbs onto the tray, washes under the running water, and steps out again ----------------
  playShower(b, s) {
    const G = this.G, P = G.player, face = b.rot * Math.PI / 2, fx = b.model.fx && b.model.fx.shower;
    const a = { x: P.x, z: P.z };                                   // where she stands now: she walks back here afterwards
    const dd = b.toWorld(2.62, -0.95), uu = b.toWorld(3.1, -1.3);   // the doorway of the stall, and under the shower head
    const D = { x: dd[0], z: dd[1] }, U = { x: uu[0], z: uu[1] };
    const tIn = Math.min(1.6, Math.max(0.35, Math.hypot(a.x - D.x, a.z - D.z) / 1.3)), tStep = 0.65, tWash = 2.6;
    const secs = 2 * tIn + 2 * tStep + tWash;
    const leg = (p, q, dur, u, y0, y1) => { const e = u * u * (3 - 2 * u), len = Math.hypot(q.x - p.x, q.z - p.z); return { x: p.x + (q.x - p.x) * e, z: p.z + (q.z - p.z) * e, y: FY + y0 + (y1 - y0) * e, face: len > 0.02 ? Math.atan2(q.x - p.x, q.z - p.z) : P.yaw, pose: 'idle', speed: len / dur * 1.4 }; };
    let washing = false;
    const spray = (on) => { if (fx) fx.visible = on; if (on && !washing) G.audio.sfx('water'); washing = on; };
    return this.timed({ label: 'Taking a shower', icon: '🚿', secs, hours: 0.35, pose: 'idle', effects: { hygiene: 100, fun: 3 },
      follow: (t) => {
        const k1 = tIn, k2 = k1 + tStep, k3 = k2 + tWash, k4 = k3 + tStep;
        if (t < k1) { spray(false); return leg(a, D, tIn, t / tIn, 0, 0); }
        if (t < k2) { spray(false); return leg(D, U, tStep, (t - k1) / tStep, 0, 0.1); }
        if (t < k3) { spray(true); return { x: U.x, z: U.z, y: FY + 0.1, face: face + Math.PI, pose: 'wash', speed: 0 }; }
        if (t < k4) { spray(false); return leg(U, D, tStep, (t - k3) / tStep, 0.1, 0); }
        spray(false); return leg(D, a, tIn, Math.min(1, (t - k4) / tIn), 0, 0);
      },
      cleanup: () => spray(false),
      onDone: () => { this.ev('shower'); this.say('Fresh and clean!', '🫧'); } });
  }

  // ---------------- parents look after a baby ----------------
  // stages: come (parent walks over) -> lift (picks the baby up) -> carry (walks to the sink / shower / sofa) -> do (the normal activity, baby in their arms) -> wait (until it is done) -> baby is put down
  parentCare(b, s) {
    const G = this.G, P = G.player, w = G.world;
    const cands = ['mum', 'dad'].map((id) => w.npcs && w.npcs.byId.get(id)).filter((n) => n && !n.carer);
    if (!cands.length) return this.say('Mum and Dad are out right now. They will be back soon!', '🍼');
    let n = null, bd = 1e9;
    for (const c of cands) if (!c.hidden) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; n = c; } }
    if (!n) n = cands[0];
    P.stop(); P.setRide(null); P.frozen = true;
    this.care = { n, b, s, stage: 'come', t: 0, world: w };
    n.startCare(P);
    this.say(n.name + ' is coming to help you!', '🤗');
  }
  // the baby rides on the parent's arm
  careHold(n) {
    // on the parent's hip (side + a little forward) so the baby is visible from any camera angle
    const P = this.G.player, fx = Math.sin(n.yaw), fz = Math.cos(n.yaw), rx = Math.cos(n.yaw), rz = -Math.sin(n.yaw);
    P.snap(n.x + fx * 0.06 + rx * 0.34, n.z + fz * 0.06 + rz * 0.34, { pose: 'sit', face: n.yaw, y: n.y + 0.72 });
  }
  careEnd(msg) {
    const c = this.care, P = this.G.player; if (!c) return;
    this.care = null; this._careGo = false;
    if (c.n) c.n.endCare();
    this.release();            // baby down, out of any furniture
    P.frozen = false;
    if (msg) this.say(msg, '🍼');
  }
  updateCare(dt) {
    const c = this.care; if (!c) return;
    const G = this.G, P = G.player, grid = G.world.grid, n = c.n;
    if (G.world !== c.world || !n || !G.world.npcs || G.world.npcs.byId.get(n.id) !== n || G.life.age >= 3.2) { this.care = null; this._careGo = false; if (n) n.carer = false; P.frozen = false; this.release(); return; }
    c.t += dt;
    switch (c.stage) {
      case 'come': {
        const d = Math.hypot(n.x - P.x, n.z - P.z);
        if (d < 1.0 || c.t > 12) {
          if (d >= 1.0) { const f = grid.nearestFree(P.x + 0.7, P.z, 3, 0.25); if (f) n.place(f[0], f[1]); }
          n.path = null; n.yaw = Math.atan2(P.x - n.x, P.z - n.z); c.stage = 'lift'; c.t = 0;
          this.say(n.name + ' lifts you up!', '🤗'); G.audio.sfx('pop');
        } else if (!n.path || !n.path.length) n.goTo({ x: P.x, z: P.z });
        break;
      }
      case 'lift':
        this.careHold(n);
        if (c.t > 0.9) {
          const [sx, sz] = c.b.toWorld(c.s.x, c.s.z), f = grid.nearestFree(sx, sz, 3, 0.25) || [sx, sz];
          c.dest = f; n.target = { x: f[0], z: f[1], stay: true }; n.goTo(n.target); c.stage = 'carry'; c.t = 0;
        }
        break;
      case 'carry': {
        this.careHold(n);
        const d = Math.hypot(n.x - c.dest[0], n.z - c.dest[1]);
        if (d < 0.5 || c.t > 15) {
          if (d >= 0.5) n.place(c.dest[0], c.dest[1]);
          n.path = null; c.stage = 'wait'; c.t = 0;
          n.yaw = c.b.rot * Math.PI / 2 + Math.PI;
          this._careGo = true; this.useSpot(c.b, c.s); this._careGo = false;   // the normal activity, with the parent holding the baby
        } else if (!n.path || !n.path.length) n.goTo(n.target);
        break;
      }
      case 'wait':
        if (this.timedJob || this.sleeping || G.mg.active) c.idle = 0;                        // brushing / bathing / watching TV in the parent's care
        else if (G.ui.modalOpen) { c.idle = 0; this.careHold(n); }                              // e.g. choosing what to eat: still held
        else { c.idle = (c.idle || 0) + dt; if (c.idle > 0.6) this.careEnd('All done!'); }    // finished (or nothing happened)
        break;
    }
  }
  // ---------------- spots ----------------
  spotLabel(b, s) {
    const G = this.G;
    const def = b.def;
    if (['shop', 'fresh', 'work', 'eatout', 'school', 'heal'].includes(s.kind) || s.kind === 'travel') {
      const st = openStatus(def.hours, G.clock);
      if (!st.open) return s.label + ' (closed: ' + st.text.toLowerCase() + ')';
    }
    if (s.kind === 'work') return 'Work shift (' + this.shiftPay(s.work || 'serve') + '🪙)';
    if (s.kind === 'seasonal') return SEASONS[G.clock.season].fun.label;
    if (s.kind === 'travel') return s.label;
    if (s.kind === 'bed') return G.life.form === 'baby' ? 'Nap in the crib' : s.label;
    return s.label;
  }
  spotEnabled() { return true; }
  shiftPay(kind) { const st = this.G.life.stage.id; return Math.round((18 + st * 6) * (kind === 'cook' ? 1.25 : 1)); }

  useSpot(b, s) {
    const G = this.G, P = G.player, kind = s.kind;
    const why = this.reason(kind);
    // a baby cannot do these alone: a parent comes, lifts the baby up and does it with them
    if (why && this.age() < 3 && ['brush', 'shower', 'eat', 'relax'].includes(kind)) return this.busy() ? undefined : this.parentCare(b, s);
    if (why) return this.say(why, '🍼');
    if (this.busy()) return;
    const w2 = (x, z) => b.toWorld(x, z);
    // seated people rest ON the seat: root height = seat top minus the hip height of the current body
    const hips = () => { const pp = P.person; return pp.baseY * 0.62 * pp.form.scale; };
    const snapOf = (sn) => { const [x, z] = w2(sn.x, sn.z); return { x, z, pose: sn.pose, face: sn.face + b.rot * Math.PI / 2, y: (b.def.enter ? FY : 0) + (sn.pose === 'sit' ? Math.max(0, (sn.h ?? 0.43) - hips()) + 0.055 * P.person.form.scale : 0) }; };   // + the thickness of the thighs: they rest ON the seat, not in it
    const takeSeat = () => { const idx = b.freeSeat(s); if (idx < 0) { this.say('Somebody is already sitting there. Try the other seat!', '🪑'); return null; } return { idx, sn: b.seatsOf(s)[idx], claim: { b, s, idx } }; };
    const closed = () => { const st = openStatus(b.def.hours, G.clock); if (!st.open) { this.say(b.def.name + ' is closed. ' + st.text + '.', '🔒'); return true; } return false; };
    switch (kind) {
      case 'bed': return this.sleep(b, s);
      case 'brush':
        return this.timed({ label: 'Brushing teeth', icon: '🪥', secs: 3, hours: 0.1, pose: 'idle', face: b.rot * Math.PI / 2 + Math.PI, effects: { hygiene: 14 }, onDone: () => { this.ev('brush'); G.audio.sfx('brush'); this.say('Sparkling clean teeth!', '✨'); } });
      case 'shower':
        if (!this._careGo) return this.playShower(b, s);   // (a baby is bathed in a parent's arms: the plain version below)
        return this.timed({ label: 'Taking a shower', icon: '🚿', secs: 4.5, hours: 0.35, pose: 'idle', effects: { hygiene: 100, fun: 3 }, onDone: () => { this.ev('shower'); G.audio.sfx('water'); this.say('Fresh and clean!', '🫧'); } });
      case 'toys': return this.playToys(b);
      case 'wardrobe': return G.ui.openWardrobe();
      case 'relax': { const seat = takeSeat(); if (!seat) return; return this.timed({ label: 'Watching TV', icon: '📺', secs: 5, hours: 1, snap: snapOf(seat.sn), claim: seat.claim, effects: { fun: 28, energy: 5 }, onDone: () => { this.ev('play'); } }); }
      case 'snack': return this.snack();
      case 'eat': { const seat = takeSeat(); if (!seat) return; return G.ui.openEat(snapOf(seat.sn), b, seat.claim); }
      case 'cook': return this.cook(b, s);
      case 'clean': return this.cleanDishes();
      case 'shop': if (closed()) return; return G.ui.openShop(s.shop || b.def.shop, b);
      case 'fresh': if (closed()) return; return this.freshPick(b);
      case 'work': if (closed()) return; return this.work(b, s);
      case 'eatout': if (closed()) return; return G.ui.openMenu(s.eat, snapOf(s.snap), b);
      case 'school': if (closed()) return; return this.school(b);
      case 'heal': if (closed()) return; return this.heal(b);
      case 'travel': return G.ui.openMap(s.travel, b);
      case 'businfo': return this.say('Buses run 5:30 AM - 11:30 PM around the loop. Not during thunderstorms!', '🚌');
      case 'park': return this.timed({ label: 'Relaxing by the fountain', icon: '⛲', secs: 4, hours: 0.5, pose: 'idle', effects: { fun: 22, energy: 4 }, onDone: () => { this.ev('park'); this.ev('play'); } });
      case 'bench': return this.timed({ label: 'Resting on the bench', icon: '🪑', secs: 5, hours: 0.5, snap: snapOf(s.snap), effects: { energy: 10, fun: 10 }, onDone: () => { this.ev('park'); this.ev('bench'); } });
      case 'seasonal': return this.seasonal();
      case 'play':
        if (s.ride) return this.playRide(b, s);
        return this.timed({ label: s.label, icon: s.icon, secs: 4, hours: 0.6, pose: 'cheer', effects: { fun: 30, energy: -5 }, onDone: () => { this.ev('play'); this.ev('park'); G.audio.sfx('pop'); } });
      case 'door': return;
      default: return;
    }
  }

  sleep(b, s) {
    const G = this.G, life = G.life, clock = G.clock;
    const night = clock.hour >= 19.5 || clock.hour < 5;
    const baby = life.form === 'baby';
    const doSleep = (toMorning) => {
      const [x, z] = b.toWorld(s.snap.x, s.snap.z);
      const face = b.rot * Math.PI / 2;
      this.sleeping = true; this.sleepingAtHome = b.isHome;
      G.player.setRide(null); G.player.stop(); G.player.mode = 'busy';
      G.player.snap(x, z, { pose: baby ? 'sit' : 'sleep', face, y: FY + (baby ? 0.4 : 0.4) });
      if (baby) G.player.person.setPose('sleep');
      G.audio.sfx('sleep');
      G.ui.fade(true, 0.9, () => {
        const done = () => {
          this.sleeping = false; this.sleepingAtHome = false;
          life.needs.energy = 100; life.addNeed('hunger', -14); life.addNeed('hygiene', -8); life.addNeed('fun', 6);
          this.release();
          G.audio.sfx('wake');
          this.ev('sleep');
          G.ui.fade(false, 1.2);
          const d = clock.date;
          G.ui.celebrate('Good morning, ' + G.save.name + '!', clock.dateStr(), '🌅');
          void d;
        };
        if (toMorning) clock.skipTo(7, 5.5, done);
        else clock.skipHours(2.5, 3, done);
      });
    };
    if (!night && life.needs.energy > 75) return G.ui.choice('Take a nap?', '💤', [{ label: '💤 Nap for 2 hours', fn: () => doSleep(false) }, { label: 'Not now' }]);
    G.ui.choice('Go to sleep?', '🛏️', [
      { label: '🌙 Sleep until morning', fn: () => doSleep(true) },
      { label: '💤 Quick nap (2 hours)', fn: () => doSleep(false) },
      { label: 'Not now' }
    ]);
  }

  playToys(b) {
    const G = this.G;
    const owned = G.save.owned.toys.length;
    this.timed({
      label: 'Playing with toys', icon: '🧸', secs: 4.5, hours: 0.5, pose: 'cheer', effects: { fun: 24, energy: -3 },
      onDone: () => {
        this.ev('play'); G.audio.sfx('pop');
        if (G.life.age < 6) { G.eco.add('coins', 2); G.ui.floatAt(G.player.x, 1.2, G.player.z, '+2 🪙'); }
        if (owned) this.say('Your toys are so much fun!', '🧸');
      }
    });
    void b;
  }

  snack() {
    const G = this.G, inv = G.save.inv;
    if (inv.food > 0) { inv.food--; G.events.emit('inv', 'food'); this.need('hunger', EAT.food.hunger); this.say('Yum! A quick snack.', '🥛'); G.audio.sfx('eat'); this.ev('eat'); }
    else if (inv.fruit > 0) { inv.fruit--; G.events.emit('inv', 'fruit'); this.need('hunger', EAT.fruit.hunger); G.audio.sfx('eat'); this.ev('eat'); this.say('A crunchy bite of fruit.', '🍎'); }
    else this.say('The fridge is empty. Buy groceries at the market!', '🛒');
  }

  // choose an item to eat at the table (called by UI): key in EAT
  eatItem(key, snap, claim) {
    const G = this.G, inv = G.save.inv, ef = EAT[key];
    if (!ef || !(inv[key] > 0)) return;
    inv[key]--; G.events.emit('inv', key);
    const h = G.clock.hour;
    this.timed({
      label: ef.label, icon: RES[key].icon, secs: 3.2, hours: key === 'meal' ? 0.6 : 0.25, snap, claim,
      effects: { hunger: ef.hunger, fun: ef.fun },
      onDone: () => {
        G.audio.sfx('eat'); this.ev('eat');
        if (h < 11) this.ev('breakfast');
        if (key === 'meal' && h >= 17.5 && h < 22) this.ev('dinner');
        if (key === 'meal') { G.save.stats.eaten = (G.save.stats.eaten || 0) + 1; }
        // family dinner: bonds grow when Mum and Dad are around
        if (key === 'meal' && h >= 17.5 && h < 22) { for (const id of ['mum', 'dad']) this.addBond(id, 3); }
      }
    });
  }

  cook(b, s) {
    const G = this.G, inv = G.save.inv;
    const recipes = [
      { id: 'stew', name: 'Veggie stew', icon: '🍲', cost: { veg: 3 }, out: 2 },
      { id: 'salad', name: 'Fruit salad', icon: '🥗', cost: { fruit: 3 }, out: 2 },
      { id: 'meal', name: 'Hearty meal', icon: '🍛', cost: { veg: 2, food: 1 }, out: 3 }
    ].map((r) => Object.assign(r, { ok: canAfford(inv, r.cost) }));
    if (!recipes.some((r) => r.ok)) return this.say('Not enough ingredients. Collect or buy vegetables and fruit!', '🧺');
    G.ui.choice('What shall we cook?', '🍳', recipes.map((r) => ({
      label: r.icon + ' ' + r.name + ' (' + G.eco.costText(r.cost) + ' → ' + r.out + '🍲)', disabled: !r.ok,
      fn: async () => {
        if (!G.eco.spend(r.cost)) return;
        const [x, z] = b.toWorld(s.x, s.y ?? s.z);
        void x; void z;
        const res = await G.mg.run('cook', { name: r.name });
        const n = res.stars >= 3 ? r.out + 1 : res.stars >= 1 ? r.out : Math.max(1, r.out - 1);
        G.eco.add('meal', n);
        G.save.stats.meals = (G.save.stats.meals || 0) + n;
        this.ev('cook');
        G.clock.skipHours(0.8, 1.5);
        this.say('Cooked ' + n + ' meals! ' + '⭐'.repeat(res.stars), '🍲');
        G.audio.sfx('success');
        G.quests.checkGoals();
      }
    })).concat([{ label: 'Cancel' }]));
  }

  async cleanDishes() {
    const G = this.G;
    const res = await G.mg.run('clean', { what: 'dishes' });
    const coins = 4 + res.stars * 2 + G.life.stage.id;
    G.eco.add('coins', coins); G.ui.floatAt(G.player.x, 1.3, G.player.z, '+' + coins + ' 🪙');
    this.need('fun', -2); this.need('hygiene', -3);
    this.ev('clean'); G.clock.skipHours(0.3, 1);
    this.say('Sparkling clean! ' + '⭐'.repeat(res.stars), '🧽');
  }

  async freshPick(b) {
    const G = this.G;
    const res = await G.mg.run('pick', { season: G.clock.season });
    const items = res.items || {};
    let cost = 0;
    for (const k in items) cost += items[k] * 2;
    cost = Math.min(cost, G.eco.coins);
    if (cost) G.eco.spend({ coins: cost });
    let got = 0;
    for (const k in items) got += G.eco.add(k, items[k]);
    this.ev('shop');
    G.audio.sfx('buy');
    this.say('Fresh Pick: ' + got + ' items for ' + cost + '🪙 ' + '⭐'.repeat(res.stars), '🧺');
    G.clock.skipHours(0.4, 1);
    void b;
  }

  async work(b, s) {
    const G = this.G, kind = s.work || b.def.work || 'serve';
    if (G.life.needs.energy < 15) return this.say('You are too tired to work. Get some rest!', '😴');
    const res = await G.mg.run(kind, { name: b.def.name });
    const base = this.shiftPay(kind);
    const pay = Math.max(6, Math.round(base * (0.55 + res.stars * 0.25)));
    G.eco.add('coins', pay);
    G.ui.floatAt(G.player.x, 1.4, G.player.z, '+' + pay + ' 🪙');
    this.need('energy', -14); this.need('hunger', -8); this.need('fun', -4); this.need('hygiene', -5);
    G.save.stats.worked = (G.save.stats.worked || 0) + 1;
    G.save.job.xp = (G.save.job.xp || 0) + 1;
    this.ev('work');
    G.clock.skipHours(3.5, 2.2);
    G.audio.sfx('success');
    this.say('Shift done! Earned ' + pay + '🪙 ' + '⭐'.repeat(res.stars), '💼');
    G.quests.checkGoals();
  }

  async school(b) {
    const G = this.G, a = this.age();
    if (a < 5) return this.say('School starts at age 5!', '🏫');
    if (a >= 20 && b.type === 'school') return this.say('School is for students. Visit the college!', '🎓');
    const res = await G.mg.run('quiz', {});
    const coins = 5 + res.stars * 3;
    G.eco.add('coins', coins);
    G.ui.floatAt(G.player.x, 1.3, G.player.z, '+' + coins + ' 🪙');
    this.need('fun', -4); this.need('energy', -8);
    this.ev('school'); G.clock.skipHours(3, 2.5);
    G.audio.sfx('success');
    this.say('Class finished! ' + '⭐'.repeat(res.stars), '📚');
  }

  heal(b) {
    const G = this.G, cost = b.type === 'hospital' ? 30 : 18;
    if (!G.eco.spend({ coins: cost })) return this.say('A check-up costs ' + cost + '🪙', '🪙');
    this.timed({ label: 'Check-up', icon: '🩺', secs: 4, hours: 1, pose: 'idle', effects: { energy: 40, hygiene: 40, hunger: 15, fun: 8 }, onDone: () => this.say('You feel great!', '💖') });
  }

  seasonal() {
    const G = this.G, season = G.clock.season, fun = SEASONS[season].fun;
    if (season === 'monsoon' && G.weather.wet < 0.25) return this.say('No puddles yet. Wait for the rain!', '☁️');
    const eff = { fun: 26 };
    if (season === 'winter') { eff.energy = 8; eff.fun = 24; }
    this.timed({
      label: fun.label, icon: fun.icon, secs: 4, hours: 0.6, pose: 'cheer', effects: eff,
      onDone: () => {
        this.ev('park'); this.ev('play');
        if (season === 'spring') { G.eco.add('deco', 1); this.say('A lovely bouquet! +1 decor', '💐'); }
        if (season === 'summer') { const c = 8 + Math.floor(Math.random() * 10); G.eco.add('coins', c); this.say('Sold lemonade! +' + c + '🪙', '🍋'); }
        if (season === 'monsoon') this.say('Splash splash! So much fun!', '💦');
        if (season === 'winter') this.say('Warm and toasty by the fire.', '🔥');
        G.audio.sfx(season === 'monsoon' ? 'splash' : 'pop');
      }
    });
  }

  // ---------------- construction site ----------------
  helpBuild(b) {
    const G = this.G;
    if (this.buildCool > 0 || this.busy()) return;
    this.buildCool = 0.35;
    const P = G.player;
    P.yaw = Math.atan2(b.cx - P.x, b.cz - P.z);
    P.person.setPose('work'); setTimeout(() => { if (P.mode !== 'busy') P.person.setPose('idle'); }, 500);
    G.audio.sfx('hammer');
    G.cam.shake(0.12);
    b.world.fx.burst(b.cx + (Math.random() - 0.5) * b.fw * 0.6, 0.6, b.cz + (Math.random() - 0.5) * b.fd * 0.6, 0xf0e0c0, 4, 1.4, 0.6, 3);
    G.build.addProgress(b, 0.045 + 1 / (b.def.time * 2.2));
  }

  // ---------------- resource nodes ----------------
  hitNode(n) {
    const G = this.G, P = G.player;
    if (this.busy() || n.state !== 'ready') return;
    P.yaw = Math.atan2(n.x - P.x, n.z - P.z);
    P.person.setPose('work');
    setTimeout(() => { if (P.mode !== 'busy') P.person.setPose('idle'); }, 420);
    P.setRide(null);
    if (G.life.age < 3) return this.say('You are too little to do that!', '🍼');
    G.world.nodes.hit(n);
    G.save.stats.nodeHits = (G.save.stats.nodeHits || 0) + 1;
  }

  // ---------------- farm plots ----------------
  plotLabel(st) {
    if (!st.crop) return 'Plant seeds';
    const c = CROPS[st.crop];
    if (st.t >= c.secs) return 'Harvest ' + c.name.toLowerCase();
    return c.name + ' growing ' + Math.floor((st.t / c.secs) * 100) + '%' + (st.watered ? '' : ' · tap to water');
  }
  plotIcon(st) { if (!st.crop) return CROP_ICON.empty; const c = CROPS[st.crop]; return st.t >= c.secs ? c.icon : '💧'; }
  usePlot(b, st, x, z) {
    const G = this.G;
    if (this.busy()) return;
    if (G.life.age < 5) return this.say('Farming starts at age 5. Watch the grown-ups!', '🌱');
    if (!st.crop) {
      if (G.save.inv.seed < 1) return this.say('You need seeds! Buy a seed pack at the market.', '🌱');
      const season = G.clock.season, good = SEASONS[season].crops;
      return G.ui.choice('Plant what?', '🌱', Object.keys(CROPS).map((k) => ({
        label: CROPS[k].icon + ' ' + CROPS[k].name + (good.includes(k) ? '  (in season: grows fast)' : '  (slow this season)'),
        fn: () => this.plant(b, st, k, x, z)
      })).concat([{ label: 'Cancel' }]));
    }
    const c = CROPS[st.crop];
    if (st.t >= c.secs) return this.harvest(b, st, x, z);
    if (!st.watered && st.t < c.secs) {
      G.player.person.setPose('work');
      this.timed({ label: 'Watering', icon: '💧', secs: 1.6, pose: 'work', face: Math.atan2(x - G.player.x, z - G.player.z), onDone: () => { st.watered = true; st.t += c.secs * 0.12; G.audio.sfx('water'); this.refreshPlot(b, st, x, z); } });
    } else this.say('The ' + c.name.toLowerCase() + ' is growing. Come back soon!', '🌱');
  }
  plant(b, st, k, x, z) {
    const G = this.G;
    if (G.save.inv.seed < 1) return;
    G.save.inv.seed--; G.events.emit('inv', 'seed');
    st.crop = k; st.t = 0; st.watered = false;
    this.timed({ label: 'Planting', icon: '🌱', secs: 1.8, pose: 'work', face: Math.atan2(x - G.player.x, z - G.player.z), onDone: () => { G.audio.sfx('pop'); this.refreshPlot(b, st, x, z); } });
  }
  harvest(b, st, x, z) {
    const G = this.G, c = CROPS[st.crop];
    const w = b.world;
    this.timed({
      label: 'Harvesting', icon: c.icon, secs: 1.6, pose: 'work', face: Math.atan2(x - G.player.x, z - G.player.z),
      onDone: () => {
        w.nodes.pickups.spawn(c.give, c.n, x, z);
        G.audio.sfx('pickup');
        st.crop = null; st.t = 0; st.watered = false;
        G.save.stats.harvests = (G.save.stats.harvests || 0) + 1;
        this.ev('harvest');
        this.refreshPlot(b, st, x, z);
        G.quests.checkGoals();
      }
    });
  }
  refreshPlot(b, st, x, z) {
    const w = b.world, P = w.props;
    const c = st.crop ? CROPS[st.crop] : null;
    if (!c) { if (st.handle) { P.remove(st.handle); st.handle = null; } return; }
    const p = clamp(st.t / c.secs);
    if (!st.handle) { st.handle = P.add('crop', x, z, { y: 0.2, s: 0.3 }); }
    P.setScale(st.handle, 0.3 + 0.9 * p);
    P.setPartVisible(st.handle, 'cropFruit', p >= 1);
    P.setPartColor(st.handle, 'cropFruit', c.color);
  }
  updatePlots(dtSim) {
    const G = this.G, w = G.world;
    if (!w || !w.buildings) return;
    const boost = G.weather.cropBoost, season = G.clock.season;
    for (const b of w.buildings.values()) {
      if (!b.plotState.length || !b.done) continue;
      b.model.plots.forEach((pl, i) => {
        const st = b.plotState[i];
        if (!st || !st.crop) return;
        const c = CROPS[st.crop];
        if (st.t < c.secs) {
          st.t += dtSim * boost * (SEASONS[season].crops.includes(st.crop) ? 1 : 0.5);
          if (G.weather.cur.rain > 0.3) st.watered = true;
          st._acc = (st._acc || 0) + dtSim;
          if (st._acc > 2 || st.t >= c.secs) { st._acc = 0; const [x, z] = b.toWorld(pl.x, pl.z); this.refreshPlot(b, st, x, z); }
        }
      });
    }
  }

  // ---------------- NPCs ----------------
  bond(id) { return (this.G.save.rel[id] && this.G.save.rel[id].b) || 0; }
  addBond(id, n) { const r = this.G.save.rel[id] || (this.G.save.rel[id] = { b: 0, day: -1 }); r.b = clamp(r.b + n, 0, 100); }
  talk(n) {
    const G = this.G;
    if (this.busy()) return;
    const P = G.player;
    n.talking = 3; n.yaw = Math.atan2(P.x - n.x, P.z - n.z);
    P.yaw = Math.atan2(n.x - P.x, n.z - P.z);
    G.audio.speak(n.age < 13 ? 'child' : n.gender === 'f' ? 'woman' : 'man', { rate: n.age > 60 ? 0.9 : 1 });   // a soft murmur of speech
    const r = G.save.rel[n.id] || (G.save.rel[n.id] = { b: 0, day: -1 });
    const first = r.day !== G.clock.absDay;
    if (first) { r.day = G.clock.absDay; r.b = clamp(r.b + 4, 0, 100); G.save.stats.talks = (G.save.stats.talks || 0) + 1; this.ev('talk'); G.quests.checkGoals(); }
    const lines = G.world.npcs.lines(n);
    let text = lines[Math.floor(Math.random() * lines.length)];
    const pname = G.save.name;
    const wx = G.weather, clock = G.clock;
    if (Math.random() < 0.4) {
      if (wx.cur.rain > 0.4) text = 'Lovely rain, isn\'t it? Don\'t forget your umbrella!';
      else if (clock.hour >= 21 || clock.hour < 5) text = 'It is so late! Everyone should be sleeping.';
      else if (G.festival.current) text = G.festival.current.icon + ' Happy ' + G.festival.current.name + '!';
      else if (wx.id === 'fog') text = 'Watch your step in this fog!';
      else if (clock.dayType === 'sunday') text = 'Sundays are for resting and family.';
    }
    text = text.replace(/\{name\}/g, pname);
    if (first && !text.includes(pname)) text = 'Hello, ' + pname + '! ' + text;
    const hearts = Math.floor(r.b / 20);
    const fam = n.role === 'family';
    // parents look after little ones: feeding (under 13) and bath time (under 6)
    const kid = G.life.age < 13, clockH = G.clock.absDay * 24 + G.clock.hour;
    const canFeed = fam && kid && G.life.needs.hunger < 85, canBath = fam && G.life.age < 6 && G.life.needs.hygiene < 80;
    G.ui.dialog({
      name: n.name, icon: fam ? (n.gender === 'f' ? '👩' : '👨') : n.role === 'child' ? '🧒' : n.role === 'elder' ? '🧓' : '🙂', text,
      meta: '❤'.repeat(hearts) + '♡'.repeat(5 - hearts),
      buttons: [
        canFeed ? { label: G.life.age < 3 ? '🍼 Feed me' : '🍽️ I am hungry', fn: () => this.parentMeal(n, clockH) } : null,
        canBath ? { label: '🛁 Bath time', fn: () => this.parentBath(n) } : null,
        fam ? { label: '🤗 Hug', fn: () => { this.addBond(n.id, 3); this.need('fun', 12); this.need('energy', 4); this.ev('cuddle'); G.audio.sfx('pop'); G.ui.floatAt(P.x, 1.5, P.z, '❤'); } } : null,
        { label: '🎁 Give a gift', fn: () => this.gift(n) },
        { label: 'Bye' }
      ].filter(Boolean)
    });
  }
  parentMeal(n, clockH) {
    const G = this.G, st = G.save.stats;
    if (st.lastFeed !== undefined && clockH - st.lastFeed < 1.5 && clockH >= st.lastFeed) { G.ui.toast(n.name + ': "You just ate, sweetie! Wait a little."', '🍽️'); return; }
    st.lastFeed = clockH;
    const hour = G.clock.hour;
    this.timed({
      label: n.name + ' feeds you', icon: G.life.age < 3 ? '🍼' : '🍽️', secs: 3.2, hours: 0.4, pose: 'eat', face: Math.atan2(n.x - G.player.x, n.z - G.player.z),
      effects: { hunger: 55, fun: 4 },
      onDone: () => { G.audio.sfx('eat'); this.ev('eat'); if (hour < 11) this.ev('breakfast'); this.addBond(n.id, 2); this.say('Yum! All full.', '😋'); }
    });
  }
  parentBath(n) {
    const G = this.G;
    this.timed({
      label: 'Bath time with ' + n.name, icon: '🛁', secs: 4, hours: 0.4, pose: 'cheer', face: Math.atan2(n.x - G.player.x, n.z - G.player.z),
      effects: { hygiene: 100, fun: 6 },
      onDone: () => { G.audio.sfx('water'); this.ev('brush'); this.ev('shower'); this.addBond(n.id, 2); this.say('Splish splash! Squeaky clean.', '🫧'); }
    });
  }
  gift(n) {
    const G = this.G, inv = G.save.inv;
    const k = ['fruit', 'deco', 'food', 'veg'].find((q) => inv[q] > 0);
    if (!k) return this.say('You have nothing to give. Collect fruit or decor!', '🎁');
    inv[k]--; G.events.emit('inv', k);
    this.addBond(n.id, k === 'deco' ? 14 : 8);
    G.ui.floatAt(n.x, 1.6, n.z, '❤ +' + (k === 'deco' ? 14 : 8));
    G.audio.sfx('success');
    this.say(n.name + ' loves your ' + RES[k].name.toLowerCase() + '!', RES[k].icon);
  }

  // ---------------- bus ----------------
  busStop(st) {
    const G = this.G, bus = G.world.bus;
    if (!bus) return;
    if (G.life.age < 5 && false) return;
    if (!G.weather.serviceOk('bus')) return this.say(G.weather.serviceNote('bus'), '⛈️');
    if (bus.canBoard(st)) { if (bus.board(st)) { this.ev('bus'); G.save.stats.trips = (G.save.stats.trips || 0) + 1; G.quests.checkGoals(); } return; }
    if (!bus.bus.running) return this.say('The first bus leaves at 5:30 AM.', '🚌');
    bus.waitingAt = st.id;
    this.say('Waiting for the bus... (about ' + Math.round(bus.eta(st)) + ' seconds)', '⏳');
  }
}
void BUILDINGS; void rotXZ; void FORMS; void TIMETABLE; void SHOPS;
