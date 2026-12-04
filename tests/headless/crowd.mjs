// QA: every building has the people it needs (staff at their posts during opening hours, residents in houses), they come and go with the buildings,
// and nobody - NPC or player - walks through anybody else.
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Crowd', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(40); g.player.refreshLook(); g.quests.roll(false); g.weather.force('sunny'); g.clock.paused = false; g.clock.setSpeed(1); g.clock.setDate(2025, 2, 5); g.clock.setTime(11);`);
await t.step(4);

t.section('the starting town gets its staff');
let r = await S(`const w = g.world; const derived = w.npcs.list.filter((n) => n.def.derived); return { total: w.npcs.list.length, derived: derived.map((n) => [n.id, n.staffType, n.def.title, n.goal]), names: derived.map((n) => n.name) };`);
console.log('  staff at start:', JSON.stringify(r.derived));
ok('the park, playground and farm each get a person (gardener / helper / farmer) on top of the starting cast', ['park', 'playground', 'farm'].every((ty) => r.derived.some((d) => d[1] === ty)), r);
ok('the starting shopkeepers / teacher still work in their own buildings (no duplicate cashier / teacher added)', !r.derived.some((d) => ['grocery', 'cafe', 'school'].includes(d[1])), r.derived);

t.section('every building type gets the right people');
const EXPECT = { grocery: 'Cashier', supermarket: 'Cashier', mall: 'Shop assistant', cafe: 'Barista', restaurant: 'Waiter', school: 'Teacher', college: 'Professor', clinic: 'Doctor', hospital: 'Doctor', factory: 'Factory worker', warehouse: 'Warehouse worker', terminal: 'Bus inspector', station: 'Station master', harbour: 'Harbour master', airport: 'Ground crew', park: 'Gardener', playground: 'Playground helper', farm: 'Farmer' };
const BUILT = Object.keys(EXPECT).filter((k) => !['park', 'playground', 'farm'].includes(k));   // the town already has these three (checked above); 15 new + 3 = the 18-person cap
await S(`for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 40; g.save.inv.coins = 99999; g.world.score = () => 1e6; g.expandCity(); for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 40; g.expandCity(); g.save.inv.coins = 99999; g.ui.closeAll(); g.ui.closeDialog();`);
// build one of every staffed type (extra copies of the types the town already has), then let the manager sync
const placed = await S(`const w = g.homeWorld, out = {}; const types = ${JSON.stringify(BUILT)}.concat(['house', 'apartment']);
  for (const type of types) { let best = null, bd = 1e9; for (let rot = 0; rot < 4; rot++) for (let tz = -30; tz < 30; tz++) for (let tx = -30; tx < 30; tx++) { const d = Math.hypot(tx, tz) + rot * 0.01; if (d < bd && w.canPlace(type, tx, tz, rot).ok) { bd = d; best = [tx, tz, rot]; } }
    if (!best) { out[type] = null; continue; } const b = w.addBuilding(type, best[0], best[1], best[2], { state: 'done', progress: 1 }); out[type] = b.id; }
  g.clock.setTime(11); g.clock.setDate(2025, 2, 5); window.__step(4, 0.1); w.npcs.syncStaff(); w.npcs.resync(); window.__step(3, 0.1); return out;`);
ok('all 17 building types could be built for the test', Object.values(placed).every((v) => v), placed);
r = await S(`const w = g.world, out = {}; for (const [type, id] of Object.entries(${JSON.stringify(placed)})) { const b = w.buildings.get(id); if (!b) continue; out[type] = w.npcs.list.filter((n) => n.def.derived && (n.workId === id || n.homeId === id)).map((n) => ({ id: n.id, title: n.def.title || n.role, goal: n.goal, hidden: n.hidden, d: +Math.hypot(n.x - b.cx, n.z - b.cz).toFixed(1), free: w.grid.circleFree(n.x, n.z, 0.1), pose: n.pose })); } return { out, total: w.npcs.list.length, derived: w.npcs.list.filter((n) => n.def.derived).length };`);
for (const [type, title] of Object.entries(EXPECT).filter(([k]) => BUILT.includes(k))) {
  const lst = r.out[type] || [];
  const show = lst.filter((n) => n.goal === 'post' && !n.hidden);
  ok(`${type}: has ${title}${lst.length ? '' : ' (none yet: staff cap?)'} at the post in opening hours`, lst.length >= 1 && lst.every((n) => n.title === title) && (show.length === lst.length || r.derived >= 18), { type, lst });
}
ok('houses and apartments get residents who live there', (r.out.house || []).length >= 1 && (r.out.apartment || []).length >= 1 || r.derived >= 18, { house: r.out.house, apartment: r.out.apartment });
ok('the number of derived people is capped at 18 and the whole town at 34', r.derived <= 18 && r.total <= 34, { derived: r.derived, total: r.total });

t.section('shifts: staff go off duty when a building closes and return when it opens');
r = await S(`const w = g.world; const pick = ['clinic', 'school', 'factory', 'cafe', 'grocery', 'hospital', 'mall', 'restaurant'].map((ty) => ({ ty, b: w.firstOfType(ty) })).filter((x) => x.b && x.b.def.hours && x.b.def.hours !== 'always'); const out = { checked: [] };
  g.clock.setDate(2025, 2, 5); g.clock.setTime(3); w.npcs.resync(); window.__step(3, 0.1);
  for (const { ty, b } of pick) { const staff = w.npcs.list.filter((n) => n.def.derived && n.workId === b.id); if (!staff.length) continue; out.checked.push([ty, b.isOpen, staff.map((n) => [n.goal, n.hidden])]); }
  g.clock.setTime(11); w.npcs.resync(); window.__step(3, 0.1);
  out.day = pick.map(({ ty, b }) => { const staff = w.npcs.list.filter((n) => n.def.derived && n.workId === b.id); return [ty, staff.length ? staff.every((n) => n.goal === 'post' && !n.hidden) : null]; });
  return out;`);
ok('at 03:00 staff of closed buildings are off duty (inside / out of sight)', r.checked.length >= 3 && r.checked.every(([, open, st]) => open || st.every(([goal, hidden]) => goal === 'off' && hidden)), r.checked);
ok('at 11:00 on a weekday the same staff are at their posts', r.day.filter(([, v]) => v !== null).every(([, v]) => v === true), r.day);

t.section('buildings change: upgrade adds staff, demolish removes them');
r = await S(`const w = g.world; const b = w.firstOfType('hospital'); const id = b.id; const count = () => w.npcs.list.filter((n) => n.def.derived && n.workId === id).length; const c1 = count(), cap0 = w.npcs.list.filter((n) => n.def.derived).length;
  g.save.inv.coins = 99999; for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 40; g.build.upgrade(b); g.build.upgrade(b); window.__step(2, 0.1); w.npcs.syncStaff(); const c3 = count(); const lvl = b.level;
  g.build.demolish(b); window.__step(1, 0.1); w.npcs.syncStaff(); const c0 = w.npcs.list.filter((n) => n.def.derived && n.workId === id).length;
  return { c1, c3, lvl, c0, derivedAfter: w.npcs.list.filter((n) => n.def.derived).length };`);
ok('a level-3 hospital has more doctors than a level-1 one (until the staff cap), and demolishing it sends them all away', r.lvl === 3 && (r.c3 > r.c1 || r.derivedAfter >= 17) && r.c0 === 0, r);
r = await S(`const n = g.world.npcs.list.find((q) => q.def.title); const it = n.it; return { label: g.interact.labelOf(it), lines: g.world.npcs.lines(n).length, title: n.def.title };`);
ok('talking to staff shows their job in the label and gives job-specific lines', /Talk to .+ · /.test(r.label) && r.lines >= 2, r);

t.section('nobody walks through anybody: NPCs');
r = await S(`const w = g.world; g.clock.setTime(11); w.npcs.resync(); window.__step(2, 0.1);
  // stack every visible person on nearly the same spot and see how fast they spread out
  const vis = w.npcs.list.filter((n) => !n.hidden && n.pose !== 'sit' && !n.carer); let c = null; for (let i = 0; i < 600 && !c; i++) { const p = w.grid.randomFree(w.rnd, 60, 0); if (p && w.grid.circleFree(p[0], p[1], 2.5) && !w.grid.isRoad(p[0], p[1]) && !w.grid.ownerOf(p[0], p[1])) c = { x: p[0], z: p[1] }; }   // open ground
  vis.forEach((n, i) => { n.path = null; n.target = null; n.wait = 1e9; n.place(c.x + (i % 3) * 0.03, c.z + Math.floor(i / 3) * 0.03); });
  const minD = () => { let m = 9; for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) m = Math.min(m, Math.hypot(vis[i].x - vis[j].x, vis[i].z - vis[j].z)); return m; };
  const d0 = minD(); window.__step(0.5, 0.05); const d1 = minD(); window.__step(2.5, 0.05); const d3 = minD(); return { n: vis.length, d0, d1, d3 };`);
ok('people stacked on the same spot push apart to at least 0.4 apart within 3 seconds', r.n >= 8 && r.d0 < 0.2 && r.d3 >= 0.4, r);
r = await S(`const w = g.world; w.npcs.resync(); g.clock.setTime(18.5); g.festival && 0; const out = { worst: 9 }; for (let k = 0; k < 40; k++) { window.__step(1, 0.05); const vis = w.npcs.list.filter((n) => !n.hidden && n.pose !== 'sit' && !n.carer); for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) { const d = Math.hypot(vis[i].x - vis[j].x, vis[i].z - vis[j].z); if (d < out.worst) out.worst = d; } } return out;`);
ok('over 40 seconds of town life nobody ends up on top of anybody (closest approach >= 0.2)', r.worst >= 0.2, r);

t.section('nobody walks through anybody: the player');
r = await S(`const w = g.world, P = g.player, grid = w.grid; g.ui.closeAll(); g.ui.closeDialog();
  // a free NPC on open ground, the player walks straight at it with the joystick for 4 seconds
  let spot = null; for (let i = 0; i < 400 && !spot; i++) { const p = grid.randomFree(w.rnd, 60, 0); if (p && grid.circleFree(p[0], p[1], 2.5) && !grid.isRoad(p[0], p[1])) spot = p; }
  const n = w.npcs.list.find((q) => q.id === 'dev'); n.setHidden(false); n.insideId = 0; n.path = null; n.target = null; n.wait = 1e9; n.talking = 0; n.place(spot[0] + 2, spot[1]); P.teleport(spot[0], spot[1], 0); P.mode = 'walk';
  g.cam.goalYaw = 0; window.__step(0.3, 0.05); let minD = 9, stuckFrames = 0; const ax = g.cam.right(); g.input.move.x = 1; g.input.move.y = 0;
  for (let i = 0; i < 80; i++) { window.__step(0.05, 0.05); const d = Math.hypot(P.x - n.x, P.z - n.z); minD = Math.min(minD, d); }
  g.input.move.x = 0; return { minD, playerMoved: Math.hypot(P.x - spot[0], P.z - spot[1]), npcMoved: Math.hypot(n.x - (spot[0] + 2), n.z - spot[1]) };`);
ok('walking straight into someone: the player stops at arm length (>= 0.4) and the other person steps aside', r.minD >= 0.4 && r.playerMoved > 0.5, r);
r = await S(`const w = g.world, P = g.player, grid = w.grid;
  // a seated person cannot be shoved: the player is held back completely
  const seated = w.npcs.list.find((q) => q.pose === 'sit' && !q.hidden); if (!seated) return { none: true }; P.teleport(seated.x + 1.2, seated.z, 0); P.mode = 'walk'; window.__step(0.3, 0.05); let minD = 9; g.input.move.x = -1; g.cam.goalYaw = 0; for (let i = 0; i < 60; i++) { window.__step(0.05, 0.05); minD = Math.min(minD, Math.hypot(P.x - seated.x, P.z - seated.z)); } g.input.move.x = 0; return { minD, seat: [seated.x, seated.z] };`);
ok('nobody can walk into a person sitting on a chair or sofa', r.none || r.minD >= 0.4, r);
r = await S(`g.input.move.x = 0; g.player.teleport(0, 1, 0); window.__step(1, 0.1); return window.__check();`);
ok('invariants hold after all of this', r.length === 0, r);
process.exitCode = await t.done();
