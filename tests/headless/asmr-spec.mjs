// Offline check of the ASMR material (src/core/asmr.js): level stats + a spectrogram sheet (PNG) to look at.
// usage: node tests/headless/asmr-spec.mjs [out.png]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { renderBird, renderVoice, renderRain, renderFrog, renderRoom, BIRD_KINDS, VOICE_KINDS } from '../../src/core/asmr.js';

const SR = 44100, out = process.argv[2] || 'asmr-spectrograms.png';
const items = [];   // { name, data }
for (const k of BIRD_KINDS) items.push({ name: 'bird ' + k, data: renderBird(k, SR, 1) });
for (const k of VOICE_KINDS) items.push({ name: 'voice ' + k, data: renderVoice(k, SR, 2) });
const patter = renderRain(SR, 4, 260, { seed: 5 }), plop = renderRain(SR, 6, 4.5, { seed: 9, plop: true });
items.push({ name: 'rain patter', data: patter[0].slice(0, SR * 2) }, { name: 'rain plops', data: plop[0].slice(0, SR * 4) }, { name: 'frog', data: renderFrog(SR, 1) });

// ---- stats
let bad = 0;
const fft = (re, im) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = i + k + len / 2, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
};
function stats(d) {
  let pk = 0, ss = 0, nan = 0; for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) nan++; pk = Math.max(pk, Math.abs(v)); ss += v * v; }
  // spectral centroid over the whole clip (1024 window, hop 512)
  let num = 0, den = 0; const N = 1024, re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N < d.length; s += 512) { for (let i = 0; i < N; i++) { re[i] = d[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; } fft(re, im); for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]); num += m * k * SR / N; den += m; } }
  return { dur: +(d.length / SR).toFixed(2), peak: +pk.toFixed(3), rmsDb: +(20 * Math.log10(Math.sqrt(ss / d.length) + 1e-9)).toFixed(1), centroidHz: Math.round(num / (den + 1e-9)), nan };
}
for (const it of items) { const s = stats(it.data); if (s.nan || s.peak > 1 || s.peak < 0.05) bad++; console.log(it.name.padEnd(14), JSON.stringify(s)); }
const room = renderRoom(SR); console.log('room'.padEnd(14), JSON.stringify(stats(room[0])));

// ---- spectrogram sheet
const PW = 320, PH = 128, COLS = 4, ROWS = Math.ceil(items.length / COLS), W = PW * COLS, H = PH * ROWS;
const px = Buffer.alloc(W * H * 3, 12);
const color = (t) => { t = Math.max(0, Math.min(1, t)); return [Math.round(255 * Math.min(1, t * 1.8)), Math.round(255 * Math.max(0, Math.min(1, (t - 0.35) * 1.8))), Math.round(255 * Math.max(0, Math.min(1, (t - 0.7) * 3)) + 60 * (1 - t))]; };
items.forEach((it, idx) => {
  const ox = (idx % COLS) * PW, oy = Math.floor(idx / COLS) * PH, d = it.data, N = 1024, re = new Float64Array(N), im = new Float64Array(N);
  const hop = Math.max(1, Math.floor((d.length - N) / PW));
  for (let x = 0; x < PW; x++) {
    const s = x * hop; if (s + N > d.length) break;
    for (let i = 0; i < N; i++) { re[i] = d[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let y = 0; y < PH; y++) {
      const f = (y / PH) * 8000, k = Math.min(N / 2 - 1, Math.round(f * N / SR)), db = 20 * Math.log10(Math.hypot(re[k], im[k]) / N + 1e-7);
      const c = color((db + 90) / 60), py = oy + PH - 1 - y, o = (py * W + ox + x) * 3; px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    }
  }
  for (let x = 0; x < PW; x++) { const o = (oy * W + ox + x) * 3; px[o] = px[o + 1] = px[o + 2] = 90; }   // panel border
  for (let y = 0; y < PH; y++) { const o = ((oy + y) * W + ox) * 3; px[o] = px[o + 1] = px[o + 2] = 90; }
});
// minimal PNG writer
const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(t), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log('order:', items.map((i, n) => (n + 1) + '=' + i.name).join('  '));
console.log('wrote', out, W + 'x' + H, bad ? 'PROBLEMS: ' + bad : 'all material finite and within range');
process.exitCode = bad ? 1 : 0;
