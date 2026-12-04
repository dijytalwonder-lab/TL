// Name prompt, full real trip (station -> timetable -> journey -> arrive -> challenge -> home), every destination, ship/plane journeys.
import { launch, boot, report, sleep } from './lib.mjs';

const t = await launch({ w: 1000, h: 460 });
await boot(t, { wait: 2500 });
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS', n, x !== undefined ? JSON.stringify(x) : ''); } else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x) : ''); } };
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
const clickText = (tx) => S(`const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(${JSON.stringify(tx)}) && x.offsetParent !== null); if (b) b.click(); return !!b;`);

// ---- first launch asks for the name ----
await sleep(800);
let r = await S(`return { title: !!document.querySelector('#title'), asks: !!document.querySelector('.panel input.txt'), hasSave: localStorage.getItem('tinylife.save.v1') !== null };`);
ok('first launch shows the name prompt', r.title && r.asks && !r.hasSave, r);
await t.shot('name-1');
r = await S(`const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Next')); return b.classList.contains('off');`);
ok('Next is disabled until a name is typed', r === true);
await t.page.focus('input.txt');
await t.page.keyboard.type('Meera');
await t.page.keyboard.press('Enter');
await sleep(500);
await t.shot('name-2');
r = await S(`return document.querySelector('.panel').textContent.includes('Nice to meet you, Meera');`);
ok('second step greets the player by name', r === true);
await clickText('Girl'); await clickText('Young adult'); await clickText('Begin, Meera');
await sleep(1500);
r = await S(`return { mode: g.mode, name: g.save.name, age: Math.round(g.life.age), gender: g.save.gender, hudName: document.getElementById('nm').textContent, saved: JSON.parse(localStorage.getItem('tinylife.save.v1')).name };`);
ok('game starts with the typed name', r.mode === 'play' && r.name === 'Meera' && r.hudName === 'Meera' && r.saved === 'Meera' && r.age === 22 && r.gender === 'f', r);
r = await S(`const npc = g.world.npcs.byId.get('mum'); g.act.talk(npc); const txt = document.querySelector('.dlg .tx').textContent; document.querySelector('.dlg button:last-child').click(); return txt;`);
ok('NPCs address the player by name', r.includes('Meera'), r);

// ---- full real trip ----
await S('g.life.setAge(40); g.player.refreshLook(); g.weather.force("sunny"); g.clock.setTime(11);');
r = await S(`
  const w = g.homeWorld; let spot = null;
  for (let tz = -18; tz < 18 && !spot; tz++) for (let tx = -18; tx < 18 && !spot; tx++) if (w.canPlace('station', tx, tz, 0).ok) spot = [tx, tz];
  const b = w.addBuilding('station', spot[0], spot[1], 0, { state: 'done', progress: 1 });
  g.save.inv.coins = 500; g.clock.setTime(9.2);
  const sp = b.spotWorld('travel'); const f = w.grid.nearestFree(sp.x, sp.z + 0.5, 5, 0.25); g.player.teleport(f[0], f[1], 0); g.cam.snap(f[0], 0.5, f[1]);
  return { id: b.id, spot, hubOk: !!sp };`);
ok('railway station built', r.hubOk, r);
await S(`g.ui.openMap('train');`);
await sleep(500);
r = await S(`const txt = document.querySelector('.panel').textContent; return ['Small Village','Residential Town','Modern City','Industrial City','Coastal City','Island World','Mountain Town','International City','Mega City','Global World'].every(n => txt.includes(n));`);
ok('map shows the 10-location world ladder', r === true);
await t.shot('map');
await S(`g.ui.closeAll();`);
const DEST = (id, n, name, mode, res, cn) => `{ id: '${id}', n: ${n}, name: '${name}', icon: '🧭', mode: '${mode}', stage: 3, fare: 20, needs: 'station', desc: 'A test place.', color: 0xb9b3a8, challenge: { text: 'Collect', res: '${res}', n: ${cn}, reward: { coins: 120, mat: 4 } } }`;
await S(`g.travel.request(${DEST('industrial', 4, 'Industrial City', 'train', 'metal', 3)});`);
await sleep(900);
r = await S(`return !!document.querySelector('.dlg');`);
ok('timetable offers to wait for the next train', r === true);
await clickText('Wait');
await sleep(7000);
await t.shot('journey-train');
r = await S(`return { mode: g.mode, journey: !!g.travel.journey, coins: g.save.inv.coins };`);
ok('journey cutscene runs and the fare was paid', r.mode === 'travel' && r.journey && r.coins === 480, r);
await S(`g.travel.journey && (g.travel.journey.skip = true);`);
for (let i = 0; i < 60; i++) { const m = await S('return g.mode;'); if (m === 'play') break; await sleep(500); }
await sleep(1500);
r = await S(`return { mode: g.mode, world: g.world.def.id, buildings: g.world.buildings.size, npcs: g.world.npcs.list.length, hour: g.clock.hour };`);
ok('arrived in the Industrial City', r.mode === 'play' && r.world === 'industrial' && r.buildings >= 5, r);
await t.shot('dest-industrial');
r = await S(`const w = g.world; const n = w.nodes.list.find(q => q.kind === 'ore'); g.player.teleport(n.x + 1, n.z + 1, 0); g.cam.snap(n.x, 0.5, n.z); for (let k = 0; k < 4; k++) { g.act.hitNode(n); await new Promise(r => setTimeout(r, 150)); } await new Promise(r => setTimeout(r, 3000)); return { metal: g.save.inv.metal, ch: g.save.travel.ch.industrial };`);
ok('collecting metal progresses the destination challenge', r.metal >= 1 && r.ch && r.ch.n >= 1, r);
// the hub in the destination offers the way home
r = await S(`const hb = g.world.hub; g.player.teleport(...(() => { const s = hb.spotWorld('travel'); return [s.x, s.z + 0.4]; })(), 0); g.ui.openMap('train', hb); return document.querySelector('.panel').textContent.includes('Return home');`);
ok('destination map offers Return home', r === true);
await S(`g.ui.closeAll(); g.travel.request({ id: 'home', name: 'Home', n: 1 });`);
await sleep(1200);
await clickText('Wait').catch(() => {});
await sleep(1500);
for (let i = 0; i < 80; i++) { const m = await S('return g.mode;'); if (m === 'travel') { await S(`g.travel.journey && (g.travel.journey.skip = true);`); } if (m === 'play') { const w = await S('return g.world.def.id;'); if (w === 'home') break; } await sleep(500); }
await sleep(1500);
r = await S(`return { world: g.world.def.id, mode: g.mode, scope: g.interact.scope, visibleNpcs: g.world.npcs.list.filter(n => !n.hidden).length };`);
ok('back home: world restored and interactions re-scoped', r.world === 'home' && r.mode === 'play' && r.scope === 'home', r);

// ---- every destination builds and renders ----
const rest = [['coastal', 'ship', 5, 'Coastal City', 'shell'], ['island', 'ship', 6, 'Island World', 'fruit'], ['mountain', 'train', 7, 'Mountain Town', 'stone'], ['international', 'plane', 8, 'International City', 'landmark'], ['mega', 'plane', 9, 'Mega City', 'coins'], ['global', 'plane', 10, 'Global World', 'stamp']];
for (const [id, mode, n, name, res] of rest) {
  r = await S(`
    const d = ${DEST(id, n, name, mode, res, 99)};
    g.world.group.visible = false; g.travel.arrive(d); await new Promise(r => setTimeout(r, 1200));
    g.clock.setTime(11.5);
    return { world: g.world.def.id, b: g.world.buildings.size, hub: !!g.world.hub, npcs: g.world.npcs.list.length, nodes: g.world.nodes.list.length, spawnOk: g.world.grid.circleFree(g.player.x, g.player.z, 0.2) };`);
  ok('destination ' + id + ' builds', r.world === id && r.hub && r.b >= 1 && r.spawnOk, r);
  await sleep(1800);
  await t.shot('dest-' + id);
  await S(`g.travel.arrive({ id: 'home', name: 'Home', n: 1 }); await new Promise(r => setTimeout(r, 600));`);
}
// ---- ship and plane journeys ----
for (const [mode, name] of [['ship', 'Coastal City'], ['plane', 'Mega City']]) {
  await S(`g.mode = 'travel'; g.input.setBlocked(true); g.travel.target = { id: 'home', name: 'Home', n: 1 }; g.travel.finishing = false; g.travel.runJourney(${DEST('x', 5, name, mode, 'coins', 9)}, '${mode}');`);
  await sleep(5000);
  await t.shot('journey-' + mode);
  await S(`g.travel.journey && (g.travel.journey.skip = true);`);
  for (let i = 0; i < 40; i++) { const j = await S('return !!g.travel.journey;'); if (!j) break; await sleep(500); }
  await sleep(1500);
  const w = await S('return g.world.def.id + "/" + g.mode;');
  console.log('after', mode, w);
  if (w.startsWith('home')) continue;
}
console.log('RESULT', pass, 'passed', fail, 'failed');
report(t);
await t.browser.close();
