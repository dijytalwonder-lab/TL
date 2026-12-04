// Phone-load proxies (headless Chrome over a pipe): JS frame cost under CPU throttling, render cost per quality tier at a real phone
// resolution, and a heap soak. GPU time cannot be measured here (software GL), so draw calls / triangles / pixels are reported instead.
import { launch, boot, report, sleep } from './lib.mjs';
const t = await launch({ w: 915, h: 412, extraArgs: ['--js-flags=--expose-gc'] });
await boot(t, { wait: 2500 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
const cdp = await t.page.createCDPSession();
const throttle = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
await S(`g.startPlay(true); g.life.setAge(27); g.player.refreshLook(); g.weather.force('sunny'); g.clock.setTime(11); g.player.teleport(-3, 2, 0); g.cam.snap(-3, 0.5, 2);
  window.__ft = { upd: [], ren: [] }; const u = g.update.bind(g); g.update = (dt) => { const a = performance.now(); u(dt); window.__ft.upd.push(performance.now() - a); };
  const r = g.post.render.bind(g.post); g.post.render = (s, c) => { const a = performance.now(); r(s, c); window.__ft.ren.push(performance.now() - a); };`);
const stats = (a) => { if (!a.length) return { n: 0 }; const s = [...a].sort((x, y) => x - y); return { n: a.length, avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2) }; };
const scenarios = [
  ['village, noon', `g.weather.force('sunny'); g.clock.setTime(11); g.player.teleport(-3, 2, 0); g.cam.snap(-3, 0.5, 2);`],
  ['thunderstorm at night + festival fireworks', `g.clock.setDate(2025, 11, 25); g.clock.setTime(21.5); g.weather.force('storm'); g.festival.needReapply = true; g.player.teleport(5, -3, 0); g.cam.snap(5, 0.5, -3);`],
  ['inside the house', `g.weather.force('sunny'); g.clock.setTime(11); const b = g.world.homeBuilding(); const [x, z] = b.toWorld(-0.5, 1.2); g.player.teleport(x, z, 0); g.cam.snap(x, 0.5, z);`],
  ['build mode, zoomed out', `g.player.teleport(-3, 2, 0); g.build.open();`]
];
console.log('--- JS cost per frame (ms): update() = all game logic, post.render() = three.js CPU side + software GL here ---');
for (const rate of [1, 4]) {
  await throttle(rate);
  for (const [name, setup] of scenarios) {
    await S(`g.build.active && g.build.close(); window.__ft.upd.length = 0; window.__ft.ren.length = 0; ${setup}`);
    await sleep(2500);
    await S(`window.__ft.upd.length = 0; window.__ft.ren.length = 0;`);
    await sleep(9000);
    const f = await S('return { upd: window.__ft.upd, ren: window.__ft.ren };');
    console.log(`cpu x${rate} | ${name.padEnd(42)} update ${JSON.stringify(stats(f.upd))}`);
  }
}
await throttle(1);
await S(`g.build.active && g.build.close(); g.weather.force('sunny'); g.clock.setTime(11); g.player.teleport(-3, 2, 0); g.cam.snap(-3, 0.5, 2);`);

console.log('--- per quality tier at 915x412 @ 2.625 DPR (a typical modern phone) ---');
await t.page.setViewport({ width: 915, height: 412, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
await sleep(600);
for (const q of ['low', 'med', 'high']) {
  const o = await S(`
    window.__q = '${q}'; g.running = false;
    g.q = '${q}'; g.dprCap = ${q === 'high' ? 2 : q === 'med' ? 1.5 : 1.15}; g.post.setQuality('${q}'); g.sky.setShadowSize(${q === 'high' ? 2048 : 1024}); g.sky.sun.castShadow = ${q !== 'low'}; g.post.setScale(${q === 'low' ? 0.85 : 1}); g.resize();
    const rt = g.post.rtScene, px = rt.width * rt.height;
    const R = g.renderer; R.info.autoReset = false; R.info.reset(); g.running = true; g.post.render(g.scene, g.camera); g.running = false;
    const calls = R.info.render.calls, tris = R.info.render.triangles; R.info.autoReset = true;
    return { rt: rt.width + 'x' + rt.height, mp: +(px / 1e6).toFixed(2), msaa: g.post.samples, shadow: g.sky.sun.castShadow ? g.sky.sun.shadow.mapSize.x : 'off', calls, tris, passes_mp: +((px * (1 + (g.post.samples ? 0.6 : 0)) + px * 0.5 + px) / 1e6).toFixed(2) };`);
  console.log(q.padEnd(5), JSON.stringify(o));
}
await S(`g.running = true; g.applyQuality();`);
await t.page.setViewport({ width: 915, height: 412, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await sleep(800);

console.log('--- heap soak: 4x speed, rain, NPCs, bus, 45 s (retained heap after forced GC) ---');
await S(`g.weather.force('heavyRain'); g.clock.setSpeed(4); g.clock.setTime(8);`);
const heap = [];
for (let i = 0; i < 10; i++) {
  await sleep(4500);
  const h = await S(`gc(); gc(); const m = performance.memory; return { mb: +(m.usedJSHeapSize / 1048576).toFixed(2), geos: g.renderer.info.memory.geometries, tex: g.renderer.info.memory.textures, objs: (() => { let n = 0; g.scene.traverse(() => n++); return n; })(), hour: +g.clock.hour.toFixed(1), day: g.clock.absDay };`);
  heap.push(h);
}
console.log(heap.map((h) => `${h.mb}MB geos ${h.geos} tex ${h.tex} objs ${h.objs} (day ${h.day} ${h.hour}h)`).join('\n'));
const grow = heap[heap.length - 1].mb - heap[2].mb;
console.log('retained heap growth after warm-up:', grow.toFixed(2), 'MB over', ((heap.length - 3) * 4.5).toFixed(0), 's;', 'geometries', heap[2].geos, '->', heap[heap.length - 1].geos, ' scene objects', heap[2].objs, '->', heap[heap.length - 1].objs);
report(t);
await t.browser.close();
