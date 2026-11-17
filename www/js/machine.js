// Авто-машина «Сеноед-3000»: ездит вокруг стога и разгребает его.
// Без стыковки с конвейером останавливается, когда бак полон.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';

const _v = new THREE.Vector3();
const _hits = [];

export class Machine {
  constructor(scene) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf07a1a });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x9fd8ff });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.9), bodyMat);
    body.position.set(-0.1, 0.55, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.75), glassMat);
    cab.position.set(-0.35, 1.05, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.85), bodyMat);
    roof.position.set(-0.35, 1.33, 0);
    // бак с сеном (растёт при заполнении)
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.8), new THREE.MeshLambertMaterial({ color: 0xe8c45a }));
    tank.position.set(0.3, 0.85, 0);
    tank.geometry.translate(0, 0.25, 0);
    tank.position.y = 0.82;
    this.tank = tank;
    // ротор-подборщик спереди
    const rotor = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 8), darkMat);
    drum.rotation.x = Math.PI / 2;
    rotor.add(drum);
    for (let i = 0; i < 6; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 1.05), new THREE.MeshLambertMaterial({ color: 0xcccccc }));
      const a = (i / 6) * Math.PI * 2;
      tooth.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0);
      tooth.rotation.z = a;
      rotor.add(tooth);
    }
    rotor.position.set(0.8, 0.35, 0);
    this.rotor = rotor;
    // колёса
    const wheelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.18, 10);
    wheelGeo.rotateX(Math.PI / 2);
    this.wheels = [];
    for (const [x, z] of [[-0.5, 0.5], [-0.5, -0.5], [0.3, 0.5], [0.3, -0.5]]) {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(x, 0.25, z);
      g.add(w); this.wheels.push(w);
    }
    // тень-пятно
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; sh.scale.set(1.2, 0.8, 1);
    // индикатор "полон"
    const warn = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    warn.position.set(0, 2, 0);
    warn.visible = false;
    this.warn = warn;

    g.add(body, cab, roof, tank, rotor, sh, warn);
    g.visible = false;
    scene.add(g);
    this.group = g;

    this.angle = Math.PI * 0.75;      // полярные координаты вокруг стога
    this.radius = STACK.baseRadius + 1.6;
    this.heading = 0;
    this.mode = 'seek';               // seek | eat | toDock | unload | full | idle
    this.target = null;
    this.eatT = 0;
    this.hay = 0;
    this.capacity = 30;
    this.speed = 1;
    this.docked = false;
    this.enabled = false;
    this.onEat = null;      // (chunkId) => bool
    this.onUnload = null;   // (hay) => {}
  }

  setEnabled(on) { this.enabled = on; this.group.visible = on; }

  pos() { return _v.set(Math.cos(this.angle) * this.radius, 0, Math.sin(this.angle) * this.radius); }

  // движение в полярных координатах: так машина объезжает стог, а не едет сквозь него
  driveTo(angle, radius, dt) {
    const outer = STACK.baseRadius + 1.4;
    let da = angle - this.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const lin = 2.2 * this.speed * dt;
    let moving = false;
    if (Math.abs(da) > 0.03) {
      // сначала выехать на внешний круг
      if (this.radius < outer - 0.05) {
        this.radius = Math.min(outer, this.radius + lin);
        this.heading = this.angle;
      } else {
        const step = Math.sign(da) * Math.min(Math.abs(da), lin / this.radius);
        this.angle += step;
        this.heading = this.angle + Math.sign(da) * Math.PI / 2;
      }
      moving = true;
    } else if (Math.abs(radius - this.radius) > 0.05) {
      const dr = radius - this.radius;
      this.radius += Math.sign(dr) * Math.min(Math.abs(dr), lin);
      this.heading = dr < 0 ? this.angle + Math.PI : this.angle;
      moving = true;
    }
    return !moving;
  }

  update(dt, time, stack) {
    if (!this.enabled) return;
    const full = this.hay >= this.capacity;
    this.warn.visible = full && !this.docked;
    if (this.warn.visible) { this.warn.rotation.y += dt * 3; this.warn.position.y = 2 + Math.sin(time * 6) * 0.1; }
    this.tank.scale.y = 0.15 + 0.85 * Math.min(1, this.hay / this.capacity);

    let moving = false;
    if (full) {
      if (this.docked) this.mode = this.mode === 'unload' ? 'unload' : 'toDock';
      else this.mode = 'full';
    }

    switch (this.mode) {
      case 'idle':
      case 'seek': {
        if (!stack.remaining) { this.mode = 'idle'; if (this.hay > 0 && this.docked) this.mode = 'toDock'; break; }
        this.target = stack.outerColumnNear(this.angle);
        if (this.target) this.mode = 'eat';
        break;
      }
      case 'eat': {
        const c = this.target;
        if (!c || !c.cells.length) { this.mode = 'seek'; break; }
        const a = Math.atan2(c.cz, c.cx);
        const r = c.d + 1.15;
        const arrived = this.driveTo(a, r, dt);
        moving = !arrived;
        if (arrived) {
          this.heading = this.angle + Math.PI; // смотрит на стог
          this.eatT -= dt * this.speed;
          if (this.eatT <= 0) {
            this.eatT = 0.45;
            // съедаем нижний пучок колонки и соседние, до которых дотягивается ротор
            stack.inSphere(_v.set(c.cx, 0.3, c.cz), 0.55, _hits);
            let n = 0;
            for (let i = _hits.length - 1; i >= 0 && n < 2 && this.hay < this.capacity; i--) {
              if (this.onEat && this.onEat(_hits[i])) { this.hay++; n++; }
            }
            if (!n) this.mode = 'seek';
          }
        }
        break;
      }
      case 'toDock': {
        const arrived = this.driveTo(0, STACK.baseRadius + 1.4, dt);
        moving = !arrived;
        if (arrived) { this.mode = 'unload'; this.eatT = 0; }
        break;
      }
      case 'unload': {
        this.heading = 0;
        this.eatT -= dt;
        if (this.eatT <= 0) {
          this.eatT = 0.08;
          const k = Math.min(this.hay, 3);
          this.hay -= k;
          this.onUnload && this.onUnload(k);
          if (this.hay <= 0) { this.hay = 0; this.mode = 'seek'; }
        }
        break;
      }
      case 'full':
        if (this.docked) this.mode = 'toDock';
        break;
    }

    const p = this.pos();
    this.group.position.set(p.x, 0, p.z);
    // плавный поворот
    const want = -this.heading;
    let d = want - this.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.group.rotation.y += d * Math.min(1, dt * 8);
    if (moving) for (const w of this.wheels) w.rotation.z -= dt * 8 * this.speed;
    if (this.mode === 'eat') this.rotor.rotation.z -= dt * 12;
  }

  hit(ray) {
    if (!this.enabled) return false;
    const p = this.group.position;
    _v.set(p.x, 0.8, p.z);
    return ray.distanceSqToPoint(_v) < 1.0;
  }
}
