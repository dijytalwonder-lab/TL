// Calendar festivals (user spec 11-F). Decorations are built by world/festivalDecor.js from the `decor` recipe list.
import { START_UTC } from './clock.js';

export const FESTIVALS = [
  {
    id: 'newyear', name: 'New Year', icon: '🎆', m: 0, d: 1, eve: true,
    decor: ['bunting', 'lights', 'fireworks'], palette: [0xffd23f, 0xff5d8f, 0x4ecdc4, 0xffffff],
    token: { icon: '✨', name: 'Sparklers' }, note: 'Midnight fireworks light up the sky!',
    items: [{ id: 'ny_hat', name: 'Party hat', icon: '🥳', cost: 3 }, { id: 'ny_pop', name: 'Confetti popper', icon: '🎉', cost: 4 }, { id: 'ny_clock', name: 'Golden clock', icon: '🕛', cost: 6 }]
  },
  {
    id: 'colours', name: 'Festival of Colours', icon: '🎨', m: 2, d: 14, eve: false,
    decor: ['bunting', 'balloons'], palette: [0xff4f9a, 0xffd23f, 0x35c6f4, 0x7bdc5a, 0xb36bff],
    token: { icon: '🎨', name: 'Colour pots' }, note: 'The streets burst with colour!',
    items: [{ id: 'co_pot', name: 'Paint pot', icon: '🪣', cost: 3 }, { id: 'co_kite', name: 'Rainbow kite', icon: '🪁', cost: 4 }, { id: 'co_flag', name: 'Colour banner', icon: '🚩', cost: 6 }]
  },
  {
    id: 'cityday', name: 'City Day', icon: '🏙️', m: 4, d: 1, eve: false,
    decor: ['bunting', 'balloons', 'flags'], palette: [0xe94f4f, 0xffffff, 0x3b82d8, 0xffc93c],
    token: { icon: '🏅', name: 'City badges' }, note: 'The whole city celebrates its birthday.',
    items: [{ id: 'cd_badge', name: 'City badge', icon: '🎖️', cost: 3 }, { id: 'cd_cake', name: 'City cake', icon: '🍰', cost: 4 }, { id: 'cd_statue', name: 'Mini statue', icon: '🗿', cost: 6 }]
  },
  {
    id: 'monsoon', name: 'Monsoon Fair', icon: '☔', m: 7, d: 15, eve: false,
    decor: ['lights', 'umbrellas'], palette: [0x35c6f4, 0xffd23f, 0xff6b81, 0x7bdc5a],
    token: { icon: '🌂', name: 'Umbrella tickets' }, note: 'Colourful umbrellas and street snacks!',
    items: [{ id: 'mf_umb', name: 'Rainbow umbrella', icon: '🌂', cost: 3 }, { id: 'mf_boat', name: 'Paper boat', icon: '⛵', cost: 4 }, { id: 'mf_frog', name: 'Lucky frog', icon: '🐸', cost: 6 }]
  },
  {
    id: 'harvest', name: 'Harvest Festival', icon: '🌾', m: 9, d: 20, eve: false,
    decor: ['bunting', 'pumpkins'], palette: [0xf08a1c, 0xe5b93c, 0x8b5a2b, 0xc8402b],
    token: { icon: '🌽', name: 'Golden corn' }, note: 'Thank the fields for a bountiful year.',
    items: [{ id: 'hf_sheaf', name: 'Wheat sheaf', icon: '🌾', cost: 3 }, { id: 'hf_pie', name: 'Pumpkin pie', icon: '🥧', cost: 4 }, { id: 'hf_scare', name: 'Scarecrow', icon: '🧑‍🌾', cost: 6 }]
  },
  {
    id: 'lights', name: 'Festival of Lights', icon: '🪔', m: 10, d: 12, eve: false,
    decor: ['lanterns', 'lights', 'fireworks'], palette: [0xffb320, 0xff6a3d, 0xff3d7f, 0xffe27a],
    token: { icon: '🪔', name: 'Little lamps' }, note: 'Thousands of tiny lamps glow in the dark.',
    items: [{ id: 'fl_diya', name: 'Clay lamp', icon: '🪔', cost: 3 }, { id: 'fl_sweet', name: 'Sweet box', icon: '🍬', cost: 4 }, { id: 'fl_lantern', name: 'Sky lantern', icon: '🏮', cost: 6 }]
  },
  {
    id: 'christmas', name: 'Christmas', icon: '🎄', m: 11, d: 25, eve: true,
    decor: ['tree', 'lights', 'bunting'], palette: [0xd8392b, 0x2f9e4f, 0xffd23f, 0xffffff],
    token: { icon: '🎁', name: 'Gift tags' }, note: 'A glittering tree stands in the park.',
    items: [{ id: 'xm_star', name: 'Tree star', icon: '🌟', cost: 3 }, { id: 'xm_sock', name: 'Stocking', icon: '🧦', cost: 4 }, { id: 'xm_bear', name: 'Snow bear', icon: '🧸', cost: 6 }]
  }
];

// festival active right now (the day itself, plus the evening before for `eve` festivals)
export function activeFestival(clock) {
  const d = clock.date;
  for (const f of FESTIVALS) {
    if (f.m === d.month && f.d === d.day) return f;
  }
  if (clock.hour >= 18) {
    const nd = new Date(START_UTC + (clock.absDay + 1) * 86400000);
    for (const f of FESTIVALS) if (f.eve && f.m === nd.getUTCMonth() && f.d === nd.getUTCDate()) return f;
  }
  return null;
}

// festival for a given calendar cell (month grid)
export function festivalOn(month, day) { return FESTIVALS.find((f) => f.m === month && f.d === day) || null; }

export function upcomingFestival(clock) {
  const today = START_UTC + clock.absDay * 86400000;
  const y = clock.date.year;
  let best = null;
  for (const f of FESTIVALS) {
    let t = Date.UTC(y, f.m, f.d);
    if (t < today) t = Date.UTC(y + 1, f.m, f.d);
    const days = Math.round((t - today) / 86400000);
    if (!best || days < best.days) best = { f, days };
  }
  return best;
}

export function festivalYearKey(clock) { return clock.date.year; }
