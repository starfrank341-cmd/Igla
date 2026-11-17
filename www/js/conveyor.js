// Конвейер: сено с него едет в скупку и превращается в деньги.
import * as THREE from '../vendor/three.module.min.js';
import { CONVEYOR } from './config.js';
import { textTexture } from './world.js';

const MAX_BALES = 48;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function beltTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, 64, 16);
  g.fillStyle = '#4a4a4a';
  for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 6, 16);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class Conveyor {
  constructor(scene) {
    const { startX, endX, z, height, width } = CONVEYOR;
    this.group = new THREE.Group();
    scene.add(this.group);
    const len = endX - startX;
    this.len = len;

    const frameMat = new THREE.MeshLambertMaterial({ color: 0x3b6ea8 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(len, 0.25, width + 0.2), frameMat);
    frame.position.set(startX + len / 2, height - 0.15, z);
    this.group.add(frame);

    this.beltTex = beltTexture();
    this.beltTex.repeat.set(len * 2, 1);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(len, width), new THREE.MeshBasicMaterial({ map: this.beltTex }));
    belt.rotation.x = -Math.PI / 2;
    belt.position.set(startX + len / 2, height + 0.0, z);
    this.group.add(belt);

    // ножки
    const legGeo = new THREE.BoxGeometry(0.12, height, 0.12); legGeo.translate(0, height / 2, 0);
    const legs = new THREE.InstancedMesh(legGeo, frameMat, 8);
    let li = 0;
    for (let i = 0; i < 4; i++) for (const sz of [-1, 1]) {
      _m.makeTranslation(startX + 0.2 + i * (len - 0.4) / 3, 0, z + sz * (width / 2 + 0.05));
      legs.setMatrixAt(li++, _m);
    }
    this.group.add(legs);

    // приёмная воронка в начале (сюда кладут сено)
    const hopperGeo = new THREE.CylinderGeometry(0.95, 0.5, 0.7, 8, 1, true);
    const hopper = new THREE.Mesh(hopperGeo, new THREE.MeshLambertMaterial({ color: 0xe0a020, side: THREE.DoubleSide }));
    hopper.position.set(startX + 0.45, height + 0.45, z);
    this.group.add(hopper);
    this.hopper = hopper;

    // стрелка-подсказка над воронкой
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffee55 }));
    arrow.rotation.x = Math.PI;
    arrow.position.set(startX + 0.45, height + 1.6, z);
    this.group.add(arrow);
    this.arrow = arrow;

    // скупка (амбар)
    const barn = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 2.8), new THREE.MeshLambertMaterial({ color: 0xb23a2a }));
    wall.position.y = 1;
    const roofGeo = new THREE.CylinderGeometry(0.01, 1.9, 1.1, 4, 1);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: 0x5a3020, flatShading: true }));
    roof.scale.set(1, 1, 1.05);
    roof.position.y = 2.55;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), new THREE.MeshBasicMaterial({ color: 0x1a0d08 }));
    door.position.set(-1.31, 0.75, 0); door.rotation.y = -Math.PI / 2;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.5), new THREE.MeshBasicMaterial({ map: textTexture('СКУПКА') }));
    sign.position.set(-1.32, 1.65, 0); sign.rotation.y = -Math.PI / 2;
    barn.add(wall, roof, door, sign);
    barn.position.set(endX + 1.1, 0, z);
    this.group.add(barn);

    // тюки на ленте
    const baleGeo = new THREE.BoxGeometry(0.55, 0.35, 0.45);
    this.bales = new THREE.InstancedMesh(baleGeo, new THREE.MeshLambertMaterial({ color: 0xe8c45a }), MAX_BALES);
    this.bales.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bales.frustumCulled = false;
    for (let i = 0; i < MAX_BALES; i++) this.bales.setMatrixAt(i, ZERO);
    this.group.add(this.bales);
    this.active = []; // {slot, x, hay}
    this.free = [];
    for (let i = MAX_BALES - 1; i >= 0; i--) this.free.push(i);

    this.queue = 0;     // сена ждёт отправки
    this.spawnT = 0;
    this.onSold = null; // (hay) => {}

    // зона нажатия (box)
    this.hitBox = new THREE.Box3(
      new THREE.Vector3(startX - 0.6, 0, z - width / 2 - 0.6),
      new THREE.Vector3(endX + 2.5, height + 1.6, z + width / 2 + 0.6),
    );
    this.dockPoint = new THREE.Vector3(startX - 0.9, 0, z);
  }

  add(hay) { this.queue += hay; }

  update(dt, time, speedMult, showArrow) {
    const { startX, endX, height, haySpacing, travelTime, perBale } = CONVEYOR;
    const speed = (this.len / travelTime) * speedMult;
    this.beltTex.offset.x -= dt * speed * 2;

    this.spawnT -= dt;
    if (this.queue > 0 && this.spawnT <= 0 && this.free.length) {
      const hay = Math.min(perBale, this.queue);
      this.queue -= hay;
      this.active.push({ slot: this.free.pop(), x: startX + 0.45, hay, rot: (Math.random() - 0.5) * 0.4 });
      this.spawnT = haySpacing / speedMult;
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const b = this.active[i];
      b.x += speed * dt;
      if (b.x >= endX + 0.2) {
        this.bales.setMatrixAt(b.slot, ZERO);
        this.free.push(b.slot);
        this.active.splice(i, 1);
        this.onSold && this.onSold(b.hay);
        continue;
      }
      _q.setFromAxisAngle(_p.set(0, 1, 0), b.rot);
      _s.setScalar(0.6 + 0.4 * Math.min(1, b.hay / perBale));
      _p.set(b.x, height + 0.18, 0);
      _m.compose(_p, _q, _s);
      this.bales.setMatrixAt(b.slot, _m);
    }
    this.bales.instanceMatrix.needsUpdate = true;

    this.arrow.visible = showArrow;
    if (showArrow) this.arrow.position.y = height + 1.6 + Math.sin(time * 5) * 0.15;
  }

  hit(ray) { return ray.intersectsBox(this.hitBox); }
}
