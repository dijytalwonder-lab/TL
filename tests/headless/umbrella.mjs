// Visual check of the umbrella: every age form standing and walking in the rain, plus the NPCs, as one contact sheet.
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Umb', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.save.owned.umbrella = true; g.clock.paused = true; g.clock.setDate(2025, 8, 12); g.clock.setTime(14); g.quests.roll(false); g.ui.closeAll(); g.ui.show(false); g.weather.force('lightRain'); window.__step(8, 0.1);`);
const spot = await S(`const w = g.world; let best = null; for (let i = 0; i < 600; i++) { const p = w.grid.randomFree(w.rnd, 60, 0); if (p && w.grid.circleFree(p[0], p[1], 3.0) && !w.grid.isRoad(p[0], p[1]) && !w.grid.ownerOf(p[0], p[1])) { best = p; break; } } return best;`);
const tiles = [];
const snap = () => t.page.screenshot({ encoding: 'base64', clip: { x: 290, y: 110, width: 320, height: 320 } });
for (const [form, age] of [['child', 9], ['teen', 16], ['adult', 30], ['elder', 70], ['toddler', 4]]) {
  await S(`g.life.setAge(${age}); g.player.refreshLook(); g.player.mode = 'walk'; g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.setRange(3, 46); g.cam.setZoom(5.6); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); g.ui.show(false); window.__step(1, 0.05);`);
  tiles.push({ label: form + ' · standing', b64: await snap() });
  await S(`g.input.move.x = 0; g.input.move.y = 1; window.__step(0.8, 0.05);`); await sleep(200);
  tiles.push({ label: form + ' · walking', b64: await snap() });
  await S(`g.input.move.y = 0; g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); window.__step(0.4, 0.05); g.cam.goalYaw += 1.5; window.__step(1.2, 0.05);`); await sleep(200);
  tiles.push({ label: form + ' · other side', b64: await snap() });
  await S(`g.cam.goalYaw -= 1.5; window.__step(1.2, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 6 * 220, height: Math.ceil(tiles.length / 6) * 220 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(6,220px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:220px;height:220px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:220px;height:220px;object-fit:cover"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + '</body>');
await sleep(400);
const file = path.join(OUT, 'umbrella.png'); await p.screenshot({ path: file });
console.log('wrote', file);
await t.browser.close();
