// Постройки на сетке 1×1 м: конвейеры, скупки, гаражи сеноедов, котёл, сканер.
import * as THREE from '../vendor/three.module.min.js';
import { BUILDINGS, DIRS, STACK, BUNDLE, MACHINE_NAME } from './config.js';
import { textTexture } from './world.js';

const MAX_CONV = 1500;
const MAX_ITEMS = 1200;
const BELT_Y = 0.42;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);
const key = (x, z) => x + ',' + z;

// текстура тюка: прессованная солома + две бечёвки
function baleTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#b8902e'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const len = 6 + Math.random() * 18;
    const a = (Math.random() - 0.5) * 0.6; // прессованная солома лежит почти параллельно
    g.strokeStyle = `hsl(${40 + Math.random() * 12}, ${55 + Math.random() * 30}%, ${40 + Math.random() * 40}%)`;
    g.lineWidth = 0.8 + Math.random() * 1.6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  for (const bx of [S * 0.28, S * 0.72]) { // бечёвки
    g.fillStyle = 'rgba(70,45,20,0.9)'; g.fillRect(bx - 3, 0, 6, S);
    g.fillStyle = 'rgba(150,110,60,0.6)'; g.fillRect(bx - 1, 0, 1.5, S);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// тюк: коробка + торчащие соломинки по бокам (одна геометрия)
function baleGeometry() {
  const box = new THREE.BoxGeometry(0.5, 0.32, 0.38);
  box.translate(0, 0.16, 0);
  const base = box.toNonIndexed();
  const pos = Array.from(base.attributes.position.array);
  const nrm = Array.from(base.attributes.normal.array);
  const uv = Array.from(base.attributes.uv.array);
  for (let i = 0; i < 26; i++) {
    const sx = Math.random() < 0.5 ? -1 : 1;
    const y = 0.04 + Math.random() * 0.24, z = (Math.random() - 0.5) * 0.34;
    const x0 = sx * 0.24, x1 = sx * (0.29 + Math.random() * 0.07);
    const dy = (Math.random() - 0.5) * 0.06, w = 0.01;
    const quad = [[x0, y, z - w], [x0, y, z + w], [x1, y + dy, z], [x1, y + dy, z], [x0, y, z + w], [x0, y, z - w]];
    for (const q of quad) { pos.push(...q); nrm.push(0, 1, 0); uv.push(0.3 + Math.random() * 0.4, Math.random()); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function beltTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#2d2d2d'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#3d3d3d';
  for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 5, 64);
  g.fillStyle = '#e8c020';
  g.beginPath(); g.moveTo(44, 32); g.lineTo(24, 18); g.lineTo(24, 46); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class Buildings {
  constructor(scene, stack) {
    this.scene = scene;
    this.stack = stack;
    this.grid = new Map();
    this.list = [];
    this.conveyors = [];
    this.docks = [];
    this.speed = 1.2;
    this.harv = { speed: 1, rate: 6, cap: 60 };
    this.onSell = null;       // (hay, building)
    this.onDockWarn = null;

    // конвейеры — instanced
    const frameGeo = new THREE.BoxGeometry(1, 0.3, 0.9); frameGeo.translate(0, 0.25, 0);
    this.convFrames = new THREE.InstancedMesh(frameGeo, new THREE.MeshLambertMaterial({ color: 0x3b6ea8 }), MAX_CONV);
    const beltGeo = new THREE.PlaneGeometry(1, 0.78); beltGeo.rotateX(-Math.PI / 2); beltGeo.translate(0, BELT_Y - 0.01, 0);
    this.beltTex = beltTexture();
    this.convBelts = new THREE.InstancedMesh(beltGeo, new THREE.MeshBasicMaterial({ map: this.beltTex }), MAX_CONV);
    this.convFrames.count = this.convBelts.count = 0;
    this.convFrames.frustumCulled = this.convBelts.frustumCulled = false;
    this.convFrames.castShadow = this.convFrames.receiveShadow = this.convBelts.receiveShadow = true;
    scene.add(this.convFrames, this.convBelts);

    this.items = new THREE.InstancedMesh(baleGeometry(), new THREE.MeshLambertMaterial({ map: baleTexture(), side: THREE.DoubleSide }), MAX_ITEMS);
    this.items.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.items.count = 0;
    this.items.frustumCulled = false;
    this.items.castShadow = true;
    scene.add(this.items);

    // призрак для строительства
    this.ghost = new THREE.Group();
    this.ghostBox = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1), new THREE.MeshBasicMaterial({ color: 0x33ff55, transparent: true, opacity: 0.4, depthWrite: false }));
    this.ghostBox.position.y = 0.3;
    this.ghostArrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.ghostArrow.rotation.z = -Math.PI / 2;
    this.ghostArrow.position.set(0.25, 0.9, 0);
    this.ghost.add(this.ghostBox, this.ghostArrow);
    this.ghost.visible = false;
    scene.add(this.ghost);

    this.harvMats = {
      body: new THREE.MeshLambertMaterial({ color: 0xf07a1a }),
      dark: new THREE.MeshLambertMaterial({ color: 0x2a2a2a }),
      glass: new THREE.MeshLambertMaterial({ color: 0x9fd8ff }),
      hay: new THREE.MeshLambertMaterial({ color: 0xe8c45a }),
      steel: new THREE.MeshLambertMaterial({ color: 0xcccccc }),
    };
  }

  // ---------- размещение ----------
  footprint(type, x, z) {
    const s = BUILDINGS[type].size;
    const out = [];
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) out.push([x + i, z + j]);
    return out;
  }

  canPlace(type, x, z) {
    const def = BUILDINGS[type];
    if (def.max && this.list.filter(b => b.type === type).length >= def.max) return false;
    for (const [tx, tz] of this.footprint(type, x, z)) {
      if (this.grid.has(key(tx, tz))) return false;
      const d = Math.hypot(tx, tz);
      if (d < STACK.radius + 1.2 || d > 66) return false;
    }
    return true;
  }

  at(x, z) { return this.grid.get(key(x, z)); }

  place(type, x, z, dir = 0, extra = {}) {
    const def = BUILDINGS[type];
    const b = { type, x, z, dir, size: def.size, items: null, pending: 0, store: 0, group: null, vehicle: null };
    const s = def.size;
    const cx = x + (s - 1) / 2, cz = z + (s - 1) / 2;
    b.cx = cx; b.cz = cz;
    for (const [tx, tz] of this.footprint(type, x, z)) this.grid.set(key(tx, tz), b);
    b.box = new THREE.Box3(new THREE.Vector3(x - 0.5, 0, z - 0.5), new THREE.Vector3(x + s - 0.5, type === 'conveyor' ? 0.6 : 2.2, z + s - 0.5));
    if (type === 'conveyor') {
      b.items = [];
      b.pending = extra.p || 0;
      this.conveyors.push(b);
      this.rebuildConveyors();
    } else {
      b.group = this['make_' + type](b);
      b.group.position.set(cx, 0, cz);
      b.group.rotation.y = -dir * Math.PI / 2;
      b.group.traverse(o => { if (o.isMesh && !o.material.transparent) o.castShadow = o.receiveShadow = true; });
      this.scene.add(b.group);
      if (type === 'harvester') {
        b.store = extra.s || 0;
        b.vehicle = this.makeVehicle(b);
        this.docks.push(b);
      }
    }
    this.list.push(b);
    return b;
  }

  remove(b) {
    for (const [tx, tz] of this.footprint(b.type, b.x, b.z)) this.grid.delete(key(tx, tz));
    this.list.splice(this.list.indexOf(b), 1);
    if (b.type === 'conveyor') {
      this.conveyors.splice(this.conveyors.indexOf(b), 1);
      this.rebuildConveyors();
    } else {
      this.scene.remove(b.group);
      if (b.vehicle) {
        this.scene.remove(b.vehicle.group);
        if (b.vehicle.col) b.vehicle.col.claimed = false;
        this.docks.splice(this.docks.indexOf(b), 1);
      }
    }
  }

  clearAll() { for (const b of this.list.slice()) this.remove(b); }

  rebuildConveyors() {
    this.conveyors.forEach((b, i) => {
      _q.setFromAxisAngle(_up, -b.dir * Math.PI / 2);
      _p.set(b.x, 0, b.z);
      _m.compose(_p, _q, _s.set(1, 1, 1));
      this.convFrames.setMatrixAt(i, _m);
      this.convBelts.setMatrixAt(i, _m);
    });
    this.convFrames.count = this.convBelts.count = this.conveyors.length;
    this.convFrames.instanceMatrix.needsUpdate = this.convBelts.instanceMatrix.needsUpdate = true;
  }

  setGhost(type, x, z, dir, valid) {
    if (!type) { this.ghost.visible = false; return; }
    const s = BUILDINGS[type].size;
    this.ghost.visible = true;
    this.ghost.position.set(x + (s - 1) / 2, 0, z + (s - 1) / 2);
    this.ghost.scale.set(s, 1, s);
    this.ghost.rotation.y = -dir * Math.PI / 2;
    this.ghostArrow.visible = !!BUILDINGS[type].rotate;
    this.ghostBox.material.color.setHex(valid ? 0x33ff55 : 0xff3333);
  }

  // ---------- модели ----------
  make_seller(b) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.6, 1.9), new THREE.MeshLambertMaterial({ color: 0xb23a2a }));
    wall.position.y = 0.8;
    const roofGeo = new THREE.CylinderGeometry(0.01, 1.5, 0.9, 4, 1); roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, new THREE.MeshLambertMaterial({ color: 0x5a3020, flatShading: true }));
    roof.position.y = 2.05;
    const signTex = textTexture('СКУПКА');
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    for (let i = 0; i < 4; i++) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.38), signMat);
      const a = i * Math.PI / 2;
      sign.position.set(Math.cos(a) * 0.96, 1.25, Math.sin(a) * 0.96);
      sign.rotation.y = -a + Math.PI / 2;
      g.add(sign);
    }
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.35, 0.3, 8, 1, true), new THREE.MeshLambertMaterial({ color: 0xe0a020, side: THREE.DoubleSide }));
    hole.position.y = 2.6;
    g.add(wall, roof, hole);
    return g;
  }

  make_harvester(b) {
    const g = new THREE.Group();
    const shed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.95), new THREE.MeshLambertMaterial({ color: 0x8c8c8c }));
    shed.position.y = 0.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 1.05), this.harvMats.body);
    roof.position.y = 1.06;
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.6), this.harvMats.dark);
    chute.position.set(0.55, 0.5, 0); chute.rotation.z = -0.4;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: textTexture(MACHINE_NAME, 256, 64, '#f07a1a', '#fff') }));
    sign.position.set(-0.48, 0.8, 0); sign.rotation.y = -Math.PI / 2;
    const warn = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    warn.position.y = 1.6;
    b.warn = warn;
    g.add(shed, roof, chute, sign, warn);
    return g;
  }

  make_cauldron(b) {
    const g = new THREE.Group();
    const pts = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 0.55; pts.push(new THREE.Vector2(0.15 + Math.sin(a) * 0.55, 0.15 + (1 - Math.cos(a)) * 0.8)); }
    pts.push(new THREE.Vector2(0.62, 0.9));
    const pot = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), new THREE.MeshLambertMaterial({ color: 0x2b2b30, side: THREE.DoubleSide }));
    pot.position.y = 0.25;
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14), new THREE.MeshBasicMaterial({ color: 0xff7a1a }));
    liquid.rotation.x = -Math.PI / 2; liquid.position.y = 1.0;
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.85 }));
    fire.position.y = 0.2;
    const logs = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.12), new THREE.MeshLambertMaterial({ color: 0x5a3a20 }));
    logs.position.y = 0.05;
    const logs2 = logs.clone(); logs2.rotation.y = Math.PI / 2;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture('КОТЁЛ', 256, 64, '#333', '#ffb060') }));
    sign.scale.set(1.0, 0.25, 1);
    sign.position.set(0, 1.6, 0);
    b.liquid = liquid; b.fire = fire; b.sign = sign;
    g.add(pot, liquid, fire, logs, logs2, sign);
    return g;
  }

  make_scanner(b) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xd8dde3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 2.6, 6), mat);
    pole.position.y = 1.3;
    const head = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.5), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    dish.rotation.x = Math.PI / 2.2;
    dish.position.set(0, 2.6, 0.15);
    head.add(dish);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
    lamp.position.y = 2.75;
    // дрон
    const drone = new THREE.Group();
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.4), new THREE.MeshLambertMaterial({ color: 0x333a44 }));
    drone.add(dBody);
    for (const [x, z] of [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 8), new THREE.MeshBasicMaterial({ color: 0x99aabb, transparent: true, opacity: 0.6 }));
      r.position.set(x, 0.08, z); drone.add(r);
    }
    drone.position.set(0, 3.2, 0);
    drone.visible = false;
    b.head = head; b.lamp = lamp; b.drone = drone;
    g.add(pole, head, lamp, drone);
    return g;
  }

  makeVehicle(dock) {
    const m = this.harvMats;
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.85), m.body); body.position.set(-0.1, 0.5, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.7), m.glass); cab.position.set(-0.35, 0.97, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.8), m.body); roof.position.set(-0.35, 1.23, 0);
    const tankGeo = new THREE.BoxGeometry(0.5, 0.45, 0.75); tankGeo.translate(0, 0.22, 0);
    const tank = new THREE.Mesh(tankGeo, m.hay); tank.position.set(0.25, 0.75, 0);
    const rotor = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.0, 8), m.dark); drum.rotation.x = Math.PI / 2;
    rotor.add(drum);
    for (let i = 0; i < 5; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.95), m.steel);
      const a = (i / 5) * Math.PI * 2;
      t.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0); t.rotation.z = a;
      rotor.add(t);
    }
    rotor.position.set(0.75, 0.32, 0);
    const wheelGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.16, 10); wheelGeo.rotateX(Math.PI / 2);
    const wheels = [];
    for (const [x, z] of [[-0.45, 0.47], [-0.45, -0.47], [0.25, 0.47], [0.25, -0.47]]) {
      const w = new THREE.Mesh(wheelGeo, m.dark); w.position.set(x, 0.23, z); g.add(w); wheels.push(w);
    }
    g.add(body, cab, roof, tank, rotor);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const ps = this.parkSpot(dock);
    g.position.set(ps.x, 0, ps.z);
    this.scene.add(g);
    return { group: g, tank, rotor, wheels, mode: 'idle', col: null, hay: 0, acc: 0, heading: 0 };
  }

  // ---------- логика ----------
  // конвейер, к которому подключён гараж: любой соседний вплотную, кроме ведущего обратно в гараж
  connected(dock) {
    for (const [dx, dz] of DIRS) {
      const f = this.at(dock.x + dx, dock.z + dz);
      if (!f || f.type !== 'conveyor') continue;
      const [fx, fz] = DIRS[f.dir];
      if (f.x + fx === dock.x && f.z + fz === dock.z) continue; // лента смотрит в гараж
      return f;
    }
    return null;
  }

  // где машина паркуется для разгрузки: свободная клетка рядом с гаражом (лучше напротив конвейера)
  parkSpot(dock) {
    const out = this.connected(dock);
    const order = out ? [[dock.x - (out.x - dock.x), dock.z - (out.z - dock.z)]] : [];
    for (const [dx, dz] of DIRS) order.push([dock.x + dx, dock.z + dz]);
    for (const [x, z] of order) {
      if (!this.at(x, z) && Math.hypot(x, z) > STACK.radius + 0.8) return { x, z, hx: dock.x - x, hz: dock.z - z };
    }
    return { x: dock.x - 1, z: dock.z, hx: 1, hz: 0 };
  }

  entryFree(c) { const last = c.items[c.items.length - 1]; return !last || last.p >= 0.5; }

  dropOn(b, hay) { b.pending += hay; }

  update(dt, time) {
    this.beltTex.offset.x -= dt * this.speed;
    // конвейеры
    let n = 0;
    for (const c of this.conveyors) {
      if (c.pending > 0 && this.entryFree(c)) {
        const h = Math.min(BUNDLE, c.pending);
        c.pending -= h;
        c.items.push({ p: 0, hay: h });
      }
      const [dx, dz] = DIRS[c.dir];
      for (let i = 0; i < c.items.length; i++) {
        const it = c.items[i];
        if (i === 0) {
          it.p += this.speed * dt;
          if (it.p >= 1) {
            const next = this.at(c.x + dx, c.z + dz);
            if (next && next.type === 'conveyor' && next !== c && this.entryFree(next)) {
              c.items.shift(); i--;
              it.p = Math.min(0.2, it.p - 1);
              next.items.push(it);
              continue;
            } else if (next && next.type === 'seller') {
              c.items.shift(); i--;
              this.onSell && this.onSell(it.hay, next);
              continue;
            }
            it.p = 1;
          }
        } else {
          it.p = Math.min(it.p + this.speed * dt, c.items[i - 1].p - 0.5);
        }
      }
      for (const it of c.items) {
        if (n >= MAX_ITEMS) break;
        _p.set(c.x + dx * (it.p - 0.5), BELT_Y, c.z + dz * (it.p - 0.5));
        _q.setFromAxisAngle(_up, -c.dir * Math.PI / 2);
        _s.setScalar(0.6 + 0.4 * it.hay / BUNDLE);
        _m.compose(_p, _q, _s);
        this.items.setMatrixAt(n++, _m);
      }
    }
    this.items.count = n;
    this.items.instanceMatrix.needsUpdate = true;

    // гаражи сеноедов
    for (const d of this.docks) {
      const out = this.connected(d);
      d.warn.visible = !out;
      if (out) d.group.rotation.y = -Math.atan2(out.z - d.z, out.x - d.x); // жёлоб смотрит на ленту
      if (d.warn.visible) { d.warn.rotation.y += dt * 3; d.warn.position.y = 1.6 + Math.sin(time * 6) * 0.1; }
      if (out && d.store > 0 && this.entryFree(out)) {
        const h = Math.min(BUNDLE, d.store);
        d.store -= h;
        out.items.push({ p: 0, hay: h });
      }
      this.updateVehicle(d, dt);
    }

    for (const b of this.list) {
      if (b.type === 'cauldron') {
        b.fire.scale.set(1 + Math.sin(time * 13) * 0.1, 1 + Math.sin(time * 17) * 0.2, 1 + Math.cos(time * 11) * 0.1);
        b.liquid.material.color.setHSL(0.07, 1, 0.5 + Math.sin(time * 3) * 0.06);
      } else if (b.type === 'scanner') {
        b.head.rotation.y += dt * 1.5;
      }
    }
  }

  driveTo(v, x, z, dt) {
    const g = v.group;
    const dx = x - g.position.x, dz = z - g.position.z;
    const d = Math.hypot(dx, dz);
    const step = 3 * this.harv.speed * dt;
    if (d <= step) { g.position.x = x; g.position.z = z; return true; }
    g.position.x += dx / d * step; g.position.z += dz / d * step;
    v.heading = Math.atan2(dz, dx);
    for (const w of v.wheels) w.rotation.z -= dt * 10 * this.harv.speed;
    return false;
  }

  updateVehicle(d, dt) {
    const v = d.vehicle, g = v.group, st = this.stack;
    const cap = this.harv.cap;
    d.parkT = (d.parkT || 0) - dt;
    if (!d.park || d.parkT <= 0) { d.park = this.parkSpot(d); d.parkT = 1; }
    const parkX = d.park.x, parkZ = d.park.z;
    switch (v.mode) {
      case 'idle':
        if (v.hay >= cap || (st.remaining === 0 && v.hay > 0)) { v.mode = 'return'; break; }
        if (st.remaining > 0 && !st.fire) {
          v.col = st.nearestColumn(g.position.x, g.position.z);
          if (v.col) { v.col.claimed = true; v.mode = 'toStack'; }
        }
        break;
      case 'toStack': {
        const c = v.col;
        if (!c.cells.length) { c.claimed = false; v.col = null; v.mode = 'idle'; break; }
        // подъехать к колонке со стороны машины
        let ax = g.position.x - c.cx, az = g.position.z - c.cz;
        const l = Math.hypot(ax, az) || 1;
        if (this.driveTo(v, c.cx + ax / l * 1.0, c.cz + az / l * 1.0, dt)) { v.mode = 'eat'; v.heading = Math.atan2(-az, -ax); }
        break;
      }
      case 'eat': {
        const c = v.col;
        if (!c.cells.length || st.fire) { c.claimed = false; v.col = null; v.mode = 'idle'; break; }
        v.rotor.rotation.z -= dt * 14;
        v.acc += this.harv.rate * dt;
        while (v.acc >= 1 && c.cells.length && v.hay < cap) {
          const got = st.take(c.cells[0], Math.min(Math.floor(v.acc), Math.ceil(cap - v.hay)));
          if (!got) break;
          v.acc -= got;
          v.hay += got;
        }
        if (v.hay >= cap) { c.claimed = false; v.col = null; v.mode = 'return'; }
        break;
      }
      case 'return':
        if (this.driveTo(v, parkX, parkZ, dt)) { v.mode = 'unload'; v.heading = Math.atan2(d.park.hz, d.park.hx); }
        break;
      case 'unload': {
        const storeCap = cap * 2;
        const k = Math.min(v.hay, storeCap - d.store, 60 * dt + 1);
        if (k > 0) { v.hay -= k; d.store += k; }
        if (v.hay <= 0.001) { v.hay = 0; v.mode = 'idle'; }
        break;
      }
    }
    v.tank.scale.y = 0.15 + 0.85 * Math.min(1, v.hay / cap);
    let dr = -v.heading - g.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    g.rotation.y += dr * Math.min(1, dt * 8);
  }

  // ближайшая постройка по лучу
  raycast(ray) {
    let best = null, bd = Infinity;
    const pt = new THREE.Vector3();
    for (const b of this.list) {
      if (ray.intersectBox(b.box, pt)) {
        const d = pt.distanceTo(ray.origin);
        if (d < bd) { bd = d; best = b; }
      }
    }
    for (const d of this.docks) {
      const g = d.vehicle.group;
      pt.set(g.position.x, 0.7, g.position.z);
      if (ray.distanceSqToPoint(pt) < 0.8) {
        const dd = pt.distanceTo(ray.origin);
        if (dd < bd) { bd = dd; best = d; }
      }
    }
    return best ? { b: best, t: bd } : null;
  }

  serialize() {
    return this.list.map(b => {
      const o = { t: b.type, x: b.x, z: b.z, d: b.dir };
      if (b.type === 'conveyor') o.p = b.pending + b.items.reduce((a, i) => a + i.hay, 0);
      if (b.type === 'harvester') o.s = Math.round(b.store + b.vehicle.hay);
      return o;
    });
  }
}
