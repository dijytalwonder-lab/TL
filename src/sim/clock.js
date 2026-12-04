// Game clock + real calendar (weekday, month lengths, leap years) + speed / pause / sleep fast-forward.
import { Save } from '../core/save.js';
import { smooth, wrap } from '../core/util.js';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// the world starts on Monday 3 March 2025 (spring)
export const START_UTC = Date.UTC(2025, 2, 3);
export const SEASON_ORDER = ['spring', 'summer', 'monsoon', 'winter'];
// month index (0=Jan) -> season: spring Feb-Apr, summer May-Jul, monsoon Aug-Oct, winter Nov-Jan
export function seasonOfMonth(m) { return SEASON_ORDER[Math.floor(wrap(m - 1, 12) / 3)]; }
export const monthLength = (year, month) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

export const PHASES = [
  { id: 'lateNight', name: 'Late night', from: 0, icon: '🌙' },
  { id: 'earlyMorning', name: 'Early morning', from: 5, icon: '🌅' },
  { id: 'morning', name: 'Morning', from: 8, icon: '☀️' },
  { id: 'afternoon', name: 'Afternoon', from: 12, icon: '🌤️' },
  { id: 'evening', name: 'Evening', from: 16, icon: '🌇' },
  { id: 'night', name: 'Night', from: 19, icon: '🌃' }
];

export class Clock {
  constructor(G) {
    this.G = G;
    this.hour = 6.5;
    this.absDay = 0;
    this.speed = 1;       // 1 | 2 | 4
    this.paused = false;
    this.ff = null;       // sleep / wait fast-forward {remaining(hours), rate(hours per real second), then}
    this._lastHour = 6;
    this._dateCache = { day: -1, d: null };
  }
  load(c) { this.hour = c.hour; this.absDay = c.absDay; this._lastHour = Math.floor(this.hour); this._dateCache.day = -1; this.speed = Save.settings.speed || 1; }
  serialize() { return { hour: this.hour, absDay: this.absDay }; }
  get dayLen() { return Math.max(120, Save.settings.dayMinutes * 60); }
  get fastForwarding() { return !!this.ff; }

  get date() {
    if (this._dateCache.day !== this.absDay) {
      const d = new Date(START_UTC + this.absDay * 86400000);
      const year = d.getUTCFullYear(), month = d.getUTCMonth(), day = d.getUTCDate();
      this._dateCache = {
        day: this.absDay,
        d: { year, month, day, weekday: (d.getUTCDay() + 6) % 7, monthLen: monthLength(year, month) }
      };
    }
    return this._dateCache.d;
  }
  get weekday() { return this.date.weekday; }
  get dayType() { const w = this.date.weekday; return w < 5 ? 'weekday' : w === 5 ? 'saturday' : 'sunday'; }
  get season() { return seasonOfMonth(this.date.month); }
  // continuous blend toward the next season over the last ~20% of a season (smooth visual change)
  seasonBlend() {
    const { month, day, monthLen } = this.date;
    const sm = wrap(month - 1, 12);
    const idx = Math.floor(sm / 3);
    const frac = ((sm % 3) + (day - 1) / monthLen) / 3;
    return { a: SEASON_ORDER[idx], b: SEASON_ORDER[(idx + 1) % 4], t: smooth(0.78, 1.0, frac) };
  }
  get phase() {
    let p = PHASES[0];
    for (const ph of PHASES) if (this.hour >= ph.from) p = ph;
    return p;
  }
  // 0 = full day, 1 = full night (smooth around dusk / dawn)
  get night() {
    const h = this.hour;
    if (h >= 5.2 && h < 6.8) return 1 - smooth(5.2, 6.8, h);
    if (h >= 17.6 && h < 19.6) return smooth(17.6, 19.6, h);
    return h >= 19.6 || h < 5.2 ? 1 : 0;
  }
  get daylight() { return 1 - this.night; }

  timeStr(h24) { return fmtHour(this.hour, h24 ?? Save.settings.h24); }
  dateStr() { const d = this.date; return DAY_SHORT[d.weekday] + ', ' + d.day + ' ' + MONTH_SHORT[d.month] + ' ' + d.year; }

  setTime(hour, absDay) {
    if (absDay !== undefined) this.absDay = absDay;
    this.hour = wrap(hour, 24);
    this._lastHour = Math.floor(this.hour);
    this._dateCache.day = -1;
  }
  setDate(year, month, day) {
    this.absDay = Math.round((Date.UTC(year, month, day) - START_UTC) / 86400000);
    this._dateCache.day = -1;
  }
  setSpeed(s) { this.speed = s; Save.settings.speed = s; Save.saveSettings(); this.G.events.emit('timecontrol'); }
  togglePause() { this.paused = !this.paused; this.G.events.emit('timecontrol'); }

  // fast-forward to the next occurrence of `hour` (sleeping, waiting for a train ...). Takes ~`secs` real seconds.
  skipTo(hour, secs = 4.5, then) {
    let diff = wrap(hour - this.hour, 24);
    if (diff < 0.25) diff += 24;
    this.ff = { remaining: diff, rate: diff / secs, then };
    this.G.events.emit('timecontrol');
    return diff;
  }
  skipHours(hours, secs = 2, then) { this.ff = { remaining: hours, rate: hours / secs, then }; }

  // advance by real dt; returns simulated seconds (for NPCs, crops, ...)
  tick(dt) {
    let hoursAdvance = 0;
    if (this.ff) {
      hoursAdvance = Math.min(this.ff.remaining, this.ff.rate * dt);
      this.ff.remaining -= hoursAdvance;
      if (this.ff.remaining <= 1e-6) { const t = this.ff.then; this.ff = null; this.G.events.emit('timecontrol'); if (t) t(); }
    } else if (!this.paused) {
      hoursAdvance = (dt * this.speed * 24) / this.dayLen;
    }
    if (hoursAdvance > 0) this.advanceHours(hoursAdvance);
    return (hoursAdvance * this.dayLen) / 24;
  }

  advanceHours(dh) {
    const prevDate = this.date;
    this.hour += dh;
    const ev = this.G.events;
    while (this.hour >= 24) {
      this.hour -= 24;
      this.absDay++;
      this._dateCache.day = -1;
      const nd = this.date;
      ev.emit('day', this.absDay);
      if (nd.month !== prevDate.month) ev.emit('month', nd.month);
      if (nd.year !== prevDate.year) ev.emit('year', nd.year);
      if (seasonOfMonth(nd.month) !== seasonOfMonth(prevDate.month)) ev.emit('season', seasonOfMonth(nd.month));
    }
    const fh = Math.floor(this.hour);
    if (fh !== this._lastHour) { this._lastHour = fh; ev.emit('hour', fh); }
  }
}

export function fmtHour(hour, h24) {
  let h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const mm = (m < 10 ? '0' : '') + m;
  if (h24) return (h < 10 ? '0' : '') + h + ':' + mm;
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return h + ':' + mm + ' ' + ap;
}
