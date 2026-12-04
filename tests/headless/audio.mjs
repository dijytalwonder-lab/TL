// Offline audio analysis: renders every SFX, the ambience beds and the music through an OfflineAudioContext and reports peak / RMS / clipping.
import { launch, boot } from './lib.mjs';
const t = await launch({ w: 700, h: 400 });
await boot(t, { wait: 2000 });
const S = (code) => t.ev(new Function('const g = window.__TL.G; return (async () => {' + code + '})();'));
const res = await S(`
  const A = g.audio.constructor, RealAC = window.AudioContext;
  const fresh = async (secs) => { const off = new OfflineAudioContext(2, 44100 * secs, 44100); window.AudioContext = function () { return off; }; const a = new A(); a.unlock(); window.AudioContext = RealAC; return a; };
  const analyse = (buf) => { const d0 = buf.getChannelData(0), d1 = buf.getChannelData(1); let peak = 0, sum = 0, clip = 0, n = 0; for (let i = 0; i < d0.length; i++) { const v = Math.max(Math.abs(d0[i]), Math.abs(d1[i])); if (v > peak) peak = v; if (v >= 0.999) clip++; if (v > 0.002) { sum += v * v; n++; } } return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(3), dB: +(20 * Math.log10(Math.max(1e-5, peak))).toFixed(1), clip }; };
  const out = { sfx: {}, amb: {}, mix: {} };
  const names = ['tap','ui','back','coin','pickup','pop','chop','mine','hammer','build','success','fail','buy','water','brush','eat','sizzle','splash','horn','door','sleep','wake','birthday','bell','firework','whoosh','train','ship','plane'];
  for (const n of names) { const a = await fresh(3); a.sfx(n); out.sfx[n] = analyse(await a.ctx.startRendering()); }
  { const a = await fresh(3); a.thunder(0.1); out.sfx.thunder = analyse(await a.ctx.startRendering()); }
  const amb = async (name, hour, night, rain, wind, birds, insects) => { const a = await fresh(6); a.updateAmbience({ hour, night }, { cur: { rain, wind } }, { birds, insects }, false); const b = await a.ctx.startRendering(); const d = b.getChannelData(0); let s = 0, n = 0, pk = 0; for (let i = 44100 * 3; i < d.length; i++) { s += d[i] * d[i]; n++; if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]); } out.amb[name] = { rms: +Math.sqrt(s / n).toFixed(4), peak: +pk.toFixed(3) }; };
  await amb('quiet day', 12, 0, 0, 0.1, 0.4, 0.2); await amb('heavy rain', 14, 0, 1, 0.6, 0, 0); await amb('windy', 14, 0, 0, 1, 0.4, 0.2); await amb('night crickets', 23, 1, 0, 0.1, 0, 1);
  { const a = await fresh(10); a.musicMood = 'day'; for (let i = 0; i < 18; i++) a._note(0.2 + i * 0.52); const b = await a.ctx.startRendering(); out.mix.musicDay = analyse(b); }
  { const a = await fresh(10); a.musicMood = 'night'; for (let i = 0; i < 12; i++) a._note(0.2 + i * 0.78); const b = await a.ctx.startRendering(); out.mix.musicNight = analyse(b); }
  // worst case: storm + wind + music + five effects at once
  { const a = await fresh(6); a.updateAmbience({ hour: 22, night: 1 }, { cur: { rain: 1, wind: 1 } }, { birds: 0, insects: 0 }, false); a.musicMood = 'night'; for (let i = 0; i < 6; i++) a._note(0.2 + i * 0.5); a.thunder(0.5); ['success','build','coin','birthday','firework'].forEach((n) => a.sfx(n)); out.mix.worstCase = analyse(await a.ctx.startRendering()); }
  return out;`);
const row = (n, o) => console.log(n.padEnd(12), JSON.stringify(o));
console.log('--- SFX (each rendered alone through the master bus) ---'); Object.entries(res.sfx).forEach(([n, o]) => row(n, o));
console.log('--- ambience beds (steady-state) ---'); Object.entries(res.amb).forEach(([n, o]) => row(n, o));
console.log('--- music / worst-case mix ---'); Object.entries(res.mix).forEach(([n, o]) => row(n, o));
const clips = Object.entries({ ...res.sfx, ...res.mix }).filter(([, o]) => o.clip > 0 || o.peak > 0.98);
console.log(clips.length ? 'CLIPPING in: ' + clips.map(([n, o]) => n + ' (peak ' + o.peak + ', ' + o.clip + ' samples)').join(', ') : 'no clipping');
const loud = Object.entries(res.sfx).sort((a, b) => b[1].peak - a[1].peak).slice(0, 3).map(([n, o]) => n + ' ' + o.dB + 'dB');
const quiet = Object.entries(res.sfx).sort((a, b) => a[1].peak - b[1].peak).slice(0, 3).map(([n, o]) => n + ' ' + o.dB + 'dB');
console.log('loudest:', loud.join(', '), '| quietest:', quiet.join(', '));
await t.browser.close();
