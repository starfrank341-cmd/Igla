// Фермер: ходит по полю, может забираться на стог.
import * as THREE from '../vendor/three.module.min.js';
import { PLAYER } from './config.js';

const _v = new THREE.Vector3();

export class Player {
  constructor(scene) {
    const g = new THREE.Group();
    const skin = new THREE.MeshLambertMaterial({ color: 0xf1c19a });
    const shirt = new THREE.MeshLambertMaterial({ color: 0xd94b3a });
    const jeans = new THREE.MeshLambertMaterial({ color: 0x3a5fa8 });
    const straw = new THREE.MeshLambertMaterial({ color: 0xe8c45a });
    const boots = new THREE.MeshLambertMaterial({ color: 0x4a3020 });

    this.body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.28), shirt); torso.position.y = 1.0;
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.3, 0.29), jeans); bib.position.y = 0.88;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skin); head.position.y = 1.45;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 12), straw); brim.position.y = 1.58;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 10), straw); crown.position.y = 1.67;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), skin); nose.position.set(0.19, 1.44, 0);
    this.body.add(torso, bib, head, brim, crown, nose);

    const legGeo = new THREE.BoxGeometry(0.17, 0.62, 0.18); legGeo.translate(0, -0.31, 0);
    const armGeo = new THREE.BoxGeometry(0.13, 0.5, 0.13); armGeo.translate(0, -0.25, 0);
    this.legL = new THREE.Mesh(legGeo, jeans); this.legL.position.set(0, 0.72, 0.11);
    this.legR = new THREE.Mesh(legGeo, jeans); this.legR.position.set(0, 0.72, -0.11);
    const bootGeo = new THREE.BoxGeometry(0.26, 0.1, 0.18); bootGeo.translate(0.04, -0.62, 0);
    this.legL.add(new THREE.Mesh(bootGeo, boots)); this.legR.add(new THREE.Mesh(bootGeo, boots));
    this.armL = new THREE.Mesh(armGeo, shirt); this.armL.position.set(0, 1.22, 0.3);
    this.armR = new THREE.Mesh(armGeo, shirt); this.armR.position.set(0, 1.22, -0.3);
    this.body.add(this.legL, this.legR, this.armL, this.armR);

    // корзина за спиной (наполняется)
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.34, 8), new THREE.MeshLambertMaterial({ color: 0x8a5a2b }));
    basket.position.set(-0.26, 1.05, 0);
    this.hay = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), straw);
    this.hay.position.set(-0.26, 1.18, 0);
    this.body.add(basket, this.hay);

    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.25, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    this.shadow = sh;
    scene.add(sh);

    g.add(this.body);
    scene.add(g);
    this.group = g;
    this.body.visible = false;   // вид от первого лица: тело не рисуем
    sh.visible = false;
    this.hand = new THREE.Object3D(); // точка, куда летят соломинки и иглы
    this.hand.position.set(0.2, 1.1, 0);
    g.add(this.hand);

    this.pos = g.position;
    this.vy = 0;
    this.heading = 0;
    this.walkT = 0;
    this.speed = 4;
    this.moveTarget = null;   // {x, z, dist, cb}
    this.grabT = 0;
    this.onGround = true;
  }

  jump() { if (this.onGround) { this.vy = 7.5; this.pos.y += 0.05; this.onGround = false; } }

  walkTo(x, z, dist, cb) { this.moveTarget = { x, z, dist, cb }; }
  cancelWalk() { this.moveTarget = null; }

  distTo(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  dist3(p) { return _v.set(this.pos.x, this.pos.y + PLAYER.eye - 0.3, this.pos.z).distanceTo(p); }

  grab() { this.grabT = 0.25; }

  update(dt, input, camYaw, stack, basketFill) {
    let mx = 0, mz = 0;
    if (input.x || input.y) {
      this.moveTarget = null;
      // джойстик относительно направления взгляда
      const fx = Math.cos(camYaw), fz = Math.sin(camYaw); // вперёд
      const rx = -fz, rz = fx;                               // вправо
      mx = fx * -input.y + rx * input.x;
      mz = fz * -input.y + rz * input.x;
    } else if (this.moveTarget) {
      const t = this.moveTarget;
      const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d <= t.dist) {
        this.moveTarget = null;
        t.cb && t.cb();
      } else { mx = dx / d; mz = dz / d; }
    }
    const len = Math.hypot(mx, mz);
    let moving = false;
    if (len > 0.01) {
      const k = Math.min(1, len);
      mx /= len; mz /= len;
      const step = this.speed * k * dt;
      moving = this.tryMove(mx * step, mz * step, stack) || this.tryMove(mx * step, 0, stack) || this.tryMove(0, mz * step, stack);
      if (!moving && this.moveTarget) { const cb = this.moveTarget; this.moveTarget = null; } // упёрся
      this.heading = Math.atan2(mz, mx);
    }
    // гравитация / стояние на стоге
    const gh = stack.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y > gh + 0.01 || this.vy > 0) {
      this.vy -= 22 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= gh) { this.pos.y = gh; this.vy = 0; }
      this.onGround = false;
    } else {
      this.pos.y = gh; this.vy = 0; this.onGround = true;
    }

    // поворот
    let d = -this.heading - this.group.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.group.rotation.y += d * Math.min(1, dt * 12);

    // анимация ходьбы
    if (moving) this.walkT += dt * this.speed * 2.2; else this.walkT *= 0.85;
    const sw = Math.sin(this.walkT) * (moving ? 0.7 : 0);
    this.legL.rotation.z = sw; this.legR.rotation.z = -sw;
    this.armL.rotation.z = -sw * 0.8;
    this.grabT = Math.max(0, this.grabT - dt);
    this.armR.rotation.z = this.grabT > 0 ? 1.8 * Math.sin((this.grabT / 0.25) * Math.PI) : sw * 0.8;
    this.body.position.y = moving ? Math.abs(Math.sin(this.walkT)) * 0.06 : 0;
    this.hay.scale.setScalar(0.2 + 0.8 * basketFill);
    this.hay.visible = basketFill > 0;
    this.shadow.position.set(this.pos.x, stack.heightAt(this.pos.x, this.pos.z) + 0.02, this.pos.z);
    this.moving = moving;
  }

  tryMove(dx, dz, stack) {
    const nx = this.pos.x + dx, nz = this.pos.z + dz;
    if (Math.hypot(nx, nz) > PLAYER.world) return false;
    const h = stack.heightAt(nx + Math.sign(dx) * PLAYER.radius * 0.5, nz + Math.sign(dz) * PLAYER.radius * 0.5);
    if (h - this.pos.y > PLAYER.stepUp) return false;
    this.pos.x = nx; this.pos.z = nz;
    if (h > this.pos.y) this.pos.y = h; // шаг вверх
    return true;
  }
}
