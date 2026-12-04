// The 10-location world ladder. Locations 1-3 are growth tiers of your home city; 4-10 are destinations reached by train, ship or plane.
export const HOME_TIERS = [
  { n: 1, name: 'Small Village', icon: '🏡', half: 19, desc: 'Where your story begins.' },
  { n: 2, name: 'Residential Town', icon: '🏘️', half: 23, lvl: 3, stage: 2, cost: { coins: 600, wood: 15, brick: 10 }, desc: 'More land, more neighbours and apartments.' },
  { n: 3, name: 'Modern City', icon: '🏙️', half: 27, lvl: 5, stage: 3, cost: { coins: 1800, brick: 30, mat: 12 }, desc: 'Malls, hospitals and a big skyline.' }
];

export const DESTS = [
  { id: 'industrial', n: 4, name: 'Industrial City', icon: '🏭', mode: 'train', stage: 3, fare: 20, minutes: 'short', needs: 'station', desc: 'Smoking chimneys, cranes and rail yards. Great for bricks and metal.', color: 0xb9b3a8, res: ['metal', 'brick', 'stone'], challenge: { text: 'Collect 8 metal', res: 'metal', n: 8, reward: { coins: 120, mat: 4 } } },
  { id: 'coastal', n: 5, name: 'Coastal City', icon: '🏖️', mode: 'ship', stage: 4, fare: 35, needs: 'harbour', desc: 'Sandy beaches, a lighthouse and seaside cafés.', color: 0xf0dfae, res: ['wood', 'fruit', 'food'], challenge: { text: 'Collect 6 seashells', res: 'shell', n: 6, reward: { coins: 140, deco: 3 } } },
  { id: 'island', n: 6, name: 'Island World', icon: '🏝️', mode: 'ship', stage: 4, fare: 45, needs: 'harbour', desc: 'Tiny tropical islands joined by wooden bridges.', color: 0x87d38a, res: ['wood', 'fruit', 'veg'], challenge: { text: 'Pick 6 coconuts', res: 'fruit', n: 6, reward: { coins: 150, seed: 6 } } },
  { id: 'mountain', n: 7, name: 'Mountain Town', icon: '🏔️', mode: 'train', stage: 4, fare: 40, needs: 'station', desc: 'Snowy chalets, pine forests and sparkling ore.', color: 0xf1f6fb, res: ['stone', 'metal', 'wood'], challenge: { text: 'Mine 8 stone', res: 'stone', n: 8, reward: { coins: 160, metal: 3 } } },
  { id: 'international', n: 8, name: 'International City', icon: '🗼', mode: 'plane', stage: 4, fare: 80, needs: 'airport', desc: 'Famous towers and landmarks from around the world.', color: 0xd9cfc0, res: ['deco', 'mat', 'food'], challenge: { text: 'Visit 4 landmarks', res: 'landmark', n: 4, reward: { coins: 220, deco: 4 } } },
  { id: 'mega', n: 9, name: 'Mega City', icon: '🌆', mode: 'plane', stage: 4, fare: 120, needs: 'airport', desc: 'Skyscrapers, glowing neon and elevated roads.', color: 0x9fb4c8, res: ['mat', 'metal', 'coins'], challenge: { text: 'Collect 10 city coins', res: 'coins', n: 10, reward: { coins: 260, mat: 6 } } },
  { id: 'global', n: 10, name: 'Global World', icon: '🌍', mode: 'plane', stage: 4, fare: 200, needs: 'airport', requiresVisited: 6, desc: 'The whole world in miniature: every landmark in one place.', color: 0x6fb4ee, res: ['deco', 'token'], challenge: { text: 'Find 5 world stamps', res: 'stamp', n: 5, reward: { coins: 500, deco: 8 } } }
];
export const DEST_BY_ID = Object.fromEntries(DESTS.map((d) => [d.id, d]));
