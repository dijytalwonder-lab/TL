// QA 6: travel with facilities the player BUILT: train / ship / plane to all 7 destinations and back - gating (stage, missing station, weather), fares,
// timetable waits, challenges and landmarks at the destination, return trip, state restored.
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Trav', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(20); g.player.refreshLook(); g.quests.roll(false); g.weather.force('sunny'); g.clock.paused = false; g.clock.setSpeed(1); g.clock.setDate(2025, 2, 5);`);
await t.step(0.5);
const DEST = (id) => `window.__TL.DESTS.find((d) => d.id === '${id}')`;
const HUB = { train: 'station', ship: 'harbour', plane: 'airport' };
// run the game until cond is true (the UI fades use real timers, so sleep between small steps)
const until = async (code, maxMs = 60000) => { const t0 = Date.now(); for (;;) { if (await S('return ' + code)) return true; if (Date.now() - t0 > maxMs) return false; await S('window.__step(0.4, 0.05);'); await sleep(120); } };
const waitTravel = async (maxMs = 25000) => { const t0 = Date.now(); let waited = false; for (;;) { if (await S(`return g.mode === 'travel';`)) return { started: true, waited }; if (await t.click('Wait for the')) waited = true; if (Date.now() - t0 > maxMs) return { started: false, waited, state: await S(`const hub = g.world.firstOfType ? g.world.firstOfType('station') : null; const sp = hub && hub.spotWorld('travel'); return { mode: g.mode, world: g.world.def.id, busy: g.act.busy(), dlg: g.ui.dlgEl ? [...g.ui.dlgEl.querySelectorAll('button')].map((b) => b.textContent.trim()) : null, ov: g.ui.overlays.length, pos: [+g.player.x.toFixed(1), +g.player.z.toFixed(1)], distStation: sp ? +Math.hypot(g.player.x - sp.x, g.player.z - sp.z).toFixed(1) : null, path: g.player.path ? g.player.path.length : 0, hour: +g.clock.hour.toFixed(2), toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).slice(-2), age: g.life.age };`) }; await S('window.__step(0.4, 0.05);'); await sleep(130); } };

t.section('gating: life stage, missing station');
let r = await S(`g.life.setAge(20); return { stage: g.life.stage.id, coastal: g.travel.reasons(${DEST('coastal')}), industrial: g.travel.reasons(${DEST('industrial')}), global: g.travel.reasons(${DEST('global')}) };`);
ok('with no station / harbour built the destinations say what is missing', r.industrial.some((x) => /Railway Station/i.test(x)) && r.coastal.some((x) => /Harbour/i.test(x)), r);
ok('a young adult (stage 3) cannot yet go to stage-4 destinations; Global World also needs 6 visited places', r.coastal.some((x) => /life stage 4/.test(x)) && r.global.some((x) => /visit 6/.test(x)), r);

// grow the city and build the three facilities through the same placement rules as build mode
r = await S(`for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 40; g.save.inv.coins = 9000; g.world.score = () => 1e6; g.expandCity(); for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 40; g.expandCity(); g.save.inv.coins = 9000; g.ui.closeAll();
  const w = g.homeWorld, out = { tier: g.save.world.tier };
  for (const type of ['station', 'harbour', 'airport']) { let spot = null, sd = 1e9; for (let rot = 0; rot < 4; rot++) for (let tz = -30; tz < 30; tz++) for (let tx = -30; tx < 30; tx++) { const d = Math.hypot(tx, tz - 6) + rot * 0.01; if (d < sd && w.canPlace(type, tx, tz, rot).ok) { sd = d; spot = [tx, tz, rot]; } }
    if (!spot) { out[type] = null; continue; } const b = w.addBuilding(type, spot[0], spot[1], spot[2], { state: 'done', progress: 1 }); out[type] = [b.id, b.cx, b.cz, b.rot]; }
  window.__step(2, 0.1); return out;`);
ok('the city grows to a Modern City and station, harbour and airport can all be built', r.tier === 3 && r.station && r.harbour && r.airport, r);
await S(`g.life.setAge(50); g.player.refreshLook();`);
r = await S(`return { stage: g.life.stage.id, industrial: g.travel.reasons(${DEST('industrial')}), coastal: g.travel.reasons(${DEST('coastal')}), intl: g.travel.reasons(${DEST('international')}) };`);
ok('at age 50 with the facilities built, industrial / coastal / international are unlocked', r.stage >= 4 && r.industrial.length === 0 && r.coastal.length === 0 && r.intl.length === 0, r);

t.section('weather stops services');
for (const [wx, id] of [['storm', 'industrial'], ['heavyRain', 'coastal'], ['fog', 'international'], ['storm', 'international']]) {
  const mode = JSON.parse(await S(`return JSON.stringify(${DEST(id)}.mode);`));
  r = await S(`g.ui.closeAll(); g.clock.setTime(12); g.weather.force('${wx}'); window.__step(8, 0.1); const hub = g.world.firstOfType('${HUB[mode]}'); const sp = hub.spotWorld('travel'); g.player.teleport(sp.x, sp.z + 0.8, 0); window.__step(0.3, 0.05); const c0 = g.save.inv.coins;
    g.travel.request(${DEST(id)}); window.__step(0.5, 0.05); return { mode: g.mode, spent: c0 - g.save.inv.coins, toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).pop() || '' };`);
  ok(`${wx}: ${mode} service to ${id} is suspended with a message and no fare is charged`, r.mode === 'play' && r.spent === 0 && /suspended/i.test(r.toast), r);
}
r = await S(`g.weather.force('heavyRain'); window.__step(8, 0.1); return { train: g.weather.serviceOk('train'), bus: g.weather.serviceOk('bus'), ship: g.weather.serviceOk('ship'), plane: g.weather.serviceOk('plane') };`);
ok('heavy rain still allows trains and buses but not ships or planes', r.train && r.bus && !r.ship && !r.plane, r);
await S(`g.weather.force('sunny'); window.__step(10, 0.1); g.ui.closeAll();`);

t.section('every destination, by its own transport, and back');
const FARE = { industrial: 20, mountain: 40, coastal: 35, island: 45, international: 80, mega: 120, global: 200 };
const ORDER = [['industrial', 'train', 9.3], ['mountain', 'train', 12], ['coastal', 'ship', 12], ['island', 'ship', 12], ['international', 'plane', 13], ['mega', 'plane', 13], ['global', 'plane', 13]];
const done = {};
for (const [id, mode, hour] of ORDER) {
  await S(`g.ui.closeAll(); g.weather.force('sunny'); window.__step(8, 0.1); g.save.inv.coins = Math.max(g.save.inv.coins, 1500); g.clock.setDate(2025, 2, 5); g.clock.setTime(${hour}); const hub = g.world.firstOfType('${HUB[mode]}'); let d = hub.doorWorld(2.5);
    if (${id === 'industrial'}) { const sp = hub.spotWorld('travel'), w = g.world; for (let i = 0; i < 400; i++) { const q = w.grid.randomFree(w.rnd, 60, 0.5); if (!q) continue; const dist = Math.hypot(q[0] - sp.x, q[1] - sp.z); if (dist > 6 && dist < 14 && w.grid.findPath(q[0], q[1], sp.x, sp.z, { r: 0.25 })) { d = { x: q[0], z: q[1] }; break; } } }   // a start point on land with a walking path, 6-14 units away: the player must walk to the station
    g.player.teleport(d.x, d.z, 0); window.__step(0.4, 0.05);`);
  const c0 = await S('return g.save.inv.coins;');
  if (id === 'industrial') {   // the player does it through the map panel (first trip only)
    await S(`g.ui.openMap('train', g.world.firstOfType('station'));`); await sleep(350);
    const tiles = await S(`return [...document.querySelectorAll('.panel button')].map((e) => e.textContent.trim()).filter((x) => /^Travel/.test(x));`);
    const clicked = await S(`const btns = [...document.querySelectorAll('.panel button')].filter((x) => /^Travel/.test(x.textContent.trim())); const b = btns.find((x) => { let e = x.parentElement; for (let i = 0; i < 4 && e; i++, e = e.parentElement) if (/Industrial City/.test(e.textContent) && !/Mountain Town/.test(e.textContent)) return true; return false; }); if (b) { b.click(); return true; } return false;`);
    if (process.env.DBG) console.log('  dbg frames', JSON.stringify(await S(`const P = g.player, out = []; for (let i = 0; i < 40; i++) { window.__step(0.05, 0.05); out.push([+P.x.toFixed(2), +P.z.toFixed(2), P.path ? P.path.length : 0, P.path && P.path[0] ? [+P.path[0].x.toFixed(2), +P.path[0].z.toFixed(2)] : null, +P.stall.toFixed(2)]); } return out.filter((q, i) => i % 3 === 0);`)));
    if (process.env.DBG) { for (let i = 0; i < 6; i++) { console.log('  dbg', i, JSON.stringify(await S(`const hub = g.world.firstOfType('station'); const sp = hub.spotWorld('travel'); return { mode: g.mode, busy: g.act.busy(), modal: g.ui.modalOpen, dlg: !!g.ui.dlgEl, ov: g.ui.overlays.length, pos: [+g.player.x.toFixed(1), +g.player.z.toFixed(1)], dist: +Math.hypot(g.player.x - sp.x, g.player.z - sp.z).toFixed(1), path: g.player.path ? g.player.path.length : 0, toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).slice(-2), hour: +g.clock.hour.toFixed(2) };`))); await S('window.__step(0.6, 0.05);'); await sleep(200); } }
    if (process.env.DBG) console.log('  dbg map', JSON.stringify(await S(`const G2 = g.world.grid, P = g.player, ix = G2.cx(P.x), iz = G2.cz(P.z); const rows = []; for (let dz = -5; dz <= 5; dz++) { let r = ''; for (let dx = -6; dx <= 6; dx++) r += (dx === 0 && dz === 0) ? '@' : G2.solid(ix + dx, iz + dz) ? '#' : G2.isRoad(G2.wx(ix + dx), G2.wz(iz + dz)) ? '=' : '.'; rows.push(r); } const hub = g.world.firstOfType('station'); const sp = hub.spotWorld('travel'); const path = G2.findPath(P.x, P.z, sp.x, sp.z, { r: 0.25 }); return { rows: rows.join('|'), free024: G2.circleFree(P.x, P.z, 0.24), free025: G2.circleFree(P.x, P.z, 0.25), pathLen: path ? path.length : null, first: path ? path.slice(0, 3).map((q) => [+q.x.toFixed(2), +q.z.toFixed(2)]) : null, me: [P.x, P.z], npcNear: g.world.npcs.list.filter((n) => !n.hidden && Math.hypot(n.x - P.x, n.z - P.z) < 2).map((n) => n.id) };`)));
    if (process.env.DBG) console.log('  dbg player', JSON.stringify(await S(`const P = g.player, G2 = g.world.grid; const mv = g.input.vector(); const m1 = G2.move(P.x, P.z, 0.2, 0, 0.24, false); const m2 = G2.move(P.x, P.z, 0, -0.2, 0.24, false); return { frozen: P.frozen, mode: P.mode, snapped: P.snapped, ride: P.rideKind, speedBase: P.speedBase, mv: [mv.x, mv.y, mv.mag], moveE: [m1[0] - P.x, m1[1] - P.z], moveN: [m2[0] - P.x, m2[1] - P.z], leash: P.inRange(P.x + 1, P.z), inside: P.insideId, stall: P.stall, path: P.path };`)));
    ok('the map lists the 7 destinations as cards with a Travel button and the Industrial City card starts the trip', tiles.length >= 7 && clicked, { tiles: tiles.slice(0, 8), clicked });
  } else await S(`g.travel.request(${DEST(id)});`);
  const tr0 = await waitTravel();
  const spent = c0 - (await S('return g.save.inv.coins;'));
  ok(`${id}: player walks to the ${HUB[mode]}${tr0.waited ? ', waits for the next departure' : ''}, pays ${FARE[id]} coins and the ${mode} journey starts`, tr0.started && spent === FARE[id], { tr0, spent });
  if (!tr0.started) { await S(`g.ui.closeAll(); g.ui.closeDialog();`); continue; }
  await sleep(1500); await S(`if (g.travel.journey) g.travel.journey.skip = true;`);
  const arrived = await until(`g.mode === 'play' && g.world.def.id === '${id}'`, 90000);
  const at = await S(`const w = g.world, P = g.player; return { world: w.def.id, buildings: w.buildings.size, free: w.grid.circleFree(P.x, P.z, 0.2), scope: g.interact.scope, landmarks: [...g.interact.map.values()].filter((i) => i.scope === g.interact.scope && i.kind === 'landmark').length, hub: !!w.hub, visited: !!g.save.visited['${id}'], inv: window.__check() };`);
  ok(`${id}: arrive in the destination (buildings, hub, free spawn, visited recorded, no invariant problems)`, arrived && at.world === id && at.buildings >= 1 && at.free && at.hub && at.visited && at.inv.length === 0, at);
  await S(`g.ui.closeAll(); g.ui.closeDialog();`);   // tap away the welcome card, like a player
  // the destination challenge
  await S(`for (const k in g.save.inv) if (k !== 'coins' && k !== 'token') g.save.inv[k] = 0;`);   // empty bags: a full store refuses pickups
  const ch = await S(`const w = g.world, d = w.def.dest, T = () => g.save.travel.ch['${id}'] || { n: 0, done: false }; const need = d.challenge, out = { text: need.text, n: need.n, res: need.res };
    for (let round = 0; round < 8 && !T().done; round++) {
      for (const it of [...g.interact.map.values()].filter((i) => i.scope === g.interact.scope && i.kind === 'landmark')) { const p = g.interact.position(it); g.player.teleport(p.x, p.z + 0.3, 0); window.__step(0.2, 0.05); try { it.run(); } catch (e) { out.err = e.message; } }
      for (const p of [...w.nodes.pickups.list]) { g.player.teleport(p.x, p.z + 0.2, 0); window.__step(0.5, 0.05); }
      const hit = { metal: ['ore', 'barrel', 'crate'], stone: ['rock', 'ore'], fruit: ['palm', 'fruit', 'bush'], coins: ['barrel', 'crate'] }[need.res] || [];
      for (const n of [...w.nodes.list]) { if (n.state !== 'ready' || !hit.includes(n.kind)) continue; g.player.teleport(n.x + 1.0, n.z + 0.2, 0); for (let k = 0; k < 6 && n.state === 'ready'; k++) { g.act.hitNode(n); window.__step(0.6, 0.05); } window.__step(2, 0.05); if (T().done) break; }
    }
    out.progress = T(); out.nodeKinds = [...new Set(w.nodes.list.map((n) => n.kind))]; out.pickups = w.nodes.pickups.list.length; return out;`);
  ok(`${id}: the challenge "${ch.text}" can be completed (${ch.progress.n}/${ch.n})`, ch.progress.done || ch.progress.n >= ch.n, ch);
  // back home
  await S(`g.ui.closeAll(); g.ui.closeDialog(); g.weather.force('sunny'); g.player.teleport(g.world.spawn.x, g.world.spawn.z, 0); window.__step(0.4, 0.05); g.save.inv.coins = Math.max(g.save.inv.coins, 800); g.travel.request({ id: 'home', name: 'Home', n: 1 });`);
  const tr1 = await waitTravel(30000);
  await sleep(1500); await S(`if (g.travel.journey) g.travel.journey.skip = true;`);
  const home = await until(`g.mode === 'play' && g.world.def.id === 'home'`, 90000);
  const back = await S(`const P = g.player, w = g.world; return { world: w.def.id, scope: g.interact.scope, mode: g.mode, free: w.grid.circleFree(P.x, P.z, 0.2), buildings: w.buildings.size, npcs: w.npcs.list.length, inv: window.__check(), journey: !!g.travel.journey, away: g.travel.away };`);
  ok(`${id}: back home - world restored, interactions re-scoped, player on free ground`, tr1.started && home && back.world === 'home' && back.scope === 'home' && back.mode === 'play' && back.free && back.inv.length === 0 && !back.journey && !back.away && back.buildings >= 10, { tr1, back });
  await S(`g.ui.closeAll(); g.ui.closeDialog();`);
  done[id] = true;
  await S('window.__step(2, 0.1);');
}
ok('all seven destinations were reached and returned from', Object.keys(done).length === 7, Object.keys(done));
r = await S(`return { trips: g.save.stats.trips, visited: Object.keys(g.save.visited).sort() };`);
ok('trips and visited places are recorded', r.trips >= 14 && r.visited.length >= 7, r);
r = await S(`g.saveGame(); const d = window.__TL.Save.load(); return { ok: !!d, visited: d ? Object.keys(d.visited).length : 0, ch: d ? Object.keys(d.travel.ch).length : 0 };`);
ok('visited places and challenge progress are saved', r.ok && r.visited >= 7 && r.ch >= 7, r);
process.exitCode = await t.done();
