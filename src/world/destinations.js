// The 7 destination dioramas (locations 4-10): hand-laid miniature layouts built with the same world / building / node kit.
import * as THREE from 'three';
import { World } from './world.js';
import { Nodes } from './nodes.js';
import { NPCManager } from './npc.js';
import { GT } from '../gfx/ground.js';
import { makeLandmark, makeBridge } from '../gfx/landmarks.js';
import { Batch, M, PAL } from '../gfx/mat.js';
import { rng } from '../core/util.js';

const NAMES = ['Mina', 'Jack', 'Lena', 'Omar', 'Yuki', 'Pablo', 'Sofia', 'Chen', 'Ivy', 'Noor', 'Theo', 'Asha'];

function create(G, d, R, landFn, extra = {}) {
  const def = { id: d.id, name: d.name, seed: d.n * 13 + 5, depth: 1.5, waterY: -0.55, sea: !!extra.sea, isWater: extra.isWater, mode: d.mode, R: R + 3, dest: d };
  G.interact.scope = 'dest';
  const w = new World(G, def);
  w.setLand(-R, -R, R * 2, R * 2, landFn);
  w.nodes = new Nodes(w);
  w.anchors = { lamps: [], park: { x: 0, z: 0 }, center: { x: 0, z: 0 } };
  w.npcs = new NPCManager(w);
  w.R = R;
  return w;
}
const inPlate = (R) => (x, z) => x >= -R && x < R && z >= -R && z < R;
function road(w, x0, z0, x1, z1, type = 'road') { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.addRoad(x, z, type); }
function dashesH(w, z, x0, x1) { for (let x = x0; x <= x1; x += 2) w.dashes.push({ x: x + 0.5, z, dir: 'x' }); }
function dashesV(w, x, z0, z1) { for (let z = z0; z <= z1; z += 2) w.dashes.push({ x, z: z + 0.5, dir: 'z' }); }
function hub(w, type, tx, tz, rot = 0) { const b = w.addBuilding(type, tx, tz, rot, { fixed: true, seed: 5 }); w.hub = b; return b; }
function bld(w, type, tx, tz, rot = 0, seed) { return w.addBuilding(type, tx, tz, rot, { fixed: true, seed: seed || (tx * 7 + tz * 13 + 9) }); }
function scatter(w, kind, x0, z0, x1, z1, n, o) {
  const g = w.grid, rnd = w.rnd;
  let placed = 0, tries = 0;
  while (placed < n && tries++ < n * 40) {
    const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0);
    if (!w.groundAt(Math.floor(x), Math.floor(z)) || !g.circleFree(x, z, 0.8) || g.isRoad(x, z) || g.ownerOf(x, z)) continue;
    if (w.nodes.list.some((q) => Math.hypot(q.x - x, q.z - z) < 1.4)) continue;
    if (o && o.avoid && o.avoid(x, z)) continue;
    w.nodes.add(kind, x, z, o && o.opts ? o.opts() : undefined);
    placed++;
  }
}
function deco(w, kind, x, z, o = {}) { const h = w.props.add(kind, x, z, { ry: o.ry ?? w.rnd() * 6, s: o.s || 1, color: o.color }); if (o.block) w.grid.blockCircle(x, z, o.block, 1); return h; }
function decoScatter(w, kind, x0, z0, x1, z1, n, o = {}) {
  let placed = 0, tries = 0;
  while (placed < n && tries++ < n * 40) {
    const x = x0 + w.rnd() * (x1 - x0), z = z0 + w.rnd() * (z1 - z0);
    if (!w.groundAt(Math.floor(x), Math.floor(z)) || !w.grid.circleFree(x, z, 0.6) || w.grid.isRoad(x, z) || w.grid.ownerOf(x, z)) continue;
    deco(w, kind, x, z, o); placed++;
  }
}
function lamp(w, x, z) { deco(w, 'lamp', x, z, { block: 0.12, ry: 0 }); w.anchors.lamps.push([x, z]); }
function tourists(w, n) {
  const hairs = PAL.hair, shirts = ['sky', 'rose', 'mint', 'sun', 'lilac', 'coral', 'teal', 'red'];
  for (let i = 0; i < n; i++) {
    const p = w.grid.randomFree(w.rnd, 80, 0.7);
    if (!p) continue;
    w.npcs.add({ id: 'tr' + i, name: NAMES[(i + w.def.dest.n) % NAMES.length], role: 'worker', gender: i % 2 ? 'f' : 'm', age: 22 + ((i * 7) % 30), x: p[0], z: p[1], homeId: 0, shirt: shirts[i % shirts.length], hair: hairs[i % 7], skin: i % 5 });
  }
}
function landmark(w, kind, x, z, label, key, o = {}) {
  const G = w.G, lm = makeLandmark(kind, o);
  lm.group.position.set(x, 0, z);
  lm.group.rotation.y = o.ry || 0;
  lm.group.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } });
  w.group.add(lm.group);
  w.grid.blockCircle(x, z, lm.radius * 0.85, 1);
  if (lm.anim) w.onUpdate.push((dt) => lm.anim(dt));
  if (lm.group.userData.winMat) w.onUpdate.push(() => { lm.group.userData.winMat.emissiveIntensity = Math.max(0.05, G.sky.night * 1.5); });
  if (key) {
    const it = G.interact.add({
      owner: w, x, z: z + lm.radius + 0.6, r: 1.8, kind: 'landmark', tapY: Math.min(lm.height, 3),
      label: () => (G.save.travel.lm[w.def.id + key] ? '✔ ' + label : 'Visit ' + label), icon: o.stamp ? '🔖' : '📸', pri: 2, showDisabled: true, enabled: () => true,
      run: () => G.travel.special(o.stamp ? 'stamp' : 'landmark', w.def.id + key, label)
    });
    void it;
  }
  return lm;
}
function skyscraper(w, x, z, h, color) { return landmark(w, 'skyscraper', x, z, '', null, { w: 2.4 + (h % 3) * 0.3, d: 2.4, h, color, spire: h > 11 }); }
function shells(w, n, x0, z0, x1, z1) {
  let k = 0, tries = 0;
  while (k < n && tries++ < 200) {
    const x = x0 + w.rnd() * (x1 - x0), z = z0 + w.rnd() * (z1 - z0);
    if (!w.groundAt(Math.floor(x), Math.floor(z)) || !w.grid.circleFree(x, z, 0.4) || w.grid.ownerOf(x, z)) continue;
    w.nodes.pickups.spawn('shell', 1, x, z, { still: true, life: 1e9, y: 0.25 }); k++;
  }
}
function finish(w, d) {
  w.rebuildRoads();
  tourists(w, d.n >= 8 ? 6 : 4);
  const sp = w.hub ? w.hub.spotWorld('travel') : null;
  const door = w.hub ? w.hub.doorWorld(1.2) : { x: 0, z: 0 };
  const g = w.grid;
  const f = g.nearestFree(sp ? sp.x : door.x, sp ? sp.z + 0.4 : door.z, 6, 0.25) || [0, 0];
  w.spawn = { x: f[0], z: f[1] };
  return w;
}

// ---------------------------------------------------------------------------------------------
const BUILD = {
  industrial(G, d) {
    const R = 15;
    const w = create(G, d, R, (x, z) => (inPlate(R)(x, z) ? ((x * 7 + z * 3) % 11 === 0 ? GT.ROCK : GT.CONCRETE) : 0));
    road(w, -15, -1, 14, 0); road(w, -1, -15, 0, 14); dashesH(w, 0, -14, 13); dashesV(w, 0, -14, 13);
    bld(w, 'factory', -14, -13, 0); bld(w, 'factory', 3, -13, 0); bld(w, 'warehouse', -14, 2, 0); bld(w, 'warehouse', 6, 2, 0);
    hub(w, 'station', -5, 9, 0);
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3], [-7, -2], [7, -2]]) lamp(w, x, z);
    scatter(w, 'ore', -14, -14, 14, 14, 5); scatter(w, 'rock', -14, -14, 14, 14, 4); scatter(w, 'crate', -14, -14, 14, 14, 4); scatter(w, 'barrel', -14, -14, 14, 14, 4);
    decoScatter(w, 'bricks', -14, -14, 14, 8, 6, { block: 0.4 }); decoScatter(w, 'crate', -14, -14, 14, 14, 5, { block: 0.35 });
    scatter(w, 'tree', -14, 10, 14, 14.5, 4);
    return finish(w, d);
  },
  coastal(G, d) {
    const R = 14, isWater = (x, z) => z >= 8 && z < R && x >= -R && x < R;
    const w = create(G, d, R, (x, z) => (x >= -R && x < R && z >= -R && z < 8 ? (z >= 2 || Math.abs(x) > 11 ? GT.SAND : GT.GRASS) : 0), { sea: true, isWater });
    road(w, -14, -6, 13, -5); road(w, -1, -14, 0, 1); dashesH(w, -5, -13, 12);
    hub(w, 'harbour', -5, 2, 0);
    bld(w, 'cafe', 6, -4, 0); bld(w, 'cafe', -12, -4, 0); bld(w, 'house', -13, -13, 0); bld(w, 'house', -2, -13, 0);
    landmark(w, 'lighthouse', 11.5, 4, 'the Lighthouse', 'lh');
    for (const [x, z] of [[-8, -3], [8, -3], [-3, -4.5], [3, -4.5]]) lamp(w, x, z);
    scatter(w, 'palm', -13, 1, 13, 7, 9); scatter(w, 'bush', -13, -14, 13, 1, 5); scatter(w, 'flower', -13, -14, 13, 1, 8); scatter(w, 'tree', -13, -14, 13, -8, 5);
    shells(w, 9, -13, 2.5, 13, 7.4);
    for (const x of [-9, 9]) deco(w, 'tent', x, 5.5, { ry: 0, block: 0.7 });
    return finish(w, d);
  },
  island(G, d) {
    const R = 15;
    const rects = [[-6, -5, 6, 6], [-15, -3, -9, 3], [9, -4, 15, 2], [-3, -14, 3, -8], [-9, -1, -6, 1], [6, -1, 9, 1], [-1, -8, 1, -5]];
    const land = (x, z) => rects.some((r) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3]);
    const w = create(G, d, R, (x, z) => (land(x, z) ? (Math.abs(x) > 8 && z > -1 && z < 1 ? GT.SAND : GT.SAND) : 0), { sea: true, isWater: (x, z) => inPlate(R)(x, z) && !land(x, z) });
    // bridges
    for (const [x, z, bw, bd] of [[-7.5, 0, 3, 2], [7.5, 0, 3, 2], [0, -6.5, 2, 3]]) { const m = makeBridge(bw, bd); m.position.set(x, 0.0, z); w.group.add(m); }
    hub(w, 'harbour', -5, 0, 0);
    bld(w, 'cafe', -15, -2, 0); bld(w, 'cafe', 9, -3, 0); bld(w, 'farm', -3, -13, 0);
    for (const [x, z] of [[-3, -2], [3, -2], [-12, 3.2], [12, 2.4]]) lamp(w, x, z);
    scatter(w, 'palm', -5.5, -4.5, 5.5, -0.5, 4); scatter(w, 'palm', -14.5, -2.5, -9.5, 3, 3); scatter(w, 'palm', 9.5, -3.5, 14.5, 2, 3); scatter(w, 'palm', -2.5, -13.5, 2.5, -9, 2);
    scatter(w, 'fruit', -5.5, -4.5, 5.5, 0, 2); scatter(w, 'fruit', 9.5, -3.5, 14.5, 2, 2); scatter(w, 'bush', -14.5, -3, 14.5, 3, 5); scatter(w, 'flower', -14.5, -3, 14.5, 5, 6);
    shells(w, 4, -5.5, -4.5, 5.5, 5.5);
    return finish(w, d);
  },
  mountain(G, d) {
    const R = 14;
    const w = create(G, d, R, (x, z) => (inPlate(R)(x, z) ? ((x * 3 + z * 5) % 9 === 0 ? GT.ROCK : GT.SNOW) : 0));
    road(w, -14, 0, 13, 1); road(w, -1, -14, 0, 13); dashesH(w, 1, -13, 12);
    hub(w, 'station', -5, 8, 0);
    bld(w, 'house', -13, -12, 0, 3); bld(w, 'house', -4, -12, 0, 8); bld(w, 'house', 5, -12, 0, 12); bld(w, 'cafe', 5, 3, 0, 6);
    for (const [x, z] of [[-6, 2.4], [6, 2.4], [-2.4, -6], [2.6, -6]]) lamp(w, x, z);
    // backdrop peaks
    for (const [x, z, s] of [[-9, -17.5, 1.6], [2, -19, 2.1], [12, -17.5, 1.5]]) { const b = new Batch(); b.cone(4 * s, 7 * s, 0x8f98a6, x, -1, z, { seg: 7, ao: 0.2, fall: 3 }); b.cone(2.2 * s, 3 * s, 0xf4f8fb, x, 4.6 * s - 1, z, { seg: 7, ao: 0 }); const m = b.mesh(M.vc); w.group.add(m); }
    scatter(w, 'pine', -14, -14, 14, -6, 12); scatter(w, 'pine', -14, 3, 14, 7, 6); scatter(w, 'pine', -14, 8, -6, 14, 5); scatter(w, 'pine', 6, 8, 14, 14, 6);
    scatter(w, 'rock', -14, -14, 14, 14, 9); scatter(w, 'ore', -14, -14, 14, 14, 4); scatter(w, 'bush', -14, -14, 14, 14, 4);
    return finish(w, d);
  },
  international(G, d) {
    const R = 15;
    const w = create(G, d, R, (x, z) => (inPlate(R)(x, z) ? (Math.abs(x) < 6 && z > -7 && z < 5 ? GT.CONCRETE : GT.GRASS) : 0));
    road(w, -12, -3, 12, -3, 'path'); road(w, 0, -12, 0, 4, 'path'); road(w, -6, -7, 5, -7, 'path'); road(w, -6, 4, 5, 4, 'path');
    hub(w, 'airport', -7, 5, 0);
    bld(w, 'cafe', -13, -5, 0, 4); bld(w, 'cafe', 7, -5, 0, 5);
    landmark(w, 'tower', -9, -9, 'the Iron Tower', 'tower'); landmark(w, 'clock', 9, -9, 'the Clock Tower', 'clock');
    landmark(w, 'pagoda', -11, 3, 'the Pagoda', 'pagoda'); landmark(w, 'windmill', 11, 3, 'the Windmill', 'windmill'); landmark(w, 'pyramid', 0, -12, 'the Pyramid', 'pyramid', { ry: 0.3 });
    for (const [x, z] of [[-4, -2], [4, -2], [-4, -6], [4, -6], [-4, 3], [4, 3]]) lamp(w, x, z);
    for (const [x, z, ry] of [[-2, -5, 0], [2, -5, 0], [-2, 1, Math.PI], [2, 1, Math.PI]]) deco(w, 'bench', x, z, { ry, block: 0.4 });
    decoScatter(w, 'oak', -14, -14, 14, 4, 12, { block: 0.3 }); decoScatter(w, 'blossom', -14, -14, 14, 4, 6, { block: 0.3 }); decoScatter(w, 'flower', -14, -14, 14, 4, 14);
    scatter(w, 'bush', -14, -14, 14, 4, 5); scatter(w, 'crate', -14, -14, 14, 4, 2);
    return finish(w, d);
  },
  mega(G, d) {
    const R = 17;
    const w = create(G, d, R, (x, z) => (inPlate(R)(x, z) ? GT.CONCRETE : 0));
    road(w, -17, -1, 16, 0); road(w, -1, -17, 0, 7); road(w, -9, -17, -8, 7); road(w, 8, -17, 9, 7); dashesH(w, 0, -16, 15); dashesV(w, 0, -16, 6);
    hub(w, 'airport', -7, 8, 0);
    bld(w, 'supermarket', -17, 1, 0, 11); bld(w, 'cafe', 2, 2, 0, 2); bld(w, 'cafe', 10, 2, 0, 9);
    const cols = [0x8fa6c4, 0xa8b8d0, 0x7a92b4, 0xb4c0d4, 0x6f86a8];
    const pos = [[-14, -13, 12], [-5, -13, 9], [4, -13, 13], [12, -13, 8], [-14, -5, 8], [-5, -5, 14], [4, -5, 10], [12, -5, 12], [-14, 6, 7], [14, 5, 9]];
    pos.forEach(([x, z, hh], i) => skyscraper(w, x, z, hh, cols[i % 5]));
    // elevated highway
    { const b = new Batch(); b.rbox(34, 0.3, 1.8, 0x5d6572, 0, 3.2, -9.5, 0, { r: 0.05, ao: 0 }); for (let i = 0; i < 9; i++) b.box(0.05, 0.02, 0.5, PAL.roadLine, -15 + i * 4, 3.52, -9.5, 0, { ao: 0 }); b.rbox(34, 0.4, 0.1, 0xd8d8dc, 0, 3.5, -8.65, 0, { r: 0.02, ao: 0 }); b.rbox(34, 0.4, 0.1, 0xd8d8dc, 0, 3.5, -10.35, 0, { r: 0.02, ao: 0 }); for (let i = 0; i < 9; i++) b.cyl(0.3, 0.38, 3.2, 0xa8aeb8, -15 + i * 4, 0, -9.5, { seg: 8, ao: 0.2 }); w.group.add(b.mesh(M.vc)); }
    for (const [x, z, c] of [[-3, -2, 0xff3d8a], [3, 2.5, 0x35c6f4], [-12, 2, 0xffd23f], [14, 2.5, 0x7bdc5a]]) landmark(w, 'neon', x, z, '', null, { color: c });
    for (const [x, z] of [[-4, 1.6], [4, -1.6], [-12, 3], [12, -1.6], [-7, 6], [7, 6]]) lamp(w, x, z);
    // city coins on the streets
    let k = 0, tries = 0;
    while (k < 12 && tries++ < 300) { const x = -16 + w.rnd() * 32, z = -2 + w.rnd() * 8; if (!w.grid.circleFree(x, z, 0.4) || w.grid.ownerOf(x, z)) continue; w.nodes.pickups.spawn('coins', 1, x, z, { still: true, life: 1e9, y: 0.4 }); k++; }
    scatter(w, 'crate', -16, 2, 16, 7, 2); scatter(w, 'barrel', -16, 2, 16, 7, 2);
    return finish(w, d);
  },
  global(G, d) {
    const R = 14;
    const w = create(G, d, R, (x, z) => (inPlate(R)(x, z) ? (x < 0 && z < 0 ? GT.SNOW : x >= 0 && z < 0 ? GT.SAND : x < 0 && z >= 0 ? GT.GRASS : GT.CONCRETE) : 0), { sea: true, isWater: (x, z) => !(inPlate(R)(x, z)) });
    road(w, -12, -1, 12, -1, 'path'); road(w, 0, -12, 0, 3, 'path');
    hub(w, 'airport', -7, 4, 0);
    landmark(w, 'globe', 0, -3.5, 'the Globe', 'globe', { stamp: true });
    landmark(w, 'igloo', -9, -8, 'the Igloo', 'igloo', { stamp: true }); landmark(w, 'pyramid', 9, -8, 'the Pyramid', 'pyramid', { stamp: true });
    landmark(w, 'windmill', -11, 1.5, 'the Windmill', 'windmill', { stamp: true }); landmark(w, 'pagoda', 11, 1.5, 'the Pagoda', 'pagoda', { stamp: true });
    landmark(w, 'tower', 0, -12, 'the Iron Tower', 'tower', { stamp: true });
    for (const [x, z] of [[-3, -1.8], [3, -1.8], [-4, 2.8], [4, 2.8]]) lamp(w, x, z);
    scatter(w, 'pine', -13, -13, -1, -1, 7); scatter(w, 'palm', 1, -13, 13, -1, 6); scatter(w, 'tree', -13, 0, -1, 4, 5); scatter(w, 'fruit', -13, 0, -1, 4, 2); scatter(w, 'flower', -13, 0, -1, 13, 6);
    scatter(w, 'rock', 1, 0, 13, 13, 4); scatter(w, 'crate', 1, 0, 13, 13, 2);
    return finish(w, d);
  }
};

export function buildDestination(G, d) {
  const fn = BUILD[d.id];
  if (!fn) throw new Error('no destination ' + d.id);
  return fn(G, d);
}
void THREE; void rng;
