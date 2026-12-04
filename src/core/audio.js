// Procedural audio (no asset files): UI/game SFX, generative music, time-of-day + weather ambience (birds, insects, rain, wind, thunder).
import { Save } from './save.js';
import { clamp } from './util.js';
import { renderBird, renderVoiceGen, renderRainGen, renderFrog, renderRoom, BIRD_KINDS, VOICE_KINDS } from './asmr.js';

// short feedback sounds were 20-28 dB below the loud ones: balance them (amplitude multipliers)
const ASMR_SR = 22050;   // nature material is rendered at 22.05 kHz (half the cost; everything is low-passed well below 11 kHz)
const SFX_BOOST = { tap: 4.2, ui: 4.5, back: 5, coin: 3, pickup: 3, pop: 3, chop: 1.1, mine: 1.2, hammer: 1.4, fail: 5.5, buy: 3.2, water: 2, brush: 3.2, eat: 2, sizzle: 2.5, splash: 2.5, horn: 3.7, door: 3.5, whoosh: 2.4, train: 3.2, ship: 3, plane: 1.6, bell: 1.5, sleep: 1.3, wake: 1.3 };

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.lv = { birds: 0, crickets: 0, rain: 0, wind: 0, crowd: 0, frogs: 0 };
    this.noiseBuf = null;
    this.musicMood = 'day';
    this.nextNote = 0;
    this.step = 0;
    this._b = 1;
  }
  // must be called from a user gesture (first tap)
  unlock() {
    if (this.ready) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = 0.9;
      // limiter: many layers at once (storm + music + effects) must never clip
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 10; lim.ratio.value = 14; lim.attack.value = 0.003; lim.release.value = 0.2;
      this.master.connect(lim); lim.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      // taps and clicks stay gentle: no fizz above ~7 kHz
      const sfxLP = ctx.createBiquadFilter(); sfxLP.type = 'lowpass'; sfxLP.frequency.value = 7000; sfxLP.Q.value = 0.5;
      this.sfxBus.connect(sfxLP); sfxLP.connect(this.master);
      this.ambBus = ctx.createGain(); this.ambBus.connect(this.master);
      this.musBus = ctx.createGain(); this.musBus.connect(this.master);
      // soft delay for the music
      this.delay = ctx.createDelay(1); this.delay.delayTime.value = 0.34;
      const fb = ctx.createGain(); fb.gain.value = 0.32; this.delay.connect(fb); fb.connect(this.delay);
      const dl = ctx.createGain(); dl.gain.value = 0.35; this.delay.connect(dl); dl.connect(this.musBus);
      // noise buffer
      const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.06 * w) / 1.06; d[i] = (w * 0.6 + last * 6); }
      this.noiseBuf = buf;
      this._buildAmbience();
      this.ready = true;
      this.applyVolumes();
    } catch { this.ctx = null; }
  }
  // background / foreground (saves battery, never plays while the app is hidden)
  suspend() { try { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); } catch { /* ignore */ } }
  resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch { /* ignore */ } }
  applyVolumes() {
    if (!this.ready) return;
    const s = Save.settings;
    this.sfxBus.gain.value = s.sfx;
    this.ambBus.gain.value = s.ambience;
    this.musBus.gain.value = s.music * 0.5;
  }
  _noiseSrc() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    return src;
  }
  _buildAmbience() {
    const ctx = this.ctx;
    // everything "natural" goes through natBus -> envLP, so the whole outdoor bed softens (muffles) when you step indoors
    this.natBus = ctx.createGain();
    this.envLP = ctx.createBiquadFilter(); this.envLP.type = 'lowpass'; this.envLP.frequency.value = 16000; this.envLP.Q.value = 0.3;
    this.natBus.connect(this.envLP); this.envLP.connect(this.ambBus);
    // soft room tail for birds / voices / drips: the spacious, close-to-the-ear ASMR feel
    this.verbIn = ctx.createGain(); this.verb = ctx.createConvolver(); this.verbGain = ctx.createGain(); this.verbGain.gain.value = 0.6;
    this.verbIn.connect(this.verb); this.verb.connect(this.verbGain); this.verbGain.connect(this.ambBus);
    // rain: soft hush bed + dense droplet patter + occasional plops + a low "roof" hush you hear from indoors
    this.rainSrc = this._noiseSrc();
    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 650;
    const rf2 = ctx.createBiquadFilter(); rf2.type = 'lowpass'; rf2.frequency.value = 5200;
    this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
    this.rainSrc.connect(rf); rf.connect(rf2); rf2.connect(this.rainGain); this.rainGain.connect(this.natBus);
    this.rainSrc.start();
    this.patterGain = ctx.createGain(); this.patterGain.gain.value = 0; this.patterGain.connect(this.natBus);   // loops are rendered lazily (see _asmrInit)
    this.plopGain = ctx.createGain(); this.plopGain.gain.value = 0; this.plopGain.connect(this.natBus);
    this.roofSrc = this._noiseSrc();
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 240; bf.Q.value = 0.9;
    this.roofGain = ctx.createGain(); this.roofGain.gain.value = 0;
    this.roofSrc.connect(bf); bf.connect(this.roofGain); this.roofGain.connect(this.ambBus);
    this.roofSrc.start(0, 0.7);
    // wind: low filtered noise with slow LFO + rustling leaves
    this.windSrc = this._noiseSrc();
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.7;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.18;
    const lg = ctx.createGain(); lg.gain.value = 140;
    lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
    this.windSrc.connect(wf); wf.connect(this.windGain); this.windGain.connect(this.natBus);
    this.windSrc.start();
    this.rustleSrc = this._noiseSrc();
    const lf = ctx.createBiquadFilter(); lf.type = 'bandpass'; lf.frequency.value = 3800; lf.Q.value = 0.8;
    const swell = ctx.createGain(); swell.gain.value = 0.5;
    const sl = ctx.createOscillator(); sl.frequency.value = 0.23; const sg = ctx.createGain(); sg.gain.value = 0.5; sl.connect(sg); sg.connect(swell.gain); sl.start();
    this.rustleGain = ctx.createGain(); this.rustleGain.gain.value = 0;
    this.rustleSrc.connect(lf); lf.connect(swell); swell.connect(this.rustleGain); this.rustleGain.connect(this.natBus);
    this.rustleSrc.start(0, 1.1);
    // crickets: high tone gated by a fast LFO
    const co = ctx.createOscillator(); co.type = 'sine'; co.frequency.value = 4300;
    const co2 = ctx.createOscillator(); co2.type = 'sine'; co2.frequency.value = 4720;
    this.cricketGain = ctx.createGain(); this.cricketGain.gain.value = 0;      // level: the only thing the game sets
    const gate = ctx.createGain(); gate.gain.value = 0.5;                       // 13 Hz pulses -> gain 0..1
    const cswell = ctx.createGain(); cswell.gain.value = 0.5;                   // slow 0.35 Hz swell -> gain 0..1
    const gl = ctx.createOscillator(); gl.type = 'square'; gl.frequency.value = 13;
    const gls = ctx.createGain(); gls.gain.value = 0.5;
    const gl2 = ctx.createOscillator(); gl2.type = 'sine'; gl2.frequency.value = 0.35;
    const gl2s = ctx.createGain(); gl2s.gain.value = 0.5;
    gl.connect(gls); gls.connect(gate.gain);
    gl2.connect(gl2s); gl2s.connect(cswell.gain);
    co.connect(gate); co2.connect(gate); gate.connect(cswell); cswell.connect(this.cricketGain); this.cricketGain.connect(this.natBus);
    co.start(); co2.start(); gl.start(); gl2.start();
    this._birdTimer = 1; this._voiceTimer = 3; this._frogTimer = 4;
    this.indoors = false; this._hour = 12;
    this._asmrInit();
  }
  // looping stereo buffer -> gain
  _loopStereo([L, R], dest) {
    const ctx = this.ctx, b = ctx.createBuffer(2, L.length, ASMR_SR); b.copyToChannel(L, 0); b.copyToChannel(R, 1);
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(dest); s.start();
  }
  // render the bird calls / voices / frogs a few at a time so the first tap never hitches
  _asmrInit() {
    const ctx = this.ctx, sr = ASMR_SR, jobs = [];
    const mk = (d) => { const b = ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; };
    this.birdBufs = {}; this.voiceBufs = {}; this.frogBufs = [];
    // the room impulse must match the context's own sample rate (ConvolverNode rule)
    jobs.push(() => { const [rl, rr] = renderRoom(ctx.sampleRate), ir = ctx.createBuffer(2, rl.length, ctx.sampleRate); ir.copyToChannel(rl, 0); ir.copyToChannel(rr, 1); this.verb.buffer = ir; });
    // heavy renders are generators: each timer tick runs ~4 ms of them, then yields to the game
    jobs.push({ gen: renderRainGen(ASMR_SR, 7.3, 240, { seed: 5 }), done: (d) => this._loopStereo(d, this.patterGain) });
    jobs.push({ gen: renderRainGen(ASMR_SR, 11.1, 4.5, { seed: 9, plop: true }), done: (d) => this._loopStereo(d, this.plopGain) });
    for (const k of BIRD_KINDS) for (let v = 1; v <= 2; v++) jobs.push(() => { (this.birdBufs[k] = this.birdBufs[k] || []).push(mk(renderBird(k, sr, v))); });
    for (const k of VOICE_KINDS) for (let v = 1; v <= 4; v++) jobs.push({ gen: renderVoiceGen(k, sr, v), done: (d) => { (this.voiceBufs[k] = this.voiceBufs[k] || []).push(mk(d)); } });
    for (let v = 1; v <= 2; v++) jobs.push(() => { this.frogBufs.push(mk(renderFrog(sr, v))); });
    const run = () => {
      const j = jobs[0]; if (!j) return;
      let finished = true;
      try {
        if (typeof j === 'function') j();
        else { const t0 = performance.now(); finished = false; while (performance.now() - t0 < 4) { const r = j.gen.next(); if (r.done) { j.done(r.value); finished = true; break; } } }
      } catch { /* skip a failed job */ }
      if (finished) jobs.shift();
      setTimeout(run, 30);   // small chunks, spaced out: never a visible hitch, even on a phone
    };
    setTimeout(run, 1500);
  }
  // play a pre-rendered buffer: gain, playbackRate, stereo pan, low-pass (distance / walls), reverb send, optional delay in seconds
  _play(buf, o = {}) {
    if (!buf) return;
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = o.rate || 1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp || 9000; lp.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = o.gain ?? 0.2;
    src.connect(lp); lp.connect(g);
    let out = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan || 0; g.connect(p); out = p; }
    out.connect(o.bus || this.natBus);
    if (o.send) { const s = ctx.createGain(); s.gain.value = o.send; g.connect(s); s.connect(this.verbIn); }
    src.start(ctx.currentTime + (o.delay || 0));
  }
  _pick(list) { return list && list.length ? list[(Math.random() * list.length) | 0] : null; }
  // a soft bird call somewhere around you (most are a little distant)
  bird() {
    if (!this.ready) return;
    const h = this._hour, dawn = h < 9, eve = h >= 17;
    const W = dawn ? { koel: 2, warble: 3, trill: 2, tweet: 2, fee: 1.5, cheep: 1, dove: 1.5 } : eve ? { dove: 3, koel: 1.5, tweet: 1, warble: 1, fee: 1 } : { tweet: 3, cheep: 3, dove: 2, fee: 1.5, trill: 1, warble: 1.5, koel: 0.6 };
    let sum = 0; for (const k in W) sum += W[k];
    let x = Math.random() * sum, kind = 'tweet'; for (const k in W) { x -= W[k]; if (x <= 0) { kind = k; break; } }
    const buf = this._pick(this.birdBufs[kind]); if (!buf) return;
    const near = Math.random() < 0.35, mute = this.indoors ? 0.35 : 1;
    const o = { gain: (near ? 0.2 : 0.09) * mute, rate: 0.94 + Math.random() * 0.14, pan: (Math.random() * 2 - 1) * 0.85, lp: (near ? 9000 : 5200) * (this.indoors ? 0.35 : 1), send: near ? 0.3 : 0.75 };
    this._play(buf, o);
    if (Math.random() < 0.3) { const b2 = this._pick(this.birdBufs[kind]); this._play(b2, Object.assign({}, o, { gain: o.gain * 0.7, rate: o.rate * (1.04 + Math.random() * 0.1), pan: -o.pan * 0.8, delay: 0.7 + Math.random() * 1.2 })); }   // an answering bird
  }
  chirp() { this.bird(); }
  // soft human voices: kind = man | woman | child; o.close for a person talking to you
  speak(kind = 'woman', o = {}) {
    if (!this.ready) return;
    const buf = this._pick(this.voiceBufs[kind]); if (!buf) return;
    const close = o.close !== false;
    this._play(buf, { gain: (o.gain ?? (close ? 0.34 : 0.14)) * (this.indoors && !close ? 0.5 : 1), rate: (o.rate || 1) * (0.93 + Math.random() * 0.14), pan: o.pan ?? (Math.random() * 2 - 1) * 0.6, lp: close ? 4800 : (this.indoors ? 1500 : 2300 + Math.random() * 900), send: close ? 0.25 : 0.55, delay: o.delay || 0 });
  }
  // distant chatter: a short exchange between two people
  murmur() {
    if (!this.ready) return;
    const c = this.lv.crowd, r = Math.random(), a = r < 0.4 ? 'woman' : r < 0.75 ? 'man' : 'child';
    const pan = (Math.random() * 2 - 1) * 0.8, gain = 0.07 + 0.1 * c;
    this.speak(a, { close: false, gain, pan });
    if (Math.random() < 0.6) this.speak(a === 'woman' ? 'man' : 'woman', { close: false, gain: gain * 0.85, pan: pan * -0.6, delay: 1.0 + Math.random() * 1.0 });
  }
  frog() {
    if (!this.ready) return;
    this._play(this._pick(this.frogBufs), { gain: 0.1 * (this.indoors ? 0.35 : 1), rate: 0.85 + Math.random() * 0.35, pan: (Math.random() * 2 - 1) * 0.9, lp: 1500, send: 0.5 });
  }
  // called ~2.5x per second with the current world state; crowd ~ how many people are close by (0, 1, 2 ...)
  updateAmbience(clock, weather, season, indoors, crowd = 0) {
    if (!this.ready) return;
    const h = clock.hour, wc = weather.cur, t = this.ctx.currentTime;
    const dry = 1 - clamp(wc.rain * 1.6);
    const base = h >= 5 && h < 9 ? 1 : h >= 9 && h < 17.5 ? 0.5 : h >= 17.5 && h < 19 ? 0.4 : 0;
    this._hour = h; this.indoors = !!indoors;
    this.lv.birds = base * season.birds * dry + (base > 0 && wc.rain > 0 && wc.rain < 0.5 ? 0.08 : 0);   // a few brave birds even in a drizzle
    this.lv.frogs = season.id === 'monsoon' && wc.rain < 0.95 ? clamp((clock.night - 0.3) * 1.6) * (0.6 + 0.4 * clamp(wc.rain * 2)) : 0;
    const day = h >= 6.5 && h < 21.5 ? 1 : 0.25;
    this.lv.crowd = clamp(crowd / 2.2) * day * (1 - clamp(wc.rain * 1.2) * 0.7);
    this.lv.rain = wc.rain; this.lv.wind = wc.wind;
    const cricket = clamp((clock.night - 0.4) * 1.7) * season.insects * dry;
    this.lv.crickets = cricket;
    const m = indoors ? 0.75 : 1;
    this.rainGain.gain.setTargetAtTime(wc.rain * 0.075 * m, t, 0.6);
    this.patterGain.gain.setTargetAtTime(wc.rain * 0.3 * m, t, 0.6);
    this.plopGain.gain.setTargetAtTime(clamp(wc.rain * 1.3) * 0.17 * m, t, 0.6);
    this.roofGain.gain.setTargetAtTime(indoors ? wc.rain * 0.12 : 0, t, 0.8);
    this.envLP.frequency.setTargetAtTime(indoors ? 1900 : 16000, t, 0.45);
    this.windGain.gain.setTargetAtTime(clamp(wc.wind - 0.12) * 0.13 * m, t, 0.8);
    this.rustleGain.gain.setTargetAtTime(clamp(wc.wind - 0.08) * 0.07 * m * (season.id !== 'winter' ? 1 : 0.6), t, 0.8);
    this.cricketGain.gain.setTargetAtTime(cricket * 0.04, t, 1.2);
    this.musicMood = clock.night > 0.5 ? 'night' : 'day';
  }
  // ambient events + gentle generative music; call every frame
  tick(dt, playing) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, L = this.lv;
    this._birdTimer -= dt;
    if (this._birdTimer <= 0) { this._birdTimer = 1.4 + Math.random() * 3.4 - L.birds * 0.9; if (L.birds > 0.04 && Math.random() < Math.min(1, L.birds + 0.25)) this.bird(); }
    this._voiceTimer -= dt;
    if (this._voiceTimer <= 0) { this._voiceTimer = 2.4 + Math.random() * 3.6 - L.crowd * 1.8; if (L.crowd > 0.05 && Math.random() < 0.3 + 0.7 * L.crowd) this.murmur(); }
    this._frogTimer -= dt;
    if (this._frogTimer <= 0) { this._frogTimer = 2 + Math.random() * 4.5 - L.frogs * 1.2; if (L.frogs > 0.05 && Math.random() < L.frogs) this.frog(); }
    if (!playing || Save.settings.music <= 0.01) return;
    if (this.nextNote < t) this.nextNote = t + 0.1;
    while (this.nextNote < t + 0.4) {
      this._note(this.nextNote);
      this.nextNote += this.musicMood === 'day' ? 1.15 : 1.6;
    }
  }
  // sparse, soft sine "bell" notes with a long tail: music that sits under the nature sounds instead of competing with them
  _note(when) {
    const ctx = this.ctx;
    const scale = this.musicMood === 'day' ? [0, 2, 4, 7, 9, 12] : [0, 3, 5, 7, 10, 12];
    const root = this.musicMood === 'day' ? 196 : 164.81;
    this.step++;
    if (Math.random() < 0.5) return;
    const f = root * Math.pow(2, scale[(Math.random() * scale.length) | 0] / 12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(0.075, when + 0.2); g.gain.exponentialRampToValueAtTime(0.0008, when + 3.8);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.003; const g2 = ctx.createGain(); g2.gain.value = 0.16; o2.connect(g2); g2.connect(g);
    g.connect(this.musBus); g.connect(this.delay);
    if (this.verbIn) { const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(this.verbIn); }
    o.start(when); o.stop(when + 4); o2.start(when); o2.stop(when + 4);
    if (this.step % 8 === 0) {   // a warm low note now and then
      const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = root / 2;
      const bg = ctx.createGain(); bg.gain.setValueAtTime(0, when); bg.gain.linearRampToValueAtTime(0.07, when + 0.5); bg.gain.exponentialRampToValueAtTime(0.001, when + 4);
      b.connect(bg); bg.connect(this.musBus); b.start(when); b.stop(when + 4.2);
    }
  }
  // --- building blocks ---
  tone(f, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0, bus) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * this._b, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, type, f0, f1, vol = 0.3, delay = 0, bus) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * this._b, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(bus || this.sfxBus);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  // far-away rolling thunder: slow swell, long soft tail
  thunder(delay = 0.5) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    for (const [dur, f0, vol, off] of [[4.2, 520, 0.22, 0], [2.4, 300, 0.15, 0.35]]) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t + off); f.frequency.exponentialRampToValueAtTime(50, t + off + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + off); g.gain.linearRampToValueAtTime(vol, t + off + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + off + dur);
      src.connect(f); f.connect(g); g.connect(this.ambBus);
      if (this.verbIn) { const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(this.verbIn); }
      src.start(t + off, Math.random()); src.stop(t + off + dur + 0.1);
    }
  }
  sfx(name) {
    if (!this.ready) return;
    this._b = SFX_BOOST[name] || 1;
    try { this._sfx(name); } finally { this._b = 1; }
  }
  _sfx(name) {
    switch (name) {
      case 'tap': this.tone(660, 0.07, 'triangle', 0.18, 220); break;
      case 'ui': this.tone(520, 0.06, 'sine', 0.16, 160); break;
      case 'back': this.tone(420, 0.07, 'sine', 0.14, -120); break;
      case 'coin': this.tone(1320, 0.1, 'square', 0.1); this.tone(1980, 0.18, 'square', 0.08, 0, 0.07); break;
      case 'pickup': this.tone(880, 0.08, 'triangle', 0.2, 500); break;
      case 'pop': this.tone(300, 0.08, 'sine', 0.25, 500); break;
      case 'chop': this.noise(0.09, 'bandpass', 900, 300, 0.5); this.tone(150, 0.1, 'triangle', 0.3, -60); break;
      case 'mine': this.noise(0.07, 'highpass', 2500, 1800, 0.35); this.tone(420, 0.08, 'square', 0.12, -200); break;
      case 'hammer': this.tone(190, 0.1, 'square', 0.22, -80); this.noise(0.05, 'highpass', 3000, 2000, 0.25); break;
      case 'build': [0, 0.1, 0.2].forEach((d, i) => this.tone(330 + i * 110, 0.14, 'triangle', 0.22, 0, d)); break;
      case 'success': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, 0, i * 0.09)); break;
      case 'fail': this.tone(300, 0.3, 'sawtooth', 0.12, -150); break;
      case 'buy': this.tone(1400, 0.06, 'square', 0.1); this.tone(1100, 0.12, 'square', 0.08, 0, 0.06); break;
      case 'water': this.noise(0.5, 'bandpass', 2400, 1800, 0.25); break;
      case 'brush': this.noise(0.12, 'bandpass', 3000, 2500, 0.2); break;
      case 'eat': this.noise(0.08, 'bandpass', 700, 400, 0.4); break;
      case 'sizzle': this.noise(0.5, 'highpass', 4000, 3000, 0.18); break;
      case 'splash': this.noise(0.25, 'bandpass', 1800, 700, 0.3); break;
      case 'horn': this.tone(360, 0.22, 'sawtooth', 0.12); this.tone(450, 0.22, 'sawtooth', 0.1); break;
      case 'door': this.tone(240, 0.12, 'triangle', 0.2, -60); break;
      case 'sleep': [392, 330, 262].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.16, 0, i * 0.3)); break;
      case 'wake': [262, 330, 392, 523].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.16, 0, i * 0.12)); break;
      case 'birthday': [523, 523, 587, 523, 698, 659].forEach((f, i) => this.tone(f, 0.26, 'triangle', 0.22, 0, i * 0.2)); break;
      case 'bell': this.tone(880, 1.3, 'sine', 0.16); this.tone(1320, 1.0, 'sine', 0.08, 0, 0.01); break;
      case 'firework': this.noise(0.5, 'lowpass', 1200, 200, 0.35); break;
      case 'whoosh': this.noise(0.6, 'bandpass', 400, 1800, 0.2); break;
      case 'train': this.tone(220, 0.5, 'sawtooth', 0.1); this.tone(277, 0.5, 'sawtooth', 0.08); break;
      case 'ship': this.tone(130, 0.9, 'sawtooth', 0.14); break;
      case 'plane': this.noise(1.2, 'bandpass', 300, 900, 0.2); break;
      default: this.tone(500, 0.06, 'sine', 0.12);
    }
  }
}
