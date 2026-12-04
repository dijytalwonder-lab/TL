// Interaction registry: anything the player can walk up to (or tap) registers an entry here.
// Entry: { id, owner, x, z, r, label, icon, kind, enabled(), run(), pos() (dynamic position), pri, data }
export class Interact {
  constructor(G) {
    this.G = G;
    this.map = new Map();
    this.seq = 1;
    this._tmp = {};
    this.scope = 'home';   // entries belong to a world scope ('home' | 'dest'); only the active scope is visible
  }
  removeScope(scope) { for (const [k, it] of this.map) if (it.scope === scope) this.map.delete(k); }
  add(it) {
    it.id = it.id || 'i' + this.seq++;
    it.scope = this.scope;
    it.r = it.r ?? 1.1;
    it.pri = it.pri ?? 0;
    this.map.set(it.id, it);
    return it;
  }
  remove(id) { this.map.delete(id); }
  removeOwner(owner) { for (const [k, it] of this.map) if (it.owner === owner) this.map.delete(k); }
  clear() { this.map.clear(); }
  position(it) { if (it.pos) { const p = it.pos(); return p; } return it; }
  isEnabled(it) { return it.enabled ? !!it.enabled() : true; }
  labelOf(it) { return typeof it.label === 'function' ? it.label() : it.label; }
  iconOf(it) { return typeof it.icon === 'function' ? it.icon() : it.icon; }

  // best candidate near (px,pz): closest by distance minus priority bonus
  nearest(px, pz, maxExtra = 0) {
    let best = null, bd = 1e9;
    for (const it of this.map.values()) {
      if (it.scope !== this.scope) continue;
      if (it.hidden && it.hidden()) continue;
      const p = this.position(it);
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d > it.r + maxExtra) continue;
      if (!this.isEnabled(it) && !it.showDisabled) continue;
      const score = d - it.pri * 0.6;
      if (score < bd) { bd = score; best = it; }
    }
    return best;
  }
  // tap picking in screen space: returns nearest interactable whose projected anchor is within `px` pixels
  pick(sx, sy, cam, px = 54) {
    let best = null, bd = px;
    for (const it of this.map.values()) {
      if (it.scope !== this.scope) continue;
      if (it.hidden && it.hidden()) continue;
      if (it.noTap) continue;
      const p = this.position(it);
      const s = cam.project(p.x, (it.tapY ?? 0.7), p.z, this._tmp);
      if (!s) continue;
      const d = Math.hypot(s.x - sx, s.y - sy) - it.pri * 4;
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
}
