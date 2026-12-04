// Visual gallery: every character form x pose, every building type (+ upgrade levels and enterable interiors) -> contact-sheet PNGs to look at.
// usage: node tests/headless/gallery.mjs [chars|buildings|all]
import { session, sleep } from './e2elib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const WHAT = process.argv[2] || 'all';
const OUT = path.resolve('tests/headless/shots/gallery'); fs.mkdirSync(OUT, { recursive: true });
const t = await session({ w: 900, h: 520 });
const { S } = t;
await t.newLife('Gal', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.clock.paused = true; g.clock.setDate(2025, 3, 20); g.clock.setTime(12); g.weather.force('sunny'); g.quests.roll(false); g.ui.closeAll(); g.ui.show(false);`);
await t.step(2, 0.1);

async function sheet(name, tiles, cols, tw, th) {
  const p = await t.browser.newPage();
  await p.setViewport({ width: cols * tw, height: Math.ceil(tiles.length / cols) * th });
  await p.setContent(`<body style="margin:0;background:#1d1f24;display:grid;grid-template-columns:repeat(${cols},${tw}px);font:12px sans-serif">` + tiles.map((x) => `<div style="position:relative;width:${tw}px;height:${th}px;overflow:hidden"><img src="data:image/png;base64,${x.b64}" style="width:${tw}px;height:${th}px;object-fit:cover"><span style="position:absolute;left:4px;top:3px;color:#fff;background:#0009;padding:1px 5px;border-radius:4px">${x.label}</span></div>`).join('') + '</body>');
  await sleep(400);
  const file = path.join(OUT, name + '.png'); await p.screenshot({ path: file }); await p.close();
  console.log('wrote', file);
}
const snap = async (clip) => t.page.screenshot({ encoding: 'base64', clip });
// remove popups / toasts / celebration cards so only the scene is in the picture
const clean = async () => { await S(`g.ui.closeAll(); g.ui.closeDialog(); document.querySelectorAll('.toast, .celebrate, #toasts > *').forEach((e) => e.remove()); document.querySelectorAll('.cele, .fl').forEach((e) => e.remove()); g.ui.show(false);`); };

if (WHAT === 'chars' || WHAT === 'all') {
  // an open, flat spot on the lawn
  const spot = await S(`const w = g.world; let best = null; for (let i = 0; i < 600; i++) { const p = w.grid.randomFree(w.rnd, 60, 0); if (p && w.grid.circleFree(p[0], p[1], 3.0) && !w.grid.isRoad(p[0], p[1]) && !w.grid.ownerOf(p[0], p[1])) { best = p; break; } } return best;`);
  const FORMS = [['baby', 1], ['toddler', 4], ['child', 9], ['teen', 16], ['adult', 30], ['elder', 70]];
  const POSES = ['idle', 'walk', 'crawl', 'sit', 'sleep', 'work', 'eat', 'wave', 'cheer', 'talk', 'umbrella', 'ride'];
  for (const [form, age] of FORMS) {
    await S(`g.life.setAge(${age}); g.player.refreshLook(); g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.setRange(3, 46); g.cam.setZoom(5.4); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); g.cam.goalYaw = g.cam.goalYaw; g.player.setRide(null); g.player.mode = 'walk'; g.ui.show(false); window.__step(1, 0.05);`);
    const tiles = [];
    for (const pose of POSES) {
      if (pose === 'walk') { await S(`g.player.mode = 'walk'; g.input.move.x = 0; g.input.move.y = 1; window.__step(0.7, 0.05);`); }
      else if (pose === 'ride') { await S(`g.input.move.y = 0; g.player.mode = 'walk'; g.player.setRide('bike'); window.__step(0.4, 0.05);`); }
      else { await S(`g.input.move.y = 0; g.player.setRide(null); g.player.mode = 'busy'; g.player.stop(); ${pose === 'umbrella' ? "g.player.person.setUmbrella(true);" : "g.player.person.setUmbrella(false);"} g.player.person.setPose('${pose === 'umbrella' ? 'idle' : pose}'); g.player.snapped = false; window.__step(0.6, 0.05);`); }
      await sleep(250);
      tiles.push({ label: form + ' · ' + pose, b64: await snap({ x: 300, y: 130, width: 300, height: 300 }) });
      if (pose === 'walk' || pose === 'ride') await S(`g.input.move.y = 0; g.player.setRide(null); g.player.mode = 'walk'; g.player.teleport(${spot[0]}, ${spot[1]}, 0); g.cam.snap(${spot[0]}, 0.5, ${spot[1]}); window.__step(0.3, 0.05);`);
    }
    await S(`g.player.person.setUmbrella(false); g.player.mode = 'walk';`);
    await sheet('chars_' + form, tiles, 6, 220, 220);
  }
  await S(`g.life.setAge(30); g.player.refreshLook(); g.player.mode = 'walk'; g.cam.setRange(11, 46); g.cam.setZoom(23);`);
}

if (WHAT === 'buildings' || WHAT === 'all') {
  await S(`g.clock.paused = false; g.clock.setSpeed(1); g.life.setAge(40); g.player.refreshLook(); g.world.score = () => 1e6; for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 90; g.save.inv.coins = 1e6; g.expandCity(); g.expandCity(); g.save.inv.coins = 1e6; g.ui.show(false); g.player.mode = 'walk';`);
  const TYPES = ['house', 'apartment', 'grocery', 'supermarket', 'cafe', 'restaurant', 'mall', 'school', 'college', 'clinic', 'hospital', 'park', 'playground', 'farm', 'factory', 'warehouse', 'terminal', 'station', 'harbour', 'airport', 'fountain'];
  await S(`g.updateOcclusion = function () { for (const q of this.world.buildings.values()) q.occ = false; };`);   // no see-through cutaway for the exterior shots
  const tiles = [], extra = [];
  for (const type of TYPES) {
    const info = await S(`const w = g.world; let best = null, bd = 1e9; for (let rot = 0; rot < 2; rot++) for (let tz = -30; tz < 30; tz++) for (let tx = -30; tx < 30; tx++) { const d = Math.hypot(tx + 2, tz + 8) + rot * 0.5; if (d < bd && w.canPlace('${type}', tx, tz, rot).ok) { bd = d; best = [tx, tz, rot]; } }
      if (!best) return null; const b = w.addBuilding('${type}', best[0], best[1], best[2], { state: 'done', progress: 1 }); window.__step(1, 0.1);
      if (b.def.enter) { const dw = b.doorWorld(2.0); g.player.teleport(dw.x, dw.z, 0); } else g.player.teleport(b.cx, b.cz, 0); const big = Math.max(b.fw, b.fd); g.cam.setRange(8, 80); g.cam.setZoom(big * 1.7 + 8); g.cam.snap(b.cx, 0.6, b.cz + 0.3); g.player.visible = false; g.player.root.visible = false; window.__step(6, 0.05);
      return { id: b.id, enter: b.def.enter, big };`);
    if (!info) { console.log('no spot for', type); continue; }
    await clean(); await sleep(350);
    tiles.push({ label: type + ' L1', b64: await snap({ x: 0, y: 0, width: 900, height: 520 }) });
    if (!['park', 'playground', 'farm', 'fountain'].includes(type)) {
      await S(`const b = g.world.buildings.get(${info.id}); g.save.inv.coins = 1e6; for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 90; g.build.upgrade(b); window.__step(6, 0.05); g.build.upgrade(b); window.__step(6, 0.05); g.cam.snap(b.cx, 0.6, b.cz + 0.3); window.__step(1, 0.05);`);
      await clean(); await sleep(350);
      extra.push({ label: type + ' L3', b64: await snap({ x: 0, y: 0, width: 900, height: 520 }) });
    }
    if (info.enter) {
      await S(`const b = g.world.buildings.get(${info.id}); const [x, z] = b.toWorld(0, 0.8); g.player.root.visible = true; g.player.visible = true; g.player.teleport(x, z, 0); g.cam.setZoom(${info.big} * 1.3 + 5); g.cam.snap(b.cx, 0.6, b.cz + 0.3); window.__step(4, 0.05);`);
      await clean(); await sleep(400);
      extra.push({ label: type + ' interior', b64: await snap({ x: 0, y: 0, width: 900, height: 520 }) });
      await S(`g.player.root.visible = false; g.player.visible = false;`);
    }
    await S(`const b = g.world.buildings.get(${info.id}); g.build.demolish(b); window.__step(0.5, 0.05); g.player.teleport(0, 1, 0);`);
  }
  for (let i = 0; i * 9 < tiles.length; i++) await sheet('buildings_L1_' + (i + 1), tiles.slice(i * 9, i * 9 + 9), 3, 420, 245);
  for (let i = 0; i * 9 < extra.length; i++) await sheet('buildings_upgrades_interiors_' + (i + 1), extra.slice(i * 9, i * 9 + 9), 3, 420, 245);
}
await t.browser.close();
console.log('done');
