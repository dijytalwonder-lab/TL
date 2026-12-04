// Life stages, age abilities and unlock tables.
export const STAGES = [
  { id: 1, name: 'Childhood', icon: '🧒', from: 0, to: 12, tip: 'Explore the house and garden, play, go to school and make friends.' },
  { id: 2, name: 'Teenage Life', icon: '🧑‍🎓', from: 13, to: 19, tip: 'The whole village is yours. Earn pocket money and get a bicycle.' },
  { id: 3, name: 'Young Adult', icon: '🧑‍💼', from: 20, to: 34, tip: 'Find a job, build a house and start growing the city. Cars and trains unlock.' },
  { id: 4, name: 'Family Life', icon: '👨‍👩‍👧', from: 35, to: 59, tip: 'Raise a family, run businesses and travel the world by ship and plane.' },
  { id: 5, name: 'Golden Years', icon: '🧓', from: 60, to: 120, tip: 'Enjoy the world you built: festivals, family and special challenges.' }
];
// ages are fractional (a year passes continuously): a stage lasts until the next one starts (no gaps like 12.5)
export const stageOfAge = (age) => { for (let i = STAGES.length - 1; i >= 0; i--) if (age >= STAGES[i].from) return STAGES[i]; return STAGES[0]; };
export const MAX_AGE = 95;

// what a given age can do (used for gating + friendly "too little" messages)
export function abilities(age) {
  return {
    canWalk: age >= 1.5,
    canLeaveHouse: age >= 3,            // toddlers may use the garden, babies stay in the house
    range: age < 3 ? 'house' : age < 6 ? 'garden' : 'all',
    school: age >= 5 && age < 20,
    bike: age >= 13,
    jobs: age >= 13,
    car: age >= 20,
    build: age >= 5,
    trains: age >= 20,
    shipsAndPlanes: age >= 35
  };
}

// things that unlock as life progresses (shown as celebration cards and in the collection panel)
export const UNLOCK_AGES = [
  { age: 0, icon: '🍼', name: 'Crawl, play with toys, cuddle your parents' },
  { age: 3, icon: '🌷', name: 'Walk and play in the garden' },
  { age: 5, icon: '🏫', name: 'Go to school and make friends' },
  { age: 6, icon: '🌳', name: 'Explore the whole neighbourhood and decorate streets' },
  { age: 13, icon: '🚲', name: 'Bicycle and part-time jobs' },
  { age: 16, icon: '🛍️', name: 'Playgrounds and parks to build' },
  { age: 20, icon: '🚗', name: 'Cars, houses, trains and real jobs' },
  { age: 35, icon: '⛵', name: 'Ships, aeroplanes, airports and harbours' },
  { age: 60, icon: '🎉', name: 'Festival hosting and city challenges' }
];
