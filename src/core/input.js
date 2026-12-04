// Touch + mouse + keyboard input: floating virtual joystick (left), taps, one-finger drag rotate, pinch zoom + twist rotate.
const TAP_MS = 380, TAP_PX = 12;
// when the finger really touched / lifted (the event's own timestamp), not when the handler got to run: a long frame between the two handlers (a slow phone, a garbage-collection hitch) must not turn a quick tap into a "too slow" one
const stamp = (e) => (e && e.timeStamp > 0 ? e.timeStamp : performance.now());

export class Input {
  constructor(el) {
    this.el = el;
    this.move = { x: 0, y: 0 };          // x = right, y = forward (screen up)
    this.keys = new Set();
    this.stick = { active: false, bx: 0, by: 0, dx: 0, dy: 0, r: 58 };
    this.blocked = false;
    this.buildMode = false;
    this.tapFn = null; this.keyFn = null; this.dragHandler = null; this.wheelFn = null;
    this.rotateFn = null; this.zoomFn = null; this.panFn = null;
    this.pointers = new Map();
    this.stickId = null;
    this.pinch = null;
    this.lastPointerType = 'mouse';
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.moveEv(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { if (this.blocked) return; e.preventDefault(); this.zoomFn && this.zoomFn(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.releaseAll(); });
  }
  releaseAll() { this.pointers.clear(); this.stickId = null; this.stick.active = false; this.move.x = 0; this.move.y = 0; this.pinch = null; }
  setBlocked(b) { this.blocked = b; if (b) this.releaseAll(); }

  keyDown(e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    this.keys.add(e.code);
    if (this.keyFn && !e.repeat) this.keyFn(e.code, e);
    if (/Arrow|Space/.test(e.code)) e.preventDefault();
  }
  // combined keyboard + joystick vector (called each frame)
  vector() {
    let x = this.move.x, y = this.move.y;
    const k = this.keys;
    if (!this.blocked) {
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y, mag: Math.min(1, l) };
  }

  down(e) {
    this.lastPointerType = e.pointerType;
    if (this.blocked) return;
    const id = e.pointerId;
    const p = { id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: stamp(e), moved: false, kind: 'free', btn: e.button };
    this.pointers.set(id, p);
    try { this.el.setPointerCapture(id); } catch { /* ignore */ }
    // build-mode drag (ghost placement) gets first refusal
    if (this.dragHandler && this.dragHandler.down(p.x, p.y)) { p.kind = 'drag'; return; }
    // a quick second finger turns an unmoved joystick touch into a pinch gesture
    const sp = this.stickId !== null ? this.pointers.get(this.stickId) : null;
    if (sp && sp !== p && !sp.moved && stamp(e) - sp.t0 < 350) { sp.kind = 'free'; this.stickId = null; this.stick.active = false; this.move.x = 0; this.move.y = 0; }
    const hasFree = [...this.pointers.values()].some((q) => q !== p && q.kind === 'free');
    const leftZone = e.clientX < window.innerWidth * 0.42 && e.clientY > window.innerHeight * 0.22 && !hasFree;
    if (leftZone && this.stickId === null && (e.pointerType === 'touch' || e.button === 0 || e.pointerType === 'pen')) {
      p.kind = 'stick';
      this.stickId = id;
      const s = this.stick;
      s.active = true; s.bx = p.x; s.by = p.y; s.dx = 0; s.dy = 0;
      return;
    }
    // two free pointers -> pinch gesture
    const free = [...this.pointers.values()].filter((q) => q.kind === 'free');
    if (free.length === 2) {
      const [a, b] = free;
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) };
      a.moved = b.moved = true;
    }
  }
  moveEv(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p || this.blocked) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > TAP_PX) p.moved = true;
    if (p.kind === 'stick') {
      const s = this.stick;
      let ox = p.x - s.bx, oy = p.y - s.by;
      const l = Math.hypot(ox, oy);
      if (l > s.r) { ox = (ox / l) * s.r; oy = (oy / l) * s.r; }
      s.dx = ox; s.dy = oy;
      const m = Math.min(1, l / s.r);
      const dead = 0.12;
      const mag = m < dead ? 0 : (m - dead) / (1 - dead);
      this.move.x = l > 0 ? (ox / Math.max(l, 1e-6)) * mag : 0;
      this.move.y = l > 0 ? (-oy / Math.max(l, 1e-6)) * mag : 0;
    } else if (p.kind === 'drag') {
      this.dragHandler && this.dragHandler.move(p.x, p.y);
    } else {
      const free = [...this.pointers.values()].filter((q) => q.kind === 'free');
      if (free.length >= 2 && this.pinch) {
        const [a, b] = free;
        const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
        if (this.zoomFn && d > 4 && this.pinch.d > 4) this.zoomFn(this.pinch.d / d);
        let da = ang - this.pinch.ang;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (this.rotateFn) this.rotateFn(-da);
        this.pinch.d = d; this.pinch.ang = ang;
      } else if (p.moved && free.length === 1) {
        if (this.buildMode && this.panFn) this.panFn(dx, dy);
        else if (this.rotateFn) this.rotateFn(-dx * 0.006);
      }
    }
  }
  up(e, cancel) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (p.kind === 'stick') {
      this.stickId = null; this.stick.active = false; this.move.x = 0; this.move.y = 0;
      // a quick touch without dragging on the left side is still a tap (tap-to-interact works everywhere)
      if (!cancel && !p.moved && stamp(e) - p.t0 < TAP_MS && this.tapFn) this.tapFn(p.x, p.y, e);
    } else if (p.kind === 'drag') {
      this.dragHandler && this.dragHandler.up(p.x, p.y);
    } else {
      this.pinch = null;
      if (!cancel && !p.moved && stamp(e) - p.t0 < TAP_MS && this.tapFn) this.tapFn(p.x, p.y, e);
    }
  }
}
