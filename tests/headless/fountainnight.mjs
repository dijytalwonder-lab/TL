// Screenshots of the fountain at noon, dusk, night and in the rain: shots/gallery/fountain_night.png
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Night', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.clock.paused = true; g.clock.setDate(2025, 4, 20); g.ui.closeAll(); g.ui.closeDialog();`);
const tiles = [];
const clip = { x: 200, y: 60, width: 500, height: 400 };
for (const [label, hour, wx] of [['noon', 12, 'sunny'], ['dusk 18:30', 18.5, 'sunny'], ['night 22:00', 22, 'sunny'], ['rain 16:00', 16, 'rain']]) {
  await S(`g.weather.force('${wx}'); g.clock.setTime(${hour}); const b = g.world.firstOfType('park'); g.ui.closeAll(); g.ui.show(false); const [x, z] = b.toWorld(0, 0); g.player.teleport(...b.toWorld(0, 2.4), 0); g.player.mode = 'bus'; g.cam.setRange(3, 46); g.cam.setZoom(6.5); g.cam.snap(x, 0.8, z); window.__step(3, 0.05);`);
  await sleep(1200);
  const info = await S(`let f = null; g.world.firstOfType('park').model.layers.deco.traverse((o) => { if (o.userData && o.userData.anim && !f) f = o; }); const veil = f.children.find((c) => c.isMesh && c.material.map); const drops = f.children.find((c) => c.isInstancedMesh); return { night: +g.sky.night.toFixed(2), veil: +veil.material.color.r.toFixed(2), drops: +drops.material.color.r.toFixed(2) };`);
  console.log(label, JSON.stringify(info));
  tiles.push({ label: label + ' · night=' + info.night + ' water=' + info.veil, b64: await t.page.screenshot({ encoding: 'base64', clip }) });
}
await S(`g.player.mode = 'walk'; g.weather.force('sunny'); g.clock.setTime(12);`);
const p = await t.browser.newPage();
await p.setViewport({ width: 2 * 500, height: 2 * 400 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(2,500px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:500px;height:400px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:500px;height:400px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + `</body>`);
await sleep(400);
const file = path.join(OUT, 'fountain_night.png'); await p.screenshot({ path: file });
console.log('wrote', file);
process.exitCode = await t.done();
