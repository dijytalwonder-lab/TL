// localStorage persistence (wrapped in try/catch: private mode / blocked storage must not crash the game).
const KEY = 'tinylife.save.v1';

export function defaultSettings() {
  return {
    quality: 'auto',      // auto | low | med | high
    tilt: 1,              // tilt-shift strength 0..1
    music: 0.6, sfx: 0.8, ambience: 0.7,
    guide: true,          // arrow + label that point at the thing to use for the chosen daily task
    dayMinutes: 18,       // real minutes per game day (user spec: 15-20 by default)
    lifePace: 90,         // real seconds per age-year (0 = frozen)
    speed: 1,             // 1 | 2 | 4
    h24: false,
    haptics: true,
    fps: 60               // 60 | 30 (battery saver)
  };
}

export function newGameData(opts = {}) {
  return {
    v: 1,
    name: opts.name || 'Aarav',
    gender: opts.gender || 'm',
    skin: opts.skin ?? 1,
    created: Date.now(),
    life: { age: opts.age ?? 0, birthdays: 0 },
    needs: { energy: 90, hunger: 85, hygiene: 85, fun: 80 },
    inv: { coins: 120, wood: 0, stone: 0, brick: 0, metal: 0, mat: 0, veg: 0, fruit: 0, food: 2, meal: 0, seed: 3, deco: 0, token: 0 },
    clock: { absDay: 0, hour: 6.5 },
    weather: { id: 'sunny', next: 'sunny', timer: 3, wet: 0 },
    world: { current: 'home', tier: 1, buildings: null, roads: [], decor: [], nextId: 1 },
    quests: { day: -1, done: {}, goals: {}, streak: 0 },
    rel: {},
    owned: { umbrella: true, outfits: ['sky'], hats: [], toys: [], decor: [] },
    outfit: { shirt: 'sky', hat: '' },
    visited: { home: true },
    stats: { collected: 0, built: 0, trips: 0, worked: 0, meals: 0, daysPlayed: 0 },
    festival: { year: -1, collected: {}, items: [] },
    travel: { lm: {}, ch: {} },
    job: { id: '', xp: 0 },
    settings: defaultSettings(),
    unlocked: {},
    tutorial: {}
  };
}

export const Save = {
  data: null,
  settings: defaultSettings(),
  hasSave() { try { return !!localStorage.getItem(KEY); } catch { return false; } },
  loadSettings() {
    try {
      const raw = localStorage.getItem(KEY + '.settings');
      if (raw) this.settings = Object.assign(defaultSettings(), JSON.parse(raw));
    } catch { /* ignore */ }
    return this.settings;
  },
  saveSettings() { try { localStorage.setItem(KEY + '.settings', JSON.stringify(this.settings)); } catch { /* ignore */ } },
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== 1) return null;
      const base = newGameData();
      // shallow-merge each section so new fields added later get defaults
      for (const k of Object.keys(base)) {
        if (d[k] === undefined) d[k] = base[k];
        else if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) d[k] = Object.assign({}, base[k], d[k]);
      }
      this.data = d;
      return d;
    } catch { return null; }
  },
  create(opts) { this.data = newGameData(opts); return this.data; },
  save() {
    if (!this.data) return;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
  },
  // a save that cannot be read: keep the raw text under a .corrupt key (for recovery) and start clean
  quarantine() { try { const raw = localStorage.getItem(KEY); if (raw) localStorage.setItem(KEY + '.corrupt', raw); localStorage.removeItem(KEY); } catch { /* ignore */ } this.data = null; },
  wipe() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } this.data = null; }
};
