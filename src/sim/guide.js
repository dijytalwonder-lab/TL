// The task guide: a bobbing arrow (with a ring on the ground) over the thing you have to use for the task you picked (by default the first unfinished one),
// a label that says which task it is, an arrow at the edge of the screen pointing the way when the target is off-screen, and "how to" hints for the Tasks panel.
import * as THREE from 'three';
import { Save } from '../core/save.js';
import { openStatus } from './schedule.js';
import { clamp } from '../core/util.js';

// what to tap for each kind of task
export const HOW = {
  eat: 'Walk to the table and tap it, then choose something to eat. Hungry? The fridge has snacks.',
  breakfast: 'Eat before 11:00: tap the table or the fridge at home.',
  dinner: 'Eat dinner at the table between 17:30 and 22:00, ideally when Mum and Dad are home.',
  brush: 'Tap the sink in the bathroom to brush your teeth.',
  shower: 'Tap the shower in the bathroom.',
  sleep: 'Tap your bed 🛏️ in the evening. Sleeping skips to the next morning.',
  play: 'Tap your toys, or sit on the sofa and watch TV.',
  ride: 'Go to the playground and tap the swing, the slide or the seesaw.',
  park: 'Walk to the park and tap the fountain or a bench.',
  bench: 'Walk to the park and tap a bench to sit and rest.',
  school: 'On a weekday morning go to the school and tap the 📚 class spot at its door.',
  work: 'Walk to the market or the café and tap the 💼 work spot. It opens during shop hours.',
  shop: 'Walk to the market and tap the 🛒 counter.',
  cook: 'Tap the stove in your kitchen and play the cooking game.',
  clean: 'Tap the sink in the kitchen to wash the dishes.',
  eatout: 'Go to the café or restaurant and tap a table.',
  harvest: 'Tap a ready crop on the farm. No crop yet? Tap an empty plot to plant seeds.',
  talk: 'Walk up to a neighbour and tap them to chat.',
  cuddle: 'Tap Mum or Dad and choose Hug.',
  bus: 'Walk to a bus stop and tap it, then ride to another stop.',
  collected: 'Tap trees and rocks to chop or mine them, then walk over what drops.',
  built: 'Tap the 🏗️ Build button, pick a building or decoration and place it.',
  bike: 'Tap the bike button on the right of the screen to hop on your bike.',
  drive: 'Tap the car button on the right of the screen, then stay on the roads.'
};
const KINDS = {
  eat: ['eat', 'snack', 'cook'], breakfast: ['eat', 'snack', 'cook'], dinner: ['eat'], brush: ['brush'], shower: ['shower'], sleep: ['bed'], play: ['toys', 'relax', 'play'], ride: ['play'],
  park: ['park', 'bench', 'seasonal', 'play'], bench: ['bench'], school: ['school'], work: ['work'], shop: ['shop'], cook: ['cook'], clean: ['clean'], eatout: ['eatout'], harvest: ['plot'], bus: ['busstop']
};

export class Guide {
  constructor(G) {
    this.G = G; this.taskId = ''; this.t = 0; this.cache = null; this.cacheT = 0;
    this.group = new THREE.Group(); this.group.visible = false; G.scene.add(this.group);
    const col = 0x24d6bf, mat = (o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: col, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }, o));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 12), mat()); cone.rotation.x = Math.PI; cone.position.y = 0.31;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 8), mat()); shaft.position.y = 0.9;
    this.arrow = new THREE.Group(); this.arrow.add(cone, shaft);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 28).rotateX(-Math.PI / 2), mat({ opacity: 0.8, side: THREE.DoubleSide }));
    cone.renderOrder = shaft.renderOrder = this.ring.renderOrder = 50;
    this.group.add(this.arrow, this.ring);
    this.el = document.createElement('div'); this.el.className = 'guide';
    this.el.innerHTML = '<div class="gl"></div><div class="ge"><i>▲</i><b></b></div>';
    G.ui.root.appendChild(this.el);
    this.gl = this.el.querySelector('.gl'); this.ge = this.el.querySelector('.ge'); this.gi = this.ge.querySelector('i'); this.gb = this.ge.querySelector('b');
    this._v = new THREE.Vector3();
  }
  get enabled() { return Save.settings.guide !== false; }
  how(task) { return HOW[task.ev] || ''; }
  // the task being guided: the one the player picked while it is unfinished, otherwise the first unfinished one
  task() {
    const T = this.G.quests.tasks;
    return T.find((t) => t.id === this.taskId && t.p < t.n) || T.find((t) => t.p < t.n) || null;
  }
  select(id) {
    const t = this.G.quests.tasks.find((q) => q.id === id); if (!t) return;
    this.taskId = id; this.cache = null; this.cacheT = 0;
    if (!this.enabled) { Save.settings.guide = true; Save.saveSettings(); }
    this.G.ui.toast(t.icon + ' ' + t.text + ': ' + (HOW[t.ev] || 'follow the arrow'), '📍');
  }
  // where to go for a task: { x, z, y, label } (x / z may be live getters for people), or null when there is nothing to point at
  resolve(task) {
    const G = this.G, w = G.world, P = G.player, I = G.interact, ev = task.ev;
    if (!w || w !== G.homeWorld) return null;
    const cands = [];
    if (ev === 'talk' || ev === 'cuddle') {
      const all = w.npcs ? w.npcs.list.filter((n) => !n.hidden && (ev === 'talk' || n.role === 'family')) : [];
      const fresh = all.filter((n) => ev === 'cuddle' || (G.save.rel[n.id] || {}).day !== G.clock.absDay);
      for (const n of (fresh.length ? fresh : all)) cands.push({ get x() { return n.x; }, get z() { return n.z; }, y: 2.1, label: n.name, pen: 0 });
    } else if (ev === 'collected') {
      if (w.nodes) for (const n of w.nodes.list) if (n.state === 'ready' && ['tree', 'pine', 'rock', 'bush', 'ore', 'palm'].includes(n.kind)) cands.push({ x: n.x, z: n.z, y: 2.0, label: 'Gather here', pen: 0 });
    } else if (KINDS[ev]) {
      for (const it of I.map.values()) {
        if (it.scope !== I.scope || !KINDS[ev].includes(it.kind)) continue;
        let p; try { p = I.position(it); } catch { continue; }
        let pen = 0;
        const b = it.owner && it.owner.def && it.owner.world ? it.owner : null;
        if (b && b.def.hours && b.def.hours !== 'always' && !openStatus(b.def.hours, G.clock).open) pen += 600;      // closed: only if nothing else
        if (ev === 'harvest' && it.plot && it.plot.crop) pen -= 200;                                               // a crop to pick comes first
        let label = ''; try { label = I.labelOf(it); } catch { label = ''; }
        cands.push({ x: p.x, z: p.z, y: 2.0, label, pen });
      }
    } else return null;
    let best = null, bd = 1e9;
    for (const c of cands) { const d = Math.hypot(c.x - P.x, c.z - P.z) + c.pen; if (d < bd) { bd = d; best = c; } }
    return best;
  }
  canShow() {
    const G = this.G, P = G.player;
    return this.enabled && G.mode === 'play' && !G.ui.modalOpen && !G.act.busy() && !G.build.active && P.mode !== 'bus' && G.world === G.homeWorld;
  }
  hide() { if (this.group.visible) this.group.visible = false; this.gl.style.display = 'none'; this.ge.style.display = 'none'; }
  update(dt) {
    if (!this.canShow()) return this.hide();
    const G = this.G, P = G.player, task = this.task();
    if (!task) return this.hide();
    this.t += dt; this.cacheT -= dt;
    if (!this.cache || this.cache.task !== task || this.cacheT <= 0) { this.cacheT = 0.4; this.cache = { task, c: this.resolve(task) }; }
    const c = this.cache.c;
    if (!c) return this.hide();
    const gy = G.world.groundY(c.x, c.z), k = clamp(G.cam.dist / 22, 0.8, 2.4);
    this.group.visible = true;
    this.group.position.set(c.x, gy, c.z);
    this.arrow.scale.setScalar(k);
    this.arrow.position.y = (c.y || 2) * Math.min(k, 1.5) + Math.sin(this.t * 4) * 0.15 * k;
    this.ring.scale.setScalar(k * (1 + 0.12 * Math.sin(this.t * 5)));
    // screen position of the arrow tip
    const v = this._v.set(c.x, gy + (c.y || 2) * 0.6, c.z).project(G.camera);
    const W = G.ui.root.clientWidth || window.innerWidth, H = G.ui.root.clientHeight || window.innerHeight;
    const behind = v.z > 1;
    let sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
    const m = 46, top = 104, bot = 86, near = Math.hypot(c.x - P.x, c.z - P.z) < 2.4;   // safe area: below the HUD cards, above the toasts and buttons
    const vg = (this._v2 = this._v2 || new THREE.Vector3()).set(c.x, gy + 0.1, c.z).project(G.camera);   // the ring on the floor decides whether the target is on screen
    const rx = (vg.x * 0.5 + 0.5) * W, ry = (-vg.y * 0.5 + 0.5) * H;
    const on = !behind && rx > m && rx < W - m && ry > top && ry < H - bot;
    if (on) {
      this.ge.style.display = 'none';
      const low = sy - 26 * k < top;   // the arrow tip is up under the HUD: put the label under the floor ring instead
      this.gl.style.display = 'block'; this.gl.style.left = rx + 'px'; this.gl.style.top = (low ? ry + 20 * k : sy - 26 * k) + 'px'; this.gl.style.transform = low ? 'translate(-50%, 0)' : 'translate(-50%, -100%)';
      this.gl.textContent = task.icon + ' ' + (near && c.label ? 'Tap: ' + c.label : task.text);
    } else {
      this.gl.style.display = 'none';
      let dx = sx - W / 2, dy = sy - H / 2;
      if (behind) { dx = -dx; dy = -dy; }
      const len = Math.hypot(dx, dy) || 1, f = Math.min((W / 2 - m) / Math.max(Math.abs(dx), 1e-3), (dy < 0 ? H / 2 - top : H / 2 - bot) / Math.max(Math.abs(dy), 1e-3));
      sx = W / 2 + dx * f; sy = H / 2 + dy * f;
      this.ge.style.display = 'flex'; this.ge.style.left = sx + 'px'; this.ge.style.top = sy + 'px';
      this.gi.style.transform = 'rotate(' + Math.atan2(dx / len, -dy / len) + 'rad)';
      this.gb.textContent = task.icon + ' ' + Math.round(Math.hypot(c.x - P.x, c.z - P.z)) + ' m';
    }
  }
}
