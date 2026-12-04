// QA: playground equipment is still until somebody uses it; swing / slide / seesaw are real rides (sitting, climbing, sliding); people sit ON benches;
// cars and the bus stop for people instead of driving through them and queue behind each other.
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Rides', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(8); g.player.refreshLook(); g.quests.roll(false); g.weather.force('sunny'); g.clock.paused = false; g.clock.setSpeed(1); g.clock.setDate(2025, 3, 20); g.clock.setTime(11); g.ui.closeAll(); g.ui.closeDialog();`);
await t.step(1);

t.section('playground equipment does not move by itself');
let r = await S(`const b = g.world.firstOfType('playground'); const R = b.model.rides; const samples = []; for (let i = 0; i < 12; i++) { window.__step(0.5, 0.05); samples.push([R.swing[0].rotation.x, R.swing[1].rotation.x, R.seesaw.rotation.z]); } return { max: Math.max(...samples.flat().map(Math.abs)), spots: b.model.spots.map((s) => s.id) };`);
ok('swings and seesaw stay perfectly still for 6 seconds when nobody is on them', r.max === 0, r);
ok('the playground has two swing seats, a slide and a seesaw to use', ['swing0', 'swing1', 'slide', 'seesaw'].every((id) => r.spots.includes(id)), r.spots);

t.section('rides: sitting on the swing, climbing and sliding, sitting on the seesaw');
const RIDES = [['swing0', 'swing seat 1'], ['swing1', 'swing seat 2'], ['slide', 'slide'], ['seesaw', 'seesaw']];
for (const age of [8, 4]) for (const [id, label] of RIDES) {
  if (age === 4 && id !== 'swing0' && id !== 'slide') continue;
  r = await S(`g.life.setAge(${age}); g.player.refreshLook(); const w = g.world, P = g.player, b = w.firstOfType('playground'), s = b.model.spots.find((q) => q.id === '${id}'), R = b.model.rides;
    g.ui.closeAll(); g.ui.closeDialog(); P.mode = 'walk'; const [sx, sz] = b.toWorld(s.x, s.z); P.teleport(sx, sz, 0); window.__step(0.4, 0.05); g.life.needs.fun = 20;
    g.act.useSpot(b, s); const out = { started: !!g.act.timedJob, poses: new Set(), minY: 9, maxY: -9, minX: 9, maxX: -9, minZ: 9, maxZ: -9, snappedAll: true }; let rotMax = 0;
    for (let i = 0; i < 140 && g.act.timedJob; i++) { window.__step(0.05, 0.05); out.poses.add(P.person.pose); out.minY = Math.min(out.minY, P.y); out.maxY = Math.max(out.maxY, P.y); out.minX = Math.min(out.minX, P.x); out.maxX = Math.max(out.maxX, P.x); out.minZ = Math.min(out.minZ, P.z); out.maxZ = Math.max(out.maxZ, P.z); if (g.act.timedJob) out.snappedAll = out.snappedAll && P.snapped; rotMax = Math.max(rotMax, Math.abs(R.swing[0].rotation.x), Math.abs(R.swing[1].rotation.x), Math.abs(R.seesaw.rotation.z)); }
    window.__step(0.3, 0.05); out.after = { snapped: P.snapped, mode: P.mode, free: w.grid.circleFree(P.x, P.z, 0.12), fun: g.life.needs.fun, y: P.y }; out.poses = [...out.poses]; out.rotMax = rotMax;
    window.__step(4, 0.05); out.rest = Math.max(Math.abs(R.swing[0].rotation.x), Math.abs(R.swing[1].rotation.x), Math.abs(R.seesaw.rotation.z)); out.inv = window.__check(); return out;`);
  ok(`age ${age} ${label}: the ride runs (she is carried along the whole time), ends with her free on the ground, and fun goes up`, r.started && r.snappedAll && r.after.snapped === false && r.after.mode === 'walk' && r.after.free && r.after.fun > 40 && r.after.y < 0.4 && r.inv.length === 0, r);
  if (id.startsWith('swing')) ok(`age ${age} ${label}: she is SITTING and the seat really swings with her (moves back and forth > 0.5), then it settles back to rest`, r.poses.includes('sit') && (r.maxZ - r.minZ > 0.5 || r.maxX - r.minX > 0.5) && r.rotMax > 0.4 && r.rest < 0.01 && r.minY > 0.1, r);
  if (id === 'slide') ok(`age ${age} slide: climbs up (work pose, height > 1.4) then slides down SITTING and lands at the bottom`, r.poses.includes('work') && r.poses.includes('sit') && r.maxY > 1.3 && r.after.y < 0.4, r);
  if (id === 'seesaw') ok(`age ${age} seesaw: sits on the end while the plank rocks, then it settles`, r.poses.includes('sit') && r.rotMax > 0.1 && r.rest < 0.01, r);
}
r = await S(`g.life.setAge(1); g.player.refreshLook(); const b = g.world.firstOfType('playground'), s = b.model.spots.find((q) => q.id === 'swing0'); g.act.useSpot(b, s); const out = { timed: !!g.act.timedJob, toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent).pop() || '' }; g.life.setAge(8); g.player.refreshLook(); return out;`);
ok('a baby cannot use the playground (told to play with toys at home)', !r.timed && /toys|walking/i.test(r.toast), r);

t.section('people sit ON the bench / seat, not in it');
for (const age of [4, 8, 16, 30, 70]) {
  r = await S(`g.life.setAge(${age}); g.player.refreshLook(); const w = g.world, P = g.player, b = w.firstOfType('park'), s = b.model.spots.find((q) => q.id === 'bench0'); g.ui.closeAll(); P.mode = 'walk'; const [x, z] = b.toWorld(s.x, s.z); P.teleport(x, z + 0.4, 0); window.__step(0.4, 0.05); g.act.useSpot(b, s); window.__step(1.5, 0.05);
    const pp = P.person, hipY = P.y + pp.baseY * 0.62 * pp.form.scale; const out = { hipY: +hipY.toFixed(3), want: +(0.37 + 0.055 * pp.form.scale).toFixed(3), pose: pp.pose }; g.act.cancelTimed(); return out;`);
  ok(`age ${age}: hips rest on the bench seat (0.37 + thigh thickness), not sunk into it`, r.pose === 'sit' && Math.abs(r.hipY - r.want) < 0.03, r);
}

t.section('cars and the bus stop for people');
const front = (who) => `const w = g.world, bus = w.bus, c = bus.cars[0]; c.g.visible = true; window.__step(0.2, 0.05); const hd = c.g.rotation.y, fx = Math.sin(hd), fz = Math.cos(hd), px = c.g.position.x + fx * 2.2, pz = c.g.position.z + fz * 2.2;`;
r = await S(`${front()} const P = g.player; P.mode = 'walk'; P.teleport(px, pz, 0); g.clock.setTime(11); let minD = 9, v = 1; for (let i = 0; i < 160; i++) { window.__step(0.05, 0.05); const dx = P.x - c.g.position.x, dz = P.z - c.g.position.z; minD = Math.min(minD, Math.hypot(dx, dz)); v = c.v; } const out = { minD, v, hold: c.hold };
  P.teleport(c.g.position.x + 12, c.g.position.z + 12, 0); for (let i = 0; i < 100; i++) window.__step(0.05, 0.05); out.vAfter = c.v; return out;`);
ok('a car brakes for the player standing in the road (never closer than 0.6) and drives on when they leave', r.minD > 0.6 && r.v < 0.2 && r.vAfter > 0.8, r);
r = await S(`${front()} const n = w.npcs.list.find((q) => q.id === 'dev'); n.setHidden(false); n.path = null; n.target = null; n.wait = 1e9; n.talking = 0; n.place(px, pz); let minD = 9; for (let i = 0; i < 100; i++) { n.place(px, pz); window.__step(0.05, 0.05); minD = Math.min(minD, Math.hypot(n.x - c.g.position.x, n.z - c.g.position.z)); } return { minD, v: c.v };`);
ok('a car brakes for a resident standing in the road too', r.minD > 0.6 && r.v < 0.2, r);
r = await S(`const w = g.world, bus = w.bus, b = bus.bus; g.clock.setTime(11); for (let i = 0; i < 800 && !(b.state === 'drive' && b.speed > 1.5); i++) window.__step(0.1, 0.1); const P = g.player; const hd = b.yaw, fx = Math.sin(hd), fz = Math.cos(hd); P.mode = 'walk'; P.teleport(b.x + fx * 3.0, b.z + fz * 3.0, 0); let minD = 9; for (let i = 0; i < 120; i++) { window.__step(0.05, 0.05); minD = Math.min(minD, Math.hypot(P.x - b.x, P.z - b.z)); } return { minD, speed: b.speed, hold: b.hold, state: b.state };`);
ok('the bus stops for the player standing in front of it (holding, or waiting at its stop) and never closes in', r.minD > 0.8 && r.speed < 0.5 && (r.hold || r.state === 'dwell'), r);
r = await S(`const w = g.world, bus = w.bus; let lawn = null; for (let i = 0; i < 800 && !lawn; i++) { const p = w.grid.randomFree(w.rnd, 60, 0); if (p && !w.grid.isRoad(p[0], p[1]) && w.grid.circleFree(p[0], p[1], 2.5)) lawn = p; } g.player.teleport(lawn[0], lawn[1], 0); g.clock.setTime(11); bus.cars.forEach((c, i) => { c.s = (bus.L / 3) * i + 10; c.v = 1; c.hold = 0; c.g.visible = true; }); window.__step(0.5, 0.05); let minD = 99; for (let i = 0; i < 1200; i++) { window.__step(0.1, 0.1); const v = bus.cars.filter((c) => c.g.visible); for (let a = 0; a < v.length; a++) for (let k = a + 1; k < v.length; k++) minD = Math.min(minD, Math.hypot(v[a].g.position.x - v[k].g.position.x, v[a].g.position.z - v[k].g.position.z)); } return { minD: +minD.toFixed(2), n: bus.cars.filter((c) => c.g.visible).length };`);
ok('cars queue behind each other over 2 minutes of traffic (never drive through one another: closest approach >= 0.9)', r.minD >= 0.9, r);
r = await S(`g.player.teleport(0, 1, 0); window.__step(1, 0.1); return window.__check();`);
ok('invariants hold after all of this', r.length === 0, r);
process.exitCode = await t.done();
