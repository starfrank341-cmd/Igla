// Ферма, этап 3: переработка.
//  • Мельница: пшеница ×2 → мука; • Пекарня: мука + яйцо → хлеб; • Сыроварня: молоко ×2 → сыр.
// Сырьё — из инвентаря (нажать на постройку) или по конвейеру, упёртому в постройку. Готовое забирается нажатием
// или само уезжает на конвейер, который начинается у постройки (так же работают курятник и коровник).
// Производство идёт по реальному времени (и пока игра закрыта). Цена продукта = цена сырья × mult — переработка
// всегда выгоднее продажи сырья.
// Модели: статика склеивается (bake.js); двигаются только крылья мельницы, дым пекарни и запасы у построек.
import * as THREE from '../vendor/three.module.min.js';
import { CROPS } from './config.js';
import { GOODS } from './livestock.js';
import { incomeMult, strawValue, runtime } from './state.js';
import { textTexture } from './world.js';

// ---------- продукты и рецепты ----------
export const PRODUCTS = {
  flour:  { name: 'Мука', icon: '🥣', from: { wheat: 2 }, mult: 2.5 },
  bread:  { name: 'Хлеб', icon: '🍞', from: { flour: 1, egg: 1 }, mult: 2.2 },
  cheese: { name: 'Сыр',  icon: '🧀', from: { milk: 2 }, mult: 2.0 },
};
// time — секунд на 1 продукт; inCap — сколько сырья каждого вида помещается; outCap — склад готового;
// bundle — сколько штук уезжает на конвейер за раз
export const RECIPES = {
  mill:   { out: 'flour',  inputs: { wheat: 2 }, time: 12, inCap: 60, outCap: 30, bundle: 2 },
  bakery: { out: 'bread',  inputs: { flour: 1, egg: 1 }, time: 20, inCap: 30, outCap: 20, bundle: 2 },
  dairy:  { out: 'cheese', inputs: { milk: 2 }, time: 30, inCap: 30, outCap: 15, bundle: 1 },
};
export const ITEM_ORDER = ['wheat', 'carrot', 'sunflower', 'egg', 'milk', 'flour', 'bread', 'cheese'];
export function itemInfo(k) { return CROPS[k] || GOODS[k] || PRODUCTS[k] || { name: k, icon: '❔' }; }
// цена одной штуки в скупке
export function unitValue(k) {
  if (CROPS[k]) return CROPS[k].price * incomeMult();
  if (GOODS[k]) return GOODS[k].cost * GOODS[k].mult * strawValue() / (runtime.golden ? 2 : 1);
  const p = PRODUCTS[k];
  if (!p) return 0;
  let v = 0;
  for (const [s, n] of Object.entries(p.from)) v += unitValue(s) * n;
  return v * p.mult;
}
// хук: сколько чего произведено (статистика, задания) — задаёт main.js
export const procHooks = { produced: null };

const canBrew = (b, R) => Object.entries(R.inputs).every(([k, n]) => (b.inp[k] || 0) >= n);
export function isWorking(b) { const R = RECIPES[b.type]; return b.out < R.outCap && canBrew(b, R); }
// продвинуть по реальному времени; возвращает, сколько сделано
export function tickProcessing(b, now = Date.now()) {
  const R = RECIPES[b.type];
  if (!b.ts) b.ts = now;
  let t = (now - b.ts) / 1000 + (b.acc || 0);
  b.ts = now;
  let made = 0;
  for (;;) {
    if (b.out >= R.outCap || !canBrew(b, R)) { b.acc = 0; break; }   // без сырья или при полном складе время не копится
    if (t < R.time) { b.acc = t; break; }
    t -= R.time;
    for (const [k, n] of Object.entries(R.inputs)) b.inp[k] -= n;
    b.out++; made++;
  }
  if (made && procHooks.produced) procHooks.produced(R.out, made, b);
  return made;
}
export function batchProgress(b) {
  if (!isWorking(b)) return 0;
  return Math.min(1, ((b.acc || 0) + (Date.now() - b.ts) / 1000) / RECIPES[b.type].time);
}
export function secondsToNextProduct(b) {
  if (!isWorking(b)) return Infinity;
  return Math.max(0, RECIPES[b.type].time * (1 - batchProgress(b)));
}
// принять сырьё (с конвейера или из инвентаря); возвращает, сколько принято
export function acceptInput(b, k, n) {
  const R = RECIPES[b.type];
  if (!R.inputs[k]) return 0;
  tickProcessing(b);
  const room = R.inCap - (b.inp[k] || 0);
  const m = Math.max(0, Math.min(room, n));
  b.inp[k] = (b.inp[k] || 0) + m;
  return m;
}

// ---------- геометрия ----------
const _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
function merge(parts) {
  const pos = [], nrm = [], col = [];
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    _c.set(color);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(_c.r, _c.g, _c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
// брус от A до B (квадратное сечение w)
function bar(A, B, w, color) {
  const d = new THREE.Vector3().subVectors(B, A), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
  return { geo: new THREE.BoxGeometry(w, len, w), color, m: new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, V(1, 1, 1)) };
}

// мешок (лейтом): пузатый, с перевязанным горлом
export function sackGeometry(tint = 0xf1ece0) {
  const pts = [[0, 0], [0.085, 0.004], [0.122, 0.035], [0.132, 0.09], [0.122, 0.15], [0.09, 0.19], [0.05, 0.212], [0.042, 0.225], [0.058, 0.25], [0.04, 0.268], [0, 0.272]].map(([r, y]) => new THREE.Vector2(r, y));
  return merge([
    { geo: new THREE.LatheGeometry(pts, 12), color: tint },
    { geo: new THREE.TorusGeometry(0.046, 0.009, 5, 12), color: 0x8a6a40, m: M(0, 0.222, 0, Math.PI / 2, 0, 0) },
  ]);
}
// буханка хлеба с надрезами
function loafParts(x, y, z, ry = 0, s = 1) {
  const base = M(x, y, z, 0, ry, 0, s, s, s);
  const out = [{ geo: new THREE.SphereGeometry(0.1, 12, 8), color: 0xb8702c, m: base.clone().multiply(M(0, 0.045, 0, 0, 0, 0, 1.35, 0.62, 0.78)) }];
  for (let i = -1; i <= 1; i++) out.push({ geo: new THREE.BoxGeometry(0.022, 0.012, 0.09), color: 0xeac27e, m: base.clone().multiply(M(i * 0.05, 0.103, 0, 0.0, 0.5, 0)) });
  return out;
}
// головка сыра: жёлтые круги и корочка по бокам
function cheeseParts(x, y, z, s = 1) {
  return [
    { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.075, 18, 1, true), color: 0xd9a12c, m: M(x, y + 0.0375 * s, z, 0, 0, 0, s, s, s) },
    { geo: new THREE.CircleGeometry(0.1, 18), color: 0xf2c94a, m: M(x, y + 0.075 * s, z, -Math.PI / 2, 0, 0, s, s, s) },
  ];
}
// бидон
export function canGeometry() {
  return merge([
    { geo: new THREE.CylinderGeometry(0.09, 0.1, 0.2, 14), color: 0xc8cfd4, m: M(0, 0.1, 0) },
    { geo: new THREE.CylinderGeometry(0.05, 0.09, 0.07, 14), color: 0xc8cfd4, m: M(0, 0.235, 0) },
    { geo: new THREE.CylinderGeometry(0.058, 0.058, 0.04, 14), color: 0x8a949b, m: M(0, 0.29, 0) },
    { geo: new THREE.TorusGeometry(0.1, 0.008, 4, 16), color: 0x8a949b, m: M(0, 0.15, 0, Math.PI / 2, 0, 0) },
  ]);
}
// сноп пшеницы
function sheafParts(x, z, ry = 0, s = 1) {
  const base = M(x, 0, z, 0, ry, 0.06, s, s, s);
  const out = [];
  out.push({ geo: new THREE.CylinderGeometry(0.06, 0.085, 0.36, 10), color: 0xcfa548, m: base.clone().multiply(M(0, 0.18, 0)) });
  out.push({ geo: new THREE.ConeGeometry(0.12, 0.2, 10), color: 0xe2bf5c, m: base.clone().multiply(M(0, 0.44, 0, Math.PI, 0, 0)) });   // колосья раскинуты кверху
  out.push({ geo: new THREE.TorusGeometry(0.068, 0.012, 5, 12), color: 0x8a6a30, m: base.clone().multiply(M(0, 0.22, 0, Math.PI / 2, 0, 0)) });
  return out;
}
// ящик для конвейера и «горка» содержимого (тонируется по виду: яйца, хлеб, сыр…)
export function crateGeometry() {
  const P = [];
  const W = 0.34, D = 0.28, H = 0.15, T = 0.018, WOOD = 0x9a6a3c, DARK = 0x6e4826;
  P.push({ geo: new THREE.BoxGeometry(W, T, D), color: DARK, m: M(0, T / 2, 0) });
  for (const s of [1, -1]) {
    for (const y of [0.04, 0.11]) P.push({ geo: new THREE.BoxGeometry(W, 0.05, T), color: WOOD, m: M(0, y, s * (D / 2 - T / 2)) });
    for (const y of [0.04, 0.11]) P.push({ geo: new THREE.BoxGeometry(T, 0.05, D - 2 * T), color: WOOD, m: M(s * (W / 2 - T / 2), y, 0) });
    for (const z of [1, -1]) P.push({ geo: new THREE.BoxGeometry(0.03, H, 0.03), color: DARK, m: M(s * (W / 2 - 0.012), H / 2, z * (D / 2 - 0.012)) });
  }
  return merge(P);
}
export function fillGeometry() {
  const P = [];
  for (const [x, z, s] of [[-0.09, -0.06, 1], [0, -0.07, 0.95], [0.09, -0.05, 1.05], [-0.08, 0.06, 0.95], [0.01, 0.06, 1.05], [0.1, 0.07, 0.9], [-0.03, 0, 1.1], [0.06, 0, 1]])
    P.push({ geo: new THREE.SphereGeometry(0.05, 9, 7), color: 0xffffff, m: M(x, 0.13, z, 0, x * 9, 0, s * 1.15, s * 0.8, s) });
  return merge(P);
}
export const GOOD_SHAPE = { egg: 'crate', bread: 'crate', cheese: 'crate', carrot: 'crate', sunflower: 'crate', flour: 'sack', wheat: 'sack', milk: 'can' };
export const FILL_COLOR = { egg: 0xf3e6cc, bread: 0xc07a34, cheese: 0xf0c13c, carrot: 0xf08424, sunflower: 0xf5c518 };
export const SACK_COLOR = { flour: 0xf3efe6, wheat: 0xd6b97a };

// ---------- текстуры ----------
export function brickTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a7a6a'; g.fillRect(0, 0, 128, 128);                 // раствор
  const bh = 16, bw = 32;
  for (let r = 0; r < 8; r++) for (let i = -1; i < 5; i++) {
    const x = i * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
    const h = 8 + Math.random() * 8, l = 30 + Math.random() * 12;
    g.fillStyle = `hsl(${h}, ${42 + Math.random() * 18}%, ${l}%)`;
    g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x + 1.5, y + 1.5, bw - 3, 3);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
export function plasterTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#efe8d8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = Math.random(); g.fillStyle = `rgba(${v < 0.5 ? '120,100,70' : '255,255,255'},${0.04 + Math.random() * 0.05})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 4, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// двускатная крыша, конёк вдоль X: ширина (по Z) W, длина (по X) L, высота h; материалы [фронтоны, скаты]
function gableRoof(W, L, h, mats) {
  const s = new THREE.Shape();
  s.moveTo(-W / 2, 0); s.lineTo(0, h); s.lineTo(W / 2, 0); s.lineTo(-W / 2, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false });
  geo.translate(0, 0, -L / 2);
  geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, mats);
}
// табличка-вывеска над дверью
function signBoard(text, w, bg, fg) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.25), new THREE.MeshBasicMaterial({ map: textTexture(text, 256, 64, bg, fg) }));
}

// ---------- статусная табличка: сырьё → продукт, полоска текущей партии ----------
function makeProcSign() {
  const c = document.createElement('canvas'); c.width = 320; c.height = 120;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(1.34, 0.5, 1);
  sp.userData = { c, tex, key: '' };
  return sp;
}
function drawProcSign(sp, b) {
  const R = RECIPES[b.type], working = isWorking(b);
  const prog = working ? Math.floor(batchProgress(b) * 16) : -1;
  const key = Object.keys(R.inputs).map(k => b.inp[k] || 0).join(',') + '|' + b.out + '|' + prog;
  if (sp.userData.key === key) return;
  sp.userData.key = key;
  const { c, tex } = sp.userData, g = c.getContext('2d');
  g.clearRect(0, 0, 320, 120);
  g.fillStyle = 'rgba(30,21,14,.88)'; g.strokeStyle = '#5a4430'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(4, 4, 312, 112, 18); g.fill(); g.stroke();
  g.textBaseline = 'middle';
  let x = 18;
  const icon = (k, n, gold) => {
    g.font = '34px sans-serif'; g.textAlign = 'left'; g.fillStyle = '#fff';
    g.fillText(itemInfo(k).icon, x, 44); x += 42;
    g.font = '900 28px Rubik, sans-serif'; g.fillStyle = gold ? '#ffd36a' : '#f1e4c6';
    const s = String(n); g.fillText(s, x, 46); x += g.measureText(s).width + 12;
  };
  for (const k of Object.keys(R.inputs)) icon(k, b.inp[k] || 0, false);
  g.font = '900 30px Rubik, sans-serif'; g.fillStyle = '#c4ae86'; g.fillText('→', x, 44); x += 38;
  icon(R.out, b.out, b.out >= R.outCap);
  // полоска партии
  g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(18, 84, 284, 18, 9); g.fill();
  if (working) { g.fillStyle = '#d9a441'; g.beginPath(); g.roundRect(18, 84, Math.max(18, 284 * prog / 16), 18, 9); g.fill(); }
  else {
    g.fillStyle = b.out >= R.outCap ? '#ffd36a' : '#ff9a6a'; g.font = '900 16px Rubik, sans-serif'; g.textAlign = 'center';
    g.fillText(b.out >= R.outCap ? 'склад полон' : 'нет сырья', 160, 94);
  }
  tex.needsUpdate = true;
}

// ---------- мельница 2×2: белёная восьмигранная башня с галереей, шатровая крыша, крылья с решёткой и парусиной ----------
function sailsGeometry() {
  const P = [], CLOTH = 0xeadfc6, FRAME = 0x5e4028;
  P.push({ geo: new THREE.CylinderGeometry(0.1, 0.1, 0.16, 14), color: FRAME, m: M(0, 0, 0, 0, 0, Math.PI / 2) });
  P.push({ geo: new THREE.SphereGeometry(0.075, 12, 8), color: 0x3a2818, m: M(0.08, 0, 0) });
  for (let k = 0; k < 4; k++) {
    const rot = new THREE.Matrix4().makeRotationX(k * Math.PI / 2);
    const add = (geo, color, m) => P.push({ geo, color, m: rot.clone().multiply(m) });
    add(new THREE.BoxGeometry(0.05, 1.34, 0.05), FRAME, M(0.02, 0.69, 0));                                   // махавка
    for (const z of [0.05, 0.32]) add(new THREE.BoxGeometry(0.024, 1.0, 0.024), FRAME, M(0.03, 0.81, z));     // рейки решётки
    for (let i = 0; i <= 7; i++) add(new THREE.BoxGeometry(0.02, 0.02, 0.3), FRAME, M(0.03, 0.31 + i * 0.143, 0.185));
    add(new THREE.PlaneGeometry(0.26, 0.97), CLOTH, M(0.042, 0.81, 0.185, 0, Math.PI / 2, 0));               // парусина спереди
    add(new THREE.PlaneGeometry(0.26, 0.97), 0xd8ccb0, M(0.018, 0.81, 0.185, 0, -Math.PI / 2, 0));           // и сзади
  }
  return merge(P);
}
export function makeMill(b, mats) {
  const g = new THREE.Group();
  const P = [];
  const STONE = 0x8d877c, TRIM = 0x3c2a1a, WOOD = 0x7a5232;
  const Y0 = 0.3, H = 2.3, R0 = 0.74, R1 = 0.5, AP = Math.cos(Math.PI / 8);
  const rAt = y => R0 + (R1 - R0) * (y - Y0) / H;
  P.push({ geo: new THREE.CylinderGeometry(0.84, 0.9, Y0, 8), color: STONE, m: M(0, Y0 / 2, 0, 0, Math.PI / 8, 0) });           // цоколь
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(R1, R0, H, 8), mats.millWall);
  tower.position.y = Y0 + H / 2; tower.rotation.y = Math.PI / 8; g.add(tower);
  for (const y of [Y0 + 0.035, Y0 + H * 0.36, Y0 + H - 0.035]) P.push({ geo: new THREE.CylinderGeometry(rAt(y) + 0.03, rAt(y) + 0.03, 0.07, 8), color: TRIM, m: M(0, y, 0, 0, Math.PI / 8, 0) });
  for (let k = 0; k < 8; k++) {                                                                                   // рёбра башни
    const a = Math.PI / 8 + k * Math.PI / 4;
    P.push(bar(V(Math.sin(a) * (R0 + 0.005), Y0, Math.cos(a) * (R0 + 0.005)), V(Math.sin(a) * (R1 + 0.005), Y0 + H, Math.cos(a) * (R1 + 0.005)), 0.05, TRIM));
  }
  // дверь на грани −X (грань наклонена внутрь вместе с башней)
  const tilt = Math.atan((R0 - R1) * AP / H);
  const dy = Y0 + 0.26, dx = -(rAt(dy) * AP) - 0.012;   // под галереей
  P.push({ geo: new THREE.BoxGeometry(0.03, 0.5, 0.38), color: 0x5a3a22, m: M(dx, dy, 0, 0, 0, -tilt) });
  for (const z of [-0.21, 0.21]) P.push({ geo: new THREE.BoxGeometry(0.04, 0.54, 0.05), color: TRIM, m: M(dx - 0.005, dy + 0.01, z, 0, 0, -tilt) });
  P.push({ geo: new THREE.BoxGeometry(0.04, 0.05, 0.48), color: TRIM, m: M(dx + 0.028, dy + 0.28, 0, 0, 0, -tilt) });
  for (let i = -1; i <= 1; i++) P.push({ geo: new THREE.BoxGeometry(0.035, 0.46, 0.012), color: 0x3a2616, m: M(dx - 0.012, dy, i * 0.12, 0, 0, -tilt) });
  P.push({ geo: new THREE.BoxGeometry(0.3, 0.08, 0.6), color: STONE, m: M(-0.92, 0.04, 0) });                     // ступень
  // окна на гранях ±Z и +X (на двух высотах)
  for (const [ay, wy] of [[0, 1.55], [Math.PI, 1.55], [0, 2.3], [Math.PI, 2.25], [Math.PI / 2, 2.0]]) {
    const ap = rAt(wy) * AP + 0.012, nx = Math.sin(ay), nz = Math.cos(ay);
    // поворот к грани и наклон вместе с ней (верх — к центру башни)
    const m = new THREE.Matrix4().compose(V(nx * ap, wy, nz * ap), new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, ay, 0, 'YXZ')), V(1, 1, 1));
    P.push({ geo: new THREE.BoxGeometry(0.22, 0.26, 0.02), color: 0x2b3a44, m: m.clone().multiply(M(0, 0, 0.005)) });
    P.push({ geo: new THREE.BoxGeometry(0.27, 0.035, 0.035), color: 0xf2ead8, m: m.clone().multiply(M(0, 0.14, 0.01)) });
    P.push({ geo: new THREE.BoxGeometry(0.27, 0.035, 0.05), color: 0xf2ead8, m: m.clone().multiply(M(0, -0.14, 0.02)) });
    for (const sx of [-1, 1]) P.push({ geo: new THREE.BoxGeometry(0.035, 0.28, 0.035), color: 0xf2ead8, m: m.clone().multiply(M(sx * 0.125, 0, 0.01)) });
    P.push({ geo: new THREE.BoxGeometry(0.02, 0.26, 0.025), color: 0xf2ead8, m: m.clone().multiply(M(0, 0, 0.012)) });
  }
  // галерея на высоте 1.12: дощатый настил, перила, подкосы
  const GY = 0.9;   // ниже концов крыльев — крылья проходят над перилами
  P.push({ geo: new THREE.CylinderGeometry(0.97, 0.97, 0.05, 8), color: WOOD, m: M(0, GY, 0, 0, Math.PI / 8, 0) });
  for (let k = 0; k < 8; k++) {
    const a = Math.PI / 8 + k * Math.PI / 4, px = Math.sin(a) * 0.93, pz = Math.cos(a) * 0.93;
    P.push({ geo: new THREE.BoxGeometry(0.04, 0.34, 0.04), color: TRIM, m: M(px, GY + 0.17, pz) });
    P.push(bar(V(Math.sin(a) * rAt(0.55), 0.55, Math.cos(a) * rAt(0.55)), V(px * 0.97, GY - 0.02, pz * 0.97), 0.04, TRIM));
  }
  P.push({ geo: new THREE.CylinderGeometry(0.94, 0.94, 0.035, 8, 1, true), color: WOOD, m: M(0, GY + 0.33, 0, 0, Math.PI / 8, 0) });
  P.push({ geo: new THREE.CylinderGeometry(0.94, 0.94, 0.025, 8, 1, true), color: WOOD, m: M(0, GY + 0.18, 0, 0, Math.PI / 8, 0) });
  // шатровая крыша с флюгером, вал крыльев
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.64, 0.72, 8), mats.roof);
  roof.position.y = Y0 + H + 0.36; roof.rotation.y = Math.PI / 8; g.add(roof);
  P.push({ geo: new THREE.CylinderGeometry(0.66, 0.66, 0.06, 8), color: TRIM, m: M(0, Y0 + H + 0.02, 0, 0, Math.PI / 8, 0) });
  P.push({ geo: new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), color: 0x2a2a2e, m: M(0, Y0 + H + 0.86, 0) });
  P.push({ geo: new THREE.SphereGeometry(0.04, 10, 8), color: 0xc9a034, m: M(0, Y0 + H + 0.76, 0) });
  P.push({ geo: new THREE.BoxGeometry(0.2, 0.08, 0.008), color: 0x2a2a2e, m: M(0.06, Y0 + H + 0.95, 0) });           // флюгер
  const HY = Y0 + H + 0.12;
  P.push({ geo: new THREE.CylinderGeometry(0.05, 0.06, 0.6, 10), color: 0x4a3220, m: M(0.6, HY, 0, 0, 0, Math.PI / 2) });
  const st = new THREE.Mesh(merge(P), mats.vcol);
  g.add(st);
  b.sails = new THREE.Group();
  b.sails.add(new THREE.Mesh(sailsGeometry(), mats.vcol));
  b.sails.position.set(0.92, HY, 0);
  b.sails.rotation.x = 0.4;
  g.add(b.sails);
  b.spin = 0;
  // запасы: мешки муки у двери, снопы пшеницы у стены
  b.stockOut = [];
  const sack = sackGeometry();
  for (const [x, y, z, r] of [[-0.62, 0, 0.46, 0.2], [-0.78, 0, 0.62, -0.4], [-0.6, 0, 0.7, 0.9], [-0.72, 0.21, 0.58, 0.3]]) {
    const s = new THREE.Mesh(sack, mats.vcol); s.position.set(x, y, z); s.rotation.set(y ? 1.2 : 0, r, y ? 0.2 : 0);
    g.add(s); b.stockOut.push(s);
  }
  b.stockIn = { wheat: [] };
  for (const [x, z, r] of [[0.15, -0.8, 0], [0.42, -0.78, 1], [-0.12, -0.84, 2]]) {
    const s = new THREE.Mesh(merge(sheafParts(0, 0, r)), mats.vcol); s.position.set(x, 0, z);
    g.add(s); b.stockIn.wheat.push(s);
  }
  b.sign = makeProcSign(); b.sign.position.set(0, 3.9, 0); g.add(b.sign);
  return g;
}

// ---------- пекарня 2×2: кирпичный домик, черепичная крыша, труба с дымом, тёплые окна, полка с хлебом ----------
export function makeBakery(b, mats) {
  const g = new THREE.Group();
  const P = [];
  const STONE = 0x8a857a, TRIM = 0x4a3020, LIGHT = 0xd9cfbd;
  const W = 1.45, D = 1.5, H = 1.02, Y0 = 0.16, X0 = -0.16;
  P.push({ geo: new THREE.BoxGeometry(W + 0.1, Y0, D + 0.1), color: STONE, m: M(X0, Y0 / 2, 0) });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats.brick); walls.position.set(X0, Y0 + H / 2, 0); g.add(walls);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) {                                // угловые камни
    const long = i % 2 === 0;
    P.push({ geo: new THREE.BoxGeometry(long ? 0.2 : 0.12, 0.17, long ? 0.12 : 0.2), color: LIGHT, m: M(X0 + sx * (W / 2 - (long ? 0.08 : 0.04) + 0.012), Y0 + 0.1 + i * 0.2, sz * (D / 2 - (long ? 0.04 : 0.08) + 0.012)) });
  }
  const RY = Y0 + H;
  const roof = gableRoof(D + 0.26, W + 0.28, 0.72, [mats.brick, mats.roof]); roof.position.set(X0, RY, 0); g.add(roof);
  P.push({ geo: new THREE.BoxGeometry(W + 0.34, 0.07, 0.08), color: TRIM, m: M(X0, RY + 0.73, 0) });                // конёк
  P.push({ geo: new THREE.BoxGeometry(W + 0.02, 0.06, D + 0.02), color: TRIM, m: M(X0, RY - 0.01, 0) });             // пояс под крышей
  // труба на заднем скате
  const CX = X0 - 0.36, CZ = -0.4, CH = 0.82;
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.26, CH, 0.26), mats.brick); chim.position.set(CX, RY + 0.28 + CH / 2, CZ); g.add(chim);
  P.push({ geo: new THREE.BoxGeometry(0.32, 0.06, 0.32), color: 0x3c3a38, m: M(CX, RY + 0.28 + CH, CZ) });
  // фасад +X: дверь, козырёк, окна, вывеска
  const FX = X0 + W / 2;
  P.push({ geo: new THREE.BoxGeometry(0.03, 0.72, 0.4), color: 0x6a3f20, m: M(FX + 0.012, Y0 + 0.36, 0) });
  for (let i = -1; i <= 1; i++) P.push({ geo: new THREE.BoxGeometry(0.035, 0.68, 0.01), color: 0x4a2a14, m: M(FX + 0.03, Y0 + 0.36, i * 0.13) });
  P.push({ geo: new THREE.SphereGeometry(0.02, 8, 6), color: 0xc9a034, m: M(FX + 0.04, Y0 + 0.36, 0.13) });
  for (const z of [-0.23, 0.23]) P.push({ geo: new THREE.BoxGeometry(0.05, 0.8, 0.06), color: TRIM, m: M(FX + 0.02, Y0 + 0.4, z) });
  P.push({ geo: new THREE.BoxGeometry(0.05, 0.06, 0.52), color: TRIM, m: M(FX + 0.02, Y0 + 0.78, 0) });
  P.push({ geo: new THREE.BoxGeometry(0.34, 0.03, 0.66), color: 0x7a3a24, m: M(FX + 0.15, Y0 + 0.9, 0, 0, 0, -0.35) });   // козырёк
  for (const z of [-0.3, 0.3]) P.push(bar(V(FX + 0.01, Y0 + 0.72, z), V(FX + 0.27, Y0 + 0.86, z), 0.025, TRIM));
  b.winGlow = new THREE.MeshBasicMaterial({ color: 0x6b4a2a });
  const win = (x, y, z, ry) => {
    const m = M(x, y, z, 0, ry, 0);
    const gw = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.32), b.winGlow); gw.applyMatrix4(m.clone().multiply(M(0, 0, 0.004))); g.add(gw);
    P.push({ geo: new THREE.BoxGeometry(0.36, 0.04, 0.05), color: TRIM, m: m.clone().multiply(M(0, 0.18, 0.02)) });
    P.push({ geo: new THREE.BoxGeometry(0.4, 0.045, 0.08), color: LIGHT, m: m.clone().multiply(M(0, -0.18, 0.035)) });
    for (const sx of [-1, 1]) P.push({ geo: new THREE.BoxGeometry(0.04, 0.38, 0.05), color: TRIM, m: m.clone().multiply(M(sx * 0.17, 0, 0.02)) });
    P.push({ geo: new THREE.BoxGeometry(0.02, 0.32, 0.03), color: TRIM, m: m.clone().multiply(M(0, 0, 0.012)) });
    P.push({ geo: new THREE.BoxGeometry(0.3, 0.02, 0.03), color: TRIM, m: m.clone().multiply(M(0, 0, 0.012)) });
  };
  win(FX + 0.003, Y0 + 0.52, -0.52, Math.PI / 2);
  win(FX + 0.003, Y0 + 0.52, 0.52, Math.PI / 2);
  win(X0, Y0 + 0.55, D / 2 + 0.003, 0);
  win(X0, Y0 + 0.55, -D / 2 - 0.003, Math.PI);
  const sb = signBoard('ПЕКАРНЯ', 0.66, '#5a3418', '#ffe2a8'); sb.position.set(FX + 0.152, RY + 0.21, 0); sb.rotation.y = Math.PI / 2; g.add(sb);   // во фронтоне, над козырьком
  // полка с хлебом у фасада
  const SX = 0.74, SZ = -0.56;
  P.push({ geo: new THREE.BoxGeometry(0.3, 0.035, 0.6), color: 0x8a5a30, m: M(SX, 0.42, SZ) });
  P.push({ geo: new THREE.BoxGeometry(0.3, 0.03, 0.6), color: 0x8a5a30, m: M(SX, 0.18, SZ) });
  for (const x of [-0.13, 0.13]) for (const z of [-0.27, 0.27]) P.push({ geo: new THREE.BoxGeometry(0.035, 0.44, 0.035), color: TRIM, m: M(SX + x, 0.22, SZ + z) });
  // бочка
  P.push({ geo: new THREE.CylinderGeometry(0.13, 0.13, 0.34, 14), color: 0x8a5a30, m: M(0.6, 0.17, 0.72) });
  for (const y of [0.05, 0.29]) P.push({ geo: new THREE.CylinderGeometry(0.135, 0.135, 0.025, 14), color: 0x3a3a3a, m: M(0.6, y, 0.72) });
  const st = new THREE.Mesh(merge(P), mats.vcol);
  g.add(st);
  b.stockOut = [];
  for (const [x, y, z, r] of [[SX, 0.44, SZ - 0.17, 0.2], [SX, 0.44, SZ, -0.1], [SX, 0.44, SZ + 0.17, 0.15], [SX, 0.2, SZ - 0.17, 0], [SX, 0.2, SZ, 0.2], [SX, 0.2, SZ + 0.17, -0.2]]) {
    const l = new THREE.Mesh(merge(loafParts(0, 0, 0, Math.PI / 2 + r)), mats.vcol); l.position.set(x, y, z);
    g.add(l); b.stockOut.push(l);
  }
  b.stockIn = { flour: [], egg: [] };
  const sack = sackGeometry();
  for (const [x, z, r] of [[0.76, 0.38, 0.3], [0.86, 0.18, -0.4]]) { const s = new THREE.Mesh(sack, mats.vcol); s.position.set(x, 0, z); s.rotation.y = r; g.add(s); b.stockIn.flour.push(s); }
  // корзина с яйцами
  const basket = new THREE.Mesh(merge([
    { geo: new THREE.CylinderGeometry(0.13, 0.1, 0.1, 14, 1, true), color: 0x9a7040, m: M(0, 0.05, 0) },
    { geo: new THREE.CircleGeometry(0.1, 14), color: 0x7a5530, m: M(0, 0.005, 0, -Math.PI / 2, 0, 0) },
    { geo: new THREE.TorusGeometry(0.13, 0.012, 5, 16), color: 0x7a5530, m: M(0, 0.1, 0, Math.PI / 2, 0, 0) },
  ]), mats.vcol);
  basket.position.set(0.44, 0, 0.82); g.add(basket);
  for (const [x, z] of [[-0.04, -0.03], [0.04, -0.02], [0, 0.04], [-0.05, 0.05], [0.06, 0.05]]) {
    const e = new THREE.Mesh(mats.eggGeo, mats.egg); e.position.set(0.44 + x, 0.09, 0.82 + z); g.add(e); b.stockIn.egg.push(e);
  }
  // дым из трубы
  b.puffs = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: mats.smokeMap, transparent: true, depthWrite: false, color: 0xd8d4cc, opacity: 0 }));
    p.position.set(CX, RY + 0.28 + CH + 0.1, CZ); p.userData.ph = i / 4;
    g.add(p); b.puffs.push(p);
  }
  b.chimTop = new THREE.Vector3(CX, RY + 0.28 + CH + 0.08, CZ);
  b.sign = makeProcSign(); b.sign.position.set(X0, 2.75, 0); g.add(b.sign);
  return g;
}

// ---------- сыроварня 2×2: фахверк (белёные стены и тёмные балки), сланцевая крыша, полка с сырами, бидоны ----------
export function makeDairy(b, mats) {
  const g = new THREE.Group();
  const P = [];
  const STONE = 0x8a857a, BEAM = 0x3d2b1c;
  const W = 1.5, D = 1.42, H = 1.05, Y0 = 0.14, X0 = -0.14;
  P.push({ geo: new THREE.BoxGeometry(W + 0.1, Y0, D + 0.1), color: STONE, m: M(X0, Y0 / 2, 0) });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), mats.plaster); walls.position.set(X0, Y0 + H / 2, 0); g.add(walls);
  const RY = Y0 + H, B = 0.06, o = 0.012;
  // балки фахверка по всем четырём стенам
  const face = (cx, cz, nx, nz, len) => {          // стена с центром (cx, cz), нормаль (nx, nz), длина len
    const tx = -nz, tz = nx;
    const at = (u, y) => V(cx + tx * u + nx * o, y, cz + tz * u + nz * o);
    P.push(bar(at(-len / 2, Y0 + 0.03), at(len / 2, Y0 + 0.03), B, BEAM));
    P.push(bar(at(-len / 2, RY - 0.03), at(len / 2, RY - 0.03), B, BEAM));
    P.push(bar(at(-len / 2, Y0 + H * 0.5), at(len / 2, Y0 + H * 0.5), B * 0.8, BEAM));
    const n = Math.max(2, Math.round(len / 0.5));
    for (let i = 0; i <= n; i++) P.push(bar(at(-len / 2 + len * i / n, Y0), at(-len / 2 + len * i / n, RY), B, BEAM));
    for (let i = 0; i < n; i += 2) P.push(bar(at(-len / 2 + len * i / n, Y0 + H * 0.5), at(-len / 2 + len * (i + 1) / n, RY - 0.03), B * 0.8, BEAM));
  };
  face(X0, D / 2, 0, 1, W); face(X0, -D / 2, 0, -1, W); face(X0 - W / 2, 0, -1, 0, D);
  // фасад +X: только стойки и пояса (там дверь и окно)
  const FX = X0 + W / 2;
  for (const z of [-D / 2, -0.3, 0.3, D / 2]) P.push(bar(V(FX + o, Y0, z), V(FX + o, RY, z), B, BEAM));
  for (const y of [Y0 + 0.03, RY - 0.03]) P.push(bar(V(FX + o, y, -D / 2), V(FX + o, y, D / 2), B, BEAM));
  const roof = gableRoof(D + 0.26, W + 0.26, 0.68, [mats.plaster, mats.slate]); roof.position.set(X0, RY, 0); g.add(roof);
  P.push({ geo: new THREE.BoxGeometry(W + 0.32, 0.07, 0.08), color: BEAM, m: M(X0, RY + 0.69, 0) });
  // круглое окошко во фронтоне, дверь с окном, окно рядом
  P.push({ geo: new THREE.TorusGeometry(0.12, 0.025, 6, 18), color: BEAM, m: M(FX + 0.158, RY + 0.27, 0, 0, Math.PI / 2, 0) });
  P.push({ geo: new THREE.CircleGeometry(0.11, 18), color: 0x2b3a44, m: M(FX + 0.145, RY + 0.27, 0, 0, Math.PI / 2, 0) });
  for (const r of [0, Math.PI / 2]) P.push({ geo: new THREE.BoxGeometry(0.012, 0.22, 0.018), color: BEAM, m: M(FX + 0.15, RY + 0.27, 0, r, 0, 0) });   // переплёт
  P.push({ geo: new THREE.BoxGeometry(0.03, 0.72, 0.4), color: 0x56382a, m: M(FX + 0.015, Y0 + 0.36, 0.0) });
  P.push({ geo: new THREE.BoxGeometry(0.032, 0.16, 0.2), color: 0x2b3a44, m: M(FX + 0.02, Y0 + 0.56, 0) });
  P.push({ geo: new THREE.SphereGeometry(0.02, 8, 6), color: 0xc9a034, m: M(FX + 0.04, Y0 + 0.34, 0.14) });
  for (const z of [-0.5, 0.5]) {
    P.push({ geo: new THREE.BoxGeometry(0.02, 0.3, 0.26), color: 0x2b3a44, m: M(FX + 0.008, Y0 + 0.58, z) });
    P.push({ geo: new THREE.BoxGeometry(0.06, 0.04, 0.32), color: 0xf2ead8, m: M(FX + 0.03, Y0 + 0.42, z) });
    P.push({ geo: new THREE.BoxGeometry(0.03, 0.3, 0.02), color: BEAM, m: M(FX + 0.015, Y0 + 0.58, z) });
  }
  for (const [x, z, ry] of [[X0, D / 2 + 0.008, 0], [X0, -D / 2 - 0.008, Math.PI]]) {
    P.push({ geo: new THREE.BoxGeometry(0.3, 0.28, 0.02), color: 0x2b3a44, m: M(x - 0.38, Y0 + 0.62, z, 0, ry, 0) });
    P.push({ geo: new THREE.BoxGeometry(0.3, 0.28, 0.02), color: 0x2b3a44, m: M(x + 0.38, Y0 + 0.62, z, 0, ry, 0) });
  }
  const sb = signBoard('СЫРОВАРНЯ', 0.72, '#2e3a46', '#f2e6c8'); sb.position.set(FX + 0.045, Y0 + 0.93, 0); sb.rotation.y = Math.PI / 2; g.add(sb);
  // полка для сыров (две доски на стойках) и маслобойка
  const SX = 0.72, SZ = -0.55;
  for (const y of [0.18, 0.44]) P.push({ geo: new THREE.BoxGeometry(0.3, 0.035, 0.62), color: 0x8a5a30, m: M(SX, y, SZ) });
  for (const x of [-0.13, 0.13]) for (const z of [-0.28, 0.28]) P.push({ geo: new THREE.BoxGeometry(0.035, 0.46, 0.035), color: BEAM, m: M(SX + x, 0.23, SZ + z) });
  P.push({ geo: new THREE.CylinderGeometry(0.1, 0.13, 0.42, 14), color: 0x9a6a3c, m: M(0.5, 0.21, 0.78) });
  for (const y of [0.08, 0.34]) P.push({ geo: new THREE.CylinderGeometry(0.125 - y * 0.06, 0.125 - y * 0.06, 0.02, 14), color: 0x3a3a3a, m: M(0.5, y, 0.78) });
  P.push({ geo: new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), color: 0x7a5530, m: M(0.5, 0.56, 0.78) });
  const st = new THREE.Mesh(merge(P), mats.vcol);
  g.add(st);
  b.stockOut = [];
  for (const [y, z] of [[0.2, SZ - 0.19], [0.2, SZ], [0.2, SZ + 0.19], [0.46, SZ - 0.19], [0.46, SZ], [0.46, SZ + 0.19]]) {
    const c = new THREE.Mesh(merge(cheeseParts(0, 0, 0, 0.9)), mats.vcol); c.position.set(SX, y, z);
    g.add(c); b.stockOut.push(c);
  }
  b.stockIn = { milk: [] };
  const can = canGeometry();
  for (const [x, z] of [[0.78, 0.3], [0.84, 0.52], [0.7, 0.5]]) { const c = new THREE.Mesh(can, mats.vcol); c.position.set(x, 0, z); g.add(c); b.stockIn.milk.push(c); }
  b.sign = makeProcSign(); b.sign.position.set(X0, 2.6, 0); g.add(b.sign);
  return g;
}

// ---------- анимация ----------
export function animateProcessing(b, dt, time, night, near) {
  const R = RECIPES[b.type], working = isWorking(b);
  const nOut = b.out <= 0 ? 0 : Math.max(1, Math.round(b.out * b.stockOut.length / R.outCap));
  b.stockOut.forEach((o, i) => { o.visible = i < nOut; });
  for (const [k, arr] of Object.entries(b.stockIn)) {
    const v = b.inp[k] || 0, n = v <= 0 ? 0 : Math.max(1, Math.round(v * arr.length / R.inCap));
    arr.forEach((o, i) => { o.visible = i < n; });
  }
  drawProcSign(b.sign, b);
  if (b.sails) {
    b.spin += ((working ? 1 : 0) - b.spin) * Math.min(1, dt * 0.6);
    b.sails.rotation.x -= dt * 1.5 * b.spin;
  }
  if (b.winGlow) {
    const k = Math.max(night * 0.9, working ? 0.45 + Math.sin(time * 7) * 0.05 : 0);
    b.winGlow.color.setRGB(0.42 + 0.58 * k, 0.29 + 0.45 * k, 0.16 + 0.12 * k);
  }
  if (b.puffs && near) {
    for (const p of b.puffs) {
      const t = (time * 0.35 + p.userData.ph) % 1;
      p.position.set(b.chimTop.x + Math.sin(t * 5 + p.userData.ph * 9) * 0.06 - t * 0.25, b.chimTop.y + t * 1.1, b.chimTop.z + t * 0.12);
      p.scale.setScalar(0.18 + t * 0.55);
      p.material.opacity = working ? Math.sin(t * Math.PI) * 0.55 : 0;
    }
  }
}
