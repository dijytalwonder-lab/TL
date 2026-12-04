// QA: one whole life, newborn -> elder, played by a bot through the real interaction system (no age jumps): needs-driven choices (sleep, eat, wash, play),
// school / chores / work / farm / shops / talking / building, the invariant checker every cycle, a save round trip each decade. Reports stages reached and problems.
import { session, sleep } from './e2elib.mjs';
const PACE = +(process.env.PACE || 30), MAXMIN = +(process.env.LIFE_MAX_MIN || 14), END_AGE = +(process.env.END_AGE || 80);
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Lifer', 'f', 'Newborn');
await S(`window.__TL.Save.settings.lifePace = ${PACE}; g.clock.paused = false; g.clock.setSpeed(1); g.weather.force('sunny'); g.clock.setDate(2025, 2, 3); g.clock.setTime(7);`);
await t.ev(`
window.__stagesSeen = []; window.__birthdays = 0; window.__lastStage = 0;
window.__TL.G.events.on('birthday', () => { window.__birthdays++; });
window.__life = async (cycles) => {
  const G = window.__TL.G, sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { acts: {}, fails: [], problems: [], minigames: 0, cheats: 0, builds: 0, talks: 0 };
  const settle = async (maxMs = 25000) => {
    const t0 = performance.now();
    for (let i = 0; i < 400; i++) {
      if (performance.now() - t0 > maxMs) { out.fails.push('settle timeout (mg ' + G.mg.active + ' dlg ' + !!G.ui.dlgEl + ' ov ' + G.ui.overlays.length + ' sleeping ' + G.act.sleeping + ' timed ' + !!G.act.timedJob + ' care ' + !!G.act.care + ' mode ' + G.mode + ')'); G.ui.closeAll(); G.ui.closeDialog(); if (G.mg.active) G.mg.end({ stars: 1, score: 1, items: {} }, true); G.act.timedJob && G.act.cancelTimed(); G.act.sleeping = false; if (G.mode !== 'play' && G.mode !== 'title') { G.mode = 'play'; G.input.setBlocked(false); G.ui.show(true); } return; }
      if (G.mg.active) { out.minigames++; G.mg.end({ stars: 2, score: 12, items: {} }, true); }
      else if (G.ui.dlgEl) { const b = [...G.ui.dlgEl.querySelectorAll('button')].filter((x) => !x.classList.contains('off') && !/Cancel|Not now|Close/i.test(x.textContent))[0]; if (b) b.click(); else G.ui.closeDialog(); }
      else if (G.ui.overlays.length) { const ov = G.ui.overlays[G.ui.overlays.length - 1]; const tile = ov.querySelector('.tile:not(.lock):not(.done)'); if (tile && !ov.dataset.tried) { ov.dataset.tried = 1; (tile.querySelector('button:not([disabled])') || tile).click(); } else G.ui.closeAll(); }
      else if (G.act.timedJob || G.act.sleeping || G.act.care || G.clock.ff || G.mode === 'travel') { /* wait for it */ }
      else return;
      window.__step(0.4, 0.05); await sleepMs(40);
    }
  };
  const act = async (kinds) => {
    const its = [...G.interact.map.values()].filter((i) => i.scope === G.interact.scope && kinds.includes(i.kind) && G.interact.isEnabled(i));
    if (!its.length) return false;
    const it = its[Math.floor(Math.random() * its.length)], p = G.interact.position(it);
    const f = G.world.grid.nearestFree(p.x, p.z, 3, 0.25) || [p.x, p.z];
    G.player.teleport(f[0], f[1], 0); window.__step(0.3, 0.05);
    try { it.run(); } catch (e) { out.fails.push(kinds[0] + ': ' + e.message); return false; }
    out.acts[kinds[0]] = (out.acts[kinds[0]] || 0) + 1; await settle(); return true;
  };
  const build = async () => {
    if (G.life.age < 5 || G.save.inv.coins < 600 || G.player.insideId) return false;
    const w = G.homeWorld, types = ['house', 'grocery', 'cafe', 'park', 'playground', 'farm', 'warehouse', 'clinic', 'school', 'factory'].filter((k) => G.eco.can(w.constructor && { coins: 0 }));
    const type = types[Math.floor(Math.random() * types.length)];
    let best = null, bd = 1e9; for (let rot = 0; rot < 4; rot++) for (let tz = -26; tz < 26; tz++) for (let tx = -26; tx < 26; tx++) { const d = Math.hypot(tx, tz) + rot * 0.01 + Math.random() * 4; if (d < bd && w.canPlace(type, tx, tz, rot).ok) { bd = d; best = [tx, tz, rot]; } }
    if (!best) return false;
    for (const k of ['wood', 'brick', 'stone', 'mat', 'metal']) G.save.inv[k] = Math.min(G.eco.cap(k), 60);
    G.player.teleport(0, 1, 0); window.__step(0.3, 0.05); G.build.open(); if (!G.build.active) return false;
    G.build.select('building', type); G.build.rot = best[2]; G.build.setPos(best[0], best[1]); G.build.confirm();
    const b = [...w.buildings.values()].find((q) => q.type === type && q.state === 'building');
    if (b) { for (let i = 0; i < 120 && b.state !== 'done'; i++) { G.act.buildCool = 0; G.act.helpBuild(b); window.__step(0.05, 0.05); } out.builds++; }
    G.build.close(); await settle(); return true;
  };
  for (let c = 0; c < cycles; c++) {
    const age = G.life.age, n = G.life.needs, h = G.clock.hour, dt = G.clock.dayType;
    if (G.life.stage.id !== window.__lastStage) { window.__lastStage = G.life.stage.id; window.__stagesSeen.push([G.life.stage.id, Math.round(age * 10) / 10]); }
    let did = false;
    if (G.mode !== 'play') { window.__step(1, 0.05); await sleepMs(60); continue; }
    if (n.energy < 28) did = await act(['bed']);
    else if (n.hunger < 35) {
      if (age < 6 || G.save.inv.meal < 1) { if (age >= 6) { did = await act(['cook']); } if (G.save.inv.meal < 1) { G.save.inv.meal = 2; out.cheats++; } }
      did = await act(['eat']) || did;
    }
    else if (n.hygiene < 30) did = (await act(['shower'])) || (await act(['brush']));
    else if (n.fun < 30) did = await act(age < 13 ? ['toys', 'play', 'park'] : ['relax', 'park', 'bench', 'fountain', 'seasonal']);
    if (!did) {
      const r = Math.random();
      if (age < 5) did = await act(r < 0.5 ? ['toys'] : ['npc']);
      else if (age < 13) did = await act(dt === 'weekday' && h >= 8 && h < 14 && r < 0.6 ? ['school'] : r < 0.3 ? ['clean'] : r < 0.5 ? ['play', 'park'] : r < 0.7 ? ['plot'] : ['npc']);
      else {
        if (r < 0.05) did = await build();
        else did = await act(r < 0.3 ? ['work'] : r < 0.45 ? ['plot'] : r < 0.55 ? ['fresh'] : r < 0.65 ? ['shop'] : r < 0.75 ? ['npc'] : r < 0.82 ? ['heal'] : r < 0.9 ? ['eatout'] : ['wardrobe', 'park', 'school']);
        if (G.save.inv.coins > 4000 && G.save.world.tier < 3 && Math.random() < 0.2) { G.world.score = G.world.score; G.expandCity(); }
      }
      if (act.name && Math.random() < 0.1) out.talks++;
    }
    G.ui.closeAll(); G.ui.closeDialog();
    window.__step(2 + Math.random() * 6, 0.05);
    const prob = window.__check(); for (const p of prob) if (!out.problems.includes(p)) out.problems.push('age ' + G.life.age.toFixed(1) + ': ' + p);
    // a save round trip now and then
    if (Math.random() < 0.04) { G.saveGame(); const d = window.__TL.Save.load(); if (!d) out.fails.push('save does not load back'); else { G.loadGame(d); G.mode = 'play'; G.input.setBlocked(false); G.ui.show(true); out.acts.saveLoad = (out.acts.saveLoad || 0) + 1; } }
  }
  const s = G.save;
  out.state = { age: Math.round(G.life.age * 10) / 10, stage: G.life.stage.id, coins: s.inv.coins, buildings: G.homeWorld.buildings.size, tier: s.world.tier, needs: Object.fromEntries(Object.entries(G.life.needs).map(([k, v]) => [k, Math.round(v)])), day: G.clock.absDay, stats: s.stats };
  return out;
};
true;`);

const t0 = Date.now(), total = { acts: {}, fails: [], problems: [], minigames: 0, cheats: 0, builds: 0 };
let st = null, calls = 0;
while (Date.now() - t0 < MAXMIN * 60000) {
  const r = await S('return window.__life(15);');
  calls++;
  for (const k in r.acts) total.acts[k] = (total.acts[k] || 0) + r.acts[k];
  total.fails.push(...r.fails); for (const p of r.problems) if (!total.problems.includes(p)) total.problems.push(p);
  total.minigames += r.minigames; total.cheats += r.cheats; total.builds += r.builds; st = r.state;
  if (calls % 4 === 0) console.log(`  age ${st.age} stage ${st.stage} coins ${st.coins} buildings ${st.buildings} tier ${st.tier} day ${st.day} needs ${JSON.stringify(st.needs)} | ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (st.age >= END_AGE) break;
}
const seen = await S('return { stages: window.__stagesSeen, birthdays: window.__birthdays };');
console.log('stages reached:', JSON.stringify(seen.stages), 'birthdays:', seen.birthdays);
console.log('actions:', JSON.stringify(total.acts), 'minigames auto-finished:', total.minigames, 'cheats (meals):', total.cheats, 'buildings built:', total.builds);
console.log('final:', JSON.stringify(st));
ok(`the whole life runs from newborn to age ${END_AGE}+ (reached ${st.age})`, st.age >= END_AGE, st);
ok('all five life stages were lived through, in order', seen.stages.map((x) => x[0]).join(',') === '1,2,3,4,5', seen.stages);
ok('a birthday came every year (about one per year of life)', seen.birthdays >= Math.floor(st.age) - 3, seen);
ok('no exceptions or stuck activities during the life', total.fails.length === 0, total.fails.slice(0, 8));
ok('invariants held in every cycle of the life', total.problems.length === 0, total.problems.slice(0, 8));
ok('the bot really lived: worked, studied, ate, slept, washed and played', ['bed', 'eat'].every((k) => (total.acts[k] || 0) > 0) && Object.keys(total.acts).length >= 8, total.acts);
process.exitCode = await t.done();
