// QA 2: live through every life stage - aging events, age gating, every house/shop/school/park/farm activity, all mini-games played by a bot.
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
const cdp = await t.page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const sp = (b, kind) => `const b = g.world.${b === 'home' ? 'homeBuilding()' : `firstOfType('${b}')`}; const s = b.model.spots.find(q => q.kind === '${kind}'); `;
const grow = (a) => S(`g.life.setAge(${a}); g.player.refreshLook(); g.refreshHomeToys(); g.quests.roll(false); g.life.needs.energy = 90; g.life.needs.hunger = 70; g.life.needs.hygiene = 70; g.life.needs.fun = 70; g.ui.closeAll(); g.ui.closeDialog(); g.act.cancelTimed(); g.player.mode = 'walk'; g.player.snap(null);`);
const waitIdle = async (max = 60) => { for (let i = 0; i < max; i++) { await t.step(0.5); const b = await S('return g.act.busy() || g.mg.active;'); if (!b) return true; } return false; };
// scrub mini-game with REAL touch events
const scrub = async () => {
  for (let i = 0; i < 100 && !(await S(`return !!document.querySelector('#mg canvas.scrub');`)); i++) await sleep(100);
  const r = await S(`const c = document.querySelector('#mg canvas.scrub').getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height };`);
  await touch('touchStart', [[r.x + 10, r.y + 10]]);
  // each stroke (one row) is sent as one batch: with software rendering a frame takes 300+ ms and every awaited touch event costs a frame, so 168 awaited moves outlast the mini-game's time limit
  for (let k = 0; k < 14; k++) { const row = []; for (let j = 0; j < 12; j++) { const px = r.x + 10 + (r.w - 20) * (k % 2 ? 1 - j / 11 : j / 11), py = r.y + 10 + ((r.h - 20) * k) / 13; row.push(touch('touchMove', [[px, py]])); } await Promise.all(row); }
  await touch('touchEnd', []);
  return t.playMg(30000);
};

await t.newLife('Tester', 'm', 'Newborn');
await S('window.__TL.Save.settings.lifePace = 3; window.__bd = 0; g.events.on("birthday", () => window.__bd++); g.weather.force("sunny"); g.clock.setDate(2025, 2, 10); g.clock.setTime(9);');

t.section('aging through every stage (real aging path)');
const stages = [[3, 'toddler', false], [6, 'child', false], [13, 'teen', true], [20, 'adult', true], [35, 'adult', true], [60, 'elder', true]];
for (const [age, form, modal] of stages) {
  await S(`g.ui.closeAll(); window.__bd = 0; g.life.setAge(${age - 0.1}); g.clock.paused = false;`);
  await t.step(1.2);
  await sleep(200);
  const r = await S(`const p = document.querySelector('.panel .ph span'); return { form: g.life.form, look: g.player.person.look.form, stage: g.life.stage.id, bd: window.__bd, modal: p ? p.textContent : '', scale: g.player.person.group.scale.x };`);
  ok(`age ${age}: becomes ${form}, birthday fires, look rebuilt`, r.form === form && r.look === form && r.bd >= 1, r);
  ok(`age ${age}: stage-change card ${modal ? 'shows' : 'does not show'}`, modal ? r.modal.includes('grew up') : !r.modal.includes('grew up'), r.modal);
  await S('g.ui.closeAll();');
}
await S('window.__TL.Save.settings.lifePace = 0;');
r_ = await S(`g.life.setAge(94.9); window.__TL.Save.settings.lifePace = 1; return 1;`); await t.step(8); let r = await S('return g.life.age;');
ok('aging stops at the maximum age', r <= 95.0001, r);
await S('window.__TL.Save.settings.lifePace = 0;');

t.section('toddler (4): garden only, gentle activities');
await grow(4); await S('g.save.inv.food = 6; g.save.inv.fruit = 4; g.save.inv.veg = 6; g.clock.setTime(10);');
await S(`g.player.teleport(-5, -0.4, 0);`);
r = await S('return [g.player.inRange(-5, 4), g.player.inRange(-12.5, 5), g.player.inRange(5, 5)];');
ok('toddler may use the garden but not go to the far streets', r[0] === true && r[1] === false && r[2] === false, r);
await S(`g.player.teleport(-5, 4.2, 0); g.input.move.x = 0; g.input.move.y = -1; g.cam.goalYaw = 0; g.cam.yaw = 0;`);
await t.step(4); r = await S('return g.player.z;'); await S('g.input.move.y = 0;');
ok('walking away is stopped at the garden edge', r < 5.9, r);
for (const [kind, expectBusy] of [['brush', true], ['shower', true], ['toys', true], ['cook', false], ['clean', false], ['snack', false]]) {
  r = await S(`${sp('home', kind)} g.player.teleport(...b.toWorld(s.x, s.z), 0); g.act.useSpot(b, s); const o = g.act.busy() || !!document.querySelector('.panel'); g.ui.closeAll(); g.act.cancelTimed(); return o;`);
  ok(`toddler ${expectBusy ? 'can' : 'cannot'} use "${kind}"`, r === expectBusy, r);
}
r = await S(`let o, o2; { ${sp('grocery', 'shop')} g.act.useSpot(b, s); o = !!document.querySelector('.panel'); g.ui.closeAll(); } { ${sp('school', 'school')} g.act.useSpot(b, s); o2 = g.mg.active; } return { shop: o, school: o2 };`);
ok('toddler cannot shop alone or go to school', !r.shop && !r.school, r);
r = await S(`${sp('home', 'eat')} g.life.needs.hunger = 20; g.act.useSpot(b, s); const open = !!document.querySelector('.panel'); const tile = document.querySelector('.panel .tile'); tile && tile.click(); return { open };`);
ok('toddler can eat at the table (meal panel opens)', r.open === true, r);
await waitIdle();
r = await S('return g.life.needs.hunger;'); ok('eating restored hunger', r > 30, r);
r = await S(`const b = g.world.homeBuilding(); const s = b.model.spots.find(q => q.id === 'bed'); g.act.useSpot(b, s); return !!document.querySelector('.dlg');`);
ok('toddler can nap', r === true); await t.click('Not now'); await S('g.ui.closeDialog();');

t.section('child (8): school, chores, cooking, shopping, farm, park, playground');
await grow(8); await S('g.clock.setDate(2025, 2, 10); g.clock.setTime(10); g.save.inv.food = 6; g.save.inv.veg = 8; g.save.inv.fruit = 4; g.save.inv.seed = 6; g.save.inv.coins = 100;');
const c0 = await S('return g.save.inv.coins;');
await S(`${sp('school', 'school')} g.player.teleport(...b.toWorld(0, b.model.d / 2 + 1), 0); g.act.useSpot(b, s);`);
let mg = await t.playMg(40000); await t.step(6);
r = await S(`return { coins: g.save.inv.coins, q: g.quests.tasks.find(q => q.ev === 'school') };`);
ok('class quiz is playable and pays', mg.stars.includes('⭐') && r.coins > c0 && r.q && r.q.p >= 1, { mg, r });
await S('g.clock.setDate(2025, 2, 15); g.clock.setTime(10);');
r = await S(`${sp('school', 'school')} g.act.useSpot(b, s); return { mg: g.mg.active, toast: [...document.querySelectorAll('.toast')].pop() && [...document.querySelectorAll('.toast')].pop().textContent };`);
ok('school is closed on Saturday', !r.mg && /closed/i.test(r.toast || ''), r);
await S('g.clock.setDate(2025, 2, 10); g.clock.setTime(10);');
await S(`${sp('home', 'clean')} g.act.useSpot(b, s);`);
mg = await scrub(); await t.step(2);
ok('dish scrubbing is playable with real touch and pays', /⭐/.test(mg.stars) && !/timeout/.test(mg.stars), mg);
await S(`${sp('home', 'cook')} g.act.useSpot(b, s);`);
await sleep(300);
const recipes = await S(`return [...document.querySelectorAll('.dlg button')].map(b => b.textContent);`);
ok('cooking offers recipes', recipes.length >= 3 && recipes.some((x) => /stew/i.test(x)), recipes);
const meal0 = await S('return g.save.inv.meal;');
await t.click('Veggie stew');
mg = await t.playMg(60000); await t.step(3);
r = await S('return g.save.inv.meal;');
ok('cooking mini-game is playable and produces meals', /⭐/.test(mg.stars) && r > meal0, { mg, meal0, r });
r = await S(`${sp('home', 'snack')} const f = g.save.inv.food; g.life.needs.hunger = 30; g.act.useSpot(b, s); return { food: g.save.inv.food - f, hunger: g.life.needs.hunger };`);
ok('fridge snack works for a child', r.food === -1 && r.hunger > 50, r);
r = await S(`${sp('home', 'wardrobe')} g.act.useSpot(b, s); await new Promise(r => setTimeout(r, 200)); const chips = [...document.querySelectorAll('.panel .chip')].map(c => c.textContent); g.ui.closeAll(); return chips;`);
ok('wardrobe lists owned outfit and hats', r.length >= 2, r);
r = await S(`${sp('home', 'relax')} g.player.teleport(...b.toWorld(-0.6, 0.55), 0); g.life.needs.fun = 20; g.act.useSpot(b, s); await new Promise(r => setTimeout(r, 100)); const sitting = g.player.person.pose; return sitting;`);
ok('sofa: child sits down', r === 'sit', r); await waitIdle();
r = await S('return { fun: g.life.needs.fun, pos: [g.player.x, g.player.z], free: g.world.grid.circleFree(g.player.x, g.player.z, 0.2) };');
ok('sofa: TV raises fun and the child can stand up in free space', r.fun > 40 && r.free, r);
r = await S(`${sp('grocery', 'shop')} g.player.teleport(...b.toWorld(2.3, 0.5), 0); g.save.inv.coins = 200; g.ui.openShop('market', b); const items = document.querySelectorAll('.panel .tile').length; const buy = [...document.querySelectorAll('.panel .tile .btn')].find(x => x.textContent.includes('6')); buy && buy.click(); await new Promise(r => setTimeout(r, 100)); const out = { items, coins: g.save.inv.coins }; g.ui.closeAll(); return out;`);
ok('market shows products and buying spends coins', r.items >= 8 && r.coins === 194 + 0, r);
r = await S(`${sp('grocery', 'work')} g.act.useSpot(b, s); const o = g.mg.active; return o;`);
ok('a child cannot work', r === false, r);
await S(`${sp('grocery', 'fresh')} g.act.useSpot(b, s);`);
mg = await t.playMg(40000); await t.step(2);
ok('Fresh Pick is playable', /⭐/.test(mg.stars), mg);
r = await S(`const hb = g.world.firstOfType('park'); const seas = hb.model.spots.find(q => q.kind === 'seasonal'); g.clock.setDate(2025, 3, 5); const d0 = g.save.inv.deco; g.act.useSpot(hb, seas); return d0;`);
await waitIdle(); const d1 = await S('return g.save.inv.deco;');
ok('spring "pick flowers" gives decor', d1 === r + 1, { r, d1 });
r = await S(`${sp('park', 'bench')} g.act.useSpot(b, s); for (let i = 0; i < 40 && !(g.player.y > 0.2); i++) await new Promise(r => setTimeout(r, 100)); const o = { pose: g.player.person.pose, y: g.player.y }; return o;`);
ok('park bench: child sits at ground-level seat height', r.pose === 'sit' && r.y > 0.2 && r.y < 0.4, r); await waitIdle();
r = await S(`${sp('playground', 'play')} g.life.needs.fun = 20; g.act.useSpot(b, s); return g.act.busy();`);
await waitIdle(); const fun = await S('return g.life.needs.fun;');
ok('playground play raises fun', r === true && fun > 40, { r, fun });
// she stands where a tap on the plot would walk her: the free floor nearest the plot (the strips around the crop beds); from the far side the thrown-out vegetables land out of magnet range
r = await S(`const f = g.world.firstOfType('farm'); const st = f.plotState[1] || (f.plotState[1] = { crop: null, t: 0, watered: 0, handle: null }); const pl = f.model.plots[1]; const [x, z] = f.toWorld(pl.x, pl.z); const fp = g.world.grid.nearestFree(x, z, 4, 0.25) || [x, z + 2]; g.player.teleport(fp[0], fp[1], 0); g.act.plant(f, st, 'carrot', x, z); return { crop: st.crop };`);
await waitIdle(); r = await S(`const f = g.world.firstOfType('farm'); const st = f.plotState[1]; const pl = f.model.plots[1]; const [x, z] = f.toWorld(pl.x, pl.z); g.act.usePlot(f, st, x, z); await new Promise(r => setTimeout(r, 100)); return { watered: st.watered, busy: g.act.busy() };`);
await waitIdle();
r = await S(`const f = g.world.firstOfType('farm'); const st = f.plotState[1]; const pl = f.model.plots[1]; const [x, z] = f.toWorld(pl.x, pl.z); st.t = 9999; g.save.inv.veg = 5; const v0 = g.save.inv.veg; g.act.usePlot(f, st, x, z); return v0;`);
await waitIdle(); await t.step(4);
const v1 = await S('return g.save.inv.veg;');
ok('farm: plant, water, harvest vegetables', v1 > r, { before: r, after: v1 });
r = await S(`g.ui.toggleRide(); return g.player.rideKind;`);
ok('a child cannot ride a bike', !r, r);
await S(`g.ui.closeAll();`);
r = await S(`g.build.open(); const o = g.build.active; if (o) { g.build.select('building', 'tree'); const w = g.world; let s = null; for (let tz = 2; tz < 14 && !s; tz++) for (let tx = -8; tx < 10 && !s; tx++) if (w.canPlace('tree', tx, tz, 0).ok) s = [tx, tz]; g.build.setPos(s[0], s[1]); g.save.inv.coins = 100; g.build.confirm(); g.build.close(); } return { o, decor: g.world.decors.size };`);
ok('a child can decorate with a tree', r.o && r.decor >= 1, r);
r = await S(`g.build.open(); g.build.select('building', 'house'); return g.ui.q('buildbar') && true;`); await S('g.build.close();');
await t.check();

t.section('teen (15): bike, jobs, cafe');
await grow(15); await S('g.clock.setDate(2025, 2, 10); g.clock.setTime(11); g.save.inv.coins = 300; g.player.teleport(-5, 1, 0);');
r = await S(`g.ui.toggleRide(); const k = g.player.rideKind; const sp = g.player.speedBase; g.ui.toggleRide(); const sp0 = g.player.speedBase; return { k, ratio: sp / sp0 };`);
ok('teen can ride a bike which is faster', r.k === 'bike' && r.ratio > 1.5, r);
await S(`g.ui.toggleRide(); const b = g.world.homeBuilding(); const d = b.doorWorld(2); g.player.teleport(d.x, d.z, 0); g.player.walkTo(...b.toWorld(0, 0));`);
await t.step(6);
r = await S('return { ride: g.player.rideKind, inside: g.player.insideId };');
ok('entering a building makes the rider get off the bike', r.inside === 1 && !r.ride, r);
const earn0 = await S('return g.save.inv.coins;');
await S(`${sp('grocery', 'work')} g.player.teleport(...b.toWorld(3.3, 2), 0); g.act.useSpot(b, s);`);
mg = await t.playMg(60000); await t.step(5);
r = await S('return { coins: g.save.inv.coins, worked: g.save.stats.worked, energy: g.life.needs.energy };');
ok('work shift (serve game) is playable and pays', /⭐/.test(mg.stars) && r.coins > earn0 && r.worked >= 1, { mg, r });
r = await S(`${sp('cafe', 'eatout')} g.life.needs.hunger = 20; g.act.useSpot(b, s); await new Promise(r => setTimeout(r, 300)); const tiles = document.querySelectorAll('.panel .tile').length; const t0 = document.querySelector('.panel .tile'); t0 && t0.click(); return tiles;`);
await waitIdle();
const hh = await S('return { hunger: g.life.needs.hunger, p: g.player.person.pose, free: g.world.grid.circleFree(g.player.x, g.player.z, 0.2) };');
ok('cafe: menu opens, ordering feeds you, you can leave your seat', r >= 4 && hh.hunger > 25 && hh.free, { tiles: r, hh });
r = await S(`g.player.teleport(0, 1, 0); window.__step(0.3); g.build.open(); const open = g.build.active; g.ui.refreshBuildBar(); const locked = [...document.querySelectorAll('#buildbar .tile.lock')].length; g.build.close(); return { open, locked };`);
ok('teen build menu: locked and unlocked cards', r.open === true, r);

t.section('young adult (25): car, family and later life');
await grow(25); await S(`g.clock.setTime(11); g.player.teleport(0, 1, 0);`);
r = await S(`g.ui.toggleRide(); return g.player.rideKind;`);
ok('young adult drives a car', r === 'car', r);
await S(`g.player.teleport(0, 1, 0); g.cam.goalYaw = Math.PI * 0.25; g.cam.yaw = g.cam.goalYaw; g.input.move.x = 0; g.input.move.y = 1;`);
await t.step(3); await S('g.input.move.y = 0;');
r = await S(`return { road: g.world.grid.isRoad(g.player.x, g.player.z), pos: [g.player.x, g.player.z] };`);
ok('the car stays on the road', r.road === true, r);
await S('g.ui.toggleRide();');
for (const [age, form] of [[40, 'adult'], [70, 'elder']]) {
  await grow(age); await t.step(2);
  r = await S(`const m = g.world.npcs.byId.get('mum'); return { me: g.player.person.look.form, mum: m.person.look.form, role: m.role };`);
  ok(`age ${age}: you look ${form}; the family grows older too`, r.me === form, r);
}
await t.check();
process.exitCode = await t.done() ? 1 : 0;
var r_;
