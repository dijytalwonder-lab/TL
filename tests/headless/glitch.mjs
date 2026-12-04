// Reproduce / verify: two family NPCs must never share a seat, and seated people must rest ON the chair.
import { launch, boot, sleep } from './lib.mjs';
const t = await launch({ w: 900, h: 450 });
await boot(t, { wait: 2500 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
await S(`g.startPlay(true); g.weather.force('sunny'); g.clock.setDate(2025, 2, 8); g.clock.setTime(18.6);`);   // a Saturday evening: family dinner
await S(`g.world.npcs.resync(); g.festival.birthday(1);`);
await sleep(1200);
const r = await S(`const out = {}; for (const id of ['mum', 'dad']) { const n = g.world.npcs.byId.get(id); out[id] = { x: +n.x.toFixed(2), z: +n.z.toFixed(2), pose: n.pose, y: +n.y.toFixed(2), hidden: n.hidden, goal: n.goal }; } const b = g.world.homeBuilding(); const [cx, cz] = b.toWorld(1.1, 1.5); g.cam.snap(cx, 0.5, cz); g.cam.setZoom(13); g.cam.goalDist = 13; g.cam.dist = 13; g.player.teleport(...b.toWorld(-2.2, 1.7), 0); return out;`);
console.log(JSON.stringify(r));
const dist = Math.hypot(r.mum.x - r.dad.x, r.mum.z - r.dad.z);
console.log('mum/dad distance', dist.toFixed(2), dist < 0.4 ? 'OVERLAP' : 'ok');
await sleep(1500);
await t.shot('glitch-dinner');
await t.browser.close();
