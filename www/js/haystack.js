// Стог сена: ~1000 пучков в одном InstancedMesh (1 draw call).
// Устроен как набор колонок; если убрать пучок снизу, верхние падают вниз.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';

const LAYER_H = 0.4;
const PICK_R = 0.3;
const MAX_CHUNKS = 2400;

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

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// Текстура соломы: много тонких стебельков
function strawTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d9b04a'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    const a = -0.5 + Math.random() * 1.0 + (Math.random() < 0.3 ? 1.4 : 0);
    const len = 20 + Math.random() * 50;
    const l = 45 + Math.random() * 35;
    g.strokeStyle = `hsl(${42 + Math.random() * 10}, ${55 + Math.random() * 30}%, ${l}%)`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class Haystack {
  constructor(scene) {
    const geo = new THREE.DodecahedronGeometry(STACK.chunkSize, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, map: strawTexture() });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_CHUNKS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    // данные пучков (SoA — быстро и без мусора)
    this.x = new Float32Array(MAX_CHUNKS);
    this.z = new Float32Array(MAX_CHUNKS);
    this.y = new Float32Array(MAX_CHUNKS);      // текущая высота
    this.vy = new Float32Array(MAX_CHUNKS);     // скорость падения
    this.quat = new Float32Array(MAX_CHUNKS * 4);
    this.sc = new Float32Array(MAX_CHUNKS * 3);
    this.alive = new Uint8Array(MAX_CHUNKS);
    this.col = new Int32Array(MAX_CHUNKS);

    this.columns = [];
    this.total = 0;
    this.remaining = 0;
    this.falling = new Set();
    this.flying = []; // {id, t, tx, ty, tz, sx, sy, sz}
    this.dirty = false;
    this.seed = 1;
  }

  generate(seed, snapshotCols = null) {
    this.seed = seed;
    const rand = rng(seed);
    const { cell, baseRadius: R, layers } = STACK;
    const n = Math.ceil(R / cell) + 1;
    this.columns = [];
    let id = 0;
    for (let iz = -n; iz <= n; iz++) {
      for (let ix = -n; ix <= n; ix++) {
        const cx = (ix + (iz & 1) * 0.5) * cell;
        const cz = iz * cell * 0.88;
        const d = Math.hypot(cx, cz);
        if (d > R) continue;
        const h = Math.max(1, Math.round(layers * Math.pow(1 - Math.pow(d / R, 2), 0.55)));
        const column = { cx, cz, d, cells: [] };
        const ci = this.columns.length;
        this.columns.push(column);
        for (let l = 0; l < h; l++) {
          if (id >= MAX_CHUNKS) break;
          this.x[id] = cx + (rand() - 0.5) * 0.16;
          this.z[id] = cz + (rand() - 0.5) * 0.16;
          _e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28);
          _q.setFromEuler(_e);
          this.quat.set([_q.x, _q.y, _q.z, _q.w], id * 4);
          const k = 0.85 + rand() * 0.35;
          this.sc.set([k * (1 + rand() * 0.3), k * (0.7 + rand() * 0.2), k * (1 + rand() * 0.3)], id * 3);
          // цвет сена
          _c.setHSL(0.12 + (rand() - 0.5) * 0.04, 0.5 + rand() * 0.3, 0.72 + rand() * 0.18);
          this.mesh.setColorAt(id, _c);
          this.col[id] = ci;
          column.cells.push(id);
          id++;
        }
      }
    }
    this.total = id;
    this.mesh.count = id;
    this.alive.fill(0);
    this.falling.clear();
    this.flying.length = 0;

    if (snapshotCols) {
      // восстановление сохранённого стога
      for (const c of this.columns) c.cells = [];
      for (let ci = 0; ci < snapshotCols.length && ci < this.columns.length; ci++) {
        this.columns[ci].cells = snapshotCols[ci].filter(i => i < id);
      }
    }
    this.remaining = 0;
    for (const c of this.columns) {
      c.cells.forEach((cid, l) => {
        this.alive[cid] = 1;
        this.y[cid] = this.levelY(l);
        this.vy[cid] = 0;
        this.remaining++;
      });
    }
    for (let i = 0; i < id; i++) this.writeMatrix(i);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  levelY(l) { return 0.26 + l * LAYER_H; }

  writeMatrix(id, scaleMul = 1) {
    if (!this.alive[id] && scaleMul === 1) { this.mesh.setMatrixAt(id, ZERO); return; }
    _p.set(this.x[id], this.y[id], this.z[id]);
    _q.fromArray(this.quat, id * 4);
    _s.fromArray(this.sc, id * 3).multiplyScalar(scaleMul);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(id, _m);
  }

  chunkPos(id, out) { return out.set(this.x[id], this.y[id], this.z[id]); }

  // Удалить пучок. flyTo — куда улетает (визуально). Возвращает true при успехе.
  remove(id, flyTo) {
    if (!this.alive[id]) return false;
    this.alive[id] = 0;
    this.remaining--;
    const column = this.columns[this.col[id]];
    const idx = column.cells.indexOf(id);
    if (idx >= 0) {
      column.cells.splice(idx, 1);
      for (let l = idx; l < column.cells.length; l++) this.falling.add(column.cells[l]);
    }
    this.falling.delete(id);
    if (flyTo) {
      this.flying.push({ id, t: 0, sx: this.x[id], sy: this.y[id], sz: this.z[id], tx: flyTo.x, ty: flyTo.y, tz: flyTo.z });
    } else {
      this.mesh.setMatrixAt(id, ZERO);
    }
    this.dirty = true;
    return true;
  }

  // Луч -> ближайший пучок (сфера-тест, быстрее чем по треугольникам)
  raycast(ray) {
    const o = ray.origin, d = ray.direction;
    let best = -1, bestT = Infinity;
    const r2 = PICK_R * PICK_R;
    for (let i = 0; i < this.total; i++) {
      if (!this.alive[i]) continue;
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

  inSphere(c, r, out = []) {
    out.length = 0;
    const r2 = r * r;
    for (let i = 0; i < this.total; i++) {
      if (!this.alive[i]) continue;
      const dx = this.x[i] - c.x, dy = this.y[i] - c.y, dz = this.z[i] - c.z;
      if (dx * dx + dy * dy + dz * dz <= r2) out.push(i);
    }
    // сначала верхние, чтобы гравитация выглядела аккуратно
    out.sort((a, b) => this.y[b] - this.y[a]);
    return out;
  }

  // самая внешняя непустая колонка ближе всего к углу angle (для машины)
  outerColumnNear(angle) {
    let best = null, bestScore = -Infinity;
    for (const c of this.columns) {
      if (!c.cells.length) continue;
      const a = Math.atan2(c.cz, c.cx);
      let da = Math.abs(a - angle); if (da > Math.PI) da = Math.PI * 2 - da;
      const score = c.d * 2 - da * 1.6;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  topY() {
    let m = 0;
    for (const c of this.columns) if (c.cells.length) m = Math.max(m, this.levelY(c.cells.length - 1));
    return m;
  }

  update(dt) {
    if (this.falling.size) {
      for (const id of this.falling) {
        const column = this.columns[this.col[id]];
        const target = this.levelY(column.cells.indexOf(id));
        this.vy[id] += 18 * dt;
        this.y[id] -= this.vy[id] * dt;
        if (this.y[id] <= target) {
          this.y[id] = target; this.vy[id] = 0;
          this.falling.delete(id);
        }
        this.writeMatrix(id);
      }
      this.dirty = true;
    }
    if (this.flying.length) {
      for (let i = this.flying.length - 1; i >= 0; i--) {
        const f = this.flying[i];
        f.t += dt * 3.2;
        const k = Math.min(1, f.t);
        const e = k * k;
        this.x[f.id] = f.sx + (f.tx - f.sx) * e;
        this.y[f.id] = f.sy + (f.ty - f.sy) * e + Math.sin(k * Math.PI) * 0.8;
        this.z[f.id] = f.sz + (f.tz - f.sz) * e;
        if (k >= 1) {
          this.mesh.setMatrixAt(f.id, ZERO);
          this.flying.splice(i, 1);
        } else {
          this.writeMatrix(f.id, 1 - k * 0.7);
        }
      }
      this.dirty = true;
    }
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.dirty = false;
    }
  }

  snapshot() {
    return { seed: this.seed, cols: this.columns.map(c => c.cells.slice()) };
  }
}
