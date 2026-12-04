// QA: every age band has its own daily tasks; every task has a "how" hint and (where it is a place or a person) an arrow target; the guide arrow / label / edge arrow
// and the Tasks panel buttons work. Takes screenshots of the guide.
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 480 });
const { ok, S } = t;
await t.newLife('Guide', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 2, 5); g.clock.setTime(10); g.ui.closeAll(); g.ui.closeDialog();`);

t.section('daily tasks differ for every stage of life');
const BANDS = [[1, 'baby'], [4, 'toddler'], [8, 'child'], [16, 'teen'], [25, 'young adult'], [45, 'family'], [70, 'golden years']];
const lists = {};
for (const [age, name] of BANDS) {
  lists[name] = await S(`g.life.setAge(${age}); g.player.refreshLook(); const out = {}; for (const [lab, d] of [['weekday', [2, 5]], ['saturday', [2, 8]], ['sunday', [2, 9]]]) { g.clock.setDate(2025, d[0], d[1]); g.quests.roll(false); out[lab] = g.quests.tasks.map((q) => q.id + '|' + q.ev + '|' + q.text); } out.band = g.quests.band; return out;`);
}
const ids = (name, day) => lists[name][day].map((x) => x.split('|')[0]);
const names = BANDS.map(([, n]) => n);
let same = [];
for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) if (JSON.stringify(ids(names[i], 'weekday')) === JSON.stringify(ids(names[j], 'weekday'))) same.push([names[i], names[j]]);
ok('all seven age bands have a different weekday routine', same.length === 0, same);
ok('each band has its own Saturday and Sunday lists as well (not the same as its weekday)', names.every((n) => JSON.stringify(ids(n, 'weekday')) !== JSON.stringify(ids(n, 'sunday'))), names.map((n) => [n, ids(n, 'sunday')]));
const has = (n, id) => ['weekday', 'saturday', 'sunday'].some((d) => ids(n, d).includes(id));
ok('a baby never gets school / work / cooking; a toddler no school or work; a child no work', !['school', 'work', 'cook', 'shop', 'clean'].some((k) => has('baby', k)) && !['school', 'work', 'cook', 'shop'].some((k) => has('toddler', k)) && !has('child', 'work'), { baby: lists.baby.weekday, toddler: lists.toddler.weekday });
ok('baby tasks are done WITH Mum and Dad (or toys / the crib)', lists.baby.weekday.every((x) => /Mum or Dad|toy|crib|sofa/i.test(x.split('|')[2])), lists.baby.weekday);
ok('band-specific tasks: bike only for teens, driving only for young adults, resting on a bench only for golden years, swing/slide for toddlers and children', has('teen', 'bike') && !has('young adult', 'bike') && !has('child', 'bike') && has('young adult', 'drive') && !has('teen', 'drive') && has('golden years', 'rest') && !has('family', 'rest') && has('toddler', 'swing') && has('child', 'playground'), names.map((n) => [n, ids(n, 'weekday')]));
ok('the band changes the list when a birthday moves you into the next band (re-roll on birthday)', await S(`g.life.setAge(2.98); g.quests.roll(false); const a = g.quests.band; g.life.setAge(3.01); g.events.emit('birthday', 3); return a === 'baby' && g.quests.band === 'toddler';`), null);

t.section('every task can be done and has a hint and a target');
const probs = [];
for (const [age, name] of BANDS) {
  const r = await S(`g.life.setAge(${age}); g.player.refreshLook(); g.clock.setDate(2025, 2, 5); g.quests.roll(false); const out = []; for (const tk of g.quests.tasks) { const how = g.guide.how(tk); const c = g.guide.resolve(tk); out.push({ id: tk.id, ev: tk.ev, how: !!how, target: !!c, label: c && c.label }); } return out;`);
  for (const x of r) { if (!x.how) probs.push(name + ':' + x.id + ' has no hint'); if (!x.target && !['built', 'bike', 'drive', 'bus'].includes(x.ev)) probs.push(name + ':' + x.id + ' has no target (' + x.ev + ')'); }
}
ok('every task in every band has a how-to hint and (except bike / drive / build) an arrow target in the starting town', probs.length === 0, probs);
const evs = await S(`g.life.setAge(30); g.quests.roll(false); const out = {}; for (const age of [1, 4, 8, 16, 25, 45, 70]) { g.life.setAge(age); for (const d of [[2, 5], [2, 8], [2, 9]]) { g.clock.setDate(2025, d[0], d[1]); g.quests.roll(false); for (const q of g.quests.tasks) out[q.ev] = 1; } } return Object.keys(out);`);
const FIRED = ['cuddle', 'eat', 'breakfast', 'play', 'sleep', 'brush', 'shower', 'school', 'clean', 'work', 'shop', 'cook', 'talk', 'park', 'dinner', 'eatout', 'collected', 'built', 'harvest', 'bus', 'ride', 'bench', 'bike', 'drive'];
ok('every task event used by a list is one the game really fires', evs.every((e) => FIRED.includes(e)), evs);
const full = await S(`g.life.setAge(30); g.clock.setDate(2025, 2, 5); g.quests.roll(false); const c0 = g.save.inv.coins; for (const q of g.quests.tasks) g.quests.event(q.ev, q.n); return { all: g.quests.tasks.every((q) => q.p >= q.n), bonus: g.save.inv.coins - c0, claimed: g.quests.data.claimed };`);
ok('finishing all tasks pays the daily bonus', full.all && full.claimed && full.bonus > 40, full);

t.section('the guide arrow');
await S(`g.life.setAge(30); g.player.refreshLook(); g.clock.setDate(2025, 2, 5); g.clock.setTime(10); g.quests.roll(false); g.ui.closeAll(); g.ui.closeDialog(); g.player.mode = 'walk'; g.player.teleport(...g.world.homeBuilding().doorWorld(2.0).slice ? [g.world.homeBuilding().doorWorld(2.0).x, g.world.homeBuilding().doorWorld(2.0).z, 0] : [0, 2, 0]); g.cam.setRange(11, 46); g.cam.setZoom(23); g.cam.snap(g.player.x, 0.5, g.player.z); window.__step(1, 0.05);`);
let r = await S(`const gd = g.guide, t0 = gd.task(); window.__step(0.6, 0.05); return { task: t0 && t0.id, shown: gd.group.visible, pos: [gd.group.position.x, gd.group.position.z], label: gd.gl.textContent, labelOn: gd.gl.style.display, edgeOn: gd.ge.style.display };`);
ok('by default the guide points at the first unfinished task (arrow in the world + label or edge arrow)', !!r.task && r.shown && (r.labelOn === 'block' || r.edgeOn === 'flex'), r);
await sleep(300);
const shot = async (name) => { await S(`document.querySelectorAll('.toast, .cele, .fl').forEach((e) => e.remove());`); const f = path.join(OUT, name + '.png'); await t.page.screenshot({ path: f }); return f; };
await S(`g.ui.show(true);`);
// pick the 'work' task and stand far away so the arrow is at the edge, then close so it is on screen
r = await S(`const gd = g.guide; const tk = g.quests.tasks.find((q) => q.ev === 'work'); gd.select(tk.id); g.player.teleport(-20, 10, 0); g.cam.snap(-20, 0.5, 10); window.__step(1.2, 0.05); const c = gd.cache && gd.cache.c; return { picked: gd.task().id, edge: gd.ge.style.display, edgeText: gd.gb.textContent, target: c ? [c.x, c.z, c.label] : null };`);
console.log('  far away:', JSON.stringify(r));
await sleep(250); const f1 = await shot('guide_far');
ok('far from the target the arrow sits at the screen edge with the distance', r.picked && r.edge === 'flex' && /\d+ m/.test(r.edgeText), r);
r = await S(`const gd = g.guide, c = gd.cache.c; g.player.teleport(c.x + 0.3, c.z + 3.2, 0); g.cam.snap(c.x, 0.5, c.z); window.__step(1.2, 0.05); return { shown: gd.group.visible, labelOn: gd.gl.style.display, label: gd.gl.textContent, edge: gd.ge.style.display };`);
await sleep(250); const f2 = await shot('guide_near');
ok('near the target the arrow is over it with the task label (and "Tap: ..." when you are next to it)', r.shown && r.labelOn === 'block' && r.edge === 'none', r);
r = await S(`g.ui.openQuests(); await new Promise((r) => setTimeout(r, 200)); const btns = [...document.querySelectorAll('.panel button')].map((b) => b.textContent.trim()).filter((x) => /Show me|Guiding|Guide arrow/.test(x)); const hints = [...document.querySelectorAll('.panel small')].map((s) => s.textContent).filter((x) => x.length > 20).length; return { btns, hints, undone: g.quests.tasks.filter((q) => q.p < q.n).length };`);
await sleep(200); const f3 = await shot('guide_panel');
ok('the Tasks panel shows a hint line and a "Show me" button for each unfinished task, and the guide toggle', r.btns.filter((x) => /Show me|Guiding/.test(x)).length === r.undone && r.hints >= r.undone && r.btns.some((x) => /Guide arrow: On/.test(x)), r);
r = await S(`const b = [...document.querySelectorAll('.panel button')].find((x) => /Show me/.test(x.textContent)); const before = g.guide.task().id; const row = b.closest('.item'); b.click(); await new Promise((r) => setTimeout(r, 200)); return { before, now: g.guide.task().id, closed: g.ui.overlays.length === 0, taskText: row && row.querySelector('.tx').firstChild.textContent };`);
ok('tapping "Show me" picks that task and closes the panel', r.closed && r.now !== r.before, r);
r = await S(`g.ui.openQuests(); await new Promise((r) => setTimeout(r, 150)); const b = [...document.querySelectorAll('.panel button')].find((x) => /Guide arrow/.test(x.textContent)); b.click(); await new Promise((r) => setTimeout(r, 100)); g.ui.closeAll(); window.__step(0.5, 0.05); const off = { shown: g.guide.group.visible, label: g.guide.gl.style.display, edge: g.guide.ge.style.display, setting: window.__TL.Save.settings.guide };
  window.__TL.Save.settings.guide = true; window.__step(0.5, 0.05); off.back = g.guide.group.visible; return off;`);
ok('switching the guide off hides the arrow, label and edge arrow; on brings it back', !r.shown && r.label === 'none' && r.edge === 'none' && r.setting === false && r.back, r);
r = await S(`g.life.setAge(70); g.player.refreshLook(); g.clock.setDate(2025, 2, 5); g.quests.roll(false); const gd = g.guide; const tk = g.quests.tasks.find((q) => q.ev === 'bench'); gd.select(tk.id); window.__step(0.6, 0.05); const c = gd.cache.c; return { shown: gd.group.visible, label: c.label, d: Math.hypot(c.x - g.player.x, c.z - g.player.z) };`);
ok('golden years: the "rest on a bench" task points at a park bench', r.shown && /bench/i.test(r.label), r);
r = await S(`g.life.setAge(1); g.player.refreshLook(); g.quests.roll(false); const gd = g.guide; const out = g.quests.tasks.map((q) => [q.ev, (gd.resolve(q) || {}).label]); return out;`);
console.log('  baby targets:', JSON.stringify(r));
process.exitCode = await t.done();
console.log('screens:', [f1, f2, f3].join(' | '));
