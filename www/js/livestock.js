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
const NB = V(0.45, 0.78, 0);        // основание шеи (шарнир) в координатах туловища
const NE = V(0.38, 0.22, 0);        // конец шеи — шарнир головы (в координатах шеи)
const LEG_F = [V(0.4, 0.72, 0.105), V(0.4, 0.72, -0.105)];     // локти (передние ноги)
const LEG_R = [V(-0.45, 0.78, 0.105), V(-0.45, 0.78, -0.105)]; // тазобедренные (задние)
const TAIL = V(-0.67, 0.95, 0);
const gauss = (u, c, w) => Math.exp(-((u - c) * (u - c)) / (w * w));
const smooth01 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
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
      pos.push(p.x, p.y, p.z); c.set(colorFn(u, v, p)); col.push(c.r, c.g, c.b);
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
  const at = (u, k, def) => {
    const f = u * (knots.length - 1), i = Math.min(knots.length - 2, Math.floor(f)), t = f - i, s = t * t * (3 - 2 * t);
    return (knots[i][k] ?? def) * (1 - s) + (knots[i + 1][k] ?? def) * s;
  };
  const p = new THREE.Vector3(), T = new THREE.Vector3();
  return tube((u, v) => {
    curve.getPoint(u, p); curve.getTangent(u, T);
    const r = at(u, 2, 0), k = at(u, 3, kz), n = at(u, 4, 2), rb = at(u, 5, 1);
    const cv = Math.cos(v), sv = Math.sin(v);
    const a = n === 2 ? cv : Math.sign(cv) * Math.pow(Math.abs(cv), 2 / n), bb = n === 2 ? sv : Math.sign(sv) * Math.pow(Math.abs(sv), 2 / n);
    const ra = a < 0 ? r * rb : r;   // сечение может быть несимметричным: «спереди» r, «сзади» r·rb (например, челюсть)
    return V(p.x - T.y * a * ra, p.y + T.x * a * ra, bb * r * k);
  }, U, Vn, colorFn);
}

// туловище: «ящик» с округлыми углами (суперэллипс) — прямая линия спины, глубокая грудь, брюхо,
// подтянутый пах перед вымем, выступающие маклоки и седалищные бугры, узкая холка
const TOP = [[-0.72, 0.91], [-0.64, 0.95], [-0.45, 0.985], [-0.2, 0.965], [0.1, 0.975], [0.38, 1.0], [0.55, 0.95], [0.64, 0.82]];
const BOT = [[-0.72, 0.78], [-0.62, 0.66], [-0.45, 0.58], [-0.25, 0.47], [-0.05, 0.42], [0.2, 0.44], [0.45, 0.5], [0.6, 0.58], [0.64, 0.68]];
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
    const az = Math.abs(sx), up = Math.max(0, sy), dn = Math.max(0, -sy), sz = Math.sign(z) || 1;
    // маклоки (крестец) и седалищные бугры — угловатый «треугольник» зада, как у голштинок
    const hook = 0.04 * gauss(x, -0.45, 0.07) * up * az;
    y += hook; z += sz * hook * 0.9;
    z += sz * 0.025 * gauss(x, -0.67, 0.045) * gauss(sy, 0.55, 0.3);
    y += 0.03 * gauss(x, -0.66, 0.05) * gauss(sx, 0, 0.18) * up;                     // корень хвоста приподнят
    // хребет: узкий гребень вдоль спины, холка выше
    y += (0.012 + 0.018 * gauss(x, 0.36, 0.1)) * gauss(sx, 0, 0.14) * up;
    // лопатки — выпуклости над передними ногами
    z += sz * 0.03 * gauss(x, 0.32, 0.11) * gauss(sy, 0.3, 0.32) * az;
    // «голодная ямка» перед маклоками и лёгкие рёбра на боках
    z -= sz * 0.028 * gauss(x, -0.27, 0.08) * gauss(sy, 0.5, 0.22) * az;
    z += sz * 0.006 * Math.cos(x * 48) * gauss(x, 0.02, 0.2) * gauss(sy, 0.05, 0.35) * az;
    // ляжки: снизу сзади два «бедра» с ложбинкой посередине (там крепится вымя)
    y += 0.07 * gauss(sx, 0, 0.32) * dn * smooth01((-x - 0.42) / 0.2);
    // грудь-подгрудок: спереди внизу выступает вперёд между ногами
    const bris = gauss(sy, -0.6, 0.35) * gauss(sx, 0, 0.5) * smooth01((x - 0.4) / 0.2);
    return V(x + 0.05 * bris, y - 0.02 * bris, z);
  }, 40, 24, () => COW_SPOT);
  const parts = [{ geo: body, color: null }];
  // большое вымя между задними ногами, четыре соска
  parts.push({ geo: new THREE.SphereGeometry(0.13, 14, 10), color: PINK, m: M(-0.37, 0.555, 0, 0, 0, 0.15, 1.25, 0.85, 1.0) });
  parts.push({ geo: new THREE.SphereGeometry(0.1, 12, 8), color: PINK, m: M(-0.49, 0.62, 0, 0, 0, 0.6, 1.1, 0.9, 0.85) });       // крепление вымени сзади
  for (const [x, z] of [[-0.44, 0.055], [-0.44, -0.055], [-0.3, 0.055], [-0.3, -0.055]]) parts.push(capsule(V(x, 0.48, z), V(x, 0.41, z), 0.014, PINK, 5));
  return mergeKeep(parts);
}
// шея: короткая и глубокая — у основания почти во всю грудь, к голове сужается; снизу — складка подгрудка
export function cowNeckGeometry() {
  const neck = limb([[-0.26, -0.02, 0.05, 0.9], [-0.12, 0.0, 0.17, 0.85], [0.0, 0.02, 0.205, 0.78], [0.14, 0.09, 0.172, 0.72],
    [0.28, 0.17, 0.135, 0.7], [0.4, 0.225, 0.118, 0.74]], () => COW_SPOT, 14, 18, 0.8);
  const dew = limb([[-0.06, -0.12, 0.03, 0.4], [0.06, -0.2, 0.075, 0.3], [0.2, -0.1, 0.06, 0.3], [0.32, 0.06, 0.025, 0.4]], () => COW_SPOT, 10, 10, 0.3);   // подгрудок
  return mergeKeep([{ geo: neck, color: null }, { geo: dew, color: null }]);
}
// голова (начало — конец шеи): как у голштинки — широкий плоский лоб, морда смотрит почти вертикально вниз,
// глубокая челюсть, широкий розовый нос; лицо белое, вокруг глаз и на затылке — чёрные пятна; без рогов
const EYE_L = [0.045, 0.0, 0.125], EYE_R = [0.045, 0.0, -0.125];
function headColor(p) {
  const n = Math.sin(p.x * 61 + p.y * 37) * 0.012 + Math.sin(p.y * 53 - p.z * 41) * 0.01;   // неровный край пятен
  const dl = Math.hypot(p.x - EYE_L[0], p.y - EYE_L[1], p.z - EYE_L[2]), dr = Math.hypot(p.x - EYE_R[0], p.y - EYE_R[1], p.z - EYE_R[2]);
  if (p.y < -0.243 + 0.12 * p.x) return PINK;                                     // нос и губы
  if (dl < 0.075 + n || dr < 0.068 + n) return COW_B;                            // «очки» вокруг глаз (разные — так живее)
  if (p.x < -0.01 + n && p.y > -0.02) return COW_B;                              // затылок и основание ушей
  return COW_W;
}
export function cowHeadGeometry() {
  // ось морды: от затылка вниз-вперёд к носу; узлы [x, y, радиус, ширина, «квадратность», глубина сзади (челюсть)]
  const face = limb([[-0.015, 0.065, 0.08, 1.15, 2.6, 1.0], [0.03, 0.02, 0.105, 1.3, 3.0, 1.45], [0.0587, -0.0579, 0.088, 1.18, 2.9, 1.5], [0.0833, -0.1399, 0.073, 1.0, 2.6, 1.35],
    [0.1038, -0.2137, 0.07, 1.12, 2.4, 1.15], [0.1186, -0.2629, 0.064, 1.22, 2.2, 1.0], [0.1251, -0.2875, 0.03, 1.2, 2, 1.0]], (u, v, p) => headColor(p), 26, 22, 1);
  const parts = [{ geo: face, color: null }];
  parts.push({ geo: new THREE.SphereGeometry(0.07, 14, 10), color: PINK, m: M(0.1202, -0.267, 0, 0, 0, -1.25, 0.72, 0.95, 1.25) });   // широкое «зеркало» носа
  for (const s of [1, -1]) {
    parts.push({ geo: new THREE.SphereGeometry(0.019, 8, 6), color: 0x4a2222, m: M(0.166, -0.256, s * 0.042, 0, s * 0.5, -0.3, 0.7, 1.4, 0.8) });   // ноздри
    parts.push({ geo: new THREE.SphereGeometry(0.026, 10, 8), color: 0x15110e, m: M(0.05, 0.0, s * 0.128) });                                   // глаза
    parts.push({ geo: new THREE.SphereGeometry(0.007, 6, 5), color: 0xffffff, m: M(0.061, 0.009, s * 0.146) });                               // блик
    // большие чёрные уши: торчат в стороны чуть вниз, раковиной вперёд, изнутри — светлые волоски
    parts.push({ geo: new THREE.SphereGeometry(1, 16, 10), color: COW_B, m: M(-0.035, 0.03, s * 0.225, s * 0.2, 0.28 * s, 0.1, 0.02, 0.05, 0.12) });
    parts.push({ geo: new THREE.SphereGeometry(1, 14, 8), color: 0xb79d94, m: M(-0.0175, 0.029, s * 0.221, s * 0.2, 0.28 * s, 0.1, 0.008, 0.037, 0.096) });   // впереди наружной — без мерцания
  }
  // чёлка на макушке
  for (let i = 0; i < 6; i++) parts.push({ geo: new THREE.ConeGeometry(0.018, 0.05, 5), color: COW_B, m: M(-0.01 + (i % 3) * 0.015, 0.105 - (i % 3) * 0.01, (i - 2.5) * 0.02, (i - 2.5) * 0.3, 0, -0.35) });
  return mergeKeep(parts);
}
// ноги: длинные и сухие; копыта раздвоенные, сзади — рудиментарные пальцы
function legGeometry(knots, hoofTop, hoofBot, hx, extra = []) {
  const leg = limb(knots, u => u < 0.36 ? COW_SPOT : COW_W, 20, 10);
  const parts = [{ geo: leg, color: null }];
  const h = hoofTop - hoofBot, my = (hoofTop + hoofBot) / 2;
  for (const s of [1, -1]) parts.push({ geo: new THREE.CylinderGeometry(0.026, 0.034, h, 8), color: HOOF, m: M(hx + 0.008, my, s * 0.021, 0, 0, -0.18, 1.2, 1, 0.82) });
  const fk = knots[knots.length - 2];   // путовый сустав: сзади — два маленьких рудиментарных пальца
  for (const s of [1, -1]) parts.push({ geo: new THREE.SphereGeometry(0.011, 6, 5), color: 0x3a3029, m: M(fk[0] - 0.03, fk[1] - 0.006, s * 0.016, 0, 0, 0, 1, 0.8, 1) });
  for (const e of extra) parts.push(e);
  return mergeKeep(parts);
}
export const cowFrontLegGeometry = () => legGeometry([[0, 0.12, 0.02], [0, 0.05, 0.085], [0.005, -0.14, 0.078], [0.012, -0.38, 0.044], [0.014, -0.42, 0.048], [0.01, -0.6, 0.032], [0.014, -0.635, 0.037], [0.036, -0.67, 0.03]], -0.665, -0.72, 0.043,
  [{ geo: new THREE.SphereGeometry(0.04, 8, 6), color: COW_W, m: M(0.016, -0.415, 0, 0, 0, 0, 1.05, 1.2, 1.15) }]);   // запястье («колено»)
export const cowRearLegGeometry = () => legGeometry([[0, 0.1, 0.02], [0, 0.03, 0.1], [0.0, -0.14, 0.086], [-0.05, -0.27, 0.054], [-0.1, -0.36, 0.05], [-0.085, -0.42, 0.04], [-0.062, -0.64, 0.032], [-0.058, -0.68, 0.037], [-0.035, -0.715, 0.03]], -0.71, -0.78, -0.027,
  [{ geo: new THREE.SphereGeometry(0.022, 8, 6), color: COW_W, m: M(-0.112, -0.338, 0, 0, 0, 0.5, 1.2, 0.8, 0.8) }]);   // пяточный бугор скакательного сустава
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
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 14, specular: 0x262626 });   // шерсть слегка блестит
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vCowP;\nvarying float vCowSeed;\nvarying float vCowH;\nvarying float vCowNY;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCowP = position;
      vCowNY = normal.y;
      #ifdef USE_INSTANCING
        vCowH = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y;
      #else
        vCowH = (modelMatrix * vec4(position, 1.0)).y;
      #endif
      #ifdef USE_INSTANCING
        vCowSeed = float(gl_InstanceID) * 7.31;
      #else
        vCowSeed = 0.0;
      #endif`);
    sh.fragmentShader = `varying vec3 vCowP;
varying float vCowSeed;
varying float vCowH;
varying float vCowNY;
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
      // шерсть: мелкие волоски вдоль тела (прячутся вдали, чтобы не рябило)
      float cfz = clamp(1.0 - length(fwidth(vCowP)) * 45.0, 0.0, 1.0);
      float cfur = cowN(vCowP * vec3(22.0, 90.0, 90.0) + 5.0) * 0.6 + cowN(vCowP * vec3(40.0, 160.0, 160.0)) * 0.4;
      // мягкая тень: брюхо, внутренняя сторона ног и низ — темнее (как от неба и земли)
      float cao = mix(0.68, 1.0, smoothstep(0.04, 0.42, vCowH)) * mix(0.8, 1.0, smoothstep(-0.9, 0.3, vCowNY));
      diffuseColor.rgb *= mix(cowC, cowHide, cowSpot) * cao * (1.0 + (cfur - 0.5) * 0.16 * cfz);`);
  };
  m.customProgramCacheKey = () => 'cowSpots3';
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
  // столбы только по краям — посередине у яслей стоят коровы; длинный брус с подкосами
  for (const z of [-SZ + 0.05, SZ - 0.05]) parts.push({ geo: new THREE.BoxGeometry(0.11, HF, 0.11), color: DARK, m: M(SX1, HF / 2, z) });
  parts.push({ geo: new THREE.BoxGeometry(0.13, 0.13, SZ * 2 + 0.1), color: DARK, m: M(SX1, HF - 0.065, 0) });
  for (const s of [1, -1]) parts.push({ geo: new THREE.BoxGeometry(0.06, 0.42, 0.06), color: DARK, m: M(SX1, HF - 0.25, s * (SZ - 0.2), s * 0.75, 0, 0) });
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
  // поилка: длинное оцинкованное корыто вдоль забора (−Z), с водой, на ножках
  const TX0 = 0.74, TX1 = 1.3, TZ0 = -1.37, TZ1 = -1.18, TL = TX1 - TX0, TW = TZ1 - TZ0, TXc = (TX0 + TX1) / 2, TZc = (TZ0 + TZ1) / 2;
  for (const [w, d, x, z] of [[TL, 0.025, TXc, TZ0], [TL, 0.025, TXc, TZ1], [0.025, TW, TX0, TZc], [0.025, TW, TX1, TZc]])
    parts.push({ geo: new THREE.BoxGeometry(w, 0.2, d), color: 0x9aa3aa, m: M(x, 0.2, z) });
  parts.push({ geo: new THREE.BoxGeometry(TL, 0.03, TW), color: 0x7f878d, m: M(TXc, 0.11, TZc) });
  parts.push({ geo: new THREE.BoxGeometry(TL - 0.03, 0.01, TW - 0.03), color: 0x4f9fd0, m: M(TXc, 0.27, TZc) });
  for (const [x, z] of [[TX0 + 0.04, TZ0 + 0.03], [TX1 - 0.04, TZ0 + 0.03], [TX0 + 0.04, TZ1 - 0.03], [TX1 - 0.04, TZ1 - 0.03]]) parts.push({ geo: new THREE.BoxGeometry(0.04, 0.1, 0.04), color: 0x5e3f22, m: M(x, 0.05, z) });
  // утоптанная земля
  parts.push({ geo: new THREE.CircleGeometry(1.3, 24).rotateX(-Math.PI / 2), color: 0x8d7650, m: M(0.1, 0.006, 0, 0, 0, 0, 1, 1, 1.05) });
  const st = new THREE.Mesh(merge(parts), mats.vcol);
  g.add(st);
  b.hay = hayHeap(9, V(0.18, 0.12, 1.5), 0.11);
  b.hay.position.set(MX, 0.36, 0);
  g.add(b.hay);
  // охапка сена на земле у забора +Z — к ней коровы выходят «попастись»
  b.hay2 = hayHeap(5, V(0.4, 0.05, 0.16), 0.09);
  b.hay2.position.set(GRAZE_HAY.x, 0.04, GRAZE_HAY.z);
  g.add(b.hay2);
  // бидоны с молоком у навеса (до 4)
  b.cans = [];
  const canGeo = merge([
    { geo: new THREE.CylinderGeometry(0.09, 0.1, 0.2, 14), color: 0xc8cfd4, m: M(0, 0.1, 0) },
    { geo: new THREE.CylinderGeometry(0.05, 0.09, 0.07, 14), color: 0xc8cfd4, m: M(0, 0.235, 0) },
    { geo: new THREE.CylinderGeometry(0.058, 0.058, 0.04, 14), color: 0x8a949b, m: M(0, 0.29, 0) },
    { geo: new THREE.TorusGeometry(0.1, 0.008, 4, 16), color: 0x8a949b, m: M(0, 0.15, 0, Math.PI / 2, 0, 0) },
  ]);
  for (let i = 0; i < 4; i++) {   // в углу под навесом, за яслями
    const c = new THREE.Mesh(canGeo, mats.vcol);
    c.position.set(-1.22 + (i % 2) * 0.22, 0, 0.98 + Math.floor(i / 2) * 0.18);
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
// хук: сколько чего произведено (статистика, задания) — задаёт main.js
export const lsHooks = { produced: null };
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
  if (k && lsHooks.produced) lsHooks.produced(L.product, k, b);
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
  if (b.hay2) { b.hay2.visible = fk > 0.05; b.hay2.scale.setScalar(0.6 + 0.4 * fk); }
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

// ---- коровы в загоне: стойла у яслей и прогулки по одной ----
// Пять стойл бок о бок у яслей (мордой к яслям). Из трёх средних коровы по очереди выходят погулять:
// пятятся из стойла, разворачиваются, идут к калитке / поилке / сену, стоят там и возвращаются.
// Весь маршрут проверяется заранее: капсулы коров не должны пересекаться друг с другом и с забором, яслями,
// поилкой, бидонами. Пока одна гуляет, остальные стоят на местах — поэтому никто не сталкивается и не застревает.
const STALL_X = -0.33, STALL_Z = [-0.84, -0.42, 0, 0.42, 0.84];
const STALL_ORDER = [2, 1, 3, 0, 4];        // в какое стойло ставить корову №k (сначала середина)
const WANDER = new Set([1, 2, 3]);          // из крайних стойл не выходят — у стен тесно разворачиваться
const EXIT_X = 0.72;                        // докуда пятиться из стойла
const GRAZE_HAY = { x: 1.0, z: 1.18 };      // охапка сена на земле
const TRIPS = [
  { x: 1.0, z: 0.0, yaw: 0, act: 'look' },             // у калитки, смотрит наружу
  { x: 1.02, z: -0.55, yaw: Math.PI / 2, act: 'drink' }, // поилка у забора −Z
  { x: 1.0, z: 0.55, yaw: -Math.PI / 2, act: 'graze' },  // сено у забора +Z
];
// капсула коровы (в координатах загона): от крупа к груди вдоль направления морды, радиус CR
const CR = 0.175, CF = 0.436, CB = 0.313;
const BOXES = [
  [-1.4, -0.95, -0.9, 0.9],      // ясли
  [-1.4, -0.86, 0.85, 1.3],      // бидоны
  [0.72, 1.32, -1.42, -1.16],    // поилка
];
const POSTS = [[-0.45, -1.27], [-0.45, 1.27]];
const fwdOf = y => [Math.cos(y), -Math.sin(y)];
const angTo = (ax, az, bx, bz) => Math.atan2(-(bz - az), bx - ax);
const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const cl01 = v => Math.max(0, Math.min(1, v));
// квадрат расстояния между отрезками (p1,q1) и (p2,q2) на плоскости
function segSeg2(p1x, p1z, q1x, q1z, p2x, p2z, q2x, q2z) {
  const d1x = q1x - p1x, d1z = q1z - p1z, d2x = q2x - p2x, d2z = q2z - p2z, rx = p1x - p2x, rz = p1z - p2z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z, f = d2x * rx + d2z * rz, c = d1x * rx + d1z * rz, b = d1x * d2x + d1z * d2z;
  const den = a * e - b * b;
  let s = den > 1e-9 ? cl01((b * f - c * e) / den) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = cl01(-c / a); } else if (t > 1) { t = 1; s = cl01((b - c) / a); }
  const dx = p1x + d1x * s - p2x - d2x * t, dz = p1z + d1z * s - p2z - d2z * t;
  return dx * dx + dz * dz;
}
function capsuleOf(x, z, yaw) { const [fx, fz] = fwdOf(yaw); return [x - fx * CB, z - fz * CB, x + fx * CF, z + fz * CF]; }
// свободна ли поза (x, z, yaw): не задевает других коров (others — их капсулы) и обстановку загона
function poseFree(x, z, yaw, others) {
  const [rx, rz, fx, fz] = capsuleOf(x, z, yaw);
  for (const o of others) if (segSeg2(rx, rz, fx, fz, o[0], o[1], o[2], o[3]) < (2 * CR) * (2 * CR)) return false;
  for (let k = 0; k <= 4; k++) {
    const px = rx + (fx - rx) * k / 4, pz = rz + (fz - rz) * k / 4;
    if (Math.abs(pz) + CR > 1.39) return false;
    if (px + CR > 1.39 && Math.abs(pz) > 0.28) return false;     // в проёме калитки морда может высунуться
    if (px - CR < -1.34) return false;
    for (const [x0, x1, z0, z1] of BOXES) {
      const dx = Math.max(x0 - px, 0, px - x1), dz = Math.max(z0 - pz, 0, pz - z1);
      if (dx * dx + dz * dz < CR * CR) return false;
    }
    for (const [ox, oz] of POSTS) if ((px - ox) ** 2 + (pz - oz) ** 2 < (CR + 0.07) ** 2) return false;
  }
  return true;
}
// проверить шаг маршрута «по кадрам»; st = {x, z, yaw} — меняется, если шаг возможен
function tryStep(st, step, others) {
  if (step.t === 'rot') {
    const total = wrapA(step.yaw - st.yaw), d = step.dir ?? Math.sign(total);
    let delta = d > 0 ? (total >= 0 ? total : total + Math.PI * 2) : (total <= 0 ? total : total - Math.PI * 2);
    const n = Math.ceil(Math.abs(delta) / 0.1);
    for (let k = 1; k <= n; k++) if (!poseFree(st.x, st.z, st.yaw + delta * k / n, others)) return false;
    step.delta = delta; st.yaw = wrapA(st.yaw + delta);
    return true;
  }
  if (step.t === 'fwd' || step.t === 'rev') {
    const dist = Math.hypot(step.x - st.x, step.z - st.z), n = Math.max(1, Math.ceil(dist / 0.05));
    for (let k = 1; k <= n; k++) if (!poseFree(st.x + (step.x - st.x) * k / n, st.z + (step.z - st.z) * k / n, st.yaw, others)) return false;
    st.x = step.x; st.z = step.z;
    return true;
  }
  return true;   // 'stay'
}
// поворот в любую из двух сторон — какая пройдёт
function tryRot(st, yaw, others, plan) {
  for (const dir of Math.abs(wrapA(yaw - st.yaw)) < 0.05 ? [] : [Math.sign(wrapA(yaw - st.yaw)), -Math.sign(wrapA(yaw - st.yaw))]) {
    const t = { ...st }, step = { t: 'rot', yaw, dir };
    if (tryStep(t, step, others)) { Object.assign(st, t); plan.push(step); return true; }
  }
  return Math.abs(wrapA(yaw - st.yaw)) < 0.05;
}
// маршрут прогулки из стойла i к цели и обратно; null — сейчас не пройти
function planTrip(c, trip, others) {
  const sz = STALL_Z[c.stall], st = { x: c.x, z: c.z, yaw: c.yaw }, plan = [];
  const E = { x: EXIT_X, z: sz };
  const add = step => { if (!tryStep(st, step, others)) return false; plan.push(step); return true; };
  if (!add({ t: 'rev', x: E.x, z: E.z })) return null;
  if (!tryRot(st, angTo(st.x, st.z, trip.x, trip.z), others, plan)) return null;
  if (!add({ t: 'fwd', x: trip.x, z: trip.z })) return null;
  tryRot(st, trip.yaw, others, plan);                                   // встать как надо — если есть место
  plan.push({ t: 'stay', dur: rnd(9, 16), act: trip.act });
  // назад: развернуться к выходу из стойла (или отойти задом), дойти, развернуться мордой к яслям, войти
  const back = { ...st }, plan2 = [];
  if (tryRot(back, angTo(back.x, back.z, E.x, E.z), others, plan2) && tryStep(back, { t: 'fwd', x: E.x, z: E.z }, others)) {
    plan.push(...plan2, { t: 'fwd', x: E.x, z: E.z }); Object.assign(st, back);
  } else if (!add({ t: 'rev', x: E.x, z: E.z })) return null;
  if (!tryRot(st, Math.PI, others, plan)) return null;
  if (!add({ t: 'fwd', x: STALL_X, z: sz })) return null;
  return plan;
}

function animateCows(b, n, dt, time, hungry) {
  const ai = b.cowAI, cnt = Math.min(n, 5), C = b.cow;
  while (ai.length < cnt) {
    const k = ai.length, si = STALL_ORDER[k];
    ai.push({ stall: si, x: STALL_X, z: STALL_Z[si], yaw: Math.PI, plan: null, step: 0, wt: rnd(8, 25) + k * 6,
      neck: -0.2, head: 0.1, look: 0, phase: rnd(0, 6), stride: 0, swish: 0, act: 'eat', actT: rnd(3, 8), dirMove: 0 });
  }
  // по очереди: если никто не гуляет — пора ли кому-то из средних стойл
  if (b.cowOut == null) {
    for (let i = 0; i < cnt; i++) {
      const c = ai[i];
      if (!WANDER.has(c.stall)) continue;
      c.wt -= dt;
      if (c.wt > 0) continue;
      const others = ai.filter((o, j) => j !== i && j < cnt).map(o => capsuleOf(o.x, o.z, o.yaw));
      const trips = TRIPS.slice().sort(() => Math.random() - 0.5);
      let plan = null;
      for (const t of trips) { plan = planTrip(c, t, others); if (plan) break; }
      if (plan) { c.plan = plan; c.step = 0; b.cowOut = i; break; }
      c.wt = rnd(6, 12);
    }
  }
  for (let i = 0; i < cnt; i++) {
    const c = ai[i];
    let moving = 0;    // +1 вперёд, −1 назад, 0.6 — поворот на месте
    if (c.plan) {
      const st = c.plan[c.step];
      if (!st) { c.plan = null; b.cowOut = null; c.wt = rnd(18, 40); c.x = STALL_X; c.z = STALL_Z[c.stall]; c.yaw = Math.PI; c.act = 'eat'; }
      else if (st.t === 'rot') {
        const sp = 0.85 * dt, rest = st.delta - (st.done || 0), d = Math.sign(rest) * Math.min(Math.abs(rest), sp);
        c.yaw = wrapA(c.yaw + d); st.done = (st.done || 0) + d; moving = 0.6;
        if (Math.abs(st.delta - st.done) < 1e-4) { c.step++; }
      } else if (st.t === 'fwd' || st.t === 'rev') {
        const dx = st.x - c.x, dz = st.z - c.z, dist = Math.hypot(dx, dz), sp = (st.t === 'fwd' ? 0.2 : 0.13) * dt;
        if (dist <= sp) { c.x = st.x; c.z = st.z; c.step++; } else { c.x += dx / dist * sp; c.z += dz / dist * sp; }
        moving = st.t === 'fwd' ? 1 : -1;
      } else if (st.t === 'stay') {
        st.left = (st.left ?? st.dur) - dt; c.act = st.act;
        if (st.left <= 0) c.step++;
      }
    } else {
      // в стойле: ест из яслей, иногда поднимает голову, жуёт и оглядывается
      c.actT -= dt;
      if (c.actT <= 0) { c.act = (!hungry && Math.random() < 0.65) ? 'eat' : 'chew'; c.actT = rnd(4, 10); }
    }
    // шаг: амплитуда плавно нарастает/спадает; назад — ноги идут в обратную сторону
    c.stride += ((moving ? Math.min(1, Math.abs(moving)) : 0) - c.stride) * Math.min(1, dt * 4);
    if (moving) c.phase += dt * 6.5 * Math.sign(moving) * (Math.abs(moving) < 1 ? 0.7 : 1);
    // шея и голова
    let wn, wh, wl;
    const act = moving ? 'walk' : c.act;
    if (act === 'walk') { wn = -0.05 + Math.sin(c.phase * 2) * 0.03; wh = 0; wl = 0; }
    else if (act === 'eat') { wn = -0.28 + Math.sin(time * 1.3 + i) * 0.04; wh = 0.12; wl = Math.sin(time * 0.4 + i) * 0.08; }
    else if (act === 'drink') { wn = -0.8; wh = 0.55; wl = 0; }
    else if (act === 'graze') { wn = -1.1 + Math.sin(time * 0.8 + i) * 0.05; wh = 0.95; wl = Math.sin(time * 0.5 + i) * 0.12; }
    else if (act === 'look') { wn = 0.14; wh = 0.04; wl = Math.sin(time * 0.45 + i) * 0.45; }
    else { wn = 0.06; wh = 0.02 + Math.sin(time * 5 + i) * 0.02; wl = Math.sin(time * 0.35 + i * 2) * 0.35; }   // жуёт, оглядывается
    c.neck += (wn - c.neck) * Math.min(1, dt * 1.8);
    c.head += (wh - c.head) * Math.min(1, dt * 2.2);
    c.look += (wl - c.look) * Math.min(1, dt * 1.2);
    // хвост: лениво качается, иногда резко отмахивается от мух
    c.swish = Math.max(0, c.swish - dt);
    if (c.swish <= 0 && Math.random() < dt * 0.12) c.swish = 1.2;
    const tailZ = Math.sin(time * 1.6 + i * 2) * 0.1 + (c.swish > 0 ? Math.sin(c.swish * 9) * 0.5 : 0);
    // туловище (дышит)
    const bob = Math.abs(Math.sin(c.phase)) * 0.012 * c.stride;
    _q.setFromEuler(_e.set(0, c.yaw, 0));
    _mb.compose(_p.set(c.x, bob, c.z), _q, _s.set(COW_S, COW_S * (1 + Math.sin(time * 1.5 + i) * 0.006), COW_S));
    C.body.setMatrixAt(i, _mb);
    _mb.compose(_p, _q, _s.set(COW_S, COW_S, COW_S));
    // шея → голова
    _mn.compose(NB, _q.setFromEuler(_e.set(Math.sin(time * 0.9 + i) * 0.03, c.look, c.neck)), _one).premultiply(_mb);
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
