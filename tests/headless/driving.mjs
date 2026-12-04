// QA: the player's car drives like a car - accelerates gradually, steers along an arc (no instant spins), reverses, coasts to a stop, follows a tapped destination,
// brakes for people and pushes them aside with a car-sized footprint (never drives through anybody).
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Drive', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 2, 5); g.clock.setTime(11); g.ui.closeAll(); g.ui.closeDialog(); g.quests.roll(false);`);
// a long straight piece of road
const road = await S(`const G2 = g.world.grid; let best = null; for (let iz = 0; iz < G2.cd && !best; iz++) for (let ix = 0; ix < G2.cw && !best; ix++) for (const [dx, dz] of [[1, 0], [0, 1]]) { let n = 0; while (n < 34 && G2.inB(ix + dx * n, iz + dz * n) && G2.isRoad(G2.wx(ix + dx * n), G2.wz(iz + dz * n)) && !G2.solid(ix + dx * n, iz + dz * n)) n++; if (n >= 34) { best = { x: G2.wx(ix), z: G2.wz(iz), dx, dz }; break; } } return best;`);
ok('there is a long straight road to test on', !!road, road);
const setup = `const w = g.world, P = g.player, grid = w.grid; const bus = w.bus; bus.update = () => {}; bus.bus.running = false; bus.bus.g.visible = false; bus.bus.x = 1e4; bus.bus.z = 1e4; for (const c of bus.cars) { c.g.visible = false; c.g.position.set(1e4, 0, 1e4); } for (const n of w.npcs.list) { n.setHidden(true); }   // no traffic and nobody about, unless a test puts them there
  P.setRide('car'); P.mode = 'ride'; P.teleport(${road.x + road.dx * 3}, ${road.z + road.dz * 3}, 0); P.yaw = Math.atan2(${road.dx}, ${road.dz}); P.carV = 0; P.speedNow = 0; g.cam.snap(P.x, 0.5, P.z); g.input.move.x = 0; g.input.move.y = 0; window.__step(0.3, 0.05);
  const stick = (dx, dz) => { const f = g.cam.forward(), r = g.cam.right(); g.input.move.x = dx * r.x + dz * r.z; g.input.move.y = dx * f.x + dz * f.z; };`;
let r = await S(`${setup} const max = P.speedBase; stick(${road.dx}, ${road.dz}); const out = { max }; window.__step(0.3, 0.05); out.v03 = P.carV; window.__step(0.9, 0.05); out.v2 = P.carV; out.moved = Math.hypot(P.x - ${road.x + road.dx * 3}, P.z - ${road.z + road.dz * 3}); return out;`);
ok('the car accelerates gradually (< 60% of top speed after 0.3 s, > 85% after 1.2 s) and drives down the road', r.v03 < r.max * 0.6 && r.v2 > r.max * 0.85 && r.moved > 8, r);
r = await S(`${setup} stick(${road.dx}, ${road.dz}); window.__step(1.0, 0.05); const y0 = P.yaw, x0 = P.x, z0 = P.z; const right = [${road.dz}, -${road.dx}]; stick(${road.dz}, -${road.dx}); window.__step(0.1, 0.05); const d01 = Math.abs(P.yaw - y0), v01 = P.carV;
  window.__step(0.6, 0.05); const d07 = Math.abs(P.yaw - y0); window.__step(1.4, 0.05); const out = { d01, d07, d2: Math.abs(P.yaw - y0), v01, onRoad: grid.isRoad(P.x, P.z) };
  stick(0, 0); return out;`);
ok('steering turns the car gradually along an arc (< 0.4 rad in 0.1 s, still turning after 0.7 s, ends up aligned with the new direction, keeps rolling while it turns)', r.d01 < 0.4 && r.d07 > 0.6 && r.d07 < 2.5 && r.d2 > 1.4 && r.v01 > 3, r);
r = await S(`${setup} stick(${road.dx}, ${road.dz}); window.__step(1.5, 0.05); stick(${-road.dx}, ${-road.dz}); const x1 = P.x, z1 = P.z; const fwd = [Math.sin(P.yaw), Math.cos(P.yaw)]; let minV = 9; for (let i = 0; i < 80; i++) { window.__step(0.05, 0.05); minV = Math.min(minV, P.carV); } const along = (P.x - x1) * fwd[0] + (P.z - z1) * fwd[1]; return { minV, along };`);
ok('pulling the stick behind the car reverses it (negative speed, it ends up behind where it started braking)', r.minV < -1 && r.along < 2, r);
r = await S(`${setup} stick(${road.dx}, ${road.dz}); window.__step(2, 0.05); stick(0, 0); window.__step(0.3, 0.05); const v03 = P.carV; window.__step(1.2, 0.05); return { v03, v15: P.carV };`);
ok('letting go of the stick brakes the car to a stop within about a second', Math.abs(r.v15) < 0.5, r);
r = await S(`${setup} const sp = [${road.x + road.dx * 22}, ${road.z + road.dz * 22}]; let arrived = false; P.walkTo(sp[0], sp[1], () => { arrived = true; }); let minD = 99; for (let i = 0; i < 500 && !arrived; i++) { window.__step(0.05, 0.05); minD = Math.min(minD, Math.hypot(P.x - sp[0], P.z - sp[1])); } return { arrived, minD, d: Math.hypot(P.x - sp[0], P.z - sp[1]) };`);
ok('tapping a destination on the road drives there by itself (within 25 s)', r.arrived || r.minD < 2.5, r);
// people
r = await S(`${setup} const n = w.npcs.list.find((q) => q.id === 'dev'); n.setHidden(false); n.insideId = 0; n.path = null; n.target = null; n.wait = 1e9; n.talking = 0; n.place(P.x + ${road.dx} * 2.6, P.z + ${road.dz} * 2.6);
  stick(${road.dx}, ${road.dz}); let inside = 0, minF = 99; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  for (let i = 0; i < 120; i++) { window.__step(0.05, 0.05); const dx = n.x - P.x, dz = n.z - P.z, f = dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw), l = dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw); if (Math.abs(f) < 1.0 && Math.abs(l) < 0.5) inside++; minF = Math.min(minF, Math.hypot(dx, dz)); }
  stick(0, 0); return { inside, minD: minF, v: P.carV, moved: Math.hypot(P.x - ${road.x + road.dx * 3}, P.z - ${road.z + road.dz * 3}) };`);
ok('driving at a person: the car brakes / the person is pushed aside, nobody ends up inside the car body', r.inside === 0 && r.minD > 0.55, r);
r = await S(`${setup} const n = w.npcs.list.find((q) => q.id === 'veer'); n.setHidden(false); n.insideId = 0; n.path = null; n.target = null; n.wait = 1e9; n.talking = 0; n.place(P.x + 0.3, P.z + 0.2); window.__step(1, 0.05); const dx = n.x - P.x, dz = n.z - P.z, f = dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw), l = dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw); return { f, l, d: Math.hypot(dx, dz) };`);
ok('a person standing inside the car (like the straw-hat gardener in the report) is pushed out of its body', !(Math.abs(r.f) < 1.0 && Math.abs(r.l) < 0.5), r);
r = await S(`${setup} P.setRide(null); P.teleport(0, 1, 0); window.__step(1, 0.1); return window.__check();`);
ok('invariants hold; getting out of the car works', r.length === 0, r);
process.exitCode = await t.done();
