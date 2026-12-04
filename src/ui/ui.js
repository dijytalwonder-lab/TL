// HUD + panels + dialogs (DOM). Everything touch-first, landscape.
import { h, fmtNum } from '../core/util.js';
import { Save } from '../core/save.js';
import { DAY_NAMES, DAY_SHORT, MONTH_NAMES, MONTH_SHORT, seasonOfMonth } from '../sim/clock.js';
import { SEASONS } from '../sim/season.js';
import { WEATHER } from '../sim/weather.js';
import { FESTIVALS, activeFestival, upcomingFestival, festivalOn } from '../sim/festivals.js';
import { RES, RES_ORDER, SELL, SHOPS, EAT, SHIRT_NAMES } from '../data/items.js';
import { BUILDINGS, CATS, cityLevelOf, CITY_LEVELS } from '../data/buildings.js';
import { STAGES, UNLOCK_AGES } from '../data/stages.js';
import { HOME_TIERS, DESTS } from '../data/worlds.js';
import { GOALS } from '../sim/quests.js';
import { nextDeparture, TIMETABLE } from '../sim/schedule.js';
import { fmtHour } from '../sim/clock.js';
import { SHIRTS, HATS } from '../gfx/person.js';
import { PAL } from '../gfx/mat.js';

const MENU_FOOD = {
  cafe: [
    { icon: '☕', name: 'Hot chai', price: 5, hunger: 6, fun: 12 }, { icon: '🥪', name: 'Sandwich', price: 10, hunger: 26, fun: 4 },
    { icon: '🧁', name: 'Cupcake', price: 7, hunger: 10, fun: 16 }, { icon: '🧃', name: 'Fresh juice', price: 6, hunger: 8, fun: 8 }
  ],
  restaurant: [
    { icon: '🍛', name: 'Curry & rice', price: 18, hunger: 55, fun: 10 }, { icon: '🍕', name: 'Pizza slice', price: 12, hunger: 36, fun: 10 },
    { icon: '🍜', name: 'Noodles', price: 15, hunger: 44, fun: 8 }, { icon: '🍰', name: 'Dessert', price: 10, hunger: 12, fun: 22 }
  ]
};

export class UI {
  constructor(G) {
    this.G = G;
    this.root = document.getElementById('ui');
    this.toastQ = [];
    this.floats = [];
    this.markers = new Map();
    this.acc = 1;
    this.overlays = [];
    this.curAct = null;
    this.cache = {};
    this.calView = null;
    this.buildHud();
  }
  get modalOpen() { return this.overlays.length > 0 || !!this.dlgEl || this.G.mode === 'title'; }
  q(id) { return this.root.querySelector('#' + id); }

  // ---------------------------------------------------------------- HUD
  buildHud() {
    const G = this.G;
    const needIcons = [['energy', '⚡'], ['hunger', '🍽️'], ['hygiene', '🫧'], ['fun', '🎈']];
    this.hud = h('div', { id: 'hud' },
      h('div', { id: 'me', class: 'card hit' }, h('div', { class: 'face', id: 'face' }, '🙂'),
        h('div', null, h('div', { class: 'nm', id: 'nm' }), h('div', { class: 'sub', id: 'sub' }),
          h('div', { class: 'needs', id: 'needs' }, needIcons.map(([k, i]) => h('div', { class: 'need', 'data-k': k }, h('i', null, i), h('div', { class: 'bar' }, h('b')))))),
        ),
      h('div', { id: 'timecard', class: 'card' },
        h('div', { class: 't1', id: 't1' }), h('div', { class: 't2', id: 't2' }),
        h('div', { class: 'sunarc' }, h('b', { id: 'sunmk' }, '☀️')),
        h('div', { class: 't3' }, [
          h('button', { class: 'tc', id: 'tpause', onclick: () => { G.clock.togglePause(); G.audio.sfx('ui'); } }, '⏸'),
          ...[1, 2, 4].map((s) => h('button', { class: 'tc', 'data-s': s, onclick: () => { G.clock.setSpeed(s); G.audio.sfx('ui'); } }, s + '×'))
        ]),
        h('div', { id: 'fest', class: 'hidden' })),
      h('div', { id: 'rightcol' },
        h('div', { id: 'res' }),
        h('div', { id: 'menu' }, [
          this.rb('🏗️', 'Build', () => G.build.active ? G.build.close() : G.build.open()),
          this.rb('🗺️', 'Map', () => this.openMap()),
          this.rb('📋', 'Daily list', () => this.openQuests(), 'qdot'),
          this.rb('🎒', 'Bag', () => this.openBag()),
          this.rb('⋯', 'More', () => this.openMore())
        ])),
      h('div', { id: 'stickbase' }, h('div', { id: 'stickknob' })),
      h('div', { id: 'act' }, h('div', { id: 'actlabel', class: 'hidden' }), h('button', { id: 'actbtn', class: 'idle', onclick: () => this.pressAction() }, '👋')),
      h('div', { id: 'side' }, [
        h('button', { class: 'rbtn hidden', id: 'ridebtn', onclick: () => this.toggleRide() }, '🚲'),
        h('button', { class: 'rbtn', onclick: () => G.cam.zoomBy(0.8) }, '＋'),
        h('button', { class: 'rbtn', onclick: () => G.cam.zoomBy(1.25) }, '－'),
        h('button', { class: 'rbtn', onclick: () => { G.cam.rotate(Math.PI / 4); G.audio.sfx('tap'); } }, '⟳'),
        h('button', { class: 'rbtn', onclick: () => { G.cam.rotate(-Math.PI / 4); G.audio.sfx('tap'); } }, '⟲')
      ]),
      h('div', { id: 'bar' }, h('div', { id: 'toasts' })),
      h('div', { id: 'busbar', class: 'card hidden' }),
      h('div', { id: 'buildbar', class: 'card hidden' }),
      h('div', { id: 'floats' })
    );
    this.root.appendChild(this.hud);
    // top bar: profile | clock | resources + menu (one flex row, so nothing can collide)
    const top = h('div', { id: 'top' });
    this.hud.insertBefore(top, this.hud.firstChild);
    top.append(this.q('me'), this.q('timecard'), this.q('rightcol'));
    this.q('me').addEventListener('click', () => { G.audio.sfx('ui'); this.openPeople(); });
    this.q('timecard').addEventListener('click', (e) => { if (!e.target.closest('.tc')) { G.audio.sfx('ui'); this.openCalendar(); } });
    this.fade_el = h('div', { id: 'fade' });
    this.root.appendChild(this.fade_el);
    this.prog_el = h('div', { id: 'prog', class: 'card hidden' });
    this.root.appendChild(this.prog_el);
    this.mg_el = h('div', { id: 'mg' });
    this.root.appendChild(this.mg_el);
    this.stickBase = this.q('stickbase'); this.stickKnob = this.q('stickknob');
    this.actBtn = this.q('actbtn'); this.actLabel = this.q('actlabel');
    G.events.on('quests', () => this.refreshQuestDot());
    G.events.on('buildstate', () => this.refreshBuildBar());
    G.events.on('buildmode', (on) => { this.refreshBuildBar(); this.hud.classList.toggle('building', on); this.q('act').classList.toggle('hidden', on); this.q('side').classList.toggle('hidden', false); });
    G.events.on('buildselect', (b) => this.refreshBuildBar(b));
    G.events.on('timecontrol', () => this.refreshTimeButtons());
  }
  rb(icon, title, fn, id) {
    const b = h('button', { class: 'rbtn', title, id, onclick: () => { this.G.audio.sfx('ui'); fn(); } }, icon);
    return b;
  }
  show(on) { this.hud.classList.toggle('hidden', !on); }

  // ---------------------------------------------------------------- toasts, floats, celebrate
  toast(msg, icon) {
    const t = h('div', { class: 'toast' }, (icon ? icon + ' ' : '') + msg);
    const box = this.q('toasts');
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3100);
  }
  celebrate(title, sub, icon) {
    const el = h('div', { class: 'cele' }, h('div', { class: 'big' }, icon || '🎉'), h('div', { class: 'h' }, title), sub ? h('div', { class: 's' }, sub) : null);
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 3300);
    const P = this.G.player, w = this.G.world;
    if (w && P) w.fx.burst(P.x, 1.4, P.z, [0xffd23f, 0xff6b9a, 0x6bd0ff, 0x8fe08f][Math.floor(Math.random() * 4)], 24, 2.8, 1.2, 2);
  }
  floatAt(x, y, z, text) {
    const el = h('div', { class: 'fl' }, text);
    this.q('floats').appendChild(el);
    this.floats.push({ el, x, y, z, t: 0 });
  }
  setMarker(id, x, y, z, icon, onTap) {
    let m = this.markers.get(id);
    if (!m) {
      const el = h('div', { class: 'mk', onclick: (e) => { e.stopPropagation(); onTap && onTap(); } }, icon);
      this.q('floats').appendChild(el);
      m = { el, x, y, z, icon }; this.markers.set(id, m);
    }
    m.x = x; m.y = y; m.z = z; m.seen = true;
    if (m.icon !== icon) { m.el.textContent = icon; m.icon = icon; }
  }
  fade(on, secs = 0.8, cb) {
    this.fade_el.style.transition = 'opacity ' + secs + 's';
    this.fade_el.classList.toggle('on', on);
    if (cb) setTimeout(cb, secs * 1000 + 30);
  }
  progress(label, icon, p, onCancel) {
    const el = this.prog_el;
    if (el.classList.contains('hidden') || onCancel) {
      el.classList.remove('hidden');
      if (onCancel) { el.innerHTML = ''; el.append(h('div', { style: 'font-size:1.5em' }, icon || '⏳'), h('div', { style: 'flex:1' }, h('div', { style: 'font-weight:600' }, label), h('div', { class: 'pbar' }, h('b', { id: 'pgb' }))), h('button', { class: 'btn grey sm', onclick: onCancel }, '✕')); }
    }
    const b = el.querySelector('#pgb'); if (b) b.style.width = Math.round(p * 100) + '%';
  }
  progressEnd() { this.prog_el.classList.add('hidden'); }
  // journey bar (train / ship / plane cutscene)
  showTravel(text, icon, onSkip) {
    this.hideTravel();
    this.travel_el = h('div', { class: 'card', style: 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--sab) + 1em);z-index:15;display:flex;gap:.6em;align-items:center;min-width:19em' },
      h('span', { style: 'font-size:1.6em' }, icon), h('div', { style: 'flex:1' }, h('div', { style: 'font-weight:600' }, text), h('div', { class: 'pbar', style: 'height:.7em;background:rgba(120,90,50,.2);border-radius:.5em;overflow:hidden;margin-top:.2em' }, h('b', { id: 'trvb', style: 'display:block;height:100%;width:0;background:linear-gradient(90deg,#6fd6c8,#35b5a5)' }))),
      h('button', { class: 'btn grey sm', onclick: onSkip }, 'Skip ▶▶'));
    this.root.appendChild(this.travel_el);
  }
  setTravel(p) { const b = this.travel_el && this.travel_el.querySelector('#trvb'); if (b) b.style.width = Math.round(p * 100) + '%'; }
  hideTravel() { if (this.travel_el) { this.travel_el.remove(); this.travel_el = null; } }

  // dialog box (NPC chat)
  dialog(o) {
    this.closeDialog();
    const G = this.G;
    const el = h('div', { class: 'dlg card' },
      h('div', { class: 'who' }, h('span', { class: 'ic' }, o.icon || '🙂'), h('span', null, o.name), o.meta ? h('span', { class: 'hearts' }, o.meta) : null),
      h('div', { class: 'tx' }, o.text),
      h('div', { class: 'row' }, o.buttons.map((b) => h('button', { class: 'btn sm ' + (b.cls || ''), onclick: () => { G.audio.sfx('ui'); this.closeDialog(); b.fn && b.fn(); } }, b.label))));
    this.root.appendChild(el);
    this.dlgEl = el;
    G.input.setBlocked(true);
  }
  closeDialog() { if (this.dlgEl) { this.dlgEl.remove(); this.dlgEl = null; this.G.input.setBlocked(this.overlays.length > 0); } }
  choice(title, icon, options) {
    this.dialog({
      name: title, icon, text: '',
      buttons: options.map((o) => ({ label: o.label, cls: o.disabled ? 'off' : '', fn: o.fn }))
    });
    this.dlgEl.querySelector('.tx').remove();
  }

  // ---------------------------------------------------------------- generic panel
  panel(title, body, o = {}) {
    const G = this.G;
    const close = () => { ov.remove(); this.overlays = this.overlays.filter((q) => q !== ov); G.input.setBlocked(this.overlays.length > 0 || !!this.dlgEl); o.onClose && o.onClose(); G.audio.sfx('back'); };
    const ov = h('div', { class: 'ov', onclick: (e) => { if (e.target === ov) close(); } },
      h('div', { class: 'panel ' + (o.cls || '') }, h('div', { class: 'ph' }, h('span', null, title), h('button', { class: 'x', onclick: close }, '✕')), h('div', { class: 'pb' }, body)));
    this.root.appendChild(ov);
    this.overlays.push(ov);
    G.input.setBlocked(true);
    ov.close = close;
    return ov;
  }
  closeAll() { for (const o of [...this.overlays]) o.close(); }
  tab(list, cur, fn) { return h('div', { class: 'tabs' }, list.map(([id, label]) => h('button', { class: 'tab' + (id === cur ? ' on' : ''), onclick: () => fn(id) }, label))); }

  // ---------------------------------------------------------------- more menu
  openMore() {
    const G = this.G;
    const go = (fn) => () => { ov.close(); fn(); };
    const item = (icon, name, sub, fn) => h('button', { class: 'tile', onclick: go(fn) }, h('div', { class: 'ic' }, icon), h('div', { class: 'nm' }, name), h('div', { class: 'sm' }, sub));
    const body = h('div', { class: 'grid' }, [
      item('📅', 'Calendar', 'Dates and festivals', () => this.openCalendar()),
      item('👥', 'People', 'Family and friends', () => this.openPeople()),
      item('⚙️', 'Settings', 'Time, sound, graphics', () => this.openSettings()),
      item('💾', 'Save', 'Save your life now', () => { G.saveGame(); this.toast('Game saved', '💾'); }),
      item('🏠', 'Title screen', 'Back to the start', () => G.toTitle())
    ]);
    const ov = this.panel('More', body, { cls: 'small' });
  }

  // ---------------------------------------------------------------- bag
  openBag(tab = 'items') {
    const G = this.G, inv = G.save.inv;
    const body = h('div');
    const draw = (t) => {
      body.innerHTML = '';
      body.append(this.tab([['items', '🎒 Resources'], ['stuff', '🧸 Collection']], t, (id) => draw(id)));
      if (t === 'items') {
        body.append(h('div', { class: 'grid' }, ['coins', ...RES_ORDER].map((k) => {
          const cap = G.eco.cap(k), n = inv[k] || 0;
          return h('div', { class: 'tile' }, h('div', { class: 'ic' }, RES[k].icon), h('div', { class: 'nm' }, RES[k].name), h('div', { class: 'sm' }, k === 'coins' ? fmtNum(n) : n + ' / ' + cap), k !== 'coins' ? h('div', { class: 'prog' }, h('b', { style: 'width:' + Math.min(100, (n / cap) * 100) + '%' })) : null);
        })));
        body.append(h('p', { class: 'hint', style: 'margin:.6em 0 0;color:var(--ink2)' }, 'Build warehouses to carry more. Sell extras at the market.'));
      } else {
        const own = G.save.owned, fest = G.save.festival.items;
        const tiles = [];
        own.toys.forEach((k) => tiles.push(['🧸', k, 'Toy']));
        own.outfits.forEach((k) => tiles.push(['👕', SHIRT_NAMES[k] || k, 'Outfit']));
        own.hats.forEach((k) => tiles.push(['🎩', k, 'Hat']));
        for (const f of FESTIVALS) for (const it of f.items) if (fest.includes(it.id)) tiles.push([it.icon, it.name, f.name]);
        UNLOCK_AGES.filter((u) => G.life.age >= u.age).forEach((u) => tiles.push([u.icon, u.name.split(',')[0], 'Unlocked']));
        body.append(h('div', { class: 'grid' }, tiles.map(([i, n, s]) => h('div', { class: 'tile' }, h('div', { class: 'ic' }, i), h('div', { class: 'nm' }, n), h('div', { class: 'sm' }, s)))));
      }
    };
    draw(tab);
    this.panel('Bag', body);
  }

  // ---------------------------------------------------------------- quests
  openQuests() {
    const G = this.G, Q = G.quests;
    const body = h('div');
    const dt = G.clock.dayType;
    const draw = (t) => {
      body.innerHTML = '';
      body.append(this.tab([['day', '📋 Today'], ['goals', '🏆 Life goals']], t, draw));
      if (t === 'day') {
        body.append(h('div', { style: 'margin-bottom:.4em;color:var(--ink2)' }, (dt === 'weekday' ? '🏫 Weekday routine' : dt === 'saturday' ? '🛍️ Saturday: shopping, fun and family' : '🌳 Sunday: rest, outings and friends') + ((Q.data.streak || 0) ? '  ·  🔥 ' + Q.data.streak + ' day streak' : '')));
        const gd = G.guide, cur = gd.task();
        body.append(h('div', { class: 'list' }, Q.tasks.map((tk) => { const done = tk.p >= tk.n; return h('div', { class: 'item' }, h('span', { class: 'ic' }, tk.icon), h('div', { class: 'tx' }, tk.text, h('div', { class: 'prog' }, h('b', { style: 'width:' + (tk.p / tk.n) * 100 + '%' })), done ? null : h('small', null, '(' + tk.p + '/' + tk.n + ') ' + gd.how(tk))), done ? h('span', null, '✅') : h('button', { class: 'btn sm ' + (cur === tk && gd.enabled ? 'teal' : ''), onclick: () => { gd.select(tk.id); this.closeAll(); } }, cur === tk && gd.enabled ? '📍 Guiding' : '📍 Show me')); })));
        body.append(h('div', { style: 'margin-top:.5em' }, h('button', { class: 'btn sm grey', onclick: () => { Save.settings.guide = !gd.enabled; Save.saveSettings(); draw('day'); } }, '📍 Guide arrow: ' + (gd.enabled ? 'On' : 'Off'))));
        body.append(h('div', { style: 'margin-top:.5em;color:var(--ink2);font-size:.9em' }, 'Finish everything for a daily bonus. The list changes with your age and the day of the week.'));
      } else {
        body.append(h('div', { class: 'list' }, GOALS.map((g) => { const s = Q.goalState(g); return h('div', { class: 'item' }, h('span', { class: 'ic' }, g.icon), h('div', { class: 'tx' }, g.text, h('small', null, 'Reward: ' + Object.keys(g.reward).map((k) => RES[k].icon + g.reward[k]).join(' ')), h('div', { class: 'prog' }, h('b', { style: 'width:' + (s.p / s.n) * 100 + '%' }))), h('span', null, s.done ? '✅' : s.p + '/' + s.n)); })));
      }
    };
    draw('day');
    this.panel('Daily life', body);
  }
  refreshQuestDot() {
    const b = this.q('menu') && this.q('menu').children[2];
    if (!b) return;
    const pending = this.G.quests.tasks.some((t) => t.p < t.n);
    let d = b.querySelector('.dot');
    if (pending && !d) b.append(h('i', { class: 'dot' })); else if (!pending && d) d.remove();
  }

  // ---------------------------------------------------------------- calendar
  openCalendar() {
    const G = this.G, clock = G.clock, today = clock.date;
    if (!this.calView) this.calView = { y: today.year, m: today.month };
    this.calView = { y: today.year, m: today.month };
    const body = h('div');
    const draw = () => {
      const { y, m } = this.calView;
      body.innerHTML = '';
      const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
      const len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const season = SEASONS[seasonOfMonth(m)];
      body.append(h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:.4em' },
        h('button', { class: 'btn sm grey', onclick: () => { this.calView.m--; if (this.calView.m < 0) { this.calView.m = 11; this.calView.y--; } draw(); } }, '◀'),
        h('div', { style: 'font-weight:700;font-size:1.15em' }, MONTH_NAMES[m] + ' ' + y + '  ' + season.icon + ' ' + season.name),
        h('button', { class: 'btn sm grey', onclick: () => { this.calView.m++; if (this.calView.m > 11) { this.calView.m = 0; this.calView.y++; } draw(); } }, '▶')));
      const cells = DAY_SHORT.map((d) => h('div', { class: 'dh' }, d));
      for (let i = 0; i < first; i++) cells.push(h('div'));
      for (let d = 1; d <= len; d++) {
        const wd = (first + d - 1) % 7, f = festivalOn(m, d), isToday = y === today.year && m === today.month && d === today.day;
        cells.push(h('div', { class: 'd' + (wd >= 5 ? ' we' : '') + (f ? ' fest' : '') + (isToday ? ' today' : '') }, h('span', null, d), f ? h('small', null, f.icon) : null));
      }
      body.append(h('div', { class: 'cal' }, cells));
      const up = upcomingFestival(clock);
      body.append(h('div', { class: 'item', style: 'margin-top:.6em' }, h('span', { class: 'ic' }, up.f.icon), h('div', { class: 'tx' }, up.f.name, h('small', null, up.days === 0 ? 'Today!' : 'in ' + up.days + ' day' + (up.days > 1 ? 's' : '') + ' · ' + up.f.note))));
      body.append(h('div', { style: 'margin-top:.4em;color:var(--ink2);font-size:.88em' }, 'Mon-Fri: school and work · Saturday: shopping & family · Sunday: rest, outings & events. 1 game day = ' + Save.settings.dayMinutes + ' real minutes.'));
    };
    draw();
    this.panel('Calendar', body);
  }

  // ---------------------------------------------------------------- people
  openPeople() {
    const G = this.G, rel = G.save.rel;
    const list = G.world.npcs ? G.world.npcs.list : [];
    const body = h('div', { class: 'list' }, list.map((n) => {
      const b = (rel[n.id] && rel[n.id].b) || 0, hearts = Math.floor(b / 20);
      return h('div', { class: 'item' }, h('span', { class: 'ic' }, n.role === 'family' ? (n.gender === 'f' ? '👩' : '👨') : n.role === 'child' ? '🧒' : n.role === 'elder' ? '🧓' : '🙂'), h('div', { class: 'tx' }, n.name, h('small', null, n.role[0].toUpperCase() + n.role.slice(1) + ' · age ' + Math.floor(n.age))), h('span', { class: 'hearts' }, '❤'.repeat(hearts) + '♡'.repeat(5 - hearts)));
    }));
    if (!list.length) body.append(h('div', null, 'Nobody lives here yet.'));
    this.panel('People & friends', body);
  }

  // ---------------------------------------------------------------- settings
  openSettings() {
    const G = this.G, S = Save.settings;
    const body = h('div', { class: 'list' });
    const chips = (label, opts, cur, fn) => h('div', null, h('div', { style: 'font-weight:600;margin-bottom:.2em' }, label), h('div', { class: 'chips', style: 'justify-content:flex-start' }, opts.map(([v, l]) => h('button', { class: 'chip' + (v === cur ? ' on' : ''), onclick: (e) => { fn(v); [...e.target.parentNode.children].forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); Save.saveSettings(); } }, l))));
    const slider = (label, key, fn) => h('div', { class: 'row' }, h('span', { style: 'width:9em;font-weight:600' }, label), h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S[key], oninput: (e) => { S[key] = +e.target.value; fn && fn(); Save.saveSettings(); } }));
    body.append(
      chips('⏱️ Day length (real minutes per game day)', [[10, '10'], [15, '15'], [18, '18 (default)'], [20, '20'], [30, '30']], S.dayMinutes, (v) => { S.dayMinutes = v; G.toast && 0; }),
      chips('🎂 Life pace (seconds per year of age)', [[150, 'Slow'], [90, 'Normal'], [45, 'Fast'], [0, 'Frozen']], S.lifePace, (v) => { S.lifePace = v; }),
      chips('🕒 Clock', [[false, '12-hour'], [true, '24-hour']], S.h24, (v) => { S.h24 = v; }),
      chips('🔋 Frame rate (30 fps saves battery and heat)', [[60, '60 fps'], [30, 'Battery saver 30']], S.fps || 60, (v) => { S.fps = v; }),
      chips('🎮 Graphics', [['auto', 'Auto'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']], S.quality, (v) => { S.quality = v; G.applyQuality(); }),
      slider('🔍 Tilt-shift blur', 'tilt'),
      slider('🎵 Music', 'music', () => G.audio.applyVolumes()), slider('🔊 Effects', 'sfx', () => G.audio.applyVolumes()), slider('🐦 Ambience', 'ambience', () => G.audio.applyVolumes()),
      h('div', { class: 'row' },
        h('button', { class: 'btn teal sm', onclick: () => { G.saveGame(); this.toast('Game saved', '💾'); } }, '💾 Save now'),
        h('button', { class: 'btn grey sm', onclick: () => { this.closeAll(); G.toTitle(); } }, '🏠 Title screen'),
        h('button', { class: 'btn coral sm', onclick: () => { if (confirm('Delete your life and start over?')) { Save.wipe(); location.reload(); } } }, '🗑️ New life')),
      h('div', { style: 'color:var(--ink2);font-size:.85em' }, 'Tip: speed 1×/2×/4× and pause are in the clock at the top. Sleep in a bed to skip to morning.')
    );
    this.panel('Settings', body);
  }

  // ---------------------------------------------------------------- shop
  openShop(shopId, building) {
    const G = this.G, shop = SHOPS[shopId] || SHOPS.market;
    const shops = [shopId];
    if (building && building.def.shop2) shops.push(building.def.shop2);
    let cur = shops[0];
    const body = h('div');
    const ov = this.panel(shop.name, body);
    const draw = (mode) => {
      body.innerHTML = '';
      const tabs = [];
      for (const s of shops) tabs.push(['buy:' + s, SHOPS[s].icon + ' ' + SHOPS[s].name]);
      tabs.push(['sell', '💰 Sell']);
      body.append(h('div', { class: 'row', style: 'justify-content:space-between' }, this.tab(tabs, mode, draw), h('span', { class: 'pill coin', id: 'shopcoins' }, '🪙 ' + G.eco.coins)));
      if (mode.startsWith('buy:')) {
        cur = mode.slice(4);
        const items = SHOPS[cur].items.concat(cur === 'market' && false ? [] : []);
        body.append(h('div', { class: 'grid' }, items.map((it) => {
          const owned = (it.own && G.save.owned[it.own]) || (it.shirt && G.save.owned.outfits.includes(it.shirt)) || (it.hat && G.save.owned.hats.includes(it.hat)) || (it.toy && G.save.owned.toys.includes(it.toy));
          const can = G.eco.coins >= it.price && !owned;
          return h('div', { class: 'tile' + (owned ? ' done' : '') }, h('div', { class: 'ic' }, it.icon), h('div', { class: 'nm' }, it.name), h('div', { class: 'sm' }, it.give ? Object.keys(it.give).map((k) => '+' + it.give[k] + ' ' + RES[k].name.toLowerCase()).join(', ') : owned ? 'Owned' : 'Keep forever'),
            owned ? h('div', { class: 'cost' }, '✔ Owned') : h('button', { class: 'btn sm ' + (can ? 'teal' : 'off'), style: 'margin-top:.3em', onclick: () => { this.buyItem(it); draw(mode); } }, '🪙 ' + it.price));
        })));
      } else {
        const rows = RES_ORDER.filter((k) => SELL[k] && (G.save.inv[k] || 0) > 0);
        if (!rows.length) body.append(h('div', { style: 'padding:1em;text-align:center;color:var(--ink2)' }, 'Nothing to sell yet. Chop trees, mine rocks and pick fruit!'));
        body.append(h('div', { class: 'list' }, rows.map((k) => h('div', { class: 'item' }, h('span', { class: 'ic' }, RES[k].icon), h('div', { class: 'tx' }, RES[k].name + ' × ' + G.save.inv[k], h('small', null, '🪙 ' + SELL[k] + ' each')),
          h('button', { class: 'btn sm', onclick: () => { G.eco.sell(k, 1); G.audio.sfx('coin'); draw('sell'); } }, 'Sell 1'),
          h('button', { class: 'btn sm teal', onclick: () => { const g = G.eco.sell(k, G.save.inv[k]); G.audio.sfx('coin'); this.toast('Sold for ' + g + '🪙', '💰'); draw('sell'); } }, 'Sell all')))));
      }
    };
    draw('buy:' + cur);
    G.quests.event('shop');
    return ov;
  }
  buyItem(it) {
    const G = this.G;
    if (G.eco.coins < it.price) { this.toast('Not enough coins', '🪙'); G.audio.sfx('fail'); return; }
    if (it.give) {
      for (const k in it.give) if (G.eco.isFull(k)) { this.toast('Your ' + RES[k].name.toLowerCase() + ' storage is full', '📦'); return; }
      G.eco.spend({ coins: it.price });
      for (const k in it.give) G.eco.add(k, it.give[k]);
    } else {
      G.eco.spend({ coins: it.price });
      const O = G.save.owned;
      if (it.own) O[it.own] = true;
      if (it.shirt) { O.outfits.push(it.shirt); G.save.outfit.shirt = it.shirt; G.player.refreshLook(); }
      if (it.hat) { O.hats.push(it.hat); G.save.outfit.hat = it.hat; G.player.refreshLook(); }
      if (it.toy) { O.toys.push(it.toy); G.world.applyToys && G.world.applyToys(); }
    }
    G.audio.sfx('buy'); this.toast('Bought ' + it.name + '!', it.icon);
    G.quests.event('shop');
  }
  openWardrobe() {
    const G = this.G, O = G.save.owned;
    const body = h('div');
    const draw = () => {
      body.innerHTML = '';
      body.append(h('div', { style: 'font-weight:600;margin-bottom:.3em' }, 'Tops'));
      body.append(h('div', { class: 'row' }, O.outfits.map((k) => h('button', { class: 'chip' + (G.save.outfit.shirt === k ? ' on' : ''), onclick: () => { G.save.outfit.shirt = k; G.player.refreshLook(); draw(); G.audio.sfx('pop'); } }, '👕 ' + (SHIRT_NAMES[k] || k)))));
      body.append(h('div', { style: 'font-weight:600;margin:.6em 0 .3em' }, 'Hats'));
      body.append(h('div', { class: 'row' }, ['', ...O.hats].map((k) => h('button', { class: 'chip' + (G.save.outfit.hat === k ? ' on' : ''), onclick: () => { G.save.outfit.hat = k; G.player.refreshLook(); draw(); G.audio.sfx('pop'); } }, k ? '🎩 ' + k : 'No hat'))));
      body.append(h('div', { style: 'margin-top:.6em;color:var(--ink2);font-size:.9em' }, 'Buy more clothes at the Shopping Mall. Seasonal coats, hats and raincoats are added automatically.'));
    };
    draw();
    this.panel('Wardrobe', body, { cls: 'small' });
  }
  openEat(snap, b, claim) {
    const G = this.G;
    const keys = ['meal', 'food', 'fruit', 'veg'].filter((k) => (G.save.inv[k] || 0) > 0);
    if (!keys.length) { this.toast('Nothing to eat! Buy groceries, pick fruit or cook a meal.', '🍽️'); return; }
    const body = h('div', { class: 'grid' }, keys.map((k) => h('button', { class: 'tile', onclick: () => { ov.close(); G.act.eatItem(k, snap, claim); } }, h('div', { class: 'ic' }, RES[k].icon), h('div', { class: 'nm' }, EAT[k].label), h('div', { class: 'sm' }, '× ' + G.save.inv[k] + ' · +' + EAT[k].hunger + ' hunger'))));
    const ov = this.panel('What would you like to eat?', body, { cls: 'small' });
  }
  openMenu(kind, snap, b) {
    const G = this.G, items = MENU_FOOD[kind] || MENU_FOOD.cafe;
    const rain = G.weather.cur.rain > 0.3;
    const body = h('div', { class: 'grid' }, items.map((it) => h('button', { class: 'tile', onclick: () => {
      if (!G.eco.spend({ coins: it.price })) { this.toast('Not enough coins', '🪙'); return; }
      ov.close();
      G.audio.sfx('buy');
      G.act.timed({ label: 'Enjoying ' + it.name, icon: it.icon, secs: 3.6, hours: 0.7, snap, effects: { hunger: it.hunger, fun: it.fun + (rain ? 8 : 0) }, onDone: () => { G.quests.event('eatout'); G.quests.event('eat'); G.audio.sfx('eat'); if (rain) this.toast('Cosy meal while it rains outside!', '🌧️'); } });
    } }, h('div', { class: 'ic' }, it.icon), h('div', { class: 'nm' }, it.name), h('div', { class: 'sm' }, '+' + it.hunger + ' 🍽️  +' + it.fun + ' 🎈'), h('div', { class: 'cost' }, '🪙 ' + it.price))));
    const ov = this.panel((b ? b.def.name : 'Menu') + (rain ? '  🌧️ cosy!' : ''), body, { cls: 'small' });
  }

  // ---------------------------------------------------------------- festival stall
  openFestival(f) {
    const G = this.G, F = G.save.festival;
    const body = h('div');
    const draw = () => {
      body.innerHTML = '';
      body.append(h('div', { class: 'row', style: 'justify-content:space-between' }, h('div', null, f.note), h('span', { class: 'pill coin' }, f.token.icon + ' ' + (G.save.inv.token || 0) + ' ' + f.token.name)));
      body.append(h('div', { style: 'margin:.4em 0;color:var(--ink2);font-size:.9em' }, 'Collect glowing tokens around town, then trade them for festival keepsakes.'));
      body.append(h('div', { class: 'grid' }, f.items.map((it) => {
        const owned = F.items.includes(it.id), can = (G.save.inv.token || 0) >= it.cost && !owned;
        return h('div', { class: 'tile' + (owned ? ' done' : '') }, h('div', { class: 'ic' }, it.icon), h('div', { class: 'nm' }, it.name), owned ? h('div', { class: 'cost' }, '✔ Collected') : h('button', { class: 'btn sm ' + (can ? 'teal' : 'off'), style: 'margin-top:.3em', onclick: () => { G.save.inv.token -= it.cost; F.items.push(it.id); G.eco.add('deco', 1); G.audio.sfx('success'); this.toast('New keepsake: ' + it.name, it.icon); draw(); } }, f.token.icon + ' ' + it.cost));
      })));
      body.append(h('div', { class: 'row', style: 'margin-top:.5em' }, h('button', { class: 'btn sm', onclick: () => { if (G.eco.spend({ coins: 8 })) { G.life.addNeed('hunger', 22); G.life.addNeed('fun', 18); G.audio.sfx('eat'); this.toast('Festival treat! Yum!', f.icon); draw(); } else this.toast('Treats cost 8 coins', '🪙'); } }, '🍬 Festival treat · 🪙8')));
    };
    draw();
    this.panel(f.icon + ' ' + f.name, body, { cls: 'small' });
  }

  // ---------------------------------------------------------------- map / travel / city growth
  openMap(mode, hub) {
    const body = h('div');
    const draw = (t) => {
      body.innerHTML = '';
      body.append(this.tab([['world', '🌍 World ladder'], ['city', '🏙️ My city']], t, draw));
      if (t === 'world') this.drawWorlds(body, mode, hub);
      else this.drawCity(body);
    };
    draw('world');
    this.panel('Map & travel', body);
  }
  drawWorlds(body, mode, hub) {
    const G = this.G, clock = G.clock, st = G.life.stage.id;
    const here = G.world.def.id;
    const list = h('div', { class: 'list' });
    // tiers of the home city
    HOME_TIERS.forEach((t) => {
      const cur = G.save.world.tier >= t.n;
      list.append(h('div', { class: 'item' + (cur ? '' : '') }, h('span', { class: 'ic' }, t.icon), h('div', { class: 'tx' }, t.n + '. ' + t.name, h('small', null, t.desc)), h('span', null, cur ? (here === 'home' ? '📍 here' : '🏠 home') : '🔒 city level ' + t.lvl)));
    });
    if (here !== 'home') {
      list.append(h('div', { class: 'item' }, h('span', { class: 'ic' }, '🏠'), h('div', { class: 'tx' }, 'Return home', h('small', null, 'Take the ' + G.world.def.mode + ' back to your city')), h('button', { class: 'btn teal sm', onclick: () => { this.closeAll(); G.travel.start('home'); } }, 'Go home')));
    }
    DESTS.forEach((d) => {
      const needBuilt = d.needs && (G.homeWorld ? G.homeWorld.countType(d.needs) : G.world.countType(d.needs)) > 0;
      const reasons = [];
      if (st < d.stage) reasons.push('life stage ' + d.stage);
      if (d.needs && !needBuilt) reasons.push('build a ' + BUILDINGS[d.needs].name);
      if (d.requiresVisited && Object.keys(G.save.visited).length - 1 < d.requiresVisited) reasons.push('visit ' + d.requiresVisited + ' places');
      const visited = !!G.save.visited[d.id];
      const dep = nextDeparture(d.mode, clock);
      const modeIcon = { train: '🚆', ship: '🚢', plane: '✈️' }[d.mode];
      const can = reasons.length === 0;
      const ch = G.save.travel.ch[d.id];
      const sub = modeIcon + ' ' + d.mode + ' · 🪙' + d.fare + ' · next ' + fmtHour(dep.hour, Save.settings.h24) + (visited ? ' · ✔ visited' : '') + (visited ? ' · 🎯 ' + d.challenge.text + ' ' + (ch ? (ch.done ? '✔' : ch.n + '/' + d.challenge.n) : '0/' + d.challenge.n) : '');
      list.append(h('div', { class: 'item' + (can ? '' : '') , style: can ? '' : 'opacity:.6' }, h('span', { class: 'ic' }, d.icon), h('div', { class: 'tx' }, d.n + '. ' + d.name, h('small', null, can ? d.desc : '🔒 Needs: ' + reasons.join(', ')), h('small', null, sub)),
        here === d.id ? h('span', null, '📍 here') : h('button', { class: 'btn sm ' + (can ? 'teal' : 'off'), onclick: () => this.tryTravel(d, mode, hub) }, 'Travel')));
    });
    body.append(list);
    body.append(h('div', { style: 'margin-top:.5em;color:var(--ink2);font-size:.85em' }, 'Trains run every 2 hours, ships at 8, 12, 16 and 20, planes at 7, 13 and 19. Storms ground planes and ships.'));
  }
  tryTravel(d, mode, hub) {
    const G = this.G;
    G.travel.request(d, hub);
    void mode;
  }
  drawCity(body) {
    const G = this.G, w = G.homeWorld || G.world, score = w.score(), lvl = cityLevelOf(score);
    const next = CITY_LEVELS[lvl] || null;
    body.append(h('div', { class: 'item' }, h('span', { class: 'ic' }, '🏙️'), h('div', { class: 'tx' }, 'City level ' + lvl, h('small', null, 'Score ' + Math.floor(score) + (next ? ' / ' + next + ' for level ' + (lvl + 1) : ' (max)') + '  ·  Population ' + w.population()), h('div', { class: 'prog' }, h('b', { style: 'width:' + (next ? Math.min(100, (score / next) * 100) : 100) + '%' })))));
    const tier = G.save.world.tier;
    const nt = HOME_TIERS[tier];
    if (nt) {
      const ok = lvl >= nt.lvl && G.life.stage.id >= nt.stage;
      body.append(h('div', { class: 'item', style: 'margin-top:.5em' }, h('span', { class: 'ic' }, nt.icon), h('div', { class: 'tx' }, 'Expand to ' + nt.name, h('small', null, nt.desc), h('small', null, 'Needs city level ' + nt.lvl + ', life stage ' + nt.stage + ' · ' + G.eco.costText(nt.cost))),
        h('button', { class: 'btn sm ' + (ok && G.eco.can(nt.cost) ? 'teal' : 'off'), onclick: () => { G.expandCity(); this.closeAll(); } }, 'Expand')));
    } else body.append(h('div', { style: 'margin-top:.5em' }, '🌟 Your city is fully grown!'));
    const counts = {};
    for (const b of w.buildings.values()) if (b.done) counts[b.type] = (counts[b.type] || 0) + 1;
    body.append(h('div', { class: 'grid', style: 'margin-top:.5em' }, Object.keys(counts).map((k) => h('div', { class: 'tile' }, h('div', { class: 'ic' }, BUILDINGS[k].icon), h('div', { class: 'nm' }, BUILDINGS[k].name), h('div', { class: 'sm' }, '× ' + counts[k])))));
  }

  // ---------------------------------------------------------------- build bar
  refreshBuildBar(sel) {
    const G = this.G, B = G.build, bar = this.q('buildbar');
    if (!B.active) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    bar.innerHTML = '';
    const def = B.def();
    const close = h('button', { class: 'bbtn no', title: 'Exit build mode', onclick: () => B.close() }, '✕');
    if (B.tool && B.tool.kind === 'building' && def) {
      const rotateBtn = h('button', { class: 'bbtn rot', onclick: () => B.rotate() }, '↻');
      const afford = G.eco.can(def.cost);
      const info = h('div', { class: 'info' }, h('b', null, def.icon + ' ' + def.name), h('span', { class: 'cost' }, Object.keys(def.cost).map((k) => h('span', { class: (G.eco.inv[k] || 0) >= def.cost[k] ? '' : 'no', style: 'margin-right:.4em' }, RES[k].icon + def.cost[k]))), h('div', { style: 'font-size:.8em;color:' + (B.valid ? '#2b8a3e' : '#d4503f') }, B.valid ? (B.clearing && B.clearing.length ? 'Clears ' + B.clearing.length + ' tree/rock(s): you keep the wood & stone' : 'Drag to move · tap ✓') : B.reason));
      bar.append(close, info, rotateBtn, h('button', { class: 'bbtn ok' + (B.valid && afford ? '' : ' off'), onclick: () => B.confirm() }, '✓'), h('button', { class: 'bbtn no', onclick: () => B.cancel() }, '↩'));
      return;
    }
    if (B.tool && (B.tool.kind === 'road' || B.tool.kind === 'erase')) {
      bar.append(close, h('div', { class: 'info' }, h('b', null, B.tool.kind === 'erase' ? '🧽 Erase my roads' : B.tool.type === 'road' ? '🛣️ Road: 🪙2 per tile' : '🧱 Path: 🪙1 per tile'), h('span', { style: 'font-size:.85em;color:var(--ink2)' }, 'Drag your finger over the ground')), h('button', { class: 'bbtn no', onclick: () => B.cancel() }, '↩'));
      return;
    }
    const s = sel !== undefined ? sel : B.selected;
    if (s) {
      const d = s.def;
      const rows = [close, h('div', { class: 'info' }, h('b', null, d.icon + ' ' + d.name + (s.level ? ' · Lv ' + s.level : '')), h('span', { style: 'font-size:.82em;color:var(--ink2)' }, s.isDecor ? 'Decoration' : s.state === 'building' ? 'Under construction ' + Math.floor(s.progress * 100) + '%' : d.desc))];
      if (!s.isDecor && B.canUpgrade(s)) { const c = B.upgradeCost(s); rows.push(h('button', { class: 'btn teal sm' + (G.eco.can(c) ? '' : ' off'), onclick: () => { B.upgrade(s); this.refreshBuildBar(s); } }, '⬆ ' + G.eco.costText(c))); }
      if (!s.fixed && !s.isHome) rows.push(h('button', { class: 'btn coral sm', onclick: () => B.demolish(s) }, '🗑 Remove'));
      rows.push(h('button', { class: 'btn grey sm', onclick: () => { B.selected = null; this.refreshBuildBar(null); } }, 'Back'));
      bar.append(...rows);
      return;
    }
    // catalog drawer
    const stage = G.life.stage.id, lvl = cityLevelOf(G.world.score());
    const cat = this.buildCat || 'home';
    const tabs = h('div', { class: 'tabs', style: 'margin:0 0 .3em;flex-wrap:nowrap;overflow-x:auto;max-width:78vw' }, CATS.map((c) => h('button', { class: 'tab' + (c.id === cat ? ' on' : ''), onclick: () => { this.buildCat = c.id; this.refreshBuildBar(); } }, c.icon + ' ' + c.name)));
    let cards;
    if (cat === 'road') {
      cards = [['road', '🛣️', 'Road', '🪙2/tile'], ['path', '🧱', 'Path', '🪙1/tile'], ['erase', '🧽', 'Erase', 'my roads']].map(([id, ic, nm, sm]) => h('button', { class: 'tile', style: 'min-width:6.4em', onclick: () => B.select(id === 'erase' ? 'erase' : 'road', id) }, h('div', { class: 'ic' }, ic), h('div', { class: 'nm' }, nm), h('div', { class: 'sm' }, sm)));
    } else {
      cards = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].cat === cat).map((k) => {
        const d = BUILDINGS[k];
        const locked = stage < d.stage || lvl < (d.lvl || 1);
        const afford = G.eco.can(d.cost);
        return h('button', { class: 'tile' + (locked ? ' lock' : ''), style: 'min-width:7em', onclick: () => { if (locked) { this.toast(stage < d.stage ? 'Unlocks in life stage ' + d.stage + ' (' + STAGES[d.stage - 1].name + ')' : 'Needs city level ' + d.lvl, '🔒'); G.audio.sfx('fail'); } else B.select('building', k); } },
          h('div', { class: 'ic' }, locked ? '🔒' : d.icon), h('div', { class: 'nm' }, d.name), h('div', { class: 'cost' }, Object.keys(d.cost).map((r) => h('span', { class: (G.eco.inv[r] || 0) >= d.cost[r] ? '' : 'no', style: 'margin-right:.3em' }, RES[r].icon + d.cost[r]))), afford && !locked ? null : null);
      });
    }
    const wrap = h('div', { style: 'display:flex;flex-direction:column;max-width:84vw' }, tabs, h('div', { style: 'display:flex;gap:.4em;overflow-x:auto;padding-bottom:.2em;touch-action:pan-x' }, cards));
    bar.append(close, wrap);
  }

  // ---------------------------------------------------------------- bus bar
  refreshBusBar() {
    const G = this.G, bus = G.world.bus, el = this.q('busbar');
    if (!bus || !bus.rider) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
    const b = bus.bus;
    const key = b.state + (b.atStop || '') + (bus.nextStop ? bus.nextStop.id : '') + bus.wantOff;
    if (this.cache.bus === key) return;
    this.cache.bus = key;
    el.classList.remove('hidden');
    el.innerHTML = '';
    const stop = b.state === 'dwell' ? bus.stops.find((s) => s.id === b.atStop) : null;
    el.append(h('span', { style: 'font-size:1.4em' }, '🚌'), h('div', null, h('b', null, stop ? 'At: ' + stop.name : 'Next stop: ' + (bus.nextStop ? bus.nextStop.name : '')), h('div', { style: 'font-size:.8em;color:var(--ink2)' }, 'Watch the miniature town roll by')),
      stop ? h('button', { class: 'btn coral sm', onclick: () => { bus.alight(stop); G.events.emit('trip'); } }, 'Get off here') : h('button', { class: 'btn sm ' + (bus.wantOff ? 'teal' : 'grey'), onclick: () => { bus.wantOff = !bus.wantOff; this.cache.bus = ''; } }, bus.wantOff ? '✔ Getting off at next stop' : 'Get off at next stop'));
  }

  // ---------------------------------------------------------------- action button + ride
  pressAction() {
    const G = this.G;
    if (G.mode !== 'play') return;
    if (this.curAct) { G.audio.sfx('tap'); this.runInteract(this.curAct); }
    else if (!G.act.busy()) { G.player.person.setPose('wave'); setTimeout(() => G.player.person.setPose('idle'), 1000); G.audio.sfx('pop'); }
  }
  runInteract(it) { const G = this.G; if (G.act.busy()) return; it.run(); }
  toggleRide() {
    const G = this.G, P = G.player, a = G.life.abilities;
    if (G.mode !== 'play' || G.act.busy() || P.mode === 'bus') return;
    if (P.insideId) return this.toast('Step outside first!', '🚪');
    if (P.rideKind) { P.setRide(null); return; }
    const kind = a.car && this.carOk() ? 'car' : a.bike ? 'bike' : null;
    if (!kind) return this.toast('Bikes unlock at age 13.', '🚲');
    P.setRide(kind);
    this.toast(kind === 'car' ? 'Vroom! Cars stay on the roads.' : 'Ring ring! Bike speed!', kind === 'car' ? '🚗' : '🚲');
  }
  carOk() { return this.G.life.age >= 20 && this.G.save.rideCar !== false; }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const G = this.G;
    // joystick visual
    const s = G.input.stick;
    if (s.active) { this.stickBase.style.transform = 'translate(' + (s.bx - this.stickBase.offsetLeft - this.stickBase.offsetWidth / 2) + 'px,' + (s.by - this.stickBase.offsetTop - this.stickBase.offsetHeight / 2) + 'px)'; this.stickKnob.style.transform = 'translate(' + s.dx + 'px,' + s.dy + 'px)'; this.stickBase.style.opacity = 1; }
    else { this.stickBase.style.transform = ''; this.stickKnob.style.transform = ''; this.stickBase.style.opacity = G.mode === 'play' ? 0.65 : 0; }
    // floats
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      const p = G.cam.project(f.x, f.y + f.t * 0.8, f.z, {});
      if (p) { f.el.style.transform = 'translate(' + (p.x - 12) + 'px,' + (p.y - 8) + 'px)'; f.el.style.opacity = Math.max(0, 1 - Math.max(0, f.t - 0.9) / 0.6); }
      if (f.t > 1.5) { f.el.remove(); this.floats.splice(i, 1); }
    }
    // markers: income bubbles
    for (const m of this.markers.values()) m.seen = false;
    if (G.mode === 'play' || G.build.active) {
      const w = G.world;
      for (const b of w.buildings.values()) {
        if (b.done && b.hasStock()) this.setMarker('inc' + b.id, b.cx, (b.model.height || 3) + 0.8, b.cz, '🪙', () => this.collectIncome(b));
      }
      if (G.festival && G.festival.markers) for (const mk of G.festival.markers()) this.setMarker(mk.id, mk.x, mk.y, mk.z, mk.icon, mk.fn);
    }
    for (const [k, m] of this.markers) {
      if (!m.seen) { m.el.remove(); this.markers.delete(k); continue; }
      const p = G.cam.project(m.x, m.y, m.z, {});
      if (p) m.el.style.transform = 'translate(' + (p.x - 14) + 'px,' + (p.y - 14) + 'px)'; else m.el.style.transform = 'translate(-999px,-999px)';
    }
    // action button
    if (G.mode === 'play' && !G.act.busy()) {
      const P = G.player;
      this._nearT = (this._nearT || 0) - dt;
      if (this._nearT <= 0 || G.act.busy()) { this._nearT = 0.07; this._nearIt = P.mode === 'bus' ? null : G.interact.nearest(P.x, P.z); }
      const it = this._nearIt;
      if (it !== this.curAct) {
        this.curAct = it;
        this.actBtn.classList.toggle('idle', !it);
      }
      if (it) {
        const lab = G.interact.labelOf(it), ic = G.interact.iconOf(it);
        if (this.cache.al !== lab + ic) { this.cache.al = lab + ic; this.actLabel.textContent = lab; this.actBtn.textContent = ic; }
        this.actLabel.classList.remove('hidden');
      } else { this.actLabel.classList.add('hidden'); if (this.cache.al !== '') { this.cache.al = ''; this.actBtn.textContent = '👋'; } }
    } else { this.actLabel.classList.add('hidden'); this.curAct = null; this.actBtn.classList.add('idle'); }
    this.refreshBusBar();
    this.acc += dt;
    if (this.acc > 0.25) { this.acc = 0; this.refresh(); }
  }
  collectIncome(b) {
    const G = this.G;
    let any = false;
    for (const k in b.stock) {
      const n = Math.floor(b.stock[k]);
      if (n < 1) continue;
      const got = G.eco.add(k, n);
      if (got > 0) { b.stock[k] -= got; any = true; this.floatAt(b.cx, (b.model.height || 3) + 0.5, b.cz, '+' + got + ' ' + RES[k].icon); }
    }
    if (any) { G.audio.sfx('coin'); G.events.emit('income', b); }
  }
  refreshTimeButtons() {
    const c = this.G.clock;
    this.q('tpause').classList.toggle('on', c.paused);
    this.q('tpause').textContent = c.paused ? '▶' : '⏸';
    this.hud.querySelectorAll('.tc[data-s]').forEach((e) => e.classList.toggle('on', +e.dataset.s === c.speed && !c.paused));
  }
  refresh() {
    const G = this.G, L = G.life, clock = G.clock, C = this.cache;
    const set = (id, v) => { const e = this.q(id); if (e && C[id] !== v) { C[id] = v; e.textContent = v; } };
    // me
    set('nm', G.save.name);
    const age = Math.floor(L.age);
    set('sub', STAGES.find((s) => age >= s.from && age <= s.to).icon + ' Age ' + age + ' · ' + L.stage.name);
    set('face', L.moodIcon);
    this.hud.querySelectorAll('.need').forEach((e) => {
      const v = L.needs[e.dataset.k];
      e.classList.toggle('low', v < 20); e.classList.toggle('mid', v >= 20 && v < 45);
      e.querySelector('b').style.width = Math.round(v) + '%';
    });
    // time
    const d = clock.date, ph = clock.phase, season = SEASONS[clock.season], wx = G.weather.def;
    set('t1', DAY_NAMES[d.weekday] + ' · ' + d.day + ' ' + MONTH_NAMES[d.month] + ' ' + d.year);
    const small = window.innerWidth < 780;
    set('t2', clock.timeStr() + ' · ' + ph.icon + ' ' + ph.name + ' · ' + season.icon + (small ? '' : ' ' + season.name) + ' · ' + wx.icon + (small ? '' : ' ' + wx.name));
    const mk = this.q('sunmk'); mk.style.left = (clock.hour / 24) * 100 + '%'; const ic = clock.night > 0.5 ? '🌙' : '☀️'; if (mk.textContent !== ic) mk.textContent = ic;
    const f = G.festival && G.festival.current, fe = this.q('fest');
    if (f) { fe.classList.remove('hidden'); fe.textContent = f.icon + ' ' + f.name + ' today!'; } else if (clock.dayType !== 'weekday') { fe.classList.remove('hidden'); fe.textContent = clock.dayType === 'saturday' ? '🛍️ Saturday: market day' : '🌳 Sunday: rest day'; } else fe.classList.add('hidden');
    this.refreshTimeButtons();
    // resources
    const inv = G.save.inv, res = this.q('res');
    const keys = ['coins', 'wood', 'stone', 'brick', 'metal'];
    const extra = RES_ORDER.filter((k) => !keys.includes(k) && (inv[k] || 0) > 0);
    const sig = keys.map((k) => k + inv[k]).join('|') + '/' + extra.map((k) => k + inv[k]).join('|');
    if (C.res !== sig) {
      C.res = sig;
      res.innerHTML = '';
      if (extra.length) res.append(h('button', { class: 'pill', onclick: () => this.openBag() }, '🎒 +' + fmtNum(extra.reduce((n, k) => n + inv[k], 0))));
      for (const k of keys) res.append(h('button', { class: 'pill' + (k === 'coins' ? ' coin' : '') + (G.eco.isFull(k) ? ' full' : ''), onclick: () => this.openBag() }, RES[k].icon + ' ' + fmtNum(inv[k] || 0)));
    }
    // ride button
    const rb = this.q('ridebtn'), a = L.abilities, show = a.bike && G.mode === 'play';
    rb.classList.toggle('hidden', !show);
    const ricon = G.player.rideKind ? '🚶' : (a.car ? '🚗' : '🚲');
    if (rb.textContent !== ricon) rb.textContent = ricon;
  }
}
void PAL; void SHIRTS; void HATS; void WEATHER; void activeFestival; void MONTH_SHORT; void TIMETABLE;
