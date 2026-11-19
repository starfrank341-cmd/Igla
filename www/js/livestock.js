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
  coop: { product: 'egg', name: 'Яйца', one: 'яйцо', icon: '🥚', period: 60, cost: 5, cap: 24, feedCap: 400, mult: 2.5, base: 3 },
  barn: { product: 'milk', name: 'Молоко', one: 'бидон молока', icon: '🥛', period: 150, cost: 20, cap: 12, feedCap: 1200, mult: 2.6, base: 2 },
};
export const GOODS = { egg: { icon: '🥚', name: 'Яйца', cost: 5, mult: 2.5 }, milk: { icon: '🥛', name: 'Молоко', cost: 20, mult: 2.6 } };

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

// ---------- корова (смотрит по +X), ~1.25 м длиной: туловище и голова отдельно (голова опускается — щиплет траву) ----------
const COW_W = 0xf3f0e8, COW_B = 0x1e1c1b, PINK = 0xe8a3a0, HOOF = 0x2e2620;
// чёрные пятна по «шуму» на поверхности — у каждой коровы одинаковые, но красивые и не однородные
function spots(seed) {
  return (x, y, z) => {
    const n = Math.sin(x * 7.1 + seed) * Math.cos(z * 6.3 - seed * 0.7) + Math.sin(y * 8.2 + x * 3.1 + seed * 1.3) * 0.7 + Math.sin(z * 11 + y * 5) * 0.25;
    return n > 0.55 ? COW_B : COW_W;
  };
}
export function cowBodyGeometry() {
  const sp = spots(1.7);
  const parts = [
    { geo: new THREE.SphereGeometry(0.3, 28, 20), color: sp, m: M(0, 0.62, 0, 0, 0, 0, 1.55, 0.92, 0.78) },       // туловище
    { geo: new THREE.SphereGeometry(0.24, 22, 16), color: sp, m: M(-0.3, 0.66, 0, 0, 0, 0, 1, 0.98, 0.95) },       // круп
    { geo: new THREE.SphereGeometry(0.23, 22, 16), color: sp, m: M(0.28, 0.66, 0, 0, 0, 0, 1, 1, 0.92) },          // грудь/холка
    capsule(V(0.36, 0.72, 0), V(0.5, 0.8, 0), 0.13, sp),                                                          // шея
    { geo: new THREE.SphereGeometry(0.11, 12, 9), color: PINK, m: M(-0.2, 0.38, 0, 0, 0, 0, 1.1, 0.75, 1) },       // вымя
  ];
  for (const [x, z] of [[-0.25, 0.05], [-0.25, -0.05], [-0.15, 0.05], [-0.15, -0.05]]) parts.push(capsule(V(x, 0.33, z), V(x, 0.27, z), 0.014, PINK, 5));
  // ноги: бедро → колено → копыто
  for (const [x, z, back] of [[0.3, 0.13, 0], [0.3, -0.13, 0], [-0.33, 0.13, 1], [-0.33, -0.13, 1]]) {
    const knee = V(x + (back ? -0.03 : 0.02), 0.28, z);
    parts.push(capsule(V(x, 0.56, z), knee, back ? 0.075 : 0.065, sp));
    parts.push(capsule(knee, V(x, 0.07, z), 0.045, COW_W));
    parts.push({ geo: new THREE.CylinderGeometry(0.048, 0.055, 0.07, 8), color: HOOF, m: M(x, 0.035, z) });
  }
  // хвост с кисточкой
  parts.push(capsule(V(-0.52, 0.76, 0), V(-0.57, 0.36, 0), 0.016, COW_W, 6));
  parts.push({ geo: new THREE.SphereGeometry(0.04, 8, 6), color: COW_B, m: M(-0.575, 0.32, 0, 0, 0, 0, 0.8, 1.5, 0.8) });
  return merge(parts);
}
// голова: начало координат — у основания (на конце шеи), морда вперёд по +X
export function cowHeadGeometry() {
  const parts = [
    { geo: new THREE.SphereGeometry(0.12, 14, 11), color: COW_B, m: M(0.07, 0.02, 0, 0, 0, -0.35, 1.25, 0.9, 0.85) },  // голова
    { geo: new THREE.SphereGeometry(0.075, 10, 8), color: COW_W, m: M(0.13, 0.02, 0, 0, 0, -0.5, 1.4, 0.55, 0.62) },   // белая проточина
    { geo: new THREE.SphereGeometry(0.075, 12, 9), color: PINK, m: M(0.21, -0.07, 0, 0, 0, -0.4, 0.95, 0.8, 1.1) },    // нос-морда
    { geo: new THREE.SphereGeometry(0.014, 6, 4), color: 0x5a2a2a, m: M(0.27, -0.06, 0.03) },                         // ноздри
    { geo: new THREE.SphereGeometry(0.014, 6, 4), color: 0x5a2a2a, m: M(0.27, -0.06, -0.03) },
  ];
  for (const s of [1, -1]) {
    parts.push({ geo: new THREE.SphereGeometry(0.02, 8, 6), color: 0x111111, m: M(0.1, 0.07, s * 0.085) });                      // глаза
    parts.push({ geo: new THREE.SphereGeometry(0.05, 8, 6), color: COW_B, m: M(0.0, 0.07, s * 0.13, s * 0.4, 0, 0, 0.55, 0.3, 1) }); // уши
    parts.push({ geo: new THREE.SphereGeometry(0.03, 8, 6), color: PINK, m: M(0.005, 0.068, s * 0.14, s * 0.4, 0, 0, 0.45, 0.2, 0.8) });
    parts.push({ geo: new THREE.ConeGeometry(0.018, 0.08, 6), color: 0xefe3c4, m: M(0.03, 0.13, s * 0.06, s * -0.6, 0, -0.2) });  // рожки
  }
  return merge(parts);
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
  b.cowBodies = new THREE.InstancedMesh(cowBodyGeometry(), mats.vcol, 5);
  b.cowHeads = new THREE.InstancedMesh(cowHeadGeometry(), mats.vcol, 5);
  for (const m of [b.cowBodies, b.cowHeads]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(m); }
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

const NECK = new THREE.Vector3(0.52, 0.81, 0);
const COW_S = 0.8;   // корова чуть меньше натуральной — чтобы в загоне было просторно
function animateCows(b, n, dt, time, hungry) {
  const ai = b.cowAI, cnt = Math.min(n, 5);
  while (ai.length < cnt) { const k = ai.length; ai.push({ x: 0.5 + (k % 2) * 0.3, z: -0.8 + k * 0.55, tx: 0, tz: 0, yaw: rnd(0, 6), wait: rnd(1, 4), graze: rnd(0, 1), moving: false }); }
  // коровы расходятся, если подошли вплотную
  for (let i = 0; i < cnt; i++) for (let j = i + 1; j < cnt; j++) {
    const a = ai[i], o = ai[j], dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < 0.62) { const push = (0.62 - d) * 0.5 * Math.min(1, dt * 4) / d; a.x -= dx * push; a.z -= dz * push; o.x += dx * push; o.z += dz * push; }
  }
  for (const c of ai) { c.x = Math.min(1.0, Math.max(-0.45, c.x)); c.z = Math.min(0.95, Math.max(-0.95, c.z)); }
  for (let i = 0; i < cnt; i++) {
    const c = ai[i];
    c.wait -= dt;
    if (c.wait <= 0 && !c.moving) {
      if (!hungry && Math.random() < 0.4) { c.tx = -0.42; c.tz = rnd(-0.8, 0.8); }   // к яслям
      else { c.tx = rnd(0.0, 0.95); c.tz = rnd(-0.9, 0.9); }
      // не наезжать на соседок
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
      else if (Math.abs(dy) < 0.6) { const sp = 0.16 * dt; c.x += dx / d * Math.min(sp, d); c.z += dz / d * Math.min(sp, d); walk = 1; }
    }
    // голова: идёт — поднята и чуть кивает; стоит — щиплет траву (или ест из яслей)
    const target = walk ? 0.1 + Math.sin(time * 4 + i) * 0.06 : (Math.sin(time * 0.35 + i * 1.7) > -0.3 ? -0.95 : 0.05);
    c.graze += (target - c.graze) * Math.min(1, dt * 1.6);
    const sway = Math.sin(time * 1.3 + i) * 0.04;
    _q.setFromEuler(_e.set(0, c.yaw, 0));
    _m.compose(_p.set(c.x, walk ? Math.abs(Math.sin(time * 5 + i)) * 0.008 : 0, c.z), _q, _s.set(COW_S, COW_S, COW_S));
    b.cowBodies.setMatrixAt(i, _m);
    _m2.compose(NECK, _q.setFromEuler(_e.set(sway, sway * 2, c.graze)), _s.set(1, 1, 1));
    _m2.premultiply(_m);
    b.cowHeads.setMatrixAt(i, _m2);
  }
  b.cowBodies.count = b.cowHeads.count = cnt;
  b.cowBodies.instanceMatrix.needsUpdate = b.cowHeads.instanceMatrix.needsUpdate = true;
}
