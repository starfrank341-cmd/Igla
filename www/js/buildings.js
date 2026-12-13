// Постройки на сетке 1×1 м: конвейеры, скупки, гаражи сеноедов, котёл, сканер.
import { Decor, HEIGHTS } from './decor.js';
import { Farm, frameGeometry as bedFrameGeometry, soilGeometry as bedSoilGeometry } from './farm.js';
import { Blueprint } from './blueprint.js';
import { makeCoop, makeBarn, animateLivestock, tickProduction, LIVESTOCK } from './livestock.js';
import { RECIPES, makeMill, makeBakery, makeDairy, tickProcessing, animateProcessing, acceptInput, brickTexture, plasterTexture,
  crateGeometry, fillGeometry, sackGeometry, canGeometry, GOOD_SHAPE, FILL_COLOR, SACK_COLOR } from './processing.js';
import { bakeStatic, refsOf } from './bake.js';
import * as THREE from '../vendor/three.module.min.js';
import { BUILDINGS, DIRS, STACK, BUNDLE, MACHINE_NAME } from './config.js';
import { textTexture } from './world.js';
import { strawTexture, hayClumpGeometry, hayClumpMaterial } from './haystack.js';
import { makeBlob } from './environment.js';
import { ConveyorMeshes, classify, itemPose, pathLength, conveyorPieceParts } from './conveyor.js';
const SELLER_W = 1.86, SELLER_H = 1.35;

const MAX_CONV = 1500;
const MAX_ITEMS = 1200;
const MAX_GOODS = 400;
const _gc = new THREE.Color();
// постройки, отдающие продукцию на ленту, которая начинается у их стены
const PRODUCERS = new Set(['coop', 'barn', 'mill', 'bakery', 'dairy']);
const PRODUCT_BUNDLE = { egg: 6, milk: 2 };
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
function plankTexture(hue = 4, sat = 55, light = 30) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const w = S / 8;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `hsl(${hue + Math.random() * 6}, ${sat + Math.random() * 15}%, ${light + Math.random() * 8}%)`;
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
    this.decor = new Decor(scene);
    this.grid = new Map();
    this.list = [];
    this.conveyors = [];
    this.docks = [];
    this.speed = 1.2;
    this.harv = { speed: 1, rate: 6, cap: 60 };
    this.onSell = null;       // (hay, building)
    this.onDockWarn = null;

    // конвейеры — instanced
    this.beltTex = beltTexture();
    this.conv = new ConveyorMeshes(scene, this.beltTex, MAX_CONV);
    this.farm = new Farm(scene);   // грядки и растения (рисуются пачками)

    this.items = new THREE.InstancedMesh(baleGeometry(), new THREE.MeshLambertMaterial({ map: baleTexture(), side: THREE.DoubleSide }), MAX_ITEMS);
    this.items.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.items.count = 0;
    this.items.frustumCulled = false;
    this.items.castShadow = true;
    scene.add(this.items);
    // товары на лентах: ящики (+ «горка» содержимого с цветом по виду), мешки, бидоны
    const gm = (geo, mat, color) => {
      const m = new THREE.InstancedMesh(geo, mat, MAX_GOODS);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false;
      if (color) m.setColorAt(0, new THREE.Color(1, 1, 1));
      scene.add(m); return m;
    };
    const gvc = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.goodsMesh = { crate: gm(crateGeometry(), gvc), fill: gm(fillGeometry(), gvc, true), sack: gm(sackGeometry(0xffffff), gvc, true), can: gm(canGeometry(), gvc) };

    // «чертёж» для строительства: голограмма модели + сетка клеток (blueprint.js)
    this.bp = new Blueprint(scene, type => this.ghostSource(type));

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
    const boxH = HEIGHTS[type] || { conveyor: 0.6, bed: 0.45, mill: 3.3, bakery: 2.0, dairy: 1.9 }[type] || 2.2;
    b.box = new THREE.Box3(new THREE.Vector3(x - 0.5, 0, z - 0.5), new THREE.Vector3(x + s - 0.5, boxH, z + s - 0.5));
    if (type === 'conveyor') {
      b.items = [];
      b.pending = extra.p || 0;
      b.gold = extra.gold || 0;
      b.pendingGoods = (extra.g || []).map(([k, n]) => ({ k, n }));
      this.conveyors.push(b);
      this.rebuildConveyors();
    } else if (type === 'bed') {
      this.farm.add(b, extra.k);
    } else if (HEIGHTS[type]) {
      if (type === 'splitter') b.branch = extra.branch || 0;
    } else {
      if (LIVESTOCK[type]) { b.feed = extra.f || 0; b.prod = extra.q || 0; b.ts = extra.ts || Date.now(); b.acc = extra.a || 0; }
      if (RECIPES[type]) { b.inp = { ...(extra.i || {}) }; b.out = extra.q || 0; b.ts = extra.ts || Date.now(); b.acc = extra.a || 0; }
      b.group = this['make_' + type](b);
      bakeStatic(b.group, refsOf(b, b.group)); // неподвижные детали — одним вызовом отрисовки на материал
      b.group.position.set(cx, 0, cz);
      b.group.rotation.y = -dir * Math.PI / 2;
      // мягкое пятно тени под постройкой
      const blobSize = { seller: 2.9, harvester: 1.7, cauldron: 2.0, scanner: 1.3, coop: 2.6, barn: 3.9, mill: 2.4, bakery: 2.7, dairy: 2.7 }[type] || 1.4;
      b.group.add(makeBlob(blobSize));
      this.scene.add(b.group);
      if (type === 'harvester') {
        b.store = extra.s || 0;
        b.gold = extra.gold || 0;
        b.vehicle = this.makeVehicle(b);
        bakeStatic(b.vehicle.group, refsOf(b.vehicle, b.vehicle.group));
        this.docks.push(b);
      }
    }
    this.list.push(b);
    if (HEIGHTS[type]) this.decor.rebuild(type, this.list);
    if (type !== 'conveyor' && type !== 'bed' && (!HEIGHTS[type] || type === 'splitter')) this.rebuildConveyors();
    this.onChange && this.onChange();
    return b;
  }

  remove(b) {
    this.removeQuiet(b);
    this.onChange && this.onChange();
  }

  removeQuiet(b) {
    for (const [tx, tz] of this.footprint(b.type, b.x, b.z)) this.grid.delete(key(tx, tz));
    this.list.splice(this.list.indexOf(b), 1);
    if (b.type === 'conveyor') {
      this.conveyors.splice(this.conveyors.indexOf(b), 1);
      this.rebuildConveyors();
    } else if (b.type === 'bed') {
      this.farm.remove(b);
    } else if (HEIGHTS[b.type]) {
      this.decor.rebuild(b.type, this.list);
      if (b.type === 'splitter') this.rebuildConveyors();
    } else {
      this.scene.remove(b.group);
      if (b.vehicle) {
        this.scene.remove(b.vehicle.group);
        if (b.vehicle.col) b.vehicle.col.claimed = false;
        this.docks.splice(this.docks.indexOf(b), 1);
      }
      this.rebuildConveyors();
    }
  }

  clearAll() { for (const b of this.list.slice()) this.remove(b); }

  // форма каждой ленты по соседям (прямая/поворот, стенки, проёмы) + окна в скупках
  rebuildConveyors() {
    classify(this.conveyors, (x, z) => this.at(x, z), (n, c) => !!n && ((n.type === 'harvester' && this.connected(n) === c) ||
      (PRODUCERS.has(n.type) && this.at(c.x - DIRS[c.dir][0], c.z - DIRS[c.dir][1]) === n)));
    this.conv.rebuild(this.conveyors);
    this.updateSellerPorts();
  }

  // чертёж постройки; w, d — размер участка в клетках (для грядок можно выделить прямоугольник)
  setGhost(type, x, z, dir, valid, w = 0, d = 0) {
    if (!type) { this.bp.hide(); return; }
    const def = BUILDINGS[type];
    this.bp.set(type, x, z, dir, valid, def.size, w, d, (tx, tz) => this.cellFree(tx, tz), 'build', !!def.rotate);
  }
  // снос: постройка под прицелом подсвечивается красным чертежом
  setDemolishGhost(b) {
    if (!b) { this.bp.hide(); return; }
    this.bp.set(b.type, b.x, b.z, b.type === 'conveyor' || b.type === 'harvester' ? b.dir : b.dir, false, b.size, 0, 0, () => false, 'demolish');
  }
  cellFree(tx, tz) {
    if (this.grid.has(key(tx, tz))) return false;
    const d = Math.hypot(tx, tz);
    return d >= STACK.radius + 1.2 && d <= 66;
  }
  // исходная модель для чертежа: та же, что строится (без «содержимого» — сена, животных, табличек, огня)
  ghostSource(type) {
    const dummy = new THREE.MeshBasicMaterial();
    if (HEIGHTS[type]) return new THREE.Mesh(this.decor.batch(type).geometry.clone(), dummy);
    if (type === 'conveyor') {
      const g = new THREE.Group();
      for (const part of conveyorPieceParts()) { const m = new THREE.Mesh(part.geo, dummy); if (part.m) m.applyMatrix4(part.m); g.add(m); }
      return g;
    }
    if (type === 'bed') { const g = new THREE.Group(); g.add(new THREE.Mesh(bedFrameGeometry(), dummy), new THREE.Mesh(bedSoilGeometry(), dummy)); return g; }
    const def = BUILDINGS[type];
    if (!def || !this['make_' + type]) return null;
    const b = { type, x: 0, z: 0, dir: 0, size: def.size, items: null, pending: 0, store: 0, feed: 0, prod: 0, ts: Date.now(), acc: 0, cx: 0, cz: 0 };
    const g = this['make_' + type](b);
    for (const k of ['hay', 'hay2', 'eggs', 'cans', 'hens', 'warn', 'liquid', 'meltGlow', 'bubbles', 'drone', 'flames', 'glow', 'label', 'sign', 'lamps', 'smoke', 'stockOut', 'stockIn', 'puffs']) {
      const v = b[k]; if (!v) continue;
      const list = Array.isArray(v) ? v : v.isObject3D ? [v] : Object.values(v).flat();
      list.forEach(o => { if (o && o.isObject3D) o.visible = false; });
    }
    if (b.cow) for (const m of Object.values(b.cow)) m.visible = false;
    g.traverse(o => { if (o.isSprite || o.isPoints) o.visible = false; });
    return g;
  }


  // ---------- модели ----------
  // Скупка: постоянная часть (цоколь, крыша, вывески, монета) + стены, которые пересобираются,
  // когда подключают/отключают конвейеры: в стене появляется приёмное окно ровно напротив ленты.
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
        tunnel: new THREE.MeshLambertMaterial({ color: 0x24160c, side: THREE.BackSide }),
        frame: new THREE.MeshLambertMaterial({ color: 0xd99a1e }),
        flap: new THREE.MeshLambertMaterial({ color: 0x2c2f33 }),
        coin: new THREE.MeshPhongMaterial({ color: 0xffc928, emissive: 0x6a4a00, shininess: 80, specular: 0xffffff }),
        stone: new THREE.MeshLambertMaterial({ color: 0x8a8a84, flatShading: true }),
        iron: new THREE.MeshLambertMaterial({ color: 0x2a2a2e }),
      };
    }
    const m = this.sellerMats;
    const W = SELLER_W, H = SELLER_H, Y0 = 0.18;
    const base = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, Y0, W + 0.12), m.stone);
    base.position.y = Y0 / 2;
    g.add(base);
    // угловые стойки (поверх стыков стен) и пояс под крышей
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, H + 0.02, 0.1), m.trim);
      post.position.set(x * W / 2, Y0 + H / 2, z * W / 2);
      g.add(post);
    }
    const belt = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.07, W + 0.06), m.trim);
    belt.position.y = Y0 + H;
    g.add(belt);
    // двускатная крыша (конёк вдоль Z); фронтоны — доски
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2 - 0.2, 0); shape.lineTo(0, 0.95); shape.lineTo(W / 2 + 0.2, 0); shape.lineTo(-W / 2 - 0.2, 0);
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: W + 0.3, bevelEnabled: false });
    roofGeo.translate(0, 0, -(W + 0.3) / 2);
    const roof = new THREE.Mesh(roofGeo, [m.wall, m.roof]);
    roof.position.y = Y0 + H;
    g.add(roof);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, W + 0.4), m.trim);
    ridge.position.y = Y0 + H + 0.97;
    g.add(ridge);
    // вывески — на треугольных фронтонах (не налезают на скаты)
    for (const sz of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), m.sign);
      sign.position.set(0, Y0 + H + 0.3, sz * ((W + 0.3) / 2 + 0.006));
      sign.rotation.y = sz < 0 ? Math.PI : 0;
      g.add(sign);
    }
    // монета на стойке, вырастающей из конька
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 8), m.iron);
    pole.position.y = Y0 + H + 1.02 + 0.16;
    g.add(pole);
    const coinHolder = new THREE.Group();
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 28), m.coin);
    coin.rotation.x = Math.PI / 2;
    coinHolder.add(coin);
    const dollarMat = new THREE.MeshBasicMaterial({ map: textTexture('$', 64, 64, 'rgba(0,0,0,0)', '#8a5a00'), transparent: true, side: THREE.DoubleSide });
    for (const sz of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), dollarMat); d.position.z = sz * 0.032; if (sz < 0) d.rotation.y = Math.PI; coinHolder.add(d); }
    coinHolder.position.y = Y0 + H + 1.02 + 0.32 + 0.28;
    g.add(coinHolder);
    b.coin = coinHolder;
    b.coinBaseY = coinHolder.position.y;
    // стены, дверь, приёмные окна, фонарь — в отдельной группе
    b.dyn = new THREE.Group();
    g.add(b.dyn);
    b.flaps = [];
    b.lamps = [];
    b.pulse = 0;
    b.portsKey = null;
    this.buildSellerWalls(b, []);
    return g;
  }

  // ports: [{ side: 0..3 (внешняя нормаль = DIRS[side]), off: смещение вдоль стены }]
  buildSellerWalls(b, ports) {
    const key = ports.map(p => p.side + ':' + p.off).sort().join('|');
    if (key === b.portsKey) return;
    b.portsKey = key;
    const m = this.sellerMats;
    const W = SELLER_W, H = SELLER_H, Y0 = 0.18, T = 0.07;
    const PW = 0.66, PY0 = 0.28, PY1 = 0.82;                 // проём: ширина, низ, верх
    for (const o of b.dyn.children.slice()) { b.dyn.remove(o); if (o.geometry && o.userData.own) o.geometry.dispose(); }
    b.flaps.length = 0; b.lamps.length = 0;
    // дверь — на стороне без окон (предпочтительно лицом к стогу, т.е. к центру поля)
    const towardStack = Math.abs(b.cx) > Math.abs(b.cz) ? (b.cx > 0 ? 2 : 0) : (b.cz > 0 ? 3 : 1);
    const order = [towardStack, (towardStack + 1) % 4, (towardStack + 3) % 4, (towardStack + 2) % 4];
    let doorSide = order.find(s => !ports.some(p => p.side === s));
    let doorOff = 0;
    if (doorSide === undefined) { doorSide = order[0]; doorOff = ports.some(p => p.side === doorSide && p.off < 0) ? 0.5 : -0.5; }
    else if (ports.some(p => p.side === doorSide)) doorOff = 0;
    const pieces = [];
    for (let s = 0; s < 4; s++) {
      const [nx, nz] = DIRS[s];
      const tx = -nz, tz = nx; // касательная вдоль стены
      const holes = ports.filter(p => p.side === s).map(p => p.off).sort((a, c) => a - c);
      // интервалы вдоль стены: сплошные и с проёмами
      const box = (u0, u1, y0, y1) => {
        if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return;
        const geo = new THREE.BoxGeometry(u1 - u0, y1 - y0, T);
        const uc = (u0 + u1) / 2, yc = (y0 + y1) / 2, d = W / 2 - T / 2;
        geo.rotateY(Math.atan2(-tz, tx));
        geo.translate(nx * d + tx * uc, yc, nz * d + tz * uc);
        pieces.push(geo);
      };
      let u = -W / 2;
      for (const h of holes) {
        box(u, h - PW / 2, Y0, Y0 + H);                 // сплошной кусок до проёма
        box(h - PW / 2, h + PW / 2, Y0, PY0);           // под проёмом
        box(h - PW / 2, h + PW / 2, PY1, Y0 + H);       // над проёмом
        u = h + PW / 2;
        this.addSellerPort(b, nx, nz, tx, tz, h, PW, PY0, PY1);
      }
      box(u, W / 2, Y0, Y0 + H);
    }
    // стены одним мешем; UV — по положению вершин, доски идут непрерывно через все куски
    const merged = mergeColored(pieces.map(geo => ({ geo, color: 0xffffff })));
    const P = merged.attributes.position, N = merged.attributes.normal, U = merged.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const ax = Math.abs(N.getX(i)), az = Math.abs(N.getZ(i));
      const along = ax > az ? P.getZ(i) : P.getX(i);
      U.setXY(i, (along + W / 2) / W, (P.getY(i) - Y0) / H);
    }
    const walls = new THREE.Mesh(merged, m.wall);
    walls.userData.own = true;
    b.dyn.add(walls);
    // дверь
    const [dnx, dnz] = DIRS[doorSide];
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.0), m.door);
    door.position.set(dnx * (W / 2 + 0.004) + -dnz * doorOff, Y0 + 0.5, dnz * (W / 2 + 0.004) + dnx * doorOff);
    door.rotation.y = Math.atan2(dnx, dnz);
    door.position.addScaledVector(new THREE.Vector3(dnx, 0, dnz), 0.012);
    b.dyn.add(door);
    // наличник: три планки вокруг двери
    const tdx = -dnz, tdz = dnx;
    for (const [w, h, u, y] of [[0.74, 0.06, 0, Y0 + 1.03], [0.06, 1.03, -0.34, Y0 + 0.515], [0.06, 1.03, 0.34, Y0 + 0.515]]) {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), m.trim);
      pl.position.set(dnx * (W / 2 + 0.01) + tdx * (doorOff + u), y, dnz * (W / 2 + 0.01) + tdz * (doorOff + u));
      pl.rotation.y = door.rotation.y;
      b.dyn.add(pl);
    }
    // фонарь на кронштейне сбоку от двери
    const side = doorOff <= 0 ? 1 : -1;
    const lx = dnx * (W / 2) + -dnz * (doorOff + side * 0.48), lz = dnz * (W / 2) + dnx * (doorOff + side * 0.48);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.16), m.iron);
    arm.position.set(lx + dnx * 0.08, Y0 + 1.2, lz + dnz * 0.08); arm.rotation.y = Math.atan2(dnx, dnz);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
    lamp.position.set(lx + dnx * 0.16, Y0 + 1.13, lz + dnz * 0.16);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.06, 8), m.iron); cap.position.copy(lamp.position); cap.position.y += 0.09;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xffd890, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(lamp.position); glow.scale.set(1.5, 1.5, 1);
    b.dyn.add(arm, lamp, cap, glow);
    b.lamps.push(glow);
    bakeStatic(b.dyn, b.flaps);
  }

  // приёмное окно: рамка, тёмный «тоннель» внутрь и резиновые шторки
  addSellerPort(b, nx, nz, tx, tz, off, PW, PY0, PY1) {
    const m = this.sellerMats, W = SELLER_W;
    const yaw = Math.atan2(nx, nz);
    const cx = nx * (W / 2) + tx * off, cz = nz * (W / 2) + tz * off, cy = (PY0 + PY1) / 2, ph = PY1 - PY0;
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(PW, ph, 0.5), m.tunnel);
    tunnel.position.set(cx - nx * 0.24, cy, cz - nz * 0.24); tunnel.rotation.y = yaw;
    b.dyn.add(tunnel);
    const fr = (w, h, x, y) => { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), m.frame); f.position.set(cx + nx * 0.012 + tx * x, y, cz + nz * 0.012 + tz * x); f.rotation.y = yaw; b.dyn.add(f); };
    fr(PW + 0.1, 0.05, 0, PY1 + 0.025); fr(PW + 0.1, 0.04, 0, PY0 - 0.02); fr(0.05, ph + 0.09, -PW / 2 - 0.025, cy); fr(0.05, ph + 0.09, PW / 2 + 0.025, cy);
    // шторки висят от верха проёма
    const n = 4, fw = PW / n - 0.012;
    for (let i = 0; i < n; i++) {
      const piv = new THREE.Group();
      piv.position.set(cx - nx * 0.02 + tx * (-PW / 2 + (i + 0.5) * PW / n), PY1 - 0.01, cz - nz * 0.02 + tz * (-PW / 2 + (i + 0.5) * PW / n));
      piv.rotation.y = yaw;
      const fl = new THREE.Mesh(new THREE.BoxGeometry(fw, ph * 0.92, 0.012), m.flap);
      fl.position.y = -ph * 0.46;
      piv.add(fl);
      b.dyn.add(piv);
      b.flaps.push(piv);
    }
  }

  // пересчитать окна всех скупок по подключённым конвейерам
  updateSellerPorts() {
    for (const s of this.list) {
      if (s.type !== 'seller') continue;
      const ports = [];
      for (const c of this.conveyors) {
        const [dx, dz] = DIRS[c.dir];
        if (this.at(c.x + dx, c.z + dz) !== s) continue;
        // сторона скупки, обращённая к ленте: нормаль = −направление ленты
        const side = (c.dir + 2) % 4;
        const [nx, nz] = DIRS[side];
        const off = nx !== 0 ? c.z - s.cz : c.x - s.cx; // вдоль касательной (−nz, nx)
        const t = nx !== 0 ? nx : -nz;                 // знак касательной
        ports.push({ side, off: off * t });
      }
      this.buildSellerWalls(s, ports);
    }
  }
  // материалы для курятника и коровника
  lsMats() {
    if (!this._lsMats) {
      const roof = (() => { const t = shingleTexture(); t.repeat.set(1, 1); return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); })();
      this._lsMats = {
        coopWall: new THREE.MeshLambertMaterial({ map: plankTexture(38, 22, 72) }),   // побелённые доски
        barnWall: new THREE.MeshLambertMaterial({ map: plankTexture(24, 38, 34), side: THREE.DoubleSide }),  // натуральное дерево
        roof,
        vcol: new THREE.MeshLambertMaterial({ vertexColors: true }),
        egg: new THREE.MeshLambertMaterial({ color: 0xf3e6cc }),
      };
    }
    return this._lsMats;
  }
  // материалы для мельницы, пекарни и сыроварни
  procMats() {
    if (!this._procMats) {
      const ls = this.lsMats();
      const brick = brickTexture(); brick.repeat.set(2, 1.6);
      const plaster = plasterTexture(); plaster.repeat.set(2, 2);
      const slateTex = shingleTexture(); slateTex.repeat.set(1, 1);
      const eggGeo = new THREE.SphereGeometry(0.032, 10, 8); eggGeo.scale(0.8, 1, 0.8);
      this._procMats = {
        vcol: ls.vcol, roof: ls.roof, egg: ls.egg, eggGeo,
        millWall: new THREE.MeshLambertMaterial({ map: plankTexture(40, 18, 80) }),
        brick: new THREE.MeshLambertMaterial({ map: brick }),
        plaster: new THREE.MeshLambertMaterial({ map: plaster }),
        slate: new THREE.MeshLambertMaterial({ map: slateTex, color: 0x8ea2b4, side: THREE.DoubleSide }),   // сланец — серо-голубой
        smokeMap: this.smokeMap || (this.smokeMap = smokeTexture()),
      };
    }
    return this._procMats;
  }
  make_mill(b) { return makeMill(b, this.procMats()); }
  make_bakery(b) { return makeBakery(b, this.procMats()); }
  make_dairy(b) { return makeDairy(b, this.procMats()); }

  // лента, которая начинается у стены постройки (туда уезжает продукция)
  outConveyor(b) {
    for (const [tx, tz] of this.footprint(b.type, b.x, b.z)) for (const [dx, dz] of DIRS) {
      const c = this.at(tx + dx, tz + dz);
      if (!c || c.type !== 'conveyor') continue;
      if (this.at(c.x - DIRS[c.dir][0], c.z - DIRS[c.dir][1]) === b) return c;
    }
    return null;
  }
  // товар с ленты в постройку переработки; возвращает, сколько принято
  feedProcessing(b, k, n) { return acceptInput(b, k, n); }

  make_coop(b) { return makeCoop(b, this.lsMats()); }
  make_barn(b) { return makeBarn(b, this.lsMats()); }

  // корм с конвейера в кормушку; false — кормушка полна (тюк ждёт на ленте)
  feedAnimals(b, hay) {
    const L = LIVESTOCK[b.type];
    if (b.feed + hay > L.feedCap) return false;
    if (this.animalCount) tickProduction(b, this.animalCount(b));
    b.feed += hay;
    return true;
  }

  make_harvester(b) {
    const g = new THREE.Group();
    if (!this.garageMats) {
      // профнастил
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      for (let i = 0; i < 8; i++) { const grd = x.createLinearGradient(i * 8, 0, i * 8 + 8, 0); grd.addColorStop(0, '#9aa4ae'); grd.addColorStop(0.5, '#c4ccd4'); grd.addColorStop(1, '#8a949e'); x.fillStyle = grd; x.fillRect(i * 8, 0, 8, 64); }
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(110,70,40,${Math.random() * 0.22})`; x.fillRect(Math.random() * 64, 40 + Math.random() * 24, 2, 3); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
      // ворота-жалюзи с жёлто-чёрной полосой
      const d = document.createElement('canvas'); d.width = d.height = 64;
      const y = d.getContext('2d');
      y.fillStyle = '#5d666f'; y.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 10; i++) { y.fillStyle = 'rgba(0,0,0,0.35)'; y.fillRect(0, i * 6 + 4, 64, 1.5); y.fillStyle = 'rgba(255,255,255,0.12)'; y.fillRect(0, i * 6 + 5.5, 64, 1); }
      for (let i = -1; i < 9; i++) { y.fillStyle = i % 2 ? '#1a1a1a' : '#f0b020'; y.beginPath(); y.moveTo(i * 8, 64); y.lineTo(i * 8 + 8, 64); y.lineTo(i * 8 + 14, 56); y.lineTo(i * 8 + 6, 56); y.fill(); }
      const dt2 = new THREE.CanvasTexture(d); dt2.colorSpace = THREE.SRGBColorSpace;
      this.garageMats = {
        wall: new THREE.MeshLambertMaterial({ map: t }),
        door: new THREE.MeshLambertMaterial({ map: dt2 }),
        roof: new THREE.MeshLambertMaterial({ color: 0xe0661a, flatShading: true }),
        dark: new THREE.MeshLambertMaterial({ color: 0x2a2f35 }),
        trim: new THREE.MeshLambertMaterial({ color: 0x4a525a }),
        lamp: new THREE.MeshBasicMaterial({ color: 0xffe9a0 }),
        chute: new THREE.MeshLambertMaterial({ color: 0xf07a1a, side: THREE.DoubleSide }),
      };
    }
    const m = this.garageMats;
    const H = 1.0;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 1.04), m.dark); base.position.y = 0.03;
    const shed = new THREE.Mesh(new THREE.BoxGeometry(0.96, H, 0.96), m.wall); shed.position.y = 0.06 + H / 2;
    // односкатная крыша — призма, ровно лежит на стенах (выше со стороны ворот)
    const rs = new THREE.Shape();
    rs.moveTo(-0.56, 0); rs.lineTo(0.56, 0); rs.lineTo(0.56, 0.06); rs.lineTo(-0.56, 0.2); rs.lineTo(-0.56, 0);
    const roofG = new THREE.ExtrudeGeometry(rs, { depth: 1.1, bevelEnabled: false }); roofG.translate(0, 0, -0.55);
    const roof = new THREE.Mesh(roofG, m.roof); roof.position.y = 0.06 + H;
    // уголки по рёбрам стен
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, H, 0.05), m.trim); p.position.set(cx * 0.48, 0.06 + H / 2, cz * 0.48); g.add(p); }
    // ворота в раме со стороны парковки (−X)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.74), m.door); door.position.set(-0.482, 0.06 + 0.37, 0); door.rotation.y = -Math.PI / 2;
    const dTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), m.trim); dTop.position.set(-0.49, 0.06 + 0.77, 0);
    for (const z of [-0.38, 0.38]) { const dp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.77, 0.05), m.trim); dp.position.set(-0.49, 0.06 + 0.385, z); g.add(dp); }
    // жёлоб выгрузки к ленте (+X): лоток с бортами, выходит из проёма в стене и кончается над лентой
    const chute = new THREE.Group();
    const L = 0.5, slope = -0.42;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(L, 0.025, 0.36), m.chute); floor.position.set(L / 2, 0, 0);
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(L, 0.1, 0.02), m.chute); s1.position.set(L / 2, 0.05, 0.18);
    const s2 = s1.clone(); s2.position.z = -0.18;
    chute.add(floor, s1, s2);
    chute.position.set(0.47, 0.72, 0); chute.rotation.z = slope;
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.22), new THREE.MeshBasicMaterial({ color: 0x14100c }));
    opening.position.set(0.482, 0.82, 0); opening.rotation.y = Math.PI / 2;
    const openFrame = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.46), m.trim); openFrame.position.set(0.485, 0.82, 0);
    // вывеска и фонарь над воротами
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.17), new THREE.MeshBasicMaterial({ map: textTexture(MACHINE_NAME, 256, 64, '#e0661a', '#fff') }));
    sign.position.set(-0.483, 0.06 + 0.9, 0); sign.rotation.y = -Math.PI / 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.02), m.trim); arm.position.set(-0.54, 0.06 + 0.86, 0.42);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.09, 8), m.lamp); lamp.position.set(-0.6, 0.06 + 0.82, 0.42);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xffe0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(lamp.position); glow.scale.set(1.1, 1.1, 1);
    b.lamps = [glow];
    const warn = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    warn.position.y = 1.7;
    b.warn = warn;
    g.add(base, shed, roof, door, dTop, chute, opening, openFrame, sign, arm, lamp, glow, warn);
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
    const metal = new THREE.MeshPhongMaterial({ color: 0xd8dde3, shininess: 50, specular: 0x888888 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a4048 });
    // тренога
    const rod = (A, B, r, mat) => { const d = new THREE.Vector3().subVectors(B, A); const mm = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat); mm.position.addVectors(A, B).multiplyScalar(0.5); mm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return mm; };
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3, c = Math.cos(a), sn = Math.sin(a);
      g.add(rod(new THREE.Vector3(c * 0.05, 0.92, sn * 0.05), new THREE.Vector3(c * 0.45, 0.02, sn * 0.45), 0.03, dark));
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), dark); foot.position.set(c * 0.45, 0.01, sn * 0.45);
      g.add(foot);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 12), dark); hub.position.y = 0.93;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 12), metal); mast.position.y = 1.7;
    // блок управления на мачте
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.12), dark); box.position.set(0, 1.25, 0.1);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.1), new THREE.MeshBasicMaterial({ color: 0x5cff8a })); screen.position.set(0, 1.29, 0.161);
    g.add(hub, mast, box, screen);
    // поворотная голова: вилка, параболическая тарелка, облучатель на трёх штангах
    const head = new THREE.Group(); head.position.y = 2.48;
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), dark); head.add(yoke);
    const tilt = new THREE.Group(); tilt.position.y = 0.12; tilt.rotation.x = -0.5; head.add(tilt);
    const prof = []; for (let i = 0; i <= 10; i++) { const r = 0.04 + (i / 10) * 0.5; prof.push(new THREE.Vector2(r, (r * r) * 0.55)); }
    const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshPhongMaterial({ color: 0xf2f4f6, shininess: 40, side: THREE.DoubleSide }));
    dish.rotation.x = Math.PI / 2; // чаша смотрит вперёд (+Z)
    tilt.add(dish);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.015, 6, 32), dark); rim.position.z = 0.16; tilt.add(rim);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + Math.PI / 2;
      tilt.add(rod(new THREE.Vector3(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.14), new THREE.Vector3(0, 0, 0.5), 0.008, dark));
    }
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.1, 10), dark); feed.rotation.x = Math.PI / 2; feed.position.z = 0.52; tilt.add(feed);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
    lamp.position.set(0.07, 1.44, 0.1);
    const lampCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), dark); lampCap.position.set(0.07, 1.4, 0.1);
    // дрон
    const drone = new THREE.Group();
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.3), new THREE.MeshLambertMaterial({ color: 0x333a44 }));
    drone.add(dBody);
    for (const [x, z] of [[0.22, 0.22], [-0.22, 0.22], [0.22, -0.22], [-0.22, -0.22]]) {
      drone.add(rod(new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(x, 0.03, z), 0.012, dark));
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 8), dark); motor.position.set(x, 0.04, z);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.006, 12), new THREE.MeshBasicMaterial({ color: 0x99aabb, transparent: true, opacity: 0.45 }));
      r.position.set(x, 0.07, z); drone.add(motor, r);
    }
    drone.position.set(0, 3.2, 0);
    drone.visible = false;
    b.head = head; b.lamp = lamp; b.drone = drone;
    g.add(head, lamp, lampCap, drone);
    return g;
  }

  // Сеноед: перед — по +X. Все детали стоят друг на друге: рама на осях, корпус на раме,
  // кабина на корпусе, бункер на раме сзади, подборщик на рычагах спереди.
  makeVehicle(dock) {
    const m = this.harvMats;
    if (!m.tire) {
      m.tire = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
      m.rim = new THREE.MeshLambertMaterial({ color: 0xf0b020 });
      m.chassis = new THREE.MeshLambertMaterial({ color: 0x33383e });
      m.tint = new THREE.MeshPhongMaterial({ color: 0x24465e, transparent: true, opacity: 0.6, shininess: 100, specular: 0xffffff });
      m.light = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
      m.beacon = new THREE.MeshBasicMaterial({ color: 0xffa020 });
      m.seat = new THREE.MeshLambertMaterial({ color: 0x2a2a2e });
    }
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
    const RR = 0.3, FR = 0.2;               // радиусы задних и передних колёс
    const AXR = -0.4, AXF = 0.42;           // оси
    const FRAME_Y = 0.36;
    // оси и рама
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.98, 8), m.chassis, AXR, RR, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 8), m.chassis, AXF, FR, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(1.5, 0.1, 0.5), m.chassis, -0.08, FRAME_Y, 0);
    for (const [x, y, h] of [[AXR, (RR + FRAME_Y) / 2, FRAME_Y - RR + 0.06], [AXF, (FR + FRAME_Y) / 2, FRAME_Y - FR + 0.06]]) add(new THREE.BoxGeometry(0.08, h, 0.42), m.chassis, x, y, 0); // стойки рама–ось
    // моторный отсек (капот) спереди
    add(new THREE.BoxGeometry(0.42, 0.3, 0.56), m.body, 0.31, FRAME_Y + 0.2, 0);
    add(new THREE.BoxGeometry(0.43, 0.02, 0.4), m.dark, 0.31, FRAME_Y + 0.36, 0);              // решётка на капоте
    for (const z of [0.2, -0.2]) add(new THREE.BoxGeometry(0.02, 0.07, 0.11), m.light, 0.525, FRAME_Y + 0.22, z); // фары
    add(new THREE.BoxGeometry(0.02, 0.12, 0.26), m.dark, 0.525, FRAME_Y + 0.12, 0);           // радиатор
    // кабина на корпусе: пол, стойки, крыша, стёкла, сиденье и руль
    const CX = -0.14, CY = FRAME_Y + 0.06;
    add(new THREE.BoxGeometry(0.46, 0.1, 0.62), m.body, CX, CY, 0);
    for (const [x, z] of [[CX + 0.21, 0.29], [CX + 0.21, -0.29], [CX - 0.21, 0.29], [CX - 0.21, -0.29]]) add(new THREE.BoxGeometry(0.04, 0.52, 0.04), m.dark, x, CY + 0.31, z);
    add(new THREE.BoxGeometry(0.52, 0.06, 0.68), m.body, CX, CY + 0.6, 0);
    add(new THREE.BoxGeometry(0.01, 0.46, 0.54), m.tint, CX + 0.215, CY + 0.31, 0);
    for (const z of [0.29, -0.29]) add(new THREE.BoxGeometry(0.38, 0.4, 0.01), m.tint, CX, CY + 0.34, z);
    add(new THREE.BoxGeometry(0.16, 0.05, 0.22), m.seat, CX - 0.08, CY + 0.12, 0);
    add(new THREE.BoxGeometry(0.04, 0.2, 0.22), m.seat, CX - 0.16, CY + 0.22, 0);
    add(new THREE.TorusGeometry(0.06, 0.01, 6, 14), m.dark, CX + 0.12, CY + 0.28, 0, 0, Math.PI / 2, 0.6);
    const beacon = add(new THREE.CylinderGeometry(0.045, 0.055, 0.07, 10), m.beacon, CX, CY + 0.665, 0);
    // выхлоп на капоте
    add(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), m.dark, 0.38, FRAME_Y + 0.53, 0.2);
    add(new THREE.CylinderGeometry(0.038, 0.03, 0.05, 8), m.dark, 0.38, FRAME_Y + 0.73, 0.2);
    // бункер сзади на раме: дно + 4 борта, внутри — куча сена
    const BX = -0.6, BY = FRAME_Y + 0.06;
    add(new THREE.BoxGeometry(0.42, 0.03, 0.7), m.dark, BX, BY, 0);
    for (const z of [0.34, -0.34]) add(new THREE.BoxGeometry(0.42, 0.3, 0.03), m.body, BX, BY + 0.15, z);
    for (const x of [BX + 0.2, BX - 0.2]) add(new THREE.BoxGeometry(0.03, 0.3, 0.7), m.body, x, BY + 0.15, 0);
    const heap = new THREE.Group();
    const lump = this.lumpGeo || (this.lumpGeo = hayClumpGeometry(0.15, 30));
    for (const [x, y, z, k] of [[0, 0.06, 0, 1.15], [0.05, 0.1, 0.17, 0.85], [-0.05, 0.08, -0.17, 0.9], [0.05, 0.16, -0.02, 0.8], [-0.06, 0.14, 0.1, 0.75], [0.02, 0.05, -0.24, 0.7], [0, 0.06, 0.24, 0.7]]) {
      const l = new THREE.Mesh(lump, hayClumpMaterial());
      l.position.set(x, y, z); l.scale.set(k, k * 0.7, k);
      l.rotation.set(x * 9, z * 7, y * 5);
      heap.add(l);
    }
    heap.position.set(BX, BY, 0);
    g.add(heap);
    // подборщик: рычаги от рамы, кожух и барабан с зубьями
    const rotor = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.94, 14), m.dark); drum.rotation.x = Math.PI / 2;
    rotor.add(drum);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      for (let j = -2; j <= 2; j++) {
        const tine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), m.steel);
        tine.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, j * 0.19 + (i % 2) * 0.09 - 0.045);
        tine.rotation.z = a - Math.PI / 2;
        rotor.add(tine);
      }
    }
    const RX = 0.78, RY = 0.26;
    rotor.position.set(RX, RY, 0);
    for (const z of [0.5, -0.5]) {
      const A = new THREE.Vector3(0.5, FRAME_Y, z * 0.56), B = new THREE.Vector3(RX, RY, z);
      const d = B.clone().sub(A);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, d.length(), 0.04), m.body);
      arm.position.copy(A).add(B).multiplyScalar(0.5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      g.add(arm);
      add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), m.dark, RX, RY, z, Math.PI / 2);   // подшипник
    }
    const hoodG = new THREE.CylinderGeometry(0.27, 0.27, 1.04, 16, 1, true, 0, Math.PI);
    hoodG.rotateX(Math.PI / 2); hoodG.rotateZ(Math.PI / 2); // ось вдоль Z, половина — сверху
    const hoodM = new THREE.MeshLambertMaterial({ color: 0xf07a1a, side: THREE.DoubleSide });
    add(hoodG, hoodM, RX, RY, 0); // кожух барабана
    const capG = new THREE.CircleGeometry(0.27, 16, 0, Math.PI);   // боковые щитки кожуха (верхняя половина круга)
    for (const z of [0.52, -0.52]) add(capG, hoodM, RX, RY, z);
    // колёса: шина + диск + ступица; задние большие с крыльями
    const wheels = [];
    const wheel = (x, z, r, w) => {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.TorusGeometry(r * 0.78, r * 0.24, 8, 20), m.tire);
      const tread = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20, 1, true), m.tire); tread.rotation.x = Math.PI / 2;
      const rimD = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 0.7, 14), m.rim); rimD.rotation.x = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.18, w * 0.9, 8), m.dark); hub.rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) { const bolt = new THREE.Mesh(new THREE.BoxGeometry(r * 0.08, r * 0.08, w * 0.75), m.dark); const a = i * Math.PI / 2; bolt.position.set(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35, 0); wg.add(bolt); }
      tire.scale.z = w / (r * 0.48);
      wg.add(tire, tread, rimD, hub);
      wg.position.set(x, r, z);
      g.add(wg); wheels.push(wg);
    };
    for (const z of [0.42, -0.42]) {
      wheel(AXR, z, RR, 0.18); wheel(AXF, z * 0.94, FR, 0.14);
      const fg = new THREE.CylinderGeometry(RR + 0.06, RR + 0.06, 0.22, 16, 1, true, -Math.PI / 2, Math.PI);
      fg.rotateX(-Math.PI / 2); // ось вдоль Z, дуга — сверху
      add(fg, this.fenderMat || (this.fenderMat = new THREE.MeshLambertMaterial({ color: 0xf07a1a, side: THREE.DoubleSide })), AXR, RR, z); // крыло
    }
    g.add(rotor);
    g.add(makeBlob(1.9, 1.3)); // пятно тени под машиной
    const ps = this.parkSpot(dock);
    g.position.set(ps.x, 0, ps.z);
    this.scene.add(g);
    // фары (свечение ночью)
    const headGlow = [];
    for (const z of [0.2, -0.2]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex || (this.glowTex = glowTexture()), color: 0xfff0c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.position.set(0.56, FRAME_Y + 0.22, z); sp.scale.set(0.6, 0.6, 1);
      g.add(sp); headGlow.push(sp);
    }
    const smoke = [];
    if (!this.smokeTex) this.smokeTex = smokeTexture();
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false }));
      sp.visible = false; sp.userData.t = i / 4;
      g.add(sp); smoke.push(sp);
    }
    return { group: g, heap, rotor, wheels, smoke, headGlow, beacon, mode: 'idle', col: null, hay: 0, gold: 0, acc: 0, heading: 0, needle: null, smokeT: 0 };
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

  dropOn(b, hay, gold = 0) { b.pending += hay; b.gold += gold; }

  // Два боковых выхода. Переключаем очередь только при успешной передаче.
  splitOutput(b) {
    for (let i = 0; i < 2; i++) {
      const branch = (b.branch + i) % 2;
      const dir = (b.dir + 1 + branch * 2) % 4;
      const [dx,dz] = DIRS[dir];
      const out = this.at(b.x + dx, b.z + dz);
      if (out?.type !== 'conveyor' || out.dir !== dir || !this.entryFree(out)) continue;
      b.branch = 1 - branch;
      return out;
    }
    return null;
  }

  update(dt, time) {
    this.beltTex.offset.x -= dt * this.speed;
    this.bp.update(time);
    this.lsT = (this.lsT || 0) - dt;
    this.lsTick = this.lsT <= 0;
    if (this.lsTick) this.lsT = 1;
    this.farm.update(dt);
    // конвейеры
    let n = 0;
    const ng = { crate: 0, fill: 0, sack: 0, can: 0 };
    for (const c of this.conveyors) {
      if (c.pending > 0 && this.entryFree(c)) {
        const h = Math.min(BUNDLE, c.pending);
        c.pending -= h;
        const gold = Math.min(h, c.gold);
        c.gold -= gold;
        c.items.push({ p: 0, hay: h, gold, p0: 0, ox: 0, oz: 0 });
      } else if (c.pendingGoods.length && this.entryFree(c)) {
        const gq = c.pendingGoods.shift();
        c.items.push({ p: 0, hay: 0, k: gq.k, n: gq.n, p0: 0, ox: 0, oz: 0 });
      }
      const step = this.speed * dt / pathLength(c);
      const endP = c.toSeller ? 1.14 : 1; // в скупку тюк заезжает в окно
      for (let i = 0; i < c.items.length; i++) {
        const it = c.items[i];
        if (i === 0) {
          it.p += step;
          if (it.p >= endP) {
            const [dx, dz] = DIRS[c.dir];
            let next = this.at(c.x + dx, c.z + dz);
            if (next?.type === 'splitter') next = this.splitOutput(next);
            if (next && next.type === 'conveyor' && next !== c && this.entryFree(next)) {
              c.items.shift(); i--;
              // плавный переход: запоминаем сдвиг между концом этой ленты и началом следующей
              itemPose(c, 1, _p);
              const ex = _p.x, ez = _p.z;
              it.p = Math.min(0.2, it.p - 1); it.p0 = it.p;
              itemPose(next, it.p, _p);
              it.ox = ex - _p.x; it.oz = ez - _p.z;
              next.items.push(it);
              continue;
            } else if (next && LIVESTOCK[next.type]) {
              if (!it.k && this.feedAnimals(next, it.hay)) { c.items.shift(); i--; continue; }
              if (it.k) this.onJam && this.onJam(next, it.k);
            } else if (next && RECIPES[next.type]) {
              if (it.k) {
                const m = this.feedProcessing(next, it.k, it.n);
                if (m >= it.n) { c.items.shift(); i--; continue; }
                it.n -= m;
                if (!m && !RECIPES[next.type].inputs[it.k]) this.onJam && this.onJam(next, it.k);
              } else this.onJam && this.onJam(next, 'hay');
            } else if (next && next.type === 'seller') {
              c.items.shift(); i--;
              next.pulse = 1;
              if (it.k) this.onSellGoods && this.onSellGoods(it.k, it.n, next);
              else this.onSell && this.onSell(it.hay, next, it.gold);
              continue;
            }
            it.p = Math.min(it.p, 1);
          }
        } else {
          it.p = Math.min(it.p + step, c.items[i - 1].p - 0.5);
        }
      }
      for (const it of c.items) {
        const yaw = itemPose(c, it.p, _p);
        const k = Math.max(0, 1 - (it.p - (it.p0 || 0)) / 0.35);
        if (k > 0) { _p.x += (it.ox || 0) * k; _p.z += (it.oz || 0) * k; }
        _q.setFromAxisAngle(_up, -yaw);
        if (it.k) {   // товар: ящик / мешок / бидон
          const shape = GOOD_SHAPE[it.k] || 'crate', G = this.goodsMesh;
          _s.setScalar(1); _m.compose(_p, _q, _s);
          if (shape === 'crate' && ng.crate < MAX_GOODS) {
            G.crate.setMatrixAt(ng.crate++, _m); G.fill.setMatrixAt(ng.fill, _m); G.fill.setColorAt(ng.fill++, _gc.set(FILL_COLOR[it.k] || 0xffffff));
          } else if (shape === 'sack' && ng.sack < MAX_GOODS) {
            G.sack.setMatrixAt(ng.sack, _m); G.sack.setColorAt(ng.sack++, _gc.set(SACK_COLOR[it.k] || 0xffffff));
          } else if (shape === 'can' && ng.can < MAX_GOODS) G.can.setMatrixAt(ng.can++, _m);
          continue;
        }
        if (n >= MAX_ITEMS) continue;
        _s.setScalar(0.6 + 0.4 * it.hay / BUNDLE);
        _m.compose(_p, _q, _s);
        this.items.setColorAt(n, it.gold ? _gc.setRGB(2.6, 1.6, 0.1) : _gc.setHex(0xffffff));
        this.items.setMatrixAt(n++, _m);
      }
    }
    this.items.count = n;
    this.items.instanceMatrix.needsUpdate = true;
    if (this.items.instanceColor) this.items.instanceColor.needsUpdate = true;
    for (const [key, m] of Object.entries(this.goodsMesh)) {
      m.count = ng[key]; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // продукция курятника, коровника и цехов — на ленту, которая начинается у их стены
    for (const b of this.list) {
      if (!PRODUCERS.has(b.type)) continue;
      const stock = LIVESTOCK[b.type] ? b.prod : b.out;
      if (stock <= 0) continue;
      const oc = this.outConveyor(b);
      if (!oc || !this.entryFree(oc)) continue;
      const kind = LIVESTOCK[b.type] ? LIVESTOCK[b.type].product : RECIPES[b.type].out;
      const k = Math.min(stock, LIVESTOCK[b.type] ? (PRODUCT_BUNDLE[kind] || 1) : RECIPES[b.type].bundle);
      if (LIVESTOCK[b.type]) b.prod -= k; else b.out -= k;
      oc.items.push({ p: 0, hay: 0, k: kind, n: k, p0: 0, ox: 0, oz: 0 });
    }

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
        const gold = Math.min(h, d.gold);
        d.gold -= gold;
        // тюк соскальзывает с жёлоба: начальный сдвиг — от гаража к точке входа на ленту
        itemPose(out, 0, _p);
        const sx = d.cx + (out.x - d.x) * 0.62, sz = d.cz + (out.z - d.z) * 0.62;
        out.items.push({ p: 0, hay: h, gold, p0: 0, ox: sx - _p.x, oz: sz - _p.z });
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
        b.coin.position.y = b.coinBaseY + Math.sin(time * 2) * 0.04;
        for (let i = 0; i < b.flaps.length; i++) b.flaps[i].rotation.x = -Math.sin(b.pulse * Math.PI) * (0.5 + 0.15 * (i % 2));
      } else if (b.type === 'scanner') {
        b.head.rotation.y += dt * 1.5;
      } else if (RECIPES[b.type]) {
        if (this.lsTick) tickProcessing(b);
        const v = this.viewer;
        animateProcessing(b, dt, time, this.night || 0, !v || Math.hypot(b.cx - v.x, b.cz - v.z) < 45);
      } else if (LIVESTOCK[b.type]) {
        const n = this.animalCount ? this.animalCount(b) : 3;
        if (this.lsTick) tickProduction(b, n);
        const v = this.viewer;
        const dist = v ? Math.hypot(b.cx - v.x, b.cz - v.z) : 99;
        const near = !v || dist < 38;
        animateLivestock(b, n, dt, time, near);
        // голоса: куры квохчут часто, коровы мычат реже (голодные — чаще); слышно только рядом
        b.voiceT = (b.voiceT ?? 2 + Math.random() * 4) - dt;
        if (b.voiceT <= 0) {
          const hungry = b.feed < LIVESTOCK[b.type].cost;
          b.voiceT = b.type === 'coop' ? 5 + Math.random() * 7 : (hungry ? 8 : 14) + Math.random() * 12;
          if (n > 0 && dist < 26 && this.onAnimalSound) this.onAnimalSound(b, dist);
        }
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
          const id = c.cells[0];
          const got = st.take(id, Math.min(Math.floor(v.acc), Math.ceil(cap - v.hay)));
          if (!got) break;
          v.acc -= got;
          v.hay += got;
          if (st.gold[id]) v.gold += got;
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
        if (k > 0) {
          const gold = Math.min(k, v.gold);
          v.gold -= gold; d.gold += gold;
          v.hay -= k; d.store += k;
        }
        if (v.hay <= 0.001) { v.hay = 0; v.mode = 'idle'; }
        break;
      }
    }
    // куча сена в бункере растёт по мере наполнения
    const fill = Math.min(1, v.hay / cap);
    v.heap.visible = fill > 0.02;
    v.heap.scale.set(0.65 + 0.35 * fill, 0.3 + 0.95 * fill, 0.65 + 0.35 * fill);
    v.heap.position.y = 0.42;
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
      sp.position.set(0.38 + Math.sin(k * 5) * 0.06 - k * 0.3, 1.12 + k * (stalled ? 1.4 : 0.8), 0.2);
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
      if (b.type === 'conveyor') {
        o.gold = b.gold + b.items.reduce((a,i) => a + (i.gold || 0), 0);
        o.p = b.pending + b.items.reduce((a, i) => a + (i.k ? 0 : i.hay), 0);
        const g = b.items.filter(i => i.k).map(i => [i.k, i.n]).concat(b.pendingGoods.map(i => [i.k, i.n]));
        if (g.length) o.g = g;
      }
      if (RECIPES[b.type]) { o.i = b.inp; o.q = b.out; o.ts = b.ts; o.a = +(b.acc || 0).toFixed(1); }
      if (b.type === 'harvester') {
        o.s = Math.round(b.store + b.vehicle.hay);
        o.gold = Math.min(o.s, b.gold + b.vehicle.gold);
      }
      if (b.type === 'splitter') o.branch = b.branch;
      if (b.type === 'bed') { const k = this.farm.serialize(b); if (k) o.k = k; }
      if (LIVESTOCK[b.type]) { o.f = Math.round(b.feed); o.q = b.prod; o.ts = b.ts; o.a = +(b.acc || 0).toFixed(1); }   // не «t» — это тип постройки
      return o;
    });
  }
}
