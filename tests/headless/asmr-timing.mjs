// How long does each lazily-rendered ASMR buffer block the main thread? (Node, 44.1 kHz; phones are ~3-5x slower)
import { renderBird, renderVoice, renderRain, renderFrog, renderRoom, BIRD_KINDS, VOICE_KINDS } from '../../src/core/asmr.js';
const SR = 22050, ms = (f) => { const t = performance.now(); f(); return +(performance.now() - t).toFixed(1); };
for (const k of BIRD_KINDS) console.log('bird', k.padEnd(7), ms(() => renderBird(k, SR, 1)), 'ms');
for (const k of VOICE_KINDS) console.log('voice', k.padEnd(6), ms(() => renderVoice(k, SR, 1)), 'ms');
console.log('frog', ms(() => renderFrog(SR, 1)), 'ms');
console.log('patter 7.3s', ms(() => renderRain(SR, 7.3, 260, { seed: 5 })), 'ms');
console.log('plops 11.1s', ms(() => renderRain(SR, 11.1, 4.5, { seed: 9, plop: true })), 'ms');
console.log('room', ms(() => renderRoom(SR)), 'ms');
