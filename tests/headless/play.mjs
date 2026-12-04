// Gameplay checks driven through the real game objects (headless Chrome over a pipe).
import { launch, boot, report, sleep, PLAY } from './lib.mjs';

const t = await launch({ w: 1000, h: 460 });
await boot(t, { wait: 2500 });
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('PASS', name, extra !== undefined ? JSON.stringify(extra) : ''); } else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
const E = (fn, ...a) => t.ev(fn, ...a);
const S = (code) => E(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
const click = async (text) => E((tx) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(tx) && x.offsetParent !== null); if (b) { b.click(); return true; } return false; }, text);

// ---------- 1. baby leash ----------
await E(() => window.__TL.G.startPlay(true));
await sleep(800);
let r = await S('const P = g.player; const hb = g.world.homeBuilding(); return { form: g.life.form, inside: P.insideId, home: hb.id, pos: [P.x, P.z] };');
ok('baby starts inside home', r.form === 'baby' && r.inside === r.home, r);
await E(() => { const G = window.__TL.G; G.input.move.x = 0; G.input.move.y = 1; });
await sleep(2500);
await E(() => { const G = window.__TL.G; G.input.move.x = 1; G.input.move.y = -1; });
await sleep(4000);
await E(() => { const G = window.__TL.G; G.input.move.x = 0; G.input.move.y = 0; });
r = await S('return { inside: g.player.insideId, pos: [g.player.x, g.player.z] };');
ok('baby cannot leave the house', r.inside === 1, r);

// ---------- 2. grow up, sleeping + time skip ----------
await S('g.life.setAge(25); g.player.refreshLook(); g.refreshHomeToys(); g.life.needs.energy = 20; g.clock.setTime(22.5); g.weather.force("sunny");');
await sleep(500);
r = await S('const b = g.world.homeBuilding(); const s = b.model.spots.find(q => q.id === "bed"); g.player.teleport(...b.toWorld(-1.5, -0.8)); await new Promise(r => setTimeout(r, 400)); g.act.useSpot(b, s); return !!document.querySelector(".dlg");');
ok('sleep choice appears', r === true);
const day0 = await S('return g.clock.absDay;');
await click('Sleep until morning');
for (let i = 0; i < 120; i++) { await sleep(1000); const s = await S('return g.act.sleeping;'); if (!s && i > 3) break; }
await sleep(800);
r = await S('return { day: g.clock.absDay, hour: g.clock.hour, energy: g.life.needs.energy, sleeping: g.act.sleeping };');
ok('slept to next morning', r.day === day0 + 1 && r.hour >= 6.9 && r.hour < 9 && r.energy >= 95, r);

// ---------- 3. resources: chop a tree ----------
r = await S(`const N = g.world.nodes; const n = N.list.find(q => q.kind === 'tree' && q.state === 'ready'); g.player.teleport(n.x + 1.0, n.z + 1.0, 0); g.cam.snap(n.x, 0.5, n.z); const before = g.save.inv.wood; for (let i = 0; i < 3; i++) { g.act.hitNode(n); await new Promise(r => setTimeout(r, 120)); } for (let k = 0; k < 60 && g.save.inv.wood <= before; k++) await new Promise(r => setTimeout(r, 250)); const P = g.player; return { before, after: g.save.inv.wood, state: n.state };`);
ok('chopping a tree gives wood', r.after > r.before && r.state === 'cool', r);

// ---------- 4. shop ----------
r = await S(`const gr = g.world.firstOfType('grocery'); g.save.inv.coins = 500; g.clock.setTime(10); g.ui.openShop('market', gr); const before = g.save.inv.veg; const it = { id: 'carrot', icon: '🥕', name: 'Carrots', give: { veg: 3 }, price: 6 }; g.ui.buyItem(it); const ok = g.save.inv.veg === before + 3; g.ui.closeAll(); return { ok, coins: g.save.inv.coins };`);
ok('buying vegetables works', r.ok && r.coins >= 494, r);

// ---------- 5. eating + needs ----------
r = await S(`g.life.needs.hunger = 10; g.save.inv.meal = 2; g.act.eatItem('meal', null); for (let i = 0; i < 150 && g.act.busy(); i++) await new Promise(r => setTimeout(r, 100)); return { hunger: g.life.needs.hunger, meals: g.save.inv.meal };`);
ok('eating restores hunger', r.hunger > 55 && r.meals === 1, r);

// ---------- 6. build: decor, house, construction, upgrade ----------
r = await S(`g.save.inv.coins = 3000; g.save.inv.wood = 60; g.save.inv.brick = 60; g.save.inv.metal = 30; g.save.inv.mat = 30; g.save.inv.stone = 20;
  g.build.open(); const w = g.world; let spot = null;
  for (let tz = 2; tz < 14 && !spot; tz++) for (let tx = 10; tx < 17 && !spot; tx++) { if (w.canPlace('house', tx, tz, 0).ok) spot = [tx, tz]; }
  if (!spot) for (let tz = -18; tz < 18 && !spot; tz++) for (let tx = -18; tx < 18 && !spot; tx++) { if (w.canPlace('house', tx, tz, 0).ok) spot = [tx, tz]; }
  g.build.select('building', 'house'); g.build.setPos(spot[0], spot[1]); const valid = g.build.valid; g.build.confirm();
  const b = [...w.buildings.values()].find(q => q.state === 'building');
  return { spot, valid, hasSite: !!b, id: b && b.id };`);
ok('house placed as construction site', r.valid && r.hasSite, r);
r = await S(`const b = [...g.world.buildings.values()].find(q => q.state === 'building'); const p0 = b.progress; for (let i = 0; i < 40 && b.state !== 'done'; i++) { g.act.buildCool = 0; g.act.helpBuild(b); await new Promise(r => setTimeout(r, 60)); } await new Promise(r => setTimeout(r, 1200)); return { p0, state: b.state, level: b.level, built: g.save.stats.built };`);
ok('construction completes when helped', r.state === 'done', r);
r = await S(`const b = [...g.world.buildings.values()].filter(q => q.type === 'house' && !q.fixed)[0]; g.build.upgrade(b); await new Promise(r => setTimeout(r, 800)); return { level: b.level };`);
ok('upgrade raises level', r.level === 2, r);
r = await S(`g.build.select('building', 'bench'); const w = g.world; let s = null; for (let tz = 2; tz < 14 && !s; tz++) for (let tx = -8; tx < 10 && !s; tx++) if (w.canPlace('bench', tx, tz, 0).ok) s = [tx, tz]; g.build.setPos(s[0], s[1]); const n0 = w.decors.size; g.build.confirm(); g.build.close(); return { n0, n1: w.decors.size };`);
ok('decor placement works', r.n1 === r.n0 + 1, r);

// ---------- 7. bus ----------
r = await S(`g.clock.setTime(10); g.weather.force('sunny'); const bus = g.world.bus; const st = bus.stops[0]; g.player.teleport(st.x, st.z, 0); g.cam.snap(st.x, 0.5, st.z);
  bus.bus.s = st.s - 3; bus.bus.state = 'drive'; bus.bus.running = true; const c0 = g.save.inv.coins; window.__fc = 0; (function fr() { window.__fc++; requestAnimationFrame(fr); })(); const tStart = performance.now();
  const tally = {}; let clears = 0; const oc = bus.clearWay.bind(bus); bus.clearWay = (n, y) => { clears++; return oc(n, y); };
  for (let i = 0; i < 330 && !(bus.bus.state === 'dwell' && bus.bus.atStop === st.id); i++) { await new Promise(r => setTimeout(r, 120)); if (bus.bus.hold) { const q = bus.blocker(bus.bus.x, bus.bus.z, bus.bus.yaw, 3.4, 0.75, null, false, !!bus.waitingAt); const id = q ? (q.person ? (q.person === g.player ? 'PLAYER' : q.person.id + '@' + Math.round(Math.hypot(q.person.x - bus.bus.x, q.person.z - bus.bus.z) * 10) / 10) : 'other') : 'none'; tally[id] = (tally[id] || 0) + 1; } }   // real time: the bus moves with the render loop, which crawls (3 fps) in headless software rendering
  const dw = bus.bus.state === 'dwell'; g.act.busStop(st); await new Promise(r => setTimeout(r, 300));
  const bs = bus.bus; const bl = bus.blocker(bs.x, bs.z, bs.yaw, 3.4, 0.75, null, false, !!bus.waitingAt);
  return { dw, rider: bus.rider, mode: g.player.mode, fare: c0 - g.save.inv.coins, diag: dw ? undefined : { tally, clears, secs: Math.round((performance.now() - tStart) / 1000), frames: window.__fc, state: bs.state, speed: +bs.speed.toFixed(2), hold: bs.hold, holdT: +(bs.holdT || 0).toFixed(1), running: bs.running, left: +(st.s - bs.s).toFixed(2), hour: +g.clock.hour.toFixed(1), blocker: bl ? (bl.person ? (bl.person === g.player ? 'PLAYER' : bl.person.id) : bl.car ? 'car' : 'bus') : null, svc: g.weather.serviceOk('bus'), wait: bus.waitingAt } };`);
ok('can board the bus at a stop', r.dw && r.rider && r.mode === 'bus' && r.fare === 2, r);
r = await S(`const bus = g.world.bus; const s0 = bus.bus.s; await new Promise(r => setTimeout(r, 9000)); const moved = bus.bus.s !== s0 || bus.bus.state === 'dwell'; bus.wantOff = true; for (let i = 0; i < 160 && bus.rider; i++) await new Promise(r => setTimeout(r, 150)); return { moved, rider: bus.rider, mode: g.player.mode, pos: [g.player.x, g.player.z] };`);
ok('bus rides and drops the player off', r.moved && !r.rider && r.mode === 'walk', r);

// ---------- 8. minigames build their UI + resolve ----------
for (const k of ['cook', 'clean', 'pick', 'serve', 'sort', 'quiz']) {
  r = await S(`const p = g.mg.run('${k}', { name: 'Test', what: 'dishes', season: 'spring' }); await new Promise(r => setTimeout(r, 600)); const shown = document.querySelector('#mg .mgbox') !== null; g.mg.end({ stars: 2, score: 2, items: { veg: 2, fruit: 1 } }, true); const res = await p; return { shown, stars: res.stars };`);
  ok('minigame ' + k, r.shown && r.stars === 2, r);
}

// ---------- 9. time controls ----------
r = await S(`g.clock.setTime(9); g.clock.paused = false; g.clock.speed = 1; const h0 = g.clock.hour; await new Promise(r => setTimeout(r, 3000)); const d1 = g.clock.hour - h0; g.clock.setSpeed(4); const h1 = g.clock.hour; await new Promise(r => setTimeout(r, 3000)); const d4 = g.clock.hour - h1; g.clock.togglePause(); const h2 = g.clock.hour; await new Promise(r => setTimeout(r, 1500)); const dp = g.clock.hour - h2; g.clock.togglePause(); g.clock.setSpeed(1); return { d1, d4, dp, dayLen: g.clock.dayLen };`);
ok('speed 4x is faster than 1x and pause stops time', r.d4 > r.d1 * 2.5 && Math.abs(r.dp) < 1e-9 && r.dayLen === 1080, r);

// ---------- 10. calendar + seasons ----------
r = await S(`g.clock.setDate(2025, 2, 3); const a = g.clock.date; const wd0 = a.weekday; g.clock.setDate(2025, 1, 28); g.clock.advanceHours(24); const f = g.clock.date; g.clock.setDate(2024, 1, 28); g.clock.advanceHours(24); const lp = g.clock.date; return { wd0, f1: [f.month, f.day], leap: [lp.month, lp.day], seasons: ['spring','summer','monsoon','winter'].length };`);
ok('calendar: Monday start, Feb 28 -> Mar 1, leap year Feb 29', r.wd0 === 0 && r.f1[0] === 2 && r.f1[1] === 1 && r.leap[0] === 1 && r.leap[1] === 29, r);
r = await S(`const out = []; for (const m of [0, 2, 5, 8, 10]) { g.clock.setDate(2025, m, 15); out.push(g.clock.season); } return out;`);
ok('seasons by month', JSON.stringify(r) === JSON.stringify(['winter', 'spring', 'summer', 'monsoon', 'winter']), r);

// ---------- 11. weather affects service ----------
r = await S(`g.weather.force('storm'); const a = g.weather.serviceOk('bus'); g.weather.force('sunny'); const b = g.weather.serviceOk('bus'); return { a, b };`);
ok('storm suspends the bus', r.a === false && r.b === true, r);

// ---------- 12. quests + save/load ----------
r = await S(`g.clock.setDate(2025, 2, 10); g.clock.setTime(8); g.quests.roll(false); const n = g.quests.tasks.length; g.quests.event('shower'); g.quests.event('eat'); g.saveGame(); return { n, done: g.quests.tasks.filter(t => t.p >= t.n).length, day: g.clock.absDay, h: g.clock.hour, age: g.life.age, coins: g.save.inv.coins, b: g.homeWorld.buildings.size };`);
ok('daily list has tasks and progresses', r.n >= 5 && r.done >= 2, r);
const before = r;
await t.page.reload({ waitUntil: 'load' });
await t.page.waitForFunction(() => window.__stage === 'ready', { timeout: 30000 });
await sleep(1500);
r = await S(`const has = document.querySelector('#title') !== null; return { has, day: g.clock.absDay, h: g.clock.hour, age: g.life.age, coins: g.save.inv.coins, b: g.homeWorld.buildings.size, wx: g.weather.id };`);
ok('save restores date, time, age, coins and buildings', r.has && r.day === before.day && Math.abs(r.h - before.h) < 0.5 && Math.abs(r.age - before.age) < 0.5 && r.coins === before.coins && r.b === before.b, r);

console.log('RESULT', pass, 'passed', fail, 'failed');
report(t);
await t.browser.close();
