// Управление от первого лица: джойстик (левая нижняя часть экрана) — ходьба,
// свайп по остальной части экрана — обзор, короткое нажатие — действие.
// На ПК: WASD/стрелки, перетаскивание мышью — обзор, пробел — прыжок.
import * as THREE from '../vendor/three.module.min.js';

const HOLD_MS = 320, REPEAT_MS = 160;
const _dir = new THREE.Vector3();

export class Controls {
  constructor(camera, dom, joyEl, knobEl) {
    this.camera = camera;
    this.dom = dom;
    this.joyEl = joyEl; this.knobEl = knobEl;
    this.yaw = Math.PI;   // направление взгляда в плоскости XZ
    this.pitch = 0.1;     // вверх/вниз
    this.sens = 0.0055;
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.joyId = null; this.joyBase = { x: 0, y: 0 };
    this.looks = new Map();
    this.onTap = null;
    this.onHold = null;
    this.onJump = null;

    dom.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.pmove(e));
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', e => this.up(e, true));
    dom.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input,select')) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.onJump && this.onJump();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.shift = true;
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code.startsWith('Shift')) this.shift = false; });
    const reset = () => {
      this.keys.clear();
      this.shift = false;
      this.looks.clear();
      if (this.joyId !== null) this.up({ pointerId: this.joyId }, true);
    };
    addEventListener('blur', reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  }

  isJoyZone(x, y) { return x < innerWidth * 0.45 && y > innerHeight * 0.4; }

  down(e) {
    if (this.joyId === null && e.pointerType !== 'mouse' && this.isJoyZone(e.clientX, e.clientY)) {
      this.joyId = e.pointerId;
      this.joyBase = { x: e.clientX, y: e.clientY };
      this.joyEl.style.left = e.clientX + 'px';
      this.joyEl.style.top = e.clientY + 'px';
      this.joyEl.classList.add('on');
      this.knobEl.style.transform = 'translate(-50%,-50%)';
      return;
    }
    if (e.button !== 0) return;
    this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false, t: e.timeStamp || performance.now() });
  }

  pmove(e) {
    if (e.pointerId === this.joyId) {
      const R = 55;
      let dx = e.clientX - this.joyBase.x, dy = e.clientY - this.joyBase.y;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      this.move.x = dx / R; this.move.y = dy / R;
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      return;
    }
    const p = this.looks.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    // До начала свайпа измеряем отклонение от точки касания, не суммируя дрожание пальца.
    if (!p.moved && Math.hypot(dx, dy) <= 8) return;
    p.moved = true;
    p.x = e.clientX; p.y = e.clientY;
    this.yaw += dx * this.sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * this.sens, -1.45, 1.45);
  }

  up(e, cancel) {
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.move.x = this.move.y = 0;
      this.joyEl.classList.remove('on');
      return;
    }
    const p = this.looks.get(e.pointerId);
    if (!p) return;
    this.looks.delete(e.pointerId);
    // время берём из самих событий: при подтормаживании кадра тап не теряется
    if (!cancel && !p.held && !p.moved && (e.timeStamp || performance.now()) - p.t < 450 && e.target === this.dom) {
      this.onTap && this.onTap(e.clientX, e.clientY);
    }
  }

  // Один повтор за кадр максимум, даже при нескольких пальцах или просадке FPS.
  updateHold(now) {
    for (const p of this.looks.values()) {
      // Свайп до удержания — только обзор. После начала сбора можно менять прицел.
      if (!p.held && (p.moved || now - p.t < HOLD_MS)) continue;
      if (!p.held || now - p.last >= (this.repeatMs || REPEAT_MS)) {
        p.held = true;
        p.last = now;
        this.onHold?.();
      }
      break;
    }
  }

  input() {
    if (this.joyId !== null) return this.move;
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    return { x, y };
  }

  forward(out = _dir) {
    const cp = Math.cos(this.pitch);
    return out.set(Math.cos(this.yaw) * cp, Math.sin(this.pitch), Math.sin(this.yaw) * cp);
  }

  // камера в глазах игрока
  update(eye) {
    const c = this.camera;
    c.position.copy(eye);
    c.lookAt(_dir.copy(eye).add(this.forward(new THREE.Vector3())));
  }
}
