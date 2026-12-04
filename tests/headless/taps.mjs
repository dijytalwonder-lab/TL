// QA: (1) a tap is measured by when the finger touched and lifted, not by when the handlers ran - a long frame between the two events must not make a quick tap "too slow";
// (2) a person wedged inside something solid is lifted to the free floor next to it (she could not walk out in any direction).
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 460 });
const { ok, S } = t;
await t.newLife('Taps', 'f', 'Adult');
await S(`window.__TL.Save.settings.lifePace = 0; g.life.setAge(30); g.player.refreshLook(); g.weather.force('sunny'); g.clock.paused = true; g.ui.closeAll(); g.ui.closeDialog();`);

// ---- 1. tap timing, with synthetic pointer events (their timeStamp is the moment they are created)
const tap = (stallMs, down = [600, 220]) => S(`const el = document.querySelector('canvas'); window.__taps = []; const ot = g.input.tapFn; g.input.tapFn = (x, y) => { window.__taps.push([x, y]); }; const mk = (type) => new PointerEvent(type, { pointerId: 77, pointerType: 'touch', clientX: ${down[0]}, clientY: ${down[1]}, bubbles: true, cancelable: true, button: 0 });
  const dn = mk('pointerdown'); el.dispatchEvent(dn); const up = mk('pointerup'); const t0 = performance.now(); while (performance.now() - t0 < ${stallMs}) { /* the main thread is busy: a long frame between the finger going down and coming up (it was created before the stall, so its timeStamp is the true lift time) */ }
  window.dispatchEvent(up); const out = { taps: window.__taps.length, gapHandlers: Math.round(performance.now() - dn.timeStamp), gapEvents: Math.round(up.timeStamp - dn.timeStamp) }; g.input.tapFn = ot; g.input.releaseAll(); return out;`);
let r = await tap(0);
ok('a normal quick tap is a tap', r.taps === 1, r);
r = await tap(700);
ok('a quick tap (the finger was down for a few ms) is still a tap although the main thread was stalled for 700 ms between the two events (old code: handler time 700 ms > 380 -> lost)', r.taps === 1 && r.gapHandlers > 600 && r.gapEvents < 100, r);
r = await S(`const el = document.querySelector('canvas'); window.__taps = []; const ot = g.input.tapFn; g.input.tapFn = (x, y) => { window.__taps.push([x, y]); }; const mk = (type, x) => new PointerEvent(type, { pointerId: 78, pointerType: 'touch', clientX: x, clientY: 220, bubbles: true, cancelable: true, button: 0 });
  el.dispatchEvent(mk('pointerdown', 600)); window.dispatchEvent(mk('pointermove', 660)); window.dispatchEvent(mk('pointerup', 660)); const out = { moved: window.__taps.length }; g.input.tapFn = ot; g.input.releaseAll(); return out;`);
ok('a drag (finger moved 60 px) is still not a tap', r.moved === 0, r);
r = await S(`const el = document.querySelector('canvas'); window.__taps = []; const ot = g.input.tapFn; g.input.tapFn = (x, y) => { window.__taps.push([x, y]); }; const mk = (type) => new PointerEvent(type, { pointerId: 79, pointerType: 'touch', clientX: 600, clientY: 220, bubbles: true, cancelable: true, button: 0 });
  const dn = mk('pointerdown'); el.dispatchEvent(dn); const t0 = performance.now(); while (performance.now() - t0 < 520) {} const up = mk('pointerup'); window.dispatchEvent(up); const out = { long: window.__taps.length, gap: Math.round(up.timeStamp - dn.timeStamp) }; g.input.tapFn = ot; g.input.releaseAll(); return out;`);
ok('a really long press (about half a second down) is still not a tap', r.long === 0 && r.gap > 400, r);

// ---- 2. wedged inside something solid
const wedge = (where) => S(`const P = g.player, G2 = g.world.grid; g.ui.closeAll(); P.mode = 'walk'; g.act.timedJob = null; P.snapped = false; P.frozen = false; ${where} P.teleport(wx, wz, 0); const before = G2.circleFree(P.x, P.z, 0.2); window.__step(0.2, 0.05); const mid = G2.circleFree(P.x, P.z, 0.2); window.__step(0.6, 0.05); const moved = Math.hypot(P.x - wx, P.z - wz);
  g.input.move.x = 0; g.input.move.y = 0; const x1 = P.x, z1 = P.z; const f = g.cam.forward(); g.input.move.x = 0; g.input.move.y = 1; window.__step(1, 0.05); g.input.move.y = 0; const walked = Math.hypot(P.x - x1, P.z - z1);
  return { before, mid, after: G2.circleFree(P.x, P.z, 0.2), moved: +moved.toFixed(2), walked: +walked.toFixed(2), inv: window.__check() };`);
r = await wedge(`const n = g.world.nodes.list.find((q) => q.kind === 'tree' && q.state === 'ready'); const wx = n.x, wz = n.z;`);
console.log('  inside a tree:', JSON.stringify({ ...r, inv: undefined }));
ok('standing inside a tree: she was stuck, a moment later she is lifted to free floor close by (< 1.6) and can walk again', !r.before && r.after && r.moved > 0.05 && r.moved < 1.6 && r.walked > 1.0 && r.inv.length === 0, r);
r = await wedge(`const b = g.world.homeBuilding(); const [wx, wz] = b.toWorld(-0.6, -0.3);`);
console.log('  inside the sofa:', JSON.stringify({ ...r, inv: undefined }));
ok('standing inside the sofa (a teleport landed her in the furniture): she is lifted out and can walk', !r.before && r.after && r.moved < 1.6 && r.walked > 0.8 && r.inv.length === 0, r);
r = await S(`const P = g.player, G2 = g.world.grid; P.mode = 'walk'; const b = g.world.homeBuilding(); const [wx, wz] = b.toWorld(0, 2.2); P.teleport(wx, wz, 0); window.__step(1, 0.05); const x0 = P.x, z0 = P.z; window.__step(2, 0.05); return { still: Math.hypot(P.x - x0, P.z - z0) < 0.001, free: G2.circleFree(P.x, P.z, 0.2) };`);
ok('a person on free ground is never moved by it', r.still && r.free, r);
r = await S(`const P = g.player; const b = g.world.homeBuilding(); const [wx, wz] = b.toWorld(-0.6, -0.3); P.teleport(wx, wz, 0); P.mode = 'busy'; window.__step(1, 0.05); const stay = Math.hypot(P.x - wx, P.z - wz) < 0.001; P.mode = 'walk'; return { stayWhileBusy: stay };`);
ok('while she is busy with an activity (own position rules) it does not interfere', r.stayWhileBusy, r);
process.exitCode = await t.done();
