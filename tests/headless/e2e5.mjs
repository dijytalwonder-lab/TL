// QA 5: save / load round-trip (+ corrupt and old saves) and a random-action soak bot with the invariant checker and a heap check.
import { session, sleep, INJECT } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
// a REAL reload of the page: the save is read back from localStorage and the whole world is rebuilt from it
const reload = async () => { await t.page.reload({ waitUntil: 'load' }); await t.page.waitForFunction(() => window.__stage === 'ready', { timeout: 30000 }); await sleep(1800); await t.ev(INJECT); };
await t.newLife('Saver', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(33); g.player.refreshLook(); g.quests.roll(false); g.player.teleport(-3, 2, 0);`);
await t.step(0.5);

// ---------------------------------------------------------------- save / load
t.section('save / load: a full round trip through the title screen');
const snap = () => S(`const w = g.homeWorld, d = g.save; const farm = w.firstOfType('farm');
  return { name: d.name, gender: d.gender, age: Math.round(g.life.age * 10) / 10, coins: d.inv.coins, wood: d.inv.wood, date: g.clock.dateStr(), hourR: Math.round(g.clock.hour), wx: g.weather.id, tier: d.world.tier,
    buildings: [...w.buildings.values()].map((b) => b.type + '@' + b.cx + ',' + b.cz + ' L' + b.level + ' r' + b.rot + ' ' + b.state).sort(), decor: w.decors.size,
    plot: farm && farm.plotState[0] ? [farm.plotState[0].crop, Math.round(farm.plotState[0].t)] : null, bond: (d.rel.mum || {}).b, umb: !!d.owned.umbrella, hats: [...(d.owned.hats || [])].sort(), shirt: d.outfit.shirt,
    needs: Object.fromEntries(Object.entries(g.life.needs).map(([k, v]) => [k, Math.round(v)])), fest: [...(d.festival.items || [])], stats: { harvests: d.stats.harvests || 0, talks: d.stats.talks || 0 } };`);
await S(`const w = g.homeWorld, d = g.save; d.inv.coins = 777; d.inv.wood = 35; d.owned.umbrella = true; d.owned.hats = d.owned.hats || []; if (!d.owned.hats.includes('crown')) d.owned.hats.push('crown'); d.outfit.shirt = 'rose'; d.rel.mum = { b: 42, day: 3 };
  g.clock.setDate(2025, 9, 20); g.clock.setTime(14.5); g.weather.force('heavyRain'); window.__step(8, 0.1);
  let spot = null, sd = 1e9; for (let tz = -24; tz < 24; tz++) for (let tx = -24; tx < 24; tx++) { const dd = Math.hypot(tx, tz - 8); if (dd < sd && w.canPlace('cafe', tx, tz, 1).ok) { sd = dd; spot = [tx, tz]; } }
  w.addBuilding('cafe', spot[0], spot[1], 1, { state: 'done', progress: 1 }); const cafe = w.firstOfType('cafe'); cafe.level = 2; cafe.buildModel && cafe.buildModel();
  let ds = null; for (let tz = -24; tz < 24 && !ds; tz++) for (let tx = -24; tx < 24 && !ds; tx++) if (w.canPlace('lamp', tx, tz, 0).ok) ds = [tx, tz];
  w.addDecor && w.addDecor('lamp', ds[0], ds[1], 0);
  const farm = w.firstOfType('farm'); farm.plotState[0] = { crop: 'corn', t: 31, watered: true };
  g.life.needs.hunger = 61; g.life.needs.fun = 33; g.save.stats.harvests = 4; g.save.stats.talks = 7; g.save.festival.items = ['ny_hat'];
  window.__step(2, 0.1); g.saveGame(); return true;`);
const before = await snap();
const raw = await S(`const k = Object.keys(localStorage).find((k) => { try { const d = JSON.parse(localStorage.getItem(k)); return d && d.v === 1 && d.clock; } catch (e) { return false; } }); return { key: k, size: k ? localStorage.getItem(k).length : 0 };`);
ok('the game wrote a JSON save (v1) to localStorage', !!raw.key && raw.size > 500 && raw.size < 2000000, raw);
await reload();
const hasContinue = await t.click('Continue'); await sleep(2500);
ok('after a page reload the title screen offers Continue and it loads the game', hasContinue && (await S('return g.mode;')) === 'play', { hasContinue });
await S(`g.weather.cur && 0; window.__step(0.2, 0.1);`);
const after = await snap();
const same = (k) => JSON.stringify(before[k]) === JSON.stringify(after[k]);
ok('player, coins, inventory, wardrobe, family bond and festival keepsakes survive', ['name', 'gender', 'coins', 'wood', 'umb', 'hats', 'shirt', 'bond', 'fest', 'stats'].every(same), { before: ['name', 'coins', 'wood', 'hats', 'shirt', 'bond', 'fest'].map((k) => before[k]), after: ['name', 'coins', 'wood', 'hats', 'shirt', 'bond', 'fest'].map((k) => after[k]) });
ok('age, needs, date, time of day and weather survive', same('age') && same('date') && Math.abs(before.hourR - after.hourR) <= 1 && same('wx') && Object.keys(before.needs).every((k) => Math.abs(before.needs[k] - after.needs[k]) <= 2), { before: [before.age, before.date, before.hourR, before.wx, before.needs], after: [after.age, after.date, after.hourR, after.wx, after.needs] });
ok('every building (type, position, level, rotation, state), the decor and the city tier survive', same('buildings') && same('decor') && same('tier'), { before: before.buildings, after: after.buildings, d: [before.decor, after.decor] });
ok('a growing crop keeps its progress', before.plot && after.plot && before.plot[0] === 'corn' && after.plot[0] === 'corn' && Math.abs(after.plot[1] - before.plot[1]) <= 10, { before: before.plot, after: after.plot });
await t.step(20);
const r1 = await S(`return { walks: (() => { g.player.walkTo(g.player.x + 2, g.player.z); window.__step(3, 0.05); return true; })(), mode: g.mode, bus: !!g.world.bus, npcs: g.world.npcs.list.length };`);
ok('after loading, the world keeps running (NPCs, bus, walking) without invariant errors', r1.mode === 'play' && r1.bus && r1.npcs >= 5, r1);

t.section('save robustness: corrupt save, partial (older) save, repeated save / load');
let r = await S(`const k = Object.keys(localStorage).find((k) => { try { const d = JSON.parse(localStorage.getItem(k)); return d && d.v === 1 && d.clock; } catch (e) { return false; } }); window.__saveKey = k; window.__goodSave = localStorage.getItem(k); return { k, size: window.__goodSave.length };`);
const saveKey = r.k, goodSave = await S('return window.__goodSave;');
await S(`g.toTitle(); localStorage.setItem('${saveKey}', '{this is not json');`);   // title mode: the page-hide autosave must not repair the broken save
await reload();
r = await t.ev(() => ({ buttons: [...document.querySelectorAll('#title button')].map((b) => b.textContent.trim()), nameBox: !!document.querySelector('input.txt'), corruptKept: Object.keys(localStorage).some((k) => k.endsWith('.corrupt')), err: (document.getElementById('errlog') || {}).textContent || '' }));
ok('a corrupt save does not crash: no Continue button, the new-life name prompt shows, and the broken text is kept as .corrupt', !r.buttons.some((x) => x.includes('Continue')) && r.nameBox && r.corruptKept && !r.err, r);
await t.ev((k, v) => { localStorage.setItem(k, v); }, saveKey, goodSave);
await reload();
r = await t.ev((k, good) => { const d = JSON.parse(good); delete d.decor; delete d.travel; delete d.festival; delete d.stats; if (d.world) delete d.world.decor; localStorage.setItem(k, JSON.stringify(d)); const l = window.__TL.Save.load(); return { ok: !!l, festival: !!(l && l.festival), stats: !!(l && l.stats), travel: !!(l && l.travel) }; }, saveKey, goodSave);
ok('an older save missing newer sections loads with defaults filled in', r.ok && r.festival && r.stats, r);
await t.ev((k, v) => { localStorage.setItem(k, v); }, saveKey, goodSave);
await reload(); await t.click('Continue'); await sleep(2200);
let hash0 = await S(`g.saveGame(); return localStorage.getItem('${saveKey}').length;`);
for (let i = 0; i < 3; i++) { await S(`g.saveGame();`); await reload(); await t.click('Continue'); await sleep(1800); }
const hash1 = await S(`g.saveGame(); return { len: localStorage.getItem('${saveKey}').length, b: g.homeWorld.buildings.size, mode: g.mode };`);
ok('three more save -> page reload -> continue cycles keep the save stable (no growth, no duplicated buildings)', Math.abs(hash1.len - hash0) < hash0 * 0.03 && hash1.mode === 'play' && hash1.b === before.buildings.length, { hash0, hash1, expected: before.buildings.length });
await t.check();

// ---------------------------------------------------------------- soak
t.section('soak: random actions with invariant checks');
await S(`window.__TL.Save.settings.lifePace = 0; g.clock.setSpeed(1); g.clock.paused = false; g.weather.force('sunny'); g.ui.closeAll(); g.player.teleport(-3, 2, 0);`);
await t.step(1);
const heap0 = await S(`return performance.memory ? performance.memory.usedJSHeapSize : 0;`);
const ITER = +(process.env.SOAK || 220);
const problems = [], acts = {};
for (let i = 0; i < ITER; i++) {
  const pick = Math.floor(Math.random() * 12);
  let name = '';
  try {
    if (pick <= 4) {            // use a random enabled interaction (no travel) after walking up to it
      name = 'interact';
      await S(`const its = [...g.interact.map.values()].filter((i) => i.scope === g.interact.scope && !['travel', 'busstop', 'site'].includes(i.kind) && g.interact.isEnabled(i)); if (!its.length) return; const it = its[Math.floor(Math.random() * its.length)]; const p = g.interact.position(it);
        const near = g.world.grid.nearestFree(p.x, p.z, 3, 0.25) || [p.x, p.z]; g.player.teleport(near[0], near[1], 0); window.__step(0.3, 0.05); try { it.run(); } catch (e) { throw new Error('interact ' + it.kind + ' ' + it.id + ': ' + e.message); }`);
      await sleep(120);
      if (await S('return g.mg.active;')) await t.playMg(30000);
    } else if (pick === 5) { name = 'weather'; await S(`g.weather.force(['sunny', 'cloudy', 'lightRain', 'heavyRain', 'storm', 'fog', 'windy'][Math.floor(Math.random() * 7)]);`); }
    else if (pick === 6) { name = 'time'; await S(`g.clock.setDate(2025 + Math.floor(Math.random() * 2), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28)); g.clock.setTime(Math.random() * 24); g.world.npcs.resync();`); }
    else if (pick === 7) { name = 'age'; await S(`g.ui.closeAll(); g.life.setAge([0.2, 1.5, 4, 8, 15, 25, 45, 75][Math.floor(Math.random() * 8)]); g.player.refreshLook(); g.world.npcs.resync();`); }
    else if (pick === 8) { name = 'panel'; await S(`g.ui.closeAll(); const fns = ['openMap', 'openWardrobe', 'openCalendar', 'openPeople', 'openQuests', 'openSettings', 'openMore'].filter((f) => typeof g.ui[f] === 'function'); const f = fns[Math.floor(Math.random() * fns.length)]; try { g.ui[f](); } catch (e) { throw new Error(f + ': ' + e.message); }`); await sleep(120); await S(`g.ui.closeAll();`); }
    else if (pick === 9) { name = 'stick'; await S(`g.input.move.x = Math.random() * 2 - 1; g.input.move.y = Math.random() * 2 - 1;`); await t.step(2 + Math.random() * 4); await S(`g.input.move.x = 0; g.input.move.y = 0;`); }
    else if (pick === 10) { name = 'speed'; await S(`g.clock.setSpeed([1, 2, 4][Math.floor(Math.random() * 3)]); if (Math.random() < 0.2) g.clock.togglePause();`); }
    else { name = 'save-load'; await S(`g.saveGame(); const d = window.__TL.Save.load(); if (!d) throw new Error('save does not load back'); g.loadGame(d); g.mode = 'play'; g.input.setBlocked(false); g.ui.show(true);`); await sleep(500); }
  } catch (e) { problems.push(`#${i} ${name}: ${String(e.message).slice(0, 160)}`); }
  acts[name] = (acts[name] || 0) + 1;
  await S(`g.ui.closeAll(); g.ui.closeDialog(); if (g.clock.paused) g.clock.paused = false;`);
  const adv = await t.step(1 + Math.random() * 9, 0.05);
  if (adv.length) problems.push(`#${i} after ${name}: ` + adv.join('; '));
  if (problems.length > 25) break;
}
console.log('  actions:', JSON.stringify(acts));
ok(`soak: ${ITER} random actions with no exception and no broken invariant`, problems.length === 0, problems.slice(0, 12));
const heap1 = await S(`return performance.memory ? performance.memory.usedJSHeapSize : 0;`);
if (heap0 && heap1) { console.log('  JS heap:', (heap0 / 1048576).toFixed(1), 'MB ->', (heap1 / 1048576).toFixed(1), 'MB'); ok('JS heap stays bounded over the soak (< 3x and < 250 MB)', heap1 < heap0 * 3 && heap1 < 250 * 1048576, { heap0, heap1 }); }
const cnt = await S(`const w = g.homeWorld; return { npcs: w.npcs.list.length, pick: w.nodes.pickups.list.length, interacts: g.interact.map.size, buildings: w.buildings.size };`);
ok('no runaway object counts after the soak (pickups < 400, interactions < 400)', cnt.pick < 400 && cnt.interacts < 400, cnt);
process.exitCode = await t.done();
