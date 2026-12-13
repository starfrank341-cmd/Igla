// Самосвал сдаёт назад к стогу, поднимает кузов и уезжает по той же дороге.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';
import { hayClumpGeometry, hayClumpMaterial } from './haystack.js';
import { bakeStatic } from './bake.js';

const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// Один материал на окрашенные детали. Цвета запекаются в вершины, включая
// болты, решётку и протектор. Статические части склеиваем один раз на все рейсы.
function makeTruck() {
  const group = new THREE.Group(), bed = new THREE.Group(), load = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const red = 0xc52f20, wine = 0x791e14, teal = 0x176266, dark = 0x222736;
  const glass = 0x396580, metal = 0xb1bec4, cream = 0xffe6af, gold = 0xffac20;
  const cube = new THREE.BoxGeometry(), round = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);
  const cache = new Map();
  function part(parent, shape, color, x, y, z, w, h, d) {
    const key = shape.id + ':' + color;
    if (!cache.has(key)) {
      const geo = shape.clone(), rgb = new THREE.Color(color);
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      cache.set(key, geo);
    }
    const m = new THREE.Mesh(cache.get(key), paint);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    parent.add(m);
    return m;
  }
  const box = (g, color, ...args) => part(g, cube, color, ...args);
  const tube = (g, color, x, y, z, r, h) => part(g, cylinder, color, x, y, z, r, h, r);
  // Скруглённые рёбра кабины и капота.
  const v = new THREE.Vector3(), center = new THREE.Vector3();
  const { position, normal } = round.attributes;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    center.copy(v).clampScalar(-0.38, 0.38);
    v.sub(center).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(0.12).add(center);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  const body = (color, ...args) => part(group, round, color, ...args);
  box(group, dark, 0.22, 0.79, 0, 6.05, 0.36, 1.65);
  body(red, 1.62, 1.42, 0, 1.54, 1.17, 2.12);
  body(glass, 1.6, 2.32, 0, 1.42, 0.89, 2.02);
  body(cream, 1.6, 2.81, 0, 1.71, 0.18, 2.25);
  box(group, red, 2.31, 2.33, 0, 0.06, 0.83, 0.055);
  body(red, 2.84, 1.38, 0, 1.25, 0.94, 1.54);
  box(group, cream, 2.84, 1.855, 0, 1.13, 0.035, 0.09);
  body(metal, 3.46, 0.75, 0, 0.23, 0.28, 2.43);
  box(group, dark, 3.47, 1.32, 0, 0.05, 0.72, 1.22);
  for (let i = 0; i < 7; i++) box(group, metal, 3.51, 1.03 + i * 0.095, 0, 0.06, 0.04, 1.25);
  box(group, gold, 3.56, 1.37, 0, 0.05, 0.18, 0.18).rotation.x = Math.PI / 4;
  tube(group, dark, 1.48, 2.97, 0, 0.16, 0.16);
  tube(group, gold, 1.48, 3.11, 0, 0.13, 0.18);
  tube(group, dark, 0.78, 2.12, -0.91, 0.085, 2.16);
  tube(group, metal, 0.78, 1.86, -0.91, 0.12, 1.32);
  for (const sign of [-1, 1]) {
    const z = sign * 1.035;
    for (const x of [1, 2.23]) box(group, red, x, 2.32, z, 0.12, 0.88, 0.1);
    box(group, cream, 1.63, 1.88, z, 1.43, 0.07, 0.1);
    box(group, metal, 1.19, 1.73, sign * 1.09, 0.23, 0.05, 0.06);
    box(group, dark, 2.12, 2.22, sign * 1.22, 0.05, 0.05, 0.46);
    body(dark, 2.12, 2.34, sign * 1.43, 0.11, 0.34, 0.2);
    box(group, dark, 2.33, 2.08, sign * 0.47, 0.03, 0.034, 0.61).rotation.x = sign * 0.28;
    // Колос на дверце.
    box(group, cream, 1.57, 1.46, sign * 1.071, 0.022, 0.48, 0.02);
    for (let j = 0; j < 3; j++) for (const side of [-1, 1])
      box(group, gold, 1.57 + side * 0.073, 1.38 + j * 0.115, sign * 1.076, 0.16, 0.055, 0.025).rotation.z = side * 0.64;
    box(group, metal, 1.34, 0.68, z, 1.0, 0.12, 0.5);
    box(group, dark, 1.34, 0.48, z, 0.89, 0.1, 0.43);
    body(wine, 2.7, 1.24, z, 1.51, 0.24, 0.62);
    body(dark, -1.44, 1.18, z, 2.57, 0.12, 0.52);
    box(group, dark, -2.72, 0.76, z, 0.07, 0.77, 0.47);
    box(group, red, -2.8, 0.94, z, 0.1, 0.16, 0.32);
    tube(group, metal, 3.27, 1.53, sign * 0.99, 0.21, 0.33).rotation.z = Math.PI / 2;
    tube(group, cream, 3.46, 1.53, sign * 0.99, 0.165, 0.06).rotation.z = Math.PI / 2;
    tube(group, gold, 3.17, 1.41, sign * 1.24, 0.07, 0.13);
    for (let j = 0; j < 5; j++) box(group, wine, 2.5 + 0.1 * j, 1.6, sign * 0.77, 0.045, 0.23, 0.025);
    // Доски, швеллеры и заклёпки.
    for (let j = 0; j < 4; j++)
      box(bed, j % 2 ? 0xb56830 : 0xe59a50, 1.72, 0.2 + j * 0.29, sign * 1.12, 3.42, 0.27, 0.09);
    for (let j = 0; j < 5; j++) {
      const x = 0.06 + j * 0.83;
      box(bed, teal, x, 0.63, sign * 1.19, 0.11, 1.32, 0.08);
      for (const y of [0.19, 1.08]) box(bed, metal, x, y, sign * 1.24, 0.052, 0.052, 0.03);
    }
    for (const y of [0, 1.25]) box(bed, teal, 1.72, y, sign * 1.12, 3.52, 0.12, 0.22);
  }
  group.add(bed);
  bed.position.set(-2.78, 1.35, 0);
  box(bed, teal, 1.72, 0, 0, 3.46, 0.14, 2.2);
  box(bed, teal, 3.4, 0.65, 0, 0.1, 1.3, 2.2);
  for (let i = 0; i < 5; i++) box(bed, dark, 0.35 + i * 0.65, -0.1, 0, 0.12, 0.1, 2.1);
  const piston = tube(group, metal, 0, 0, 0, 0.13, 1);
  const tire = new THREE.Group();
  for (const [r, w, color] of [[0.51, 0.4, dark], [0.33, 0.42, cream], [0.24, 0.44, metal], [0.13, 0.51, red]])
    tube(tire, color, 0, 0, 0, r, w).rotation.x = Math.PI / 2;
  for (let j = 0; j < 18; j++) {
    const a = j * Math.PI / 9;
    box(tire, 0x343846, Math.cos(a) * 0.51, Math.sin(a) * 0.51, 0, 0.07, 0.12, 0.42).rotation.z = a;
    if (j % 3 === 0) box(tire, dark, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, 0.05, 0.05, 0.47);
  }
  bakeStatic(tire);
  const wheels = new THREE.InstancedMesh(tire.children[0].geometry, paint, 6);
  group.add(wheels);
  bed.add(load);
  const geo = hayClumpGeometry(0.48, 10, 0), mat = hayClumpMaterial();
  for (let i = 0; i < 5; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 3; k++) {
    const hay = new THREE.Mesh(geo, mat);
    hay.position.set(0.43 + i * 0.61, 0.52 + k * 0.69 - Math.abs(j) * 0.18, j * 0.59);
    hay.rotation.set(i, j, k);
    load.add(hay);
  }
  const stream = new THREE.InstancedMesh(geo, mat, 20);
  stream.frustumCulled = false;
  group.add(stream);
  bakeStatic(group, [bed, load, piston]);
  return { group, bed, load, wheels, stream, piston };
}

export class HayDelivery {
  constructor(scene, stack, needles, buildings, player) {
    Object.assign(this, { scene, stack, needles, buildings, player });
    this.piece = new THREE.Object3D();
    this.reset();
  }

  reset() {
    this.time = null;
    this.job = null;
    if (this.truck) this.truck.group.visible = false;
  }

  get left() { return Math.max(0, this.stack.deliveryEvery - this.stack.harvested); }

  // Ищем свободный подъезд к стогу со стороны игрока.
  route() {
    const p = this.player.pos, start = Math.atan2(p.z, p.x);
    let best = start, least = Infinity;
    for (let i = 0; i < 48; i++) {
      const a = start + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 24;
      const x = Math.cos(a), z = Math.sin(a);
      let score = 0;
      for (let d = STACK.radius; d <= 66; d++) {
        for (let w = -1; w <= 1; w++) {
          const px = d * x - w * z, pz = d * z + w * x;
          if (this.buildings.at(Math.round(px), Math.round(pz))) score++;
          if (Math.hypot(p.x - px, p.z - pz) < 1.5) score++;
        }
      }
      if (score < least) { best = a; least = score; }
      if (!score) break;
    }
    return best;
  }

  update(dt) {
    const s = this.stack;
    if (s.fire) { this.reset(); return; }
    if (this.time === null) {
      if (this.left) return;
      if (!this.truck) {
        this.truck = makeTruck();
        this.scene.add(this.truck.group);
      }
      this.angle = this.route();
      this.time = this.job ? 8 : 0;
      this.truck.group.visible = true;
      if (!this.job) this.onApproach?.();
    }
    const { group, bed, load, wheels, stream, piston } = this.truck;
    const prev = this.time, t = this.time += dt;
    const stop = STACK.radius + 2.9;
    const d = stop + (85 - stop) * (1 - ease(t / 7) + ease((t - 12) / 7));
    group.position.set(Math.cos(this.angle) * d, 0, Math.sin(this.angle) * d);
    group.rotation.y = -this.angle;
    const m = this.piece;
    m.rotation.set(0, 0, -d / 0.545);
    m.scale.setScalar(1);
    for (let i = 0; i < 6; i++) {
      m.position.set(i < 2 ? -2.05 : i < 4 ? -0.85 : 2.69, 0.545, i % 2 ? 1.03 : -1.03);
      m.updateMatrix();
      wheels.setMatrixAt(i, m.matrix);
    }
    wheels.instanceMatrix.needsUpdate = true;
    bed.rotation.z = 0.82 * (ease((t - 7) / 2) - ease(t - 11));
    // Шток соединяет раму и точку на днище при любом наклоне кузова.
    const dx = bed.position.x + 2.15 * Math.cos(bed.rotation.z) + 0.12;
    const dy = bed.position.y + 2.15 * Math.sin(bed.rotation.z) - 0.9;
    piston.position.set(-0.12 + dx / 2, 0.9 + dy / 2, 0);
    piston.scale.y = Math.hypot(dx, dy);
    piston.rotation.z = Math.atan2(-dx, dy);
    load.scale.y = 1 - ease((t - 8) / 2.6);
    load.visible = t < 10.6;
    stream.visible = t > 8 && t < 11;
    if (stream.visible) {
      for (let i = 0; i < stream.count; i++) {
        const f = ((t - 8) * 1.6 + i / stream.count) % 1;
        m.position.set(-2.95 - f * 2.5, 1.9 + 0.4 * Math.sin(i) - 1.7 * f * f, Math.sin(17 * i) * (0.8 + f));
        m.rotation.set(i, 2 * f, i + f * 4);
        m.scale.setScalar(0.72 * clamp((t - 8) * 3) * clamp((11 - t) * 3));
        m.updateMatrix();
        stream.setMatrixAt(i, m.matrix);
      }
      stream.instanceMatrix.needsUpdate = true;
    }
    if (prev < 8 && t >= 8) {
      const capacity = s.total * STACK.straws;
      const missing = capacity - s.strawsLeft;
      // При почти пустом стоге оставляем запас на поджог.
      const load = Math.min(missing, Math.round(Math.max(capacity * 0.08, capacity * 0.20 - s.strawsLeft)));
      this.job = { missing, load, index: 0, deficit: 0, added: 0 };
      this.needles.markDepths();
    }
    if (this.job) {
      const job = this.job;
      const limit = Math.ceil(s.colList.length * clamp((t - 8) / 2));
      s.refillStep(job, limit);
      if (job.index < s.colList.length && job.added < job.load) {
        this.time = Math.min(t, 10);
        return;
      }
      this.job = null;
      this.needles.pushOutward();
      s.harvested = Math.max(0, s.harvested - s.deliveryEvery);
      s.coreT = 0;
      this.onUnload?.(job.added);
    }
    if (t >= 19) this.reset();
  }
}
