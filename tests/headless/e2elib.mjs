// End-to-end QA harness: fast in-page simulation stepping + a state invariant checker (headless Chrome over a pipe).
import { launch, boot, sleep, OUT } from './lib.mjs';
import path from 'node:path';

export { sleep };
export async function session(opts = {}) {
  const t = await launch(Object.assign({ w: 900, h: 420 }, opts));
  await boot(t, { wait: opts.wait ?? 2500 });
  await t.ev(INJECT);
  t.S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
  t.results = { pass: 0, fail: 0, fails: [] };
  t.section = (n) => console.log('\n== ' + n);
  t.ok = (name, cond, extra) => {
    if (cond) { t.results.pass++; if (process.env.VERBOSE) console.log('  ok  ', name); }
    else { t.results.fail++; const line = name + (extra !== undefined ? ' ' + JSON.stringify(extra) : ''); t.results.fails.push(line); console.log('  FAIL', line); }
  };
  // run `secs` of game time quickly (no rendering), then report invariant problems
  t.step = async (secs, dt = 0.05) => { const r = await t.S(`window.__step(${secs}, ${dt}); return window.__check();`); if (r.length) for (const p of r) t.ok('invariant: ' + p, false); return r; };
  t.check = async () => { const r = await t.S('return window.__check();'); r.forEach((p) => t.ok('invariant: ' + p, false)); return r; };
  t.click = (text) => t.ev((tx) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(tx) && x.offsetParent !== null && !x.classList.contains('off')); if (b) { b.click(); return true; } return false; }, text);
  t.shotAs = async (name) => { const p = path.join(OUT, name + '.png'); await t.page.screenshot({ path: p }); return p; };
  // create a new life through the real UI (name prompt -> look -> begin)
  t.newLife = async (name = 'Tester', gender = 'm', ageLabel = 'Newborn', skin = 1) => {
    await t.S('g.toTitle(); g.ui.closeAll();');
    await t.S("[...document.querySelectorAll('#title button')].find(b => b.textContent.includes('New Life')).click();");
    await sleep(400);
    await t.page.focus('input.txt'); await t.page.keyboard.type(name); await t.page.keyboard.press('Enter'); await sleep(300);
    await t.click(gender === 'f' ? 'Girl' : 'Boy'); await t.ev((i) => document.querySelectorAll('.panel .sw')[i].click(), skin); await t.click(ageLabel);
    await t.click('Begin'); await sleep(1200);
    await t.S('g.weather.force("sunny");');
  };
  // bot that really plays whichever mini-game is open by reading its UI (clicks / pointer events), returns {title, stars}
  t.playMg = (maxMs = 90000) => t.ev(PLAYMG, maxMs);
  t.done = async () => {
    console.log('\n----------------------------------------');
    const errs = t.logs.filter((l) => /\[error\]|\[pageerror\]/.test(l));
    console.log('RESULT', t.results.pass, 'passed', t.results.fail, 'failed; console errors:', errs.length);
    errs.slice(0, 8).forEach((e) => console.log('  ', e.slice(0, 200)));
    await t.browser.close();
    return t.results.fail + errs.length;
  };
  return t;
}

export const INJECT = `
{ const G0 = window.__TL.G, oc = G0.eco.cap.bind(G0.eco); G0.eco.cap = (k) => { const c = oc(k); const m = (window.__capMax = window.__capMax || {}); if (c > (m[k] || 0)) m[k] = c; return c; }; }
window.__step = (secs, dt = 0.05) => {
  const G = window.__TL.G; const n = Math.max(1, Math.ceil(secs / dt));
  for (let i = 0; i < n; i++) G.update(dt);
};
window.__check = () => {
  const G = window.__TL.G, out = [], num = (v) => typeof v === 'number' && Number.isFinite(v);
  const P = G.player, w = G.world, grid = w.grid;
  if (!num(P.x) || !num(P.z) || !num(P.y)) out.push('player position is NaN');
  else if (G.mode === 'play' && P.mode !== 'bus' && !P.snapped && !grid.isLand(P.x, P.z)) out.push('player is off the land at ' + P.x.toFixed(1) + ',' + P.z.toFixed(1));
  else if (G.mode === 'play' && P.mode === 'walk' && !P.snapped && !grid.circleFree(P.x, P.z, 0.12)) out.push('player is inside a wall/prop at ' + P.x.toFixed(1) + ',' + P.z.toFixed(1));
  for (const k in G.life.needs) { const v = G.life.needs[k]; if (!(v >= 0 && v <= 100)) out.push('need ' + k + ' = ' + v); }
  if (!num(G.life.age) || G.life.age < 0 || G.life.age > 100) out.push('age = ' + G.life.age);
  for (const k in G.save.inv) { const v = G.save.inv[k]; if (!num(v) || v < 0) out.push('inventory ' + k + ' = ' + v); else if (k !== 'coins' && k !== 'token') { const cap = G.eco.cap(k); window.__capMax = window.__capMax || {}; window.__capMax[k] = Math.max(window.__capMax[k] || 0, cap); if (v > window.__capMax[k] + 1e-6) out.push('inventory ' + k + ' ' + v + ' over the highest cap ever seen ' + window.__capMax[k]); } }
  if (!(G.clock.hour >= 0 && G.clock.hour < 24)) out.push('hour = ' + G.clock.hour);
  if (!num(G.cam.target.x) || !num(G.cam.dist)) out.push('camera NaN');
  const vis = [];
  if (w.npcs) for (const n of w.npcs.list) {
    if (!num(n.x) || !num(n.z) || !num(n.y)) { out.push('npc ' + n.id + ' NaN'); continue; }
    if (n.hidden) continue;
    if (!grid.isLand(n.x, n.z)) out.push('npc ' + n.id + ' off land at ' + n.x.toFixed(1) + ',' + n.z.toFixed(1));
    else if (n.pose !== 'sit' && !(n.role === 'shopkeeper' && n.goal === 'work') && !(n.role === 'staff' && n.goal === 'post') && !n.carer && !grid.circleFree(n.x, n.z, 0.1)) out.push('npc ' + n.id + ' stuck inside a solid at ' + n.x.toFixed(1) + ',' + n.z.toFixed(1) + ' goal ' + n.goal + ' pose ' + n.pose + (n.talking > 0 ? ' talking' : '') + (n.carer ? ' carer' : ''));
    vis.push(n);
  }
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) { const a = vis[i], b = vis[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < 0.05 && Math.abs(a.y - b.y) < 0.3) out.push('npcs ' + a.id + ' and ' + b.id + ' are on the same spot'); }
  if (w.bus) { const b = w.bus.bus; if (!num(b.x) || !num(b.z) || !num(b.s)) out.push('bus NaN'); }
  for (const b of w.buildings.values()) {
    if (b.state === 'done' || b.state === 'building') {
      const ix = grid.cx(b.cx), iz = grid.cz(b.cz);
      if (grid.inB(ix, iz) && grid.owner[grid.idx(ix, iz)] !== b.id) out.push('building ' + b.type + '#' + b.id + ' lost its grid ownership');
    }
  }
  for (const it of G.interact.map.values()) { if (it.scope !== G.interact.scope) continue; const p = G.interact.position(it); if (!num(p.x) || !num(p.z)) out.push('interactable ' + it.id + ' NaN position'); }
  if (w.nodes) for (const p of w.nodes.pickups.list) if (!num(p.x) || !num(p.y) || !num(p.z)) out.push('pickup NaN');
  return out;
};
`;

const PLAYMG = async (maxMs) => {
  const G = window.__TL.G, t0 = performance.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const down = (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true }));
  let kind = '';
  while (G.mg.active && performance.now() - t0 < maxMs) {
    const box = document.querySelector('#mg .mgbox');
    if (!box) { await sleep(60); continue; }
    const title = box.querySelector('h3') ? box.querySelector('h3').textContent : '';
    const cont = [...box.querySelectorAll('button')].find((b) => b.textContent.includes('Continue'));
    if (cont) { const stars = box.querySelector('.stars') ? box.querySelector('.stars').textContent : ''; cont.click(); await sleep(60); return { title: kind, stars }; }
    if (!kind && title) kind = title;
    if (/Cooking/.test(title)) {
      const mk = box.querySelector('.mk2'), z = box.querySelector('.zone'), b = box.querySelector('.btn.coral');
      if (mk && z && b) { const p = parseFloat(mk.style.left), a = parseFloat(z.style.left), w = parseFloat(z.style.width); if (p >= a + 2 && p <= a + w - 2) { down(b); await sleep(900); } }
      await sleep(8);
    } else if (/Fresh Pick/.test(title)) {
      const items = [...box.querySelectorAll('.prod')].filter((p) => p.dataset.k !== 'junk');
      if (items.length) down(items[Math.floor(Math.random() * items.length)]);
      await sleep(40);
    } else if (/customers/.test(title)) {
      const want = (box.querySelectorAll('.big-icon')[1] || {}).textContent || '';
      const w = want.replace('💭', '').trim(); const btn = [...box.querySelectorAll('.prod')].find((p) => p.textContent === w);
      if (btn) down(btn);
      await sleep(70);
    } else if (/Sort/.test(title)) {
      const e = (box.querySelector('.big-icon') || {}).textContent || ''; const idx = e.includes('🟥') ? 0 : e.includes('🟦') ? 1 : 2;
      const btns = [...box.querySelectorAll('.prod')]; if (btns[idx]) down(btns[idx]);
      await sleep(80);
    } else if (/Class/.test(title)) {
      const q = [...box.querySelectorAll('div')].find((d) => d.children.length === 0 && /= \?/.test(d.textContent)); const txt = q ? q.textContent : '';
      let ans = null; let m;
      if ((m = txt.match(/(\d+) \+ (\d+) − 7/))) ans = +m[1] + +m[2] - 7; else if ((m = txt.match(/(\d+) × (\d+)/))) ans = +m[1] * +m[2]; else if ((m = txt.match(/(\d+) \+ (\d+)/))) ans = +m[1] + +m[2];
      const btn = [...box.querySelectorAll('.btn')].find((b) => b.textContent.trim() === String(ans));
      if (btn) btn.click();
      await sleep(120);
    } else await sleep(100);
  }
  return { title: kind, stars: 'timeout', timedOut: G.mg.active };
};
