// Inventory, storage capacity (warehouses), spending and selling.
import { STORE_BASE, RES, SELL } from '../data/items.js';
import { clamp } from '../core/util.js';

export class Economy {
  constructor(G) { this.G = G; }
  get inv() { return this.G.save.inv; }
  get coins() { return this.G.save.inv.coins; }
  cap(key) {
    if (key === 'coins' || key === 'token') return 1e9;
    let c = STORE_BASE;
    const w = this.G.homeWorld;
    if (w) for (const b of w.buildings.values()) if (b.done && b.def.storage) c += b.def.storage * (1 + (b.level - 1) * 0.5);
    return Math.floor(c);
  }
  count(key) { return this.inv[key] || 0; }
  isFull(key) { return key !== 'coins' && (this.inv[key] || 0) >= this.cap(key); }
  // returns the amount actually added
  add(key, n) {
    if (!RES[key]) return 0;
    const cur = this.inv[key] || 0;
    const room = Math.max(0, this.cap(key) - cur);
    const got = key === 'coins' ? n : Math.min(n, room);
    if (got <= 0) return 0;
    this.inv[key] = cur + got;
    if (key === 'coins') this.G.save.stats.earned = (this.G.save.stats.earned || 0) + got;
    this.G.events.emit('inv', key);
    return got;
  }
  can(cost, mul = 1) { for (const k in cost) if ((this.inv[k] || 0) < Math.ceil(cost[k] * mul)) return false; return true; }
  missing(cost, mul = 1) { const m = []; for (const k in cost) if ((this.inv[k] || 0) < Math.ceil(cost[k] * mul)) m.push(k); return m; }
  spend(cost, mul = 1) {
    if (!this.can(cost, mul)) return false;
    for (const k in cost) this.inv[k] -= Math.ceil(cost[k] * mul);
    this.G.events.emit('inv', 'spend');
    return true;
  }
  sell(key, n) {
    const have = this.inv[key] || 0, price = SELL[key] || 0;
    n = Math.min(n, have);
    if (n <= 0 || !price) return 0;
    this.inv[key] -= n;
    this.inv.coins += n * price;
    this.G.events.emit('inv', key);
    return n * price;
  }
  costText(cost, mul = 1) {
    return Object.keys(cost).map((k) => RES[k].icon + Math.ceil(cost[k] * mul)).join(' ');
  }
}
void clamp;
