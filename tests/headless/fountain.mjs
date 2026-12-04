// QA: the fountain's water FALLS (report: "water is glitching, make it like its falling"): the pool surface no longer z-fights with the basin, a jet rises and falls,
// the upper bowl spills over its lip, drops fall into the pool, ripples spread, nothing floats off, and it is cheap.  Contact sheet: shots/gallery/fountain.png
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { ok, S } = t;
await t.newLife('Fountain', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.clock.setDate(2025, 4, 20); g.clock.setTime(12); g.ui.closeAll(); g.ui.closeDialog();`);

const find = `const b = g.world.firstOfType('park'); let f = null; b.model.layers.deco.traverse((o) => { if (o.userData && o.userData.anim && !f) f = o; }); const drops = f.children.find((c) => c.isInstancedMesh); const veil = f.children.find((c) => c.isMesh && c.geometry.type === 'CylinderGeometry' && c.material.map); const rings = f.children.filter((c) => c.isMesh && c.geometry.type === 'RingGeometry');`;
let r = await S(`${find} const read = () => { const a = drops.instanceMatrix.array; const out = []; for (let i = 0; i < drops.count; i++) out.push([a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14], a[i * 16 + 5]]); return out; };
  const p0 = read(), off0 = veil.material.map.offset.y, op0 = rings.map((q) => q.material.opacity); for (let w = 0; w < 40 && veil.material.map.offset.y === off0; w++) await new Promise((rs) => setTimeout(rs, 100)); await new Promise((rs) => setTimeout(rs, 300)); const p1 = read(), off1 = veil.material.map.offset.y, op1 = rings.map((q) => q.material.opacity);
  let moved = 0, minY = 9, maxY = -9, maxR = 0; for (let k = 0; k < 60; k++) { f.userData.anim(0.07, 0, 0); for (const q of read()) { minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); maxR = Math.max(maxR, Math.hypot(q[0], q[2])); } }
  for (let i = 0; i < p0.length; i++) if (Math.hypot(p1[i][0] - p0[i][0], p1[i][1] - p0[i][1], p1[i][2] - p0[i][2]) > 0.02) moved++;
  return { n: drops.count, moved, off0, off1, op0, op1, minY, maxY, maxR, veilH: veil.geometry.parameters.height, rings: rings.length, drawCalls: f.children.length };`);
console.log('  ', JSON.stringify(r));
ok('the fountain has 76 water drops (16 in the jet + 60 in the spill), a streaming veil and 5 ripple rings', r.n === 76 && r.rings === 5 && !!r.veilH, r);
ok('the building really calls the fountain' + 's animation every frame: after 0.45 s of real time most drops have moved, the veil texture scrolls and the ripples breathe', r.moved >= 60 && r.off1 !== r.off0 && r.op1.some((v, i) => Math.abs(v - r.op0[i]) > 0.02), r);
ok('everything stays where water should be: drops between the pool (0.3) and the top of the jet (< 1.7), never wider than the pool (r <= 0.6)', r.minY > 0.25 && r.maxY < 1.7 && r.maxR < 0.62, { minY: r.minY, maxY: r.maxY, maxR: r.maxR });
ok('the whole fountain is a handful of draw calls (basin, water, drops, veil, 5 rings = 9 children)', r.drawCalls <= 10, r.drawCalls);

// ---- screenshots: the fountain close up from the angle in the report, at four moments, from two sides
const tiles = [];
const clip = { x: 200, y: 60, width: 500, height: 400 };
for (const yawAdd of [0, 1.6]) {
  await S(`${find} g.ui.closeAll(); g.ui.show(false); const [x, z] = b.toWorld(0, 0); g.player.teleport(...b.toWorld(0, 2.4), 0); g.player.mode = 'bus'; g.cam.setRange(3, 46); g.cam.setZoom(6.5); g.cam.snap(x, 0.8, z); g.cam.goalYaw += ${yawAdd}; window.__step(1.2, 0.05);`);
  for (const [label, secs] of [['t', 0], ['+0.15 s', 0.15], ['+0.3 s', 0.15], ['+0.5 s', 0.2]]) {
    if (secs) await S(`window.__step(${secs}, 0.05);`);
    await sleep(250);
    tiles.push({ label: label + (yawAdd ? ' · other side' : ''), b64: await t.page.screenshot({ encoding: 'base64', clip }) });
  }
  await S(`g.player.mode = 'walk'; g.cam.goalYaw -= ${yawAdd}; window.__step(1, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 4 * 375, height: 2 * 300 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(4,375px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:375px;height:300px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:375px;height:300px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + `</body>`);
await sleep(400);
const file = path.join(OUT, 'fountain.png'); await p.screenshot({ path: file });
console.log('wrote', file);
process.exitCode = await t.done();
