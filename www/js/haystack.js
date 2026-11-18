// Огромный стог: ~17 тыс. пучков по 10 соломинок.
// Оптимизация: в InstancedMesh попадают только ВИДИМЫЕ (внешние) пучки — внутренние не рисуются вообще.
// Стог устроен колонками на квадратной сетке; если убрать пучок, верхние падают вниз.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';

const PICK_R = 0.32;
const SPC = STACK.straws;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function strawTexture() {
  // соломенная текстура 256×256: тёмные щели, слои стеблей разной толщины, блики
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#8a6a22'; g.fillRect(0, 0, S, S);
  const stroke = (n, wMin, wMax, lMin, lMax, light) => {
    for (let i = 0; i < n; i++) {
      const x = Math.random() * S, y = Math.random() * S;
      const a = -0.6 + Math.random() * 1.2 + (Math.random() < 0.35 ? 1.5 : 0);
      const len = lMin + Math.random() * (lMax - lMin);
      const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
      g.lineCap = 'round';
      g.lineWidth = wMin + Math.random() * (wMax - wMin);
      g.strokeStyle = `hsl(${40 + Math.random() * 12}, ${55 + Math.random() * 35}%, ${light[0] + Math.random() * light[1]}%)`;
      for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) { // бесшовная плитка
        g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + dx * 0.5 + (Math.random() - 0.5) * 6, y + oy + dy * 0.5, x + ox + dx, y + oy + dy); g.stroke();
      }
    }
  };
  stroke(500, 2, 4, 40, 110, [34, 18]);   // глубокий слой
  stroke(700, 1.5, 3, 30, 90, [50, 22]);  // средний
  stroke(350, 1, 2, 20, 70, [68, 22]);    // светлые стебли сверху
  g.globalAlpha = 0.5;
  stroke(160, 0.6, 1, 15, 50, [86, 10]);  // блики
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Клубок сена: небольшая тёмная сердцевина + много соломинок, обвивающих её по поверхности.
// Соломинки — изогнутые полоски из 2 сегментов; нормали смотрят наружу (клубок освещается как шар).
export function hayClumpGeometry(radius = 0.37, blades = 40, coreDetail = 1, withCore = true) {
  const pos = [], nrm = [], col = [], uv = [];
  const c = new THREE.Color();
  const pushV = (p, n, color, u, v) => { pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); col.push(color.r, color.g, color.b); uv.push(u, v); };
  // сердцевина
  const core = new THREE.IcosahedronGeometry(radius * 0.8, coreDetail).toNonIndexed();
  core.computeVertexNormals();
  const cp = core.attributes.position, cn = core.attributes.normal;
  const _p = new THREE.Vector3(), _n = new THREE.Vector3();
  for (let i = 0; withCore && i < cp.count; i++) {
    _p.fromBufferAttribute(cp, i);
    _n.fromBufferAttribute(cn, i);
    c.setHSL(0.11, 0.55, 0.42 + Math.random() * 0.08);
    pushV(_p, _n, c, (_p.x + _p.z) * 1.6, (_p.y + _p.z * 0.5) * 1.6);
  }
  // соломинки
  const n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const L = new THREE.Vector3(), R = new THREE.Vector3();
  for (let i = 0; i < blades; i++) {
    n.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
    t.crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    t.applyAxisAngle(n, Math.random() * Math.PI); // случайное направление по касательной
    const len = radius * (1.0 + Math.random() * 0.9);
    const w = radius * (0.06 + Math.random() * 0.05);
    const r0 = radius * (0.86 + Math.random() * 0.2);
    // три точки вдоль дуги по поверхности + небольшой «отлёт» концов
    for (let k = 0; k < 3; k++) {
      const s = (k - 1) * 0.5 * len;
      pts[k].copy(n).multiplyScalar(r0).addScaledVector(t, s).normalize().multiplyScalar(r0 + (k === 1 ? 0 : radius * (0.04 + Math.random() * 0.1)));
    }
    c.setHSL(0.1 + Math.random() * 0.05, 0.55 + Math.random() * 0.35, 0.5 + Math.random() * 0.3);
    const tipC = c.clone().multiplyScalar(1.12);
    for (let k = 0; k < 2; k++) {
      const a = pts[k], bb = pts[k + 1];
      b.crossVectors(_n.copy(a).normalize(), t).normalize().multiplyScalar(w);
      const aL = L.copy(a).add(b).clone(), aR = R.copy(a).sub(b).clone();
      b.crossVectors(_n.copy(bb).normalize(), t).normalize().multiplyScalar(w * (k === 1 ? 0.5 : 1));
      const bL = bb.clone().add(b), bR = bb.clone().sub(b);
      const quad = [[aL, 0], [aR, 0], [bL, 1], [bL, 1], [aR, 0], [bR, 1]];
      for (const [p, e] of quad) pushV(p, _n.copy(p).normalize(), e && k === 1 ? tipC : c, 0.2 + i * 0.013, k * 0.5 + e * 0.5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// склеить геометрии с одинаковым набором атрибутов (недостающие uv/color — заполняются)
function mergeGeos(...geos) {
  const out = { position: [], normal: [], color: [], uv: [] };
  for (const g of geos) {
    const n = g.attributes.position.count;
    out.position.push(...g.attributes.position.array);
    out.normal.push(...g.attributes.normal.array);
    if (g.attributes.color) out.color.push(...g.attributes.color.array); else for (let i = 0; i < n; i++) out.color.push(1, 1, 1);
    if (g.attributes.uv) out.uv.push(...g.attributes.uv.array); else for (let i = 0; i < n; i++) out.uv.push(0.5, 0.5);
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  r.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  r.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3));
  r.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  return r;
}

// материал клубков сена (общий)
let _hayMat = null;
export function hayClumpMaterial() {
  if (!_hayMat) _hayMat = new THREE.MeshLambertMaterial({ map: strawTexture(), vertexColors: true, side: THREE.DoubleSide });
  return _hayMat;
}

// "пучок" торчащих соломинок: тонкие двусторонние полоски в разные стороны
function tuftGeometry(n = 22) {
  const pos = [], col = [], c = new THREE.Color();
  const v = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    // направление: в основном наружу и вверх
    v.set(Math.random() * 2 - 1, Math.random() * 1.4 - 0.3, Math.random() * 2 - 1).normalize();
    const r0 = 0.12 + Math.random() * 0.12, len = 0.3 + Math.random() * 0.35, w = 0.012 + Math.random() * 0.012;
    side.crossVectors(v, Math.abs(v.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize().multiplyScalar(w);
    const bend = (Math.random() - 0.5) * 0.12;
    const a = v.clone().multiplyScalar(r0), b = v.clone().multiplyScalar(r0 + len); b.y += bend - 0.04;
    const p = [a.clone().add(side), a.clone().sub(side), b.clone().add(side.clone().multiplyScalar(0.3)), b.clone().sub(side.clone().multiplyScalar(0.3))];
    for (const k of [0, 1, 2, 2, 1, 3]) pos.push(p[k].x, p[k].y, p[k].z);
    c.setHSL(0.11 + Math.random() * 0.04, 0.55 + Math.random() * 0.3, 0.45 + Math.random() * 0.3);
    for (let k = 0; k < 6; k++) col.push(c.r * (k === 2 || k === 3 || k === 5 ? 1.15 : 0.8), c.g * (k === 2 || k === 3 || k === 5 ? 1.15 : 0.8), c.b * 0.8);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // нормали вверх — соломинки равномерно освещены небом и не темнеют снизу
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  return geo;
}

function fireTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 36, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,200,1)');
  grd.addColorStop(0.3, 'rgba(255,170,40,0.9)');
  grd.addColorStop(0.7, 'rgba(220,60,10,0.4)');
  grd.addColorStop(1, 'rgba(120,20,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const BURNT = new THREE.Color(0x2a1a10);

export class Haystack {
  constructor(scene, blades = 40) {
    this.scene = scene;
    const { cell, radius: R, layers } = STACK;
    this.N = Math.ceil(R / cell) + 1;
    this.W = this.N * 2 + 1;
    // максимум пучков — по форме стога
    let max = 0;
    for (let iz = -this.N; iz <= this.N; iz++) for (let ix = -this.N; ix <= this.N; ix++) {
      const d = Math.hypot(ix * cell, iz * cell);
      if (d <= R) max += this.heightFor(d);
    }
    this.MAX = max;
    this.MAXVIS = Math.min(max, 18000);

    // пучок стога — клубок из соломинок (детальность зависит от качества графики)
    const geo = hayClumpGeometry(STACK.chunkSize, blades, 0, true);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: strawTexture(), vertexColors: true, side: THREE.DoubleSide });
    this.material = mat;
    this.mesh = new THREE.InstancedMesh(geo, mat, this.MAXVIS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set(1, 1, 1));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    scene.add(this.mesh);

    // торчащие соломинки — только на пучках рядом с игроком (детализация вблизи)
    this.tuftMax = 2400;
    this.tufts = new THREE.InstancedMesh(mergeGeos(hayClumpGeometry(STACK.chunkSize * 1.02, 28, 0, false), tuftGeometry(10)),
      new THREE.MeshLambertMaterial({ map: mat.map, vertexColors: true, side: THREE.DoubleSide }), this.tuftMax);
    this.tufts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tufts.frustumCulled = false;
    this.tufts.receiveShadow = true;
    this.tufts.count = 0;
    scene.add(this.tufts);
    this.tuftT = 0;
    this.tuftRadius = 11;

    // «сердцевина» стога: сплошная соломенная поверхность под пучками (карта высот по колонкам),
    // чтобы в щелях между пучками была видна солома, а не пустота
    const W = this.W, cellS = cell;
    const cg = new THREE.PlaneGeometry((W - 1) * cellS, (W - 1) * cellS, W - 1, W - 1);
    cg.rotateX(-Math.PI / 2);
    const uv = cg.attributes.uv;
    const cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) uv.setXY(i, cp.getX(i) * 0.35, cp.getZ(i) * 0.35);
    const coreTex = strawTexture();
    this.core = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ map: coreTex, color: 0xb89a55 }));
    this.core.receiveShadow = true;
    this.core.frustumCulled = false;
    scene.add(this.core);
    this.coreDirty = true;
    this.coreT = 0;

    const M = max;
    this.x = new Float32Array(M);
    this.z = new Float32Array(M);
    this.y = new Float32Array(M);
    this.vy = new Float32Array(M);
    this.quat = new Float32Array(M * 4);
    this.sc = new Float32Array(M * 3);
    this.rgb = new Float32Array(M * 3);
    this.straws = new Uint8Array(M);
    this.alive = new Uint8Array(M);
    this.col = new Int32Array(M);
    this.slot = new Int32Array(M).fill(-1);
    this.burn = new Float32Array(M); // 0 — не горит, >0 — время горения
    this.vis = new Int32Array(this.MAXVIS);
    this.visCount = 0;

    this.columns = new Array(this.W * this.W).fill(null);
    this.colList = [];
    this.total = 0;
    this.remaining = 0;
    this.strawsLeft = 0;
    this.falling = new Set();
    this.dirtyM = false; this.dirtyC = false;
    this.seed = 1;

    // огонь
    this.burning = new Set();
    this.fire = null; // {x,y,z,r,t}
    const FIRE_MAX = 1400;
    this.firePos = new Float32Array(FIRE_MAX * 3);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.firePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.firePts = new THREE.Points(fg, new THREE.PointsMaterial({
      map: fireTexture(), size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff,
    }));
    this.firePts.frustumCulled = false;
    this.firePts.visible = false;
    this.FIRE_MAX = FIRE_MAX;
    scene.add(this.firePts);
    this.onBurnedOut = null;
  }

  heightFor(d) {
    const k = d / STACK.radius;
    return Math.max(1, Math.round(STACK.layers * (1 - k * k) * (0.85 + 0.15 * (1 - k))));
  }

  levelY(l) { return 0.25 + l * STACK.layerH; }

  colAt(ix, iz) {
    if (ix < -this.N || ix > this.N || iz < -this.N || iz > this.N) return null;
    return this.columns[(iz + this.N) * this.W + (ix + this.N)];
  }

  colHeight(ix, iz) { const c = this.colAt(ix, iz); return c ? c.cells.length : 0; }

  // высота поверхности стога в точке (для ходьбы игрока и машин)
  heightAt(x, z) {
    const c = this.colAt(Math.round(x / STACK.cell), Math.round(z / STACK.cell));
    if (!c || !c.cells.length) return 0;
    return this.levelY(c.cells.length - 1) + 0.25;
  }

  // snapshot — строка: по символу на пучок ('0' — убран, иначе 'A'+солома)
  generate(seed, snapshot = null) {
    this.seed = seed;
    const rand = rng(seed);
    const { cell, radius: R } = STACK;
    const N = this.N;
    this.columns.fill(null);
    this.colList = [];
    let id = 0;
    for (let iz = -N; iz <= N; iz++) {
      for (let ix = -N; ix <= N; ix++) {
        const cx = ix * cell, cz = iz * cell;
        const d = Math.hypot(cx, cz);
        if (d > R) continue;
        const h = this.heightFor(d);
        const column = { ix, iz, cx, cz, d, cells: [], claimed: false };
        this.columns[(iz + N) * this.W + (ix + N)] = column;
        this.colList.push(column);
        for (let l = 0; l < h; l++) {
          this.x[id] = cx + (rand() - 0.5) * 0.14;
          this.z[id] = cz + (rand() - 0.5) * 0.14;
          _e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
          _q.setFromEuler(_e);
          this.quat[id * 4] = _q.x; this.quat[id * 4 + 1] = _q.y; this.quat[id * 4 + 2] = _q.z; this.quat[id * 4 + 3] = _q.w;
          const k = 0.9 + rand() * 0.3;
          this.sc[id * 3] = k * (1.1 + rand() * 0.3);
          this.sc[id * 3 + 1] = k * (0.7 + rand() * 0.2);
          this.sc[id * 3 + 2] = k * (1.1 + rand() * 0.3);
          _c.setHSL(0.115 + (rand() - 0.5) * 0.045, 0.55 + rand() * 0.3, 0.74 + rand() * 0.18);
          this.rgb[id * 3] = _c.r; this.rgb[id * 3 + 1] = _c.g; this.rgb[id * 3 + 2] = _c.b;
          this.col[id] = this.colList.length - 1;
          let s = SPC;
          if (snapshot) { const ch = snapshot.charCodeAt(id); s = ch === 48 || isNaN(ch) ? 0 : Math.min(SPC, ch - 64); }
          this.straws[id] = s;
          this.alive[id] = s > 0 ? 1 : 0;
          this.burn[id] = 0;
          if (s > 0) column.cells.push(id);
          id++;
        }
      }
    }
    this.total = id;
    this.slot.fill(-1);
    this.visCount = 0;
    this.falling.clear();
    this.burning.clear();
    this.fire = null;
    this.firePts.visible = false;
    this.remaining = 0; this.strawsLeft = 0;
    for (const c of this.colList) {
      c.cells.forEach((cid, l) => { this.y[cid] = this.levelY(l); this.vy[cid] = 0; this.remaining++; this.strawsLeft += this.straws[cid]; });
    }
    for (const c of this.colList) this.updateColumnVis(c);
    this.coreDirty = true;
    this.dirtyM = this.dirtyC = true;
  }

  // ---------- видимость ----------
  updateColumnVis(c) {
    const n = c.cells.length;
    const hm = Math.min(this.colHeight(c.ix + 1, c.iz), this.colHeight(c.ix - 1, c.iz), this.colHeight(c.ix, c.iz + 1), this.colHeight(c.ix, c.iz - 1));
    for (let l = 0; l < n; l++) this.setVisible(c.cells[l], l >= hm || l === n - 1 || this.falling.has(c.cells[l]));
  }

  updateAround(c) {
    this.updateColumnVis(c);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = this.colAt(c.ix + dx, c.iz + dz);
      if (nc) this.updateColumnVis(nc);
    }
  }

  setVisible(id, v) {
    const s = this.slot[id];
    if (v) {
      if (s >= 0) return;
      if (this.visCount >= this.MAXVIS) return;
      const ns = this.visCount++;
      this.vis[ns] = id; this.slot[id] = ns;
      this.writeMatrix(id); this.writeColor(id);
    } else {
      if (s < 0) return;
      const last = --this.visCount;
      if (s !== last) {
        const mv = this.vis[last];
        this.vis[s] = mv; this.slot[mv] = s;
        this.writeMatrix(mv); this.writeColor(mv);
      }
      this.slot[id] = -1;
    }
    this.dirtyM = true;
  }

  writeMatrix(id) {
    const s = this.slot[id];
    if (s < 0) return;
    const f = 0.45 + 0.55 * (this.straws[id] / SPC);
    _p.set(this.x[id], this.y[id], this.z[id]);
    _q.fromArray(this.quat, id * 4);
    _s.fromArray(this.sc, id * 3).multiplyScalar(f);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(s, _m);
    this.dirtyM = true;
  }

  writeColor(id) {
    const s = this.slot[id];
    if (s < 0) return;
    _c.fromArray(this.rgb, id * 3);
    // дешёвое затенение: у земли пучки темнее
    const ao = 0.62 + 0.38 * Math.min(1, (this.y[id] + 0.3) / 3.5);
    _c.multiplyScalar(ao);
    if (this.burn[id] > 0) _c.lerp(BURNT, Math.min(1, this.burn[id] / 1.2));
    this.mesh.setColorAt(s, _c);
    this.dirtyC = true;
  }

  chunkPos(id, out) { return out.set(this.x[id], this.y[id], this.z[id]); }

  // ---------- изменение ----------
  // Взять n соломинок из пучка. Возвращает сколько взято.
  take(id, n) {
    if (!this.alive[id] || n <= 0) return 0;
    const t = Math.min(n, this.straws[id]);
    this.straws[id] -= t;
    this.strawsLeft -= t;
    if (this.straws[id] === 0) this.removeChunk(id);
    else this.writeMatrix(id);
    return t;
  }

  removeChunk(id) {
    if (!this.alive[id]) return;
    this.coreDirty = true;
    this.strawsLeft -= this.straws[id];
    this.straws[id] = 0;
    this.alive[id] = 0;
    this.remaining--;
    this.setVisible(id, false);
    this.falling.delete(id);
    this.burning.delete(id);
    const c = this.colList[this.col[id]];
    const idx = c.cells.indexOf(id);
    if (idx >= 0) {
      c.cells.splice(idx, 1);
      for (let l = idx; l < c.cells.length; l++) this.falling.add(c.cells[l]);
    }
    this.updateAround(c);
  }

  // ---------- запросы ----------
  raycast(ray) {
    const o = ray.origin, d = ray.direction;
    let best = -1, bestT = Infinity;
    const r2 = PICK_R * PICK_R;
    for (let s = 0; s < this.visCount; s++) {
      const i = this.vis[s];
      const lx = this.x[i] - o.x, ly = this.y[i] - o.y, lz = this.z[i] - o.z;
      const t = lx * d.x + ly * d.y + lz * d.z;
      if (t < 0) continue;
      const d2 = lx * lx + ly * ly + lz * lz - t * t;
      if (d2 > r2) continue;
      const th = t - Math.sqrt(r2 - d2);
      if (th < bestT) { bestT = th; best = i; }
    }
    return best < 0 ? null : { id: best, t: bestT };
  }

  // видимые пучки в сфере (ближние первыми)
  visibleInSphere(c, r, out = []) {
    out.length = 0;
    const r2 = r * r;
    for (let s = 0; s < this.visCount; s++) {
      const i = this.vis[s];
      const dx = this.x[i] - c.x, dy = this.y[i] - c.y, dz = this.z[i] - c.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= r2) out.push(i);
    }
    out.sort((a, b) => this.y[b] - this.y[a]);
    return out;
  }

  // ближайшая непустая незанятая колонка к точке (для сеноедов)
  nearestColumn(x, z) {
    let best = null, bd = Infinity;
    for (const c of this.colList) {
      if (!c.cells.length || c.claimed) continue;
      const d = (c.cx - x) ** 2 + (c.cz - z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // ---------- огонь ----------
  ignite(p) {
    if (this.fire) return;
    this.fire = { x: p.x, y: p.y, z: p.z, r: 0.5, t: 0, scan: 0 };
    this.firePts.visible = true;
  }

  updateFire(dt, time) {
    const f = this.fire;
    if (!f) return;
    f.t += dt;
    f.r += dt * 4;
    f.scan -= dt;
    if (f.scan <= 0) {
      f.scan = 0.15;
      const r2 = f.r * f.r;
      for (const c of this.colList) {
        if (!c.cells.length) continue;
        for (const id of c.cells) {
          if (this.burn[id] > 0) continue;
          const dx = this.x[id] - f.x, dy = (this.y[id] - f.y) * 0.6, dz = this.z[id] - f.z;
          if (dx * dx + dy * dy + dz * dz < r2) { this.burn[id] = 0.001; this.burning.add(id); }
        }
      }
    }
    let n = 0;
    const toRemove = [];
    for (const id of this.burning) {
      this.burn[id] += dt;
      this.writeColor(id);
      if (this.burn[id] > 1.6 + (id % 7) * 0.1) toRemove.push(id);
      else if (n < this.FIRE_MAX && this.slot[id] >= 0 && (id % 3 === 0)) {
        this.firePos[n * 3] = this.x[id] + Math.sin(time * 9 + id) * 0.15;
        this.firePos[n * 3 + 1] = this.y[id] + 0.3 + ((time * 2 + id * 0.37) % 1) * 0.6;
        this.firePos[n * 3 + 2] = this.z[id] + Math.cos(time * 7 + id) * 0.15;
        n++;
      }
    }
    for (const id of toRemove) this.removeChunk(id);
    this.firePts.geometry.setDrawRange(0, n);
    this.firePts.geometry.attributes.position.needsUpdate = true;
    if (this.remaining === 0) {
      this.fire = null;
      this.firePts.visible = false;
      this.onBurnedOut && this.onBurnedOut();
    }
  }

  // высоты сердцевины: чуть ниже центра верхнего пучка каждой колонки
  updateCore() {
    const pos = this.core.geometry.attributes.position;
    const uv = this.core.geometry.attributes.uv;
    const cs = STACK.cell * 0.35;
    const N = this.N, W = this.W;
    for (let iz = -N; iz <= N; iz++) {
      for (let ix = -N; ix <= N; ix++) {
        const c = this.colAt(ix, iz);
        const n = c ? c.cells.length : 0;
        // PlaneGeometry: строки идут от -z к +z после поворота
        const vi = (iz + N) * W + (ix + N);
        const y = n ? this.levelY(n - 1) - 0.08 : -0.12;
        pos.setY(vi, y);
        // UV зависит и от высоты — на крутых стенках текстура не растягивается
        uv.setXY(vi, (ix + iz * 0.5) * cs, (iz * 0.5 + y / STACK.cell) * cs);
      }
    }
    pos.needsUpdate = true;
    uv.needsUpdate = true;
    this.core.geometry.computeVertexNormals();
  }

  setTuftMax(n) { this.tuftMax = Math.min(n, this.tufts.instanceMatrix.count); this.tufts.visible = n > 0; }

  // обновить соломинки вокруг точки (игрока)
  updateTufts(p) {
    const r2 = this.tuftRadius * this.tuftRadius;
    let n = 0;
    for (let s = 0; s < this.visCount && n < this.tuftMax; s++) {
      const id = this.vis[s];
      const dx = this.x[id] - p.x, dy = this.y[id] - p.y, dz = this.z[id] - p.z;
      if (dx * dx + dy * dy + dz * dz > r2) continue;
      const f = 0.45 + 0.55 * (this.straws[id] / SPC);
      _p.set(this.x[id], this.y[id], this.z[id]);
      _q.fromArray(this.quat, id * 4);
      _s.set(f, f, f);
      _m.compose(_p, _q, _s);
      this.tufts.setMatrixAt(n++, _m);
    }
    this.tufts.count = n;
    this.tufts.instanceMatrix.needsUpdate = true;
  }

  update(dt, time, viewer) {
    if (viewer && this.tufts.visible) {
      this.tuftT -= dt;
      if (this.tuftT <= 0 || this.falling.size) { this.tuftT = 0.2; this.updateTufts(viewer); }
    }
    if (this.falling.size) {
      const touched = new Set();
      for (const id of this.falling) {
        const c = this.colList[this.col[id]];
        const target = this.levelY(c.cells.indexOf(id));
        this.vy[id] += 20 * dt;
        this.y[id] -= this.vy[id] * dt;
        if (this.y[id] <= target) {
          this.y[id] = target; this.vy[id] = 0;
          this.falling.delete(id);
          touched.add(c);
          this.writeColor(id);
        }
        this.writeMatrix(id);
      }
      for (const c of touched) this.updateColumnVis(c);
    }
    this.updateFire(dt, time);
    // сердцевина обновляется не чаще 4 раз в секунду
    this.coreT -= dt;
    if (this.coreDirty && this.coreT <= 0) { this.coreT = 0.25; this.coreDirty = false; this.updateCore(); }
    this.mesh.count = this.visCount;
    if (this.dirtyM) { this.mesh.instanceMatrix.needsUpdate = true; this.dirtyM = false; }
    if (this.dirtyC) { this.mesh.instanceColor.needsUpdate = true; this.dirtyC = false; }
  }

  snapshot() {
    const a = new Array(this.total);
    for (let i = 0; i < this.total; i++) a[i] = this.alive[i] ? String.fromCharCode(64 + this.straws[i]) : '0';
    return a.join('');
  }
}
