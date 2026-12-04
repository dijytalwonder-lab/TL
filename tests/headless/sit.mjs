// Seated characters of every age must rest ON the sofa / chair (not sink into it). Screenshots per age.
import { launch, boot, sleep } from './lib.mjs';
const t = await launch({ w: 700, h: 400 });
await boot(t, { wait: 2500 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
await S(`g.startPlay(true); g.weather.force('sunny'); g.clock.setDate(2025, 2, 5); g.clock.setTime(12); await new Promise(r => setTimeout(r, 4000)); g.world.buildings.forEach(b => b.claims && b.claims.clear());`);
const ages = [3, 4, 6, 9, 14, 25, 70];
for (const spotId of ['sofa', 'table']) {
  for (const age of ages) {
    const r = await S(`
      g.act.cancelTimed(); g.save.inv.food = 5; g.save.inv.meal = 5; g.life.setAge(${age}); g.player.refreshLook(); g.world.npcs.list.forEach(n => n.setHidden(true));
      const b = g.world.homeBuilding(); const s = b.model.spots.find(q => q.id === '${spotId}');
      const [px, pz] = b.toWorld(-1.5, 1.2); g.player.teleport(px, pz, 0);
      g.act.useSpot(b, s);
      if ('${spotId}' === 'table') { await new Promise(r => setTimeout(r, 300)); document.querySelector('.panel .tile') && document.querySelector('.panel .tile').click(); }
      await new Promise(r => setTimeout(r, 900));
      const P = g.player, pp = P.person;
      const seat = b.seatsOf(s)[0], seatTop = (seat.h ?? 0.43) + 0.18;
      const hipsWorld = P.y + pp.baseY * 0.62 * pp.form.scale;
      g.cam.snap(P.x, 0.4, P.z); g.cam.setZoom(11); g.cam.goalDist = 11; g.cam.dist = 11;
      return { age: ${age}, form: g.life.form, busy: g.act.busy(), rootY: +P.y.toFixed(2), hipsWorld: +hipsWorld.toFixed(2), seatTop: +seatTop.toFixed(2), pose: pp.pose };`);
    const err = Math.abs(r.hipsWorld - r.seatTop);
    console.log(spotId.padEnd(6), JSON.stringify(r), err < 0.03 ? 'OK sits on seat' : 'MISPLACED by ' + err.toFixed(2));
    if (age === 4 || age === 25) await t.shot('sit-' + spotId + '-age' + age);
    await S('g.act.cancelTimed(); g.ui.closeAll();');
  }
}
await t.browser.close();
