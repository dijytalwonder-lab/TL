// QA: standing up from a seat (park bench, sofa, chair at a table, swing). Report: "she sits correctly but once the task is done it glitches" -
// she used to be released exactly at the seat position, i.e. standing INSIDE the bench with her legs through the seat. Now she steps out in front of the seat
// (behind it when the front is blocked), eased over 0.4 s, and the body never pops.  Contact sheet: shots/gallery/standup.png
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { ok, S } = t;
await t.newLife('Stand', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 3, 20); g.clock.setTime(12); g.quests.roll(false); g.ui.closeAll(); g.ui.closeDialog();`);

// sit somewhere (the code that sets it up is a string so it can run in the page), let the job finish, and trace the body until she has stood up and settled
const trace = (setup, extra = '') => S(`const P = g.player, G2 = g.world.grid; g.ui.closeAll(); P.mode = 'walk'; g.act.timedJob = null; g.act.care = null; P.stepOff = null;
  ${setup}
  window.__step(0.3, 0.05); const seat = [P.x, P.z], yaw = P.yaw, fwd = [Math.sin(P.yaw), Math.cos(P.yaw)]; const vis = () => { const gp = P.person.group.position, c = Math.cos(P.yaw), s = Math.sin(P.yaw); return [P.x + gp.x * c + gp.z * s, P.z - gp.x * s + gp.z * c]; };
  const tr = []; let done = -1; for (let i = 0; i < 400; i++) { window.__step(0.05, 0.05); const v = vis(); tr.push({ sn: P.snapped, x: P.x, z: P.z, vx: v[0], vz: v[1], y: P.y, pose: P.person.pose, gp: P.person.group.position.length() }); if (done < 0 && !P.snapped && !g.act.timedJob) done = i; if (done >= 0 && i > done + 14) break; }
  const pop = Math.max(...tr.map((q, k) => k ? Math.hypot(q.vx - tr[k - 1].vx, q.vz - tr[k - 1].vz) : 0));
  const end = tr[tr.length - 1], d = Math.hypot(end.x - seat[0], end.z - seat[1]), along = (end.x - seat[0]) * fwd[0] + (end.z - seat[1]) * fwd[1];
  const first = tr[done] || end, vjump = Math.hypot(first.vx - seat[0], first.vz - seat[1]);
  return { done, d: +d.toFixed(2), along: +along.toFixed(2), free: G2.circleFree(end.x, end.z, 0.22), pop: +pop.toFixed(2), vjump: +vjump.toFixed(2), gp: +end.gp.toFixed(3), y: +end.y.toFixed(3), pose: end.pose, mode: P.mode, snapped: P.snapped, busy: g.act.busy(), sameRoom: G2.insideOf(end.x, end.z) === G2.insideOf(seat[0], seat[1]), inv: window.__check(), ${extra} };`);

for (const id of ['bench0', 'bench1']) {
  const r = await trace(`const b = g.world.firstOfType('park'), s = b.model.spots.find((q) => q.id === '${id}'); const [x, z] = b.toWorld(s.x, s.z); P.teleport(x, z + 0.4, 0); window.__step(0.4, 0.05); g.act.useSpot(b, s);`);
  console.log('  ' + id, JSON.stringify({ ...r, inv: undefined }));
  ok(`${id}: when the rest is over she is standing in FRONT of the bench (about 0.6 away, on free ground), not in it`, r.done > 0 && r.along > 0.5 && r.d < 0.8 && r.free && r.pose === 'idle', r);
  ok(`${id}: the stand-up is smooth (the body never moves more than 0.3 between frames, no pop at the moment she gets up), and she is free to walk`, r.pop < 0.3 && r.vjump < 0.3 && r.gp < 0.01 && r.y < 0.01 && r.mode === 'walk' && !r.snapped && !r.busy && r.inv.length === 0, r);
}
let r = await trace(`const b = g.world.homeBuilding(); const s = b.model.spots.find((q) => q.kind === 'relax'); const [x, z] = b.toWorld(-0.6, 0.9); P.teleport(x, z, 0); window.__step(0.3, 0.05); g.act.useSpot(b, s);`);
console.log('  sofa', JSON.stringify({ ...r, inv: undefined }));
ok('sofa: she gets up in front of the sofa (inside the room, on free floor) smoothly', r.done > 0 && r.along > 0.4 && r.free && r.sameRoom && r.pop < 0.4 && r.gp < 0.01 && r.mode === 'walk' && r.inv.length === 0, r);
r = await trace(`const b = g.world.homeBuilding(); const [wx, wz] = b.toWorld(1.1, 2.2); const y = 0.18 + Math.max(0, 0.43 - P.person.baseY * 0.62) + 0.055 * P.person.form.scale; P.teleport(wx, wz - 0.5, 0); window.__step(0.3, 0.05); g.act.timed({ label: 'Eating', icon: '🍽️', secs: 2, pose: 'sit', snap: { x: wx, z: wz, pose: 'sit', face: Math.PI, y } });`);
console.log('  chair at the table', JSON.stringify({ ...r, inv: undefined }));
ok('chair pulled up to the table: she gets up on free floor in the same room (behind the chair when the table is in front), never inside the table or the chair', r.done > 0 && r.free && r.sameRoom && r.d > 0.5 && r.d < 1.3 && r.pop < 0.4 && r.mode === 'walk' && r.inv.length === 0, r);
r = await trace(`const b = g.world.firstOfType('playground'); const s = b.model.spots.find((q) => q.id === 'swing0'); const [x, z] = b.toWorld(s.x, s.z); P.teleport(x, z, 0); window.__step(0.4, 0.05); g.act.useSpot(b, s);`);
console.log('  swing', JSON.stringify({ ...r, inv: undefined }));
ok('swing: when the swinging ends she steps out onto free ground, smoothly', r.done > 0 && r.free && r.pop < 0.45 && r.gp < 0.01 && r.mode === 'walk' && r.inv.length === 0, r);
// the bed is not a seat: getting up from sleep is unchanged (nearest free floor)
r = await S(`const b = g.world.homeBuilding(), P = g.player, G2 = g.world.grid; g.ui.closeAll(); g.act.timedJob = null; P.mode = 'walk'; const [x, z] = b.toWorld(-1.75, -1.1); P.teleport(x, z, 0); g.act.timed({ label: 'Nap', icon: '😴', secs: 1.5, snap: { x: b.toWorld(-2.85, -1.5)[0], z: b.toWorld(-2.85, -1.5)[1], pose: 'sleep', face: 0, y: 0.5 } }); for (let i = 0; i < 80 && g.act.timedJob; i++) window.__step(0.05, 0.05); window.__step(0.6, 0.05); return { free: G2.circleFree(P.x, P.z, 0.22), mode: P.mode, snapped: P.snapped, so: !!P.stepOff, inv: window.__check() };`);
ok('getting up from a bed still puts her on free floor (no step-off animation, no change)', r.free && r.mode === 'walk' && !r.snapped && !r.so && r.inv.length === 0, r);

// ---- contact sheet: sitting, getting up, standing in front of the bench
const tiles = [];
const clip = { x: 250, y: 100, width: 400, height: 340 };
for (const yawAdd of [0, 2.2]) {
  await S(`const b = g.world.firstOfType('park'), s = b.model.spots.find((q) => q.id === 'bench0'); g.ui.closeAll(); g.ui.show(false); g.player.mode = 'walk'; g.act.timedJob = null; const [x, z] = b.toWorld(s.x, s.z); g.player.teleport(x, z + 0.4, 0); g.cam.setRange(3, 46); g.cam.setZoom(6); g.cam.snap(x, 0.5, z); window.__step(0.4, 0.05); g.act.useSpot(b, s); window.__step(0.3, 0.05); g.cam.goalYaw += ${yawAdd}; window.__step(1.5, 0.05);`);
  const steps = [['sitting', 0], ['standing up', 3.3], ['+0.1 s', 0.1], ['+0.25 s', 0.15], ['+0.6 s', 0.35]];
  for (const [label, secs] of steps) {
    if (label === 'standing up') await S(`for (let i = 0; i < 400 && g.act.timedJob && g.act.timedJob.t < g.act.timedJob.secs - 0.04; i++) window.__step(0.02, 0.02); window.__step(0.03, 0.03);`);
    else if (secs) await S(`window.__step(${secs}, 0.025);`);
    await sleep(220);
    tiles.push({ label: label + (yawAdd ? ' · other side' : ''), b64: await t.page.screenshot({ encoding: 'base64', clip }) });
  }
  await S(`g.act.cancelTimed(); g.cam.goalYaw -= ${yawAdd}; window.__step(1, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 5 * 300, height: 2 * 255 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(5,300px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:300px;height:255px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:300px;height:255px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + `</body>`);
await sleep(400);
const file = path.join(OUT, 'standup.png'); await p.screenshot({ path: file });
console.log('wrote', file);
process.exitCode = await t.done();
