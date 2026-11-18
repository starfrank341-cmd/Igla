// Постройки на сетке 1×1 м: конвейеры, скупки, гаражи сеноедов, котёл, сканер.
import * as THREE from '../vendor/three.module.min.js';
import { BUILDINGS, DIRS, STACK, BUNDLE, MACHINE_NAME } from './config.js';
import { textTexture } from './world.js';
import { strawTexture, hayClumpGeometry, hayClumpMaterial } from './haystack.js';
import { makeBlob } from './environment.js';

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

// доски амбара: красные вертикальные доски со швами и сучками
function plankTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const w = S / 8;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `hsl(${4 + Math.random() * 6}, ${55 + Math.random() * 15}%, ${30 + Math.random() * 8}%)`;
    g.fillRect(i * w, 0, w, S);
    for (let k = 0; k < 14; k++) { // волокна
      g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.08})`;
      g.lineWidth = 1;
      const x = i * w + Math.random() * w;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 4, S); g.stroke();
    }
    if (Math.random() < 0.6) { // сучок
      g.fillStyle = 'rgba(40,10,5,0.45)';
      g.beginPath(); g.ellipse(i * w + w / 2, Math.random() * S, 3, 6, 0, 0, 6.3); g.fill();
    }
    g.fillStyle = 'rgba(20,5,3,0.75)'; g.fillRect(i * w, 0, 2, S); // шов
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// черепица
function shingleTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#3b2a22'; g.fillRect(0, 0, S, S);
  const rows = 8, h = S / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * h * 0.75;
    for (let x = -h; x < S + h; x += h * 1.5) {
      g.fillStyle = `hsl(${10 + Math.random() * 10}, ${25 + Math.random() * 15}%, ${22 + Math.random() * 10}%)`;
      g.fillRect(x + off + 1, r * h + 1, h * 1.5 - 2, h - 2);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + off + 1, r * h + h - 3, h * 1.5 - 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// двустворчатая дверь амбара с белыми укосинами «X»
function barnDoorTexture() {
  const W = 128, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#7a1e14'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#f2ead8'; g.lineWidth = 7;
  g.strokeRect(4, 4, W - 8, H - 8);
  g.beginPath(); g.moveTo(W / 2, 4); g.lineTo(W / 2, H - 4); g.stroke();
  g.lineWidth = 6;
  for (const x0 of [4, W / 2]) {
    g.beginPath(); g.moveTo(x0, 4); g.lineTo(x0 + W / 2 - 4, H - 4); g.moveTo(x0 + W / 2 - 4, 4); g.lineTo(x0, H - 4); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// вывеска скупки с монетой
function sellerSignTexture() {
  const W = 512, H = 128;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#5a3a1c'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#7a5228'; g.fillRect(8, 8, W - 16, H - 16);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(8, 8 + i * 19, W - 16, 2); }
  g.fillStyle = '#ffcf3a'; g.beginPath(); g.arc(70, H / 2, 38, 0, 6.3); g.fill();
  g.fillStyle = '#c98f10'; g.beginPath(); g.arc(70, H / 2, 30, 0, 6.3); g.fill();
  g.fillStyle = '#fff2b0'; g.font = "900 46px Rubik, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('$', 70, H / 2 + 3);
  g.font = "900 54px Rubik, sans-serif"; g.fillStyle = '#ffe9a8';
  g.strokeStyle = '#3a2208'; g.lineWidth = 6; g.strokeText('СКУПКА', 300, H / 2 + 4); g.fillText('СКУПКА', 300, H / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function smokeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(90,90,90,0.9)'); grd.addColorStop(1, 'rgba(90,90,90,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,240,180,1)'); grd.addColorStop(0.3, 'rgba(255,150,40,0.7)'); grd.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// слить несколько геометрий (каждая — со своим цветом и матрицей) в одну с цветами вершин
function mergeColored(parts) {
  const pos = [], nrm = [], col = [], uv = [];
  const c = new THREE.Color();
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    c.set(color);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      col.push(c.r, c.g, c.b);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

// рама конвейера: короб, борта с жёлтой окантовкой, ролики на концах, ножки с распоркой
function conveyorFrameGeometry() {
  const parts = [];
  const blue = 0x2f5f99, dark = 0x22303c, steel = 0x9aa4ae, yellow = 0xf0b020;
  parts.push({ geo: new THREE.BoxGeometry(1.0, 0.1, 0.84), color: dark, m: M4(0, 0.33, 0) });       // днище
  for (const z of [-0.43, 0.43]) {
    parts.push({ geo: new THREE.BoxGeometry(1.0, 0.16, 0.05), color: blue, m: M4(0, 0.42, z) });    // борт
    parts.push({ geo: new THREE.BoxGeometry(1.0, 0.03, 0.07), color: yellow, m: M4(0, 0.515, z) }); // окантовка
    parts.push({ geo: new THREE.BoxGeometry(0.07, 0.36, 0.07), color: dark, m: M4(0, 0.15, z * 0.92) }); // ножка
    parts.push({ geo: new THREE.BoxGeometry(0.16, 0.03, 0.12), color: dark, m: M4(0, 0.015, z * 0.92) }); // опора
  }
  parts.push({ geo: new THREE.BoxGeometry(0.05, 0.05, 0.8), color: dark, m: M4(0, 0.12, 0) });       // распорка
  for (const x of [-0.46, 0.46]) {
    parts.push({ geo: new THREE.CylinderGeometry(0.055, 0.055, 0.82, 10), color: steel, m: M4(x, 0.385, 0, Math.PI / 2) }); // ролик
  }
  return mergeColored(parts);
}

// лента: прорезиненная, с поперечными грузозацепами и маленькой стрелкой направления
function beltTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#262a2e'; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 64, Math.random() * 64, 1, 1); }
  for (let i = 0; i < 4; i++) { // грузозацепы
    g.fillStyle = '#3a4046'; g.fillRect(i * 16 + 2, 0, 4, 64);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(i * 16 + 2, 0, 1, 64);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(i * 16 + 6, 0, 1, 64);
  }
  g.fillStyle = 'rgba(240,190,40,0.85)';
  g.beginPath(); g.moveTo(40, 32); g.lineTo(28, 23); g.lineTo(28, 41); g.closePath(); g.fill();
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
    this.convFrames = new THREE.InstancedMesh(conveyorFrameGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), MAX_CONV);
    const beltGeo = new THREE.PlaneGeometry(1, 0.8); beltGeo.rotateX(-Math.PI / 2); beltGeo.translate(0, BELT_Y, 0);
    this.beltTex = beltTexture();
    this.convBelts = new THREE.InstancedMesh(beltGeo, new THREE.MeshLambertMaterial({ map: this.beltTex }), MAX_CONV);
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
      // мягкое пятно тени под постройкой
      const blobSize = { seller: 2.9, harvester: 1.7, cauldron: 2.0, scanner: 1.3 }[type] || 1.4;
      b.group.add(makeBlob(blobSize));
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
    if (!this.sellerMats) {
      const planks = plankTexture();
      this.sellerMats = {
        wall: new THREE.MeshLambertMaterial({ map: planks }),
        roof: (() => { const t = shingleTexture(); t.repeat.set(1.2, 1.2); return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); })(),
        trim: new THREE.MeshLambertMaterial({ color: 0xf2ead8 }),
        door: new THREE.MeshLambertMaterial({ map: barnDoorTexture() }),
        sign: new THREE.MeshBasicMaterial({ map: sellerSignTexture() }),
        hole: new THREE.MeshBasicMaterial({ color: 0x140a05 }),
        frame: new THREE.MeshLambertMaterial({ color: 0xe0a020 }),
        coin: new THREE.MeshPhongMaterial({ color: 0xffc928, emissive: 0x6a4a00, shininess: 80, specular: 0xffffff }),
        stone: new THREE.MeshLambertMaterial({ color: 0x8a8a84, flatShading: true }),
      };
    }
    const m = this.sellerMats;
    const W = 1.86, H = 1.35;
    // каменный цоколь
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.18, W + 0.12), m.stone);
    base.position.y = 0.09;
    // стены
    const wall = new THREE.Mesh(new THREE.BoxGeometry(W, H, W), m.wall);
    wall.position.y = 0.18 + H / 2;
    g.add(base, wall);
    // белые угловые стойки и пояс
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, H + 0.02, 0.1), m.trim);
      post.position.set(x * W / 2, 0.18 + H / 2, z * W / 2);
      g.add(post);
    }
    const belt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.07, W + 0.04), m.trim);
    belt.position.y = 0.18 + H;
    g.add(belt);
    // двускатная крыша: призма, торцы — доски, скаты — черепица
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2 - 0.2, 0); shape.lineTo(0, 0.95); shape.lineTo(W / 2 + 0.2, 0); shape.lineTo(-W / 2 - 0.2, 0);
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: W + 0.3, bevelEnabled: false });
    roofGeo.translate(0, 0, -(W + 0.3) / 2);
    const roof = new THREE.Mesh(roofGeo, [m.wall, m.roof]);
    roof.position.y = 0.18 + H;
    g.add(roof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, W + 0.4), m.trim);
    ridge.position.y = 0.18 + H + 0.98;
    g.add(ridge);
    // дверь и вывеска со стороны стога (-x) и вывеска с другой стороны
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.05), m.door);
    door.position.set(-W / 2 - 0.006, 0.18 + 0.55, 0); door.rotation.y = -Math.PI / 2;
    g.add(door);
    for (const sx of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), m.sign);
      sign.position.set(sx * (W / 2 + 0.03), 0.18 + H + 0.25, 0);
      sign.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sign);
    }
    // приёмные окна для конвейера на каждой стороне
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      if (i === 2) continue; // со стороны двери окна нет — там дверь
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.5, 0.04), m.frame);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.38), m.hole);
      const nx = Math.cos(a), nz = Math.sin(a);
      fr.position.set(nx * (W / 2 + 0.01), 0.55, nz * (W / 2 + 0.01));
      fr.rotation.y = -a + Math.PI / 2;
      hole.position.set(nx * (W / 2 + 0.035), 0.55, nz * (W / 2 + 0.035));
      hole.rotation.y = -a + Math.PI / 2;
      g.add(fr, hole);
    }
    // вращающаяся монета на крыше
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 24), m.coin);
    coin.rotation.x = Math.PI / 2;
    const coinHolder = new THREE.Group();
    coinHolder.add(coin);
    coinHolder.position.y = 0.18 + H + 1.45;
    const dollar = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: textTexture('$', 64, 64, 'rgba(0,0,0,0)', '#8a5a00'), transparent: true, side: THREE.DoubleSide }));
    dollar.position.z = 0.04;
    coin.add(dollar);
    dollar.rotation.x = -Math.PI / 2;
    dollar.position.set(0, 0.04, 0);
    const dollar2 = dollar.clone(); dollar2.position.y = -0.04; dollar2.rotation.x = Math.PI / 2;
    coin.add(dollar2);
    g.add(coinHolder);
    b.coin = coinHolder;
    // фонарь над дверью (светит ночью)
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
    lampBox.position.set(-W / 2 - 0.08, 0.18 + 1.18, 0.62);
    const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xffd890, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    lampGlow.position.copy(lampBox.position); lampGlow.scale.set(1.6, 1.6, 1);
    g.add(lampBox, lampGlow);
    b.lamps = [lampGlow];
    b.pulse = 0;
    return g;
  }

  make_harvester(b) {
    const g = new THREE.Group();
    if (!this.garageMats) {
      // профнастил
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#8e98a2' : '#b4bec8'; x.fillRect(i * 8, 0, 8, 64); }
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(90,60,40,${Math.random() * 0.25})`; x.fillRect(Math.random() * 64, Math.random() * 64, 2, 3); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
      // ворота-жалюзи
      const d = document.createElement('canvas'); d.width = d.height = 64;
      const y = d.getContext('2d');
      y.fillStyle = '#5d666f'; y.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 10; i++) { y.fillStyle = 'rgba(0,0,0,0.35)'; y.fillRect(0, i * 6.4 + 5, 64, 1.5); }
      y.fillStyle = '#f0b020'; for (let i = 0; i < 8; i++) { y.save(); y.translate(i * 8, 58); y.rotate(-0.8); y.fillRect(0, 0, 4, 9); y.restore(); }
      const dt2 = new THREE.CanvasTexture(d); dt2.colorSpace = THREE.SRGBColorSpace;
      this.garageMats = {
        wall: new THREE.MeshLambertMaterial({ map: t }),
        door: new THREE.MeshLambertMaterial({ map: dt2 }),
        roof: new THREE.MeshLambertMaterial({ color: 0xe0661a }),
        dark: new THREE.MeshLambertMaterial({ color: 0x2a2f35 }),
        lamp: new THREE.MeshBasicMaterial({ color: 0xffe9a0 }),
      };
    }
    const m = this.garageMats;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.05, 1.0), m.wall);
    shed.position.y = 0.53;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 1.08), m.dark);
    base.position.y = 0.04;
    // скатная крыша
    const roofGeo = new THREE.BoxGeometry(1.16, 0.08, 1.16);
    const roof = new THREE.Mesh(roofGeo, m.roof);
    roof.position.y = 1.12; roof.rotation.z = 0.12;
    // ворота с четырёх сторон не нужны — одни, со стороны парковки (повёрнуты в update)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.78), m.door);
    door.position.set(-0.505, 0.43, 0); door.rotation.y = -Math.PI / 2;
    // жёлоб выгрузки (смотрит на конвейер)
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.5), this.harvMats.body);
    chute.position.set(0.6, 0.62, 0); chute.rotation.z = -0.35;
    const chuteIn = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.42), m.dark);
    chuteIn.position.set(0.6, 0.69, 0); chuteIn.rotation.z = -0.35;
    // вывеска и фонарь над воротами
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.2), new THREE.MeshBasicMaterial({ map: textTexture(MACHINE_NAME, 256, 64, '#e0661a', '#fff') }));
    sign.position.set(-0.506, 0.93, 0); sign.rotation.y = -Math.PI / 2;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), m.lamp);
    lamp.position.set(-0.55, 0.85, 0.3);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xffe0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(lamp.position); glow.scale.set(1.2, 1.2, 1);
    b.lamps = [glow];
    const warn = new THREE.Mesh(new THREE.OctahedronGeometry(0.18), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    warn.position.y = 1.65;
    b.warn = warn;
    g.add(base, shed, roof, door, chute, chuteIn, sign, lamp, glow, warn);
    return g;
  }


  make_cauldron(b) {
    const g = new THREE.Group();
    // профиль котла (внешняя стенка) — по нему же считается радиус расплава
    const prof = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 0.62;
      prof.push(new THREE.Vector2(0.08 + Math.sin(a) * 0.68, (1 - Math.cos(a)) * 0.62));
    }
    prof.push(new THREE.Vector2(0.68, 0.68));
    b.prof = prof;
    const iron = new THREE.MeshPhongMaterial({ color: 0x3a3a42, specular: 0x8a8a8a, shininess: 40, side: THREE.DoubleSide });
    const potY = 0.32;
    const pot = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), iron);
    pot.position.y = potY;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.05, 8, 28), iron);
    rim.rotation.x = Math.PI / 2; rim.position.y = potY + 0.68;
    g.add(pot, rim);
    for (const sx of [1, -1]) { // ручки
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12, Math.PI), iron);
      h.position.set(sx * 0.74, potY + 0.6, 0); h.rotation.set(0, Math.PI / 2, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      g.add(h);
    }
    for (let i = 0; i < 3; i++) { // ножки
      const a = i * Math.PI * 2 / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.4, 6), iron);
      leg.position.set(Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45);
      leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      g.add(leg);
    }
    // каменный очаг и дрова
    const stone = new THREE.MeshLambertMaterial({ color: 0x77736c, flatShading: true });
    const stoneGeo = new THREE.DodecahedronGeometry(0.13, 0);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const st = new THREE.Mesh(stoneGeo, stone);
      st.position.set(Math.cos(a) * 0.78, 0.06, Math.sin(a) * 0.78);
      st.rotation.set(i, i * 2, i * 3);
      st.scale.set(1.1, 0.7, 1);
      g.add(st);
    }
    const logMat = new THREE.MeshLambertMaterial({ color: 0x5a3a20 });
    for (let i = 0; i < 3; i++) {
      const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), logMat);
      lg.rotation.set(Math.PI / 2, 0, i * Math.PI / 3); lg.position.y = 0.07;
      g.add(lg);
    }
    // огонь: несколько языков + свечение
    b.flames = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xff7a18, transparent: true, opacity: 0.9 });
    const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.1 + Math.random() * 0.06, 0.35 + Math.random() * 0.2, 6), i % 2 ? flameMat2 : flameMat);
      const a = i / 5 * Math.PI * 2;
      f.position.set(Math.cos(a) * 0.18, 0.25, Math.sin(a) * 0.18);
      f.userData.ph = Math.random() * 6;
      b.flames.push(f); g.add(f);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.6, 1.0, 1); glow.position.y = 0.3;
    b.glow = glow; g.add(glow);
    // расплав: светящийся металл, уровень зависит от числа переплавленных игл
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
    liquid.rotation.x = -Math.PI / 2;
    b.liquid = liquid; b.potY = potY;
    g.add(liquid);
    const melt = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    melt.scale.set(1.2, 0.6, 1);
    b.meltGlow = melt; g.add(melt);
    // пузыри
    b.bubbles = [];
    const bubMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
    for (let i = 0; i < 4; i++) {
      const bb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), bubMat);
      bb.userData.t = Math.random();
      b.bubbles.push(bb); g.add(bb);
    }
    // табличка прогресса над котлом
    const lc = document.createElement('canvas');
    lc.width = 256; lc.height = 72;
    const labelTex = new THREE.CanvasTexture(lc);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
    label.scale.set(1.3, 0.37, 1);
    label.position.y = 1.65;
    b.label = label; b.labelCanvas = lc; b.labelTex = labelTex; b.labelKey = '';
    g.add(label);
    b.fill = 0;
    return g;
  }

  // радиус котла на высоте h (по профилю), для уровня расплава
  potRadiusAt(b, h) {
    const p = b.prof;
    for (let i = 1; i < p.length; i++) {
      if (p[i].y >= h) {
        const k = (h - p[i - 1].y) / Math.max(1e-6, p[i].y - p[i - 1].y);
        return p[i - 1].x + (p[i].x - p[i - 1].x) * k;
      }
    }
    return p[p.length - 1].x;
  }

  drawCauldronLabel(b, melted, total, ready) {
    const key = `${melted}/${total}/${ready}`;
    if (key === b.labelKey) return;
    b.labelKey = key;
    const g = b.labelCanvas.getContext('2d');
    const W = 256, H = 72;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(20,14,10,0.82)';
    g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 18); g.fill();
    g.strokeStyle = ready ? '#ff8a20' : '#ffb060'; g.lineWidth = 4; g.stroke();
    // полоса прогресса
    const k = total ? melted / total : 0;
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.roundRect(18, H - 22, W - 36, 9, 5); g.fill();
    const grd = g.createLinearGradient(18, 0, W - 18, 0);
    grd.addColorStop(0, '#ffcf40'); grd.addColorStop(1, '#ff5a10');
    g.fillStyle = grd; g.beginPath(); g.roundRect(18, H - 22, Math.max(9, (W - 36) * k), 9, 5); g.fill();
    g.fillStyle = '#fff1d0'; g.font = '900 30px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ready ? '🔥 ЗАЖИГАЛКА!' : `КОТЁЛ  ${melted} / ${total}`, W / 2, 26);
    b.labelTex.needsUpdate = true;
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
    if (!m.hayTex) {
      m.hayTex = strawTexture();
      m.heap = new THREE.MeshLambertMaterial({ map: m.hayTex, color: 0xf0d080, flatShading: true });
      m.tire = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
      m.rim = new THREE.MeshLambertMaterial({ color: 0xf0b020 });
      m.chassis = new THREE.MeshLambertMaterial({ color: 0x33383e });
      m.tint = new THREE.MeshLambertMaterial({ color: 0x2a4a62, transparent: true, opacity: 0.75 });
      m.light = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
      m.beacon = new THREE.MeshBasicMaterial({ color: 0xffa020 });
    }
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
    // рама и корпус (перед машины — по +x, там ротор)
    add(new THREE.BoxGeometry(1.35, 0.14, 0.62), m.chassis, -0.05, 0.36, 0);
    add(new THREE.BoxGeometry(0.55, 0.36, 0.7), m.body, 0.32, 0.6, 0);                 // капот
    add(new THREE.BoxGeometry(0.56, 0.04, 0.72), m.dark, 0.32, 0.79, 0);               // решётка сверху
    add(new THREE.BoxGeometry(0.62, 0.3, 0.86), m.body, -0.36, 0.58, 0);              // основание кабины/бункера
    // кабина: стойки + тонированные стёкла + крыша
    for (const [x, z] of [[0.08, 0.32], [0.08, -0.32], [-0.36, 0.32], [-0.36, -0.32]]) add(new THREE.BoxGeometry(0.05, 0.5, 0.05), m.dark, x, 0.98, z);
    add(new THREE.BoxGeometry(0.02, 0.44, 0.6), m.tint, 0.09, 0.98, 0);
    add(new THREE.BoxGeometry(0.42, 0.44, 0.02), m.tint, -0.14, 0.98, 0.32);
    add(new THREE.BoxGeometry(0.42, 0.44, 0.02), m.tint, -0.14, 0.98, -0.32);
    add(new THREE.BoxGeometry(0.56, 0.06, 0.74), m.body, -0.14, 1.25, 0);
    const beacon = add(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), m.beacon, -0.14, 1.32, 0);
    // бункер сзади: открытый ящик, внутри — куча сена
    const binMat = m.body;
    add(new THREE.BoxGeometry(0.5, 0.04, 0.8), m.dark, -0.5, 0.74, 0);
    add(new THREE.BoxGeometry(0.04, 0.34, 0.8), binMat, -0.75, 0.9, 0);
    add(new THREE.BoxGeometry(0.04, 0.34, 0.8), binMat, -0.39, 0.9, 0);
    add(new THREE.BoxGeometry(0.4, 0.34, 0.04), binMat, -0.57, 0.9, 0.39);
    add(new THREE.BoxGeometry(0.4, 0.34, 0.04), binMat, -0.57, 0.9, -0.39);
    const heap = new THREE.Group();
    const lump = this.lumpGeo || (this.lumpGeo = hayClumpGeometry(0.17, 30));
    for (const [x, y, z, k] of [[0, 0, 0, 1.25], [0.05, 0.06, 0.2, 0.9], [-0.05, 0.05, -0.2, 0.95], [0.06, 0.12, -0.02, 0.85], [-0.07, 0.1, 0.12, 0.8], [0.02, 0.0, -0.3, 0.7], [0, 0.02, 0.3, 0.7]]) {
      const l = new THREE.Mesh(lump, hayClumpMaterial());
      l.position.set(x, y, z); l.scale.set(k, k * 0.7, k);
      l.rotation.set(x * 9, z * 7, y * 5);
      heap.add(l);
    }
    // торчащие соломинки из кучи
    const strawGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.22, 3);
    const strawMat = new THREE.MeshLambertMaterial({ color: 0xf0d070 });
    for (let i = 0; i < 18; i++) {
      const st = new THREE.Mesh(strawGeo, strawMat);
      st.position.set((Math.random() - 0.5) * 0.3, 0.12 + Math.random() * 0.06, (Math.random() - 0.5) * 0.65);
      st.rotation.set((Math.random() - 0.5) * 2, Math.random() * 3, (Math.random() - 0.5) * 2);
      heap.add(st);
    }
    heap.position.set(-0.57, 0.78, 0);
    g.add(heap);
    // выхлопная труба
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), m.dark, 0.42, 0.98, 0.24);
    add(new THREE.CylinderGeometry(0.045, 0.035, 0.05, 8), m.dark, 0.42, 1.2, 0.24);
    // фары
    for (const z of [0.24, -0.24]) add(new THREE.BoxGeometry(0.03, 0.08, 0.12), m.light, 0.6, 0.62, z);
    const headGlow = [];
    for (const z of [0.24, -0.24]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xfff0c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.position.set(0.66, 0.62, z); sp.scale.set(0.7, 0.7, 1);
      g.add(sp); headGlow.push(sp);
    }
    // ротор-подборщик на рычагах
    const rotor = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.0, 12), m.dark); drum.rotation.x = Math.PI / 2;
    rotor.add(drum);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      for (let j = -2; j <= 2; j++) {
        const tine = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.025), m.steel);
        tine.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, j * 0.2 + (i % 2) * 0.1 - 0.05);
        tine.rotation.z = a - Math.PI / 2;
        rotor.add(tine);
      }
    }
    rotor.position.set(0.82, 0.3, 0);
    for (const z of [0.47, -0.47]) add(new THREE.BoxGeometry(0.4, 0.05, 0.04), m.body, 0.66, 0.38, z, 0, 0, 0.35);
    add(new THREE.BoxGeometry(0.1, 0.12, 1.06), m.body, 0.82, 0.47, 0); // кожух ротора
    // колёса: большие задние, малые передние; шина + обод + ступица
    const wheels = [];
    const wheel = (x, z, r, w) => {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16), m.tire); tire.rotation.x = Math.PI / 2;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.01, 12), m.rim); rim.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, 0.04, w + 0.03), m.dark);
      wg.add(tire, rim, hub);
      wg.position.set(x, r, z);
      g.add(wg); wheels.push(wg);
    };
    for (const z of [0.44, -0.44]) { wheel(-0.42, z, 0.3, 0.2); wheel(0.38, z, 0.2, 0.16); }
    g.add(rotor);
    g.add(makeBlob(1.9, 1.3)); // пятно тени под машиной
    const ps = this.parkSpot(dock);
    g.position.set(ps.x, 0, ps.z);
    this.scene.add(g);
    const smoke = [];
    if (!this.smokeTex) this.smokeTex = smokeTexture();
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false }));
      sp.visible = false; sp.userData.t = i / 4;
      g.add(sp); smoke.push(sp);
    }
    return { group: g, heap, rotor, wheels, smoke, headGlow, beacon, mode: 'idle', col: null, hay: 0, acc: 0, heading: 0, needle: null, smokeT: 0 };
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
              next.pulse = 1;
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
      for (const l of d.lamps || []) l.material.opacity = (this.night || 0) * 0.9;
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
        const ci = this.cauldronInfo || { melted: 0, total: 1, melting: false, ready: false };
        for (const f of b.flames) {
          const ph = f.userData.ph;
          f.scale.set(1 + Math.sin(time * 11 + ph) * 0.15, 0.8 + Math.abs(Math.sin(time * 9 + ph * 2)) * (ci.melting ? 0.9 : 0.45), 1);
        }
        b.glow.material.opacity = 0.7 + Math.sin(time * 15) * 0.15;
        // уровень расплава плавно растёт к доле переплавленных игл
        const want = ci.total ? Math.min(1, ci.melted / ci.total) : 0;
        b.fill += (want - b.fill) * Math.min(1, dt * 2);
        const show = b.fill > 0.01;
        b.liquid.visible = b.meltGlow.visible = show;
        const h = 0.3 + b.fill * 0.32; // даже немного расплава видно над краем, полный котёл — почти до краёв
        const r = this.potRadiusAt(b, h) - 0.02;
        b.liquid.position.y = b.potY + h;
        b.liquid.scale.set(r, r, 1);
        b.liquid.material.color.setHSL(0.06 + Math.sin(time * 2) * 0.01, 1, 0.45 + Math.sin(time * 3) * 0.04 + (ci.melting ? 0.08 : 0));
        b.meltGlow.position.y = b.potY + h + 0.15;
        b.meltGlow.material.opacity = 0.35 + b.fill * 0.4;
        for (const bb of b.bubbles) {
          bb.visible = show;
          bb.userData.t += dt * (ci.melting ? 1.6 : 0.6);
          if (bb.userData.t > 1) { bb.userData.t = 0; const a = Math.random() * 6.3, rr = Math.random() * r * 0.7; bb.userData.x = Math.cos(a) * rr; bb.userData.z = Math.sin(a) * rr; }
          const k = bb.userData.t;
          bb.position.set(bb.userData.x || 0, b.potY + h + 0.01, bb.userData.z || 0);
          bb.scale.setScalar(Math.sin(k * Math.PI) * 1.2 + 0.01);
        }
        this.drawCauldronLabel(b, ci.melted, ci.total, ci.ready);
      } else if (b.type === 'seller') {
        for (const l of b.lamps) l.material.opacity = (this.night || 0) * 0.9;
        b.coin.rotation.y += dt * 1.6;
        b.pulse = Math.max(0, b.pulse - dt * 3);
        b.coin.scale.setScalar(1 + Math.sin(b.pulse * Math.PI) * 0.35);
        b.coin.position.y = 0.18 + 1.35 + 1.45 + Math.sin(time * 2) * 0.05;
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
          // в пучке игла? — машина подцепляет её и глохнет
          const nd = this.needleIn && this.needleIn(c.cells[0]);
          if (nd) {
            c.claimed = false; v.col = null; v.mode = 'stalled'; v.needle = nd; v.smokeT = 0;
            this.onNeedleCaught && this.onNeedleCaught(d, nd);
            break;
          }
          const got = st.take(c.cells[0], Math.min(Math.floor(v.acc), Math.ceil(cap - v.hay)));
          if (!got) break;
          v.acc -= got;
          v.hay += got;
        }
        if (v.mode === 'eat' && v.hay >= cap) { c.claimed = false; v.col = null; v.mode = 'return'; }
        break;
      }
      case 'stalled': {
        // заглох: дымит, пока игрок не заберёт иглу
        if (!v.needle || v.needle.state !== 'caught') { v.needle = null; v.mode = 'idle'; break; }
        v.smokeT += dt;
        v.group.position.y = Math.abs(Math.sin(v.smokeT * 20)) * 0.01;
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
    // куча сена в бункере растёт по мере наполнения
    const fill = Math.min(1, v.hay / cap);
    v.heap.visible = fill > 0.02;
    v.heap.scale.set(0.6 + 0.4 * fill, 0.25 + 1.1 * fill, 0.6 + 0.4 * fill);
    v.heap.position.y = 0.74 + 0.05 * fill;
    // ночью — фары и проблесковый маячок
    const night = this.night || 0;
    for (const hg of v.headGlow) hg.material.opacity = night * 0.95;
    const blink = v.mode === 'stalled' ? 1 : (Math.sin(performance.now() / 160) > 0 ? 1 : 0.25);
    v.beacon.material.color.setHSL(0.09, 1, 0.35 + 0.3 * blink * (v.mode === 'idle' && v.hay === 0 ? 0.3 : 1));
    const stalled = v.mode === 'stalled';
    const working = v.mode === 'eat' || v.mode === 'toStack' || v.mode === 'return';
    for (const sp of v.smoke) {
      sp.visible = stalled || working;
      if (!sp.visible) continue;
      sp.userData.t = (sp.userData.t + dt * (stalled ? 0.6 : 1.1)) % 1;
      const k = sp.userData.t;
      sp.position.set(0.42 + Math.sin(k * 5) * 0.08 - k * 0.3, 1.25 + k * (stalled ? 1.4 : 0.8), 0.24);
      sp.scale.setScalar((stalled ? 0.3 : 0.15) + k * (stalled ? 0.8 : 0.4));
      sp.material.opacity = (1 - k) * (stalled ? 0.7 : 0.3);
    }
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
        if (dd < bd) { bd = dd; best = d; this._hitVehicle = d; }
      }
    }
    const veh = best && this._hitVehicle === best && best.vehicle && Math.abs(bd - best.vehicle.group.position.distanceTo(ray.origin)) < 1.5;
    this._hitVehicle = null;
    return best ? { b: best, t: bd, v: !!veh } : null;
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
