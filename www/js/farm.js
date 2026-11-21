// Ферма: грядки и культуры.
// Грядка — постройка 1×1 (тип 'bed' в buildings.js). Все грядки и растения рисуются пачками (InstancedMesh):
// короба, земля и по одному мешу на каждую культуру×стадию — несколько вызовов отрисовки на всю ферму.
// Рост идёт по реальному времени (Date.now), в том числе пока игра закрыта.
import * as THREE from '../vendor/three.module.min.js';
import { CROPS } from './config.js';

const MAX_BEDS = 80;
const STAGES = 4;               // всходы, рост, зелёное, спелое
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

// детерминированный «случай» по координатам (у каждого растения своя форма, но стабильная)
function hash(a, b, c = 0) { let h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); }

// ---------- сборка геометрии из треугольников и готовых заготовок с цветом ----------
class Geo {
  constructor() { this.pos = []; this.nrm = []; this.col = []; }
  // треугольник; нормаль «вверх-наружу» — мягкий свет на тонких листьях с обеих сторон
  tri(a, b, c, ca, cb = ca, cc = cb, n = UP) {
    for (const [v, col] of [[a, ca], [b, cb], [c, cc]]) {
      this.pos.push(v.x, v.y, v.z); this.nrm.push(n.x, n.y, n.z);
      _c.set(col); this.col.push(_c.r, _c.g, _c.b);
    }
  }
  add(geo, color, m, jitter = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal, C = color === null ? g.attributes.color : null;
    const base = new THREE.Color(color === null ? 0xffffff : color);
    for (let i = 0; i < P.count; i++) {
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i)); this.nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      const k = jitter ? 1 + (hash(P.getX(i) * 9, P.getY(i) * 7, P.getZ(i) * 5) - 0.5) * jitter : 1;
      if (C) this.col.push(C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k);
      else this.col.push(base.r * k, base.g * k, base.b * k);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

// изогнутый лист/стебель: от основания (x,z) вверх на h, с наклоном lean в сторону угла a; ширина у основания w
function blade(G, x, z, h, w, a, lean, c0, c1, segs = 3) {
  const dx = Math.cos(a), dz = Math.sin(a), wx = -dz, wz = dx;
  let prevL = null, prevR = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const off = lean * h * t * t;                    // плавный изгиб к концу
    const cx = x + dx * off, cz = z + dz * off, cy = h * t * (1 - 0.18 * lean * t);
    const ww = w * (1 - t) * (i === segs ? 0 : 1) + (i === segs ? 0 : 0);
    const L = V(cx + wx * ww / 2, cy, cz + wz * ww / 2), R = V(cx - wx * ww / 2, cy, cz - wz * ww / 2);
    const col = new THREE.Color(c0).lerp(new THREE.Color(c1), t).getHex();
    if (prevL) {
      const pc = new THREE.Color(c0).lerp(new THREE.Color(c1), (i - 1) / segs).getHex();
      G.tri(prevL, prevR, L, pc, pc, col);
      if (i < segs) G.tri(prevR, R, L, pc, col, col);
    }
    prevL = L; prevR = R;
  }
}

// ---------- культуры: геометрия одного растения на каждой стадии ----------
function wheatPlant(stage) {
  const G = new Geo();
  if (stage === 0) {
    for (let i = 0; i < 3; i++) blade(G, 0, 0, 0.07, 0.014, i * 2.1, 0.5, 0x6fb43a, 0x9ad455, 2);
    return G.build();
  }
  const ripe = stage === 3;
  const h = [0, 0.16, 0.3, 0.34][stage];
  const leafA = ripe ? 0xb08a32 : 0x4f9a2c, leafB = ripe ? 0xe2c25a : 0x86c64a;
  const n = stage === 1 ? 5 : 7;
  for (let i = 0; i < n; i++) blade(G, (hash(i, 1) - 0.5) * 0.04, (hash(i, 2) - 0.5) * 0.04, h * (0.7 + 0.35 * hash(i, 3)), 0.018, i * 2.4 + hash(i, 4), 0.55 + 0.4 * hash(i, 5), leafA, leafB);
  if (stage >= 2) {
    // колоски: тонкий стебель + колос (вытянутый многогранник) + ости
    const earC = ripe ? 0xe8c25c : 0x9cc858, stemC = ripe ? 0xc9a447 : 0x6aa83a;
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.4, lean = 0.12 + 0.1 * hash(i, 9);
      const H = h * (1.08 + 0.12 * hash(i, 7)) + 0.04;
      const bx = Math.cos(a) * 0.012, bz = Math.sin(a) * 0.012;
      blade(G, bx, bz, H, 0.008, a, lean, stemC, stemC, 2);
      const tx = bx + Math.cos(a) * lean * H, tz = bz + Math.sin(a) * lean * H, ty = H * (1 - 0.18 * lean);
      const tilt = ripe ? 0.55 : 0.2;   // спелые колосья клонятся
      G.add(new THREE.IcosahedronGeometry(0.012, 0), earC, M(tx + Math.cos(a) * 0.02 * tilt, ty + 0.03, tz + Math.sin(a) * 0.02 * tilt, Math.sin(a) * tilt, 0, -Math.cos(a) * tilt, 1, 3.4, 1), 0.25);
      if (ripe) for (let k = 0; k < 3; k++) blade(G, tx, tz, 0.1, 0.004, a + k * 0.5 - 0.5, 0.15, 0xf0d88a, 0xf6e6aa, 1);
    }
  }
  return G.build();
}

function carrotPlant(stage) {
  const G = new Geo();
  const leafA = 0x3f8a2a, leafB = 0x6cbd45;
  const h = [0.06, 0.12, 0.2, 0.22][stage];
  const n = [2, 4, 6, 6][stage];
  for (let i = 0; i < n; i++) {
    const a = i * (Math.PI * 2 / n) + hash(i, 1) * 0.5, lean = 0.35 + 0.25 * hash(i, 2);
    blade(G, 0, 0, h, 0.008, a, lean, leafA, leafA, 2);   // черешок
    if (stage === 0) { blade(G, 0, 0, h, 0.03, a, lean, leafA, leafB, 2); continue; }
    // перистые листочки вдоль верхней части черешка
    const dx = Math.cos(a), dz = Math.sin(a), wx = -dz, wz = dx;
    for (let k = 1; k <= 3; k++) {
      const t = 0.35 + k * 0.2;
      const off = lean * h * t * t, y = h * t * (1 - 0.18 * lean * t);
      const cx = dx * off, cz = dz * off;
      for (const sgn of [1, -1]) {
        const len = 0.045 * (1.15 - t * 0.5);
        const tip = V(cx + (wx * sgn * 0.8 + dx * 0.4) * len, y + len * 0.35, cz + (wz * sgn * 0.8 + dz * 0.4) * len);
        G.tri(V(cx, y, cz), V(cx + dx * 0.012, y + 0.012, cz + dz * 0.012), tip, leafA, leafB, leafB);
        G.tri(V(cx, y, cz), tip, V(cx - dx * 0.008, y - 0.006, cz - dz * 0.008), leafA, leafB, leafA);
      }
    }
  }
  if (stage >= 2) {
    // корнеплод выглядывает из земли: у спелого — ярко-оранжевый и крупнее
    const r = stage === 3 ? 0.026 : 0.017;
    const col = stage === 3 ? 0xf08424 : 0xe0963e;
    G.add(new THREE.SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), col, M(0, -0.004, 0, 0, 0, 0, 1, 0.7, 1), 0.12);
    G.add(new THREE.CylinderGeometry(r * 0.35, r * 0.6, 0.012, 8), 0x7a9a3a, M(0, r * 0.7 - 0.002, 0));
  }
  return G.build();
}

function sunflowerPlant(stage) {
  const G = new Geo();
  const stemC = 0x5b8f2c, leafA = 0x3f7f24, leafB = 0x6aac3c;
  if (stage === 0) {
    for (let i = 0; i < 2; i++) blade(G, 0, 0, 0.08, 0.035, i * Math.PI, 0.6, leafA, leafB, 2);
    return G.build();
  }
  const H = [0, 0.3, 0.6, 0.72][stage];
  G.add(new THREE.CylinderGeometry(0.01, 0.015, H, 6), stemC, M(0, H / 2, 0));
  // широкие листья-сердечки на черешках, парами по стеблю, свисают вниз-наружу
  const pairs = stage === 1 ? 2 : 3;
  for (let i = 0; i < pairs; i++) {
    const y = H * (0.22 + i * 0.24), a = i * 1.9, len = (stage === 1 ? 0.1 : 0.15) * (1.1 - i * 0.2);
    for (const sgn of [1, -1]) {
      const dx = Math.cos(a) * sgn, dz = Math.sin(a) * sgn, wx = -dz, wz = dx;
      const st = V(dx * 0.03, y + 0.01, dz * 0.03);                   // конец черешка
      G.tri(V(0, y, 0), V(wx * 0.004, y + 0.004, wz * 0.004), st, stemC, stemC, stemC);
      // контур листа: 9 точек от основания к кончику и обратно; середина приподнята, кончик опущен
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const t = k / 8, w = Math.sin(t * Math.PI) * (1 - 0.35 * t) * 0.55 * len;
        const along = t * len, droop = -0.5 * along * along / len - 0.01 * t;
        pts.push([along, droop, w]);
      }
      const P = (al, dr, w) => V(st.x + dx * al + wx * w, st.y + dr + Math.abs(w) * 0.25, st.z + dz * al + wz * w);
      for (let k = 0; k < 8; k++) {
        const [a0, d0, w0] = pts[k], [a1, d1, w1] = pts[k + 1];
        const c0 = P(a0, d0 + 0.012, 0), c1 = P(a1, d1 + 0.012, 0);            // жилка чуть выше краёв
        G.tri(c0, P(a0, d0, w0), P(a1, d1, w1), leafA, leafB, leafB); G.tri(c0, P(a1, d1, w1), c1, leafA, leafB, leafA);
        G.tri(c0, P(a1, d1, -w1), P(a0, d0, -w0), leafA, leafB, leafB); G.tri(c0, c1, P(a1, d1, -w1), leafA, leafA, leafB);
      }
    }
  }
  if (stage === 2) G.add(new THREE.IcosahedronGeometry(0.04, 0), 0x6f9e34, M(0, H + 0.02, 0, 0, 0, 0, 1, 0.8, 1), 0.2); // бутон
  if (stage === 3) {
    // соцветие: тёмная серединка и венок лепестков; голова слегка наклонена вперёд (+Z)
    const head = M(0, H + 0.03, 0.02, 0.5, 0, 0);
    const disk = new THREE.CylinderGeometry(0.07, 0.075, 0.03, 14); disk.rotateX(Math.PI / 2);
    G.add(disk, 0x6a4418, head, 0.3);
    const seeds = new THREE.CircleGeometry(0.055, 14); seeds.translate(0, 0, 0.0155);
    G.add(seeds, 0x4a2a10, head, 0.4);
    const petals = new Geo();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const r0 = 0.065, r1 = i % 2 ? 0.13 : 0.12, w = 0.022;
      petals.tri(V(c * r0 - s * w, s * r0 + c * w, 0.01), V(c * r0 + s * w, s * r0 - c * w, 0.01), V(c * r1, s * r1, 0.0), 0xf5b81a, 0xf5b81a, 0xffd84a, V(0, 0, 1));
    }
    G.add(petals.build(), null, head);
  }
  return G.build();
}

const BUILDERS = { wheat: wheatPlant, carrot: carrotPlant, sunflower: sunflowerPlant };
// где на грядке стоят растения каждой культуры
const LAYOUT = {
  wheat: [-0.26, 0, 0.26].flatMap(z => [-0.26, 0, 0.26].map(x => [x, z])),
  carrot: [-0.26, 0, 0.26].flatMap(z => [-0.17, 0.17].map(x => [x, z])),
  sunflower: [[-0.2, 0], [0.2, 0]],
};

// ---------- грядка: короб из досок и земля с бороздами ----------
const SOIL_Y = 0.15;
export function frameGeometry() {
  const G = new Geo();
  const woods = [0x9a6a3c, 0x8d6034, 0xa2733f, 0x93653a];
  const L = 0.94, T = 0.07, H = 0.18;
  G.add(new THREE.BoxGeometry(L, H, T), woods[0], M(0, H / 2, L / 2 - T / 2), 0.12);
  G.add(new THREE.BoxGeometry(L, H, T), woods[1], M(0, H / 2, -L / 2 + T / 2), 0.12);
  G.add(new THREE.BoxGeometry(T, H, L - 2 * T), woods[2], M(L / 2 - T / 2, H / 2, 0), 0.12);
  G.add(new THREE.BoxGeometry(T, H, L - 2 * T), woods[3], M(-L / 2 + T / 2, H / 2, 0), 0.12);
  // продольная щель между досками — чуть темнее (две доски на сторону)
  for (const z of [L / 2 + 0.001, -L / 2 - 0.001]) G.add(new THREE.BoxGeometry(L * 0.98, 0.008, 0.004), 0x5e3f20, M(0, H * 0.5, z));
  for (const x of [L / 2 + 0.001, -L / 2 - 0.001]) G.add(new THREE.BoxGeometry(0.004, 0.008, L * 0.98), 0x5e3f20, M(x, H * 0.5, 0));
  // угловые колышки
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) G.add(new THREE.BoxGeometry(0.075, 0.24, 0.075), 0x6e4a26, M(x * (L / 2 - 0.03), 0.12, z * (L / 2 - 0.03)), 0.15);
  return G.build();
}
export function soilGeometry() {
  const S = 0.8, N = 12;
  const g = new THREE.PlaneGeometry(S, S, N, N);
  g.rotateX(-Math.PI / 2);
  const P = g.attributes.position;
  const col = [];
  const base = new THREE.Color(0x6a4426), top = new THREE.Color(0x85593a);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    const ridge = 0.5 + 0.5 * Math.cos((z / 0.26) * Math.PI * 2);    // три гребня — по рядам посадки
    const edge = Math.min(1, (S / 2 - Math.max(Math.abs(x), Math.abs(z))) / 0.05);
    const y = SOIL_Y - 0.02 + (0.028 * ridge + (hash(x * 13, z * 17) - 0.5) * 0.008) * edge;
    P.setY(i, y);
    _c.copy(base).lerp(top, ridge * 0.8).multiplyScalar(0.92 + hash(x * 31, z * 7) * 0.16);
    col.push(_c.r, _c.g, _c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- ферма ----------
export class Farm {
  constructor(scene) {
    this.scene = scene;
    this.beds = [];
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const plantMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // тонкие листья освещаются одинаково с обеих сторон (иначе изнанка листа выходит чёрной)
    plantMat.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
    };
    const inst = (geo, m, n, color) => {
      const mesh = new THREE.InstancedMesh(geo, m, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (color) { mesh.setColorAt(0, _c.set(1, 1, 1)); }
      mesh.count = 0; mesh.frustumCulled = false; mesh.visible = false;
      scene.add(mesh);
      return mesh;
    };
    this.frames = inst(frameGeometry(), mat, MAX_BEDS);
    this.soil = inst(soilGeometry(), mat, MAX_BEDS, true);
    this.plants = {};
    for (const c of Object.keys(CROPS)) {
      this.plants[c] = [];
      for (let s = 0; s < STAGES; s++) this.plants[c].push(inst(BUILDERS[c](s), plantMat, MAX_BEDS * LAYOUT[c].length));
    }
    this.t = 0;
    this.dirty = true;
  }

  get max() { return MAX_BEDS; }

  add(b, saved) {
    b.crop = saved && saved.c && CROPS[saved.c] ? { c: saved.c, p: saved.p || 0, ts: saved.ts || Date.now(), w: !!saved.w } : null;
    this.beds.push(b);
    this.dirty = true;
  }
  remove(b) { const i = this.beds.indexOf(b); if (i >= 0) this.beds.splice(i, 1); this.dirty = true; }

  // прогресс роста 0..1 (полив ускоряет рост на 40%)
  progress(b, now = Date.now()) {
    const cr = b.crop;
    if (!cr) return 0;
    const dur = CROPS[cr.c].time * 1000 * (cr.w ? 0.6 : 1);
    return Math.min(1, cr.p + (now - cr.ts) / dur);
  }
  stage(b, now) { const p = this.progress(b, now); return p >= 1 ? 3 : p < 0.22 ? 0 : p < 0.55 ? 1 : 2; }
  timeLeft(b, now = Date.now()) {
    const cr = b.crop; if (!cr) return 0;
    const dur = CROPS[cr.c].time * (cr.w ? 0.6 : 1);
    return Math.max(0, (1 - this.progress(b, now)) * dur);
  }

  plant(b, c) { b.crop = { c, p: 0, ts: Date.now(), w: false }; this.dirty = true; }
  water(b) {
    const cr = b.crop; if (!cr || cr.w) return false;
    const now = Date.now();
    cr.p = this.progress(b, now); cr.ts = now; cr.w = true;
    this.dirty = true;
    return true;
  }
  harvest(b) { const c = b.crop.c; b.crop = null; this.dirty = true; return c; }

  // дождь поливает все посаженные грядки
  rain() { let n = 0; for (const b of this.beds) if (b.crop && !b.crop.w && this.progress(b) < 1 && this.water(b)) n++; return n; }

  serialize(b) { const cr = b.crop; return cr ? { c: cr.c, p: +cr.p.toFixed(4), ts: cr.ts, w: cr.w ? 1 : 0 } : null; }

  update(dt) {
    this.t -= dt;
    if (!this.dirty && this.t > 0) return;
    this.t = 0.5; this.dirty = false;
    const now = Date.now();
    let nb = 0;
    const counts = {};
    for (const c of Object.keys(CROPS)) counts[c] = [0, 0, 0, 0];
    for (const b of this.beds) {
      if (nb >= MAX_BEDS) break;
      const bx = b.cx, bz = b.cz;
      _m.makeTranslation(bx, 0, bz);
      this.frames.setMatrixAt(nb, _m);
      this.soil.setMatrixAt(nb, _m);
      // мокрая земля — темнее
      this.soil.setColorAt(nb, b.crop && b.crop.w && this.progress(b, now) < 1 ? _c.setRGB(0.6, 0.58, 0.62) : _c.setRGB(1, 1, 1));
      nb++;
      if (!b.crop) continue;
      const c = b.crop.c, p = this.progress(b, now), st = p >= 1 ? 3 : p < 0.22 ? 0 : p < 0.55 ? 1 : 2;
      // внутри стадии растение плавно подрастает
      const sub = st === 3 ? 1 : st === 0 ? p / 0.22 : st === 1 ? (p - 0.22) / 0.33 : (p - 0.55) / 0.45;
      const grow = 0.78 + 0.22 * Math.min(1, sub);
      const mesh = this.plants[c][st];
      LAYOUT[c].forEach(([x, z], i) => {
        const h1 = hash(bx + x, bz + z, i), h2 = hash(bz - z, bx + x, i + 7);
        const ry = c === 'sunflower' ? (h1 - 0.5) * 0.8 : h1 * Math.PI * 2;   // подсолнухи смотрят примерно в одну сторону
        const sc = grow * (0.9 + 0.2 * h2);
        _q.setFromAxisAngle(UP, ry);
        _p.set(bx + x + (h2 - 0.5) * 0.03, SOIL_Y + 0.005, bz + z + (h1 - 0.5) * 0.03);
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(counts[c][st]++, _m);
      });
    }
    for (const m of [this.frames, this.soil]) { m.count = nb; m.visible = nb > 0; m.instanceMatrix.needsUpdate = true; }
    if (this.soil.instanceColor) this.soil.instanceColor.needsUpdate = true;
    for (const c of Object.keys(CROPS)) for (let s = 0; s < STAGES; s++) {
      const m = this.plants[c][s];
      m.count = counts[c][s]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true;
    }
  }
}
