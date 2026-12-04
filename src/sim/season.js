// Season data: environment tints, clothing, resources, activities, weather odds (user spec 11-D).
// Tints multiply the neutral vertex colours of ground / foliage (see gfx/mat.js).
export const SEASONS = {
  spring: {
    id: 'spring', name: 'Spring', icon: '🌸', temp: 'Pleasant',
    ground: 0xf2ffe4, foliage: 0xfafff2, flowers: 1, blossom: 1, clothes: 'light',
    haze: 0xffe6f0, sunTint: 0xfff4ea,
    fruit: { icon: '🍓', name: 'Strawberries', give: 'fruit', n: 2 },
    crops: ['carrot', 'tomato', 'lettuce'],
    fun: { icon: '🌼', label: 'Pick flowers', note: 'Spring flowers are blooming!' },
    weather: { sunny: 4, cloudy: 3, lightRain: 2, heavyRain: 0.3, storm: 0.2, fog: 0.5, windy: 1.5 },
    birds: 1, insects: 0.4
  },
  summer: {
    id: 'summer', name: 'Summer', icon: '☀️', temp: 'Hot',
    ground: 0xfff0b0, foliage: 0xe9ffb4, flowers: 0.35, blossom: 0, clothes: 'tee',
    haze: 0xfff1c8, sunTint: 0xfffbe8,
    fruit: { icon: '🥭', name: 'Mangoes', give: 'fruit', n: 3 },
    crops: ['tomato', 'corn', 'pumpkin'],
    fun: { icon: '🍋', label: 'Lemonade stand', note: 'Cool lemonade for hot days.' },
    weather: { sunny: 7, cloudy: 1.5, lightRain: 0.4, heavyRain: 0.2, storm: 0.6, fog: 0, windy: 1.5 },
    birds: 0.7, insects: 1
  },
  monsoon: {
    id: 'monsoon', name: 'Monsoon', icon: '🌧️', temp: 'Warm & wet',
    ground: 0xb4e8c6, foliage: 0xa6dcb4, flowers: 0.55, blossom: 0, clothes: 'rain',
    haze: 0xc2d4e0, sunTint: 0xe6f0ff,
    fruit: { icon: '🍄', name: 'Mushrooms', give: 'veg', n: 2 },
    crops: ['corn', 'lettuce', 'carrot'],
    fun: { icon: '💦', label: 'Jump in puddles', note: 'Splash splash!' },
    weather: { sunny: 1.5, cloudy: 3, lightRain: 4, heavyRain: 3, storm: 1.5, fog: 0.5, windy: 1 },
    birds: 0.4, insects: 0.8
  },
  winter: {
    id: 'winter', name: 'Winter', icon: '❄️', temp: 'Cool',
    ground: 0xe6d6b4, foliage: 0xdcc08a, flowers: 0.05, blossom: 0, clothes: 'coat',
    haze: 0xdce8f4, sunTint: 0xffefd8,
    fruit: { icon: '🍊', name: 'Oranges', give: 'fruit', n: 2 },
    crops: ['carrot', 'pumpkin', 'lettuce'],
    fun: { icon: '🔥', label: 'Warm up at the bonfire', note: 'Hot cocoa by the fire.' },
    weather: { sunny: 3, cloudy: 3, lightRain: 0.3, heavyRain: 0, storm: 0, fog: 3.5, windy: 1 },
    birds: 0.3, insects: 0
  }
};

// crops that can be planted at the farm
export const CROPS = {
  carrot: { id: 'carrot', name: 'Carrot', icon: '🥕', give: 'veg', n: 3, secs: 70, color: 0xff8a2a },
  tomato: { id: 'tomato', name: 'Tomato', icon: '🍅', give: 'veg', n: 3, secs: 85, color: 0xe5352b },
  lettuce: { id: 'lettuce', name: 'Lettuce', icon: '🥬', give: 'veg', n: 2, secs: 55, color: 0x6fcf4a },
  corn: { id: 'corn', name: 'Corn', icon: '🌽', give: 'veg', n: 4, secs: 100, color: 0xf2d13a },
  pumpkin: { id: 'pumpkin', name: 'Pumpkin', icon: '🎃', give: 'veg', n: 5, secs: 120, color: 0xf08a1c }
};

// clothing look per season (used by the person builder)
export const CLOTHES = {
  light: { jacket: 0, scarf: 0, shorts: 0, sleeve: 1 },
  tee: { jacket: 0, scarf: 0, shorts: 1, sleeve: 0, sunhat: 1 },
  rain: { jacket: 1, scarf: 0, shorts: 0, sleeve: 1, rain: 1 },
  coat: { jacket: 1, scarf: 1, shorts: 0, sleeve: 1, beanie: 1 }
};
