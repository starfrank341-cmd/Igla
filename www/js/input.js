// Управление: джойстик (левая нижняя часть экрана), поворот камеры — свайп, зум — двумя пальцами,
// короткое нажатие — действие. На ПК: WASD/стрелки + мышь + колесо.
import * as THREE from '../vendor/three.module.min.js';

export class Controls {
  constructor(camera, dom, joyEl, knobEl) {
    this.camera = camera;
    this.dom = dom;
    this.joyEl = joyEl; this.knobEl = knobEl;
    this.target = new THREE.Vector3();
    this.yaw = 0.6;
    this.pitch = 0.55;
    this.dist = 9;
    this.minDist = 3.5; this.maxDist = 24;
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.joyId = null; this.joyBase = { x: 0, y: 0 };
    this.cams = new Map(); // пальцы камеры
    this.pinch = null;
    this.onTap = null;
    this.enabled = true;

    dom.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.pmove(e));
    addEventListener('pointerup', e => this.up(e));
    addEventListener('pointercancel', e => this.up(e, true));
    dom.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    dom.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => { if (!e.target.closest('input,select')) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  zoom(k) { this.dist = THREE.MathUtils.clamp(this.dist * k, this.minDist, this.maxDist); }

  isJoyZone(x, y) {
    return x < innerWidth * 0.45 && y > innerHeight * 0.4; // кнопки панели перехватывают нажатия сами
  }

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
    this.cams.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, t: performance.now() });
    if (this.cams.size === 2) {
      const [a, b] = [...this.cams.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.dist };
      for (const p of this.cams.values()) p.moved = 999;
    }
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
    const p = this.cams.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.cams.size === 1) {
      p.moved += Math.abs(dx) + Math.abs(dy);
      if (p.moved > 10) {
        this.yaw -= dx * 0.007;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, 0.08, 1.4);
      }
    } else if (this.cams.size === 2 && this.pinch) {
      const [a, b] = [...this.cams.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.dist = THREE.MathUtils.clamp(this.pinch.dist * this.pinch.d / Math.max(10, d), this.minDist, this.maxDist);
    }
  }

  up(e, cancel) {
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.move.x = this.move.y = 0;
      this.joyEl.classList.remove('on');
      return;
    }
    const p = this.cams.get(e.pointerId);
    if (!p) return;
    this.cams.delete(e.pointerId);
    if (this.cams.size < 2) this.pinch = null;
    if (!cancel && p.moved <= 10 && performance.now() - p.t < 500 && e.target === this.dom) {
      this.onTap && this.onTap(e.clientX, e.clientY);
    }
  }

  // итоговый вектор движения (джойстик или клавиатура)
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

  update(dt, focus, stack) {
    this.target.lerp(focus, Math.min(1, dt * 8));
    const c = this.camera;
    const cp = Math.cos(this.pitch);
    c.position.set(
      this.target.x + Math.cos(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.sin(this.yaw) * cp * this.dist,
    );
    // камера не проваливается в стог и землю
    const h = Math.max(stack.heightAt(c.position.x, c.position.z) + 0.6, 0.4);
    if (c.position.y < h) c.position.y = h;
    c.lookAt(this.target);
  }
}
