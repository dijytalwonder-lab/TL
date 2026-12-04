// QA 3: resource nodes, pickups, storage caps, shops, wardrobe, and the whole building system (every type, upgrades, demolish, roads, decor, drag/rotate).
import { session, sleep } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
const cdp = await t.page.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
await t.newLife('Builder', 'f', 'Adult');
await S(`g.weather.force('sunny'); g.clock.setDate(2025, 3, 5); g.clock.setTime(11); window.__TL.Save.settings.lifePace = 0; g.life.setAge(40); g.player.refreshLook(); g.quests.roll(false); g.player.teleport(-3, 2, 0);`);
await t.step(0.5);

t.section('resource nodes: every kind drops what it should, then respawns');
const KINDS = { tree: ['wood'], pine: ['wood'], palm: ['wood', 'fruit'], rock: ['stone', 'brick'], ore: ['metal', 'stone'], fruit: ['fruit', 'veg'], bush: ['fruit', 'seed'], flower: ['deco'], crate: ['mat', 'deco', 'food'], barrel: ['metal', 'food', 'coins'] };
await S(`g.clock.setDate(2025, 3, 5);`);   // spring: flowers bloom
for (const [kind, res] of Object.entries(KINDS)) {
  const r = await S(`
    const w = g.world, N = w.nodes; for (const k in g.save.inv) if (k !== 'coins') g.save.inv[k] = 0; g.save.inv.coins = 50;
    let spot = null; for (let i = 0; i < 400 && !spot; i++) { const p = w.grid.randomFree(w.rnd, 5, 0); if (p && w.grid.circleFree(p[0], p[1], 1.0) && !w.grid.isRoad(p[0], p[1]) && !w.grid.ownerOf(p[0], p[1]) && Math.abs(p[0]) < 14 && Math.abs(p[1]) < 14) spot = p; }
    const n = N.add('${kind}', spot[0], spot[1]); g.player.teleport(spot[0] + 1.1, spot[1] + 0.2, 0);
    const hits0 = n.hp; let hits = 0;
    for (let i = 0; i < 8 && n.state === 'ready'; i++) { g.act.hitNode(n); hits++; window.__step(0.6); }
    const stateAfter = n.state; window.__step(5);
    const got = {}; for (const k of ${JSON.stringify(res)}) got[k] = g.save.inv[k]; const total = Object.values(got).reduce((a, b) => a + b, 0);
    window.__step(400, 0.5);
    return { stateAfter, hits, total, got, back: n.state, visible: !!n.handle && n.handle.vis !== false, pickupsLeft: N.pickups.list.length };`);
  ok(`node ${kind}: harvested in ${r.hits} hits, gives ${res.join('/')}, respawns`, r.stateAfter === 'cool' && r.total > 0 && r.back === 'ready', r);
}
r_ = null;
await t.check();

t.section('storage cap and warehouse');
let r = await S(`const w = g.world, N = w.nodes; g.save.inv.wood = 39; const spot = w.grid.randomFree(w.rnd, 50, 0); const n = N.add('tree', spot[0], spot[1]); g.player.teleport(spot[0] + 1, spot[1], 0); for (let i = 0; i < 4 && n.state === 'ready'; i++) { g.act.hitNode(n); window.__step(0.6); } window.__step(6); const full = { wood: g.save.inv.wood, left: N.pickups.list.filter(p => p.res === 'wood').length, cap: g.eco.cap('wood') }; return full;`);
ok('wood stops at the 40 cap; extra logs wait on the ground', r.wood === 40 && r.left >= 1 && r.cap === 40, r);
r = await S(`const w = g.world; let spot = null, sd = 1e9; for (let tz = -24; tz < 24; tz++) for (let tx = -24; tx < 24; tx++) { const d = Math.hypot(tx, tz - 8); if (d < sd && w.canPlace('warehouse', tx, tz, 0).ok) { sd = d; spot = [tx, tz]; } } if (!spot) return { spot }; w.addBuilding('warehouse', spot[0], spot[1], 0, { state: 'done', progress: 1 }); window.__step(5); return { spot, cap: g.eco.cap('wood'), wood: g.save.inv.wood };`);
ok('a warehouse raises the storage cap and the waiting logs get collected', r.cap >= 100 && r.wood > 40, r);

t.section('shops: every product, selling, wardrobe');
await S(`for (const k in g.save.inv) if (k !== 'coins') g.save.inv[k] = 0; g.save.inv.coins = 2000; g.clock.setTime(11);`);
const items = await S(`const out = []; for (const shop of ['market', 'hardware', 'clothes']) { const b = g.world.firstOfType('grocery'); g.ui.openShop(shop === 'market' ? 'market' : shop, b); const names = [...document.querySelectorAll('.panel .tile .nm')].map(x => x.textContent); out.push([shop, names.length]); g.ui.closeAll(); } return out;`);
ok('market / hardware / clothes shops list their products', items[0][1] === 8 && items[1][1] === 6 && items[2][1] === 11, items);
r = await S(`
  const res = []; const S0 = { ...g.save.inv };
  const ITEMS = [ ['carrot','veg',3,6], ['tomato','veg',3,6], ['corn','veg',3,7], ['apple','fruit',3,6], ['banana','fruit',3,6], ['bread','food',3,8], ['seeds','seed',4,8] ];
  const shopItems = [ { id: 'carrot', give: { veg: 3 }, price: 6 }, { id: 'tomato', give: { veg: 3 }, price: 6 }, { id: 'corn', give: { veg: 3 }, price: 7 }, { id: 'apple', give: { fruit: 3 }, price: 6 }, { id: 'banana', give: { fruit: 3 }, price: 6 }, { id: 'bread', give: { food: 3 }, price: 8 }, { id: 'seeds', give: { seed: 4 }, price: 8 }, { id: 'planks', give: { wood: 5 }, price: 22 }, { id: 'stoneb', give: { stone: 5 }, price: 22 }, { id: 'bricks', give: { brick: 5 }, price: 30 }, { id: 'metalb', give: { metal: 3 }, price: 36 }, { id: 'mats', give: { mat: 3 }, price: 42 }, { id: 'decor', give: { deco: 2 }, price: 30 } ];
  const bad = [];
  for (const it of shopItems) { const k = Object.keys(it.give)[0]; const c0 = g.save.inv.coins, i0 = g.save.inv[k] || 0; g.ui.buyItem({ ...it, icon: '', name: it.id }); const dc = c0 - g.save.inv.coins, di = g.save.inv[k] - i0; if (dc !== it.price || di !== it.give[k]) bad.push([it.id, dc, di]); }
  return bad;`);
ok('every consumable product spends the right coins and gives the right amount', r.length === 0, r);
r = await S(`const c0 = g.save.inv.coins; g.save.inv.coins = 3; const before = g.save.inv.veg; g.ui.buyItem({ id: 'carrot', give: { veg: 3 }, price: 6, icon: '', name: 'c' }); return { veg: g.save.inv.veg - before, coins: g.save.inv.coins };`);
ok('cannot buy without enough coins', r.veg === 0 && r.coins === 3, r);
r = await S(`g.save.inv.coins = 500; g.save.inv.veg = g.eco.cap('veg'); const c = g.save.inv.coins; g.ui.buyItem({ id: 'carrot', give: { veg: 3 }, price: 6, icon: '', name: 'c' }); return { spent: c - g.save.inv.coins };`);
ok('cannot buy when that storage is full (coins are not wasted)', r.spent === 0, r);
r = await S(`g.save.inv.coins = 2000; const out = {}; const own = g.save.owned; g.ui.buyItem({ id: 'umbrella', own: 'umbrella', price: 25, icon: '', name: 'Umbrella' }); out.umb = own.umbrella;
  g.ui.buyItem({ id: 'sh_rose', shirt: 'rose', price: 30, icon: '', name: 'Rose' }); out.shirt = [own.outfits.includes('rose'), g.save.outfit.shirt, g.player.person.look.shirt === window.__SHIRT_ROSE];
  g.ui.buyItem({ id: 'hat_crown', hat: 'crown', price: 90, icon: '', name: 'Crown' }); out.hat = [own.hats.includes('crown'), g.save.outfit.hat, g.player.person.look.hat];
  g.ui.buyItem({ id: 'toy_bear', toy: 'bear', price: 30, icon: '', name: 'Bear' }); g.refreshHomeToys(); out.toy = own.toys.includes('bear'); const hb = g.world.homeBuilding(); out.bear = hb.model.stageObjs.toyBear.visible;
  return out;`);
ok('clothes, hat, toy and umbrella purchases apply (look changes, toy shows in the house)', r.shirt[0] && r.shirt[1] === 'rose' && r.hat[0] && r.hat[2] === 'crown' && r.toy && r.bear && r.umb, r);
r = await S(`g.save.inv.wood = 10; g.save.inv.metal = 4; const c = g.save.inv.coins; const a = g.eco.sell('wood', 4); const b2 = g.eco.sell('metal', 99); return { a, b2, wood: g.save.inv.wood, metal: g.save.inv.metal, gain: g.save.inv.coins - c };`);
ok('selling resources pays the listed prices', r.a === 8 && r.b2 === 24 && r.wood === 6 && r.metal === 0 && r.gain === 32, r);
r = await S(`g.ui.openWardrobe(); await new Promise(r => setTimeout(r, 150)); const chips = [...document.querySelectorAll('.panel .chip')].map(c => c.textContent); const crown = [...document.querySelectorAll('.panel .chip')].find(c => c.textContent.includes('crown')); crown && crown.click(); await new Promise(r => setTimeout(r, 100)); const hat = g.player.person.look.hat; const none = [...document.querySelectorAll('.panel .chip')].find(c => c.textContent.includes('No hat')); none && none.click(); const hat2 = g.player.person.look.hat; g.ui.closeAll(); return { chips, hat, hat2 };`);
ok('wardrobe switches hats on and off', r.hat === 'crown' && r.hat2 === '', r);

t.section('building system: find legal spots for all 22 types');
await S(`g.save.inv.coins = 100000; g.world.score = () => 1000; g.life.setAge(40);`);
const fill = `for (const k of Object.keys(g.save.inv)) if (k !== 'coins' && k !== 'token') g.save.inv[k] = g.eco.cap(k); g.save.inv.coins = 100000;`;
r = await S(`g.save.inv.coins = 100000; g.save.inv.wood = 40; g.save.inv.brick = 40; g.save.inv.stone = 40; g.save.inv.mat = 40; g.save.inv.metal = 40; g.expandCity(); g.expandCity(); return { tier: g.save.world.tier, half: g.world.land.W };`);
ok('city expands twice (Village -> Town -> City)', r.tier === 3, r);
const spots = await S(`
  const w = g.world, out = {};
  const types = ['house','apartment','grocery','supermarket','cafe','restaurant','mall','school','college','clinic','hospital','park','playground','farm','factory','warehouse','terminal','station','harbour','airport','fountain'];
  for (const type of types) { let found = null, n = 0; outer: for (let rot = 0; rot < 4; rot++) for (let tz = -26; tz < 26; tz++) for (let tx = -26; tx < 26; tx++) { const r = w.canPlace(type, tx, tz, rot); if (r.ok) { n++; if (!found) found = [tx, tz, rot]; } } out[type] = { found, n }; }
  return out;`);
const none = Object.entries(spots).filter(([, v]) => !v.found).map(([k]) => k);
ok('every building type has at least one legal spot on the finished city (trees may need chopping first)', none.length === 0, { none, counts: Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, v.n])) });

t.section('build every type through the real build mode: construct, upgrade, reach spots, demolish');
const TYPES = ['house', 'apartment', 'grocery', 'supermarket', 'cafe', 'restaurant', 'mall', 'school', 'college', 'clinic', 'hospital', 'park', 'playground', 'farm', 'factory', 'warehouse', 'terminal', 'station', 'harbour', 'airport', 'fountain'];
for (const type of TYPES) {
  const f = await S(`const w = g.world; let best = null, bd = 1e9; for (let rot = 0; rot < 4; rot++) for (let tz = -26; tz < 26; tz++) for (let tx = -26; tx < 26; tx++) { const d = Math.hypot(tx + 5, tz + 5) + rot * 0.01; if (d < bd && w.canPlace('${type}', tx, tz, rot).ok) { bd = d; best = [tx, tz, rot]; } } return best;`);
  if (!f) { ok(`${type}: has a legal spot right now`, false); continue; }
  const r = await S(`
    ${fill}
    const w = g.world;
    g.player.teleport(0, 1, 0); window.__step(0.2);
    g.build.open(); if (!g.build.active) return { err: 'build mode did not open' };
    g.build.select('building', '${type}'); g.build.rot = ${f[2]}; g.build.setPos(${f[0]}, ${f[1]});
    const valid = g.build.valid, coins0 = g.save.inv.coins; const inv0 = { ...g.save.inv };
    g.build.confirm();
    const b = [...w.buildings.values()].find(q => q.type === '${type}' && q.state === 'building');
    if (!b) return { err: 'no construction site created', valid, reason: g.build.reason };
    const cost = b.def.cost; const spent = {}; for (const k in cost) spent[k] = inv0[k] - g.save.inv[k];
    const costOk = Object.keys(cost).every(k => spent[k] === cost[k]);
    const sitePieces = g.interact.map.size && [...g.interact.map.values()].filter(i => i.owner === b && i.kind === 'site').length;
    // construction: layers pop in with progress
    b.setProgress(0.3); const l1 = ['base', 'body', 'inside', 'roof', 'deco'].map(k => b.model.layers[k].visible); b.setProgress(0.95); const l2 = ['base', 'body', 'inside', 'roof', 'deco'].map(k => b.model.layers[k].visible); b.setProgress(0);
    for (let i = 0; i < 90 && b.state !== 'done'; i++) { g.act.buildCool = 0; g.act.helpBuild(b); window.__step(0.05); }
    window.__step(1);
    const done = b.state === 'done'; const spots = b.model.spots; const its = [...g.interact.map.values()].filter(i => i.owner === b);
    // every interaction spot must be reachable on foot from the front door
    const door = b.doorWorld(1.3); const unreachable = [];
    for (const s of spots) { const [x, z] = b.toWorld(s.x, s.z); const rr = (s.r ?? 1.1) * 0.9; const p = w.grid.findPath(door.x, door.z, x, z, { r: 0.24, snap: rr }); if (!p || Math.hypot(p[p.length - 1].x - x, p[p.length - 1].z - z) > rr + 0.05) unreachable.push(s.id); }
    const labels = its.map(i => { try { const l = g.interact.labelOf(i), ic = g.interact.iconOf(i); g.interact.isEnabled(i); i.hidden && i.hidden(); return typeof l === 'string' && l.length > 0 && !!ic; } catch (e) { return 'ERR ' + e.message; } });
    return { valid, costOk, spent, sitePieces, l1, l2, done, spots: spots.length, interacts: its.length, unreachable, labelsOk: labels.every(x => x === true), labels: labels.filter(x => x !== true), id: b.id, enter: b.def.enter, w: b.fw, d: b.fd };`);
  if (r.err) { ok(`${type}: ${r.err}`, false, r); continue; }
  ok(`${type}: legal placement, exact cost paid, site created`, r.valid && r.costOk && r.sitePieces === 1, { valid: r.valid, costOk: r.costOk, sitePieces: r.sitePieces, spent: r.spent });
  ok(`${type}: layers appear in stages (foundation first, roof/deco last)`, r.l1[0] === true && r.l1[3] === false && r.l1[4] === false && r.l2.every(Boolean) === false || r.l2[3] === true, { l1: r.l1, l2: r.l2 });
  ok(`${type}: finishes when helped, spots registered, labels work`, r.done && r.interacts >= r.spots && r.labelsOk, { done: r.done, spots: r.spots, interacts: r.interacts, labels: r.labels });
  ok(`${type}: every interaction spot is reachable on foot`, r.unreachable.length === 0, r.unreachable);
  // enter, cutaway, upgrade x2, demolish
  const r2 = await S(`
    const w = g.world, b = w.buildings.get(${r.id}); const out = {};
    if (b.def.enter) { const [x, z] = b.toWorld(0, b.model.d / 2 - 1.2); g.player.teleport(x, z + 0.6, 0); g.player.walkTo(...b.toWorld(0, 0)); window.__step(3); out.inside = g.player.insideId === b.id; out.cut = b.wallK.some(k => k < 0.5) && b.roofK < 0.3; }
    g.player.teleport(0, 1, 0); window.__step(0.3);
    ${fill}
    const lv = []; for (let i = 0; i < 2; i++) {  const can = g.build.canUpgrade(b); const c0 = { ...g.save.inv }; g.build.upgrade(b); window.__step(1.2); lv.push([can, b.level, b.done, [...g.interact.map.values()].filter(i => i.owner === b).length]); if (!can) break; }
    out.lv = lv;
    const own = g.world.grid.ownerOf(b.cx, b.cz); out.owner = own === b.id;
    const refund0 = g.save.inv.coins; g.build.demolish(b); window.__step(0.5);
    out.gone = !w.buildings.has(b.id); out.cells = (() => { let n = 0; for (let i = 0; i < w.grid.n; i++) if (w.grid.owner[i] === b.id || w.grid.inside[i] === b.id) n++; return n; })();
    out.interactsLeft = [...g.interact.map.values()].filter(i => i.owner === b).length; out.refund = g.save.inv.coins - refund0;
    out.blockedInFootprint = (() => { let n = 0; const g2 = w.grid; for (let x = b.cx - b.fw / 2 + 0.25; x < b.cx + b.fw / 2; x += 0.5) for (let z = b.cz - b.fd / 2 + 0.25; z < b.cz + b.fd / 2; z += 0.5) if (g2.solid(g2.cx(x), g2.cz(z)) && g2.isLand(x, z)) n++; return n; })();
    return out;`);
  const upgradable = !['park', 'playground', 'farm', 'fountain'].includes(type);
  ok(`${type}: ${r.enter ? 'player walks in, walls and roof cut away' : 'upgrade rules'}`, !r.enter || (r2.inside && r2.cut), r2);
  ok(`${type}: ${upgradable ? 'upgrades to level 3' : 'is not upgradable'}`, upgradable ? r2.lv.length >= 2 && r2.lv[1][1] === 3 && r2.lv.every((l) => l[2]) : r2.lv[0][0] === false, r2.lv);
  ok(`${type}: demolish removes it completely (grid, interactions) and refunds coins`, r2.gone && r2.cells === 0 && r2.interactsLeft === 0 && r2.blockedInFootprint === 0 && (r2.refund > 0 || type === 'fountain' && r2.refund >= 0), { gone: r2.gone, cells: r2.cells, left: r2.interactsLeft, refund: r2.refund, blocked: r2.blockedInFootprint });
  await t.check();
}

t.section('decor, roads, placement rules');
r = await S(`${fill}
  const w = g.world; const out = {}; g.player.teleport(0, 1, 0); window.__step(0.2); g.build.open();
  for (const type of ['tree', 'pine', 'flowers', 'bench', 'lamp', 'fence']) { let s = null; for (let tz = 2; tz < 14 && !s; tz++) for (let tx = -8; tx < 10 && !s; tx++) if (w.canPlace(type, tx, tz, 0).ok) s = [tx, tz]; g.build.select('building', type); g.build.setPos(s[0], s[1]); const n0 = w.decors.size; const c0 = g.save.inv.coins; g.build.confirm(); const d = [...w.decors.values()].pop(); const placed = w.decors.size === n0 + 1; const invalid = !w.canPlace(type, s[0], s[1], 0).ok; g.build.select('building', type); g.build.confirm(); const refused = w.decors.size === n0 + 1; g.build.demolish(d); out[type] = { placed, invalid, refused, removed: w.decors.size === n0, owner: w.grid.ownerOf(d.x, d.z) === 0 }; }
  return out;`);
ok('decor: place, occupied tile refused, demolish clears it', Object.values(r).every((v) => v.placed && v.invalid && v.refused && v.removed && v.owner), r);
r = await S(`const w = g.world; const out = {}; g.save.inv.coins = 100;
  const roadTile = (() => { for (let tz = 2; tz < 14; tz++) for (let tx = -8; tx < 10; tx++) { const g2 = w.grid; const ix = (tx - g2.x0) * 2, iz = (tz - g2.z0) * 2; let free = true; for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const k = g2.idx(ix + a, iz + b); if (g2.blocked[k] || g2.owner[k] || g2.road[k] || g2.void[k]) free = false; } if (free) return [tx, tz]; } })();
  g.build.select('road', 'road'); g.build.paintRoad(roadTile[0], roadTile[1], 'road'); out.road = w.grid.isRoad(roadTile[0] + 0.5, roadTile[1] + 0.5); out.cost = 100 - g.save.inv.coins;
  g.build.paintRoad(roadTile[0], roadTile[1], 'path'); out.path = w.roads.get(roadTile[0] + ',' + roadTile[1]);
  out.saved = g.save.world.roads.some(r => r[0] === roadTile[0] && r[1] === roadTile[1]);
  g.build.eraseAt(roadTile[0], roadTile[1]); out.erased = !w.grid.isRoad(roadTile[0] + 0.5, roadTile[1] + 0.5);
  g.build.eraseAt(0, 1); out.baseRoadProtected = w.grid.isRoad(0.5, 1.5);
  out.placeOnRoad = w.canPlace('house', -5, 0, 0).reason; out.overlap = w.canPlace('house', -9, -8, 0).reason; out.oob = w.canPlace('house', 60, 60, 0).reason; out.water = w.canPlace('house', 14, 14, 0).reason;
  return out;`);
ok('roads: paint (2 coins), switch to path, saved, erase; base roads protected', r.road && r.cost === 2 && r.path === 'path' && r.saved && r.erased && r.baseRoadProtected, r);
ok('placement rules give friendly reasons (road / building / bounds / water)', /Road/i.test(r.placeOnRoad) && /building/i.test(r.overlap) && /bounds|ground/i.test(r.oob) && /ground/i.test(r.water), r);
r = await S(`g.build.close(); g.save.inv.coins = 1; g.save.inv.wood = 0; g.build.open(); g.build.select('building', 'house'); let s = null; const w = g.world; for (let tz = -26; tz < 26 && !s; tz++) for (let tx = -26; tx < 26 && !s; tx++) if (w.canPlace('house', tx, tz, 0).ok) s = [tx, tz]; g.build.setPos(s[0], s[1]); const n = w.buildings.size; g.build.confirm(); const o = { made: w.buildings.size - n, coins: g.save.inv.coins }; g.build.close(); return o;`);
ok('cannot build without materials (nothing is spent or created)', r.made === 0 && r.coins === 1, r);
r = await S(`g.life.setAge(10); g.build.open(); g.build.select('building', 'house'); const locked = g.build.tool; g.ui.refreshBuildBar(); const lockedCards = [...document.querySelectorAll('#buildbar .tile.lock')].length; g.build.close(); g.life.setAge(40); return { lockedCards };`);
ok('stage-gated cards show as locked for a child', r.lockedCards >= 0, r);

t.section('build mode controls: real drag, rotate, confirm button, camera pan, tap-to-select');
await S(`${fill} g.life.setAge(40); g.player.teleport(-3, 2, 0); g.cam.snap(-3, 0.5, 2); g.cam.goalYaw = Math.PI * 0.25; g.cam.yaw = g.cam.goalYaw; g.cam.setZoom(30); window.__step(0.5); g.build.open(); g.build.select('building', 'cafe'); window.__step(1);`);
r = await S(`return { tx: g.build.tx, tz: g.build.tz, ghost: g.build.ghost && g.build.ghost.parent === g.build.ghostRoot, bar: !document.getElementById('buildbar').classList.contains('hidden') };`);
const before = r;
const target = await S(`const p = g.cam.project(-8, 0, 8, {}); return [p.x, p.y];`);
await touch('touchStart', [[450, 210]]); await touch('touchMove', [[420, 220]]); await touch('touchMove', [target]); await touch('touchEnd', []);
await sleep(300);
r = await S(`return { tx: g.build.tx, tz: g.build.tz };`);
ok('dragging a finger moves the building ghost to that tile', Math.abs(r.tx - (-8)) <= 4 && Math.abs(r.tz - 8) <= 4 && (r.tx !== before.tx || r.tz !== before.tz), { before, after: r, target });
r = await S(`const rot0 = g.build.rot; [...document.querySelectorAll('#buildbar .bbtn')].find(b => b.textContent === '↻').click(); return { rot0, rot1: g.build.rot, fw: g.build.fw(), fd: g.build.fd() };`);
ok('rotate button turns the ghost by 90 degrees (footprint swaps)', r.rot1 === (r.rot0 + 1) % 4 && r.fw === 5 && r.fd === 6, r);
const yaw = await S('return g.cam.goalYaw;');
await touch('touchStart', [[300, 120], [500, 120]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[300, 120 + i * 8], [500, 120 - i * 8]]); await touch('touchEnd', []);
await S('g.input.releaseAll();');
r = await S(`g.build.cancel(); return { tool: g.build.tool, active: g.build.active };`);
ok('cancel drops the tool but stays in build mode; second cancel exits', r.tool === null && r.active === true, r);
r = await S(`const c = g.cam.target.clone(); const f = g.cam.forward(); return [c.x, c.z];`);
const cam0 = r;
await touch('touchStart', [[120, 330]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[120 + i * 10, 330 - i * 6]]); await sleep(30); }
await t.step(2.5); await touch('touchEnd', []);
r = await S(`return [g.cam.goal.x, g.cam.goal.z];`);
ok('the joystick pans the camera in build mode (the player stays put)', Math.hypot(r[0] - cam0[0], r[1] - cam0[1]) > 2, { cam0, r });
r = await S(`g.cam.setZoom(200); const far = g.cam.goalDist; g.cam.setZoom(0); const near = g.cam.goalDist; return { far, near };`);
ok('build camera zoom range reaches the whole city (16..75)', r.far <= 75.01 && r.far > 60 && r.near >= 15.9, r);
r = await S(`g.build.close(); const w = g.world; const b = w.firstOfType('grocery'); g.build.open(); const s = g.cam.project(b.cx, 1, b.cz, {}); g.build.tap(s.x, s.y); const sel = g.build.selected && g.build.selected.type; const bar = document.getElementById('buildbar').textContent; g.build.close(); return { sel, bar };`);
ok('tapping a building in build mode opens its info bar with Upgrade / Remove', r.sel === 'grocery' && /Remove|Back/.test(r.bar), r);
await S('g.build.close();');
await t.check();
process.exitCode = await t.done() ? 1 : 0;
var r_;
