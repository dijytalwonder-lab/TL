// QA 1: start of the game - name prompt, character creation, baby stage, controls, every panel, keyboard.
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;

t.section('name prompt');
await sleep(700);
let r = await S(`return { title: !!document.querySelector('#title'), input: !!document.querySelector('.panel input.txt'), hasSave: localStorage.getItem('tinylife.save.v1') !== null };`);
ok('first launch asks for a name', r.title && r.input && !r.hasSave, r);
r = await S(`return [...document.querySelectorAll('button')].find(x => x.textContent.includes('Next')).classList.contains('off');`);
ok('Next disabled while the name is empty', r === true);
await t.page.focus('input.txt');
await t.page.keyboard.type('   ');
r = await S(`return [...document.querySelectorAll('button')].find(x => x.textContent.includes('Next')).classList.contains('off');`);
ok('a name of only spaces is rejected', r === true);
await t.page.keyboard.press('Enter');
r = await S(`return !!document.querySelector('.panel input.txt');`);
ok('Enter on an empty name stays on step 1', r === true);
await t.page.keyboard.type('<b>Meera&Co</b> and friends of mine');
await t.page.keyboard.press('Enter');
await sleep(300);
r = await S(`return document.querySelector('.panel').textContent;`);
const m = r.match(/Nice to meet you, ([^!]*)!/);
const shown = m ? m[1] : '';
ok('name is sanitised (no < > &), max 12 characters, no stray spaces', m && !/[<>&]/.test(shown) && shown.length <= 12 && shown === shown.trim() && shown.length > 0, shown);
await t.click('Back');
r = await S(`return !!document.querySelector('.panel input.txt');`);
ok('Back returns to the name step', r === true);
await t.page.focus('input.txt');
await t.page.keyboard.down('Control'); await t.page.keyboard.press('KeyA'); await t.page.keyboard.up('Control');
await t.page.keyboard.type('Meera');
await t.page.keyboard.press('Enter');
await sleep(300);
await t.click('Girl');
await S(`document.querySelectorAll('.panel .sw')[3].click();`);
r = await S(`return { girl: [...document.querySelectorAll('.chip')].find(x => x.textContent.includes('Girl')).classList.contains('on'), sw: [...document.querySelectorAll('.panel .sw')].findIndex(x => x.classList.contains('on')), newborn: [...document.querySelectorAll('.chip')].find(x => x.textContent.includes('Newborn')).classList.contains('on') };`);
ok('gender / skin / start-age choices register', r.girl && r.sw === 3 && r.newborn, r);
await t.click('Begin, Meera');
await sleep(1500);
r = await S(`return { mode: g.mode, name: g.save.name, gender: g.save.gender, skin: g.save.skin, age: g.life.age, form: g.life.form, hud: document.getElementById('nm').textContent, inside: g.player.insideId, saved: JSON.parse(localStorage.getItem('tinylife.save.v1') || '{}').name };`);
ok('life starts as a newborn girl called Meera inside the house', r.mode === 'play' && r.name === 'Meera' && r.gender === 'f' && r.skin === 3 && r.age < 0.2 && r.form === 'baby' && r.hud === 'Meera' && r.inside === 1 && r.saved === 'Meera', r);
await t.step(2);

t.section('baby: real touch joystick, crawling, leash');
const cdp = await t.page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const p0 = await S('return [g.player.x, g.player.z];');
await touch('touchStart', [[110, 330]]);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[110 + i * 9, 330 - i * 7]]); await sleep(40); }
await t.step(3);
const p1 = await S('return { p: [g.player.x, g.player.z], pose: g.player.person.pose, stick: g.input.stick.active };');
ok('joystick makes the baby crawl', Math.hypot(p1.p[0] - p0[0], p1.p[1] - p0[1]) > 0.8 && p1.pose === 'crawl' && p1.stick, { p0, p1 });
await touch('touchEnd', []);
await t.step(0.5);
r = await S('return { stick: g.input.stick.active, mx: g.input.move.x, my: g.input.move.y };');
ok('releasing the stick stops movement', !r.stick && r.mx === 0 && r.my === 0, r);
// push towards the front door: the baby must not leave the house
await S(`const b = g.world.homeBuilding(); const d = b.doorWorld(0.2); g.player.walkTo(d.x, d.z + 1.5);`);
await t.step(6);
r = await S('return { inside: g.player.insideId, z: g.player.z };');
ok('a baby cannot walk out of the front door', r.inside === 1, r);

t.section('baby: house activities and parents');
await S(`g.player.teleport(...g.world.homeBuilding().toWorld(-2, 1.4), 0);`);
const act = async (kind, extra = '') => S(`const b = g.world.homeBuilding(); const s = b.model.spots.find(q => q.kind === '${kind}'); const f0 = g.life.needs.fun; g.act.useSpot(b, s); ${extra} return { busy: g.act.busy(), f0 };`);
r = await act('toys');
await t.step(7);
r = await S('return { fun: g.life.needs.fun, busy: g.act.busy() };');
ok('playing with toys finishes and raises fun', !r.busy && r.fun > 80, r);
r = await S(`const b = g.world.homeBuilding(); const out = {}; for (const k of ['cook', 'clean', 'snack', 'wardrobe']) { const s = b.model.spots.find(q => q.kind === k); g.act.useSpot(b, s); out[k] = g.act.busy() || !!document.querySelector('.panel'); g.ui.closeAll(); g.act.cancelTimed(); } return out;`);
ok('babies are politely refused for adult-only activities (cook, clean, snack, wardrobe)', Object.values(r).every((v) => v === false), r);
r = await S(`const b = g.world.homeBuilding(); const out = {}; for (const k of ['brush', 'shower', 'eat']) { const s = b.model.spots.find(q => q.kind === k); g.life.needs.hunger = 30; g.save.inv.meal = Math.max(g.save.inv.meal, 1); g.act.useSpot(b, s); out[k] = !!g.act.care; for (let i = 0; i < 700 && g.act.care; i++) { window.__step(0.1, 0.05); if (g.ui.modalOpen) { const tile = document.querySelector('.panel .tile'); if (tile) tile.click(); else g.ui.closeAll(); } } g.ui.closeAll(); window.__step(1, 0.05); out[k + 'Done'] = !g.act.care && !g.act.busy() && !g.player.snapped; } return out;`);
ok('a baby cannot brush, bathe or eat alone: a parent comes, carries them and does it (then puts them down)', Object.values(r).every((v) => v === true), r);
await S(`g.life.needs.hunger = 12; g.life.needs.hygiene = 14; g.life.needs.energy = 40;`);
await S(`const mum = g.world.npcs.byId.get('mum'); mum.setHidden(false); mum.insideId = 0; const [x, z] = g.world.homeBuilding().toWorld(-1.0, 1.4); mum.place(x, z); g.player.teleport(x - 0.8, z, 0); g.act.talk(mum);`);
r = await S(`return [...document.querySelectorAll('.dlg button')].map(b => b.textContent);`);
ok('talking to Mum offers Hug / Give a gift / Bye', r.some((x) => x.includes('Hug')) && r.some((x) => x.includes('gift')) && r.some((x) => x.includes('Bye')), r);
ok('a hungry baby can ask to be fed', r.some((x) => /fed|hungry|Feed/i.test(x)), r);
ok('a baby can ask for a bath', r.some((x) => /bath/i.test(x)), r);
await t.click('Hug');
await t.step(1);
await S('g.ui.closeDialog();');
r = await S('return { q: g.quests.tasks.find(q => q.ev === "cuddle"), fun: g.life.needs.fun };');
ok('hugging Mum counts for the daily list', r.q && r.q.p >= 1, r.q);
await S(`const mum = g.world.npcs.byId.get('mum'); g.act.talk(mum);`);
if (await t.click('Feed me')) {
  await t.step(6);
  r = await S('return g.life.needs.hunger;');
  ok('being fed restores hunger', r > 40, r);
}
await S('g.ui.closeDialog(); g.act.cancelTimed();');
await S(`const mum = g.world.npcs.byId.get('mum'); g.life.needs.hygiene = 10; g.act.talk(mum);`);
if (await t.click('Bath time')) { await t.step(7); r = await S('return g.life.needs.hygiene;'); ok('bath time restores hygiene', r > 95, r); }
await S('g.ui.closeDialog(); g.act.cancelTimed();');
r = await S(`const b = g.world.homeBuilding(); const s = b.model.spots.find(q => q.id === 'bed'); g.act.useSpot(b, s); return [...document.querySelectorAll('.dlg button')].map(x => x.textContent);`);
ok('crib offers nap options', r.some((x) => /nap/i.test(x)), r);
await t.click('Quick nap');
await sleep(1500);
await t.step(14);
r = await S('return { energy: g.life.needs.energy, sleeping: g.act.sleeping, busy: g.act.busy() };');
ok('baby nap restores energy and ends', r.energy > 90 && !r.sleeping && !r.busy, r);
const pa = await S('return [g.player.x, g.player.z];');
let pb = pa, best = 0;
for (const [mx, my] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {   // the person may be standing against the bed or a wall: at least one direction must be free
  const p0 = await S('return [g.player.x, g.player.z];');
  await S(`g.input.move.x = ${mx}; g.input.move.y = ${my};`); await t.step(1.2); await S('g.input.move.x = 0; g.input.move.y = 0;');
  const p1 = await S('return [g.player.x, g.player.z];'); const dd = Math.hypot(p0[0] - p1[0], p0[1] - p1[1]); if (dd > best) { best = dd; pb = p1; }
}
ok('after waking up the player can move again (not stuck in the bed)', best > 0.4, { pa, pb, best });

t.section('every panel opens, scrolls and closes');
const panels = [['bag', 'g.ui.openBag()'], ['quests', 'g.ui.openQuests()'], ['calendar', 'g.ui.openCalendar()'], ['people', 'g.ui.openPeople()'], ['settings', 'g.ui.openSettings()'], ['map', 'g.ui.openMap()'], ['more', 'g.ui.openMore()']];
for (const [name, code] of panels) {
  r = await S(`${code}; await new Promise(r => setTimeout(r, 250)); const p = document.querySelector('.panel'); const out = { open: !!p, blocked: g.input.blocked, title: p && p.querySelector('.ph span').textContent }; document.querySelector('.panel .x').click(); await new Promise(r => setTimeout(r, 100)); out.closed = !document.querySelector('.panel'); out.unblocked = !g.input.blocked; return out;`);
  ok('panel ' + name + ' opens/closes and releases input', r.open && r.blocked && r.closed && r.unblocked, r);
}
await S('g.ui.openCalendar();');
await sleep(200);
r = await S(`const t1 = document.querySelector('.panel').textContent.match(/(January|February|March|April|May|June|July|August|September|October|November|December) (\\d{4})/)[0]; [...document.querySelectorAll('.panel button')].find(b => b.textContent === '▶').click(); const t2 = document.querySelector('.panel').textContent.match(/(January|February|March|April|May|June|July|August|September|October|November|December) (\\d{4})/)[0]; for (let i = 0; i < 11; i++) [...document.querySelectorAll('.panel button')].find(b => b.textContent === '▶').click(); const t3 = document.querySelector('.panel').textContent.match(/(January|February|March|April|May|June|July|August|September|October|November|December) (\\d{4})/)[0]; const cells = document.querySelectorAll('.panel .cal .d').length; g.ui.closeAll(); return { t1, t2, t3, cells };`);
ok('calendar navigates months and years', r.t1 === 'March 2025' && r.t2 === 'April 2025' && r.t3 === 'March 2026', r);
await S('g.ui.openMore();');
await sleep(200);
r = await S(`const tiles = [...document.querySelectorAll('.panel .tile')].map(x => x.querySelector('.nm').textContent); return tiles;`);
ok('More menu lists Calendar, People, Settings, Save, Title screen', ['Calendar', 'People', 'Settings', 'Save', 'Title screen'].every((x) => r.includes(x)), r);
await t.click('Calendar');
await sleep(200);
r = await S(`const p = document.querySelector('.panel .ph span'); const ok = p && p.textContent === 'Calendar'; g.ui.closeAll(); return ok;`);
ok('More > Calendar opens the calendar', r === true);
r = await S(`document.getElementById('timecard').click(); await new Promise(r => setTimeout(r, 200)); const a = document.querySelector('.panel .ph span') && document.querySelector('.panel .ph span').textContent; g.ui.closeAll(); document.getElementById('me').click(); await new Promise(r => setTimeout(r, 200)); const b = document.querySelector('.panel .ph span') && document.querySelector('.panel .ph span').textContent; g.ui.closeAll(); return { a, b };`);
ok('tapping the clock opens the calendar, tapping the profile opens People', r.a === 'Calendar' && r.b && r.b.includes('People'), r);

t.section('settings: every chip and slider');
await S('g.ui.openSettings();');
await sleep(200);
const before = await S('return JSON.stringify(Object.assign({}, g.save && window.__TL.G.constructor && {}) );');
void before;
const chipTexts = await S(`return [...document.querySelectorAll('.panel .chip')].map(c => c.textContent);`);
for (const txt of chipTexts) await t.ev((tx) => { const c = [...document.querySelectorAll('.panel .chip')].find((x) => x.textContent === tx); c && c.click(); }, txt);
r = await S(`const s = JSON.parse(localStorage.getItem('tinylife.save.v1.settings')); return { s, dayLen: g.clock.dayLen, q: g.quality(), fps: g.frameInterval() };`);
ok('settings chips persist (last of each group chosen)', r.s.dayMinutes === 30 && r.s.lifePace === 0 && r.s.h24 === true && r.s.quality === 'high' && r.s.fps === 30, r.s);
ok('day length setting changes the clock (30 min = 1800 s)', r.dayLen === 1800, r.dayLen);
await S(`document.querySelectorAll('.panel input[type=range]').forEach((el, i) => { el.value = i % 2 ? 0 : 1; el.dispatchEvent(new Event('input')); });`);
r = await S(`const s = g.constructor && JSON.parse(localStorage.getItem('tinylife.save.v1.settings')); return { tilt: s.tilt, music: s.music, sfx: s.sfx, amb: s.ambience };`);
ok('sliders write through to settings', [r.tilt, r.music, r.sfx, r.amb].every((v) => v === 0 || v === 1), r);
for (const txt of ['18 (default)', 'Normal', '12-hour', 'Auto', '60 fps']) await t.ev((tx) => { const c = [...document.querySelectorAll('.panel .chip')].find((x) => x.textContent === tx); c && c.click(); }, txt);
await S(`document.querySelectorAll('.panel input[type=range]').forEach((el) => { el.value = 0.7; el.dispatchEvent(new Event('input')); }); g.ui.closeAll();`);
r = await S(`return { dayLen: g.clock.dayLen, q: g.quality() };`);
ok('settings restored to defaults', r.dayLen === 1080, r);

t.section('keyboard shortcuts and camera');
await S('g.ui.closeAll(); g.input.setBlocked(false);');
const key = async (code) => { await t.page.keyboard.press(code); await sleep(120); };
await key('KeyM'); r = await S(`const o = !!document.querySelector('.panel'); g.ui.closeAll(); return o;`); ok('M opens the map', r);
await key('KeyJ'); r = await S(`const o = !!document.querySelector('.panel'); g.ui.closeAll(); return o;`); ok('J opens the daily list', r);
await key('KeyI'); r = await S(`const o = !!document.querySelector('.panel'); g.ui.closeAll(); return o;`); ok('I opens the bag', r);
await key('KeyC'); r = await S(`const o = !!document.querySelector('.panel'); g.ui.closeAll(); return o;`); ok('C opens the calendar', r);
await key('Escape'); r = await S(`const o = !!document.querySelector('.panel'); g.ui.closeAll(); return o;`); ok('Escape opens settings', r);
await key('KeyP'); r = await S('return g.clock.paused;'); ok('P pauses time', r === true); await key('KeyP');
await key('Digit3'); r = await S('return g.clock.speed;'); ok('3 sets 4x speed', r === 4); await key('Digit1');
const yaw0 = await S('return g.cam.goalYaw;'); await key('KeyR'); const yaw1 = await S('return g.cam.goalYaw;'); ok('R rotates the camera', Math.abs(yaw1 - yaw0) > 0.5);
const d0 = await S('return g.cam.goalDist;'); await key('Equal'); const d1 = await S('return g.cam.goalDist;'); ok('+ zooms in', d1 < d0);
await t.page.keyboard.down('KeyD'); await t.step(0.5); r = await S('return g.input.keys.has("KeyD");'); await t.page.keyboard.up('KeyD'); ok('held keyboard keys register', r === true);
r = await S(`document.getElementById('timecard').querySelectorAll('.tc')[2].click(); const sp = g.clock.speed; document.querySelectorAll('.tc')[0].click(); const pz = g.clock.paused; document.querySelectorAll('.tc')[0].click(); document.querySelectorAll('.tc')[1].click(); return { sp, pz, back: g.clock.speed, paused: g.clock.paused };`);
ok('clock buttons: 2x / pause / resume / 1x', r.sp === 2 && r.pz === true && r.back === 1 && r.paused === false, r);
r = await S(`const b = document.querySelectorAll('#side .rbtn'); const labs = [...b].map(x => x.textContent); const y0 = g.cam.goalYaw; [...b].find(x => x.textContent === '⟳').click(); return { labs, turned: Math.abs(g.cam.goalYaw - y0) > 0.5 };`);
ok('on-screen camera buttons work', r.turned, r.labs);

console.log(JSON.stringify(await t.step(5)));
process.exitCode = await t.done() ? 1 : 0;
