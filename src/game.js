// Game: owns the renderer, systems and the main loop; boot / title / new life / save-load / travel hooks.
import * as THREE from 'three';
import { Events } from './core/events.js';
import { Save } from './core/save.js';
import { Input } from './core/input.js';
import { CameraRig } from './core/camera.js';
import { Post } from './core/post.js';
import { GameAudio } from './core/audio.js';
import { Clock } from './sim/clock.js';
import { Weather, WEATHER } from './sim/weather.js';
import { SEASONS } from './sim/season.js';
import { Life } from './sim/life.js';
import { Economy } from './sim/economy.js';
import { Quests } from './sim/quests.js';
import { Activities } from './sim/activities.js';
import { BuildMode } from './sim/build.js';
import { SkyRig } from './gfx/sky.js';
import { PAL, M } from './gfx/mat.js';
import { Interact } from './world/interact.js';
import { Player } from './world/player.js';
import { buildHome, expandHome } from './world/home.js';
import { FestivalSystem } from './world/festival.js';
import { Guide } from './sim/guide.js';
import { Travel } from './world/travel.js';
import { UI } from './ui/ui.js';
import { setupNative } from './native.js';
import { Minigames } from './ui/minigames.js';
import { STAGES, UNLOCK_AGES } from './data/stages.js';
import { HOME_TIERS } from './data/worlds.js';
import { h, clamp, lerp, smooth, damp } from './core/util.js';
import { cityLevelOf } from './data/buildings.js';

export class Game {
  constructor() {
    this.events = new Events();
    this.mode = 'boot';
    this.save = null;
    this.world = null; this.homeWorld = null;
    this.t = 0; this.last = 0; this.autosave = 0; this.fpsAcc = 0; this.fpsN = 0; this.slowT = 0; this.fastT = 0;
    this.ambT = 0;
    this.titleAngle = 0;
    this.running = false;
  }

  boot() {
    try { this.init(); } catch (e) { console.error(e); if (window.__showError) window.__showError('BOOT ERROR: ' + e.stack); }   // the card is defined in index.html
  }
  init() {
    window.__stage = 'init';
    const canvas = document.getElementById('gl');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(22, 16 / 9, 1, 420);
    this.cam = new CameraRig(this.camera);
    this.cam.setRange(11, 46); this.cam.setZoom(23);
    this.post = new Post(r);
    this.audio = new GameAudio();
    this.input = new Input(document.getElementById('stage'));
    this.interact = new Interact(this);
    Save.loadSettings();
    this.ui = new UI(this);
    this.mg = new Minigames(this);
    this.clock = new Clock(this);
    this.weather = new Weather(this);
    this.life = new Life(this);
    this.eco = new Economy(this);
    this.quests = new Quests(this);
    this.act = new Activities(this);
    this.build = new BuildMode(this);
    this.sky = new SkyRig(this);
    this.player = new Player(this);
    this.festival = new FestivalSystem(this);
    this.guide = new Guide(this);   // arrow + hints for the daily tasks
    this.travel = new Travel(this);
    this.wireInput();
    this.wireEvents();
    setupNative(this);
    this.applyQuality();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.saveGame(); this.audio.suspend(); } else this.audio.resume(); });
    window.addEventListener('pagehide', () => this.saveGame());
    this.resize();
    // first run: keep a default life behind the title screen
    let data = null;
    if (Save.hasSave()) { data = Save.load(); if (!data) Save.quarantine(); }   // unreadable save: set it aside, the title then starts a new life instead of offering Continue
    this.loadGame(data || Save.create({}));
    this.toTitle();
    this.running = true;
    requestAnimationFrame((t) => this.frame(t));
    window.__stage = 'ready';
  }

  // ---------------------------------------------------------------- quality
  quality() {
    const q = Save.settings.quality;
    if (q !== 'auto') return q;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
    if (coarse) return cores <= 4 || mem <= 3 ? 'low' : 'med';
    return 'high';
  }
  applyQuality() {
    const q = this.quality();
    this.q = q;
    this.dprCap = q === 'high' ? 2 : q === 'med' ? 1.5 : 1.15;
    this.post.setQuality(q);
    this.sky.setShadowSize(q === 'high' ? 2048 : 1024);
    this.sky.sun.castShadow = q !== 'low';   // weak phones skip the shadow pass (half the draw calls)
    this.post.setScale(q === 'low' ? 0.85 : 1);
    this.resize();
  }
  resize() {
    const w = window.innerWidth, hh = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.dprCap || 1.5);
    this.post.resize(w, hh, pr);
    this.cam.resize(w, hh);
  }

  // ---------------------------------------------------------------- input wiring
  wireInput() {
    const inp = this.input;
    inp.tapFn = (x, y) => this.onTap(x, y);
    inp.rotateFn = (d) => this.cam.rotate(d);
    inp.zoomFn = (f) => this.cam.zoomBy(f);
    inp.panFn = (dx, dy) => {
      const k = this.cam.dist * 0.0022, f = this.cam.forward(), r = this.cam.right();
      this.cam.pan(-(r.x * dx - f.x * dy) * k, -(r.z * dx - f.z * dy) * k);
    };
    inp.keyFn = (code) => {
      this.audio.unlock();
      if (this.mode !== 'play' && !this.build.active) return;
      if (this.ui.overlays.length) { if (code === 'Escape') this.ui.overlays[this.ui.overlays.length - 1].close(); return; }
      if (code === 'KeyE' || code === 'Space' || code === 'Enter') this.ui.pressAction();
      else if (code === 'KeyB') this.build.active ? this.build.close() : this.build.open();
      else if (code === 'KeyM') this.ui.openMap();
      else if (code === 'KeyJ') this.ui.openQuests();
      else if (code === 'KeyI') this.ui.openBag();
      else if (code === 'KeyC') this.ui.openCalendar();
      else if (code === 'KeyR') this.cam.rotate(Math.PI / 4);
      else if (code === 'KeyF') this.cam.rotate(-Math.PI / 4);
      else if (code === 'Escape') this.build.active ? this.build.cancel() : this.ui.openSettings();
      else if (code === 'Equal') this.cam.zoomBy(0.85);
      else if (code === 'Minus') this.cam.zoomBy(1.18);
      else if (code === 'KeyP') this.clock.togglePause();
      else if (code === 'Digit1') this.clock.setSpeed(1);
      else if (code === 'Digit2') this.clock.setSpeed(2);
      else if (code === 'Digit3') this.clock.setSpeed(4);
    };
    // audio unlock on first touch anywhere
    window.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });
  }
  onTap(x, y) {
    this.audio.unlock();
    if (this.mode === 'title') return;
    if (this.build.active) { this.build.tap(x, y); return; }
    if (this.mode !== 'play' || this.act.busy() || this.player.mode === 'bus') return;
    const P = this.player;
    const it = this.interact.pick(x, y, this.cam);
    if (it) { this.goInteract(it); return; }
    const p = this.cam.ground(x, y, 0);
    if (!p) return;
    const b = this.world.buildingAt(p.x, p.z);
    if (b && b.done) {
      const st = b.def.hours ? require_open(b, this.clock) : '';
      this.ui.toast(b.def.icon + ' ' + b.def.name + (st ? ' · ' + st : ''), '');
      if (b.def.enter) { const d = b.doorWorld(1.6); P.walkTo(d.x, d.z); return; }
    }
    if (P.walkTo(p.x, p.z)) this.pulse(p.x, p.z);
  }
  pulse(x, z) { if (this.world) this.world.fx.burst(x, 0.1, z, 0xffffff, 6, 1.2, 0.5, 1); }
  goInteract(it) {
    const P = this.player, I = this.interact;
    const pos = I.position(it);
    if (!I.isEnabled(it) && !it.showDisabled) return;
    const d = Math.hypot(pos.x - P.x, pos.z - P.z);
    if (d <= it.r + 0.1) { P.stop(); this.audio.sfx('tap'); it.run(); return; }
    P.walkTo(pos.x, pos.z, () => {
      const q = I.position(it);
      if (Math.hypot(q.x - P.x, q.z - P.z) <= it.r + 1.2) it.run();
    });
  }

  // ---------------------------------------------------------------- events
  wireEvents() {
    const ev = this.events, G = this;
    ev.on('day', () => { if (G.mode === 'boot') return; G.quests.newDay(); G.life.setAge && 0; });
    ev.on('season', (s) => { G.onSeason(s); });
    ev.on('weather', (id) => { if (G.mode === 'play' && !G.clock.fastForwarding) G.ui.toast(WEATHER[id].icon + ' ' + WEATHER[id].name, ''); });
    ev.on('collected', (d) => { G.save.stats.collected = (G.save.stats.collected || 0) + d.n; G.quests.event('collected', d.n); G.quests.checkGoals(); G.travel.progress(d.res, d.n); });
    ev.on('built', () => G.quests.event('built'));
    ev.on('builtDone', () => G.quests.event('built'));
    ev.on('stage', (d) => G.onStage(d));
    ev.on('birthday', () => { G.player.refreshLook(); G.refreshHomeToys(); });
    ev.on('hour', (hr) => { if (G.mode === 'play' && G.clock.dayType === 'weekday' && (hr === 8 || hr === 15)) G.audio.sfx('bell'); G.ambT = 0; });
    ev.on('lightning', () => G.cam.shake(0.25));
    ev.on('inside', (d) => { if (d.id) { const b = G.world.buildings.get(d.id); if (b) G.audio.sfx('door'); } });
    ev.on('trip', () => { G.quests.event('bus'); });
    ev.on('ride', (k) => { if (k === 'bike') G.quests.event('bike'); else if (k === 'car') G.quests.event('drive'); });
  }
  onSeason(s) {
    if (this.mode === 'boot' || !this.world) return;
    const se = SEASONS[s];
    if (this.world.nodes) this.world.nodes.applySeason();
    this.player.refreshLook();
    if (this.mode === 'play') this.ui.celebrate(se.name + ' has arrived!', se.temp + ' · ' + se.fun.note, se.icon);
  }
  onStage(d) {
    if (this.mode !== 'play') return;
    const st = d.stage, ul = UNLOCK_AGES.filter((u) => u.age >= st.from - 0 && u.age <= st.to && u.age <= this.life.age + 0.01);
    this.player.refreshLook();
    this.refreshHomeToys();
    this.quests.roll(false);
    this.audio.sfx('birthday');
    const body = h('div', { style: 'text-align:center' },
      h('div', { style: 'font-size:3.4em' }, st.icon), h('div', { style: 'font-size:1.3em;font-weight:700;margin:.2em 0' }, 'Stage ' + st.id + ': ' + st.name),
      h('div', { style: 'color:var(--ink2);margin-bottom:.5em' }, st.tip),
      h('div', { class: 'list', style: 'text-align:left' }, (ul.length ? ul : UNLOCK_AGES.filter((u) => u.age <= this.life.age).slice(-2)).map((u) => h('div', { class: 'item' }, h('span', { class: 'ic' }, u.icon), h('div', { class: 'tx' }, u.name)))),
      h('button', { class: 'btn teal', style: 'margin-top:.6em', onclick: () => this.ui.closeAll() }, 'Let\'s go!'));
    this.ui.panel('You grew up!', body, { cls: 'small' });
  }

  // ---------------------------------------------------------------- title / new life
  toTitle() {
    this.mode = 'title';
    this.ui.closeAll(); this.ui.closeDialog();
    this.input.setBlocked(true);
    this.ui.show(false);
    if (this.titleEl) this.titleEl.remove();
    const has = Save.hasSave();
    const box = h('div', { class: 'tbox' },
      h('div', { class: 'logo' }, 'TINY LIFE'),
      h('div', { class: 'tagline' }, 'A whole life inside a miniature world'),
      has ? h('button', { class: 'btn teal', onclick: () => { this.audio.unlock(); this.audio.sfx('ui'); this.startPlay(); } }, '▶  Continue as ' + (this.save && this.save.name ? this.save.name : 'you')) : null,
      h('button', { class: 'btn' + (has ? ' grey' : ''), onclick: () => { this.audio.unlock(); this.audio.sfx('ui'); this.newLifeDialog(); } }, '🍼  New Life'),
      h('div', { style: 'color:#fff;opacity:.85;font-size:.8em;text-shadow:0 2px 4px rgba(0,0,0,.5);margin-top:.6em' }, 'Life sim · City builder · Exploration'));
    this.titleEl = h('div', { id: 'title' }, box);
    this.ui.root.appendChild(this.titleEl);
    this.cam.setRange(18, 70); this.cam.setZoom(40);
    // very first launch: the game begins by asking for the player's name
    if (!has) setTimeout(() => { if (this.mode === 'title' && !this.ui.overlays.length) this.newLifeDialog(); }, 450);
  }
  // Step 1 asks for the player's name (required); step 2 picks look + starting age. The name is used all game long.
  newLifeDialog() {
    this.ui.closeAll();
    let name = '', gender = 'm', skin = 1, age = 0;
    const clean = (s) => String(s || '').replace(/[<>&]/g, '').trim().slice(0, 12).trim();
    const body = h('div', { class: 'list', style: 'text-align:center' });
    let ov;
    const stepName = () => {
      body.innerHTML = '';
      const input = h('input', { class: 'txt', value: name, maxlength: 12, placeholder: 'Type your name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', style: 'font-size:1.3em;width:min(70vw,13em)' });
      const next = h('button', { class: 'btn teal' + (clean(name) ? '' : ' off'), style: 'margin:.4em auto 0', onclick: go }, 'Next ▶');
      function go() { const n = clean(input.value); if (!n) { input.focus(); return; } name = n; stepLook(); }
      input.addEventListener('input', () => { name = input.value; next.classList.toggle('off', !clean(name)); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); });
      body.append(h('div', { style: 'font-size:2.6em;line-height:1' }, '👋'), h('div', { style: 'font-size:1.3em;font-weight:700' }, 'Welcome to Tiny Life!'), h('div', { style: 'color:var(--ink2)' }, 'What is your name?'), h('div', null, input), next);
      setTimeout(() => { try { input.focus(); } catch { /* ignore */ } }, 250);
    };
    const stepLook = () => {
      body.innerHTML = '';
      body.append(
        h('div', { style: 'font-size:1.3em;font-weight:700' }, 'Nice to meet you, ' + name + '!'),
        h('div', { class: 'chips' }, [['m', '👦 Boy'], ['f', '👧 Girl']].map(([v, l]) => h('button', { class: 'chip' + (gender === v ? ' on' : ''), onclick: () => { gender = v; stepLook(); } }, l))),
        h('div', { class: 'chips' }, PAL.skin.map((c, i) => h('button', { class: 'sw' + (skin === i ? ' on' : ''), style: 'background:#' + c.toString(16).padStart(6, '0'), onclick: () => { skin = i; stepLook(); } }))),
        h('div', { style: 'font-weight:600' }, 'Start your life as'),
        h('div', { class: 'chips' }, [[0, '🍼 Newborn'], [8, '🧒 Child'], [15, '🧑‍🎓 Teen'], [22, '🧑‍💼 Young adult'], [36, '👨‍👩‍👧 Adult']].map(([v, l]) => h('button', { class: 'chip' + (age === v ? ' on' : ''), onclick: () => { age = v; stepLook(); } }, l))),
        h('div', { class: 'row', style: 'justify-content:center' },
          h('button', { class: 'btn grey sm', onclick: stepName }, '◀ Back'),
          h('button', { class: 'btn teal', onclick: () => { ov.close(); Save.wipe(); const d = Save.create({ name, gender, skin, age }); this.loadGame(d); this.startPlay(true); } }, '✨ Begin, ' + name + '!'))
      );
    };
    stepName();
    ov = this.ui.panel('Create your life', body, { cls: 'small' });
  }
  startPlay(fresh) {
    this.ui.closeAll(); this.ui.closeDialog();
    if (this.titleEl) { this.titleEl.remove(); this.titleEl = null; }
    this.ui.show(true);
    this.mode = 'play';
    this.input.setBlocked(false);
    this.cam.setRange(11, 46); this.cam.setZoom(23);
    this.cam.snap(this.player.x, 0.6, this.player.z);
    this.audio.unlock();
    if (fresh) {
      this.quests.roll(false);
      this.ui.toast('Welcome, ' + this.save.name + '! Use the joystick to move. Tap things to use them.', '👋');
      setTimeout(() => this.ui.toast('Tip: tap the big button for the highlighted action.', '💡'), 4200);
    }
    this.saveGame();
  }

  // ---------------------------------------------------------------- load / save
  loadGame(data) {
    this.save = data; Save.data = data;
    if (this.world) { this.festival.clear(); this.build.clearTool(); this.interact.clear(); if (this.world !== this.homeWorld) this.world.dispose(); if (this.homeWorld) this.homeWorld.dispose(); this.world = this.homeWorld = null; }
    this.clock.load(data.clock);
    this.weather.load(data.weather);
    this.life.load(data);
    this.world = this.homeWorld = buildHome(this, data);
    this.world.nodes.applySeason();
    this.afterWorldLoaded();
    this.player.init();
    const hb = this.world.homeBuilding();
    let sp = hb ? hb.spotWorld('toys') : null;
    const form = this.life.form;
    if (hb && form !== 'baby') sp = (hb.doorWorld(1.5));
    this.player.teleport(sp ? sp.x : 0, sp ? sp.z : 0, 0);
    this.cam.snap(this.player.x, 0.6, this.player.z);
    this.quests.load();
    this.festival.needReapply = true;
    this.refreshHomeToys();
    this.player.refreshLook();
    this.refreshQuestState();
  }
  refreshQuestState() { this.ui.refreshQuestDot && this.ui.refreshQuestDot(); }
  afterWorldLoaded() {
    const w = this.world, pts = [];
    const half = HOME_TIERS[(this.save.world.tier || 1) - 1].half;
    this.sky.setBounds(0, 0, w.def.id === 'home' ? half + 2 : (w.def.R || 22));
    for (let i = 0; i < 70; i++) {
      const p = w.grid.randomFree(w.rnd, 60, 0.9);
      if (p && !w.grid.ownerOf(p[0], p[1])) pts.push({ x: p[0], y: w.grid.isRoad(p[0], p[1]) ? 0.06 : 0, z: p[1], r: w.rnd() });
    }
    this.sky.setPuddles(pts);
    this.sky.G = this;
    if (w.nodes) w.nodes.applySeason();
  }
  refreshHomeToys() {
    const w = this.homeWorld; if (!w) return;
    const form = this.life.form, own = this.save.owned.toys;
    for (const b of w.buildings.values()) {
      const so = b.model.stageObjs;
      if (!so || !so.bed) continue;
      so.bed.visible = form !== 'baby';
      so.crib.visible = form === 'baby';
      if (so.toyBall) so.toyBall.visible = own.includes('ball');
      if (so.toyBear) so.toyBear.visible = own.includes('bear');
      if (so.toyTrain) so.toyTrain.visible = own.includes('train');
    }
  }
  saveGame() {
    if (!this.save || this.mode === 'boot' || this.mode === 'title') return;
    try {
      this.life.serialize();
      this.save.clock = this.clock.serialize();
      this.save.weather = this.weather.serialize();
      const hw = this.homeWorld;
      if (hw) {
        this.save.world.buildings = [...hw.buildings.values()].map((b) => b.serialize());
        this.save.world.decor = hw.serializeDecor();
      }
      Save.save();
    } catch (e) { console.error('save failed', e); }
  }
  expandCity() {
    const G = this, tier = this.save.world.tier, nt = HOME_TIERS[tier];
    if (!nt) return;
    const w = this.homeWorld;
    if (cityLevelOf(w.score()) < nt.lvl) return this.ui.toast('Needs city level ' + nt.lvl, '🏙️');
    if (this.life.stage.id < nt.stage) return this.ui.toast('Needs life stage ' + nt.stage, '🔒');
    if (!this.eco.spend(nt.cost)) return this.ui.toast('Not enough resources', '🪙');
    this.save.world.tier = tier + 1;
    expandHome(w, tier + 1);
    G.afterWorldLoaded();
    this.ui.celebrate('Welcome to ' + nt.name + '!', nt.desc, nt.icon);
    this.audio.sfx('success');
    this.saveGame();
  }

  // ---------------------------------------------------------------- frame
  frame(t) {
    requestAnimationFrame((tt) => this.frame(tt));
    if (!this.running) return;
    // frame cap: 60 fps (120 Hz phones would otherwise run twice as hot), 30 fps in Battery saver or while a menu covers the world
    const iv = this.frameInterval();
    if (this.last && t - this.last < iv - 1.5) return;
    const dt = Math.min(0.1, Math.max(0.0005, (t - (this.last || t)) / 1000));
    this.last = t;
    try { this.update(dt); this.post.render(this.scene, this.camera); } catch (e) { if (!this._err) { this._err = true; console.error(e); if (window.__showError) window.__showError('FRAME ERROR: ' + e.stack); } }
    this.adaptResolution(dt, iv);
  }
  // how many people are close to the player (a person right next to you counts 1, one 13 units away counts 0): drives the soft chatter
  crowdNear() {
    const W = this.world, P = this.player; let c = 0;
    if (W && W.npcs && P) for (const n of W.npcs.list) { if (n.hidden) continue; const d = Math.hypot(n.x - P.x, n.z - P.z); if (d < 13) c += 1 - d / 13; }
    return c;
  }
  frameInterval() {
    const idle = this.mode === 'title' || this.ui.overlays.length > 0 || (this.mg && this.mg.active);
    return Save.settings.fps === 30 || idle ? 33.3 : 15.5;
  }
  adaptResolution(dt, iv) {
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc < 1.5) return;
    const avg = this.fpsAcc / this.fpsN; this.fpsAcc = 0; this.fpsN = 0;
    if (document.hidden) return;
    const ref = Math.max(iv || 16, 16.7) / 1000;
    if (avg > ref * 1.8 && this.post.scale > 0.6) { this.post.setScale(Math.max(0.6, this.post.scale - 0.1)); this.slowN = (this.slowN || 0) + 1; }
    else if (avg < ref * 1.15 && this.post.scale < (this.q === 'low' ? 0.85 : 1) - 0.01) this.post.setScale(Math.min(1, this.post.scale + 0.05));
  }
  update(dt) {
    const mode = this.mode;
    this.t += dt;
    const world = this.world;
    const clock = this.clock;
    // ---- simulation time ----
    let dtSim = clock.tick(dt);
    if (mode === 'title') dtSim = dt;
    this.weather.update(dtSim, dt);
    if (mode === 'play' || mode === 'build') this.life.update(dtSim, dt);
    // ---- world ----
    for (const b of world.buildings.values()) b.active = b.id === this.player.insideId;
    if (mode === 'play') this.updateOcclusion();
    if (mode === 'play' || mode === 'build' || mode === 'title') {
      world.update(dt, dtSim);
      this.act.update(dt, dtSim);
      this.build.update(dt, dtSim);
      this.festival.update(dt);
    }
    this.guide.update(dt);
    if (mode === 'travel') this.travel.update(dt);
    // ---- player + camera ----
    if (mode === 'play') this.player.update(dt);
    this.updateCamera(dt);
    this.cam.update(dt);
    this.skyAcc = (this.skyAcc ?? 1) + dt;
    if (this.skyAcc >= 0.033) { this.sky.update(this.skyAcc); this.skyAcc = 0; }   // lighting changes slowly: 30 Hz is plenty
    // ---- ui / audio ----
    this.ui.update(dt);
    this.ambT -= dt;
    if (this.ambT <= 0) { this.ambT = 0.4; this.audio.updateAmbience(clock, this.weather, SEASONS[clock.season], !!this.player.insideId, this.crowdNear()); }
    this.audio.tick(dt, mode === 'play' || mode === 'title');
    // ---- post parameters ----
    const u = this.post.u, S = Save.settings;
    const farK = smooth(18, 60, this.cam.dist);
    u.uStrength.value = damp(u.uStrength.value, S.tilt * (mode === 'build' ? 0.55 : 1), 4, dt);
    u.uFocusY.value = 0.5;
    u.uFocusW.value = lerp(0.09, 0.22, farK);
    this.autosave += dt;
    if (this.autosave > 15 && mode !== 'title') { this.autosave = 0; this.saveGame(); }
  }
  // buildings between the camera and the player are cut away so the player is never hidden
  updateOcclusion() {
    const P = this.player, c = this.camera.position, world = this.world;
    const sx = P.x - c.x, sy = 0.9 - c.y, sz = P.z - c.z;
    for (const b of world.buildings.values()) {
      let occ = false;
      if (b.id !== P.insideId && !b.def.walk && b.model) {
        const hx = b.fw / 2 + 0.5, hz = b.fd / 2 + 0.5, h = (b.model.height || 3) + 0.3;
        for (let k = 1; k < 22; k++) {
          const t = k / 22;
          const x = c.x + sx * t, z = c.z + sz * t, y = c.y + sy * t;
          if (y < h && Math.abs(x - b.cx) < hx && Math.abs(z - b.cz) < hz) { occ = true; break; }
        }
      }
      b.occ = occ;
    }
  }
  updateCamera(dt) {
    const P = this.player, cam = this.cam;
    if (this.mode === 'travel') return;
    if (this.mode === 'title') {
      this.titleAngle += dt * 0.05;
      cam.goalYaw = Math.PI * 0.25 + Math.sin(this.titleAngle) * 0.7;
      cam.goal.set(0, 0, 0);
      return;
    }
    if (this.build.active) {
      // joystick pans the camera in build mode
      const v = this.input.vector();
      if (v.mag > 0.05) { const f = cam.forward(), r = cam.right(), sp = cam.dist * 0.6 * dt; cam.pan((r.x * v.x + f.x * v.y) * sp, (r.z * v.x + f.z * v.y) * sp); }
      const L = this.world.land;
      cam.goal.x = clamp(cam.goal.x, L.x0 + 4, L.x0 + L.W - 4); cam.goal.z = clamp(cam.goal.z, L.z0 + 4, L.z0 + L.D - 4);
      cam.distMul = 1;
      return;
    }
    if (P.mode !== 'bus') cam.goal.set(P.x, 0.5, P.z);
    cam.distMul = P.insideId ? 0.66 : 1;
  }
}

function require_open(b, clock) {
  const d = b.def;
  if (!d.hours) return '';
  if (d.hours === 'always') return 'always open';
  const w = d.hours[clock.dayType];
  if (!w) return 'closed today';
  const open = clock.hour >= w[0] && clock.hour < w[1];
  const f = (x) => { const hh = Math.floor(x) % 24; return (hh % 12 || 12) + (hh >= 12 && x < 24 ? 'pm' : 'am'); };
  return (open ? 'open' : 'closed') + ' ' + f(w[0]) + '-' + f(w[1]);
}
void STAGES; void M;
