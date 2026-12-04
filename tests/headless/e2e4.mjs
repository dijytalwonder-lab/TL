// QA 4: dynamic time system - clock speed/pause/skip, calendar rollover, phases, seasons, all 7 weather types, festivals, routines, shop hours, transport timetables.
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Timey', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.quests.roll(false); g.weather.force('sunny'); g.player.teleport(-3, 2, 0);`);
await t.step(0.5);

// ---------------------------------------------------------------- clock
t.section('clock: day length, speed 1x/2x/4x, pause, sleep-skip');
let r = await S(`const c = g.clock; const out = { dayLen: c.dayLen, minutes: window.__TL.Save.settings.dayMinutes };
  c.setDate(2025, 2, 5); c.setTime(8); c.paused = false; c.setSpeed(1);
  const a = c.hour; window.__step(108); out.d1 = c.hour - a;                       // 108 s = 1/10 of an 18 min day = 2.4 h
  c.setTime(8); c.setSpeed(2); const b = c.hour; window.__step(108); out.d2 = c.hour - b;
  c.setTime(8); c.setSpeed(4); const d = c.hour; window.__step(108); out.d4 = c.hour - d;
  c.setSpeed(1); c.setTime(8); c.togglePause(); const p0 = c.hour; window.__step(60); out.pause = c.hour - p0; c.togglePause();
  return out;`);
ok('default day length is 18 real minutes', r.dayLen === 1080, r);
ok('1x speed: 108 s of play = 2.4 game hours', Math.abs(r.d1 - 2.4) < 0.05, r);
ok('2x and 4x speed double / quadruple the clock', Math.abs(r.d2 - 4.8) < 0.1 && Math.abs(r.d4 - 9.6) < 0.2, r);
ok('pause freezes the clock', r.pause === 0, r);
r = await S(`const c = g.clock; c.setSpeed(1); c.setTime(23); c.setDate(2025, 2, 5); const d0 = c.absDay; const diff = c.skipTo(7, 4.5); window.__step(6); return { diff, hour: c.hour, days: c.absDay - d0, ff: c.fastForwarding };`);
ok('sleep-skip fast-forwards to 07:00 the next morning', Math.abs(r.hour - 7) < 0.1 && r.days === 1 && !r.ff && Math.abs(r.diff - 8) < 0.01, r);
r = await S(`const out = []; for (const mins of [15, 18, 20, 30]) { window.__TL.Save.settings.dayMinutes = mins; out.push([mins, g.clock.dayLen]); } window.__TL.Save.settings.dayMinutes = 18; return out;`);
ok('day length is adjustable (15 / 18 / 20 / 30 min)', r.every(([m, l]) => l === m * 60), r);

t.section('calendar: weekdays, months, year and leap-year rollover, month events');
r = await S(`const c = g.clock; const out = {}; c.setDate(2025, 2, 3); out.mon = c.date.weekday; c.setDate(2025, 2, 9); out.sun = c.date.weekday; out.dayType = c.dayType;
  c.setDate(2025, 2, 8); out.satType = c.dayType; c.setDate(2025, 2, 5); out.weekType = c.dayType; out.str = c.dateStr();
  let months = 0, years = 0, seasons = [], days = 0; const off = [g.events.on('month', () => months++), g.events.on('year', () => years++), g.events.on('season', (s) => seasons.push(s)), g.events.on('day', () => days++)];
  c.setDate(2025, 11, 31); c.setTime(23.9); c.paused = false; c.setSpeed(4); window.__step(30); out.afterNY = c.dateStr(); out.year = c.date.year; out.month = c.date.month;
  c.setDate(2027, 1, 28); c.setTime(23.9); window.__step(30); out.noLeap = [c.date.month, c.date.day];
  c.setDate(2028, 1, 28); c.setTime(23.9); window.__step(30); out.leap = [c.date.month, c.date.day];
  c.setDate(2025, 0, 31); c.setTime(23.9); window.__step(30);   // winter -> spring
  c.setSpeed(1); out.months = months; out.years = years; out.seasons = seasons; out.days = days; out.len = [c.constructor.name];
  for (const o of off) if (typeof o === 'function') o();
  return out;`);
ok('Monday 3 Mar 2025 is a Monday, 9 Mar a Sunday; weekday / saturday / sunday types', r.mon === 0 && r.sun === 6 && r.dayType === 'sunday' && r.satType === 'saturday' && r.weekType === 'weekday', r);
ok('date string shows weekday, day, month, year', /^Wed, 5 Mar 2025$/.test(r.str), r.str);
ok('31 Dec rolls into 1 Jan of the next year (month + year events fire)', r.afterNY.includes('Jan') && r.year === 2026 && r.month === 0, r);
ok('February: 28 days in 2027, 29 in the leap year 2028', r.noLeap[0] === 2 && r.noLeap[1] === 1 && r.leap[0] === 1 && r.leap[1] === 29, r);
ok('month / year / season / day events fire', r.months >= 3 && r.years >= 1 && r.seasons.length >= 1 && r.days >= 4, { months: r.months, years: r.years, seasons: r.seasons, days: r.days });

t.section('six day phases and sky');
const PH = [[2, 'lateNight'], [6, 'earlyMorning'], [9, 'morning'], [13, 'afternoon'], [17, 'evening'], [21, 'night']];
for (const [h, id] of PH) {
  r = await S(`const c = g.clock; c.setSpeed(1); c.paused = true; c.setTime(${h}); window.__step(4, 0.1); const out = { phase: c.phase.id, night: g.sky.night, daylight: c.daylight, sun: g.sky.sunDir ? g.sky.sunDir.y : null }; c.paused = false; return out;`);
  ok(`${h}:00 is "${id}" (${id === 'night' || id === 'lateNight' ? 'dark' : 'light'} sky)`, r.phase === id && (/night|lateNight/i.test(id) ? r.night > 0.6 : id === 'earlyMorning' || id === 'evening' ? r.night < 0.9 : r.night < 0.15), r);
}
r = await S(`const c = g.clock; c.paused = true; const out = {}; c.setTime(12); window.__step(6, 0.1); const w = g.world; out.dayWin = [...w.buildings.values()].filter((b) => b.win > 0.2).length;
  c.setTime(21); g.weather.force('sunny'); window.__step(8, 0.1); out.nightWin = [...w.buildings.values()].filter((b) => b.win > 0.2).length; c.paused = false; return out;`);
ok('windows stay dark at noon and glow at night', r.dayWin === 0 && r.nightWin >= 2, r);

// ---------------------------------------------------------------- seasons
t.section('four seasons: months, look, clothes, crops, resources, fun');
r = await S(`const out = {}; const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; const c = g.clock; for (let m = 0; m < 12; m++) { c.setDate(2025, m, 15); out[months[m]] = c.season; } return out;`);
const EXP = { Jan: 'winter', Feb: 'spring', Mar: 'spring', Apr: 'spring', May: 'summer', Jun: 'summer', Jul: 'summer', Aug: 'monsoon', Sep: 'monsoon', Oct: 'monsoon', Nov: 'winter', Dec: 'winter' };
ok('every month maps to the right season (Feb-Apr spring, May-Jul summer, Aug-Oct monsoon, Nov-Jan winter)', Object.entries(EXP).every(([m, s]) => r[m] === s), r);
const SEAS = { spring: [2, 15], summer: [5, 15], monsoon: [8, 15], winter: [0, 15] };
const clothesSeen = {};
for (const [s, [m, d]] of Object.entries(SEAS)) {
  r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, ${m}, ${d}); c.setTime(11); g.weather.force('sunny'); window.__step(4, 0.1);
    g.world.nodes.applySeason(); g.player.refreshLook(); window.__step(1);
    const look = g.player.person.look; const w = g.world; const out = { season: c.season, clothes: look.season };
    
    out.blossom = w.nodes.list.filter((n) => n.kind === 'tree' && n.alt && w.props.isVisible && w.props.isVisible(n.alt)).length;
    out.flowers = w.nodes.list.filter((n) => n.kind === 'flower' && n.state === 'ready').length;
    out.seasonalLabel = g.act.seasonalLabel ? g.act.seasonalLabel() : null;
    const park = w.firstOfType('park'); const spot = park && park.model.spots.find((q) => q.kind === 'seasonal'); out.hasSeasonalSpot = !!spot;
    out.spotLabel = spot ? g.interact.labelOf([...g.interact.map.values()].find((i) => i.owner === park && i.spot === spot) || {}) : null;
    c.paused = false; return out;`);
  clothesSeen[s] = r.clothes;
  ok(`${s}: season is active and the park offers its own activity`, r.season === s && r.hasSeasonalSpot, r);
}
ok('people wear light / tee / rain / coat clothes by season', clothesSeen.spring === 'light' && clothesSeen.summer === 'tee' && clothesSeen.monsoon === 'rain' && clothesSeen.winter === 'coat', clothesSeen);
r = await S(`const c = g.clock; c.setDate(2025, 2, 10); const out = {}; const farm = g.world.firstOfType('farm'); out.farm = !!farm; return out;`);
ok('there is a farm to test seasonal crops on', r.farm === true, r);
// crops grow at full speed in season and half speed out of season; rain boosts them
r = await S(`const out = {}; const c = g.clock; c.paused = false; c.setSpeed(1); const farm = g.world.firstOfType('farm'); out.plots = farm.model.plots.length;
  const grow = (month, crop) => { c.setDate(2025, month, 12); g.weather.force('sunny'); window.__step(3, 0.1); farm.plotState[0] = { crop, t: 0, watered: false }; window.__step(20, 0.1); const t = farm.plotState[0].t; farm.plotState[0] = { crop: null, t: 0 }; return +t.toFixed(1); };
  out.springTomato = grow(2, 'tomato'); out.springCorn = grow(2, 'corn'); out.summerCorn = grow(5, 'corn'); out.winterCorn = grow(0, 'corn'); out.monsoonLettuce = grow(8, 'lettuce');
  c.setDate(2025, 2, 12); g.weather.force('heavyRain'); window.__step(10, 0.1); farm.plotState[0] = { crop: 'tomato', t: 0, watered: false }; window.__step(20, 0.1); out.rainTomato = +farm.plotState[0].t.toFixed(1); farm.plotState[0] = { crop: null, t: 0 }; g.weather.force('sunny');
  return out;`);
ok('farm: in-season crops grow at full speed, out-of-season crops at half speed', r.plots >= 1 && Math.abs(r.springTomato - 20) < 2 && Math.abs(r.springCorn - 10) < 2 && Math.abs(r.summerCorn - 20) < 2 && Math.abs(r.winterCorn - 10) < 2 && Math.abs(r.monsoonLettuce - 20) < 2, r);
ok('farm: rain makes crops grow faster than sunshine', r.rainTomato > r.springTomato * 1.3, r);

// ---------------------------------------------------------------- weather
t.section('weather: all 7 types, smooth blending, gameplay hooks');
const WX = ['sunny', 'cloudy', 'lightRain', 'heavyRain', 'storm', 'fog', 'windy'];
const W = {};
for (const id of WX) {
  r = await S(`g.clock.paused = true; g.clock.setTime(11); g.clock.setDate(2025, 2, 10); g.weather.wet = 0; g.weather.force('${id}'); window.__step(10, 0.1);
    const wx = g.weather; const out = { id: wx.id, rain: +wx.cur.rain.toFixed(2), fog: +wx.cur.fog.toFixed(2), wind: +wx.cur.wind.toFixed(2), light: +wx.cur.light.toFixed(2), raining: wx.raining, heavy: wx.heavy, storm: wx.storm, foggy: wx.foggy,
      bus: wx.serviceOk('bus'), train: wx.serviceOk('train'), ship: wx.serviceOk('ship'), plane: wx.serviceOk('plane'), slow: +wx.walkSlow.toFixed(3), crop: +wx.cropBoost.toFixed(2), outdoor: +wx.incomeMul('outdoor').toFixed(2), indoor: +wx.incomeMul('indoor').toFixed(2),
      umbrella: g.player.person.umbOn, name: wx.def.name, icon: wx.def.icon, sunVis: g.sky.night };
    g.clock.paused = false; return out;`);
  W[id] = r;
}
ok('all seven weather types can be forced and settle (rain / fog / wind levels match)', WX.every((id) => W[id].id === id) && W.sunny.rain === 0 && W.lightRain.rain > 0.3 && W.heavyRain.rain > 0.9 && W.storm.rain > 0.9 && W.fog.fog > 0.85 && W.windy.wind > 0.9, W);
ok('raining / heavy / storm / foggy flags are right', !W.sunny.raining && W.lightRain.raining && !W.lightRain.heavy && W.heavyRain.heavy && W.storm.storm && W.fog.foggy && !W.cloudy.foggy, WX.map((id) => [id, W[id].raining, W[id].heavy, W[id].storm, W[id].foggy]));
ok('service matrix: storms stop buses and trains; ships and planes stop in storm / heavy rain / fog', W.sunny.bus && W.sunny.train && W.sunny.ship && W.sunny.plane && !W.storm.bus && !W.storm.train && !W.storm.ship && !W.storm.plane && !W.heavyRain.ship && !W.heavyRain.plane && !W.fog.ship && !W.fog.plane && W.heavyRain.bus && W.fog.bus && W.windy.plane, WX.map((id) => [id, W[id].bus, W[id].train, W[id].ship, W[id].plane]));
ok('rain slows walking and boosts crops; outdoor stalls earn less and cafes more in rain', W.heavyRain.slow < 1 && W.sunny.slow >= 0.99 && W.heavyRain.crop > W.sunny.crop && W.heavyRain.outdoor < 1 && W.heavyRain.indoor > 1, { sunny: W.sunny, heavy: W.heavyRain });
r = await S(`const out = {}; g.save.owned.umbrella = true; g.player.teleport(-3, 2, 0); g.weather.force('heavyRain'); window.__step(8, 0.1); out.rainUmb = g.player.person.umbOn; g.weather.force('sunny'); window.__step(10, 0.1); out.sunUmb = g.player.person.umbOn; return out;`);
ok('the umbrella opens in the rain and closes in the sun (if owned)', r.rainUmb === true && !r.sunUmb, r);
r = await S(`const out = {}; g.weather.force('storm'); const bus = g.world.bus; const b0 = bus && bus.bus.running; window.__step(20, 0.1); out.stormRun = bus ? bus.bus.running : null; g.weather.force('sunny'); window.__step(20, 0.1); out.sunRun = bus ? bus.bus.running : null; out.hasBus = !!bus; return out;`);
ok('the bus stops running in a storm and resumes in sunshine', r.hasBus && r.stormRun === false && r.sunRun === true, r);
r = await S(`const out = { n: 0, bad: [] }; for (const id of ${JSON.stringify(WX)}) { g.weather.force(id); window.__step(3, 0.1); const e = window.__check(); out.n++; if (e.length) out.bad.push([id, e]); } g.weather.force('sunny'); return out;`);
ok('invariants hold in every weather', r.bad.length === 0, r);
// random weather by season: simulate many weather changes and make sure season odds are respected (winter: no heavy rain / storms)
r = await S(`const out = {}; const wx = g.weather; for (const [s, m] of [['winter', 0], ['summer', 5], ['monsoon', 8]]) { g.clock.setDate(2025, m, 12); const seen = {}; for (let i = 0; i < 300; i++) { wx.setWeather ? 0 : 0; const id = wx.choose(); seen[id] = (seen[id] || 0) + 1; } out[s] = seen; } return out;`);
ok('winter never rolls heavy rain or storms; monsoon rolls plenty of rain; summer is mostly sunny', !(r.winter.heavyRain || r.winter.storm) && ((r.monsoon.lightRain || 0) + (r.monsoon.heavyRain || 0)) > 60 && (r.summer.sunny || 0) > 100, r);
r = await S(`g.weather.force('sunny'); const out = {}; g.clock.paused = false; g.clock.setSpeed(4); g.clock.setDate(2025, 8, 12); const seen = new Set(); for (let i = 0; i < 400; i++) { window.__step(20, 0.1); seen.add(g.weather.id); } g.clock.setSpeed(1); out.seen = [...seen]; return out;`);
ok('weather changes by itself over time (several different types in a long monsoon run)', r.seen.length >= 3, r);

// ---------------------------------------------------------------- festivals
t.section('festivals: dates, decorations, tokens, stall, birthday');
const FEST = [['newyear', 0, 1], ['colours', 2, 14], ['cityday', 4, 1], ['monsoon', 7, 15], ['harvest', 9, 20], ['lights', 10, 12], ['christmas', 11, 25]];
for (const [id, m, d] of FEST) {
  r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, ${m}, ${d}); c.setTime(11); g.weather.force('sunny'); window.__step(3, 0.1); const f = g.festival; window.__step(2, 0.1);
    const out = { active: f.current && f.current.id, items: f.items.length, tokenKey: f.tokenKey, stall: !!f.stallIt };
    const names = (f.current && f.current.items || []).length; out.shopItems = names;
    // night version (fireworks, lights glow)
    c.setTime(21); window.__step(6, 0.1); out.nightItems = f.items.length; out.fw = f.fw ? !!(f.fw.active || f.fw.on || f.fw.running) : null;
    const e = window.__check(); out.inv = e; c.paused = false; return out;`);
  ok(`${id}: starts on its date (m${m + 1}/d${d}) with decorations${r.stall ? ', stall' : ''}`, r.active === id && r.items >= 1 && r.inv.length === 0, r);
}
r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, 11, 24); c.setTime(19); window.__step(3, 0.1); const eve = g.festival.current && g.festival.current.id; c.setTime(10); window.__step(3, 0.1); const morn = g.festival.current && g.festival.current.id; c.paused = false; return { eve, morn };`);
ok('Christmas Eve evening already shows the Christmas decorations (eve festival), not in the morning', r.eve === 'christmas' && !r.morn, r);
r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, 5, 20); c.setTime(11); window.__step(3, 0.1); const f = g.festival; const out = { current: f.current && f.current.id, items: f.items.length }; c.paused = false; return out;`);
ok('an ordinary day has no festival decorations', !r.current && r.items === 0, r);
// festival stall + tokens
r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, 10, 12); c.setTime(11); window.__step(4, 0.1); const f = g.festival; const out = { id: f.current && f.current.id };
  const its = [...g.interact.map.values()].filter((i) => i.kind === 'festival' || /festival|stall/i.test(String(i.id))); out.interacts = its.length; out.tokens0 = g.save.inv.token || 0;
  out.open = typeof g.ui.openFestivalShop === 'function'; c.paused = false; return out;`);
console.log('  festival probe:', JSON.stringify(r));
r = await S(`const f = g.festival; const out = {}; g.events.emit('birthday', 31); window.__step(2, 0.1); out.bday = f.birthdayDay; out.balloons = !!f.bday; out.visibleOutside = f.bday ? f.bday.visible : null;
  g.player.teleport(...g.world.homeBuilding().toWorld(0, 0), 0); window.__step(1, 0.1); out.insideId = g.player.insideId; out.visibleInside = f.bday ? f.bday.visible : null;
  g.clock.setTime(8); window.__step(0.2, 0.1); g.clock.absDay += 2; g.events.emit('day', g.clock.absDay); out.cleared = f.birthdayDay < 0 || !f.bday; return out;`);
ok('birthday: balloons appear at the house (hidden while indoors) and are cleared two days later', r.balloons && r.visibleOutside === true && r.visibleInside === false && r.cleared, r);

// ---------------------------------------------------------------- routines, shop hours, timetables
// tokens, stall, keepsakes, and the stall's collision must be released when the festival ends
r = await S(`const c = g.clock; c.paused = true; g.save.inv.token = 0; g.save.festival.items = []; g.save.festival.spawned = ''; const grid = g.world.grid; const blocked0 = grid.blocked.reduce((a, b) => a + b, 0);
  c.setDate(2025, 10, 12); c.setTime(11); window.__step(4, 0.1); const f = g.festival; const cells = f.stallCells ? [...f.stallCells] : []; const out = { id: f.current && f.current.id, stallCells: cells.length, held: cells.filter((i) => grid.blocked[i]).length };
  const N = g.world.nodes; const toks = N.pickups.list.filter((p) => p.res === 'token'); out.tokens = toks.length;
  for (const p of toks) { g.player.teleport(p.x + 0.3, p.z, 0); window.__step(1.2, 0.05); }
  out.collected = g.save.inv.token;
  const st = [...g.interact.map.values()].find((i) => i.kind === 'festival'); out.stall = !!st; if (st) { st.run(); await new Promise((r) => setTimeout(r, 250)); out.tiles = document.querySelectorAll('.panel .tile').length; const btn = [...document.querySelectorAll('.panel .tile button')].find((b) => !b.disabled); if (btn) { btn.click(); await new Promise((r) => setTimeout(r, 150)); } out.owned = g.save.festival.items.length; out.tokensLeft = g.save.inv.token; g.ui.closeAll(); }
  c.setDate(2025, 5, 20); c.setTime(11); window.__step(4, 0.1); out.after = f.current ? f.current.id : null; out.cellsAfter = cells.filter((i) => grid.blocked[i]).length; out.blockedAfter = grid.blocked.reduce((a, b) => a + b, 0) - blocked0; c.paused = false; return out;`);
ok('festival tokens: 10 spawn, walking over them collects them', r.id === 'lights' && r.tokens >= 8 && r.collected >= 7, r);
ok('festival stall: opens, a keepsake can be bought with tokens', r.stall && r.tiles === 3 && r.owned === 1 && r.tokensLeft < r.collected, r);
ok('when the festival is over the stall and its collision block are gone (no invisible wall left in the park)', r.after === null && r.stallCells > 0 && r.held === r.stallCells && r.cellsAfter === 0, r);

t.section('NPC routines (weekday vs weekend) and shop hours');
await S(`g.clock.paused = true; g.weather.force('sunny'); g.clock.setDate(2025, 2, 5);`);   // Wednesday
const goals = {};
for (const [label, date] of [['weekday', [2, 5]], ['saturday', [2, 8]], ['sunday', [2, 9]]]) {
  goals[label] = {};
  for (const h of [3, 7.5, 9.5, 12.5, 15.5, 18.5, 21.5]) {
    const g1 = await S(`const c = g.clock; c.paused = false; c.setSpeed(1); c.setDate(2025, ${date[0]}, ${date[1]}); c.setTime(${h}); g.world.npcs.resync(); window.__step(12, 0.1); const w = g.world; const res = {}; for (const n of w.npcs.list) res[n.id] = n.goal + (n.hidden ? '(in)' : ''); return res;`);
    goals[label][h] = g1;
  }
}
const ids = Object.keys(goals.weekday[3]);
ok('the town has several people with their own routines', ids.length >= 4, ids);
const schedChanges = ids.filter((id) => new Set(Object.values(goals.weekday).map((m) => m[id])).size >= 3).length;
ok('people change what they are doing through the day (3+ different activities)', schedChanges >= Math.min(4, ids.length), schedChanges);
const wkDiff = ids.filter((id) => JSON.stringify(Object.values(goals.weekday).map((m) => m[id])) !== JSON.stringify(Object.values(goals.sunday).map((m) => m[id]))).length;
ok('weekend routines differ from weekdays for most people', wkDiff >= Math.ceil(ids.length / 2), { wkDiff, of: ids.length });
ok('nearly everyone is asleep / at home at 03:00 (only a night owl may be out strolling)', ids.filter((id) => /sleep|home|off/.test(goals.weekday[3][id])).length >= ids.length - 1 && ids.filter((id) => /stroll/.test(goals.weekday[3][id])).every((id) => id === 'sana'), goals.weekday[3]);
r = await S(`const out = {}; const w = g.world; const c = g.clock; c.paused = true; const types = ['grocery', 'cafe', 'restaurant', 'school', 'clinic', 'factory'];
  for (const [label, d] of [['wed', [2, 5]], ['sat', [2, 8]], ['sun', [2, 9]]]) { out[label] = {}; for (const h of [6, 9, 13, 19, 22]) { c.setDate(2025, d[0], d[1]); c.setTime(h); out[label][h] = types.map((tp) => { const b = w.firstOfType(tp); return b ? (b.isOpen ? 'O' : 'x') : '-'; }).join(''); } } c.paused = false; return { out, types };`);
console.log('  shop hours (grocery cafe restaurant school clinic factory):', JSON.stringify(r.out));
ok('shops are closed at 06:00 and open at midday on a weekday', r.out.wed[6].slice(0, 2) === 'xx' && r.out.wed[13][0] === 'O' && r.out.wed[13][1] === 'O', r.out.wed);
ok('opening hours differ between weekday, Saturday and Sunday for at least one building', JSON.stringify(r.out.wed) !== JSON.stringify(r.out.sun) || JSON.stringify(r.out.wed) !== JSON.stringify(r.out.sat), r.out);
r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, 2, 5); const b = g.world.firstOfType('grocery'); const sp = b.model.spots.find((q) => q.kind === 'shop'); const it = [...g.interact.map.values()].find((i) => i.owner === b && i.spot === sp);
  const out = {}; g.ui.closeAll(); c.setTime(23); window.__step(2, 0.1); out.labelClosed = g.interact.labelOf(it); g.player.teleport(...b.toWorld(sp.x - 0.3, sp.z + 0.4), 0); g.act.useSpot(b, sp); await new Promise((r) => setTimeout(r, 250)); out.panelClosed = document.querySelectorAll('.panel .tile').length; g.ui.closeAll();
  c.setTime(11); window.__step(2, 0.1); out.labelOpen = g.interact.labelOf(it); g.act.useSpot(b, sp); await new Promise((r) => setTimeout(r, 250)); out.panelOpen = document.querySelectorAll('.panel .tile').length; g.ui.closeAll(); c.paused = false; return out;`);
ok('closed grocery: the counter says it is closed and does not open the shop; at 11:00 it opens', /clos|opens/i.test(r.labelClosed) && r.panelClosed === 0 && r.panelOpen >= 6, r);

t.section('transport timetables');
r = await S(`const c = g.clock; c.paused = true; c.setDate(2025, 2, 5); const out = {}; for (const h of [5, 5.4, 5.6, 12, 23.4, 23.6]) { c.setTime(h); window.__step(0.2, 0.1); out['bus' + h] = g.world.bus ? g.world.bus.bus.running : null; } c.paused = false; return out;`);
ok('buses run 05:30-23:30 only', r.bus5 === false && r['bus5.4'] === false && r['bus5.6'] === true && r.bus12 === true && r['bus23.4'] === true && r['bus23.6'] === false, r);

process.exitCode = await t.done();
