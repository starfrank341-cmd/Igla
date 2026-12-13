// Конвейер с автоподстройкой под соседей.
// Каждая клетка смотрит на соседние ленты и решает, какой она формы:
//  • прямая — вход сзади (или никакого входа);
//  • поворот — вход сбоку: лента изогнута дугой, внешние стенки закрыты, тюки едут по дуге;
//  • стенки ставятся на всех сторонах, где нет соседа; где лента/скупка/гараж примыкает — проём;
//  • в конце линии без приёмника — торцевой упор.
// Локальная система клетки: направление движения — +X, «лево» — −Z, «право» — +Z.
import * as THREE from '../vendor/three.module.min.js';
import { DIRS } from './config.js';

export const BELT_Y = 0.42;
// во что лента может упираться открытым концом (принимает товар)
const ACCEPTS = new Set(['conveyor', 'splitter', 'seller', 'coop', 'barn', 'mill', 'bakery', 'dairy']);
const HW = 0.45; // от центра клетки до стенки

function colorMerge(parts) {
  const pos = [], nrm = [], col = [], uv = [];
  const c = new THREE.Color();
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    c.set(color);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      col.push(c.r, c.g, c.b); uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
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
const BLUE = 0x2f5f99, DARK = 0x22303c, STEEL = 0x9aa4ae, YELLOW = 0xf0b020;

// основание: короб под лентой во всю клетку, ножки, распорки
function baseGeometry() {
  const p = [];
  p.push({ geo: new THREE.BoxGeometry(1.0, 0.1, 2 * HW), color: DARK, m: M4(0, 0.34, 0) });
  for (const x of [-0.36, 0.36]) for (const z of [-0.38, 0.38]) {
    p.push({ geo: new THREE.BoxGeometry(0.06, 0.3, 0.06), color: DARK, m: M4(x, 0.15, z) });
    p.push({ geo: new THREE.BoxGeometry(0.13, 0.025, 0.13), color: DARK, m: M4(x, 0.012, z) });
  }
  p.push({ geo: new THREE.BoxGeometry(0.72, 0.04, 0.04), color: DARK, m: M4(0, 0.12, -0.38) });
  p.push({ geo: new THREE.BoxGeometry(0.72, 0.04, 0.04), color: DARK, m: M4(0, 0.12, 0.38) });
  return colorMerge(p);
}

// стенка-борт длиной 1 вдоль X (ставится на край клетки); выступает на 0.025 за край — стыки закрываются
function wallGeometry(len = 1.05) {
  return colorMerge([
    { geo: new THREE.BoxGeometry(len, 0.17, 0.05), color: BLUE, m: M4(0, 0.425, 0) },
    { geo: new THREE.BoxGeometry(len, 0.03, 0.075), color: YELLOW, m: M4(0, 0.525, 0) },
  ]);
}

// ролик на открытом конце прямой секции
function rollerGeometry() {
  return colorMerge([{ geo: new THREE.CylinderGeometry(0.05, 0.05, 2 * HW - 0.04, 12), color: STEEL, m: M4(0, BELT_Y - 0.04, 0, Math.PI / 2) }]);
}

// стойка во внутреннем углу поворота
function postGeometry() {
  return colorMerge([
    { geo: new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), color: BLUE, m: M4(0, 0.43, 0) },
    { geo: new THREE.CylinderGeometry(0.065, 0.065, 0.03, 10), color: YELLOW, m: M4(0, 0.535, 0) },
  ]);
}

// прямая лента
function straightBeltGeometry() {
  const g = new THREE.PlaneGeometry(1, 2 * HW - 0.08);
  g.rotateX(-Math.PI / 2); g.translate(0, BELT_Y, 0);
  return g;
}

// лента-дуга для поворота направо (вход с −Z… канон: движение +Z → +X), центр дуги — угол (+0.5, −0.5)
function cornerBeltGeometry() {
  const segs = 14, r0 = 0.08, r1 = 0.92;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const th = (i / segs) * Math.PI / 2;
    for (const [k, r] of [[0, r0], [1, r1]]) {
      pos.push(0.5 - r * Math.cos(th), BELT_Y, -0.5 + r * Math.sin(th));
      uv.push(th * 0.5, k);
    }
  }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // нормали вверх независимо от зеркала
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _ml = new THREE.Matrix4();

// одна прямая клетка (для «чертежа» при стройке): [{geo, m}] в локальных координатах клетки
export function conveyorPieceParts() {
  return [
    { geo: baseGeometry() },
    { geo: wallGeometry(), m: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, HW) },
    { geo: wallGeometry(), m: new THREE.Matrix4().setPosition(0, 0, -HW) },
    { geo: straightBeltGeometry() },
    { geo: rollerGeometry(), m: new THREE.Matrix4().makeTranslation(-0.47, 0, 0) },
    { geo: rollerGeometry(), m: new THREE.Matrix4().makeTranslation(0.47, 0, 0) },
  ];
}

export class ConveyorMeshes {
  constructor(scene, beltTex, max = 1500) {
    const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mk = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
    this.base = mk(baseGeometry(), vc, max);
    this.walls = mk(wallGeometry(), vc, max * 4);
    this.rollers = mk(rollerGeometry(), vc, max * 2);
    this.posts = mk(postGeometry(), vc, max);
    const beltMat = new THREE.MeshLambertMaterial({ map: beltTex, side: THREE.DoubleSide });
    this.belts = mk(straightBeltGeometry(), beltMat, max);
    this.cornerBelts = mk(cornerBeltGeometry(), beltMat, max);
    // зеркальный поворот — отдельная геометрия (отрицательный масштаб у инстансов ломает освещение)
    const mg = cornerBeltGeometry();
    mg.scale(1, 1, -1);
    const idx = mg.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    this.cornerBeltsM = mk(mg, beltMat, max);
  }

  // мировая матрица клетки (поворот dir + зеркало для левого поворота)
  static cellMatrix(c, out = new THREE.Matrix4()) {
    _q.setFromAxisAngle(_up, -c.dir * Math.PI / 2);
    out.compose(_p.set(c.x, 0, c.z), _q, _s.set(1, 1, 1));
    return out;
  }

  rebuild(conveyors) {
    let nb = 0, nw = 0, nr = 0, np = 0, ns = 0, nc = 0, nm = 0;
    const put = (mesh, i, local) => { _m.multiplyMatrices(_ml, local); mesh.setMatrixAt(i, _m); };
    const L = new THREE.Matrix4();
    for (const c of conveyors) {
      ConveyorMeshes.cellMatrix(c, _ml);
      put(this.base, nb++, L.identity());
      // стенки по сторонам: локально 0 = вперёд (+X), 1 = право (+Z), 2 = назад, 3 = лево (−Z)
      for (let s = 0; s < 4; s++) {
        if (c.open[s]) continue;
        const ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][s];
        const nx = [1, 0, -1, 0][s], nz = [0, 1, 0, -1][s] * (c.mirror ? -1 : 1);
        L.makeRotationY(ang + Math.PI / 2); // стенка вдоль X → поворачиваем вдоль края
        L.setPosition(nx * HW, 0, nz * HW);
        put(this.walls, nw++, L);
      }
      if (c.shape === 'corner') {
        L.makeTranslation(HW, 0, c.mirror ? HW : -HW); put(this.posts, np++, L);
        if (c.mirror) put(this.cornerBeltsM, nm++, L.identity()); else put(this.cornerBelts, nc++, L.identity());
      } else {
        put(this.belts, ns++, L.identity());
        for (const x of [-0.47, 0.47]) { L.makeTranslation(x, 0, 0); put(this.rollers, nr++, L); }
      }
    }
    for (const [m, n] of [[this.base, nb], [this.walls, nw], [this.rollers, nr], [this.posts, np], [this.belts, ns], [this.cornerBelts, nc], [this.cornerBeltsM, nm]]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
    }
  }
}

// Определить форму каждой клетки по соседям. at(x,z) → постройка в клетке.
export function classify(conveyors, at, isFeederDock) {
  for (const c of conveyors) {
    const [dx, dz] = DIRS[c.dir];
    const right = DIRS[(c.dir + 1) % 4], left = DIRS[(c.dir + 3) % 4];
    const feeds = n => n && n.type === 'conveyor' && n !== c && n.x + DIRS[n.dir][0] === c.x && n.z + DIRS[n.dir][1] === c.z;
    const back = at(c.x - dx, c.z - dz), rn = at(c.x + right[0], c.z + right[1]), ln = at(c.x + left[0], c.z + left[1]);
    const front = at(c.x + dx, c.z + dz);
    c.open = [false, false, false, false];
    c.shape = 'straight'; c.mirror = false;
    if (back?.type === 'splitter' || feeds(back)) c.open[2] = true;
    else if (feeds(ln) && !feeds(rn)) { c.shape = 'corner'; c.mirror = false; }  // вход слева → поворот направо… канон
    else if (feeds(rn) && !feeds(ln)) { c.shape = 'corner'; c.mirror = true; }
    // боковые входы (ответвления) и гаражи — проёмы
    if (feeds(ln) || isFeederDock(ln, c)) c.open[3] = true;
    if (feeds(rn) || isFeederDock(rn, c)) c.open[1] = true;
    if (c.shape === 'straight' && isFeederDock(back, c)) c.open[2] = true;
    // поворот: вход открыт, задняя и внешняя стенки закрыты
    if (c.shape === 'corner') { c.open[2] = false; if (c.mirror) { c.open[1] = true; } else { c.open[3] = true; } }
    // в зеркальной клетке локальные «право/лево» меняются местами
    if (c.mirror) { const t = c.open[1]; c.open[1] = c.open[3]; c.open[3] = t; }
    c.open[0] = !!front && ACCEPTS.has(front.type);
    c.toSeller = !!front && front.type === 'seller';
  }
}

// позиция и курс тюка на клетке при параметре p∈[0,1] (в мировых координатах)
const _v = new THREE.Vector3(), _t = new THREE.Vector3();
export function itemPose(c, p, outPos) {
  let lx, lz, tx, tz;
  if (c.shape === 'corner') {
    const th = Math.min(1, Math.max(0, p)) * Math.PI / 2;
    lx = 0.5 - 0.5 * Math.cos(th); lz = -0.5 + 0.5 * Math.sin(th);
    tx = Math.sin(th); tz = Math.cos(th);
  } else {
    lx = p - 0.5; lz = 0; tx = 1; tz = 0;
  }
  if (c.mirror) { lz = -lz; tz = -tz; }
  const a = c.dir * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
  // поворот локальной точки: X → DIRS[dir], Z → DIRS[dir+1]
  outPos.set(c.x + lx * ca - lz * sa, BELT_Y, c.z + lx * sa + lz * ca);
  return Math.atan2(tx * sa + tz * ca, tx * ca - tz * sa); // курс в мировой XZ
}
export const pathLength = c => (c.shape === 'corner' ? Math.PI / 4 : 1);
