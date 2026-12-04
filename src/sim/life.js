// Player life: age (own "life pace", independent of the calendar), needs, stage changes, birthdays.
import { Save } from '../core/save.js';
import { clamp } from '../core/util.js';
import { STAGES, stageOfAge, abilities, MAX_AGE } from '../data/stages.js';
import { formOfAge } from '../gfx/person.js';

// needs drain per GAME hour
const DRAIN = { energy: 2.6, hunger: 3.8, hygiene: 2.4, fun: 3.0 };

export class Life {
  constructor(G) {
    this.G = G;
    this.age = 0;
    this.needs = { energy: 90, hunger: 85, hygiene: 85, fun: 80 };
    this.lastStage = 1; this.lastBirthday = 0;
    this.warn = {};
  }
  load(d) {
    this.age = d.life.age;
    Object.assign(this.needs, d.needs);
    this.lastStage = this.stage.id; this.lastBirthday = Math.floor(this.age);
  }
  serialize() { this.G.save.life.age = this.age; Object.assign(this.G.save.needs, this.needs); }
  get stage() { return stageOfAge(this.age); }
  get form() { return formOfAge(this.age); }
  get abilities() { return abilities(this.age); }
  get mood() { const n = this.needs; return (n.energy + n.hunger + n.hygiene + n.fun) / 4; }
  get moodIcon() { const m = this.mood; return m > 75 ? '😄' : m > 55 ? '🙂' : m > 35 ? '😐' : m > 18 ? '😟' : '😫'; }
  addNeed(k, v) { this.needs[k] = clamp(this.needs[k] + v, 0, 100); }
  setAge(a) { this.age = a; this.lastStage = this.stage.id; this.lastBirthday = Math.floor(a); this.G.events.emit('age', a); }

  // dtSim = simulated seconds; fast-forward time doesn't age you (sleeping restores needs directly)
  update(dtSim, dtReal) {
    const G = this.G, clock = G.clock;
    if (clock.fastForwarding) return;
    const pace = Save.settings.lifePace;
    if (pace > 0 && this.age < MAX_AGE && dtSim > 0) {
      // aging speed follows the game-speed setting (2x / 4x ages faster) but never during pause (dtSim = 0)
      this.age = Math.min(MAX_AGE, this.age + dtSim / pace);
      const b = Math.floor(this.age);
      if (b > this.lastBirthday) { this.lastBirthday = b; G.events.emit('birthday', b); }
      const st = this.stage.id;
      if (st !== this.lastStage) { const old = this.lastStage; this.lastStage = st; G.events.emit('stage', { stage: this.stage, old }); }
    }
    const hours = (dtSim * 24) / clock.dayLen;
    if (hours > 0) {
      for (const k in DRAIN) this.needs[k] = clamp(this.needs[k] - DRAIN[k] * hours, 0, 100);
      for (const k in DRAIN) {
        const low = this.needs[k] < 15;
        if (low && !this.warn[k]) { this.warn[k] = true; G.ui.toast(WARN[k], WARN_ICON[k]); }
        else if (!low && this.warn[k] && this.needs[k] > 30) this.warn[k] = false;
      }
    }
  }
}
const WARN = { energy: 'You are getting sleepy. Find a bed!', hunger: 'Your tummy is rumbling. Time to eat!', hygiene: 'You could use a wash.', fun: 'You are bored. Go play!' };
const WARN_ICON = { energy: '😴', hunger: '🍽️', hygiene: '🚿', fun: '🎈' };
void STAGES;
