// QA: a baby is looked after. Parents stay home; "Brush teeth" etc. bring a parent who lifts the baby, carries it to the spot, does the task and puts it down.
import { session } from './e2elib.mjs';
const t = await session({ w: 900, h: 420 });
const { ok, S } = t;
await t.newLife('Baby', 'f', 'Newborn');
await S(`window.__TL.Save.settings.lifePace = 0; g.clock.paused = false; g.clock.setSpeed(1); g.weather.force('sunny'); g.clock.setDate(2025, 2, 5); g.clock.setTime(11);`);
await t.step(1);

t.section('parents stay home with a baby');
let r = await S(`const w = g.world; w.npcs.resync(); window.__step(15, 0.1); const hb = w.homeBuilding(); const out = {};
  for (const id of ['mum', 'dad']) { const n = w.npcs.byId.get(id); out[id] = { goal: n.goal, inHome: n.hidden || w.grid.insideOf(n.x, n.z) === hb.id }; }
  w.npcs.resync(); g.clock.setTime(15); w.npcs.resync(); window.__step(15, 0.1); out.afternoon = ['mum', 'dad'].map((id) => w.npcs.byId.get(id).goal); g.clock.setTime(11); w.npcs.resync(); window.__step(10, 0.1);
  return out;`);
ok('Mum and Dad are home (not at work) while the child is a baby, morning and afternoon', r.mum.goal === 'home' && r.dad.goal === 'home' && r.mum.inHome && r.dad.inHome && r.afternoon.every((g2) => g2 === 'home'), r);

const KINDS = [['brush', 'hygiene', 'Brush teeth'], ['shower', 'hygiene', 'Bath'], ['relax', 'fun', 'Relax on the sofa'], ['eat', 'hunger', 'Eat at the table']];
for (const [kind, need, label] of KINDS) {
  // send both parents out of sight, make the baby need it, then ask for it
  r = await S(`const w = g.world, P = g.player, hb = w.homeBuilding(); const sp = hb.model.spots.find((q) => q.kind === '${kind}'); const out = {};
    for (const id of ['mum', 'dad']) { const n = w.npcs.byId.get(id); n.setHidden(true); n.insideId = hb.id; }
    g.life.needs.${need} = 20; g.save.inv.meal = 3; g.ui.closeAll();
    const [px, pz] = hb.toWorld(-1.0, 1.6); g.player.teleport(px, pz, 0); window.__step(0.3, 0.05);
    const q0 = g.quests.tasks.map((q) => q.p).join(); const before = g.life.needs.${need};
    g.act.useSpot(hb, sp); out.started = !!g.act.care; out.frozen = P.frozen; out.stage0 = g.act.care && g.act.care.stage;
    const stages = new Set(); let carried = false, parentSeen = false;
    for (let i = 0; i < 400 && g.act.care; i++) { window.__step(0.1, 0.05); if (g.act.care) { stages.add(g.act.care.stage); const n = g.act.care.n; if (!n.hidden) parentSeen = true; if (P.snapped && g.act.care.stage === 'carry') carried = Math.hypot(P.x - n.x, P.z - n.z) < 0.4; } if (g.ui.modalOpen && '${kind}' === 'eat') { const tile = document.querySelector('.panel .tile'); if (tile) tile.click(); } }
    window.__step(1, 0.05);
    out.stages = [...stages]; out.carried = carried; out.parentSeen = parentSeen; out.after = g.life.needs.${need}; out.before = before; out.careGone = !g.act.care; out.snapped = P.snapped; out.frozen2 = P.frozen; out.mode = P.mode;
    out.free = w.grid.circleFree(P.x, P.z, 0.12); out.busy = g.act.busy(); out.inv = window.__check();
    out.parents = ['mum', 'dad'].map((id) => { const n = w.npcs.byId.get(id); return [id, n.carer, n.goal]; });
    return out;`);
  ok(`baby "${label}": a parent appears, lifts the baby, carries it over (come -> lift -> carry -> done)`, r.started && r.frozen && r.stage0 === 'come' && r.stages.includes('lift') && r.stages.includes('carry') && r.parentSeen && r.carried, r);
  ok(`baby "${label}": the task is completed (${need} goes up) and the baby is put down, free to move`, r.after > r.before + 5 && r.careGone && !r.snapped && !r.frozen2 && r.mode === 'walk' && r.free && !r.busy && r.inv.length === 0, r);
  ok(`baby "${label}": the parent goes back to normal life afterwards`, r.parents.every(([, carer]) => !carer), r.parents);
  await S(`const w = g.world; for (const id of ['mum', 'dad']) { const n = w.npcs.byId.get(id); n.carer = false; } w.npcs.resync(); window.__step(8, 0.1);`);
}

t.section('the mission "Brush teeth" counts');
r = await S(`const w = g.world, hb = w.homeBuilding(); const sp = hb.model.spots.find((q) => q.kind === 'brush'); const n0 = g.save.stats.brushed || 0; let events = 0; const off = g.events.on && g.events.on('quest', () => events++);
  const t0 = g.quests.tasks.find((q) => q.ev === 'brush'); const p0 = t0 ? t0.p : null; const [px, pz] = hb.toWorld(-1.0, 1.6); g.player.teleport(px, pz, 0); window.__step(0.3, 0.05); g.act.useSpot(hb, sp);
  for (let i = 0; i < 300 && g.act.care; i++) window.__step(0.1, 0.05); window.__step(1, 0.05);
  const t1 = g.quests.tasks.find((q) => q.ev === 'brush'); return { had: !!t0, p0, p1: t1 ? t1.p : null, goal: t1 ? t1.n : null };`);
console.log('  brush mission:', JSON.stringify(r));
ok('the brush-teeth mission (if on the list) advances after the parent helps', !r.had || r.p1 > r.p0 || r.p1 >= r.goal, r);

t.section('toddlers and older kids are not carried');
r = await S(`g.life.setAge(4); g.player.refreshLook(); g.world.npcs.resync(); window.__step(2, 0.1); const hb = g.world.homeBuilding(); const sp = hb.model.spots.find((q) => q.kind === 'brush'); const [px, pz] = hb.toWorld(2.0, -0.3); g.player.teleport(px, pz, 0); window.__step(0.3, 0.05); g.act.useSpot(hb, sp); const out = { care: !!g.act.care, timed: !!g.act.timedJob }; window.__step(5, 0.1); return out;`);
ok('a 4-year-old brushes their own teeth (no parent carry)', !r.care && r.timed, r);
process.exitCode = await t.done();
