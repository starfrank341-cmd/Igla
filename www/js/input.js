// Камера вокруг стога: один палец — вращение, два пальца — зум. Короткое нажатие — "тап".
import * as THREE from '../vendor/three.module.min.js';

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(1.5, 1.6, 0);
    this.yaw = -0.5;
    this.pitch = 0.62;
    this.dist = 15;
    this.minDist = 6; this.maxDist = 26;
    this.vyaw = 0;
    this.pointers = new Map();
    this.onTap = null;
    this.pinchStart = 0; this.distStart = 0;
    this.moved = 0;
    this.downTime = 0;

    dom.addEventListener('pointerdown', e => this.down(e));
    dom.addEventListener('pointermove', e => this.move(e));
    dom.addEventListener('pointerup', e => this.up(e));
    dom.addEventListener('pointercancel', e => this.up(e, true));
    dom.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    dom.addEventListener('contextmenu', e => e.preventDefault());
  }

  zoom(k) { this.dist = THREE.MathUtils.clamp(this.dist * k, this.minDist, this.maxDist); }

  down(e) {
    this.dom.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (this.pointers.size === 1) { this.moved = 0; this.downTime = performance.now(); this.vyaw = 0; }
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      this.distStart = this.dist;
      this.moved = 999; // это не тап
    }
  }

  move(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pointers.size === 1) {
      this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.moved > 10) {
        const k = 0.006;
        this.yaw -= dx * k;
        this.vyaw = -dx * k;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, 0.15, 1.35);
      }
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchStart > 0) this.dist = THREE.MathUtils.clamp(this.distStart * this.pinchStart / d, this.minDist, this.maxDist);
    }
  }

  up(e, cancel) {
    const p = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (!p || cancel) return;
    if (this.pointers.size === 0 && this.moved <= 10 && performance.now() - this.downTime < 600) {
      this.onTap && this.onTap(e.clientX, e.clientY);
    }
  }

  update(dt) {
    if (this.pointers.size === 0 && Math.abs(this.vyaw) > 0.0001) {
      this.yaw += this.vyaw;
      this.vyaw *= Math.pow(0.02, dt);
    }
    const c = this.camera;
    const cp = Math.cos(this.pitch);
    c.position.set(
      this.target.x + Math.cos(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.sin(this.yaw) * cp * this.dist,
    );
    c.lookAt(this.target);
  }
}
