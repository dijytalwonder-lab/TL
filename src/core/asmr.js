// Offline-rendered ASMR sound material (no asset files): soft bird calls, murmuring voices, rain patter + drips, frogs, a room impulse.
// Everything is plain sample loops into Float32Arrays (no Web Audio needed), so it can be rendered lazily and checked in Node.
// audio.js plays these with random pan / pitch / distance through a gentle room reverb.
const TAU = Math.PI * 2;

export function rng(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// one-pole low-pass in place: takes the edge off synthesized material
export function soften(buf, fc, sr) { const a = 1 - Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < buf.length; i++) { y += a * (buf[i] - y); buf[i] = y; } return buf; }
export function highpass(buf, fc, sr) { const a = Math.exp(-TAU * fc / sr); let x1 = 0, y1 = 0; for (let i = 0; i < buf.length; i++) { const x = buf[i]; y1 = a * (y1 + x - x1); x1 = x; buf[i] = y1; } return buf; }
export function normalize(buf, peak = 0.7) { let m = 1e-9; for (let i = 0; i < buf.length; i++) { const v = Math.abs(buf[i]); if (v > m) m = v; } const k = peak / m; for (let i = 0; i < buf.length; i++) buf[i] *= k; return buf; }
function fade(buf, sr, ms = 12) { const n = Math.min(buf.length >> 1, Math.floor(sr * ms / 1000)); for (let i = 0; i < n; i++) { const g = i / n; buf[i] *= g; buf[buf.length - 1 - i] *= g; } return buf; }

// ---------------------------------------------------------------- birds
// one soft note: pitch glides f0 -> f1 over `dur` seconds, optional vibrato, warm harmonics, rounded envelope
function note(out, sr, at, dur, f0, f1, o = {}) {
  const n = Math.floor(dur * sr), s0 = Math.floor(at * sr);
  const vr = o.vib || 0, vd = o.vibDepth || 0, h2 = o.h2 ?? 0.2, h3 = o.h3 ?? 0.05, amp = o.amp ?? 1, att = Math.max(1, (o.att ?? 0.008) * sr), curve = o.curve ?? 1, shape = o.shape ?? 0.7;
  let ph = 0;
  for (let i = 0; i < n && s0 + i < out.length; i++) {
    const t = i / n;
    const f = f0 + (f1 - f0) * Math.pow(t, curve) + (vr ? Math.sin(TAU * vr * i / sr) * vd : 0);
    ph += TAU * f / sr;
    const env = Math.min(1, i / att) * Math.pow(Math.sin(Math.PI * t), shape), lim = sr * 0.45;
    out[s0 + i] += (Math.sin(ph) + (2 * f < lim ? h2 * Math.sin(2 * ph) : 0) + (3 * f < lim ? h3 * Math.sin(3 * ph) : 0)) * env * amp;
  }
}
export const BIRD_KINDS = ['tweet', 'trill', 'cheep', 'dove', 'koel', 'warble', 'fee'];
export function renderBird(kind, sr, seed = 1) {
  const r = rng(seed * 7919 + kind.length * 131);
  let out, lp = 7200;
  if (kind === 'tweet') {                       // "tweet-tweet-tweet": short rising notes
    out = new Float32Array(Math.floor(0.8 * sr)); const base = 2700 + r() * 900, n = 2 + ((r() * 2) | 0);
    for (let i = 0; i < n; i++) note(out, sr, 0.04 + i * (0.14 + r() * 0.04), 0.085, base * (1 + 0.015 * i), base * 1.3, { amp: 1 - i * 0.12 });
  } else if (kind === 'trill') {                // fast flutter around one pitch
    out = new Float32Array(Math.floor(0.9 * sr)); const base = 3500 + r() * 500, n = 11 + ((r() * 6) | 0);
    for (let i = 0; i < n; i++) note(out, sr, 0.05 + i * 0.046, 0.034, base + Math.sin(i * 0.9) * 360, base - 220 + Math.cos(i * 0.7) * 160, { h2: 0.12, amp: 0.8 + 0.2 * Math.sin(i * 0.5) });
  } else if (kind === 'cheep') {                // sparrow: irregular little cheeps
    out = new Float32Array(Math.floor(1.0 * sr)); let t = 0.05; const n = 4 + ((r() * 3) | 0);
    for (let i = 0; i < n; i++) { const f = 2500 + r() * 1100; note(out, sr, t, 0.05 + r() * 0.05, f, f * (0.82 + r() * 0.2), { h2: 0.3, amp: 0.6 + r() * 0.4 }); t += 0.09 + r() * 0.13; }
  } else if (kind === 'dove') {                 // soft low "cu-COOO-coo-coo"
    out = new Float32Array(Math.floor(1.7 * sr)); const base = 380 + r() * 90; lp = 2000;
    [[0.05, 0.12, 0.55], [0.22, 0.4, 1], [0.7, 0.2, 0.8], [1.0, 0.26, 0.7]].forEach(([at, d, a], i) => note(out, sr, at, d, base * (i === 1 ? 1.0 : 0.95), base * (i === 1 ? 1.12 : 0.9), { vib: 5.5, vibDepth: 5, h2: 0.1, h3: 0.02, amp: a, att: 0.03, shape: 0.5 }));
  } else if (kind === 'koel') {                 // rising whistled "ku-oooo ku-oooo"
    out = new Float32Array(Math.floor(2.6 * sr)); const k = 4 + ((r() * 3) | 0); let f = 760 + r() * 80; lp = 4500;
    for (let i = 0; i < k; i++) { note(out, sr, 0.08 + i * 0.46, 0.34, f, f * 1.48, { h2: 0.08, h3: 0.02, amp: 0.55 + i * 0.1, att: 0.04, shape: 0.55, curve: 1.6 }); f *= 1.06; }
  } else if (kind === 'warble') {               // songbird phrase: glides between random pitches
    out = new Float32Array(Math.floor(1.5 * sr)); let t = 0.05, f = 2300 + r() * 1800; const n = 7 + ((r() * 4) | 0);
    for (let i = 0; i < n; i++) { const f2 = 2200 + r() * 2000, d = 0.07 + r() * 0.07; note(out, sr, t, d, f, f2, { vib: 28, vibDepth: 40, h2: 0.18, amp: 0.7 + r() * 0.3 }); t += d + 0.01 + r() * 0.025; f = f2; }
  } else {                                      // 'fee': two clear whistled notes
    out = new Float32Array(Math.floor(1.0 * sr)); const f = 2900 + r() * 400; lp = 6000;
    note(out, sr, 0.05, 0.3, f, f * 1.01, { h2: 0.05, h3: 0.01, att: 0.03, shape: 0.5 }); note(out, sr, 0.42, 0.38, f * 0.88, f * 0.87, { h2: 0.05, h3: 0.01, att: 0.03, shape: 0.5, amp: 0.9 });
  }
  soften(out, lp, sr); fade(out, sr, 8);
  return normalize(out, 0.7);
}

// ---------------------------------------------------------------- voices (formant murmur)
const VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240], [600, 1200, 2500]];   // a e i o u uh
const VOICES = { man: { f0: 112, form: 1.0, breath: 0.2 }, woman: { f0: 208, form: 1.15, breath: 0.28 }, child: { f0: 292, form: 1.32, breath: 0.34 } };
export const VOICE_KINDS = Object.keys(VOICES);
class Reson {      // RBJ band-pass resonator
  constructor() { this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0; this.set(500, 80, 44100); }
  set(f, bw, sr) { const w = TAU * f / sr, al = Math.sin(w) / (2 * (f / bw)), a0 = 1 + al; this.b0 = al / a0; this.b2 = -al / a0; this.a1 = -2 * Math.cos(w) / a0; this.a2 = (1 - al) / a0; }
  run(x) { const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
export function* renderVoiceGen(kind, sr, seed = 1) {
  const r = rng(seed * 104729 + kind.length * 17), P = VOICES[kind];
  const nSyl = 4 + ((r() * 6) | 0); let t = 0.06; const syl = [];
  for (let i = 0; i < nSyl; i++) {
    const d = 0.085 + r() * 0.11, a = (r() * VOWELS.length) | 0;
    syl.push({ t0: t, d, v1: VOWELS[a], v2: VOWELS[(a + 1 + ((r() * 4) | 0)) % VOWELS.length], amp: 0.5 + r() * 0.5, cons: r() < 0.4 ? (r() < 0.5 ? 'sh' : 't') : '' });
    t += d + (r() < 0.2 ? 0.17 + r() * 0.2 : 0.012 + r() * 0.05);
  }
  const total = t + 0.15, n = Math.floor(total * sr), out = new Float32Array(n);
  const rs = [new Reson(), new Reson(), new Reson()], bws = [90, 120, 170], nz = rng(seed + 99);
  let ph = 0, si = 0, lastN = 0;
  const contour = 1 + 0.1 * r(), cph = r() * TAU;
  let envT = 0, env = 0, f0inc = P.f0 / sr, curU = 0, cur = null;
  for (let i = 0; i < n; i++) {
    if ((i & 2047) === 0) yield;               // time-slicing point
    if ((i & 15) === 0) {                      // control rate (~1.4 kHz): syllable, envelope target, pitch, formants
      const tt = i / sr;
      while (si < syl.length && tt > syl[si].t0 + syl[si].d) si++;
      cur = syl[si]; envT = 0; curU = 0;
      if (cur && tt >= cur.t0) { curU = (tt - cur.t0) / cur.d; envT = Math.pow(Math.sin(Math.PI * curU), 0.8) * cur.amp; }
      if (envT > 0) {
        if ((i & 31) === 0) for (let k = 0; k < 3; k++) rs[k].set((cur.v1[k] + (cur.v2[k] - cur.v1[k]) * curU) * P.form, bws[k], sr);
        f0inc = P.f0 * (contour + 0.09 * Math.sin(TAU * 0.5 * tt + cph) - 0.1 * (tt / total)) * (1 + 0.004 * Math.sin(TAU * 5.2 * tt)) / sr;
      }
    }
    env += (envT - env) * 0.15;
    if (env > 1e-3) {
      ph += f0inc; ph -= Math.floor(ph);
      const saw = 1 - 2 * ph, w = nz() * 2 - 1; lastN = lastN * 0.5 + w * 0.5;
      const src = saw * 0.7 + lastN * P.breath * 1.4;
      let y = 0; for (let k = 0; k < 3; k++) y += rs[k].run(src) * (k === 0 ? 1 : k === 1 ? 0.6 : 0.3);
      out[i] += y * env;
      // soft consonant ("sh" / "t") at the start of some syllables
      if (cur && cur.cons && curU < 0.2) { const c = (1 - curU / 0.2) * cur.amp * 0.5; out[i] += (cur.cons === 'sh' ? lastN : w) * c * 0.35; }
    }
  }
  soften(out, 4200, sr); highpass(out, 90, sr); fade(out, sr, 15);
  return normalize(out, 0.6);
}

// ---------------------------------------------------------------- rain, frogs, room
// stereo loop of tiny droplets (damped blips); `plop` = bubble-like drips that rise in pitch
export function* renderRainGen(sr, secs, density, o = {}) {
  const n = Math.floor(secs * sr), L = new Float32Array(n), R = new Float32Array(n), r = rng(o.seed || 5);
  const count = Math.floor(secs * density), plop = !!o.plop;
  // a small bank of droplet shapes, each stamped many times (cheap: adds only, no per-droplet sin/exp)
  const nT = plop ? 10 : 28, bank = [];
  for (let k = 0; k < nT; k++) {
    const f = plop ? 320 + r() * 650 : 1500 + r() * 4300, len = Math.floor(sr * (plop ? 0.035 + r() * 0.04 : 0.005 + r() * 0.016)), w = new Float32Array(len);
    for (let j = 0; j < len; j++) { const u = j / len, ff = plop ? f * (1 + 1.8 * u) : f; w[j] = Math.sin(TAU * ff * j / sr) * Math.exp(-u * (plop ? 3.2 : 5)) + (plop ? 0 : (r() - 0.5) * 0.5 * Math.exp(-u * 14)); }
    bank.push(w);
  }
  for (let k = 0; k < count; k++) {
    if ((k & 127) === 0) yield;
    const w = bank[(r() * nT) | 0], at = (r() * n) | 0, ch = r() < 0.5 ? L : R, oc = ch === L ? R : L, amp = Math.pow(r(), plop ? 1.5 : 3) * (plop ? 0.8 : 1);
    for (let j = 0, idx = at; j < w.length; j++, idx++) { if (idx >= n) idx -= n; const v = w[j] * amp; ch[idx] += v; oc[idx] += v * 0.28; }
  }
  soften(L, plop ? 2600 : 7800, sr); soften(R, plop ? 2600 : 7800, sr);
  // make the loop seamless
  const x = Math.floor(sr * 0.02); for (let i = 0; i < x; i++) { const g = i / x; L[i] *= g; R[i] *= g; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  let m = 1e-9; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  for (let i = 0; i < n; i++) { L[i] *= 0.6 / m; R[i] *= 0.6 / m; }
  return [L, R];
}
// monsoon-night frog: a few soft pulsed croaks
export function renderFrog(sr, seed = 1) {
  const r = rng(seed * 31 + 7), out = new Float32Array(Math.floor(1.0 * sr)); let t = 0.04; const k = 2 + ((r() * 3) | 0);
  for (let c = 0; c < k; c++) {
    const d = 0.13 + r() * 0.08, f = 190 + r() * 90, n = Math.floor(d * sr), s0 = Math.floor(t * sr); let ph = 0;
    for (let i = 0; i < n; i++) { const u = i / n; ph += f * (1 + 0.25 * u) / sr; ph -= Math.floor(ph); const saw = 1 - 2 * ph, pulse = Math.pow(0.5 + 0.5 * Math.sin(TAU * 34 * i / sr), 1.5); out[s0 + i] += saw * pulse * Math.sin(Math.PI * u) * 0.8; }
    t += d + 0.06 + r() * 0.08;
  }
  soften(out, 900, sr); fade(out, sr, 10);
  return normalize(out, 0.6);
}
// soft room tail: stereo noise with a fast-then-slow exponential decay, brighter at the start
export function renderRoom(sr, secs = 1.1, seed = 3) {
  const n = Math.floor(secs * sr), r = rng(seed), L = new Float32Array(n), R = new Float32Array(n), pre = Math.floor(sr * 0.012);
  for (let i = pre; i < n; i++) { const t = (i - pre) / sr, e = Math.exp(-t * 3.6); L[i] = (r() * 2 - 1) * e; R[i] = (r() * 2 - 1) * e; }
  soften(L, 2800, sr); soften(R, 2800, sr);
  let m = 0; for (let i = 0; i < n; i++) m += L[i] * L[i];
  const k = 1 / Math.sqrt(m + 1e-9) * 0.9; for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; }
  return [L, R];
}


// synchronous versions (tests / Node): run a generator to the end
const runAll = (g) => { let r; while (!(r = g.next()).done); return r.value; };
export const renderVoice = (...a) => runAll(renderVoiceGen(...a));
export const renderRain = (...a) => runAll(renderRainGen(...a));
