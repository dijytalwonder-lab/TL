// QA: three loose ends from the last round -
// 1) residents get up from a sofa / chair in front of (or beside) it with an eased step instead of walking off from inside the furniture;
// 2) nobody stands in her way while she walks into the shower (free people are moved aside);
// 3) thrown-out pickups travel the same distance at any frame rate (the drag used to be per frame).
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 460 });
const { ok, S } = t;
await t.newLife('Polish', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 2, 5); g.clock.setTime(10); g.ui.closeAll(); g.ui.closeDialog();`);

// ---- 1. residents standing up
const sit = (spotKind, seatIdx) => S(`const w = g.world, hb = w.homeBuilding(), G2 = w.grid; w.npcs.resync(); const n = w.npcs.byId.get('mum'); n.setHidden(false); n.insideId = hb.id; n.carer = false; n.talking = 0; n.path = null;
  const sp = hb.model.spots.find((q) => ${spotKind === 'table' ? "q.id === 'table'" : "q.kind === 'relax'"}); const seat = hb.seatsOf(sp)[${seatIdx}]; const [sx, sz] = hb.toWorld(seat.x, seat.z); const face = seat.face + hb.rot * Math.PI / 2;
  n.place(sx, sz); n.yaw = face; n.pose = 'sit'; n.seatH = seat.h ?? 0.43; n.wait = 1e9; n.thinkT = 1e9; n.stepOff = null; n.person.group.position.set(0, 0, 0); window.__step(0.3, 0.05);
  const vis = () => { const gp = n.person.group.position, c = Math.cos(n.yaw), s = Math.sin(n.yaw); return [n.x + gp.x * c + gp.z * s, n.z - gp.x * s + gp.z * c]; };
  const d = hb.doorWorld(1.2); n.target = { x: d.x, z: d.z, wander: null }; n.goTo(n.target);
  const v0 = vis(); const first = { pose: n.pose, off: Math.hypot(n.x - sx, n.z - sz), free: G2.circleFree(n.x, n.z, 0.2), room: G2.insideOf(n.x, n.z) === G2.insideOf(sx, sz), so: !!n.stepOff, seatH: n.seatH };
  let pop = 0, prev = v0; const walked = []; for (let i = 0; i < 40; i++) { window.__step(0.05, 0.05); const v = vis(); pop = Math.max(pop, Math.hypot(v[0] - prev[0], v[1] - prev[1])); prev = v; walked.push(n.speedNow); }
  return { ...first, vjump: Math.hypot(v0[0] - sx, v0[1] - sz), pop, offEnd: n.person.group.position.length(), stepOffEnd: !!n.stepOff, legs: Math.max(...walked), pathLen: n.path ? n.path.length : 0, inv: window.__check() };`);
let r = await sit('relax', 0);
console.log('  sofa:', JSON.stringify({ ...r, inv: undefined }));
ok('a resident getting up from the sofa steps out in front of it (>= 0.45 away, free floor, same room), is standing, and the step is eased (no pop between frames)', r.pose === 'idle' && r.off >= 0.45 && r.free && r.room && r.so && r.vjump < 0.1 && r.pop < 0.3 && r.offEnd < 0.01 && !r.stepOffEnd && r.seatH === undefined && r.inv.length === 0, r);
ok('... and her legs move during the step / walk', r.legs > 0.3, r.legs);
r = await sit('table', 0);
console.log('  chair:', JSON.stringify({ ...r, inv: undefined }));
ok('a resident getting up from a chair at the table steps out to free floor beside / behind it (never off from inside the chair), smoothly', r.pose === 'idle' && r.off >= 0.45 && r.free && r.room && r.vjump < 0.1 && r.pop < 0.3 && r.offEnd < 0.01 && r.inv.length === 0, r);
r = await sit('table', 1);
ok('... and from the other chair as well', r.pose === 'idle' && r.off >= 0.45 && r.free && r.room && r.pop < 0.3 && r.inv.length === 0, { ...r, inv: undefined });
// a resident who is sent to look after the baby gets up the same way
r = await S(`const w = g.world, hb = w.homeBuilding(), G2 = w.grid; const n = w.npcs.byId.get('mum'); const sp = hb.model.spots.find((q) => q.kind === 'relax'); const seat = hb.seatsOf(sp)[0]; const [sx, sz] = hb.toWorld(seat.x, seat.z);
  n.setHidden(false); n.carer = false; n.place(sx, sz); n.yaw = seat.face + hb.rot * Math.PI / 2; n.pose = 'sit'; n.seatH = 0.36; n.stepOff = null; g.player.teleport(...hb.toWorld(1.0, 1.0), 0); n.startCare(g.player); const o = { pose: n.pose, off: Math.hypot(n.x - sx, n.z - sz), free: G2.circleFree(n.x, n.z, 0.2) }; n.endCare(); return o;`);
ok('a parent called to the baby gets up from the sofa the same way', r.pose === 'idle' && r.off >= 0.45 && r.free, r);

// ---- 2. nobody in her way at the shower door
r = await S(`const w = g.world, hb = w.homeBuilding(), P = g.player, G2 = w.grid; w.npcs.resync(); const n = w.npcs.byId.get('dad'); n.setHidden(false); n.insideId = hb.id; n.carer = false; n.talking = 0; n.path = null; n.pose = 'idle'; n.wait = 1e9; n.thinkT = 1e9; n.target = null; n.bumped = 0;
  const [nx, nz] = hb.toWorld(2.25, -0.8); n.place(nx, nz);
  g.ui.closeAll(); P.mode = 'walk'; g.act.timedJob = null; const [px, pz] = hb.toWorld(2.25, -1.25); P.teleport(px, pz, 0); window.__step(0.2, 0.05);
  const sp = hb.model.spots.find((q) => q.kind === 'shower'); g.act.useSpot(hb, sp); const vis = (o) => { const gp = o.person.group.position, c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + gp.x * c + gp.z * s, o.z - gp.x * s + gp.z * c]; };
  let minD = 9, jobs = 0, inSolid = 0; for (let i = 0; i < 400 && g.act.timedJob; i++) { window.__step(0.05, 0.05); jobs++; const d = Math.hypot(P.x - n.x, P.z - n.z); minD = Math.min(minD, d); if (!G2.circleFree(n.x, n.z, 0.15)) inSolid++; }
  window.__step(0.6, 0.05); const moved = Math.hypot(n.x - nx, n.z - nz);
  return { started: jobs > 20, minD: +minD.toFixed(2), moved: +moved.toFixed(2), inSolid, free: G2.circleFree(n.x, n.z, 0.15), pFree: G2.circleFree(P.x, P.z, 0.2), mode: P.mode, inv: window.__check() };`);
console.log('  shower doorway:', JSON.stringify({ ...r, inv: undefined }));
ok('a resident standing in front of the stall is moved aside: during the whole shower she and the resident never come closer than 0.4', r.started && r.minD >= 0.4 && r.moved > 0.1, r);
ok('... the resident is never pushed into a wall or the stall, and she ends the shower free and walking', r.inSolid === 0 && r.free && r.pFree && r.mode === 'walk' && r.inv.length === 0, r);

// ---- 3. pickups: the same flight at any frame rate
r = await S(`const pk = g.world.nodes.pickups, P = g.player; const mode0 = P.mode; P.mode = 'bus';   // no magnet, nobody collects them
  const run = (dt) => { pk.list.length = 0; pk.spawn('wood', 1, 0, 0); const p = pk.list[pk.list.length - 1]; p.x = 0; p.z = 0; p.y = 0.7; p.vx = 1.6; p.vz = 0; p.vy = 4; p.rest = false; let steps = 0; for (; steps < 3000 && !p.rest; steps++) pk.update(dt, dt, P); const out = { d: +Math.hypot(p.x, p.z).toFixed(2), t: +(steps * dt).toFixed(2) }; p.pool.remove(p.id); pk.list.length = 0; return out; };
  const out = { fps60: run(1 / 60), fps30: run(1 / 30), fps20: run(0.05), fps10: run(0.1) }; P.mode = mode0; return out;`);
console.log('  pickup throw distance by frame rate:', JSON.stringify(r));
const ds = [r.fps60.d, r.fps30.d, r.fps20.d, r.fps10.d];
ok('a thrown-out pickup lands the same distance away at 60 / 30 / 20 / 10 fps (within 25% of the 60 fps flight; before the fix 10 fps threw ~1.5x as far)', Math.max(...ds) / Math.min(...ds) < 1.25 && ds.every((d) => d > 0.4), ds);

// ---- 4. the bus and somebody standing at its stop (lat = metres from the lane centre line; the stop's standing spot is 1.0 beside it)
const busTry = (lat) => S(`const bus = g.world.bus, P = g.player, st = bus.stops[0]; g.clock.paused = false; g.clock.setSpeed(1); g.clock.setTime(10); g.weather.force('sunny'); bus.waitingAt = null; bus.bus.running = true; bus.bus.state = 'drive'; bus.bus.dwell = 0; bus.bus.atStop = null; bus.bus.speed = 0; bus.bus.s = st.s - 3;
  for (const n of g.world.npcs.list) n.setHidden(true);
  const p = bus.pose(st.s, 1), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); const sx = p.x + rx * ${lat}, sz = p.z + rz * ${lat}; P.mode = 'walk'; P.teleport(sx, sz, 0); window.__step(0.1, 0.05);
  let arrived = false, held = 0; for (let i = 0; i < 400 && !arrived; i++) { window.__step(0.1, 0.05); if (bus.bus.hold) held++; if (bus.bus.state === 'dwell' && bus.bus.atStop === st.id) arrived = true; }
  const out = { arrived, held, left: +(st.s - bus.bus.s).toFixed(2), canBoard: arrived && bus.canBoard(st) }; for (const n of g.world.npcs.list) n.setHidden(false); g.clock.paused = true; return out;`);
let rb = await busTry(-1.0);
ok('somebody standing on the stop spot (1.0 beside the lane): the bus drives up to the stop and opens for her', rb.arrived && rb.canBoard && rb.left < 0.2, rb);
rb = await busTry(-0.7);
ok('... even when a resident has nudged her 0.3 towards the road (0.7 from the lane centre, at the stop): the bus still arrives and she can board (before: held up for ever)', rb.arrived && rb.canBoard, rb);
rb = await busTry(-0.3);
ok('but somebody standing IN the lane at the stop (0.3 from its centre): the bus waits for her and does not drive through her', !rb.arrived && rb.held > 20 && rb.left > 0.5, rb);
rb = await busTry(0.2);
ok('... and one standing right in the middle of the road likewise', !rb.arrived && rb.held > 20, rb);
process.exitCode = await t.done();
