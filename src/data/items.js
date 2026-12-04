// Resources, shop stock, selling prices, eating effects and wardrobe.
export const RES = {
  coins: { icon: '🪙', name: 'Coins' },
  wood: { icon: '🪵', name: 'Wood' },
  stone: { icon: '🪨', name: 'Stone' },
  brick: { icon: '🧱', name: 'Bricks' },
  metal: { icon: '⚙️', name: 'Metal' },
  mat: { icon: '📦', name: 'Materials' },
  veg: { icon: '🥕', name: 'Vegetables' },
  fruit: { icon: '🍎', name: 'Fruit' },
  food: { icon: '🍞', name: 'Groceries' },
  meal: { icon: '🍲', name: 'Meals' },
  seed: { icon: '🌱', name: 'Seeds' },
  deco: { icon: '🎀', name: 'Decor' },
  token: { icon: '🎟️', name: 'Festival tokens' },
  shell: { icon: '🐚', name: 'Seashells' },
  stamp: { icon: '🔖', name: 'World stamps' }
};
export const RES_ORDER = ['wood', 'stone', 'brick', 'metal', 'mat', 'veg', 'fruit', 'food', 'meal', 'seed', 'deco', 'shell', 'stamp'];
export const STORE_BASE = 40;

export const SELL = { wood: 2, stone: 2, brick: 4, metal: 6, mat: 8, veg: 2, fruit: 3, food: 3, meal: 9, deco: 12, shell: 5, stamp: 25 };

// eat: need effects
export const EAT = {
  fruit: { hunger: 14, fun: 3, hygiene: 0, label: 'Fresh fruit' },
  veg: { hunger: 8, fun: 0, hygiene: 0, label: 'Crunchy veggies' },
  food: { hunger: 24, fun: 2, hygiene: 0, label: 'Bread and milk' },
  meal: { hunger: 58, fun: 10, hygiene: 0, label: 'A home-cooked meal' }
};

export const SHOPS = {
  market: {
    name: 'Grocery Market', icon: '🛒',
    items: [
      { id: 'carrot', icon: '🥕', name: 'Carrots', give: { veg: 3 }, price: 6 },
      { id: 'tomato', icon: '🍅', name: 'Tomatoes', give: { veg: 3 }, price: 6 },
      { id: 'corn', icon: '🌽', name: 'Corn', give: { veg: 3 }, price: 7 },
      { id: 'apple', icon: '🍎', name: 'Apples', give: { fruit: 3 }, price: 6 },
      { id: 'banana', icon: '🍌', name: 'Bananas', give: { fruit: 3 }, price: 6 },
      { id: 'bread', icon: '🍞', name: 'Bread & milk', give: { food: 3 }, price: 8 },
      { id: 'seeds', icon: '🌱', name: 'Seed pack', give: { seed: 4 }, price: 8 },
      { id: 'umbrella', icon: '🌂', name: 'Umbrella', own: 'umbrella', price: 25 }
    ]
  },
  hardware: {
    name: 'Builder\'s Supplies', icon: '🔨',
    items: [
      { id: 'planks', icon: '🪵', name: 'Wood bundle', give: { wood: 5 }, price: 22 },
      { id: 'stoneb', icon: '🪨', name: 'Stone bundle', give: { stone: 5 }, price: 22 },
      { id: 'bricks', icon: '🧱', name: 'Brick pack', give: { brick: 5 }, price: 30 },
      { id: 'metalb', icon: '⚙️', name: 'Metal parts', give: { metal: 3 }, price: 36 },
      { id: 'mats', icon: '📦', name: 'Building materials', give: { mat: 3 }, price: 42 },
      { id: 'decor', icon: '🎀', name: 'Decor set', give: { deco: 2 }, price: 30 }
    ]
  },
  clothes: {
    name: 'Clothes & Toys', icon: '👕',
    items: [
      { id: 'sh_rose', icon: '👚', name: 'Rose top', shirt: 'rose', price: 30 },
      { id: 'sh_mint', icon: '👕', name: 'Mint tee', shirt: 'mint', price: 30 },
      { id: 'sh_sun', icon: '🟡', name: 'Sunny top', shirt: 'sun', price: 30 },
      { id: 'sh_lilac', icon: '💜', name: 'Lilac top', shirt: 'lilac', price: 35 },
      { id: 'sh_navy', icon: '🔵', name: 'Navy shirt', shirt: 'navy', price: 40 },
      { id: 'hat_cap', icon: '🧢', name: 'Red cap', hat: 'cap', price: 25 },
      { id: 'hat_straw', icon: '👒', name: 'Straw hat', hat: 'straw', price: 25 },
      { id: 'hat_crown', icon: '👑', name: 'Crown', hat: 'crown', price: 90 },
      { id: 'toy_bear', icon: '🧸', name: 'Teddy bear', toy: 'bear', price: 30 },
      { id: 'toy_ball', icon: '⚽', name: 'Ball', toy: 'ball', price: 20 },
      { id: 'toy_train', icon: '🚂', name: 'Toy train', toy: 'train', price: 45 }
    ]
  },
  festival: { name: 'Festival Stall', icon: '🎪', items: [] }
};

export const SHIRT_NAMES = { sky: 'Sky blue', rose: 'Rose', mint: 'Mint', sun: 'Sunny', lilac: 'Lilac', coral: 'Coral', navy: 'Navy', cream: 'Cream', red: 'Red', teal: 'Teal' };
export const TOYS = { bear: { icon: '🧸', name: 'Teddy bear' }, ball: { icon: '⚽', name: 'Ball' }, train: { icon: '🚂', name: 'Toy train' }, blocks: { icon: '🧩', name: 'Toy blocks' } };
