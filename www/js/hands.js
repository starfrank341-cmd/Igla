// Руки фермера для вида от первого лица с настоящим хватом.
//
// Устройство кисти (локальные координаты кисти): запястье в (0,0,0), пальцы вытянуты вдоль -z,
// тыльная сторона смотрит вверх (+y), ладонь вниз. Под ладонью у основания пальцев — ОСЬ ХВАТА:
// линия, параллельная X, через точку GRIP. В позе «хват» каждый палец — цепочка из 3 фаланг,
// которые укладываются по окружности вокруг этой оси (обхватывают рукоять), большой палец ложится
// поверх пальцев. Инструменты строятся так, что их рукоять идёт вдоль X через GRIP — поэтому они
// всегда оказываются ровно внутри кулака.
import * as THREE from '../vendor/three.module.min.js';

export const GRIP = new THREE.Vector3(0, -0.027, -0.061); // центр рукояти в кулаке
const WRAP_R = 0.026;                                     // радиус, по которому идут пальцы вокруг рукояти
const FWD = new THREE.Vector3(0, 0, -1);

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

function plaidTexture() {
  return canvasTex(64, 64, (g, w) => {
    g.fillStyle = '#b8302a'; g.fillRect(0, 0, w, w);
    g.fillStyle = 'rgba(30,10,10,0.55)'; g.fillRect(0, 22, w, 12); g.fillRect(22, 0, 12, w);
    g.fillStyle = 'rgba(20,10,10,0.35)'; g.fillRect(0, 50, w, 4); g.fillRect(50, 0, 4, w);
    g.fillStyle = 'rgba(255,230,200,0.25)'; g.fillRect(0, 8, w, 2); g.fillRect(8, 0, 2, w);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * w, 1, 1); }
  }, 2, 3);
}

function wickerTexture() {
  return canvasTex(64, 32, (g, w, h) => {
    g.fillStyle = '#6e4420'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      for (let x = 0; x < w; x += 8) {
        const off = (y / 6) % 2 ? 4 : 0;
        const grd = g.createLinearGradient(0, y, 0, y + 5);
        grd.addColorStop(0, '#c9924e'); grd.addColorStop(1, '#8a5a2b');
        g.fillStyle = grd;
        g.beginPath(); g.ellipse(x + off + 4, y + 3, 4.2, 2.4, 0, 0, 6.3); g.fill();
      }
    }
  }, 4, 1);
}

// фаланга длиной L (от сустава до сустава) вдоль -z
const segCache = new Map();
function segGeo(r, L) {
  const k = r + ':' + L;
  if (!segCache.has(k)) { const g = new THREE.CapsuleGeometry(r, L, 3, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, -L / 2); segCache.set(k, g); }
  return segCache.get(k);
}

// Кисть. side: 1 — правая, -1 — левая (зеркально по X).
function makeHand(side, mats) {
  const { skin, nail } = mats;
  const hand = new THREE.Group();
  // ладонь — скруглённый брусок
  const palmG = new THREE.BoxGeometry(0.072, 0.026, 0.078, 3, 1, 3);
  const P = palmG.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    P.setY(i, P.getY(i) * (1 - 0.3 * (x * x) / 0.0013));
    P.setX(i, x * (1 - 0.1 * Math.abs(z + 0.039) / 0.078));
  }
  palmG.computeVertexNormals();
  const palm = new THREE.Mesh(palmG, skin);
  palm.position.z = -0.039;
  hand.add(palm);
  // подушечка у большого пальца
  const pad = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skin);
  pad.position.set(side * -0.024, -0.008, -0.022); pad.scale.set(1, 0.8, 1.4);
  hand.add(pad);
  // запястье
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.04, 14), skin);
  wrist.rotation.x = Math.PI / 2; wrist.position.z = 0.012; wrist.scale.set(1.2, 1, 0.78);
  hand.add(wrist);

  // пальцы: указательный → мизинец
  const fingers = [];
  const spec = [[0.95, 0.0088], [1.05, 0.0088], [1.0, 0.0084], [0.82, 0.0076]];
  for (let i = 0; i < 4; i++) {
    const [len, r] = spec[i];
    const x = side * (-0.0255 + i * 0.017);
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 8, 6), skin);
    knuckle.position.set(x, 0.002, -0.077);
    hand.add(knuckle);
    const L = [0.029 * len, 0.021 * len, 0.016 * len];
    const root = new THREE.Group(); root.position.set(x, -0.002, -0.078);
    const j2 = new THREE.Group(); j2.position.z = -L[0];
    const j3 = new THREE.Group(); j3.position.z = -L[1];
    root.add(new THREE.Mesh(segGeo(r, L[0]), skin));
    j2.add(new THREE.Mesh(segGeo(r * 0.94, L[1]), skin));
    j3.add(new THREE.Mesh(segGeo(r * 0.88, L[2]), skin));
    const n = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, 0.003, L[2] * 0.6), nail);
    n.position.set(0, r * 0.75, -L[2] * 0.62);
    j3.add(n);
    j2.add(j3); root.add(j2); hand.add(root);
    fingers.push({ root, j2, j3, L, x });
  }
  // большой палец: две фаланги
  const tRoot = new THREE.Group(); tRoot.position.set(side * -0.035, -0.008, -0.03);
  const tJ = new THREE.Group(); tJ.position.z = -0.03;
  tRoot.add(new THREE.Mesh(segGeo(0.0105, 0.03), skin));
  tJ.add(new THREE.Mesh(segGeo(0.0095, 0.024), skin));
  const tn = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.003, 0.012), nail); tn.position.set(0, 0.009, -0.016);
  tJ.add(tn);
  tRoot.add(tJ); hand.add(tRoot);

  const _t = new THREE.Vector3(), _q = new THREE.Quaternion(), _target = new THREE.Vector3();
  // позы: 'grip' — кулак вокруг оси хвата, 'open' — расслабленная ладонь
  // заранее считаем обе позы (раскрытая ладонь и кулак) и плавно смешиваем: k = 0 — открыта, 1 — сжата
  const tmpE = new THREE.Euler();
  const poses = { open: [], grip: [] };
  for (const f of fingers) {
    const ry = f.root.position.y - GRIP.y, rz = f.root.position.z - GRIP.z;
    _t.set(0, rz, -ry).normalize();
    const R = Math.max(WRAP_R, Math.hypot(ry, rz));
    poses.grip.push({ q: new THREE.Quaternion().setFromUnitVectors(FWD, _t), a2: -(f.L[0] / R) * 1.05, a3: -(f.L[1] / R) * 1.1 });
    poses.open.push({ q: new THREE.Quaternion().setFromEuler(tmpE.set(-0.12, side * (f.x * -2.0), 0)), a2: -0.2, a3: -0.16 });
  }
  _target.set(side * -0.006, GRIP.y - 0.03, GRIP.z - 0.012).sub(tRoot.position).normalize();
  const tGrip = new THREE.Quaternion().setFromUnitVectors(FWD, _target);
  _target.set(side * -0.45, -0.2, -1).normalize();
  const tOpen = new THREE.Quaternion().setFromUnitVectors(FWD, _target);
  function setPose(pose) {
    const k = typeof pose === 'number' ? Math.min(1, Math.max(0, pose)) : (pose === 'grip' ? 1 : 0);
    fingers.forEach((f, i) => {
      const o = poses.open[i], g = poses.grip[i];
      f.root.quaternion.slerpQuaternions(o.q, g.q, k);
      f.j2.rotation.set(o.a2 + (g.a2 - o.a2) * k, 0, 0);
      f.j3.rotation.set(o.a3 + (g.a3 - o.a3) * k, 0, 0);
    });
    tRoot.quaternion.slerpQuaternions(tOpen, tGrip, k);
    tJ.rotation.set(-0.15 - 0.2 * k, side * (0.2 + 0.3 * k), 0);
  }
  return { hand, setPose };
}

export const UPPER_LEN = 0.3, FORE_LEN = 0.34;

// плечевая часть руки: от локтя (0,0,0) к плечу вдоль +Z; на локте — шарнир-сустав в рукаве
function makeUpperArm(mats) {
  const g = new THREE.Group();
  const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.056, UPPER_LEN, 14, 1, true), mats.shirt);
  sl.rotation.x = Math.PI / 2; sl.position.z = UPPER_LEN / 2; sl.scale.set(1, 1, 0.9);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.049, 14, 10), mats.shirt);
  elbow.scale.set(1, 0.9, 1);
  for (let i = 0; i < 2; i++) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 4, 14), mats.shirt); f.position.z = 0.08 + i * 0.09; g.add(f); }
  g.add(sl, elbow);
  return g;
}

// предплечье с рукавом (идёт от запястья назад, к камере: +z)
function makeForearm(side, mats, withWatch) {
  const { shirt, cuff, dark, metal, glass } = mats;
  const a = new THREE.Group();
  const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.047, 0.3, 14, 1, true), shirt);
  sl.rotation.x = Math.PI / 2; sl.position.z = 0.19; sl.scale.set(1, 1, 0.85);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 14), cuff);
  c.rotation.x = Math.PI / 2; c.position.z = 0.05; c.scale.set(1, 1, 0.85);
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), metal); btn.position.set(side * 0.03, 0.025, 0.05);
  for (let i = 0; i < 3; i++) {
    const fold = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.004, 4, 14), shirt);
    fold.position.z = 0.1 + i * 0.07; fold.scale.set(1, 0.85, 1);
    a.add(fold);
  }
  // голая часть предплечья между манжетой и запястьем
  const skinPart = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.034, 0.05, 12), mats.skin);
  skinPart.rotation.x = Math.PI / 2; skinPart.position.z = 0.02; skinPart.scale.set(1.15, 1, 0.8);
  a.add(sl, c, btn, skinPart);
  if (withWatch) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 14, 1, true), dark);
    band.rotation.x = Math.PI / 2; band.position.z = 0.022; band.scale.set(1.15, 1, 0.82);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), metal); face.position.set(0, 0.028, 0.022);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.009, 16), glass); gl.position.set(0, 0.029, 0.022);
    a.add(band, face, gl);
  }
  return a;
}

export function makeHands(skinColor = 0xf0bf98) {
  const mats = {
    skin: new THREE.MeshLambertMaterial({ color: skinColor }),
    nail: new THREE.MeshLambertMaterial({ color: 0xf7d6cc }),
    shirt: new THREE.MeshLambertMaterial({ map: plaidTexture() }),
    dark: new THREE.MeshLambertMaterial({ color: 0x2a2a30 }),
    metal: new THREE.MeshPhongMaterial({ color: 0xd0d6dc, shininess: 90, specular: 0xffffff }),
    glass: new THREE.MeshPhongMaterial({ color: 0xf2f6fa, shininess: 120, specular: 0xffffff }),
  };
  mats.cuff = new THREE.MeshLambertMaterial({ map: mats.shirt.map, color: 0xdddddd });

  // каждая рука: плечо (верхняя часть рукава), предплечье, кисть — три независимые части,
  // их кладёт на место решатель IK во viewmodel (плечо → локоть → запястье)
  const arm = (side, watch) => {
    const upper = makeUpperArm(mats);
    const fore = makeForearm(side, mats, watch);
    const handG = new THREE.Group();
    const h = makeHand(side, mats);
    handG.add(h.hand);
    const grip = new THREE.Group(); grip.position.copy(GRIP);
    handG.add(grip);
    return { upper, fore, hand: handG, grip, setPose: h.setPose };
  };
  const R = arm(1, false), Lf = arm(-1, true);
  Lf.setPose(1);

  const basket = new THREE.Group();
  const wick = new THREE.MeshLambertMaterial({ map: wickerTexture(), side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.08, 18, 1, true), wick);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.058, 18), wick); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -0.04;
  const rimMat = new THREE.MeshLambertMaterial({ color: 0x8a5a2b });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.007, 6, 24), rimMat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.04;
  // ручка — дуга в плоскости XY, её верх идёт вдоль X ровно через кулак
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 8, 20, Math.PI), rimMat);
  handle.position.y = 0.04;
  basket.add(body, bottom, rim, handle);
  // корзина висит на шарнире: верх ручки (y = 0.04 + 0.075) — ровно на оси хвата левой кисти
  const basketPivot = new THREE.Group();
  basketPivot.position.copy(GRIP);
  basket.position.set(0, -0.115, 0);
  basketPivot.add(basket);
  Lf.hand.add(basketPivot);

  return { R, L: Lf, basket, basketPivot, UPPER: UPPER_LEN, FORE: FORE_LEN };
}
