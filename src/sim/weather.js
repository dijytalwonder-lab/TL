// Dynamic weather: sunny, cloudy, light rain, heavy rain, thunderstorm, fog, windy (user spec 11-E).
// Parameters blend smoothly between states; lightning/thunder, wetness (puddles, wet roads) and gameplay hooks live here.
import { SEASONS } from './season.js';
import { clamp, damp, rng } from '../core/util.js';

export const WEATHER = {
  sunny: { id: 'sunny', name: 'Sunny', icon: '☀️', cloud: 0.06, rain: 0, wind: 0.14, fog: 0, light: 1, dim: 0 },
  cloudy: { id: 'cloudy', name: 'Cloudy', icon: '☁️', cloud: 0.78, rain: 0, wind: 0.3, fog: 0.04, light: 0.62, dim: 0.12 },
  lightRain: { id: 'lightRain', name: 'Light rain', icon: '🌦️', cloud: 0.88, rain: 0.42, wind: 0.3, fog: 0.12, light: 0.5, dim: 0.2 },
  heavyRain: { id: 'heavyRain', name: 'Heavy rain', icon: '🌧️', cloud: 1, rain: 1, wind: 0.55, fog: 0.3, light: 0.36, dim: 0.34 },
  storm: { id: 'storm', name: 'Thunderstorm', icon: '⛈️', cloud: 1, rain: 1, wind: 0.85, fog: 0.26, light: 0.28, dim: 0.45, thunder: true },
  fog: { id: 'fog', name: 'Fog', icon: '🌫️', cloud: 0.5, rain: 0, wind: 0.05, fog: 0.95, light: 0.55, dim: 0.1 },
  windy: { id: 'windy', name: 'Windy', icon: '💨', cloud: 0.35, rain: 0, wind: 1, fog: 0, light: 0.9, dim: 0.02 }
};
export const WEATHER_IDS = Object.keys(WEATHER);
const KEYS = ['cloud', 'rain', 'wind', 'fog', 'light', 'dim'];

export class Weather {
  constructor(G) {
    this.G = G;
    this.id = 'sunny';
    this.nextId = 'sunny';
    this.timer = 3;         // game hours until the next change
    this.wet = 0;           // 0..1 wetness of ground (puddles / wet roads)
    this.cur = {};          // smoothed numeric parameters
    for (const k of KEYS) this.cur[k] = WEATHER.sunny[k];
    this.flash = 0;         // lightning flash intensity 0..1
    this.boltT = 4;
    this.rnd = rng((Date.now() & 0xffff) + 7);
  }
  load(w) {
    this.id = WEATHER[w.id] ? w.id : 'sunny';
    this.nextId = WEATHER[w.next] ? w.next : this.id;
    this.timer = w.timer ?? 3;
    this.wet = w.wet ?? 0;
    for (const k of KEYS) this.cur[k] = WEATHER[this.id][k];
  }
  serialize() { return { id: this.id, next: this.nextId, timer: this.timer, wet: this.wet }; }
  get def() { return WEATHER[this.id]; }
  get raining() { return this.cur.rain > 0.25; }
  get heavy() { return this.cur.rain > 0.7; }
  get storm() { return this.id === 'storm'; }
  get foggy() { return this.cur.fog > 0.5; }

  // weighted choice using the season table; mornings are foggier, summer evenings stormier
  choose() {
    const clock = this.G.clock;
    const tbl = Object.assign({}, SEASONS[clock.season].weather);
    const h = clock.hour;
    if (h < 9) tbl.fog = (tbl.fog || 0) * 2.2;
    else tbl.fog = (tbl.fog || 0) * 0.3;
    if (clock.season === 'summer' && h > 15) tbl.storm = (tbl.storm || 0) * 3;
    // don't jump straight from storm to sunny: bias toward cloudy
    if (this.id === 'storm') tbl.cloudy = (tbl.cloudy || 0) + 4;
    let total = 0;
    for (const k in tbl) total += tbl[k];
    let r = this.rnd() * total;
    for (const k in tbl) { r -= tbl[k]; if (r <= 0) return k; }
    return 'sunny';
  }
  force(id) {
    if (!WEATHER[id]) return;
    this.setWeather(id);
    this.nextId = id;
    this.timer = 4;
  }
  setWeather(id) {
    if (id === this.id) return;
    this.id = id;
    this.G.events.emit('weather', id);
  }

  // dtSim in sim-seconds, dtReal in real seconds
  update(dtSim, dtReal) {
    const clock = this.G.clock;
    const hoursDt = (dtSim * 24) / clock.dayLen;
    this.timer -= hoursDt;
    if (this.timer <= 0) {
      this.setWeather(this.nextId);
      this.nextId = this.choose();
      this.timer = 2 + this.rnd() * 4;
    }
    const tgt = WEATHER[this.id];
    const lam = clock.fastForwarding ? 40 : 0.9;
    for (const k of KEYS) this.cur[k] = damp(this.cur[k], tgt[k], lam, dtReal);
    // wetness: accumulates in rain, dries slowly (faster in sun)
    const rainFac = this.cur.rain;
    if (rainFac > 0.1) this.wet = clamp(this.wet + rainFac * hoursDt * 0.9, 0, 1);
    else this.wet = clamp(this.wet - hoursDt * (0.1 + (1 - this.cur.cloud) * 0.12), 0, 1);
    // lightning
    this.flash = Math.max(0, this.flash - dtReal * 3.5);
    if (tgt.thunder) {
      this.boltT -= dtReal;
      if (this.boltT <= 0) {
        this.boltT = 3 + this.rnd() * 7;
        this.flash = 1;
        this.G.audio && this.G.audio.thunder(0.15 + this.rnd() * 1.4);
        this.G.events.emit('lightning');
      }
    }
  }

  // gameplay hooks ---------------------------------------------------------
  // storms / thick fog suspend buses; storms ground planes and ships; heavy rain slows ships
  serviceOk(mode) {
    if (mode === 'bus') return !this.storm;
    if (mode === 'train') return !this.storm;
    if (mode === 'ship') return !(this.storm || this.id === 'heavyRain' || this.id === 'fog');
    if (mode === 'plane') return !(this.storm || this.id === 'fog' || this.id === 'heavyRain');
    return true;
  }
  serviceNote(mode) {
    if (this.serviceOk(mode)) return '';
    return this.def.icon + ' ' + (mode === 'bus' ? 'Buses' : mode === 'train' ? 'Trains' : mode === 'ship' ? 'Ships' : 'Flights') + ' are suspended: ' + this.def.name.toLowerCase();
  }
  get walkSlow() { return 1 - this.wet * 0.1 - (this.cur.rain > 0.7 ? 0.04 : 0); }
  // growth multiplier for crops (rain waters them)
  get cropBoost() { return 1 + this.cur.rain * 0.6; }
  // outdoor stalls earn less, cafés / restaurants earn more in the rain
  incomeMul(kind) {
    const r = this.cur.rain;
    if (kind === 'outdoor') return 1 - r * 0.35;
    if (kind === 'indoor') return 1 + r * 0.3;
    return 1;
  }
}
