// Home world: the village that grows into a town and a city. Deterministic base layout + saved player changes.
import { World } from './world.js';
import { Nodes } from './nodes.js';
import { NPCManager } from './npc.js';
import { BusSystem } from './bus.js';
import { GT } from '../gfx/ground.js';
import { HOME_TIERS } from '../data/worlds.js';
import { PAL } from '../gfx/mat.js';
import { BUILDINGS } from '../data/buildings.js';
import { rng } from '../core/util.js';

const MAXHALF = 27;
const LAKE = { x0: 13, z0: 13, x1: 18, z1: 18 };   // inclusive tile rect that is water
export const isLake = (tx, tz) => tx >= LAKE.x0 && tx <= LAKE.x1 && tz >= LAKE.z0 && tz <= LAKE.z1;

export function homeDef() {
  return { id: 'home', name: 'Small Village', seed: 11, depth: 1.5, waterY: -0.5, isWater: isLake };
}

function landFn(half) {
  return (tx, tz) => {
    if (tx < -half || tx >= half || tz < -half || tz >= half) return 0;
    if (isLake(tx, tz)) return 0;
    const near = tx >= LAKE.x0 - 1 && tx <= LAKE.x1 + 1 && tz >= LAKE.z0 - 1 && tz <= LAKE.z1 + 1;
    return near ? GT.SAND : GT.GRASS;
  };
}

function roadRect(w, x0, z0, x1, z1) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.addRoad(x, z, 'road'); }

const BASE_BUILDINGS = [
  { type: 'house', tx: -9, tz: -8, rot: 0, home: 1 },
  { type: 'house', tx: -18, tz: -9, rot: 1, seed: 21 },
  { type: 'house', tx: -18, tz: 1, rot: 1, seed: 33 },
  { type: 'grocery', tx: -9, tz: 3, rot: 2 },
  { type: 'cafe', tx: 1, tz: 3, rot: 2 },
  { type: 'park', tx: 1, tz: -9, rot: 0 },
  { type: 'school', tx: 12, tz: -10, rot: 3 },
  { type: 'playground', tx: 12, tz: 2, rot: 0 },
  { type: 'farm', tx: -5, tz: -17, rot: 0 }
];

export const STOPS = [
  { id: 'home', name: 'Home & Market', x: -3.6, z: -0.5, rx: -4, rz: 1, face: 0, ix: 0, iz: 0 },
  { id: 'park', name: 'Park & Café', x: 5.4, z: -0.5, rx: 5, rz: 1, face: 0 },
  { id: 'school', name: 'School Gate', x: 9.4, z: -4, rx: 11, rz: -4, face: Math.PI / 2 },
  { id: 'lake', name: 'Lakeside', x: 4, z: 12.5, rx: 4, rz: 11, face: Math.PI },
  { id: 'west', name: 'West Houses', x: -12.5, z: 5, rx: -11, rz: 5, face: -Math.PI / 2 }
];
const ROUTE = [[-11, -11], [11, -11], [11, 1], [-11, 1], [-11, 11], [11, 11], [11, -11]];

export function buildHome(G, save) {
  const tier = save.world.tier || 1;
  const world = new World(G, homeDef());
  const half = MAXHALF;
  world.land = null;
  world.tier = tier;
  world.setLand(-half, -half, half * 2, half * 2, landFn(HOME_TIERS[tier - 1].half));
  // ---- roads ----
  roadRect(world, -12, -12, 11, -11); roadRect(world, -12, 10, 11, 11); roadRect(world, -12, -12, -11, 11); roadRect(world, 10, -12, 11, 11);
  roadRect(world, -10, 0, 9, 1);
  for (let x = -10; x <= 10; x++) { world.dashes.push({ x: x + 0.5, z: -11, dir: 'x' }, { x: x + 0.5, z: 11, dir: 'x' }); }
  for (let z = -10; z <= 10; z++) { world.dashes.push({ x: -11, z: z + 0.5, dir: 'z' }, { x: 11, z: z + 0.5, dir: 'z' }); }
  for (let x = -9; x <= 8; x++) world.dashes.push({ x: x + 0.5, z: 1, dir: 'x' });
  world.dashes = world.dashes.filter((d, i) => i % 2 === 0);
  world.baseRoads = new Set(world.roads.keys());
  for (const r of save.world.roads || []) world.addRoad(r[0], r[1], r[2]);
  world.rebuildRoads();
  world.nodes = new Nodes(world);
  // ---- buildings ----
  const saved = save.world.buildings;
  const list = saved || BASE_BUILDINGS.map((b, i) => ({ id: i + 1, type: b.type, tx: b.tx, tz: b.tz, rot: b.rot, lvl: 1, st: 'done', p: 1, fixed: 1, home: b.home || 0, seed: b.seed || (i + 3) * 17 }));
  let maxId = 0;
  for (const s of list) {
    if (!BUILDINGS[s.type]) continue;
    world.addBuilding(s.type, s.tx, s.tz, s.rot, { id: s.id, level: s.lvl, state: s.st, progress: s.p, fixed: !!s.fixed, home: !!s.home, seed: s.seed, stock: s.stock, plots: s.plots });
    maxId = Math.max(maxId, s.id);
  }
  world.nextId = maxId + 1;
  for (const d of save.world.decor || []) if (BUILDINGS[d.type]) world.addDecor(d.type, d.tx, d.tz, d.rot);
  for (const b of world.buildings.values()) if (b.state === 'done') b.applyProgress(true);
  decorate(world, tier);
  world.bus = new BusSystem(world, { pts: ROUTE, stops: STOPS });
  world.onUpdate.push((dt, dtSim) => world.bus.update(dt, dtSim));
  populate(world, save);
  world.anchors = { lamps: world.lampPos, park: { x: 5, z: -5 }, center: { x: 0, z: 0 } };
  return world;
}

function decorate(world, tier) {
  const rnd = rng(77), g = world.grid, P = world.props;
  world.lampPos = [];
  const lamp = (x, z) => { P.add('lamp', x, z, {}); g.blockCircle(x, z, 0.12, 1); world.lampPos.push([x, z]); };
  for (const x of [-8, -3, 2, 7]) { lamp(x, -9.7); lamp(x, 9.7); }
  for (const z of [-7, -3, 5, 8]) { lamp(-9.7, z); lamp(9.7, z); }
  for (const x of [-8, -1, 8]) lamp(x, -0.3);
  const tree = (x, z, k) => { if (!g.circleFree(x, z, 0.35) || g.isRoad(x, z) || g.ownerOf(x, z)) return; P.add(k || (rnd() > 0.5 ? 'oak' : 'blossom'), x, z, { ry: rnd() * 6, s: 0.9 + rnd() * 0.25 }); g.blockCircle(x, z, 0.3, 1); };
  // street trees + garden fence / hedges
  for (const x of [-6, 0.4, 4]) { tree(x, -9.6); tree(x, 9.5); }
  for (const z of [-5, 3, 7]) { tree(-9.6, z); tree(9.6, z); }
  // gardens: fence along the home front yard and mailbox
  for (let x = -9; x < -1; x++) if (x !== -6 && x !== -5) { P.add('fence', x + 0.5, -0.7, { ry: 0 }); g.blockRect(x + 0.5, -0.7, 1, 0.2, 1); }
  P.add('mailbox', -2.2, -0.8, { ry: 0.3 });
  for (let i = 0; i < 7; i++) P.add('flower', -8.4 + i * 1.0 + (i % 2) * 0.2, -1.4, { color: [0xff6b9a, 0xffd23f, 0xff9a3c, 0xffffff, 0xb36bff][i % 5] });
  tree(-9.4, -9.4, 'oak'); tree(-1.6, -9.3, 'blossom'); tree(0.6, -9.4, 'oak');
  // --- resource areas ---
  const N = world.nodes;
  const place = (kind, ax, az, bx, bz, count, o) => {
    let n = 0, tries = 0;
    while (n < count && tries++ < count * 30) {
      const x = ax + rnd() * (bx - ax), z = az + rnd() * (bz - az);
      const tx = Math.floor(x), tz = Math.floor(z);
      if (!world.groundAt(tx, tz) || isLake(tx, tz) || isLake(tx + 1, tz + 1) || isLake(tx - 1, tz - 1)) continue;
      if (!g.circleFree(x, z, 0.8) || g.isRoad(x, z) || g.ownerOf(x, z)) continue;
      if (world.nodes.list.some((q) => Math.hypot(q.x - x, q.z - z) < 1.5)) continue;
      N.add(kind, x, z, o && o());
      n++;
    }
  };
  const treeK = () => (rnd() > 0.45 ? 'tree' : 'pine');
  const half = HOME_TIERS[tier - 1].half;
  // north forest + rocks
  for (let i = 0; i < 16; i++) { const k = treeK(); place(k, -18.5, -18.5, 18.5, -12.8, 1, () => ({ blossom: k === 'tree' && rnd() > 0.6 })); }
  place('rock', 3, -18.5, 12, -13, 3); place('ore', 9, -18.5, 17, -14, 2);
  place('bush', -18.5, -18.5, 18.5, -13, 4); place('crate', -3, -18.5, 8, -13.5, 1);
  // west ring + south orchard
  place('tree', -18.8, -10.5, -12.8, -9.5, 2); place('tree', -18.8, 9.2, -12.8, 18.5, 4);
  place('fruit', -18, 12.8, -6, 18.4, 6); place('bush', -18, 12.8, -3, 18, 4);
  place('rock', 12.8, 8.5, 18.5, 12, 3); place('ore', -18, 14, -10, 18, 1); place('barrel', 6, 12.8, 12, 17, 1);
  place('tree', 12.8, -18, 18.4, -11, 3); place('pine', 12.8, 8.5, 18.4, 12.5, 2);
  for (let i = 0; i < 6; i++) place('flower', -17, 12.8, 11, 18, 4);
  place('flower', -18, -18, 18, -13, 6);
  // beach reeds near the lake
  P.add('bush', 12.4, 12.4, { s: 0.8 }); P.add('bush', 12.6, 18.6, { s: 0.7 });
  // expanded tiers: extra wilderness in the new ring
  if (tier >= 2) { place('tree', -half + 0.5, -half + 0.5, half - 0.5, -19.2, 14); place('rock', 19.2, -half, half - 0.5, half - 0.5, 6); place('ore', -half, 19.2, -19.2, half - 0.5, 3); place('fruit', -half, 19.2, half, half - 0.5, 5); }
  if (tier >= 3) { place('pine', -half + 0.5, -half + 0.5, half - 0.5, -23.2, 14); place('rock', 23.2, -half, half - 0.5, half - 0.5, 6); place('tree', -half, 23.2, half, half - 0.5, 10); }
}

// grow the plate (Residential Town / Modern City) and add wilderness to the new ring
export function expandHome(world, tier) {
  world.tier = tier;
  world.setLand(-MAXHALF, -MAXHALF, MAXHALF * 2, MAXHALF * 2, landFn(HOME_TIERS[tier - 1].half));
  const rnd = rng(900 + tier), g = world.grid, N = world.nodes, half = HOME_TIERS[tier - 1].half, inner = HOME_TIERS[tier - 2].half;
  const ring = (kind, count) => {
    let n = 0, tries = 0;
    while (n < count && tries++ < count * 40) {
      const side = Math.floor(rnd() * 4), t = -half + 0.8 + rnd() * (half * 2 - 1.6), d = inner + 0.8 + rnd() * (half - inner - 1.6);
      const x = side === 0 ? t : side === 1 ? t : side === 2 ? -half + 0.8 + (half - inner - 1.6) * rnd() : inner + 0.8 + rnd() * (half - inner - 1.6);
      const z = side === 0 ? -half + 0.8 + (half - inner - 1.6) * rnd() : side === 1 ? inner + 0.8 + rnd() * (half - inner - 1.6) : t;
      void d;
      if (!world.groundAt(Math.floor(x), Math.floor(z)) || !g.circleFree(x, z, 0.8) || g.isRoad(x, z) || g.ownerOf(x, z)) continue;
      if (N.list.some((q) => Math.hypot(q.x - x, q.z - z) < 1.5)) continue;
      N.add(kind, x, z, kind === 'tree' ? { blossom: rnd() > 0.6 } : undefined);
      n++;
    }
  };
  ring('tree', 12); ring('pine', 8); ring('rock', 6); ring('ore', 3); ring('fruit', 4); ring('bush', 6); ring('flower', 6);
}

function populate(world, save) {
  const G = world.G;
  world.npcs = new NPCManager(world);
  const homes = [...world.buildings.values()].filter((b) => b.type === 'house');
  const home = world.homeBuilding();
  const w1 = homes.find((b) => b !== home) || home, w2 = homes.filter((b) => b !== home)[1] || w1;
  const hid = home ? home.id : 0;
  const cafe = world.firstOfType('cafe'), grocery = world.firstOfType('grocery'), school = world.firstOfType('school');
  const hairs = PAL.hair;
  const defs = [
    { id: 'mum', name: 'Mum', role: 'family', gender: 'f', age: 27, followPlayer: true, homeId: hid, shirt: 'rose', hair: hairs[0], skin: 2 },
    { id: 'dad', name: 'Dad', role: 'family', gender: 'm', age: 30, followPlayer: true, homeId: hid, shirt: 'navy', hair: hairs[0], skin: 2, glasses: true },
    { id: 'granny', name: 'Granny Kamala', role: 'elder', gender: 'f', age: 72, homeId: w1.id, shirt: 'lilac', hair: hairs[6], skin: 2 },
    { id: 'tara', name: 'Tara', role: 'child', gender: 'f', age: 8, followPlayer: true, homeId: w2.id, shirt: 'sun', hair: hairs[1], skin: 3 },
    { id: 'veer', name: 'Veer', role: 'child', gender: 'm', age: 10, followPlayer: true, homeId: w2.id, shirt: 'mint', hair: hairs[0], skin: 1 },
    { id: 'rao', name: 'Mr. Rao', role: 'shopkeeper', gender: 'm', age: 45, homeId: w1.id, workId: grocery ? grocery.id : 0, shirt: 'cream', apron: true, hair: hairs[5], skin: 2 },
    { id: 'anil', name: 'Anil', role: 'shopkeeper', gender: 'm', age: 30, homeId: w2.id, workId: cafe ? cafe.id : 0, shirt: 'coral', apron: true, hair: hairs[0], skin: 3 },
    { id: 'iyer', name: 'Ms. Iyer', role: 'teacher', gender: 'f', age: 38, homeId: w1.id, workId: school ? school.id : 0, shirt: 'teal', hair: hairs[0], skin: 3, glasses: true },
    { id: 'dev', name: 'Dev', role: 'worker', gender: 'm', age: 28, homeId: w2.id, shirt: 'sky', hair: hairs[2], skin: 1 },
    { id: 'sana', name: 'Sana', role: 'nightowl', gender: 'f', age: 24, homeId: w1.id, shirt: 'red', hair: hairs[3], skin: 1 }
  ];
  const homeSpawn = (b) => { const d = b.doorWorld(1.2); return { x: d.x, z: d.z }; };
  for (const d of defs) {
    const b = world.buildings.get(d.homeId);
    if (b) Object.assign(d, homeSpawn(b));
    world.npcs.add(d);
  }
  void G; void save;
}

// new residents arrive when houses are built (called from build events)
export function spawnResidents(world, building) {
  const G = world.G, n = world.npcs;
  if (!n || n.list.length >= n.limit) return;
  const names = ['Asha', 'Rohan', 'Zoya', 'Kabir', 'Ira', 'Neel', 'Diya', 'Arjun', 'Maya', 'Samir', 'Leela', 'Ravi'];
  const roles = ['worker', 'child', 'worker', 'elder'];
  const count = building.type === 'apartment' ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(Math.random() * 1000);
    const role = roles[(r + i) % roles.length];
    const age = role === 'child' ? 6 + (r % 7) : role === 'elder' ? 64 + (r % 10) : 24 + (r % 25);
    const d = building.doorWorld(1.2);
    n.add({ id: 'res' + building.id + '_' + i, name: names[(r + building.id + i) % names.length], role, gender: r % 2 ? 'f' : 'm', age, homeId: building.id, x: d.x, z: d.z, shirt: ['sky', 'rose', 'mint', 'sun', 'lilac', 'coral'][(r + i) % 6], hair: PAL.hair[r % 7], skin: r % 5, followPlayer: role === 'child' });
  }
  void G;
}
