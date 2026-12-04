// Visual check of the bicycle: rider on the saddle, feet on the pedals, hands on the grips - standing still and riding, several camera angles and ages.
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Bike', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.clock.paused = true; g.clock.setDate(2025, 3, 20); g.clock.setTime(12); g.weather.force('sunny'); g.quests.roll(false); g.ui.closeAll(); g.ui.show(false);`);
const spot = await S(`const w = g.world; let best = null; for (let i = 0; i < 800; i++) { const p = w.grid.randomFree(w.rnd, 60, 0); if (p && w.grid.circleFree(p[0], p[1], 3.0) && !w.grid.ownerOf(p[0], p[1])) { best = p; break; } } return best;`);
const tiles = [];
const snap = () => t.page.screenshot({ encoding: 'base64', clip: { x: 290, y: 110, width: 320, height: 320 } });
for (const [form, age] of [['adult', 30], ['teen', 16], ['elder', 70]]) {
  await S(`g.life.setAge(${age}); g.player.refreshLook(); g.player.mode = 'walk'; g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.setRange(3, 46); g.cam.setZoom(6); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); g.player.setRide('bike'); g.ui.show(false); window.__step(0.8, 0.05); window.__yaw0 = g.cam.goalYaw;`);
  for (const [lab, yaw] of [['front', 0], ['side', 1.57], ['back', 3.14], ['3/4', 2.4]]) {
    await S(`g.cam.goalYaw = window.__yaw0 + ${yaw}; window.__step(1.6, 0.05);`); await sleep(150);
    tiles.push({ label: form + ' · ' + lab + ' · still', b64: await snap() });
  }
  await S(`g.cam.goalYaw = window.__yaw0 + 2.4; g.input.move.y = 1; g.input.move.x = 0; window.__step(0.7, 0.05);`); await sleep(150);
  tiles.push({ label: form + ' · riding A', b64: await snap() });
  await S(`window.__step(0.13, 0.05);`); await sleep(100);
  tiles.push({ label: form + ' · riding B', b64: await snap() });
  await S(`g.input.move.y = 0; g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); g.player.setRide(null); window.__step(0.5, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 6 * 230, height: Math.ceil(tiles.length / 6) * 230 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(6,230px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:230px;height:230px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:230px;height:230px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + '</body>');
await sleep(400);
const file = path.join(OUT, process.env.OUTNAME || 'bike.png'); await p.screenshot({ path: file });
console.log('wrote', file);
await t.browser.close();
