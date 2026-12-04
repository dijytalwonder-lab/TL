// Touch mini-games: cook (timing), clean (scrub), pick (fresh pick), serve (orders), sort (boxes), quiz (class).
import { h } from '../core/util.js';
import { SEASONS } from '../sim/season.js';

const VEG = ['🥕', '🌽', '🍅', '🥬', '🥦', '🍆'];
const FRUIT = ['🍎', '🍌', '🍇', '🍓', '🍊', '🥭'];
const JUNK = ['🍬', '🍭', '🍟', '🧂'];

export class Minigames {
  constructor(G) {
    this.G = G;
    this.active = false;
    this.el = G.ui.mg_el;
    this.timers = [];
    this.raf = 0;
  }
  clearTimers() { this.timers.forEach((t) => { clearInterval(t); clearTimeout(t); }); this.timers = []; cancelAnimationFrame(this.raf); this.raf = 0; }
  every(fn, ms) { const t = setInterval(fn, ms); this.timers.push(t); return t; }
  after(fn, ms) { const t = setTimeout(fn, ms); this.timers.push(t); return t; }
  box(title, hint) {
    this.el.innerHTML = '';
    const body = h('div');
    const quit = h('button', { class: 'btn grey sm', style: 'position:absolute;right:.6em;top:.5em', onclick: () => this.end({ stars: 0, score: 0, items: {} }, true) }, '✕');
    const box = h('div', { class: 'mgbox' }, quit, h('h3', null, title), h('div', { class: 'hint' }, hint || ''), body);
    this.el.appendChild(box);
    return body;
  }
  run(kind, opts = {}) {
    const G = this.G;
    return new Promise((resolve) => {
      if (this.active) return resolve({ stars: 0, score: 0, items: {} });
      this.active = true;
      this.resolve = resolve;
      G.input.setBlocked(true);
      this.el.classList.add('on');
      G.audio.sfx('ui');
      const fn = this['game_' + kind] || this.game_serve;
      fn.call(this, opts);
    });
  }
  end(result, quit) {
    if (!this.active) return;
    this.clearTimers();
    const done = () => {
      this.el.classList.remove('on'); this.el.innerHTML = '';
      this.active = false;
      this.G.input.setBlocked(this.G.ui.overlays.length > 0);
      const r = this.resolve; this.resolve = null;
      if (r) r(result);
    };
    if (quit) { done(); return; }
    const body = this.el.querySelector('.mgbox');
    body.innerHTML = '';
    body.append(h('div', { class: 'big-icon' }, result.stars >= 3 ? '🏆' : result.stars >= 1 ? '😊' : '🙂'), h('h3', null, result.stars >= 3 ? 'Perfect!' : result.stars >= 2 ? 'Well done!' : 'Good try!'), h('div', { class: 'stars' }, '⭐'.repeat(result.stars) + '☆'.repeat(Math.max(0, 3 - result.stars))), h('button', { class: 'btn teal', style: 'margin-top:.4em', onclick: () => { this.G.audio.sfx('ui'); done(); } }, 'Continue'));
    this.G.audio.sfx(result.stars >= 1 ? 'success' : 'fail');
  }

  // ---------------- cook: stop the marker in the green zone, 3 steps ----------------
  game_cook(o) {
    const steps = [['🔪', 'Chop!', 'Stop the marker in the green zone to chop the ingredients.', 0.34, 1.7], ['🥄', 'Stir!', 'Stir at just the right moment.', 0.26, 2.2], ['🔥', 'Cook!', 'Take it off the heat in time!', 0.18, 2.8]];
    let i = 0, hits = 0, pos = 0, t0 = performance.now(), zone = 0, running = true;
    const body = this.box('Cooking ' + (o.name || 'dinner'), '');
    const icon = h('div', { class: 'big-icon' }), meter = h('div', { class: 'meter' }), zoneEl = h('div', { class: 'zone' }), mk = h('div', { class: 'mk2' });
    meter.append(zoneEl, mk);
    const hint = h('div', { class: 'hint' }), stopBtn = h('button', { class: 'btn coral', style: 'min-width:10em' }, '✋ STOP');
    const prog = h('div', { class: 'stars' }, '○ ○ ○');
    body.append(icon, hint, meter, stopBtn, prog);
    const startStep = () => {
      const s = steps[i];
      icon.textContent = s[0]; hint.textContent = s[1] + ' ' + s[2];
      zone = 0.1 + Math.random() * (0.8 - s[3]);
      zoneEl.style.left = zone * 100 + '%'; zoneEl.style.width = s[3] * 100 + '%';
      t0 = performance.now(); running = true;
    };
    const tick = () => { if (!running) return; const s = steps[i], t = (performance.now() - t0) / 1000; pos = 0.5 + 0.5 * Math.sin(t * s[4] * 2.2 - Math.PI / 2); mk.style.left = pos * 100 + '%'; this.raf = requestAnimationFrame(tick); };
    const stop = () => {
      if (!running) return; running = false;
      const s = steps[i], ok = pos >= zone && pos <= zone + s[3];
      if (ok) hits++;
      this.G.audio.sfx(ok ? 'pop' : 'fail');
      prog.textContent = steps.map((_, k) => (k < i + 1 ? (k < i || ok ? '⭐' : '✖') : '○')).join(' ');
      icon.textContent = ok ? '✨' : '💨';
      i++;
      if (i >= steps.length) this.after(() => this.end({ stars: hits, score: hits }), 700);
      else this.after(() => { startStep(); tick(); }, 650);
    };
    stopBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); stop(); });
    meter.addEventListener('pointerdown', stop);
    startStep(); tick();
  }

  // ---------------- clean: scrub the dirt away ----------------
  game_clean(o) {
    const body = this.box('Scrub-a-dub!', 'Drag your finger over the dirty ' + (o.what || 'dishes') + ' to clean them.');
    const W = 420, Hh = 220;
    const cv = h('canvas', { class: 'scrub', width: W, height: Hh, style: 'width:min(86vw,26em);background:#fff;border-radius:1em' });
    const label = h('div', { class: 'tmr' }, '0%');
    body.append(cv, label);
    const g = cv.getContext('2d');
    // picture underneath
    g.font = '86px serif'; g.textBaseline = 'middle';
    const pics = ['🍽️', '🥣', '🍳', '🥄', '🍴', '🫖'];
    for (let i = 0; i < 6; i++) g.fillText(pics[i], 14 + (i % 3) * 136, 60 + Math.floor(i / 3) * 105);
    // dirt layer on its own canvas
    const dirt = document.createElement('canvas'); dirt.width = W; dirt.height = Hh;
    const d = dirt.getContext('2d');
    d.fillStyle = '#8b6a4a'; d.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 90; i++) { d.fillStyle = ['#7a5a3c', '#9a7a58', '#6e5034'][i % 3]; d.beginPath(); d.arc(Math.random() * W, Math.random() * Hh, 8 + Math.random() * 26, 0, 7); d.fill(); }
    const redraw = () => { g.drawImage(dirt, 0, 0); };
    // base canvas copy to composite
    const base = document.createElement('canvas'); base.width = W; base.height = Hh;
    base.getContext('2d').drawImage(cv, 0, 0);
    const paint = () => { g.clearRect(0, 0, W, Hh); g.fillStyle = '#fff'; g.fillRect(0, 0, W, Hh); g.drawImage(base, 0, 0); redraw(); };
    paint();
    const t0 = performance.now();
    let down = false, last = null, cleaned = 0;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * Hh]; };
    const scrub = (e) => {
      const [x, y] = pt(e);
      d.globalCompositeOperation = 'destination-out'; d.lineWidth = 46; d.lineCap = 'round';
      d.beginPath(); d.moveTo(last ? last[0] : x, last ? last[1] : y); d.lineTo(x, y); d.stroke();
      d.globalCompositeOperation = 'source-over';
      last = [x, y]; paint();
      if (Math.random() < 0.25) this.G.audio.sfx('brush');
    };
    cv.addEventListener('pointerdown', (e) => { down = true; last = null; cv.setPointerCapture(e.pointerId); scrub(e); });
    cv.addEventListener('pointermove', (e) => { if (down) scrub(e); });
    cv.addEventListener('pointerup', () => { down = false; last = null; });
    this.every(() => {
      const data = d.getImageData(0, 0, W, Hh).data; let n = 0, tot = 0;
      for (let y = 0; y < Hh; y += 8) for (let x = 0; x < W; x += 8) { tot++; if (data[(y * W + x) * 4 + 3] < 40) n++; }
      cleaned = n / tot; label.textContent = Math.floor(cleaned * 100) + '% clean';
      const secs = (performance.now() - t0) / 1000;
      if (cleaned > 0.92 || secs > 35) { const stars = cleaned > 0.92 ? (secs < 12 ? 3 : secs < 20 ? 2 : 1) : cleaned > 0.6 ? 1 : 0; this.end({ stars, score: cleaned }); }
    }, 350);
  }

  // ---------------- pick: grab fresh produce, avoid junk ----------------
  game_pick(o) {
    const season = SEASONS[o.season || 'spring'];
    const body = this.box('Fresh Pick!', 'Grab fruit and veggies as fast as you can. Avoid the sweets (-1 s)!');
    let time = 16, veg = 0, fruit = 0;
    const timer = h('div', { class: 'tmr' }, '⏱ 16'), tally = h('div', { class: 'tmr' }, '🥕 0   🍎 0'), shelf = h('div', { class: 'shelf' });
    body.append(h('div', { class: 'row', style: 'justify-content:center;gap:1.5em' }, timer, tally), shelf);
    const rnd = (a) => a[Math.floor(Math.random() * a.length)];
    const make = () => {
      const r = Math.random();
      if (r < 0.15) return ['junk', rnd(JUNK)];
      if (r < 0.58) return ['veg', rnd(VEG)];
      return ['fruit', rnd(FRUIT)];
    };
    void season;
    const cells = [];
    for (let i = 0; i < 18; i++) {
      const b = h('button', { class: 'prod' });
      const setItem = () => { const [k, e] = make(); b.dataset.k = k; b.textContent = e; };
      setItem();
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const k = b.dataset.k;
        if (k === 'junk') { time -= 1; this.G.audio.sfx('fail'); }
        else { if (k === 'veg') veg++; else fruit++; this.G.audio.sfx('pickup'); }
        tally.textContent = '🥕 ' + veg + '   🍎 ' + fruit;
        setItem();
      });
      shelf.append(b); cells.push(b);
    }
    this.every(() => {
      time -= 0.1; timer.textContent = '⏱ ' + Math.max(0, Math.ceil(time));
      if (time <= 0) { const n = veg + fruit; this.end({ stars: n >= 14 ? 3 : n >= 9 ? 2 : n >= 4 ? 1 : 0, score: n, items: { veg, fruit } }); }
    }, 100);
  }

  // ---------------- serve: match the customer's order ----------------
  game_serve(o) {
    const menu = ['☕', '🥐', '🥛', '🍞', '🥕', '🍎', '🍰', '🍋'];
    const body = this.box('Serve the customers!', 'Tap the item the customer asks for before they lose patience. (' + (o.name || 'Shop') + ')');
    let n = 0, ok = 0, want = '', patience = 1;
    const cust = h('div', { class: 'big-icon' }), bubble = h('div', { class: 'big-icon', style: 'font-size:2.4em' }), bar = h('div', { class: 'prog' }, h('b')), tally = h('div', { class: 'tmr' });
    const row = h('div', { class: 'row', style: 'justify-content:center' });
    body.append(h('div', { class: 'row', style: 'justify-content:center;gap:1em' }, cust, bubble), bar, row, tally);
    const next = () => {
      if (n >= 8) return this.end({ stars: ok >= 8 ? 3 : ok >= 6 ? 2 : ok >= 3 ? 1 : 0, score: ok });
      n++; patience = 1;
      cust.textContent = ['🧑', '👩', '👨', '🧓', '👧', '👦'][Math.floor(Math.random() * 6)];
      const opts = menu.slice().sort(() => Math.random() - 0.5).slice(0, 4);
      want = opts[Math.floor(Math.random() * 4)];
      bubble.textContent = '💭 ' + want;
      row.innerHTML = '';
      opts.forEach((e) => row.append(h('button', { class: 'prod', onpointerdown: (ev) => { ev.preventDefault(); answer(e === want); } }, e)));
      tally.textContent = 'Customer ' + n + '/8   ✔ ' + ok;
    };
    const answer = (right) => { if (right) { ok++; this.G.audio.sfx('coin'); } else this.G.audio.sfx('fail'); next(); };
    this.every(() => { patience -= 0.035; bar.firstChild.style.width = Math.max(0, patience * 100) + '%'; if (patience <= 0) answer(false); }, 100);
    next();
  }

  // ---------------- sort: colour boxes into bins ----------------
  game_sort(o) {
    const cols = [['🟥', '#e5483f'], ['🟦', '#3e7bd6'], ['🟩', '#4caf62']];
    const body = this.box('Sort the packages!', 'Tap the bin with the same colour as the box. (' + (o.name || 'Depot') + ')');
    let n = 0, ok = 0, want = 0, patience = 1;
    const box = h('div', { class: 'big-icon', style: 'font-size:4em' }), bar = h('div', { class: 'prog' }, h('b')), tally = h('div', { class: 'tmr' });
    const row = h('div', { class: 'row', style: 'justify-content:center;gap:1em' });
    cols.forEach((c, i) => row.append(h('button', { class: 'prod', style: 'background:' + c[1] + ';min-width:3em;color:#fff', onpointerdown: (e) => { e.preventDefault(); answer(i === want); } }, '📦')));
    body.append(box, bar, row, tally);
    const next = () => {
      if (n >= 12) return this.end({ stars: ok >= 12 ? 3 : ok >= 9 ? 2 : ok >= 5 ? 1 : 0, score: ok });
      n++; patience = 1; want = Math.floor(Math.random() * 3); box.textContent = cols[want][0]; tally.textContent = 'Package ' + n + '/12   ✔ ' + ok;
    };
    const answer = (right) => { if (right) { ok++; this.G.audio.sfx('pop'); } else this.G.audio.sfx('fail'); next(); };
    this.every(() => { patience -= 0.04; bar.firstChild.style.width = Math.max(0, patience * 100) + '%'; if (patience <= 0) answer(false); }, 100);
    next();
  }

  // ---------------- quiz: class time ----------------
  game_quiz() {
    const age = this.G.life.age;
    const body = this.box('Class time!', 'Answer 3 questions to earn stars.');
    let n = 0, ok = 0;
    const q = h('div', { style: 'font-size:1.8em;font-weight:700;margin:.3em 0' }), row = h('div', { class: 'row', style: 'justify-content:center' }), tally = h('div', { class: 'tmr' });
    body.append(q, row, tally);
    const make = () => {
      let a, b, text, ans;
      if (age < 9) { a = 1 + Math.floor(Math.random() * 9); b = 1 + Math.floor(Math.random() * 9); text = a + ' + ' + b + ' = ?'; ans = a + b; }
      else if (age < 14) { a = 2 + Math.floor(Math.random() * 8); b = 2 + Math.floor(Math.random() * 8); text = a + ' × ' + b + ' = ?'; ans = a * b; }
      else { a = 10 + Math.floor(Math.random() * 40); b = 5 + Math.floor(Math.random() * 30); text = a + ' + ' + b + ' − 7 = ?'; ans = a + b - 7; }
      const set = new Set([ans]);
      while (set.size < 3) set.add(ans + Math.floor(Math.random() * 7) - 3 || ans + 4);
      return { text, ans, opts: [...set].sort(() => Math.random() - 0.5) };
    };
    const next = () => {
      if (n >= 3) return this.end({ stars: Math.max(ok, 1), score: ok });
      n++; const k = make(); q.textContent = k.text; row.innerHTML = '';
      k.opts.forEach((v) => row.append(h('button', { class: 'btn', style: 'min-width:4em;font-size:1.3em', onclick: () => { if (v === k.ans) { ok++; this.G.audio.sfx('coin'); } else this.G.audio.sfx('fail'); next(); } }, String(v))));
      tally.textContent = 'Question ' + n + '/3  ✔ ' + ok;
    };
    next();
  }
}
