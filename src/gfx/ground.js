// Diorama plate (tile top quads with noise colour + soil sides), road/path meshes, water.
import * as THREE from 'three';
import { Batch, M, PAL } from './mat.js';
import { clamp, lerp } from '../core/util.js';

// ground tile types
export const GT = { NONE: 0, GRASS: 1, SAND: 2, SNOW: 3, ROCK: 4, CONCRETE: 5, DIRT: 6 };

function hash2(x, z) { let h = (x * 374761393 + z * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(lerp(hash2(xi, zi), hash2(xi + 1, zi), u), lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}

const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
const TYPE_COL = {
  [GT.GRASS]: [0x86c95e, 0x9ed46c, 0x74b84c],
  [GT.SAND]: [0xdfcc92, 0xead9a4, 0xcdb87c],
  [GT.SNOW]: [0xe3ebf3, 0xf1f6fa, 0xd0dbe7],
  [GT.ROCK]: [0x9fa5b0, 0xb0b6c0, 0x858b97],
  [GT.CONCRETE]: [0xa4aab4, 0xb3b8c1, 0x969ca7],
  [GT.DIRT]: [0x9a6b44, 0xa87850, 0x84583a]
};
function topColor(type, x, z, out) {
  const [a, b, c] = TYPE_COL[type] || TYPE_COL[GT.GRASS];
  const n1 = vnoise(x * 0.35, z * 0.35), n2 = vnoise(x * 1.7 + 9, z * 1.7 + 4);
  _c1.set(a);
  _c2.set(n1 > 0.5 ? b : c);
  _c1.lerp(_c2, Math.abs(n1 - 0.5) * 1.5);
  const k = 0.95 + n2 * 0.1;
  return out.copy(_c1).multiplyScalar(k);
}

class GeoBuilder {
  constructor() { this.p = []; this.c = []; this.n = []; }
  quad(a, b, c, d, ca, cb, cc, cd) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [v, col] of [[a, ca], [b, cb], [c, cc], [a, ca], [c, cc], [d, cd]]) {
      this.p.push(v[0], v[1], v[2]); this.c.push(col.r, col.g, col.b); this.n.push(nx, ny, nz);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// land: {x0, z0, W, D, gt: Uint8Array(W*D)} in tile units (tile (x0+i, z0+j)).
export function buildGround(land, depth = 1.5) {
  const { x0, z0, W, D, gt } = land;
  const at = (tx, tz) => (tx < x0 || tz < z0 || tx >= x0 + W || tz >= z0 + D ? 0 : gt[(tz - z0) * W + (tx - x0)]);
  const grass = new GeoBuilder(), other = new GeoBuilder();
  const soilTop = new THREE.Color(PAL.soil), soilBot = new THREE.Color(PAL.soilDark).multiplyScalar(0.8);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const tx = x0 + i, tz = z0 + j, t = gt[j * W + i];
    if (!t) continue;
    const gb = t === GT.GRASS ? grass : other;
    const A = [tx, 0, tz], B = [tx, 0, tz + 1], Cc = [tx + 1, 0, tz + 1], Dd = [tx + 1, 0, tz];
    const a = topColor(t, tx, tz, new THREE.Color()), b = topColor(t, tx, tz + 1, new THREE.Color()), c = topColor(t, tx + 1, tz + 1, new THREE.Color()), d = topColor(t, tx + 1, tz, new THREE.Color());
    gb.quad(A, B, Cc, Dd, a, b, c, d);
    // sides where the neighbour has no land
    const lip = a.clone().multiplyScalar(0.82);
    const sides = [
      [at(tx - 1, tz), [tx, 0, tz], [tx, 0, tz + 1]],
      [at(tx + 1, tz), [tx + 1, 0, tz + 1], [tx + 1, 0, tz]],
      [at(tx, tz - 1), [tx + 1, 0, tz], [tx, 0, tz]],
      [at(tx, tz + 1), [tx, 0, tz + 1], [tx + 1, 0, tz + 1]]
    ];
    for (const [nb, p0, p1] of sides) {
      if (nb) continue;
      const lipH = 0.14;
      // lip band then soil gradient
      other.quad([p0[0], 0, p0[2]], [p0[0], -lipH, p0[2]], [p1[0], -lipH, p1[2]], [p1[0], 0, p1[2]], lip, lip, lip, lip);
      other.quad([p0[0], -lipH, p0[2]], [p0[0], -depth, p0[2]], [p1[0], -depth, p1[2]], [p1[0], -lipH, p1[2]], soilTop, soilBot, soilBot, soilTop);
    }
  }
  const group = new THREE.Group();
  group.name = 'ground';
  const gm = new THREE.Mesh(grass.geometry(), M.ground);
  gm.receiveShadow = true;
  group.add(gm);
  if (other.p.length) {
    const om = new THREE.Mesh(other.geometry(), M.vc);
    om.receiveShadow = true; om.castShadow = true;
    group.add(om);
  }
  return group;
}

// roads: Map 'x,z' -> 'road' | 'path'; dashes: [{x,z,dir}] centre-line dashes (world coords)
export function buildRoads(roads, dashes = []) {
  const b = new Batch();
  const has = (x, z) => roads.has(x + ',' + z);
  for (const [k, type] of roads) {
    const [tx, tz] = k.split(',').map(Number);
    const isRoad = type === 'road';
    const cx = tx + 0.5, cz = tz + 0.5;
    const h = isRoad ? 0.06 : 0.045;
    const jitter = (hash2(tx, tz) - 0.5) * 0.05;
    const base = isRoad ? PAL.road : PAL.path;
    b.box(1.001, h, 1.001, new THREE.Color(base).multiplyScalar(1 + jitter), cx, 0, cz, 0, { ao: 0 });
    if (isRoad) {
      // curb strips along edges that don't connect to more road
      const cc = PAL.sidewalk;
      if (!has(tx - 1, tz)) b.box(0.12, 0.1, 1.001, cc, tx + 0.06, 0, cz, 0, { ao: 0 });
      if (!has(tx + 1, tz)) b.box(0.12, 0.1, 1.001, cc, tx + 0.94, 0, cz, 0, { ao: 0 });
      if (!has(tx, tz - 1)) b.box(1.001, 0.1, 0.12, cc, cx, 0, tz + 0.06, 0, { ao: 0 });
      if (!has(tx, tz + 1)) b.box(1.001, 0.1, 0.12, cc, cx, 0, tz + 0.94, 0, { ao: 0 });
    } else if (hash2(tx + 5, tz + 9) > 0.55) {
      b.box(0.28, 0.012, 0.2, 0xc9b88e, cx + (hash2(tx, tz + 3) - 0.5) * 0.4, h, cz + (hash2(tx + 2, tz) - 0.5) * 0.4, hash2(tx, tz), { ao: 0 });
    }
  }
  for (const d of dashes) b.box(d.dir === 'x' ? 0.5 : 0.1, 0.012, d.dir === 'x' ? 0.1 : 0.5, PAL.roadLine, d.x, 0.06, d.z, 0, { ao: 0 });
  const m = b.mesh(M.road, { cast: false });
  m.name = 'roads';
  return m;
}

export function buildWater(cx, cz, w, d, y = -0.5) {
  const g = new THREE.PlaneGeometry(w, d, 1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, M.water);
  m.position.set(cx, y, cz);
  m.receiveShadow = true;
  m.renderOrder = 1;
  m.name = 'water';
  return m;
}

// big rounded "sea slab" under island / coastal dioramas
export function buildSeaBase(cx, cz, w, d, y = -0.5) {
  const b = new Batch();
  b.rbox(w, 1.6, d, 0x2a8fb8, 0, -1.6 + y, 0, 0, { r: 0.4, ao: 0 });
  const m = b.mesh(M.vc, { cast: false });
  m.position.set(cx, 0, cz);
  return m;
}
export { clamp };
