// QA: "Take a shower" - she walks in through the doorway of the stall, stands on the tray under running water, and walks back out.
// (Report: "for take shower it wont move forward near the shower" - she stopped beside the glass because the stall was a solid block.)
// Also writes a contact sheet: tests/headless/shots/gallery/shower.png
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { ok, S } = t;
await t.newLife('Shower', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 2, 5); g.clock.setTime(10); g.quests.roll(false); g.ui.closeAll(); g.ui.closeDialog();`);

// run the whole shower from a standing start (local house coordinates) and trace it
const run = (lx, lz, extra = '') => S(`const b = g.world.homeBuilding(), P = g.player, G2 = g.world.grid; const sp = b.model.spots.find((q) => q.kind === 'shower'); const fx = b.model.fx.shower;
  if (b.rot !== 0) return { err: 'house rotated' };
  g.ui.closeAll(); P.mode = 'walk'; const [sx, sz] = b.toWorld(${lx}, ${lz}); P.teleport(sx, sz, 0); window.__step(0.3, 0.05); g.life.needs.hygiene = 20; g.act.timedJob = null;
  const loc = () => [P.x - b.cx, P.z - b.cz]; const start = loc(); const hy0 = g.life.needs.hygiene; const tk = g.quests.tasks.find((q) => q.ev === 'shower'); const p0 = tk ? tk.p : null;
  const started = (g.act.useSpot(b, sp), !!g.act.timedJob); const tr = []; const FYv = 0.18;
  for (let i = 0; i < 400 && g.act.timedJob; i++) { window.__step(0.05, 0.05); const [x, z] = loc(); tr.push({ t: i * 0.05, x, z, y: P.y, snapped: P.snapped, pose: P.person.pose, spray: fx.visible, sp: P.speedNow }); }
  window.__step(0.6, 0.05); const end = loc();
  const inStall = tr.filter((q) => q.x > 2.7 && q.x < 3.55 && q.z > -1.55 && q.z < -0.65);
  const wash = tr.filter((q) => q.pose === 'wash');
  const bad = tr.filter((q) => (q.x > 2.55 && q.x < 2.72 && q.z < -1.27 && q.z > -1.62) || (q.x > 2.55 && q.z > -0.45 && q.z < -0.15 && q.x < 3.7) || (q.x > 1.55 && q.x < 2.5 && q.z < -2.0) || (q.x > 2.45 && q.z < -1.62));   // through the glass, the ledge, the sink / toilet
  const walked = tr.filter((q) => q.sp > 0.3).length;
  return { started, secs: tr.length * 0.05, start, end, moved: Math.hypot(end[0] - start[0], end[1] - start[1]), inStall: inStall.length, washN: wash.length, washY: wash.length ? wash[Math.floor(wash.length / 2)].y : null, washX: wash.length ? [wash[0].x, wash[0].z] : null, sprayDuring: tr.filter((q) => q.spray).length, sprayWash: wash.every((q) => q.spray), sprayEnd: fx.visible,
    bad: bad.length, badAt: bad.slice(0, 3), walked, hy: g.life.needs.hygiene, hy0, mode: P.mode, snapped: P.snapped, free: G2.circleFree(P.x, P.z, 0.2), busy: g.act.busy(), taskP: tk ? [p0, tk.p] : null, inv: window.__check(), pose: P.person.pose, ${extra} };`);

let r = await run(2.25, -1.25);
console.log('  from the usual standing point:', JSON.stringify({ ...r, inv: undefined }));
ok('tapping "Take a shower" starts the job straight away', r.started, r);
ok('she walks INTO the stall: for a good part of the job she stands on the tray (x 2.7-3.55, z -1.55..-0.65), 0.1 above the floor, in the "wash" pose', r.washN > 30 && r.inStall > 40 && Math.abs(r.washY - (0.18 + 0.1)) < 0.03 && r.washX[0] > 2.9, { washN: r.washN, inStall: r.inStall, washY: r.washY, washX: r.washX });
ok('the water runs only while she is under it (spray visible all through the wash, hidden afterwards)', r.sprayWash && r.sprayDuring >= r.washN && r.sprayDuring < r.secs / 0.05 * 0.75 && r.sprayEnd === false, { sprayDuring: r.sprayDuring, washN: r.washN, sprayEnd: r.sprayEnd });
ok('her legs swing on the way in and out (walk animation)', r.walked > 15, r.walked);
ok('she never walks through the glass, the ledge, the sink or the toilet', r.bad === 0, r.badAt);
ok('she ends up back where she started, free to move, no longer busy', r.moved < 0.15 && !r.snapped && r.mode === 'walk' && r.free && !r.busy && r.pose === 'idle', r);
ok('hygiene is full again and the "Take a shower" task is ticked', r.hy >= 99 && (!r.taskP || r.taskP[1] > r.taskP[0]), { hy: r.hy, task: r.taskP });
ok('invariants hold afterwards', r.inv.length === 0, r.inv);

// other places she can tap it from
for (const [name, lx, lz] of [['the bathroom entrance', 1.75, -0.1], ['beside the sink', 2.25, -1.75], ['the dining side (walks to the spot first)', 1.0, 0.75]]) {
  const spot = name.includes('walks') ? 1 : 0;
  if (spot) {
    // a real tap: path to the spot, then use it
    r = await S(`const b = g.world.homeBuilding(), P = g.player; const sp = b.model.spots.find((q) => q.kind === 'shower'); g.ui.closeAll(); P.mode = 'walk'; const [sx, sz] = b.toWorld(${lx}, ${lz}); P.teleport(sx, sz, 0); window.__step(0.3, 0.05); const [tx, tz] = b.toWorld(sp.x, sp.z); let arrived = false; const okp = P.walkTo(tx, tz, () => { arrived = true; }); for (let i = 0; i < 300 && !arrived; i++) window.__step(0.05, 0.05);
      g.act.useSpot(b, sp); const started = !!g.act.timedJob; let wash = 0, maxX = 0; for (let i = 0; i < 400 && g.act.timedJob; i++) { window.__step(0.05, 0.05); if (P.person.pose === 'wash') wash++; maxX = Math.max(maxX, P.x - b.cx); } window.__step(0.6, 0.05);
      return { okp, arrived, started, wash, maxX, free: g.world.grid.circleFree(P.x, P.z, 0.2), mode: P.mode, inv: window.__check() };`);
    ok(`from ${name}: she walks to the shower, steps in, washes and steps out`, r.okp && r.arrived && r.started && r.wash > 30 && r.maxX > 2.9 && r.free && r.mode === 'walk' && r.inv.length === 0, { ...r, inv: undefined });
  } else {
    r = await run(lx, lz);
    ok(`from ${name}: she steps in, washes, and steps out`, r.started && r.washN > 30 && r.inStall > 40 && r.bad === 0 && r.moved < 0.2 && r.free && r.mode === 'walk' && r.inv.length === 0, { ...r, inv: undefined });
  }
}

// cancelling halfway (tap the progress bar) while she is in the stall: she is put on free ground in the bathroom, not inside the stall
r = await S(`const b = g.world.homeBuilding(), P = g.player, G2 = g.world.grid; const sp = b.model.spots.find((q) => q.kind === 'shower'); const fx = b.model.fx.shower; g.ui.closeAll(); P.mode = 'walk'; const [sx, sz] = b.toWorld(2.25, -1.25); P.teleport(sx, sz, 0); window.__step(0.3, 0.05); g.act.useSpot(b, sp);
  for (let i = 0; i < 400 && P.person.pose !== 'wash'; i++) window.__step(0.05, 0.05); const inside = P.x - b.cx; window.__step(0.5, 0.05); g.act.cancelTimed(); window.__step(0.5, 0.05); const [x, z] = [P.x - b.cx, P.z - b.cz];
  return { inside, x, z, free: G2.circleFree(P.x, P.z, 0.2), spray: fx.visible, mode: P.mode, snapped: P.snapped, busy: g.act.busy(), inv: window.__check() };`);
ok('cancelling while she is in the stall: she is stood on free floor beside it, the water stops', r.inside > 2.9 && r.x < 2.6 && r.free && !r.spray && r.mode === 'walk' && !r.snapped && !r.busy && r.inv.length === 0, r);

// the baby bath is unchanged (a parent carries the baby; the baby does not walk into the stall alone)
r = await S(`g.life.setAge(1); g.player.refreshLook(); g.player.mode = 'walk'; const b = g.world.homeBuilding(); const sp = b.model.spots.find((q) => q.kind === 'shower'); g.act.timedJob = null; g.act.useSpot(b, sp); const job = g.act.timedJob; return { care: !!g.act.care, follow: !!(job && job.o.follow), why: g.act.reason('shower') };`);
ok('a baby is bathed by a parent (care flow), it does not walk into the shower by itself', r.care && !r.follow, r);
await S(`g.life.setAge(30); g.player.refreshLook(); g.act.care = null; g.act.timedJob = null; g.player.mode = 'walk'; g.player.frozen = false;`);

// ---- screenshots: walk-in, under the water, from two camera angles
const tiles = [];
const clip = { x: 200, y: 60, width: 500, height: 400 };
const shoot = () => t.page.screenshot({ encoding: 'base64', clip });
for (const [yawAdd, zoom] of [[0, 10.5], [-0.9, 10.5], [0.5, 15]]) {
  await S(`const b = g.world.homeBuilding(), P = g.player; g.ui.closeAll(); g.ui.show(false); P.mode = 'walk'; g.act.timedJob = null; const [sx, sz] = b.toWorld(2.25, -1.25); P.teleport(sx, sz, 0); const [cx, cz] = b.toWorld(2.9, -1.2); g.cam.setRange(3, 46); g.cam.setZoom(${zoom}); g.cam.snap(cx, 0.5, cz); g.cam.goalYaw += ${yawAdd}; window.__step(0.5, 0.05); g.act.useSpot(g.world.homeBuilding(), b.model.spots.find((q) => q.kind === 'shower'));`);
  for (const [label, secs] of [['stepping in', 0.95], ['under the water', 1.0], ['stepping out', 1.6]]) {
    await S(`window.__step(${secs}, 0.05);`); await sleep(260);
    tiles.push({ label: label + (yawAdd ? ' · from the other side' : ''), b64: await shoot() });
  }
  await S(`g.act.cancelTimed(); g.cam.goalYaw -= ${yawAdd}; window.__step(0.5, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 3 * 440, height: 3 * 360 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(3,440px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:440px;height:360px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:440px;height:360px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + `</body>`);
await sleep(400);
const file = path.join(OUT, 'shower.png'); await p.screenshot({ path: file });
console.log('wrote', file);
process.exitCode = await t.done();
