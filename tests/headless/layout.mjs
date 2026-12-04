// Phone layout + touch-target audit at common landscape phone sizes (headless Chrome over a pipe).
import { launch, boot, report, sleep } from './lib.mjs';

const SIZES = [[640, 300], [720, 320], [800, 360], [844, 390], [915, 412], [932, 430], [1024, 460]];
const t = await launch({ w: 915, h: 412 });
await boot(t, { wait: 2000 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
await S(`g.startPlay(true); g.life.setAge(27); g.player.refreshLook(); g.weather.force('sunny'); g.clock.setTime(11); g.save.inv.wood = 5; g.save.inv.stone = 3; g.save.inv.fruit = 4; g.save.inv.veg = 6; g.save.inv.meal = 2; g.save.inv.seed = 4; g.save.inv.deco = 3; g.save.inv.mat = 1; g.ui.refresh(); g.ui.toast('A toast message that is fairly long to test wrapping', '🍎'); const al = document.getElementById('actlabel'); al.classList.remove('hidden'); al.textContent = 'Wait for the bus (Home & Market, ~12s)'; document.getElementById('ridebtn').classList.remove('hidden');`);

let bad = 0;
const flag = (m) => { bad++; console.log('  ISSUE', m); };
for (const [w, h] of SIZES) {
  await t.page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await sleep(500);
  const r = await S(`
    const vw = innerWidth, vh = innerHeight;
    const R = (sel) => [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map(e => { const b = e.getBoundingClientRect(); return { sel, x: b.left, y: b.top, w: b.width, h: b.height, txt: (e.textContent || '').slice(0, 14) }; });
    const groups = { me: R('#me')[0], time: R('#timecard')[0], right: R('#rightcol')[0], actlabel: R('#actlabel')[0], actbtn: R('#actbtn')[0], side: R('#side')[0], stick: R('#stickbase')[0] };
    const targets = [...R('#menu .rbtn'), ...R('#side .rbtn'), ...R('#actbtn'), ...R('.tc'), ...R('#res .pill')];
    return { vw, vh, fs: getComputedStyle(document.documentElement).fontSize, groups, targets };`);
  const { vw, vh, groups, targets } = r;
  const small = targets.filter((e) => e.sel !== '#res .pill' && Math.min(e.w, e.h) < 38);
  const off = Object.entries(groups).filter(([, b]) => b && (b.x < -1 || b.y < -1 || b.x + b.w > vw + 1 || b.y + b.h > vh + 1));
  const names = Object.keys(groups), overlaps = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = groups[names[i]], b = groups[names[j]];
    if (!a || !b) continue;
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox > 4 && oy > 4) overlaps.push(names[i] + '/' + names[j] + ' ' + Math.round(ox) + 'x' + Math.round(oy));
  }
  const cover = ['me', 'time', 'right'].reduce((s, k) => s + (groups[k] ? groups[k].w * groups[k].h : 0), 0) / (vw * vh);
  targets.forEach((e) => { if (e.sel === '.tc') e.h += 14; });   // .tc has a 7px expanded hit area above and below
  const minT = Math.min(...targets.filter((e) => e.sel !== '#res .pill').map((e) => Math.min(e.w, e.h)));
  console.log(`${w}x${h} font ${r.fs} | smallest touch target ${minT.toFixed(0)}px | HUD cards cover ${(cover * 100).toFixed(0)}% | overlaps: ${overlaps.join(', ') || 'none'}`);
  if (small.length) flag(`${w}x${h}: ${small.length} touch targets < 34px: ` + [...new Set(small.map((e) => e.sel + '(' + Math.min(e.w, e.h).toFixed(0) + ')'))].join(' '));
  if (off.length) flag(`${w}x${h}: off-screen: ${off.map((o) => o[0]).join(',')}`);
  if (overlaps.length) flag(`${w}x${h}: overlaps ${overlaps.join(', ')}`);
  if (w === 640 || w === 915) await t.shot('layout-' + w);
}
// panels must fit on the smallest screen and keep their close button reachable
await t.page.setViewport({ width: 640, height: 300, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await sleep(400);
for (const [name, code] of [['shop', `g.ui.openShop('market', g.world.firstOfType('grocery'))`], ['settings', 'g.ui.openSettings()'], ['map', `g.ui.openMap()`], ['quests', 'g.ui.openQuests()'], ['calendar', 'g.ui.openCalendar()'], ['bag', 'g.ui.openBag()']]) {
  const r = await S(`${code}; await new Promise(r => setTimeout(r, 350)); const p = document.querySelector('.panel'); const b = p.getBoundingClientRect(); const x = p.querySelector('.x').getBoundingClientRect(); const pb = p.querySelector('.pb'); const out = { top: b.top, bottom: b.bottom, h: b.height, vh: innerHeight, closeW: x.width, scroll: pb.scrollHeight > pb.clientHeight, canScroll: getComputedStyle(pb).overflowY }; g.ui.closeAll(); return out;`);
  console.log('panel', name, JSON.stringify(r));
  if (r.top < 0 || r.bottom > r.vh + 1) flag('panel ' + name + ' does not fit at 640x300');
  if (r.closeW < 30) flag('panel close button too small ' + r.closeW);
}
console.log(bad ? 'ISSUES: ' + bad : 'LAYOUT OK');
report(t);
await t.browser.close();
