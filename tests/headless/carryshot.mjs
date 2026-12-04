// Screenshot of the baby being carried by a parent (mid "carry" stage).
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 520 });
await t.newLife('Baby', 'f', 'Newborn');
await t.S(`g.clock.setTime(11); g.weather.force('sunny'); g.clock.paused = true; g.ui.closeAll(); const w = g.world, hb = w.homeBuilding(); const sp = hb.model.spots.find((q) => q.kind === 'brush');
  for (const id of ['mum', 'dad']) { const n = w.npcs.byId.get(id); n.setHidden(true); n.insideId = hb.id; }
  const [px, pz] = hb.toWorld(-1.0, 1.6); g.player.teleport(px, pz, 0); window.__step(0.3, 0.05); g.act.useSpot(hb, sp);
  for (let i = 0; i < 400 && g.act.care && g.act.care.stage !== 'carry'; i++) window.__step(0.1, 0.05);
  window.__step(1.6, 0.05); g.cam.setRange(4, 46); g.cam.setZoom(6.5); window.__step(1.5, 0.05); g.ui.closeAll(); return g.act.care && g.act.care.stage;`);
await sleep(700);
console.log(await t.shotAs('carry'));
await t.browser.close();
