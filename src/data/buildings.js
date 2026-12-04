// Building catalog (data-driven: add an entry + a generator in gfx/buildings.js to add a new building type).
// cost: coins + resources. time: seconds of construction. stage: minimum life stage. lvl: minimum city level.
// hours: shop opening hours per day type (see sim/schedule.js). enter: has a walkable cutaway interior.
const H = (wk, sa, su) => ({ weekday: wk, saturday: sa, sunday: su });

export const CATS = [
  { id: 'home', name: 'Homes', icon: '🏠' },
  { id: 'shop', name: 'Shops', icon: '🛒' },
  { id: 'civic', name: 'Public', icon: '🏥' },
  { id: 'fun', name: 'Parks & Fun', icon: '🌳' },
  { id: 'industry', name: 'Industry', icon: '🏭' },
  { id: 'transport', name: 'Transport', icon: '🚆' },
  { id: 'decor', name: 'Decor', icon: '🌸' },
  { id: 'road', name: 'Roads', icon: '🛣️' }
];

export const BUILDINGS = {
  // ---- homes ----
  house: { name: 'Family House', icon: '🏠', cat: 'home', w: 8, d: 6, cost: { coins: 150, wood: 8, brick: 6 }, time: 40, stage: 3, lvl: 1, score: 4, pop: 4, enter: true, hours: 'always', desc: 'A cosy home with a bed, kitchen, bathroom and living room.' },
  apartment: { name: 'Apartment Block', icon: '🏢', cat: 'home', w: 5, d: 5, cost: { coins: 420, brick: 12, mat: 6, metal: 4 }, time: 60, stage: 3, lvl: 3, score: 9, pop: 10, hours: 'always', desc: 'Tall and narrow: lots of neighbours.' },
  // ---- shops ----
  grocery: { name: 'Grocery Market', icon: '🛒', cat: 'shop', w: 9, d: 6, cost: { coins: 220, wood: 10, brick: 8 }, time: 50, stage: 3, lvl: 1, score: 5, income: { coins: 5 }, kind: 'outdoor', enter: true, shop: 'market', hours: H([7, 21], [7, 22], [8, 14]), work: 'serve', desc: 'Fresh food and everyday necessities. Earns coins for you.' },
  supermarket: { name: 'Supermarket', icon: '🏬', cat: 'shop', w: 11, d: 7, cost: { coins: 650, brick: 16, mat: 8, metal: 6 }, time: 75, stage: 4, lvl: 3, score: 12, income: { coins: 12 }, kind: 'indoor', enter: true, shop: 'market', hours: H([8, 22], [8, 22], [9, 20]), work: 'serve', desc: 'Everything under one roof.' },
  cafe: { name: 'Corner Café', icon: '☕', cat: 'shop', w: 6, d: 5, cost: { coins: 190, wood: 8, brick: 4 }, time: 40, stage: 3, lvl: 1, score: 4, income: { coins: 4 }, kind: 'indoor', enter: true, eat: 'cafe', hours: H([7, 22], [8, 23], [9, 21]), work: 'serve', desc: 'Warm drinks and snacks. Busy when it rains.' },
  restaurant: { name: 'Restaurant', icon: '🍽️', cat: 'shop', w: 8, d: 6, cost: { coins: 340, wood: 10, brick: 10, mat: 3 }, time: 60, stage: 3, lvl: 2, score: 7, income: { coins: 8 }, kind: 'indoor', enter: true, eat: 'restaurant', hours: H([11, 23], [11, 24], [11, 22]), work: 'cook', desc: 'Sit-down meals, open late.' },
  mall: { name: 'Shopping Mall', icon: '🛍️', cat: 'shop', w: 12, d: 8, cost: { coins: 1300, brick: 20, mat: 12, metal: 10 }, time: 90, stage: 4, lvl: 4, score: 18, income: { coins: 18 }, kind: 'indoor', shop: 'clothes', shop2: 'hardware', hours: H([10, 22], [10, 22], [10, 21]), work: 'serve', desc: 'Clothes, toys and builder\'s supplies.' },
  // ---- public ----
  school: { name: 'School', icon: '🏫', cat: 'civic', w: 10, d: 7, cost: { coins: 520, brick: 16, wood: 10, mat: 6 }, time: 70, stage: 4, lvl: 2, score: 10, school: true, hours: H([8, 15], null, null), desc: 'Children learn here on weekdays.' },
  college: { name: 'College', icon: '🎓', cat: 'civic', w: 11, d: 8, cost: { coins: 950, brick: 24, mat: 12, metal: 6 }, time: 90, stage: 4, lvl: 4, score: 16, school: true, hours: H([9, 17], null, null), desc: 'Higher learning for young adults.' },
  clinic: { name: 'Clinic', icon: '🩺', cat: 'civic', w: 6, d: 5, cost: { coins: 320, brick: 10, mat: 4 }, time: 45, stage: 3, lvl: 2, score: 6, heal: true, hours: H([8, 20], [8, 14], [9, 13]), desc: 'Check-ups restore energy and hygiene.' },
  hospital: { name: 'Hospital', icon: '🏥', cat: 'civic', w: 10, d: 7, cost: { coins: 820, brick: 20, mat: 10, metal: 6 }, time: 85, stage: 4, lvl: 3, score: 14, heal: true, hours: 'always', desc: 'Always open. Full recovery.' },
  // ---- parks & fun ----
  park: { name: 'Park', icon: '🌳', cat: 'fun', w: 8, d: 8, cost: { coins: 120, wood: 4, stone: 4 }, time: 25, stage: 2, lvl: 1, score: 4, fun: true, walk: true, desc: 'Benches, trees and a fountain. Great for relaxing.' },
  playground: { name: 'Playground', icon: '🛝', cat: 'fun', w: 6, d: 6, cost: { coins: 100, wood: 8, metal: 2 }, time: 30, stage: 2, lvl: 1, score: 3, fun: true, walk: true, desc: 'Swings, slide and seesaw.' },
  farm: { name: 'Farm Plots', icon: '🌾', cat: 'fun', w: 6, d: 4, cost: { coins: 80, wood: 4 }, time: 20, stage: 2, lvl: 1, score: 2, farm: true, walk: true, desc: 'Plant seeds, water, and harvest vegetables.' },
  // ---- industry ----
  factory: { name: 'Factory', icon: '🏭', cat: 'industry', w: 10, d: 7, cost: { coins: 460, brick: 14, metal: 8, mat: 4 }, time: 70, stage: 4, lvl: 3, score: 12, income: { brick: 2, metal: 1 }, kind: 'indoor', hours: H([8, 18], [8, 13], null), work: 'sort', desc: 'Produces bricks and metal over time.' },
  warehouse: { name: 'Warehouse', icon: '📦', cat: 'industry', w: 8, d: 6, cost: { coins: 260, wood: 12, brick: 6, metal: 2 }, time: 45, stage: 3, lvl: 1, score: 5, storage: 60, hours: H([8, 18], [8, 13], null), work: 'sort', desc: 'Raises how much of each resource you can carry.' },
  // ---- transport ----
  terminal: { name: 'Bus Terminal', icon: '🚌', cat: 'transport', w: 7, d: 4, cost: { coins: 220, brick: 6, metal: 3 }, time: 35, stage: 3, lvl: 1, score: 5, bus: true, hours: 'always', desc: 'More bus stops, more buses.' },
  station: { name: 'Railway Station', icon: '🚉', cat: 'transport', w: 10, d: 5, cost: { coins: 420, brick: 12, wood: 8, metal: 6 }, time: 60, stage: 3, lvl: 2, score: 8, travel: 'train', hours: 'always', desc: 'Board trains to other cities.' },
  harbour: { name: 'Harbour', icon: '⚓', cat: 'transport', w: 10, d: 6, cost: { coins: 900, wood: 20, brick: 10, metal: 8 }, time: 80, stage: 4, lvl: 3, score: 12, travel: 'ship', waterfront: true, hours: 'always', desc: 'Must touch the water. Ships sail to coasts and islands.' },
  airport: { name: 'Airport', icon: '✈️', cat: 'transport', w: 14, d: 9, cost: { coins: 2500, brick: 30, mat: 20, metal: 20 }, time: 120, stage: 4, lvl: 5, score: 25, travel: 'plane', hours: 'always', desc: 'Fly to distant countries.' },
  // ---- decor (instant) ----
  tree: { name: 'Tree', icon: '🌳', cat: 'decor', w: 1, d: 1, cost: { coins: 8 }, time: 2, stage: 1, score: 0.3, decor: 'oak', block: 0.35 },
  pine: { name: 'Pine', icon: '🌲', cat: 'decor', w: 1, d: 1, cost: { coins: 8 }, time: 2, stage: 1, score: 0.3, decor: 'pine', block: 0.35 },
  flowers: { name: 'Flower bed', icon: '🌷', cat: 'decor', w: 2, d: 1, cost: { coins: 10 }, time: 2, stage: 1, score: 0.3, decor: 'flowers', block: 0 },
  bench: { name: 'Bench', icon: '🪑', cat: 'decor', w: 2, d: 1, cost: { coins: 6, wood: 2 }, time: 2, stage: 1, score: 0.3, decor: 'bench', block: 0.4, sit: true },
  lamp: { name: 'Street lamp', icon: '💡', cat: 'decor', w: 1, d: 1, cost: { coins: 14, metal: 1 }, time: 2, stage: 1, score: 0.4, decor: 'lamp', block: 0.12 },
  fence: { name: 'Fence', icon: '🚧', cat: 'decor', w: 1, d: 1, cost: { wood: 1 }, time: 1, stage: 1, score: 0.1, decor: 'fence', block: 0.5 },
  fountain: { name: 'Fountain', icon: '⛲', cat: 'decor', w: 2, d: 2, cost: { coins: 70, stone: 6 }, time: 8, stage: 2, lvl: 1, score: 2, decor: 'fountain', block: 0.85, fun: true }
};

export const BUILD_ORDER = Object.keys(BUILDINGS);
export const DECOR_IDS = BUILD_ORDER.filter((k) => BUILDINGS[k].decor);

// city level thresholds (score points)
export const CITY_LEVELS = [0, 12, 30, 60, 100, 160, 240, 340, 470, 640];
export function cityLevelOf(score) { let l = 1; for (let i = 0; i < CITY_LEVELS.length; i++) if (score >= CITY_LEVELS[i]) l = i + 1; return l; }

export function canAfford(inv, cost, mul = 1) {
  for (const k in cost) if ((inv[k] || 0) < Math.ceil(cost[k] * mul)) return false;
  return true;
}
