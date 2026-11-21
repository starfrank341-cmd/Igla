// Ферма, этап 2: животные. Курятник (куры несут яйца) и коровник (коровы дают молоко).
// Животные едят солому из кормушки: её кладёт игрок (нажать с соломой в корзине) или привозит конвейер.
// Производство идёт по реальному времени (как рост грядок) — и пока игра закрыта.
// Модели: статичные части склеиваются (bake.js), куры и коровы — InstancedMesh на постройку (1–2 вызова отрисовки).
import * as THREE from '../vendor/three.module.min.js';
import { hayClumpGeometry, hayClumpMaterial } from './haystack.js';

// ---------- баланс ----------
// period — секунд на 1 продукт для ОДНОГО животного (несколько животных — быстрее), cost — соломинок на продукт,
// cap — сколько продукции копится, feedCap — вместимость кормушки, mult — продукт дороже съеденной соломы во столько раз
export const LIVESTOCK = {
  coop: { product: 'egg', name: 'Яйца', one: 'яйцо', icon: '🥚', period: 30, cost: 5, cap: 40, feedCap: 800, mult: 6 },
  barn: { product: 'milk', name: 'Молоко', one: 'бидон молока', icon: '🥛', period: 60, cost: 20, cap: 20, feedCap: 2400, mult: 7 },
};
// цена продукта = cost × mult × цена соломы: кормить животных в 6–7 раз выгоднее, чем продавать ту же солому
export const GOODS = { egg: { icon: '🥚', name: 'Яйца', cost: 5, mult: 6 }, milk: { icon: '🥛', name: 'Молоко', cost: 20, mult: 7 } };

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const rnd = (a, b) => a + Math.random() * (b - a);
function hash(a, b, c = 0) { const h = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); }

// слить заготовки; color — число или функция (x, y, z) → hex (для пятен коровы)
function merge(parts) {
  const pos = [], nrm = [], col = [];
  const _v = new THREE.Vector3();
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal;
    if (typeof color !== 'function') _c.set(color);
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      if (typeof color === 'function') _c.set(color(P.getX(i), P.getY(i), P.getZ(i)));
      col.push(_c.r, _c.g, _c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
function capsule(A, B, r, color, segs = 10) {
  const d = new THREE.Vector3().subVectors(B, A), len = d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, segs);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return { geo: g, color, m: new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, V(1, 1, 1)) };
}

// ---------- курица (смотрит по +X), ~0.45 м ----------
export function henGeometry() {
  const W = 0xf4efe4, W2 = 0xe6dccb, R = 0xd42a2a, Y = 0xf0a020;
  return merge([
    { geo: new THREE.SphereGeometry(0.15, 12, 9), color: W, m: M(0, 0.25, 0, 0, 0, -0.15, 1.3, 1, 0.92) },        // тело
    { geo: new THREE.SphereGeometry(0.1, 10, 8), color: W2, m: M(-0.04, 0.27, 0.11, 0, 0, -0.3, 1.4, 0.8, 0.45) }, // крылья
    { geo: new THREE.SphereGeometry(0.1, 10, 8), color: W2, m: M(-0.04, 0.27, -0.11, 0, 0, -0.3, 1.4, 0.8, 0.45) },
    { geo: new THREE.ConeGeometry(0.085, 0.17, 7), color: W2, m: M(-0.19, 0.35, 0, 0, 0, 0.75) },                 // хвост
    { geo: new THREE.SphereGeometry(0.08, 10, 8), color: W, m: M(0.15, 0.4, 0) },                                  // голова
    { geo: new THREE.BoxGeometry(0.075, 0.06, 0.018), color: R, m: M(0.15, 0.49, 0) },                             // гребешок
    { geo: new THREE.SphereGeometry(0.022, 6, 5), color: R, m: M(0.205, 0.355, 0, 0, 0, 0, 0.8, 1.3, 0.8) },       // бородка
    { geo: new THREE.ConeGeometry(0.022, 0.06, 5), color: Y, m: M(0.245, 0.4, 0, 0, 0, -Math.PI / 2) },           // клюв
    { geo: new THREE.SphereGeometry(0.011, 5, 4), color: 0x111111, m: M(0.205, 0.415, 0.05) },                    // глаза
    { geo: new THREE.SphereGeometry(0.011, 5, 4), color: 0x111111, m: M(0.205, 0.415, -0.05) },
    capsule(V(0.01, 0.15, 0.045), V(0.02, 0.02, 0.045), 0.011, Y, 5),                                             // лапки
    capsule(V(0.01, 0.15, -0.045), V(0.02, 0.02, -0.045), 0.011, Y, 5),
    { geo: new THREE.BoxGeometry(0.07, 0.008, 0.035), color: Y, m: M(0.04, 0.006, 0.045) },
    { geo: new THREE.BoxGeometry(0.07, 0.008, 0.035), color: Y, m: M(0.04, 0.006, -0.045) },
  ]);
}

// ---------- корова (смотрит по +X) ----------
// Гладкие формы: туловище, шея и ноги — параметрические «трубки» (одна поверхность без швов),
// голова — из сглаженных эллипсоидов. Части, которые двигаются, — отдельные InstancedMesh:
// туловище, шея (опускается), голова (кивает), передние и задние ноги (шагают), хвост (машет).
// Пятна голштинской масти рисует шейдер по координатам модели (чёткие края, у каждой коровы свои):
// вершины, окрашенные в «маркер» COW_SPOT, получают пятна; остальные — свой цвет.
const COW_SPOT = 0xff00ff, COW_W = 0xf2eee6, COW_B = 0x1c1a19, PINK = 0xe9b3a8, HOOF = 0x1e1916;
const NB = V(0.46, 0.76, 0);        // основание шеи (шарнир) в координатах туловища
const NE = V(0.47, 0.2, 0);         // затылок — шарнир головы (в координатах шеи)
const LEG_F = [V(0.4, 0.72, 0.105), V(0.4, 0.72, -0.105)];     // локти (передние ноги)
const LEG_R = [V(-0.45, 0.78, 0.105), V(-0.45, 0.78, -0.105)]; // тазобедренные (задние)
const TAIL = V(-0.67, 0.95, 0);
const gauss = (u, c, w) => Math.exp(-((u - c) * (u - c)) / (w * w));
// плавная кривая по точкам [[x, y], ...] (Catmull-Rom), x — по возрастанию
function spline(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  const n = pts.length;
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0; while (x > pts[i + 1][0]) i++;
  const p0 = pts[Math.max(0, i - 1)][1], p1 = pts[i][1], p2 = pts[i + 1][1], p3 = pts[Math.min(n - 1, i + 2)][1];
  const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]), t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// трубка: fn(u, v) → точка (u∈[0,1] вдоль, v∈[0,2π) вокруг); торцы закрыты; нормали — общие у соседних граней (без швов)
function tube(fn, U, Vn, colorFn) {
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (let i = 0; i <= U; i++) {
    const u = i / U;
    for (let j = 0; j < Vn; j++) {
      const v = j / Vn * Math.PI * 2, p = fn(u, v);
      pos.push(p.x, p.y, p.z); c.set(colorFn(u, v)); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < Vn; j++) {
    const a = i * Vn + j, b = i * Vn + (j + 1) % Vn, cc = (i + 1) * Vn + j, d = (i + 1) * Vn + (j + 1) % Vn;
    idx.push(a, b, cc, b, d, cc);
  }
  for (const [ring, flip] of [[0, true], [U, false]]) {      // торцы: веер из центра кольца
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < Vn; j++) { const k = (ring * Vn + j) * 3; cx += pos[k]; cy += pos[k + 1]; cz += pos[k + 2]; }
    const ci = pos.length / 3;
    pos.push(cx / Vn, cy / Vn, cz / Vn); col.push(col[ring * Vn * 3], col[ring * Vn * 3 + 1], col[ring * Vn * 3 + 2]);
    for (let j = 0; j < Vn; j++) { const a = ring * Vn + j, b = ring * Vn + (j + 1) % Vn; if (flip) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // нормали должны смотреть наружу: проверяем на среднем кольце
  const mid = (U >> 1) * Vn, P = g.attributes.position, N = g.attributes.normal;
  let ax = 0, ay = 0, az = 0;
  for (let j = 0; j < Vn; j++) { ax += P.getX(mid + j); ay += P.getY(mid + j); az += P.getZ(mid + j); }
  const out = (P.getX(mid) - ax / Vn) * N.getX(mid) + (P.getY(mid) - ay / Vn) * N.getY(mid) + (P.getZ(mid) - az / Vn) * N.getZ(mid);
  if (out < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
// конечность вдоль сглаженной ломаной в плоскости XY: knots [[x, y, радиус], ...]; kz — сплюснутость сечения
function limb(knots, colorFn, U = 22, Vn = 14, kz = 1) {
  const curve = new THREE.CatmullRomCurve3(knots.map(k => V(k[0], k[1], 0)), false, 'centripetal');
  const rAt = u => {
    const f = u * (knots.length - 1), i = Math.min(knots.length - 2, Math.floor(f)), t = f - i, s = t * t * (3 - 2 * t);
    return knots[i][2] * (1 - s) + knots[i + 1][2] * s;
  };
  const p = new THREE.Vector3(), T = new THREE.Vector3();
  return tube((u, v) => {
    curve.getPoint(u, p); curve.getTangent(u, T);
    const r = rAt(u);
    return V(p.x - T.y * Math.cos(v) * r, p.y + T.x * Math.cos(v) * r, Math.sin(v) * r * kz);
  }, U, Vn, colorFn);
}

// туловище: «ящик» с округлыми углами (суперэллипс) — прямая линия спины, глубокая грудь, брюхо,
// подтянутый пах перед вымем, выступающие маклоки и седалищные бугры, узкая холка
const TOP = [[-0.72, 0.91], [-0.64, 0.95], [-0.45, 0.985], [-0.2, 0.965], [0.1, 0.975], [0.38, 1.0], [0.55, 0.95], [0.64, 0.82]];
const BOT = [[-0.72, 0.78], [-0.62, 0.66], [-0.45, 0.6], [-0.25, 0.5], [-0.05, 0.45], [0.2, 0.47], [0.45, 0.5], [0.6, 0.58], [0.64, 0.68]];
const WID = [[-0.72, 0.1], [-0.6, 0.17], [-0.45, 0.22], [-0.2, 0.25], [0.05, 0.26], [0.3, 0.23], [0.5, 0.19], [0.64, 0.1]];
const RIDGE = [[-0.72, 0.2], [-0.45, 0.12], [-0.2, 0.3], [0.2, 0.45], [0.45, 0.62], [0.64, 0.5]];   // насколько верх уже боков
export function cowBodyGeometry() {
  const X0 = -0.74, X1 = 0.66;
  const body = tube((u, v) => {
    const x = X0 + (X1 - X0) * u;
    const e = u < 0.5 ? Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.22) : Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.3);   // сзади — почти плоско
    const c = Math.cos(v), sn = Math.sin(v), n = 2.6;
    const sx = Math.sign(c) * Math.pow(Math.abs(c), 2 / n), sy = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
    const top = spline(TOP, x), bot = spline(BOT, x), mid = (top + bot) / 2, half = (top - bot) / 2;
    let z = spline(WID, x) * sx * e * (1 - spline(RIDGE, x) * Math.pow(Math.max(0, sy), 3));
    let y = mid + half * sy * (0.25 + 0.75 * e);
    // маклоки (крестец) и седалищные бугры — бугорки по углам зада
    const hook = 0.035 * gauss(x, -0.45, 0.07) * Math.max(0, sy) * Math.abs(sx);
    y += hook; z += Math.sign(z) * hook * 0.8;
    z += Math.sign(z) * 0.02 * gauss(x, -0.66, 0.04) * Math.max(0, sy);
    return V(x, y, z);
  }, 36, 22, () => COW_SPOT);
  const parts = [{ geo: body, color: null }];
  // большое вымя между задними ногами, четыре соска
  parts.push({ geo: new THREE.SphereGeometry(0.13, 14, 10), color: PINK, m: M(-0.37, 0.555, 0, 0, 0, 0.15, 1.25, 0.85, 1.0) });
  parts.push({ geo: new THREE.SphereGeometry(0.1, 12, 8), color: PINK, m: M(-0.49, 0.62, 0, 0, 0, 0.6, 1.1, 0.9, 0.85) });       // крепление вымени сзади
  for (const [x, z] of [[-0.44, 0.055], [-0.44, -0.055], [-0.3, 0.055], [-0.3, -0.055]]) parts.push(capsule(V(x, 0.48, z), V(x, 0.41, z), 0.014, PINK, 5));
  return mergeKeep(parts);
}
// шея: высокая и плоская по бокам, у основания широкая; снизу — складка подгрудка
export function cowNeckGeometry() {
  // основание уходит глубоко в туловище и сужается — при наклоне шеи над холкой ничего не торчит
  const neck = limb([[-0.22, -0.1, 0.05], [-0.06, -0.03, 0.17], [0.14, 0.06, 0.16], [0.36, 0.17, 0.113], [0.49, 0.21, 0.098]], () => COW_SPOT, 12, 14, 0.6);
  return mergeKeep([{ geo: neck, color: null }]);
}
// голова: длинная морда вперёд-вниз, широкий лоб, большие уши в стороны, розовый нос; без рогов (как у голштинок)
export function cowHeadGeometry() {
  const head = limb([[-0.03, 0.02, 0.085], [0.05, -0.02, 0.112], [0.11, -0.085, 0.096], [0.155, -0.15, 0.082], [0.19, -0.2, 0.078], [0.21, -0.23, 0.05]],
    u => u > 0.82 ? PINK : COW_SPOT, 16, 14, 0.95);
  const parts = [{ geo: head, color: null }];
  parts.push({ geo: new THREE.SphereGeometry(0.078, 12, 9), color: PINK, m: M(0.19, -0.215, 0, 0, 0, -0.75, 0.78, 0.84, 1.14) });      // нос
  for (const s of [1, -1]) {
    parts.push({ geo: new THREE.SphereGeometry(0.016, 8, 6), color: 0x5a2c2c, m: M(0.243, -0.196, s * 0.037, 0, 0, 0, 0.9, 1.3, 0.8) });  // ноздри
    parts.push({ geo: new THREE.SphereGeometry(0.025, 8, 6), color: 0x120f0d, m: M(0.07, -0.02, s * 0.097) });                         // глаза
    parts.push({ geo: new THREE.SphereGeometry(0.0065, 6, 5), color: 0xffffff, m: M(0.083, -0.009, s * 0.115) });                       // блик
    parts.push({ geo: new THREE.SphereGeometry(0.03, 8, 5), color: COW_SPOT, m: M(0.066, -0.008, s * 0.091, 0, 0, 0, 1.3, 0.5, 0.9) });  // надбровье
    // уши: широкие, торчат в стороны чуть вниз, раковиной вперёд
    parts.push({ geo: new THREE.SphereGeometry(1, 12, 8), color: COW_B, m: M(-0.01, 0.01, s * 0.2, s * 0.3, 0, 0.2, 0.022, 0.048, 0.115) });
    parts.push({ geo: new THREE.SphereGeometry(1, 10, 6), color: 0xcfa79c, m: M(0.003, 0.008, s * 0.205, s * 0.3, 0, 0.2, 0.01, 0.034, 0.09) });
  }
  parts.push({ geo: new THREE.SphereGeometry(0.05, 8, 6), color: COW_SPOT, m: M(0.0, 0.065, 0, 0, 0, 0.3, 1.2, 0.5, 1.4) });   // затылочный гребень
  return mergeKeep(parts);
}
// ноги: длинные и сухие; копыта раздвоенные, сзади — рудиментарные пальцы
function legGeometry(knots, hoofTop, hoofBot, hx) {
  const leg = limb(knots, u => u < 0.36 ? COW_SPOT : COW_W, 20, 10);
  const parts = [{ geo: leg, color: null }];
  const h = hoofTop - hoofBot, my = (hoofTop + hoofBot) / 2;
  for (const s of [1, -1]) parts.push({ geo: new THREE.CylinderGeometry(0.026, 0.034, h, 8), color: HOOF, m: M(hx + 0.008, my, s * 0.021, 0, 0, -0.18, 1.2, 1, 0.82) });
  return mergeKeep(parts);
}
export const cowFrontLegGeometry = () => legGeometry([[0, 0.12, 0.02], [0, 0.05, 0.072], [0.005, -0.14, 0.07], [0.012, -0.38, 0.044], [0.014, -0.42, 0.048], [0.01, -0.6, 0.032], [0.014, -0.635, 0.037], [0.036, -0.67, 0.03]], -0.665, -0.72, 0.043);
export const cowRearLegGeometry = () => legGeometry([[0, 0.1, 0.02], [0, 0.03, 0.095], [0.0, -0.14, 0.078], [-0.05, -0.27, 0.054], [-0.1, -0.36, 0.05], [-0.085, -0.42, 0.04], [-0.062, -0.64, 0.032], [-0.058, -0.68, 0.037], [-0.035, -0.715, 0.03]], -0.71, -0.78, -0.027);
// хвост: от крестца вниз до скакательного сустава, кисточка
export function cowTailGeometry() {
  const t = limb([[0, 0, 0.038], [-0.04, -0.02, 0.03], [-0.065, -0.12, 0.02], [-0.07, -0.32, 0.014], [-0.07, -0.48, 0.012]], () => COW_SPOT, 14, 6);
  // кисточка — веретено из волос, а не конус
  const tuft = limb([[-0.07, -0.46, 0.012], [-0.07, -0.5, 0.032], [-0.07, -0.57, 0.026], [-0.07, -0.62, 0.006]], () => COW_B, 8, 8);
  return mergeKeep([{ geo: t, color: null }, { geo: tuft, color: null }]);
}
// как merge(), но color: null — оставить цвета вершин заготовки; нормали не пересчитываются
function mergeKeep(parts) {
  const pos = [], nrm = [], col = [];
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
    if (color !== null) _c.set(color);
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i));
      if (color === null) col.push(C.getX(i), C.getY(i), C.getZ(i)); else col.push(_c.r, _c.g, _c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
// материал коровы: пятна по 3D-шуму (fbm) с мягким сглаженным краем; у каждой коровы (gl_InstanceID) свой рисунок
let _cowMat = null;
export function cowMaterial() {
  if (_cowMat) return _cowMat;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vCowP;\nvarying float vCowSeed;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCowP = position;
      #ifdef USE_INSTANCING
        vCowSeed = float(gl_InstanceID) * 7.31;
      #else
        vCowSeed = 0.0;
      #endif`);
    sh.fragmentShader = `varying vec3 vCowP;
varying float vCowSeed;
float cowH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cowN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cowH(i), cowH(i + vec3(1,0,0)), f.x), mix(cowH(i + vec3(0,1,0)), cowH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cowH(i + vec3(0,0,1)), cowH(i + vec3(1,0,1)), f.x), mix(cowH(i + vec3(0,1,1)), cowH(i + vec3(1,1,1)), f.x), f.y), f.z);
}
` + sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 cowC = vColor;
      // маркер-пурпур → пятнистая шкура; на границе с белым цвет плавно смешан — восстанавливаем долю маркера по зелёному
      float cowFam = step(0.8, cowC.r) * step(0.7, cowC.b);
      float cowSpot = cowFam * clamp(1.0 - cowC.g / 0.855, 0.0, 1.0);
      cowC = mix(cowC, vec3(0.888, 0.855, 0.79), cowFam);
      vec3 cq = vCowP * 2.6 + vec3(vCowSeed, vCowSeed * 0.37, vCowSeed * 1.71);
      float cn = cowN(cq) * 0.62 + cowN(cq * 2.3 + 11.0) * 0.27 + cowN(cq * 5.2 + 3.0) * 0.11;
      float cw = fwidth(cn) * 1.3 + 0.004;
      float cblk = smoothstep(0.55 - cw, 0.55 + cw, cn);
      vec3 cowHide = mix(vec3(0.86, 0.83, 0.77), vec3(0.016, 0.014, 0.013), cblk);
      diffuseColor.rgb *= mix(cowC, cowHide, cowSpot);`);
  };
  m.customProgramCacheKey = () => 'cowSpots2';
  return (_cowMat = m);
}

// ---------- статусная табличка над постройкой (рисуется на canvas, иконки — векторные) ----------
function drawEgg(g, x, y, s) { g.fillStyle = '#f6ecd8'; g.beginPath(); g.ellipse(x, y, s * 0.36, s * 0.48, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(120,90,50,.6)'; g.lineWidth = 2; g.stroke(); }
function drawMilk(g, x, y, s) {
  g.fillStyle = '#e8edf0'; g.strokeStyle = 'rgba(60,70,80,.7)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x - s * 0.28, y + s * 0.48); g.lineTo(x - s * 0.3, y - s * 0.1); g.lineTo(x - s * 0.16, y - s * 0.3); g.lineTo(x - s * 0.16, y - s * 0.46);
  g.lineTo(x + s * 0.16, y - s * 0.46); g.lineTo(x + s * 0.16, y - s * 0.3); g.lineTo(x + s * 0.3, y - s * 0.1); g.lineTo(x + s * 0.28, y + s * 0.48); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#9aa8b2'; g.fillRect(x - s * 0.2, y - s * 0.5, s * 0.4, s * 0.08);
}
function drawHay(g, x, y, s) { g.strokeStyle = '#e2b84a'; g.lineWidth = 3; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + i * s * 0.08, y + s * 0.4); g.lineTo(x + i * s * 0.18, y - s * 0.4); g.stroke(); } g.fillStyle = '#b5852c'; g.fillRect(x - s * 0.22, y, s * 0.44, s * 0.1); }

function makeSign() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.15, 0.5, 1);
  sp.userData = { c, tex, key: '' };
  return sp;
}
function drawSign(sp, kind, prod, cap, feed, feedCap, hungry) {
  const key = `${kind}|${prod}|${Math.round(feed / feedCap * 20)}|${hungry}`;
  if (sp.userData.key === key) return;
  sp.userData.key = key;
  const { c, tex } = sp.userData, g = c.getContext('2d');
  g.clearRect(0, 0, 256, 112);
  // дощечка
  const r = 18;
  g.fillStyle = 'rgba(30,21,14,.88)'; g.strokeStyle = '#5a4430'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(4, 4, 248, 104, r); g.fill(); g.stroke();
  // продукция
  (kind === 'coop' ? drawEgg : drawMilk)(g, 38, 38, 46);
  g.fillStyle = prod >= cap ? '#ffd36a' : '#f1e4c6';
  g.font = '900 36px Rubik, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(`${prod}`, 70, 40);
  g.fillStyle = '#c4ae86'; g.font = '700 22px Rubik, sans-serif';
  g.fillText(prod >= cap ? 'полно' : `/ ${cap}`, 70 + g.measureText(`${prod}`).width * 1.6 + 8, 42);
  // корм
  drawHay(g, 38, 82, 34);
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(66, 72, 170, 20, 10); g.fill();
  const k = Math.max(0, Math.min(1, feed / feedCap));
  if (k > 0) { g.fillStyle = hungry ? '#c9542a' : '#d9a441'; g.beginPath(); g.roundRect(66, 72, Math.max(20, 170 * k), 20, 10); g.fill(); }
  if (hungry) { g.fillStyle = '#ff9a6a'; g.font = '900 18px Rubik, sans-serif'; g.textAlign = 'center'; g.fillText('нет корма', 151, 83); }
  tex.needsUpdate = true;
}

// ---------- общие детали ----------
function fenceParts(parts, hx, hz, h, wood, gateSide = null) {
  // столбики по периметру через ~0.5 м и две жерди; gateSide: 'x+' — калитка-проём в середине стороны +X
  const posts = [];
  const side = (ax, az, bx, bz, gate) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.5));
    for (let i = 0; i <= n; i++) posts.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    const yaw = -Math.atan2(bz - az, bx - ax);
    for (const y of [h * 0.45, h * 0.85]) {
      if (gate) {
        const gl = 0.6, mid = len / 2;
        for (const [s0, s1] of [[0, mid - gl / 2], [mid + gl / 2, len]]) {
          const cx = ax + (bx - ax) * ((s0 + s1) / 2) / len, cz = az + (bz - az) * ((s0 + s1) / 2) / len;
          parts.push({ geo: new THREE.BoxGeometry(s1 - s0, 0.05, 0.03), color: wood, m: M(cx, y, cz, 0, yaw, 0) });
        }
      } else parts.push({ geo: new THREE.BoxGeometry(len, 0.05, 0.03), color: wood, m: M((ax + bx) / 2, y, (az + bz) / 2, 0, yaw, 0) });
    }
  };
  side(-hx, -hz, hx, -hz); side(hx, -hz, hx, hz, gateSide === 'x+'); side(hx, hz, -hx, hz); side(-hx, hz, -hx, -hz);
  const seen = new Set();
  for (const [x, z] of posts) {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`; if (seen.has(k)) continue; seen.add(k);
    parts.push({ geo: new THREE.BoxGeometry(0.06, h, 0.06), color: wood, m: M(x, h / 2, z, 0, hash(x, z) * 0.2 - 0.1, 0) });
    parts.push({ geo: new THREE.ConeGeometry(0.045, 0.06, 4), color: wood, m: M(x, h + 0.03, z, 0, Math.PI / 4, 0) });
  }
}

function hayHeap(n, spread, size) {
  const heap = new THREE.Group();
  const geo = hayClumpGeometry(size, 30), mat = hayClumpMaterial();
  for (let i = 0; i < n; i++) {
    const l = new THREE.Mesh(geo, mat);
    l.position.set((hash(i, 1) - 0.5) * spread.x, hash(i, 2) * spread.y, (hash(i, 3) - 0.5) * spread.z);
    l.rotation.set(hash(i, 4) * 6, hash(i, 5) * 6, hash(i, 6) * 6);
    l.scale.set(1.2, 0.75, 1);
    heap.add(l);
  }
  return heap;
}

// ---------- курятник 2×2: домик на сваях с лесенкой, гнёзда, кормушка, поилка, загон ----------
export function makeCoop(b, mats) {
  const g = new THREE.Group();
  const WOOD = 0x8a6038, DARK = 0x5e3f22, RED = 0xa8322a;
  const parts = [];
  fenceParts(parts, 0.93, 0.93, 0.42, 0x9a7048);
  // домик: на сваях, стены — доски, двускатная крыша
  const HX = -0.45, HZ = -0.42, W = 0.82, D = 0.72, Y0 = 0.32, H = 0.5;
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push({ geo: new THREE.BoxGeometry(0.07, Y0, 0.07), color: DARK, m: M(HX + x * (W / 2 - 0.04), Y0 / 2, HZ + z * (D / 2 - 0.04)) });
  parts.push({ geo: new THREE.BoxGeometry(W + 0.06, 0.05, D + 0.06), color: DARK, m: M(HX, Y0, HZ) });   // пол
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats.coopWall);
  walls.position.set(HX, Y0 + H / 2 + 0.025, HZ);
  g.add(walls);
  // крыша
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2 - 0.1, 0); shape.lineTo(0, 0.38); shape.lineTo(W / 2 + 0.1, 0); shape.lineTo(-W / 2 - 0.1, 0);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: D + 0.16, bevelEnabled: false });
  roofGeo.translate(0, 0, -(D + 0.16) / 2);
  const roof = new THREE.Mesh(roofGeo, [mats.coopWall, mats.roof]);
  roof.position.set(HX, Y0 + H + 0.02, HZ);
  g.add(roof);
  parts.push({ geo: new THREE.BoxGeometry(0.06, 0.06, D + 0.22), color: 0xe9dfc8, m: M(HX, Y0 + H + 0.4, HZ) });                 // конёк
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push({ geo: new THREE.BoxGeometry(0.05, H + 0.02, 0.05), color: 0xe9dfc8, m: M(HX + x * W / 2, Y0 + H / 2 + 0.025, HZ + z * D / 2) });
  // лаз с порожком и лесенка-трап до земли (на фасаде +X)
  parts.push({ geo: new THREE.PlaneGeometry(0.18, 0.22), color: 0x1e140c, m: M(HX + W / 2 + 0.003, Y0 + 0.14, HZ + 0.12, 0, Math.PI / 2, 0) });
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.03, 0.24), color: 0xe9dfc8, m: M(HX + W / 2 + 0.01, Y0 + 0.26, HZ + 0.12) });
  const rampLen = 0.62, ra = Math.atan2(Y0, 0.52);
  parts.push({ geo: new THREE.BoxGeometry(rampLen, 0.025, 0.18), color: WOOD, m: M(HX + W / 2 + 0.26, Y0 / 2, HZ + 0.12, 0, 0, -ra) });
  for (let i = 1; i < 5; i++) parts.push({ geo: new THREE.BoxGeometry(0.02, 0.02, 0.18), color: DARK, m: M(HX + W / 2 + 0.52 * (i / 5), Y0 * (1 - i / 5) + 0.02, HZ + 0.12) });
  // окошко на фасаде
  parts.push({ geo: new THREE.PlaneGeometry(0.16, 0.12), color: 0x3b4c58, m: M(HX + W / 2 + 0.003, Y0 + 0.3, HZ - 0.18, 0, Math.PI / 2, 0) });
  // гнёзда: ящик с откидной крышкой сбоку (+Z), внутри солома
  const NZ = HZ + D / 2 + 0.13;
  parts.push({ geo: new THREE.BoxGeometry(0.6, 0.22, 0.26), color: WOOD, m: M(HX, Y0 + 0.14, NZ) });
  parts.push({ geo: new THREE.BoxGeometry(0.62, 0.025, 0.29), color: RED, m: M(HX, Y0 + 0.27, NZ + 0.01, 0.28, 0, 0) });
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.03, 0.3), color: 0x3a2a1a, m: M(HX - 0.2, Y0 + 0.29, NZ + 0.01, 0.28, 0, 0) });   // петли
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.03, 0.3), color: 0x3a2a1a, m: M(HX + 0.2, Y0 + 0.29, NZ + 0.01, 0.28, 0, 0) });
  // кормушка (жёлоб) у загородки и поилка
  const FX = 0.42, FZ = 0.55;
  parts.push({ geo: new THREE.BoxGeometry(0.7, 0.04, 0.22), color: DARK, m: M(FX, 0.1, FZ) });
  parts.push({ geo: new THREE.BoxGeometry(0.7, 0.12, 0.03), color: WOOD, m: M(FX, 0.15, FZ + 0.11) });
  parts.push({ geo: new THREE.BoxGeometry(0.7, 0.12, 0.03), color: WOOD, m: M(FX, 0.15, FZ - 0.11) });
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.12, 0.22), color: WOOD, m: M(FX + 0.35, 0.15, FZ) });
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.12, 0.22), color: WOOD, m: M(FX - 0.35, 0.15, FZ) });
  for (const x of [-0.3, 0.3]) parts.push({ geo: new THREE.BoxGeometry(0.04, 0.1, 0.04), color: DARK, m: M(FX + x, 0.05, FZ) });
  parts.push({ geo: new THREE.CylinderGeometry(0.13, 0.11, 0.08, 14), color: 0x8a9298, m: M(0.6, 0.04, -0.55) });
  parts.push({ geo: new THREE.CylinderGeometry(0.115, 0.115, 0.01, 14), color: 0x5aa6d6, m: M(0.6, 0.075, -0.55) });
  // песок-«площадка» под курами
  parts.push({ geo: new THREE.CircleGeometry(0.85, 20).rotateX(-Math.PI / 2), color: 0xb89a6a, m: M(0.1, 0.008, 0.1, 0, 0, 0, 1.05, 1, 1) });
  const st = new THREE.Mesh(merge(parts), mats.vcol);
  g.add(st);
  // солома в кормушке — растёт с запасом корма
  b.hay = hayHeap(5, V(0.55, 0.04, 0.12), 0.08);
  b.hay.position.set(FX, 0.13, FZ);
  g.add(b.hay);
  // яйца в гнезде (видно сколько накопилось, до 6)
  b.eggs = [];
  const eggGeo = new THREE.SphereGeometry(0.035, 10, 8); eggGeo.scale(0.8, 1, 0.8);
  for (let i = 0; i < 6; i++) {
    const e = new THREE.Mesh(eggGeo, mats.egg);
    e.position.set(HX - 0.22 + i * 0.088, Y0 + 0.07, NZ + 0.04 + (i % 2) * 0.03);
    e.rotation.z = (hash(i, 9) - 0.5) * 0.6;
    g.add(e); b.eggs.push(e);
  }
  // куры — один InstancedMesh
  b.hens = new THREE.InstancedMesh(henGeometry(), mats.vcol, 8);
  b.hens.count = 0; b.hens.frustumCulled = false;
  b.hens.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  g.add(b.hens);
  b.henAI = [];
  b.sign = makeSign();
  b.sign.position.set(0, 1.55, 0);
  g.add(b.sign);
  return g;
}

// ---------- коровник 3×3: навес с яслями, загон, поилка, бидоны ----------
let _cowGeo = null;
export function makeBarn(b, mats) {
  const g = new THREE.Group();
  const WOOD = 0x8a6038, DARK = 0x5e3f22;
  const parts = [];
  fenceParts(parts, 1.42, 1.42, 0.75, 0x8a6440, 'x+');
  // навес у задней стороны: задняя и боковые стены, односкатная крыша, столбы спереди
  const SX0 = -1.38, SX1 = -0.45, SZ = 1.32, HB = 1.15, HF = 1.38;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.08, HB, SZ * 2), mats.barnWall); back.position.set(SX0, HB / 2, 0); g.add(back);
  for (const s of [1, -1]) {
    const sideShape = new THREE.Shape();
    sideShape.moveTo(0, 0); sideShape.lineTo(SX1 - SX0, 0); sideShape.lineTo(SX1 - SX0, HF - 0.1); sideShape.lineTo(0, HB); sideShape.lineTo(0, 0);
    const sg = new THREE.ExtrudeGeometry(sideShape, { depth: 0.07, bevelEnabled: false });
    const side = new THREE.Mesh(sg, mats.barnWall);
    side.position.set(SX0, 0, s * SZ - (s > 0 ? 0.07 : 0));
    g.add(side);
  }
  for (const z of [-SZ + 0.05, 0, SZ - 0.05]) parts.push({ geo: new THREE.BoxGeometry(0.1, HF, 0.1), color: DARK, m: M(SX1, HF / 2, z) });
  parts.push({ geo: new THREE.BoxGeometry(0.1, 0.1, SZ * 2 + 0.1), color: DARK, m: M(SX1, HF - 0.05, 0) });
  const roofLen = Math.hypot(SX1 - SX0 + 0.35, HF - HB);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.05, SZ * 2 + 0.3), mats.roof);
  roof.position.set((SX0 + SX1) / 2 + 0.1, (HB + HF) / 2 + 0.06, 0);
  roof.rotation.z = Math.atan2(HF - HB, SX1 - SX0);
  g.add(roof);
  // ясли под навесом (решётчатые) и пол из досок
  parts.push({ geo: new THREE.BoxGeometry(SX1 - SX0 - 0.05, 0.03, SZ * 2 - 0.1), color: 0x7a5a3a, m: M((SX0 + SX1) / 2, 0.015, 0) });
  const MX = SX0 + 0.28;
  parts.push({ geo: new THREE.BoxGeometry(0.34, 0.06, 1.7), color: DARK, m: M(MX, 0.3, 0) });
  parts.push({ geo: new THREE.BoxGeometry(0.03, 0.34, 1.7), color: WOOD, m: M(MX + 0.17, 0.47, 0, 0, 0, 0.25) });
  for (let i = -6; i <= 6; i++) parts.push({ geo: new THREE.BoxGeometry(0.018, 0.34, 0.018), color: WOOD, m: M(MX + 0.15, 0.47, i * 0.13, 0, 0, 0.25) });
  for (const z of [-0.8, 0.8]) parts.push({ geo: new THREE.BoxGeometry(0.06, 0.3, 0.06), color: DARK, m: M(MX, 0.15, z) });
  // поилка из оцинковки
  // поилка: оцинкованное корыто с бортиками и водой внутри, на ножках
  for (const [w, d, x, z] of [[0.34, 0.03, 0.95, -0.6], [0.34, 0.03, 0.95, -1.2], [0.03, 0.6, 0.78, -0.9], [0.03, 0.6, 1.12, -0.9]])
    parts.push({ geo: new THREE.BoxGeometry(w, 0.2, d), color: 0x9aa3aa, m: M(x, 0.2, z) });
  parts.push({ geo: new THREE.BoxGeometry(0.34, 0.03, 0.6), color: 0x7f878d, m: M(0.95, 0.11, -0.9) });
  parts.push({ geo: new THREE.BoxGeometry(0.31, 0.01, 0.57), color: 0x4f9fd0, m: M(0.95, 0.26, -0.9) });
  for (const [x, z] of [[0.8, -0.62], [1.1, -0.62], [0.8, -1.18], [1.1, -1.18]]) parts.push({ geo: new THREE.BoxGeometry(0.04, 0.1, 0.04), color: 0x5e3f22, m: M(x, 0.05, z) });
  // утоптанная земля
  parts.push({ geo: new THREE.CircleGeometry(1.3, 24).rotateX(-Math.PI / 2), color: 0x8d7650, m: M(0.1, 0.006, 0, 0, 0, 0, 1, 1, 1.05) });
  const st = new THREE.Mesh(merge(parts), mats.vcol);
  g.add(st);
  b.hay = hayHeap(9, V(0.18, 0.12, 1.5), 0.11);
  b.hay.position.set(MX, 0.36, 0);
  g.add(b.hay);
  // бидоны с молоком у навеса (до 4)
  b.cans = [];
  const canGeo = merge([
    { geo: new THREE.CylinderGeometry(0.09, 0.1, 0.2, 14), color: 0xc8cfd4, m: M(0, 0.1, 0) },
    { geo: new THREE.CylinderGeometry(0.05, 0.09, 0.07, 14), color: 0xc8cfd4, m: M(0, 0.235, 0) },
    { geo: new THREE.CylinderGeometry(0.058, 0.058, 0.04, 14), color: 0x8a949b, m: M(0, 0.29, 0) },
    { geo: new THREE.TorusGeometry(0.1, 0.008, 4, 16), color: 0x8a949b, m: M(0, 0.15, 0, Math.PI / 2, 0, 0) },
  ]);
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(canGeo, mats.vcol);
    c.position.set(SX1 + 0.18 + (i % 2) * 0.23, 0, 1.0 - Math.floor(i / 2) * 0.24);
    g.add(c); b.cans.push(c);
  }
  // коровы: каждая часть — InstancedMesh (геометрия общая для всех коровников)
  const cm = cowMaterial();
  if (!_cowGeo) _cowGeo = { body: cowBodyGeometry(), neck: cowNeckGeometry(), head: cowHeadGeometry(), fl: cowFrontLegGeometry(), rl: cowRearLegGeometry(), tail: cowTailGeometry() };
  b.cow = {};
  for (const [k, n] of [['body', 5], ['neck', 5], ['head', 5], ['fl', 10], ['rl', 10], ['tail', 5]]) {
    const m = new THREE.InstancedMesh(_cowGeo[k], cm, n);
    m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    g.add(m); b.cow[k] = m;
  }
  b.cowAI = [];
  b.sign = makeSign();
  b.sign.position.set(0, 2.05, 0);
  g.add(b.sign);
  return g;
}

// ---------- производство: продвинуть по реальному времени ----------
// b.feed — соломы в кормушке, b.prod — накоплено продукции, b.ts — момент последнего пересчёта, b.acc — недоделанное время
export function animalsIn(b, up) { return b.type === 'coop' ? up('hens') : up('cows'); }
export function tickProduction(b, n, now = Date.now()) {
  const L = LIVESTOCK[b.type];
  if (!b.ts) b.ts = now;
  let t = (now - b.ts) / 1000 + (b.acc || 0);
  b.ts = now;
  const period = L.period / Math.max(1, n);
  let k = Math.floor(t / period);
  k = Math.max(0, Math.min(k, Math.floor(b.feed / L.cost), L.cap - b.prod));
  b.prod += k; b.feed -= k * L.cost;
  t -= k * period;
  // нет корма или полно — время не копится (иначе после кормёжки всё созреет разом)
  b.acc = (b.feed < L.cost || b.prod >= L.cap) ? 0 : Math.min(t, period);
  return k;
}
export function secondsToNext(b, n) {
  const L = LIVESTOCK[b.type];
  if (b.feed < L.cost || b.prod >= L.cap) return Infinity;
  return Math.max(0, L.period / Math.max(1, n) - (b.acc || 0) - (Date.now() - b.ts) / 1000);
}

// ---------- анимация: куры гуляют и клюют, коровы бродят и щиплют траву ----------
export function animateLivestock(b, n, dt, time, near) {
  const L = LIVESTOCK[b.type];
  const hungry = b.feed < L.cost;
  // корм и продукция
  const fk = Math.min(1, b.feed / L.feedCap);
  b.hay.visible = fk > 0.003;
  b.hay.scale.set(0.5 + 0.5 * fk, 0.25 + 0.95 * fk, 0.6 + 0.4 * fk);
  if (b.eggs) b.eggs.forEach((e, i) => { e.visible = i < Math.min(6, Math.ceil(b.prod / 2)); });
  if (b.cans) b.cans.forEach((c, i) => { c.visible = i < Math.min(4, Math.ceil(b.prod / 3)); });
  drawSign(b.sign, b.type, b.prod, L.cap, b.feed, L.feedCap, hungry);
  if (!near) return;   // далеко — животных не двигаем (экономия)
  if (b.type === 'coop') animateHens(b, n, dt, time, hungry);
  else animateCows(b, n, dt, time, hungry);
}

function animateHens(b, n, dt, time, hungry) {
  const ai = b.henAI, cnt = Math.min(n, 8);
  while (ai.length < cnt) ai.push({ x: rnd(-0.2, 0.7), z: rnd(-0.6, 0.7), tx: 0, tz: 0, yaw: rnd(0, 6), wait: rnd(0, 2), peck: 0 });
  // куры не налезают друг на друга
  for (let i = 0; i < cnt; i++) for (let j = i + 1; j < cnt; j++) {
    const a = ai[i], o = ai[j], dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < 0.22) { const push = (0.22 - d) * 0.5 * Math.min(1, dt * 6) / d; a.x -= dx * push; a.z -= dz * push; o.x += dx * push; o.z += dz * push; }
  }
  for (const h of ai) { h.x = Math.min(0.82, Math.max(-0.82, h.x)); h.z = Math.min(0.82, Math.max(-0.82, h.z)); }
  for (let i = 0; i < cnt; i++) {
    const h = ai[i];
    h.wait -= dt;
    if (h.wait <= 0 && !h.moving) {
      // новая цель: к кормушке (если есть корм) или просто по загону, обходя домик
      if (!hungry && Math.random() < 0.35) { h.tx = 0.42 + rnd(-0.3, 0.3); h.tz = 0.38 + rnd(-0.05, 0.05); }
      else { do { h.tx = rnd(-0.8, 0.8); h.tz = rnd(-0.8, 0.8); } while (h.tx < 0.05 && h.tz < 0.05); }
      h.moving = true;
    }
    let bob = 0;
    if (h.moving) {
      const dx = h.tx - h.x, dz = h.tz - h.z, d = Math.hypot(dx, dz);
      if (d < 0.04) { h.moving = false; h.wait = rnd(1.5, 4); h.peck = rnd(0.8, 2.4); }
      else {
        const sp = 0.35 * dt;
        h.x += dx / d * Math.min(sp, d); h.z += dz / d * Math.min(sp, d);
        const want = Math.atan2(-dz, dx);
        let dy = want - h.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        h.yaw += dy * Math.min(1, dt * 8);
        bob = Math.abs(Math.sin(time * 14 + i)) * 0.02;
      }
    }
    // клюёт: наклон вперёд рывками
    h.peck = Math.max(0, h.peck - dt);
    const tilt = h.peck > 0 ? Math.max(0, Math.sin(time * 12 + i * 2)) * 0.7 : 0;
    _q.setFromEuler(_e.set(0, h.yaw, -tilt));
    _m.compose(_p.set(h.x, bob, h.z), _q, _s.set(0.85, 0.85, 0.85));
    b.hens.setMatrixAt(i, _m);
  }
  b.hens.count = cnt;
  b.hens.instanceMatrix.needsUpdate = true;
}

const COW_S = 0.66;  // модель в натуральных пропорциях; уменьшена, чтобы в загоне было просторно
const _mb = new THREE.Matrix4(), _mn = new THREE.Matrix4(), _ml = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
function animateCows(b, n, dt, time, hungry) {
  const ai = b.cowAI, cnt = Math.min(n, 5), C = b.cow;
  while (ai.length < cnt) { const k = ai.length; ai.push({ x: 0.5 + (k % 2) * 0.3, z: -0.8 + k * 0.55, tx: 0, tz: 0, yaw: rnd(0, 6), wait: rnd(1, 4), neck: 0, head: 0, phase: rnd(0, 6), stride: 0, swish: 0, moo: rnd(4, 20) }); }
  // коровы расходятся, если подошли вплотную
  for (let i = 0; i < cnt; i++) for (let j = i + 1; j < cnt; j++) {
    const a = ai[i], o = ai[j], dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < 0.7) { const push = (0.7 - d) * 0.5 * Math.min(1, dt * 4) / d; a.x -= dx * push; a.z -= dz * push; o.x += dx * push; o.z += dz * push; }
  }
  for (const c of ai) { c.x = Math.min(0.72, Math.max(-0.4, c.x)); c.z = Math.min(0.78, Math.max(-0.78, c.z)); }   // голова не выходит за ограду
  for (let i = 0; i < cnt; i++) {
    const c = ai[i];
    c.wait -= dt;
    if (c.wait <= 0 && !c.moving) {
      c.eat = !hungry && Math.random() < 0.4;
      if (c.eat) { c.tx = -0.42; c.tz = rnd(-0.8, 0.8); }   // к яслям
      else { c.tx = rnd(0.0, 0.7); c.tz = rnd(-0.75, 0.75); }
      for (let j = 0; j < cnt; j++) if (j !== i && Math.hypot(ai[j].x - c.tx, ai[j].z - c.tz) < 0.55) { c.tz = -c.tz; break; }
      c.moving = true;
    }
    let walk = 0;
    if (c.moving) {
      const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
      const want = Math.atan2(-dz, dx);
      let dy = want - c.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      c.yaw += dy * Math.min(1, dt * 1.5);
      if (d < 0.05) { c.moving = false; c.wait = rnd(4, 9); }
      else { if (Math.abs(dy) < 0.6) { const sp = 0.16 * dt; c.x += dx / d * Math.min(sp, d); c.z += dz / d * Math.min(sp, d); } walk = 1; }   // разворот — тоже шагом
    }
    // шаг: амплитуда плавно нарастает/спадает, фаза идёт только при ходьбе
    c.stride += ((walk ? 1 : 0) - c.stride) * Math.min(1, dt * 4);
    if (walk) c.phase += dt * 6.5;
    // шея и голова: идёт — голова поднята; стоит — щиплет траву или ест из яслей, иногда поднимает голову и жуёт
    const graze = !walk && Math.sin(time * 0.33 + i * 1.7) > -0.35;
    // щиплет траву: шея круто вниз, морда остаётся под тем же углом к земле (голова «доворачивается» вверх)
    const wantNeck = walk ? -0.05 + Math.sin(c.phase * 2) * 0.03 : graze ? (c.eat ? -0.25 : -1.1) : 0.08;
    const wantHead = walk ? 0 : graze ? (c.eat ? 0.1 : 0.95) : Math.sin(time * 4 + i) * 0.03;
    c.neck += (wantNeck - c.neck) * Math.min(1, dt * 1.8);
    c.head += (wantHead - c.head) * Math.min(1, dt * 2.2);
    // хвост: лениво качается, иногда резко отмахивается от мух
    c.swish = Math.max(0, c.swish - dt);
    if (c.swish <= 0 && Math.random() < dt * 0.15) c.swish = 1.2;
    const tailZ = Math.sin(time * 1.6 + i * 2) * 0.12 + (c.swish > 0 ? Math.sin(c.swish * 9) * 0.6 : 0);
    // туловище
    const bob = Math.abs(Math.sin(c.phase)) * 0.012 * c.stride;
    _q.setFromEuler(_e.set(0, c.yaw, 0));
    _mb.compose(_p.set(c.x, bob, c.z), _q, _s.set(COW_S, COW_S, COW_S));
    C.body.setMatrixAt(i, _mb);
    // шея → голова
    _mn.compose(NB, _q.setFromEuler(_e.set(Math.sin(time * 0.9 + i) * 0.04, Math.sin(time * 0.6 + i) * 0.12, c.neck)), _one).premultiply(_mb);
    C.neck.setMatrixAt(i, _mn);
    _ml.compose(NE, _q.setFromEuler(_e.set(0, 0, c.head)), _one).premultiply(_mn);
    C.head.setMatrixAt(i, _ml);
    // ноги: диагональные пары шагают вместе
    const sw = 0.32 * c.stride;
    for (let k = 0; k < 2; k++) {
      const af = Math.sin(c.phase + (k ? Math.PI : 0)) * sw, ar = Math.sin(c.phase + (k ? 0 : Math.PI)) * sw;
      _ml.compose(LEG_F[k], _q.setFromEuler(_e.set(0, 0, af)), _one).premultiply(_mb); C.fl.setMatrixAt(i * 2 + k, _ml);
      _ml.compose(LEG_R[k], _q.setFromEuler(_e.set(0, 0, ar)), _one).premultiply(_mb); C.rl.setMatrixAt(i * 2 + k, _ml);
    }
    _ml.compose(TAIL, _q.setFromEuler(_e.set(tailZ, 0, -0.08 + Math.sin(time * 1.1 + i) * 0.05)), _one).premultiply(_mb);
    C.tail.setMatrixAt(i, _ml);
  }
  for (const k of ['body', 'neck', 'head', 'tail']) { C[k].count = cnt; C[k].instanceMatrix.needsUpdate = true; }
  for (const k of ['fl', 'rl']) { C[k].count = cnt * 2; C[k].instanceMatrix.needsUpdate = true; }
}
