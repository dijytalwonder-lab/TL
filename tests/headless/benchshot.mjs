// Screenshots of the player sitting on each park bench (and the benches alone), from two camera angles.
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Ben', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(%AGE%); g.player.refreshLook(); g.clock.paused = false; g.clock.setSpeed(1); g.clock.setDate(2025, 3, 20); g.clock.setTime(12); g.weather.force('sunny'); g.quests.roll(false); g.ui.closeAll(); g.ui.closeDialog();`.replace('%AGE%', process.env.AGE || '30'));
const tiles = [];
const snap = () => t.page.screenshot({ encoding: 'base64', clip: { x: 250, y: 100, width: 400, height: 340 } });
const info = await S(`const b = g.world.firstOfType('park'); return { cx: b.cx, cz: b.cz, rot: b.rot, spots: b.model.spots.filter((s) => s.kind === 'bench').map((s) => s.id), props: b.model.props.filter((p) => p.kind === 'bench').map((p) => [p.x, p.z, p.ry]) };`);
console.log(JSON.stringify(info));
for (const id of info.spots) for (const yawAdd of [0, 2.2]) {
  await S(`const b = g.world.firstOfType('park'), s = b.model.spots.find((q) => q.id === '${id}'); g.ui.closeAll(); g.ui.show(false); g.player.mode = 'walk'; g.act.release && g.act.release(); const [x, z] = b.toWorld(s.x, s.z); g.player.teleport(x, z + 0.4, 0);
    g.cam.setRange(3, 46); g.cam.setZoom(6); g.cam.snap(x, 0.5, z); window.__step(0.4, 0.05); g.act.useSpot(b, s); window.__step(0.3, 0.05); g.cam.goalYaw += ${yawAdd}; window.__step(1.4, 0.05);`);
  await sleep(250);
  tiles.push({ label: id + ' · yaw+' + yawAdd, b64: await snap() });
  await S(`g.act.cancelTimed(); g.cam.goalYaw -= ${yawAdd}; window.__step(1, 0.05);`);
}
const p = await t.browser.newPage();
await p.setViewport({ width: 2 * 400, height: Math.ceil(tiles.length / 2) * 340 });
await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(2,400px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:400px;height:340px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:400px;height:340px"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + '</body>');
await sleep(400);
const file = path.join(OUT, process.env.OUTNAME || 'bench.png'); await p.screenshot({ path: file });
console.log('wrote', file);
await t.browser.close();
