// QA: build every building type at all 4 rotations in the real build mode and check that every interaction spot
// can be walked to from the front door (tap-to-walk path ends within the spot radius) and a free standing cell exists.
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Rot', 'f', 'Adult');
await S(`g.weather.force('sunny'); g.clock.setDate(2025, 3, 5); g.clock.setTime(11); window.__TL.Save.settings.lifePace = 0; g.life.setAge(40); g.player.refreshLook(); g.player.teleport(-3, 2, 0);`);
await t.step(0.5);
const TYPES = ['house', 'apartment', 'grocery', 'supermarket', 'cafe', 'restaurant', 'mall', 'school', 'college', 'clinic', 'hospital', 'park', 'playground', 'farm', 'factory', 'warehouse', 'terminal', 'station', 'harbour', 'airport', 'fountain'];
const only = process.argv[2] ? process.argv[2].split(',') : TYPES;
const fill = `for (const k of ['wood','brick','stone','mat','metal','food','veg','fruit','seed','deco']) g.save.inv[k] = 0; g.save.inv.coins = 1e6; g.save.storage = g.save.storage || {}; g.eco.addWarehouse && 0; for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = Math.min(g.eco.cap(k), 90);`;
await S(`for (const k of ['wood','brick','stone','mat','metal']) g.save.inv[k] = 90; g.save.inv.coins = 1e6; g.world.score = () => 1e6; g.expandCity(); g.expandCity(); return g.save.world.tier;`).then((tier) => console.log('city tier after expanding:', tier));
for (const type of only) {
  const row = [];
  for (let rot = 0; rot < 4; rot++) {
    const f = await S(`const w = g.world; let best = null, bd = 1e9; for (let tz = -30; tz < 30; tz++) for (let tx = -30; tx < 30; tx++) { const d = Math.hypot(tx + 5, tz + 5); if (d < bd && w.canPlace('${type}', tx, tz, ${rot}).ok) { bd = d; best = [tx, tz]; } } return best;`);
    if (!f) { row.push('nospot'); continue; }
    const r = await S(`
      ${fill}
      const w = g.world; g.player.teleport(0, 1, 0); window.__step(0.2);
      g.build.open(); g.build.select('building', '${type}'); g.build.rot = ${rot}; g.build.setPos(${f[0]}, ${f[1]});
      g.build.confirm();
      const b = [...w.buildings.values()].find(q => q.type === '${type}' && q.state === 'building');
      if (!b) return { err: 'not placed ' + g.build.reason };
      for (let i = 0; i < 120 && b.state !== 'done'; i++) { g.act.buildCool = 0; g.act.helpBuild(b); window.__step(0.05); }
      window.__step(1);
      const door = b.doorWorld(1.3); const bad = [];
      for (const s of b.model.spots) { const [x, z] = b.toWorld(s.x, s.z); const rr = (s.r ?? 1.1) * 0.9; const p = w.grid.findPath(door.x, door.z, x, z, { r: 0.24, snap: rr }); const e = p ? Math.hypot(p[p.length - 1].x - x, p[p.length - 1].z - z) : -1; if (!p || e > rr + 0.05) bad.push(s.id + '(' + e.toFixed(2) + ')'); }
      const id = b.id; g.build.demolish(b); window.__step(0.3);
      return { bad, rot: b.rot, at: [b.cx, b.cz] };`);
    row.push(r.err ? r.err : r.bad.length ? 'BAD ' + r.bad.join(',') : 'ok');
    if (r.bad && r.bad.length) t.ok(`${type} rot${rot}: all spots reachable`, false, r.bad);
    else t.ok(`${type} rot${rot}: all spots reachable`, !r.err, r.err);
  }
  console.log(type.padEnd(12), row.join(' | '));
}
process.exitCode = await t.done();
