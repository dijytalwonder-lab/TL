// Interiors, construction site, bus ride, farm, real touch input (CDP touch events), render stats.
import { launch, boot, report, sleep } from './lib.mjs';

const t = await launch({ w: 1000, h: 460 });
await boot(t, { wait: 2500 });
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('PASS', n, x !== undefined ? JSON.stringify(x) : ''); } else { fail++; console.log('FAIL', n, x !== undefined ? JSON.stringify(x) : ''); } };
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
await S(`g.startPlay(true); g.life.setAge(27); g.player.refreshLook(); g.weather.force('sunny'); g.clock.setTime(11);`);
await sleep(500);

// ---- house interior (adult) ----
await S(`const b = g.world.homeBuilding(); const [x, z] = b.toWorld(-0.5, 1.2); g.player.teleport(x, z, 0); g.cam.snap(x, 0.5, z);`);
await sleep(2500);
await t.shot('v-house');
let r = await S('const P = g.player; return { inside: P.insideId, speed: g.cam.distMul };');
ok('inside the house', r.inside === 1, r);
// ---- grocery interior ----
await S(`const b = g.world.firstOfType('grocery'); const [x, z] = b.toWorld(-1, 0.5); g.player.teleport(x, z, 0); g.cam.snap(x, 0.5, z);`);
await sleep(2500);
await t.shot('v-grocery');
// ---- real touch input: drag the joystick, then tap a tree ----
await S(`g.player.teleport(-9, 1.0, 0); g.cam.snap(-9, 0.5, 1.0); g.cam.goalYaw = Math.PI * 0.25; g.cam.yaw = g.cam.goalYaw;`);
await sleep(800);
const p0 = await S('return [g.player.x, g.player.z];');
const cdp = await t.page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
await touch('touchStart', [[120, 350]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[120 + i * 8, 350 + i * 4]]); await sleep(90); }
await sleep(5000);
await touch('touchEnd', []);
const p1 = await S('return [g.player.x, g.player.z];');
ok('touch joystick moves the player', Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 1.0, { p0, p1 });
await t.shot('v-joystick');
// a tap = touch start and end sent back to back: with software rendering a frame takes 300+ ms and CDP acknowledges each touch event per frame, so a start / sleep / end sequence is a long press, not a tap
const tap = (x, y) => Promise.all([touch('touchStart', [[x, y]]), touch('touchEnd', [])]);
// tap an interactable (tree node): walks there and chops
r = await S(`const n = g.world.nodes.list.find(q => q.kind === 'tree' && q.state === 'ready'); const f = g.world.grid.nearestFree(n.x + 3, n.z + 3, 3, 0.3) || [n.x + 3, n.z + 3]; g.player.teleport(f[0], f[1], 0); g.cam.snap(n.x, 0.5, n.z); await new Promise(r => setTimeout(r, 900)); const s = g.cam.project(n.x, 0.7, n.z, {}); return { sx: s.x, sy: s.y, w0: g.save.inv.wood };`);
await tap(r.sx, r.sy);
for (let i = 0; i < 3; i++) { await sleep(2600); const s2 = await S(`const n = g.world.nodes.list.find(q => q.state === 'cool' && q.kind === 'tree'); return !!n;`); if (s2) break; const pr = await S(`const n = g.world.nodes.list.filter(q => q.kind === 'tree' && q.state === 'ready').sort((a, b) => Math.hypot(a.x - g.player.x, a.z - g.player.z) - Math.hypot(b.x - g.player.x, b.z - g.player.z))[0]; const s = g.cam.project(n.x, 0.7, n.z, {}); return [s.x, s.y];`); await tap(pr[0], pr[1]); }
await sleep(3000);
r = await S(`return { tree: g.world.nodes.list.some(q => q.kind === 'tree' && q.state === 'cool'), wood: g.save.inv.wood };`);
ok('tapping a tree walks over and chops it', r.tree && r.wood >= 1, r);
// pinch zoom with two touches
const z0 = await S('return g.cam.goalDist;');
await touch('touchStart', [[400, 200], [600, 200]]);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[400 - i * 15, 200], [600 + i * 15, 200]]); await sleep(60); }
await touch('touchEnd', []);
const z1 = await S('return g.cam.goalDist;');
ok('pinch gesture zooms the camera in', z1 < z0 - 1, { z0, z1 });

// ---- construction site ----
r = await S(`g.save.inv.coins = 2000; g.save.inv.wood = 40; g.save.inv.brick = 40; g.clock.setTime(11); g.build.open(); const w = g.world; let s = null; for (let tz = 12; tz < 18 && !s; tz++) for (let tx = -17; tx < 4 && !s; tx++) if (w.canPlace('cafe', tx, tz, 0).ok) s = [tx, tz]; g.build.select('building', 'cafe'); g.build.setPos(s[0], s[1]); g.build.confirm(); g.build.close(); const b = [...w.buildings.values()].find(q => q.state === 'building'); g.player.teleport(b.cx, b.cz + 4.5, 0); g.cam.snap(b.cx, 0.5, b.cz); b.setProgress(0.6); return { id: b.id };`);
await sleep(2600);
await t.shot('v-construction');
// ---- farm plot ----
r = await S(`const f = g.world.firstOfType('farm'); const st = f.plotState[0]; const pl = f.model.plots[0]; const [x, z] = f.toWorld(pl.x, pl.z); g.save.inv.seed = 5; g.act.plant(f, st, 'carrot', x, z); await new Promise(r => setTimeout(r, 2500)); st.t = 40; g.act.refreshPlot(f, st, x, z); g.player.teleport(x, z + 2.5, 0); g.cam.snap(x, 0.5, z); return { crop: st.crop, seeds: g.save.inv.seed };`);
ok('planting a seed works', r.crop === 'carrot' && r.seeds === 4, r);
await sleep(1500);
await t.shot('v-farm');
// ---- bus ride screenshot ----
r = await S(`const bus = g.world.bus; const st = bus.stops[0]; g.player.teleport(st.x, st.z, 0); bus.bus.s = st.s - 3; bus.bus.state = 'drive'; for (let i = 0; i < 330 && !(bus.bus.state === 'dwell'); i++) await new Promise(r => setTimeout(r, 120)); g.act.busStop(st); await new Promise(r => setTimeout(r, 3500)); return { rider: bus.rider };`);
await t.shot('v-bus');
ok('riding the bus', r.rider === true, r);
// ---- render stats ----
r = await S(`const R = g.renderer; R.info.autoReset = false; R.info.reset(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const i = R.info.render; const out = { calls: i.calls, tris: i.triangles, geos: R.info.memory.geometries, tex: R.info.memory.textures, progs: R.info.programs.length }; R.info.autoReset = true; return out;`);
console.log('RENDER', JSON.stringify(r));
console.log('RESULT', pass, 'passed', fail, 'failed');
report(t);
await t.browser.close();
