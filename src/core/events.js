// Tiny event bus used to decouple systems (activities -> quests, clock -> world, etc.).
export class Events {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name).add(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) { const s = this.map.get(name); if (s) s.delete(fn); }
  emit(name, data) {
    const s = this.map.get(name);
    if (!s) return;
    for (const fn of Array.from(s)) {
      try { fn(data); } catch (e) { console.error('[event ' + name + ']', e); }
    }
  }
}
