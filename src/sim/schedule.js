// Schedules: shop opening hours, transport timetables and NPC daily routines (user spec 11-C).
import { fmtHour } from './clock.js';
import { wrap } from '../core/util.js';

// hours: { weekday:[open,close], saturday:[..], sunday:[..]|null } or 'always'
export function openStatus(hours, clock) {
  if (!hours || hours === 'always') return { open: true, always: true, text: 'Open 24 hours' };
  const h24 = false;
  const t = clock.hour;
  const win = hours[clock.dayType];
  if (win && t >= win[0] && t < win[1]) return { open: true, closesAt: win[1], text: 'Open until ' + fmtHour(win[1] % 24, h24) };
  if (win && t < win[0]) return { open: false, opensAt: win[0], text: 'Opens at ' + fmtHour(win[0], h24) };
  // closed for today: report the next opening day
  const order = ['weekday', 'saturday', 'sunday'];
  const next = clock.weekday === 6 ? 'weekday' : clock.weekday === 4 ? 'saturday' : clock.weekday === 5 ? 'sunday' : 'weekday';
  const nw = hours[next] || hours[order.find((k) => hours[k])];
  return { open: false, text: nw ? 'Closed - opens ' + (next === 'weekday' ? 'tomorrow' : next === 'saturday' ? 'Saturday' : 'Sunday') + ' ' + fmtHour(nw[0], h24) : 'Closed' };
}

// transport timetables (game hours)
export const TIMETABLE = {
  bus: { from: 5.5, to: 23.5 },
  train: { times: [6, 8, 10, 12, 14, 16, 18, 20, 22] },
  ship: { times: [8, 12, 16, 20] },
  plane: { times: [7, 13, 19] }
};
export function busRunning(clock) { return clock.hour >= TIMETABLE.bus.from && clock.hour < TIMETABLE.bus.to; }
// next departure of a scheduled mode: { hour, wait (game hours) }
export function nextDeparture(mode, clock) {
  const times = TIMETABLE[mode] && TIMETABLE[mode].times;
  if (!times) return { hour: clock.hour, wait: 0 };
  let best = null;
  for (const t of times) {
    const w = wrap(t - clock.hour, 24);
    if (!best || w < best.wait) best = { hour: t, wait: w };
  }
  return best;
}

// NPC roles -> list of [fromHour, goal] windows per day type.
// goals: sleep | home | school | work | lunch | market | park | restaurant | mall | stroll
export const ROLES = {
  child: {
    weekday: [[0, 'sleep'], [6.75, 'home'], [7.75, 'school'], [15.25, 'park'], [17.75, 'home'], [20.5, 'sleep']],
    saturday: [[0, 'sleep'], [8, 'home'], [10, 'park'], [13, 'market'], [14.5, 'park'], [17.5, 'home'], [20.5, 'sleep']],
    sunday: [[0, 'sleep'], [8.5, 'home'], [11, 'park'], [16.5, 'restaurant'], [18, 'home'], [20.5, 'sleep']]
  },
  worker: {
    weekday: [[0, 'sleep'], [6.5, 'home'], [8.1, 'work'], [12.5, 'lunch'], [13.5, 'work'], [17.25, 'market'], [18.25, 'home'], [19.75, 'restaurant'], [21.5, 'home'], [22.5, 'sleep']],
    saturday: [[0, 'sleep'], [7.5, 'home'], [10, 'market'], [12.5, 'restaurant'], [14, 'park'], [16.5, 'mall'], [19.25, 'restaurant'], [21.5, 'home'], [23, 'sleep']],
    sunday: [[0, 'sleep'], [8, 'home'], [10, 'park'], [13, 'restaurant'], [15, 'park'], [18, 'home'], [22, 'sleep']]
  },
  elder: {
    weekday: [[0, 'sleep'], [5.5, 'park'], [7.5, 'home'], [9, 'market'], [11, 'home'], [15.5, 'park'], [18, 'home'], [20.5, 'sleep']],
    saturday: [[0, 'sleep'], [5.5, 'park'], [8, 'home'], [10, 'market'], [12, 'home'], [16, 'park'], [18, 'home'], [20.5, 'sleep']],
    sunday: [[0, 'sleep'], [6, 'park'], [9, 'home'], [11, 'restaurant'], [13, 'home'], [16, 'park'], [18, 'home'], [20.5, 'sleep']]
  },
  teacher: {
    weekday: [[0, 'sleep'], [6.5, 'home'], [7.5, 'work'], [15.5, 'market'], [17, 'home'], [21.5, 'sleep']],
    saturday: [[0, 'sleep'], [8, 'home'], [11, 'park'], [14, 'market'], [17, 'home'], [21.5, 'sleep']],
    sunday: [[0, 'sleep'], [9, 'home'], [12, 'park'], [17, 'home'], [21.5, 'sleep']]
  },
  // shopkeepers follow the opening hours of their shop (see npc.js); these are their off-duty hours
  shopkeeper: {
    weekday: [[0, 'sleep'], [6, 'home'], [6.75, 'work'], [21.5, 'home'], [22.5, 'sleep']],
    saturday: [[0, 'sleep'], [6, 'home'], [6.75, 'work'], [22, 'home'], [23, 'sleep']],
    sunday: [[0, 'sleep'], [7, 'home'], [7.75, 'work'], [14.5, 'park'], [17, 'home'], [22, 'sleep']]
  },
  // family at the player's house: they eat dinner together and sleep at night
  family: {
    weekday: [[0, 'sleep'], [6.25, 'home'], [8.25, 'work'], [17.5, 'home'], [22.25, 'sleep']],
    saturday: [[0, 'sleep'], [7, 'home'], [10, 'market'], [12, 'home'], [15, 'park'], [17.5, 'home'], [22.5, 'sleep']],
    sunday: [[0, 'sleep'], [7.5, 'home'], [11, 'park'], [14, 'home'], [16, 'restaurant'], [18, 'home'], [22.5, 'sleep']]
  },
  nightowl: {
    weekday: [[0, 'stroll'], [4.5, 'home'], [10, 'sleep'], [20, 'stroll']],
    saturday: [[0, 'stroll'], [4.5, 'home'], [10, 'sleep'], [20, 'stroll']],
    sunday: [[0, 'stroll'], [4.5, 'home'], [10, 'sleep'], [20, 'stroll']]
  }
};

export function goalAt(role, dayType, hour) {
  const tbl = (ROLES[role] || ROLES.worker)[dayType];
  let g = tbl[0][1];
  for (const [from, goal] of tbl) if (hour >= from) g = goal;
  return g;
}
