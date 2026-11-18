// Животные фермы: курицы гуляют и клюют, кот бродит у амбара, ворона-воришка крадёт солому из корзины.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';
import { makeBlob } from './environment.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

function merge(parts) {
  const pos = [], nrm = [], col = [];
  const c = new THREE.Color();
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    c.set(color);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// модели смотрят по +x
function chickenGeo() {
  return merge([
    { geo: new THREE.SphereGeometry(0.17, 10, 8), color: 0xf6f2ea, m: M(0, 0.28, 0, 0, 0, 0, 1.25, 1, 0.9) },     // тело
    { geo: new THREE.ConeGeometry(0.1, 0.18, 6), color: 0xebe4d6, m: M(-0.2, 0.36, 0, 0, 0, 0.9) },                 // хвост
    { geo: new THREE.SphereGeometry(0.09, 8, 6), color: 0xf6f2ea, m: M(0.16, 0.45, 0) },                            // голова
    { geo: new THREE.BoxGeometry(0.06, 0.07, 0.02), color: 0xd8262c, m: M(0.16, 0.54, 0) },                         // гребешок
    { geo: new THREE.ConeGeometry(0.025, 0.07, 4), color: 0xf0a020, m: M(0.26, 0.44, 0, 0, 0, -Math.PI / 2) },      // клюв
    { geo: new THREE.SphereGeometry(0.02, 4, 3), color: 0xd8262c, m: M(0.22, 0.4, 0) },                             // бородка
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), color: 0xf0a020, m: M(0, 0.08, 0.05) },
    { geo: new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), color: 0xf0a020, m: M(0, 0.08, -0.05) },
  ]);
}
function catGeo() {
  return merge([
    { geo: new THREE.BoxGeometry(0.5, 0.2, 0.2), color: 0xe08a2e, m: M(0, 0.28, 0) },
    { geo: new THREE.BoxGeometry(0.2, 0.18, 0.2), color: 0xe08a2e, m: M(0.3, 0.4, 0) },
    { geo: new THREE.ConeGeometry(0.04, 0.08, 4), color: 0xe08a2e, m: M(0.3, 0.52, 0.06) },
    { geo: new THREE.ConeGeometry(0.04, 0.08, 4), color: 0xe08a2e, m: M(0.3, 0.52, -0.06) },
    { geo: new THREE.BoxGeometry(0.02, 0.03, 0.03), color: 0x1a1a1a, m: M(0.4, 0.43, 0.05) },
    { geo: new THREE.BoxGeometry(0.02, 0.03, 0.03), color: 0x1a1a1a, m: M(0.4, 0.43, -0.05) },
    { geo: new THREE.BoxGeometry(0.03, 0.02, 0.04), color: 0xf09aa0, m: M(0.41, 0.39, 0) },
    ...[[0.18, 0.08], [0.18, -0.08], [-0.18, 0.08], [-0.18, -0.08]].map(([x, z]) => ({ geo: new THREE.BoxGeometry(0.06, 0.2, 0.06), color: 0xd07a20, m: M(x, 0.1, z) })),
    { geo: new THREE.BoxGeometry(0.16, 0.05, 0.2), color: 0xffffff, m: M(0.12, 0.2, 0) }, // белая грудка
  ]);
}
function crowGeo() {
  return merge([
    { geo: new THREE.SphereGeometry(0.16, 8, 6), color: 0x1c1c22, m: M(0, 0, 0, 0, 0, 0, 1.5, 0.9, 0.9) },
    { geo: new THREE.SphereGeometry(0.1, 8, 6), color: 0x1c1c22, m: M(0.22, 0.06, 0) },
    { geo: new THREE.ConeGeometry(0.035, 0.12, 4), color: 0x3a3a3a, m: M(0.34, 0.05, 0, 0, 0, -Math.PI / 2) },
    { geo: new THREE.BoxGeometry(0.18, 0.03, 0.1), color: 0x1c1c22, m: M(-0.27, 0.02, 0) },
    { geo: new THREE.SphereGeometry(0.018, 4, 3), color: 0xffffff, m: M(0.28, 0.1, 0.06) },
    { geo: new THREE.SphereGeometry(0.018, 4, 3), color: 0xffffff, m: M(0.28, 0.1, -0.06) },
  ]);
}

export class Animals {
  constructor(scene, stack) {
    this.scene = scene;
    this.stack = stack;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.chickenGeo = chickenGeo();
    this.chickens = [];
    this.home = new THREE.Vector3(STACK.radius + 6, 0, 3); // «двор» у котла и скупки

    // кот
    this.cat = new THREE.Group();
    const cb = new THREE.Mesh(catGeo(), this.mat);
    this.catTail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.35, 5), new THREE.MeshLambertMaterial({ color: 0xe08a2e }));
    this.catTail.geometry.translate(0, 0.17, 0);
    this.catTail.position.set(-0.25, 0.3, 0); this.catTail.rotation.z = 0.6;
    this.cat.add(cb, this.catTail, makeBlob(0.8, 0.5));
    this.cat.position.set(STACK.radius + 8, 0, -4);
    scene.add(this.cat);
    this.catAI = { target: this.cat.position.clone(), wait: 3, sit: false, petT: 0 };

    // ворона
    const wings = new THREE.BufferGeometry();
    wings.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.05, 0.12, 0, 0.45, -0.12, 0, 0.3, 0, 0, -0.05, -0.12, 0, -0.3, 0.12, 0, -0.45], 3));
    wings.computeVertexNormals();
    this.crow = new THREE.Group();
    this.crowBody = new THREE.Mesh(crowGeo(), this.mat);
    this.crowWings = new THREE.Mesh(wings, new THREE.MeshLambertMaterial({ color: 0x15151a, side: THREE.DoubleSide }));
    this.crow.add(this.crowBody, this.crowWings);
    this.crow.visible = false;
    scene.add(this.crow);
    this.crowAI = { state: 'away', t: rnd(150, 260), from: new THREE.Vector3(), to: new THREE.Vector3(), stolen: 0 };

    this.onCluck = null; this.onMeow = null;
    this.onCrowSteal = null;  // (n) => {}
    this.onCrowScared = null;
    this.onCrowArrive = null;
  }

  setChickenCount(n) {
    while (this.chickens.length < n) {
      const m = new THREE.Group();
      const body = new THREE.Mesh(this.chickenGeo, this.mat);
      m.add(body, makeBlob(0.5, 0.4));
      const a = Math.random() * 6.28;
      m.position.set(this.home.x + Math.cos(a) * 3, 0, this.home.z + Math.sin(a) * 3);
      this.scene.add(m);
      this.chickens.push({ m, body, target: m.position.clone(), wait: rnd(0, 3), peck: 0, fed: 0 });
    }
  }

  // случайная точка во дворе (не в стоге)
  yardPoint(out, r = 7) {
    for (let i = 0; i < 10; i++) {
      out.set(this.home.x + rnd(-r, r), 0, this.home.z + rnd(-r, r));
      if (Math.hypot(out.x, out.z) > STACK.radius + 1.5) return out;
    }
    return out.copy(this.home);
  }

  walk(o, ai, dt, speed) {
    const dx = ai.target.x - o.position.x, dz = ai.target.z - o.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.1) return true;
    const s = Math.min(d, speed * dt);
    o.position.x += dx / d * s; o.position.z += dz / d * s;
    const want = -Math.atan2(dz, dx);
    let dr = want - o.rotation.y; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283;
    o.rotation.y += dr * Math.min(1, dt * 8);
    return false;
  }

  update(dt, time, playerPos, basket, night) {
    // курицы: гуляют, клюют; ночью сидят на месте
    for (const c of this.chickens) {
      c.wait -= dt;
      if (night > 0.7) { c.body.rotation.z = 0; continue; }
      if (c.wait > 0) {
        c.peck += dt * 9;
        c.body.rotation.z = -Math.max(0, Math.sin(c.peck)) * 0.6; // клюёт
      } else if (this.walk(c.m, c, dt, 0.9)) {
        c.wait = rnd(1, 4); c.peck = 0;
        this.yardPoint(c.target);
      } else {
        c.body.rotation.z = 0;
        c.m.position.y = Math.abs(Math.sin(time * 14 + c.wait)) * 0.03;
      }
      if (this.onCluck && Math.random() < dt * 0.04 && c.m.position.distanceTo(playerPos) < 9) this.onCluck(c.m.position.distanceTo(playerPos));
    }

    // кот: бродит у амбара, часто садится
    const ca = this.catAI;
    ca.wait -= dt;
    this.catTail.rotation.x = Math.sin(time * 2.5) * 0.4;
    if (ca.wait <= 0 && this.walk(this.cat, ca, dt, ca.sit ? 0 : 1.1)) {
      ca.sit = Math.random() < 0.5;
      ca.wait = ca.sit ? rnd(5, 12) : rnd(1, 3);
      this.yardPoint(ca.target, 9);
    }
    this.cat.children[0].scale.y = ca.sit && ca.wait > 0 ? 0.8 : 1;
    ca.petT = Math.max(0, ca.petT - dt);

    // ворона: прилетает, когда в корзине есть солома, крадёт и улетает
    const w = this.crowAI;
    w.t -= dt;
    const flap = Math.sin(time * 18) * 0.7;
    if (w.state === 'away') {
      if (w.t <= 0 && basket >= 6 && night < 0.6) {
        w.state = 'in'; w.k = 0;
        const a = Math.random() * 6.28;
        w.from.set(playerPos.x + Math.cos(a) * 40, 25, playerPos.z + Math.sin(a) * 40);
        this.crow.visible = true;
        this.onCrowArrive && this.onCrowArrive();
      } else if (w.t <= 0) w.t = rnd(20, 40);
    } else if (w.state === 'in') {
      // подлетает к игроку и садится рядом (цель обновляется — игрок может уходить)
      w.k += dt / 6;
      w.to.set(playerPos.x + 1.2, playerPos.y + 0.3, playerPos.z + 0.8);
      const k = Math.min(1, w.k);
      this.crow.position.lerpVectors(w.from, w.to, k);
      this.crow.position.y += Math.sin(k * Math.PI) * 4;
      this.crow.lookAt(w.to.x, this.crow.position.y, w.to.z); this.crow.rotateY(-Math.PI / 2);
      this.crowWings.rotation.x = flap;
      if (k >= 1) { w.state = 'steal'; w.k = 0; }
    } else if (w.state === 'steal') {
      w.k += dt;
      this.crowWings.rotation.x = 0.1;
      this.crowBody.rotation.z = -Math.abs(Math.sin(w.k * 10)) * 0.4;
      if (w.k > 1.6) {
        w.stolen = this.onCrowSteal ? this.onCrowSteal() : 0;
        this.flee();
      }
    } else if (w.state === 'out') {
      w.k += dt / 4;
      const k = Math.min(1, w.k);
      this.crow.position.lerpVectors(w.from, w.to, k);
      this.crow.position.y += k * k * 6;
      this.crowWings.rotation.x = flap;
      this.crowBody.rotation.z = 0;
      if (k >= 1) { w.state = 'away'; w.t = rnd(180, 320); this.crow.visible = false; }
    }
  }

  flee() {
    const w = this.crowAI;
    w.state = 'out'; w.k = 0;
    w.from.copy(this.crow.position);
    const a = Math.random() * 6.28;
    w.to.set(w.from.x + Math.cos(a) * 45, 28, w.from.z + Math.sin(a) * 45);
    this.crow.lookAt(w.to.x, this.crow.position.y, w.to.z); this.crow.rotateY(-Math.PI / 2);
  }

  // нажатие: возвращает что задели
  hit(ray) {
    const test = (p, r, y = 0.3) => { _v.set(p.x, p.y + y, p.z); return ray.distanceSqToPoint(_v) < r * r ? ray.origin.distanceTo(_v) : Infinity; };
    let best = { what: null, t: Infinity };
    if (this.crow.visible && (this.crowAI.state === 'in' || this.crowAI.state === 'steal')) {
      const t = test(this.crow.position, 0.8, 0);
      if (t < best.t) best = { what: 'crow', t };
    }
    const tc = test(this.cat.position, 0.5);
    if (tc < best.t) best = { what: 'cat', t: tc };
    for (const c of this.chickens) { const t = test(c.m.position, 0.45); if (t < best.t) best = { what: 'chicken', t, c }; }
    return best.what ? best : null;
  }

  scareCrow() {
    if (this.crowAI.state !== 'in' && this.crowAI.state !== 'steal') return false;
    this.flee();
    this.onCrowScared && this.onCrowScared();
    return true;
  }
}
