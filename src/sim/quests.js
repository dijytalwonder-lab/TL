// Daily routine checklist (changes with life stage and weekday / weekend) + long-term life goals.
import { clamp } from '../core/util.js';

// task templates: ev = event name that progresses it
const T = {
  cuddle: { icon: '🤗', text: 'Cuddle with Mum or Dad', ev: 'cuddle', n: 2 },
  eat: { icon: '🍽️', text: 'Eat something', ev: 'eat', n: 1 },
  breakfast: { icon: '🥣', text: 'Have breakfast', ev: 'breakfast', n: 1 },
  play: { icon: '🧸', text: 'Play and have fun', ev: 'play', n: 2 },
  sleep: { icon: '🛏️', text: 'Go to bed at night', ev: 'sleep', n: 1 },
  brush: { icon: '🪥', text: 'Brush your teeth', ev: 'brush', n: 1 },
  shower: { icon: '🚿', text: 'Take a shower', ev: 'shower', n: 1 },
  school: { icon: '🏫', text: 'Go to school', ev: 'school', n: 1 },
  clean: { icon: '🧽', text: 'Do a chore (wash dishes)', ev: 'clean', n: 1 },
  work: { icon: '💼', text: 'Finish a work shift', ev: 'work', n: 1 },
  shop: { icon: '🛒', text: 'Visit the market', ev: 'shop', n: 1 },
  cook: { icon: '🍳', text: 'Cook a meal', ev: 'cook', n: 1 },
  friend: { icon: '💬', text: 'Chat with 2 neighbours', ev: 'talk', n: 2 },
  park: { icon: '🌳', text: 'Spend time at the park', ev: 'park', n: 1 },
  dinner: { icon: '🍲', text: 'Eat dinner with the family', ev: 'dinner', n: 1 },
  restaurant: { icon: '🍽️', text: 'Eat out at a café or restaurant', ev: 'eatout', n: 1 },
  collect: { icon: '🪵', text: 'Collect 6 resources', ev: 'collected', n: 6 },
  build: { icon: '🏗️', text: 'Build or upgrade something', ev: 'built', n: 1 },
  farm: { icon: '🌾', text: 'Harvest a crop', ev: 'harvest', n: 1 },
  bus: { icon: '🚌', text: 'Ride the bus', ev: 'bus', n: 1 },
  // --- baby (0-2): everything happens with Mum and Dad ---
  babymeal: { icon: '🍼', text: 'Have a meal with Mum or Dad', ev: 'eat', n: 1 },
  babybrush: { icon: '🪥', text: 'Brush your teeth with Mum or Dad', ev: 'brush', n: 1 },
  bath: { icon: '🛁', text: 'Bath time with Mum or Dad', ev: 'shower', n: 1 },
  nap: { icon: '😴', text: 'Take a nap in your crib', ev: 'sleep', n: 1 },
  toys: { icon: '🧸', text: 'Play with your toys', ev: 'play', n: 2 },
  babytv: { icon: '📺', text: 'Watch TV on the sofa', ev: 'play', n: 1 },
  // --- toddler (3-5) ---
  hug: { icon: '🤗', text: 'Give Mum or Dad a hug', ev: 'cuddle', n: 1 },
  hello: { icon: '👋', text: 'Say hello to a neighbour', ev: 'talk', n: 1 },
  swing: { icon: '🎠', text: 'Play on the swing or slide', ev: 'ride', n: 1 },
  // --- child (6-12) ---
  playground: { icon: '🛝', text: 'Swing, slide and seesaw (2 rides)', ev: 'ride', n: 2 },
  // --- teen (13-19) ---
  bike: { icon: '🚲', text: 'Go for a bike ride', ev: 'bike', n: 1 },
  // --- young adult (20-34) ---
  drive: { icon: '🚗', text: 'Take your car for a drive', ev: 'drive', n: 1 },
  // --- golden years (60+) ---
  rest: { icon: '🪑', text: 'Rest on a park bench', ev: 'bench', n: 1 }
};

// every age band has its own routine (weekday / Saturday / Sunday): a baby does things WITH its parents, a toddler plays and says hello, a child goes to school and does chores,
// a teen studies, works and rides a bike, a young adult works, shops and drives, the family years are about cooking, dinner and building, golden years are about rest, friends and the garden
export function bandOf(age, stageId) { return age < 3 ? 'baby' : age < 6 ? 'toddler' : age < 13 ? 'child' : ['', '', 'teen', 'young', 'family', 'golden'][stageId] || 'golden'; }
function listFor(age, stageId, dayType) {
  const wd = dayType === 'weekday', sat = dayType === 'saturday';
  switch (bandOf(age, stageId)) {
    case 'baby': return wd ? ['cuddle', 'babybrush', 'babymeal', 'toys', 'bath', 'nap'] : ['cuddle', 'babymeal', 'toys', 'babytv', 'bath', 'nap'];
    case 'toddler': return wd ? ['hug', 'brush', 'eat', 'swing', 'hello', 'sleep'] : ['hug', 'eat', 'toys', 'swing', 'hello', 'sleep'];
    case 'child': return wd ? ['brush', 'eat', 'school', 'clean', 'playground', 'sleep'] : sat ? ['eat', 'park', 'farm', 'friend', 'playground', 'sleep'] : ['eat', 'park', 'cook', 'friend', 'sleep'];
    case 'teen': return wd ? ['shower', 'eat', 'school', 'work', 'bike', 'sleep'] : sat ? ['shower', 'eat', 'shop', 'bike', 'friend', 'sleep'] : ['eat', 'park', 'friend', 'collect', 'sleep'];
    case 'young': return wd ? ['shower', 'eat', 'work', 'shop', 'cook', 'sleep'] : sat ? ['shower', 'shop', 'cook', 'restaurant', 'build', 'sleep'] : ['eat', 'park', 'friend', 'farm', 'drive', 'sleep'];
    case 'family': return wd ? ['shower', 'eat', 'work', 'cook', 'dinner', 'sleep'] : sat ? ['shop', 'cook', 'dinner', 'build', 'sleep'] : ['park', 'restaurant', 'dinner', 'friend', 'sleep'];
    default: return wd ? ['eat', 'rest', 'friend', 'farm', 'cook', 'sleep'] : ['eat', 'rest', 'friend', 'dinner', 'park', 'sleep'];
  }
}

export const GOALS = [
  { id: 'g_collect', icon: '🪵', text: 'Collect 30 resources', stat: 'collected', n: 30, reward: { coins: 40 } },
  { id: 'g_build1', icon: '🏗️', text: 'Build your first building', stat: 'built', n: 1, reward: { coins: 60, wood: 5 } },
  { id: 'g_build5', icon: '🏘️', text: 'Build 5 things', stat: 'built', n: 5, reward: { coins: 150, brick: 6 } },
  { id: 'g_work', icon: '💼', text: 'Finish 5 work shifts', stat: 'worked', n: 5, reward: { coins: 90 } },
  { id: 'g_meal', icon: '🍲', text: 'Cook 5 meals', stat: 'meals', n: 5, reward: { coins: 70, seed: 4 } },
  { id: 'g_trip', icon: '🧭', text: 'Take 3 trips', stat: 'trips', n: 3, reward: { coins: 120 } },
  { id: 'g_days', icon: '📅', text: 'Play for 7 days', stat: 'daysPlayed', n: 7, reward: { coins: 100, mat: 3 } },
  { id: 'g_friends', icon: '💞', text: 'Chat with neighbours 10 times', stat: 'talks', n: 10, reward: { coins: 80 } },
  { id: 'g_harvest', icon: '🌾', text: 'Harvest 8 crops', stat: 'harvests', n: 8, reward: { coins: 80, seed: 4 } }
];

export class Quests {
  constructor(G) {
    this.G = G; this.tasks = []; this.band = '';
    if (G.events) G.events.on('birthday', () => { const b = bandOf(G.life.age, G.life.stage.id); if (this.band && b !== this.band) this.roll(false); });   // a new age band brings a new routine
  }
  get data() { return this.G.save.quests; }
  load() { if (this.data.day !== this.G.clock.absDay || !this.tasks.length) this.roll(this.data.day === this.G.clock.absDay); }
  // build today's list; keep progress when reloading the same day
  roll(keep) {
    const G = this.G, d = this.data;
    this.band = bandOf(G.life.age, G.life.stage.id);
    const ids = listFor(G.life.age, G.life.stage.id, G.clock.dayType);
    const prev = keep ? d.done : {};
    this.tasks = ids.map((k) => Object.assign({ id: k, p: prev[k] || 0 }, T[k]));
    if (!keep) {
      // yesterday's streak counts only when all tasks were done
      d.done = {};
      d.claimed = false;
    }
    d.day = G.clock.absDay;
    G.events.emit('quests');
  }
  newDay() {
    const d = this.data, all = this.tasks.length && this.tasks.every((t) => t.p >= t.n);
    d.streak = all ? (d.streak || 0) + 1 : 0;
    this.G.save.stats.daysPlayed = (this.G.save.stats.daysPlayed || 0) + 1;
    this.roll(false);
  }
  event(ev, n = 1) {
    const G = this.G, d = this.data;
    let changed = false;
    for (const t of this.tasks) {
      if (t.ev !== ev || t.p >= t.n) continue;
      if (ev === 'breakfast' && G.clock.hour > 11) continue;
      t.p = Math.min(t.n, t.p + n); d.done[t.id] = t.p; changed = true;
      if (t.p >= t.n) {
        const reward = 6 + G.life.stage.id * 3;
        G.eco.add('coins', reward);
        G.ui.toast('Task done: ' + t.text + '  +' + reward + '🪙', t.icon);
        G.audio.sfx('success');
      }
    }
    if (changed) {
      G.events.emit('quests');
      if (this.tasks.every((t) => t.p >= t.n) && !d.claimed) {
        d.claimed = true;
        const bonus = 30 + G.life.stage.id * 10 + (d.streak || 0) * 5;
        G.eco.add('coins', bonus);
        G.ui.celebrate('Daily routine complete!', '+' + bonus + ' 🪙 bonus' + (d.streak ? '  ·  🔥 ' + (d.streak + 1) + ' day streak' : ''), '🌟');
      }
    }
  }
  // goals
  stat(k) { return this.G.save.stats[k] || 0; }
  goalState(g) { const done = !!this.data.goals[g.id]; return { done, p: Math.min(g.n, this.stat(g.stat)), n: g.n }; }
  checkGoals() {
    for (const g of GOALS) {
      if (this.data.goals[g.id]) continue;
      if (this.stat(g.stat) >= g.n) {
        this.data.goals[g.id] = true;
        for (const k in g.reward) this.G.eco.add(k, g.reward[k]);
        this.G.ui.celebrate('Goal reached!', g.text, g.icon);
        this.G.audio.sfx('success');
      }
    }
  }
}
void clamp;
