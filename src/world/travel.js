// Travel: train / ship / plane trips between your home city and the 7 destination dioramas.
// Flow: request -> walk to hub -> fare + timetable (wait or leave) -> journey cutscene (time passes) -> arrive -> challenges.
import { Journey } from './journey.js';
import { buildDestination } from './destinations.js';
import { nextDeparture } from '../sim/schedule.js';
import { fmtHour } from '../sim/clock.js';
import { BUILDINGS } from '../data/buildings.js';
import { RES } from '../data/items.js';
import { Save } from '../core/save.js';

const HOURS = { train: 2, ship: 3, plane: 4 };
const MODE_ICON = { train: '🚆', ship: '🚢', plane: '✈️' };

export class Travel {
  constructor(G) { this.G = G; this.journey = null; this.target = null; this.finishing = false; this.awayStart = 0; }
  get away() { return this.G.world && this.G.world.def.id !== 'home'; }
  reasons(d) {
    const G = this.G, r = [];
    if (G.life.stage.id < d.stage) r.push('life stage ' + d.stage);
    if (d.needs && !(G.homeWorld && G.homeWorld.countType(d.needs) > 0)) r.push('build a ' + BUILDINGS[d.needs].name);
    if (d.requiresVisited && Object.keys(G.save.visited).length - 1 < d.requiresVisited) r.push('visit ' + d.requiresVisited + ' places');
    return r;
  }
  request(dest) {
    const G = this.G, P = G.player;
    if (G.mode !== 'play') return;
    G.ui.closeAll();   // the Map panel that called us is itself an open overlay: it must not block the trip it just asked for
    if (G.act.busy()) return;
    const home = dest.id === 'home';
    if (!home && this.away) return G.ui.toast('Head home first, then pick a new destination.', '🏠');
    const mode = home ? G.world.def.mode : dest.mode;
    if (!home) { const r = this.reasons(dest); if (r.length) return G.ui.toast('Needs: ' + r.join(', '), '🔒'); }
    if (!G.weather.serviceOk(mode)) return G.ui.toast(G.weather.serviceNote(mode), '⛈️');
    const hubB = home ? G.world.hub : G.homeWorld.firstOfType(dest.needs);
    if (!hubB) return G.ui.toast('No station here!', '🚧');
    const sp = hubB.spotWorld('travel');
    if (!(G.world === hubB.world && Math.hypot(P.x - sp.x, P.z - sp.z) < 4.2)) {
      G.ui.closeAll();
      G.ui.toast('Walking to the ' + hubB.def.name + '...', MODE_ICON[mode]);
      P.walkTo(sp.x, sp.z, () => this.request(dest));
      return;
    }
    const fare = home ? 0 : dest.fare;
    if (G.life.age >= 5 && !G.eco.can({ coins: fare })) return G.ui.toast('The ticket costs ' + fare + ' coins', '🪙');
    const dep = nextDeparture(mode, G.clock);
    const label = MODE_ICON[mode] + ' ' + dest.name + (fare ? ' · 🪙' + fare : '');
    if (dep.wait > 0.15) {
      G.ui.closeAll();
      G.ui.choice(label, MODE_ICON[mode], [
        { label: '⏳ Wait for the ' + fmtHour(dep.hour, Save.settings.h24) + ' ' + mode + ' (' + dep.wait.toFixed(1) + ' h)', fn: () => this.go(dest, mode, fare, dep.wait) },
        { label: 'Not now' }
      ]);
    } else { G.ui.closeAll(); this.go(dest, mode, fare, 0); }
  }
  // used by the Map panel's "Go home"
  start(id) { if (id === 'home') this.request({ id: 'home', name: 'Home', n: 1 }); }

  go(dest, mode, fare, wait) {
    const G = this.G;
    if (fare && G.life.age >= 5) G.eco.spend({ coins: fare });
    G.save.stats.trips = (G.save.stats.trips || 0) + 1;
    G.mode = 'travel'; G.input.setBlocked(true);
    this.target = dest; this.finishing = false;
    G.audio.sfx(mode === 'train' ? 'train' : mode === 'ship' ? 'ship' : 'plane');
    G.ui.fade(true, 0.7, () => {
      this.awayStart = G.clock.absDay * 24 + G.clock.hour;
      if (wait > 0) G.clock.skipHours(wait, 1.4, () => this.runJourney(dest, mode));
      else this.runJourney(dest, mode);
    });
  }
  runJourney(dest, mode) {
    const G = this.G;
    G.ui.show(false);
    G.world.group.visible = false;
    G.festival.group.visible = false;
    const look = dest.id === 'home' ? (G.world.def.dest || { n: 1, color: 0x86c95e, id: 'home' }) : dest;
    this.journey = new Journey(G, mode, look);
    G.sky.setBounds(0, 0, 26);
    G.ui.showTravel((dest.id === 'home' ? 'Heading home' : 'Travelling to ' + dest.name), MODE_ICON[mode], () => { if (this.journey) this.journey.skip = true; });
    G.clock.skipHours(HOURS[mode], this.journey.dur, null);
    G.ui.fade(false, 0.9);
  }
  update(dt) {
    const J = this.journey, G = this.G;
    if (!J) return;
    G.player.person.update(dt, 0);
    G.ui.setTravel(J.progress);
    if (J.update(dt) && !this.finishing) {
      this.finishing = true;
      G.ui.fade(true, 0.7, () => {
        J.dispose(); this.journey = null;
        G.ui.hideTravel();
        G.clock.ff = null;
        this.arrive(this.target);
      });
    }
  }
  arrive(dest) {
    const G = this.G, P = G.player;
    const home = dest.id === 'home';
    let spawn;
    if (home) {
      const dw = G.world;
      G.festival.clear();
      if (dw !== G.homeWorld) dw.dispose();
      G.interact.scope = 'home';
      G.world = G.homeWorld;
      G.world.group.visible = true;
      G.festival.group.visible = true; G.festival.needReapply = true;
      G.afterWorldLoaded();
      const hubB = G.world.firstOfType('station') && dw.def.mode === 'train' ? G.world.firstOfType('station') : G.world.firstOfType(dw.def.mode === 'ship' ? 'harbour' : dw.def.mode === 'plane' ? 'airport' : 'station');
      const sp = hubB ? hubB.spotWorld('travel') : null;
      const f = sp ? G.world.grid.nearestFree(sp.x, sp.z + 0.5, 6, 0.25) : null;
      spawn = f ? { x: f[0], z: f[1] } : { x: 0, z: 2 };
      G.world.npcs.resync();
      // shops kept earning while you were away
      const hrs = Math.min(24, Math.max(0, G.clock.absDay * 24 + G.clock.hour - this.awayStart));
      for (const b of G.world.buildings.values()) b.accrue(hrs);
      G.ui.celebrate('Welcome home, ' + G.save.name + '!', 'Your shops earned coins while you were away: tap the 🪙 bubbles', '🏠');
    } else {
      G.homeWorld.group.visible = false;
      G.festival.clear();
      const w = buildDestination(G, dest);
      G.world = w;
      G.save.visited[dest.id] = true;
      G.afterWorldLoaded();
      spawn = w.spawn;
      G.ui.celebrate('Welcome to ' + dest.name + '!', dest.desc, dest.icon);
      const T = G.save.travel.ch[dest.id];
      G.ui.toast('🎯 Challenge: ' + dest.challenge.text + (T ? ' (' + T.n + '/' + dest.challenge.n + ')' : ''), '');
    }
    P.setRide(null);
    P.teleport(spawn.x, spawn.z, 0);
    G.cam.snap(spawn.x, 0.5, spawn.z);
    G.mode = 'play'; G.input.setBlocked(false); G.ui.show(true);
    G.ui.fade(false, 0.9);
    G.saveGame();
  }

  // ---- destination collectibles / challenge ----
  special(kind, key, label) {
    const G = this.G, T = G.save.travel;
    if (T.lm[key]) return G.ui.toast('You already visited ' + label + '!', '✔');
    T.lm[key] = 1;
    const P = G.player;
    G.audio.sfx('success');
    if (kind === 'stamp') { G.eco.add('stamp', 1); G.ui.floatAt(P.x, 1.5, P.z, '+1 ' + RES.stamp.icon); G.ui.toast('World stamp collected at ' + label + '!', '🔖'); }
    else { G.eco.add('coins', 15); G.ui.floatAt(P.x, 1.5, P.z, '+15 🪙'); G.ui.toast('Snapped a photo of ' + label + '!', '📸'); }
    G.world.fx.burst(P.x, 1.2, P.z, 0xffe27a, 18, 2.4, 1, 2);
    this.progress(kind === 'stamp' ? 'stamp' : 'landmark', 1);
  }
  progress(res, n) {
    const G = this.G, w = G.world;
    if (!w || w.def.id === 'home' || !w.def.dest) return;
    const d = w.def.dest;
    if (d.challenge.res !== res) return;
    const T = G.save.travel.ch[d.id] || (G.save.travel.ch[d.id] = { n: 0, done: false });
    if (T.done) return;
    T.n += n;
    if (T.n >= d.challenge.n) {
      T.done = true;
      for (const k in d.challenge.reward) G.eco.add(k, d.challenge.reward[k]);
      G.ui.celebrate('Challenge complete!', d.challenge.text + '  ·  ' + Object.keys(d.challenge.reward).map((k) => RES[k].icon + d.challenge.reward[k]).join(' '), '🏆');
      G.audio.sfx('success');
    } else G.ui.toast('🎯 ' + d.challenge.text + ': ' + T.n + '/' + d.challenge.n, '');
  }
}
void RES;
