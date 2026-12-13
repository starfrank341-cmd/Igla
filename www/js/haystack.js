// Огромный стог: ~17 тыс. пучков по 10 соломинок.
// Оптимизация: в InstancedMesh попадают только ВИДИМЫЕ (внешние) пучки — внутренние не рисуются вообще.
// Стог устроен колонками на квадратной сетке; если убрать пучок, верхние падают вниз.
import * as THREE from '../vendor/three.module.min.js';
import { STACK } from './config.js';

// До угла между соседними пучками с учётом разброса центров.
const PICK_R = Math.hypot(STACK.cell / 2 + 0.07, STACK.layerH / 2);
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
  const core0 = new THREE.IcosahedronGeometry(radius * 0.8, coreDetail), core = core0.index ? core0.toNonIndexed() : core0; // икосаэдр в r169 уже без индексов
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

// Текстура для дальней оболочки стога: солома + «клубки» (светлые центры, тёмные щели между пучками),
// чтобы издалека сплошная поверхность выглядела как груда пучков.
export function clumpTexture() {
  const base = strawTexture().image;
  const S = base.width;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.drawImage(base, 0, 0);
  const sh = document.createElement('canvas'); sh.width = sh.height = S;
  const h = sh.getContext('2d');
  h.fillStyle = 'rgba(30,18,0,0.42)'; h.fillRect(0, 0, S, S);
  h.globalCompositeOperation = 'destination-out';
  const blobs = [];
  for (let i = 0; i < 46; i++) blobs.push([Math.random() * S, Math.random() * S, 20 + Math.random() * 12]);
  for (const [x, y, r] of blobs) for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) {
    const gr = h.createRadialGradient(x + ox - r * 0.2, y + oy - r * 0.25, r * 0.1, x + ox, y + oy, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    h.fillStyle = gr; h.beginPath(); h.arc(x + ox, y + oy, r, 0, Math.PI * 2); h.fill();
  }
  g.drawImage(sh, 0, 0);
  // блики на «макушках» клубков
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, r] of blobs) for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) {
    const gr = g.createRadialGradient(x + ox - r * 0.3, y + oy - r * 0.35, 1, x + ox - r * 0.3, y + oy - r * 0.35, r * 0.6);
    gr.addColorStop(0, 'rgba(70,55,20,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x + ox - r * 0.3, y + oy - r * 0.35, r * 0.6, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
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

    // пучок стога — клубок из соломинок (детальность зависит от качества графики).
    // Матрицы/цвета всех видимых пучков лежат в this.mtx/this.clr (по слотам), а в сцену попадают
    // только те, что реально в кадре: не за спиной, не на обратной стороне стога (cull()).
    // Ближние — полной моделью (mesh), дальние — упрощённой (meshFar).
    const geo = hayClumpGeometry(STACK.chunkSize, blades, 0, true);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: strawTexture(), vertexColors: true, side: THREE.DoubleSide });
    this.material = mat;
    this.mtx = new Float32Array(this.MAXVIS * 16);
    this.clr = new Float32Array(this.MAXVIS * 3);
    this.mesh = this.makeMesh(geo);
    this.meshFar = this.makeMesh(hayClumpGeometry(STACK.chunkSize, Math.max(3, Math.round(blades / 3)), 0, true));
    this.blades = blades;
    this.lodDist = 24;          // дальше — упрощённые пучки
    this.shellDist = Infinity;  // дальше — только сплошная оболочка (сердцевина)
    this.cullOn = true;
    this.cullCam = { x: 1e9, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
    this.cullT = 0;
    this.cullDirty = true;
    this._frustum = new THREE.Frustum();
    this._cullCamera = new THREE.PerspectiveCamera();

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
    cg.setAttribute('shellY', new THREE.BufferAttribute(new Float32Array(cp.count), 1));
    for (let i = 0; i < cp.count; i++) uv.setXY(i, cp.getX(i) * 0.35, cp.getZ(i) * 0.35);
    // Она же — дальняя «оболочка»: дальше shellDist от камеры пучки не рисуются, а сердцевина в шейдере
    // плавно поднимается до уровня их макушек (так издалека стог — одна поверхность вместо тысяч пучков).
    const coreTex = clumpTexture();
    const coreMat = new THREE.MeshLambertMaterial({ map: coreTex, color: 0xd2b066 });
    this.shellU = { uShell: { value: 1e5 }, uShellK: { value: 1 } };
    coreMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.shellU);
      sh.vertexShader = 'attribute float shellY; uniform float uShell; uniform float uShellK; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        if (shellY > 0.0) {
          vec4 wpS = modelMatrix * vec4(transformed.x, shellY, transformed.z, 1.0);
          float kS = smoothstep(uShell - 5.0, uShell, distance(wpS.xyz, cameraPosition));
          transformed.y = mix(transformed.y, shellY + 0.3 * uShellK, kS);
        }
        vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = objectNormal;`);
      // текстура по мировым координатам с трёх сторон (без растяжения на крутых склонах)
      sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec3 bwS = pow(abs(normalize(vWN)), vec3(4.0)); bwS /= (bwS.x + bwS.y + bwS.z);
        vec3 pS = vWP * 0.345;
        vec4 sampledDiffuseColor = texture2D(map, pS.zy) * bwS.x + texture2D(map, pS.xz) * bwS.y + texture2D(map, pS.xy) * bwS.z;
        diffuseColor *= sampledDiffuseColor;`);
    };
    this.core = new THREE.Mesh(cg, coreMat);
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
    this.gold = new Uint8Array(M);
    this.alive = new Uint8Array(M);
    this.col = new Int32Array(M);
    this.slot = new Int32Array(M).fill(-1);
    this.burn = new Float32Array(M); // 0 — не горит, >0 — время горения
    this.vis = new Int32Array(this.MAXVIS);
    this.visCount = 0;
    this.backing = [];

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

  makeMesh(geometry) {
    const m = new THREE.InstancedMesh(geometry, this.material, this.MAXVIS);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, _c.set(1, 1, 1));
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  // Глубокие выемки открывают больше стенок, чем у целого стога.
  // Расширяем буферы только по необходимости. cull заново заполнит обе модели.
  growVisibility() {
    this.MAXVIS = Math.min(this.MAX, Math.ceil(this.MAXVIS * 1.5));
    const grow = (array, stride) => {
      const next = new array.constructor(this.MAXVIS * stride);
      next.set(array);
      return next;
    };
    this.vis = grow(this.vis, 1);
    this.mtx = grow(this.mtx, 16);
    this.clr = grow(this.clr, 3);
    for (const key of ['mesh', 'meshFar']) {
      const old = this[key];
      this.scene.remove(old);
      old.dispose();
      this[key] = this.makeMesh(old.geometry);
    }
    this.cullDirty = true;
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

  // Для отсечения соседей учитываем только осевшую часть колонки.
  colHeight(ix, iz) { return this.colAt(ix, iz)?.settled ?? 0; }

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
    const goldRand = rng(seed ^ 0x54a21);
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
        const column = { ix, iz, cx, cz, d, firstId: id, capacity: h, cells: [], claimed: false };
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
          this.gold[id] = goldRand() < 0.012 ? 1 : 0;
          this.straws[id] = s;
          this.alive[id] = s > 0 ? 1 : 0;
          this.burn[id] = 0;
          if (s > 0) column.cells.push(id);
          id++;
        }
      }
    }
    this.total = id;
    this.refillDirty = null;
    this.slot.fill(-1);
    this.visCount = 0;
    this.backing.length = 0;
    this.falling.clear();
    this.burning.clear();
    this.fire = null;
    this.firePts.visible = false;
    this.remaining = 0; this.strawsLeft = 0;
    for (const c of this.colList) {
      c.settled = c.cells.length;
      c.cells.forEach((cid, l) => { this.y[cid] = this.levelY(l); this.vy[cid] = 0; this.remaining++; this.strawsLeft += this.straws[cid]; });
    }
    for (const c of this.colList) this.updateColumnVis(c);
    this.coreDirty = true;
    this.cullDirty = true;
  }

  // ---------- видимость ----------
  updateColumnVis(c) {
    const n = c.cells.length;
    const hm = Math.min(this.colHeight(c.ix + 1, c.iz), this.colHeight(c.ix - 1, c.iz), this.colHeight(c.ix, c.iz + 1), this.colHeight(c.ix, c.iz - 1));
    c.firstVisible = Math.max(0, Math.min(hm, n - 1, c.settled));
    for (let l = 0; l < n; l++) this.setVisible(c.cells[l], l >= c.firstVisible);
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
      if (this.visCount >= this.MAXVIS) this.growVisibility();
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
    this.cullDirty = true;
  }

  writeMatrix(id) {
    const s = this.slot[id];
    if (s < 0) return;
    this.chunkMatrix(id).toArray(this.mtx, s * 16);
    this.cullDirty = true;
  }

  chunkMatrix(id) {
    const f = 0.45 + 0.55 * (this.straws[id] / SPC);
    _p.set(this.x[id], this.y[id], this.z[id]);
    _q.fromArray(this.quat, id * 4);
    _s.fromArray(this.sc, id * 3).multiplyScalar(f);
    return _m.compose(_p, _q, _s);
  }

  writeColor(id) {
    const s = this.slot[id];
    if (s < 0) return;
    if (this.gold[id]) _c.setRGB(3.8, 1.65, 0.04);
    else _c.fromArray(this.rgb, id * 3);
    // дешёвое затенение: у земли пучки темнее
    const ao = 0.62 + 0.38 * Math.min(1, (this.y[id] + 0.3) / 3.5);
    _c.multiplyScalar(ao);
    if (this.burn[id] > 0) _c.lerp(BURNT, Math.min(1, this.burn[id] / 1.2));
    _c.toArray(this.clr, s * 3);
    this.cullDirty = true;
  }

  chunkPos(id, out) { return out.set(this.x[id], this.y[id], this.z[id]); }

  // ---------- изменение ----------
  // Взять n соломинок из пучка. Возвращает сколько взято.
  take(id, n) {
    if (!this.alive[id] || n <= 0) return 0;
    const t = Math.min(n, this.straws[id]);
    this.straws[id] -= t;
    this.strawsLeft -= t;
    this.refillDirty?.add(this.col[id]);
    if (this.slot[id] < 0) this.cullDirty = true;
    if (this.straws[id] === 0) {
      this.removeChunk(id);
      this.coreT = 0; // после сбора обновляем срез уже в ближайшем кадре
    } else this.writeMatrix(id);
    return t;
  }

  // Восстанавливаем целые колонки в том же порядке, что при загрузке сохранения.
  refillStep(job, limit) {
    const deadline = performance.now() + 1;
    const cols = this.colList;
    const dirty = this.refillDirty ??= new Set();
    for (let i = 0; i < 192; i++) {
      if (job.index >= limit) {
        if (job.index < cols.length || !dirty.size) break;
      }
      // Подбираем и выемки, сделанные игроком и сеноедами во время разгрузки.
      const index = job.index < cols.length ? job.index++ : dirty.values().next().value;
      dirty.delete(index);
      const c = cols[index];
      const changed = c.cells.length < c.capacity;
      if (changed) c.cells.length = 0;
      for (let id = c.firstId; id < c.firstId + c.capacity; id++) {
        const room = SPC - this.straws[id];
        if (!changed && !room) continue;
        this.straws[id] = SPC;
        this.strawsLeft += room;
        job.added += room;
        if (changed) {
          if (!this.alive[id]) { this.alive[id] = 1; this.remaining++; }
          this.falling.delete(id);
          this.y[id] = this.levelY(c.cells.length);
          this.vy[id] = 0;
          c.cells.push(id);
          this.writeColor(id);
        }
        this.writeMatrix(id);
      }
      if (changed) {
        c.settled = c.cells.length;
        this.updateAround(c);
        this.coreDirty = true;
      }
      if (i % 8 === 7 && performance.now() >= deadline) break;
    }
    return job.index === cols.length && !dirty.size;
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
      c.settled = Math.min(c.settled, idx);
      for (let l = idx; l < c.cells.length; l++) this.falling.add(c.cells[l]);
    }
    this.updateAround(c);
  }

  // ---------- запросы ----------
  raycast(ray) {
    const o = ray.origin, d = ray.direction;
    let best = -1, bestT = Infinity;
    const r2 = PICK_R * PICK_R;
    const count = this.visCount + this.backing.length;
    for (let s = 0; s < count; s++) {
      const i = s < this.visCount ? this.vis[s] : this.backing[s - this.visCount];
      if (!this.alive[i]) continue;
      const lx = this.x[i] - o.x, ly = this.y[i] - o.y, lz = this.z[i] - o.z;
      const t = lx * d.x + ly * d.y + lz * d.z;
      if (t < 0) continue;
      const d2 = lx * lx + ly * ly + lz * lz - t * t;
      if (d2 > r2) continue;
      const th = Math.max(0, t - Math.sqrt(r2 - d2));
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
    const { uv, shellY } = this.core.geometry.attributes;
    const cs = STACK.cell * 0.35;
    const N = this.N, W = this.W;
    for (let iz = -N; iz <= N; iz++) {
      for (let ix = -N; ix <= N; ix++) {
        const c = this.colAt(ix, iz);
        const n = c ? c.cells.length : 0;
        // PlaneGeometry: строки идут от -z к +z после поворота
        const vi = (iz + N) * W + (ix + N);
        // Дальняя оболочка повторяет силуэт. Вблизи отступаем на одну
        // колонку внутрь, чтобы скос между вершиной и дном не закрыл стенку.
        shellY.setX(vi, n ? this.levelY(n - 1) - 0.08 : -0.12);
        const inner = n && Math.min(n, this.colHeight(ix - 1, iz), this.colHeight(ix + 1, iz),
          this.colHeight(ix, iz - 1), this.colHeight(ix, iz + 1));
        const y = inner ? this.levelY(inner - 1) - 0.12 : -0.12;
        pos.setY(vi, y);
        // UV зависит и от высоты — на крутых стенках текстура не растягивается
        uv.setXY(vi, (ix + iz * 0.5) * cs, (iz * 0.5 + y / STACK.cell) * cs);
      }
    }
    pos.needsUpdate = shellY.needsUpdate = true;
    uv.needsUpdate = true;
    this.core.geometry.computeVertexNormals();
  }

  // детальность пучков (число соломинок) — можно менять на ходу при смене качества
  setBlades(blades) {
    if (this.blades === blades) return;
    this.blades = blades;
    this.mesh.geometry.dispose(); this.meshFar.geometry.dispose();
    this.mesh.geometry = hayClumpGeometry(STACK.chunkSize, blades, 0, true);
    this.meshFar.geometry = hayClumpGeometry(STACK.chunkSize, Math.max(3, Math.round(blades / 3)), 0, true);
  }

  setTuftMax(n) { this.tuftMax = Math.min(n, this.tufts.instanceMatrix.count); this.tufts.visible = n > 0; if (!n) this.tufts.count = 0; this.cullDirty = true; }

  // Что из видимых пучков попадает в кадр. Пучок отбрасывается, если он
  //  • вне (расширенного) поля зрения камеры;
  //  • на обратной стороне стога: его открытая сторона смотрит от камеры — его закрывает сам стог
  //    (в щелях всё равно видна «сердцевина», так что ошибка не даёт дыр).
  // Ближние пучки — полной моделью, дальние (> lodDist) — упрощённой; рядом с игроком — «обмотка» (tufts).
  cull(cam, viewer) {
    const W = this.mtx, C = this.clr;
    const A = this.mesh.instanceMatrix.array, AC = this.mesh.instanceColor.array;
    const B = this.meshFar.instanceMatrix.array, BC = this.meshFar.instanceColor.array;
    const T = this.tufts.instanceMatrix.array;
    const doTufts = this.tufts.visible && viewer;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    // расширенная пирамида видимости: камеру можно повернуть, пока не пришёл следующий пересчёт
    const cc = this._cullCamera;
    cc.position.copy(cam.position); cc.quaternion.copy(cam.quaternion);
    cc.fov = Math.min(170, cam.fov + 34); cc.aspect = cam.aspect * 1.25; cc.near = 0.05; cc.far = 600;
    cc.updateMatrixWorld(); cc.updateProjectionMatrix();
    _m.multiplyMatrices(cc.projectionMatrix, cc.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(_m);
    const P = this._frustum.planes;
    const lod2 = this.lodDist * this.lodDist, near2 = 4.5 * 4.5, tuft2 = this.tuftRadius * this.tuftRadius;
    const shellD = this.fire ? Infinity : this.shellDist;   // пока стог горит — только пучки (оболочка не горит)
    const shell2 = shellD * shellD;
    this.shellU.uShell.value = Math.min(1e5, shellD);
    let na = 0, nb = 0, nt = 0;
    const cullOn = this.cullOn;
    for (let s = 0; s < this.visCount; s++) {
      const id = this.vis[s];
      const x = this.x[id], y = this.y[id], z = this.z[id];
      const dx = cx - x, dy = cy - y, dz = cz - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > shell2) continue;   // далеко — вместо пучка видна оболочка
      if (cullOn && d2 > near2) {
        // поле зрения
        let out = false;
        for (let k = 0; k < 6; k++) { const pl = P[k]; if (pl.normal.x * x + pl.normal.y * y + pl.normal.z * z + pl.constant < -0.7) { out = true; break; } }
        if (out) continue;
        // обратная сторона: нормаль открытой стороны пучка — по соседним колонкам
        const c = this.colList[this.col[id]];
        const l = Math.round((y - 0.25) / STACK.layerH);
        // В яме пучок может иметь несколько открытых сторон. Сумма нормалей
        // обнуляется на узких стенках, поэтому проверяем каждую сторону отдельно.
        if (l < c.settled) {
          const limit = -0.55 * Math.sqrt(d2);
          if (!((l === c.cells.length - 1 && dy >= limit) ||
                (dx >= limit && this.colHeight(c.ix + 1, c.iz) <= l) ||
                (-dx >= limit && this.colHeight(c.ix - 1, c.iz) <= l) ||
                (dz >= limit && this.colHeight(c.ix, c.iz + 1) <= l) ||
                (-dz >= limit && this.colHeight(c.ix, c.iz - 1) <= l))) continue;
        }
      }
      const o = s * 16, oc = s * 3;
      if (d2 > lod2) {
        const b = nb * 16; for (let k = 0; k < 16; k++) B[b + k] = W[o + k];
        BC[nb * 3] = C[oc]; BC[nb * 3 + 1] = C[oc + 1]; BC[nb * 3 + 2] = C[oc + 2]; nb++;
      } else {
        const a = na * 16; for (let k = 0; k < 16; k++) A[a + k] = W[o + k];
        AC[na * 3] = C[oc]; AC[na * 3 + 1] = C[oc + 1]; AC[na * 3 + 2] = C[oc + 2]; na++;
      }
      if (doTufts && nt < this.tuftMax) {
        const vx = viewer.x - x, vy = viewer.y - y, vz = viewer.z - z;
        if (vx * vx + vy * vy + vz * vz <= tuft2) {
          // обмотка — тот же пучок без сжатия по оси «соломинок», как раньше
          const f = 0.45 + 0.55 * (this.straws[id] / SPC);
          _p.set(x, y, z); _q.fromArray(this.quat, id * 4); _s.set(f, f, f);
          _m.compose(_p, _q, _s); _m.toArray(T, nt * 16); nt++;
        }
      }
    }
    // Под открытой поверхностью рисуем ещё один слой упрощённых пучков.
    // Луч может попасть в этот слой через щель. В область вил целиком его
    // не включаем, чтобы не вынимать скрытое сено за сплошной стеной.
    this.backing.length = 0;
    this.surfaceDrawn = na + nb;
    const radius = 4;
    const gx = Math.round(cx / STACK.cell), gz = Math.round(cz / STACK.cell);
    const range = Math.ceil(radius / STACK.cell);
    for (let iz = gz - range; iz <= gz + range; iz++) {
      for (let ix = gx - range; ix <= gx + range; ix++) {
        const c = this.colAt(ix, iz);
        if (!c?.firstVisible) continue;
        const horizontal = (c.cx - cx) ** 2 + (c.cz - cz) ** 2;
        if (horizontal > radius * radius) continue;
        const dy = Math.sqrt(radius * radius - horizontal);
        const start = Math.min(c.firstVisible - 1,
          this.colAt(ix + 1, iz)?.firstVisible ?? 0, this.colAt(ix - 1, iz)?.firstVisible ?? 0,
          this.colAt(ix, iz + 1)?.firstVisible ?? 0, this.colAt(ix, iz - 1)?.firstVisible ?? 0);
        const lo = Math.max(start, Math.ceil((cy - 0.25 - dy) / STACK.layerH));
        const hi = Math.min(c.firstVisible - 1, Math.floor((cy - 0.25 + dy) / STACK.layerH));
        for (let l = lo; l <= hi && nb < this.MAXVIS; l++) {
          const id = c.cells[l];
          this.backing.push(id);
          this.chunkMatrix(id).toArray(B, nb * 16);
          _c.fromArray(this.rgb, id * 3).multiplyScalar(0.7).toArray(BC, nb * 3);
          nb++;
        }
      }
    }
    this.mesh.count = na; this.meshFar.count = nb;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
    this.meshFar.instanceMatrix.needsUpdate = this.meshFar.instanceColor.needsUpdate = true;
    if (doTufts) { this.tufts.count = nt; this.tufts.instanceMatrix.needsUpdate = true; }
    const cc2 = this.cullCam, dir = _p.set(0, 0, -1).applyQuaternion(cam.quaternion);
    cc2.x = cx; cc2.y = cy; cc2.z = cz; cc2.dx = dir.x; cc2.dy = dir.y; cc2.dz = dir.z;
    this.cullDirty = false;
    this.lastDrawn = na + nb;
  }

  update(dt, time, viewer, cam) {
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
      for (const c of touched) {
        while (c.settled < c.cells.length && !this.falling.has(c.cells[c.settled])) c.settled++;
        this.updateAround(c);
        this.coreDirty = true;
      }
    }
    this.updateFire(dt, time);
    // сердцевина обновляется не чаще 4 раз в секунду
    this.coreT -= dt;
    if (this.coreDirty && this.coreT <= 0) { this.coreT = 0.25; this.coreDirty = false; this.updateCore(); }
    // пересчёт того, что в кадре: при изменениях, сдвиге/повороте камеры и просто раз в 0.4 с
    if (cam) {
      this.cullT -= dt;
      const q = this.cullCam, dir = _p.set(0, 0, -1).applyQuaternion(cam.quaternion);
      const moved = (cam.position.x - q.x) ** 2 + (cam.position.y - q.y) ** 2 + (cam.position.z - q.z) ** 2 > 0.36;
      const turned = dir.x * q.dx + dir.y * q.dy + dir.z * q.dz < 0.985; // ~10°
      if (this.cullDirty || moved || turned || this.cullT <= 0) { this.cullT = 0.4; this.cull(cam, viewer); }
    }
  }

  snapshot() {
    const a = new Array(this.total);
    for (let i = 0; i < this.total; i++) a[i] = this.alive[i] ? String.fromCharCode(64 + this.straws[i]) : '0';
    return a.join('');
  }
}
