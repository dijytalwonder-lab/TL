// Seated on a park bench, camera swept around in 45-degree steps (and two zoom levels): look for clipping / floating / sunk bodies.
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Ben', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(${process.env.AGE || 8}); g.player.refreshLook(); g.clock.paused = true; g.clock.setDate(2025, 3, 20); g.clock.setTime(12); g.weather.force('sunny'); g.quests.roll(false); g.ui.closeAll(); g.ui.closeDialog(); g.ui.show(false);`);
const tiles = [];
const snap = () => t.page.screenshot({ encoding: 'base64', clip: { x: 250, y: 100, width: 400, height: 340 } });
await S(`const b = g.world.firstOfType('park'), s = b.model.spots.find((q) => q.id === 'bench0'); const [x, z] = b.toWorld(s.x, s.z); g.player.teleport(x, z + 0.4, 0); g.cam.setRange(3, 46); g.cam.setZoom(7); g.cam.snap(x, 0.5, z); window.__step(0.4, 0.05); g.act.useSpot(b, s); window.__step(0.5, 0.05); window.__yaw0 = g.cam.goalYaw;`);
for (let k = 0; k < 8; k++) {
  await S(`g.cam.goalYaw = window.__yaw0 + ${k} * Math.PI / 4; window.__step(1.6, 0.05);`);
  await sleep(200);
  tiles.push({ label: 'yaw ' + k * 45 + '°', b64: await snap() });
}
const p = await t.browser.newPage();
await p.setViewport({ width: 4 * 300, height: 2 * 255 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(4,300px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:300px;height:255px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:300px;height:255px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + '</body>');
await sleep(400);
const file = path.join(OUT, 'bench_sweep_' + (process.env.AGE || 8) + '.png'); await p.screenshot({ path: file });
console.log('wrote', file);
await t.browser.close();
