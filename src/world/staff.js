// The people a building needs: cashiers at counters, teachers, doctors, factory workers, station staff, gardeners, farmers and residents for houses.
// Staff are DERIVED from the buildings (never saved): NPCManager.syncStaff() adds / removes them as buildings are finished, upgraded or demolished.
// shift = working hours for places that are always open (buildings with opening hours use those).
// n = how many at level 1 / 2 / 3. spot = the interaction spot they stand beside (the spot itself stays free for the player).
export const STAFF = {
  grocery: { title: 'Cashier', n: [1, 1, 2], shirt: 'coral', apron: true, spot: 'shop' },
  supermarket: { title: 'Cashier', n: [2, 2, 3], shirt: 'coral', apron: true, spot: 'shop' },
  mall: { title: 'Shop assistant', n: [2, 3, 4], shirt: 'lilac', spot: 'shop' },
  cafe: { title: 'Barista', n: [1, 1, 2], shirt: 'mint', apron: true, spot: 'work' },
  restaurant: { title: 'Waiter', n: [2, 2, 3], shirt: 'cream', apron: true, spot: 'work' },
  school: { title: 'Teacher', n: [1, 2, 2], shirt: 'teal', glasses: true, spot: 'class' },
  college: { title: 'Professor', n: [2, 2, 3], shirt: 'teal', glasses: true, spot: 'class' },
  clinic: { title: 'Doctor', n: [1, 1, 2], shirt: 'cream', glasses: true, spot: 'heal' },
  hospital: { title: 'Doctor', n: [2, 3, 4], shirt: 'cream', spot: 'heal' },
  factory: { title: 'Factory worker', n: [2, 3, 4], shirt: 'sun', hat: 'hard', spot: 'work' },
  warehouse: { title: 'Warehouse worker', n: [1, 2, 2], shirt: 'sky', hat: 'hard', spot: 'door' },
  terminal: { title: 'Bus inspector', n: [1, 1, 1], shirt: 'navy', hat: 'cap', spot: 'info', shift: [5.5, 23.5] },
  station: { title: 'Station master', n: [1, 1, 2], shirt: 'navy', hat: 'cap', spot: 'travel', shift: [6, 22] },
  harbour: { title: 'Harbour master', n: [1, 2, 2], shirt: 'navy', hat: 'cap', spot: 'travel', shift: [8, 20] },
  airport: { title: 'Ground crew', n: [2, 2, 3], shirt: 'navy', hat: 'cap', spot: 'travel', shift: [7, 19] },
  park: { title: 'Gardener', n: [1, 1, 1], shirt: 'mint', hat: 'straw', spot: 'fountain', shift: [7, 19] },
  playground: { title: 'Playground helper', n: [1, 1, 2], shirt: 'sun', spot: 'slide', shift: [8, 19] },
  farm: { title: 'Farmer', n: [1, 1, 1], shirt: 'sun', hat: 'straw', spot: 'door', shift: [6, 18] },
  // residents live in the building and follow the normal town routines (work / school / park)
  house: { resident: true, n: [1, 2, 2], roles: ['worker', 'child'] },
  apartment: { resident: true, n: [2, 3, 4], roles: ['worker', 'child', 'worker', 'elder'] }
};
export const STAFF_MAX = 18;
const NAMES = ['Asha', 'Ben', 'Chitra', 'Dinesh', 'Esha', 'Farid', 'Gita', 'Hari', 'Isha', 'Jai', 'Kavya', 'Luka', 'Mira', 'Nikhil', 'Om', 'Priya', 'Qadir', 'Rhea', 'Sameer', 'Tina', 'Uma', 'Vikram', 'Wren', 'Yash'];
export const STAFF_LINES = {
  grocery: ['Fresh today! Can I help you find something?', 'Mind the wet floor, {name}.', 'Our carrots are the best in town.'],
  supermarket: ['Aisle five has everything you need!', 'Would you like a bag, {name}?'],
  mall: ['Welcome to the mall, {name}! Sales on every floor.', 'The new hats just arrived.'],
  cafe: ['One hot cocoa coming up, {name}!', 'Our cookies are baked every morning.'],
  restaurant: ['Table for one, {name}? Right this way.', 'The chef recommends the soup.'],
  school: ['Take a seat, {name}. Today we learn about clouds!', 'Homework is due on Monday.'],
  college: ['Knowledge is the best investment, {name}.', 'Office hours are open all week.'],
  clinic: ['Drink plenty of water and get some rest, {name}.', 'A smile is the best medicine!'],
  hospital: ['You are in good hands, {name}.', 'Visiting hours are until evening.'],
  factory: ['Safety first, {name}! Hard hats on.', 'The machines are humming today.'],
  warehouse: ['Everything is stacked and counted.', 'Mind the forklift, {name}!'],
  terminal: ['The bus runs every few minutes, {name}.', 'No buses during a storm, I am afraid.'],
  station: ['The next train leaves soon, {name}. All aboard!', 'Tickets, please... oh, it is you!'],
  harbour: ['Calm seas today, {name}.', 'Ships do not sail in a storm.'],
  airport: ['Flights are on time today, {name}.', 'Please keep your ticket handy.'],
  park: ['The flowers love this weather, {name}.', 'Please do not pick the roses... the daisies are fine!'],
  playground: ['Take turns on the slide, kids!', 'Have fun, {name}! I am watching.'],
  farm: ['The crops are growing nicely, {name}.', 'Rain is good for the corn.']
};
export function staffCount(def, level) { return def.n[Math.min(Math.max(level, 1), def.n.length) - 1]; }
export function staffName(id, h) { return NAMES[h % NAMES.length]; }
