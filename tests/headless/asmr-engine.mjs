// The real GameAudio engine: lazy buffer rendering finishes, bird / voice / murmur / frog events produce sound at sane levels, indoors is muffled, no clipping.
import { launch, boot, sleep } from './lib.mjs';
const t = await launch({ w: 700, h: 400 });
await boot(t, { wait: 2000 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
const res = await S(`
  const A = g.audio.constructor, RealAC = window.AudioContext;
  const fresh = async (secs) => { const off = new OfflineAudioContext(2, 44100 * secs, 44100); window.AudioContext = function () { return off; }; const a = new A(); a.unlock(); window.AudioContext = RealAC; return a; };
  const analyse = (buf) => { const d0 = buf.getChannelData(0), d1 = buf.getChannelData(1); let peak = 0, sum = 0, clip = 0; for (let i = 0; i < d0.length; i++) { const v = Math.max(Math.abs(d0[i]), Math.abs(d1[i])); if (v > peak) peak = v; if (v > 0.999) clip++; sum += d0[i] * d0[i] + d1[i] * d1[i]; } return { peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / (2 * d0.length) + 1e-12)).toFixed(1), clip }; };
  const out = {}; window.__long = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); } catch (e) { /* no longtask support */ }
  await new Promise((r) => setTimeout(r, 6000)); out.baseLong = window.__long.slice(); window.__long = [];   // baseline: the headless page's own slow frames, no audio
  const a0 = await fresh(2);
  await new Promise((r) => setTimeout(r, 7000));   // the lazy renderer starts after 1.5 s and works in ~4 ms slices
  out.longTasks = window.__long.slice();
  out.counts = { birds: Object.fromEntries(Object.entries(a0.birdBufs).map(([k, v]) => [k, v.length])), voices: Object.fromEntries(Object.entries(a0.voiceBufs).map(([k, v]) => [k, v.length])), frogs: a0.frogBufs.length };
  const ev = async (name, fn, secs = 5) => { const a = await fresh(secs); a.birdBufs = a0.birdBufs; a.voiceBufs = a0.voiceBufs; a.frogBufs = a0.frogBufs; a.ctx.suspend && 0; fn(a); const b = await a.ctx.startRendering(); out[name] = analyse(b); };
  // buffers belong to the other context: Web Audio buffers are shareable between contexts of the same sample rate
  const scene = { hour: 7, night: 0 }, wx = (rain, wind) => ({ cur: { rain, wind } }), sea = { id: 'spring', birds: 1, insects: 0.4, flowers: 1 };
  await ev('bird x6 (dawn)', (a) => { a.updateAmbience(scene, wx(0, 0.1), sea, false, 0); for (let i = 0; i < 6; i++) a.bird(); });
  await ev('bird x6 (indoors)', (a) => { a.updateAmbience(scene, wx(0, 0.1), sea, true, 0); for (let i = 0; i < 6; i++) a.bird(); });
  await ev('murmur x4 (crowd)', (a) => { a.updateAmbience({ hour: 12, night: 0 }, wx(0, 0.1), sea, false, 3); for (let i = 0; i < 4; i++) a.murmur(); });
  await ev('speak man/woman/child (close)', (a) => { a.speak('man'); a.speak('woman', { delay: 2 }); a.speak('child', { delay: 4 }); }, 7);
  await ev('frog x4 (monsoon night)', (a) => { a.updateAmbience({ hour: 22, night: 1 }, wx(0.4, 0.1), { id: 'monsoon', birds: 0.4, insects: 0.8, flowers: 0.5 }, false, 0); for (let i = 0; i < 4; i++) a.frog(); });
  await ev('light rain bed (outdoors)', (a) => a.updateAmbience({ hour: 14, night: 0 }, wx(0.45, 0.3), sea, false, 0), 8);
  await ev('light rain bed (indoors)', (a) => a.updateAmbience({ hour: 14, night: 0 }, wx(0.45, 0.3), sea, true, 0), 8);
  await ev('heavy rain bed', (a) => a.updateAmbience({ hour: 14, night: 0 }, wx(1, 0.6), sea, false, 0), 8);
  await ev('storm + thunder + 4 birds + 2 voices', (a) => { a.updateAmbience({ hour: 14, night: 0 }, wx(1, 1), sea, false, 2); a.thunder(0.1); for (let i = 0; i < 4; i++) a.bird(); a.murmur(); a.murmur(); }, 8);
  return out;`);
console.log('buffers:', JSON.stringify(res.counts));
console.log('long tasks (>50 ms), baseline 6 s without audio:', JSON.stringify(res.baseLong), '| 7 s while the sounds render:', JSON.stringify(res.longTasks));
const names = Object.keys(res).filter((k) => !['counts', 'longTasks', 'baseLong'].includes(k));
for (const n of names) console.log(n.padEnd(38), JSON.stringify(res[n]));
let bad = 0;
const nb = Object.values(res.counts.birds).reduce((a, b) => a + b, 0), nv = Object.values(res.counts.voices).reduce((a, b) => a + b, 0);
if (nb !== 14 || nv !== 12 || res.counts.frogs !== 2) { bad++; console.log('FAIL buffers not all rendered'); }
for (const n of names) { if (res[n].clip > 0 || res[n].peak > 0.98) { bad++; console.log('FAIL clipping in', n); } }
for (const n of ['bird x6 (dawn)', 'murmur x4 (crowd)', 'speak man/woman/child (close)', 'frog x4 (monsoon night)', 'light rain bed (outdoors)']) if (res[n].peak < 0.003) { bad++; console.log('FAIL silent:', n); }
if (res['bird x6 (indoors)'].rmsDb > res['bird x6 (dawn)'].rmsDb - 2) { bad++; console.log('FAIL indoors birds are not quieter'); }
if (res.longTasks.length > res.baseLong.length + 6 || Math.max(0, ...res.longTasks) > Math.max(170, ...res.baseLong)) { bad++; console.log('FAIL the sound renderer blocks the main thread'); }
const errs = t.logs.filter((l) => /\[error\]|\[pageerror\]/.test(l)); errs.slice(0, 5).forEach((e) => console.log('console error:', e.slice(0, 200)));
console.log(bad || errs.length ? 'PROBLEMS' : 'ASMR engine OK');
await t.browser.close();
process.exitCode = bad + errs.length;
