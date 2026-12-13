// Детали окружения (всё дешёвое: инстансы и простые меши, без теневых карт):
// цветы, кусты, лиственные деревья и берёзы, круглые тюки, пруд с камышами,
// мельница с домиком за забором, дальние горы, птицы, светлячки ночью, мягкие «пятна» теней.
import * as THREE from '../vendor/three.module.min.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const ring = (r0, r1) => { const a = Math.random() * Math.PI * 2, r = rnd(r0, r1); return [Math.cos(a) * r, Math.sin(a) * r]; };

// ---------- мягкое пятно тени (вместо дорогих теневых карт) ----------
let blobTex = null;
export function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.25)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}
let blobGeo = null, blobMat = null;
export function makeBlob(w, d = w, opacity = 1) {
  if (!blobGeo) { blobGeo = new THREE.PlaneGeometry(1, 1); blobGeo.rotateX(-Math.PI / 2); }
  if (!blobMat) blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  const m = new THREE.Mesh(blobGeo, opacity === 1 ? blobMat : blobMat.clone());
  if (opacity !== 1) m.material.opacity = opacity;
  m.scale.set(w, 1, d);
  m.position.y = 0.025;
  m.renderOrder = 1;
  return m;
}

function canvasTex(size, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// слить меши-заготовки в одну геометрию с цветами вершин
export function merge(parts) {
  const pos = [], nrm = [], col = [];
  for (const { geo, color, m } of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    if (m) g.applyMatrix4(m);
    _c.set(color);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(_c.r, _c.g, _c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
export const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// ---------- расчистка под постройками ----------
// Трава, цветы, кусты, тюки, камни и их тени не должны торчать сквозь постройки: для каждого инстанс-меша
// запоминаем исходные матрицы и радиус каждого экземпляра; clearGround(occ) прячет (сжимает в точку) те,
// что задевают занятые клетки сетки 1×1. Вызывается только при стройке/сносе — каждый кадр ничего не стоит.
const clearables = [];
export function registerClearable(mesh, radii) {
  clearables.push({ mesh, orig: mesh.instanceMatrix.array.slice(), radii });
}
export function clearGround(occ) {
  for (const { mesh, orig, radii } of clearables) {
    const A = mesh.instanceMatrix.array, n = mesh.instanceMatrix.count;
    for (let i = 0; i < n; i++) {
      const o = i * 16, x = orig[o + 12], z = orig[o + 14];
      const r = typeof radii === 'number' ? radii : radii[i];
      let hit = false;
      if (r > 0 && Math.abs(x) < 80 && Math.abs(z) < 80) {
        // клетка (ix, iz) занимает [ix-0.5, ix+0.5]; проверяем клетки, которых касается круг радиуса r
        for (let ix = Math.round(x - r); ix <= Math.round(x + r) && !hit; ix++)
          for (let iz = Math.round(z - r); iz <= Math.round(z + r) && !hit; iz++) {
            const dx = Math.max(0, Math.abs(x - ix) - 0.5), dz = Math.max(0, Math.abs(z - iz) - 0.5);
            if (dx * dx + dz * dz < r * r && occ(ix, iz)) hit = true;
          }
      }
      for (let k = 0; k < 16; k++) A[o + k] = orig[o + k];
      if (hit) for (let k = 0; k < 11; k++) A[o + k] = 0;   // сжать в точку, позицию оставить (от неё фаза ветра)
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}

function instanced(geo, mat, list, scene, colorFn, clearR) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((t, i) => {
    _q.setFromEuler(_e.set(t.rx || 0, t.ry || 0, t.rz || 0));
    _m.compose(_p.set(t.x, t.y || 0, t.z), _q, _s.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1));
    mesh.setMatrixAt(i, _m);
    if (colorFn) mesh.setColorAt(i, colorFn(t, i));
  });
  scene.add(mesh);
  if (clearR) registerClearable(mesh, list.map(t => clearR * (t.s ?? t.sx ?? 1)));
  return mesh;
}

// Перекрашиваем зелёные вершины только при смене сезона, оставляя стволы прежними.
export function tintLeaves(geo, season) {
  const c = geo.attributes.color;
  const original = geo.userData.original ??= c.array.slice();
  const tint = new THREE.Color([0x9bd944,0x569628,0xf57d21,0xc3d8e5][season]);
  for (let i = 0; i < c.count; i++) {
    const green = original[i*3+1];
    if (green <= original[i*3]) continue;
    const k = 0.52 + green * 1.5;
    c.setXYZ(i, tint.r*k, tint.g*k, tint.b*k);
  }
  c.needsUpdate = true;
}

export function addEnvironment(scene) {
  const foliage = [];
  const lambert = c => new THREE.MeshLambertMaterial({ color: c });
  const vcol = new THREE.MeshLambertMaterial({ vertexColors: true });
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const blobs = [];
  let flowers = null;

  // ---------- цветы ----------
  {
    const head = new THREE.IcosahedronGeometry(0.06, 0);
    const stem = new THREE.CylinderGeometry(0.008, 0.008, 0.24, 3, 1, true); // без торцов — их не видно
    const geo = merge([{ geo: stem, color: 0x3f7a2a, m: M(0, 0.12, 0) }, { geo: head, color: 0xffffff, m: M(0, 0.25, 0, 0, 0, 0, 1, 0.6, 1) }]);
    // белые/жёлтые цвета задаём через instanceColor — стебель будет подкрашен тоже, поэтому оттенки мягкие
    const palette = [0xffffff, 0xfff07a, 0xd9a6ff, 0xff9ab8, 0x9ec8ff];
    const list = [];
    for (let i = 0; i < 2200; i++) {
      // цветы кучками
      const [cx, cz] = ring(23, 68);
      const k = 1 + (Math.random() * 6 | 0);
      for (let j = 0; j < k && list.length < 2200; j++) list.push({ x: cx + rnd(-1.2, 1.2), z: cz + rnd(-1.2, 1.2), s: rnd(0.7, 1.3), ry: rnd(0, 6), c: palette[(cx * 7 + cz * 3 & 0xffff) % palette.length] });
    }
    flowers = instanced(geo, vcol, list, scene, t => _c.set(t.c), 0.2);
  }

  // ---------- кусты ----------
  {
    const parts = [];
    for (let i = 0; i < 5; i++) parts.push({ geo: new THREE.IcosahedronGeometry(rnd(0.45, 0.7), 1), color: [0x3f7d2c, 0x4f9135, 0x356b26][i % 3], m: M(rnd(-0.5, 0.5), rnd(0.35, 0.6), rnd(-0.5, 0.5)) });
    const geo = merge(parts);
    const list = [];
    for (let i = 0; i < 70; i++) { const [x, z] = ring(50, 69); list.push({ x, z, s: rnd(0.7, 1.4), ry: rnd(0, 6) }); }
    for (let i = 0; i < 40; i++) { const [x, z] = ring(72, 110); list.push({ x, z, s: rnd(0.9, 1.8), ry: rnd(0, 6) }); }
    instanced(geo, flat, list, scene, () => _c.setHSL(rnd(0.24, 0.32), rnd(0.35, 0.55), rnd(0.75, 1.05)), 0.8);
    for (const t of list) blobs.push({ x: t.x, z: t.z, s: 1.8 * t.s, cr: 0.8 * t.s });
  }

  // ---------- лиственные деревья и берёзы ----------
  {
    const crownParts = [];
    for (let i = 0; i < 6; i++) crownParts.push({ geo: new THREE.IcosahedronGeometry(rnd(1.1, 1.6), 1), color: [0x3f8a2e, 0x4d9a36, 0x377a28][i % 3], m: M(rnd(-0.9, 0.9), rnd(3.4, 4.6), rnd(-0.9, 0.9)) });
    crownParts.push({ geo: new THREE.CylinderGeometry(0.22, 0.34, 3.4, 7), color: 0x6b4a2b, m: M(0, 1.7, 0) });
    crownParts.push({ geo: new THREE.CylinderGeometry(0.1, 0.14, 1.4, 5), color: 0x6b4a2b, m: M(0.5, 3.0, 0, 0, 0, -0.7) });
    const oak = merge(crownParts);
    const list = [];
    for (let i = 0; i < 46; i++) { const [x, z] = ring(76, 125); list.push({ x, z, s: rnd(0.8, 1.4), ry: rnd(0, 6) }); }
    // рощица внутри забора
    for (let g = 0; g < 3; g++) { const [cx, cz] = ring(58, 66); for (let i = 0; i < 3; i++) list.push({ x: cx + rnd(-4, 4), z: cz + rnd(-4, 4), s: rnd(0.8, 1.1), ry: rnd(0, 6) }); }
    foliage.push(oak);
    instanced(oak, flat, list, scene, () => _c.setHSL(rnd(0.22, 0.3), rnd(0.4, 0.6), rnd(0.8, 1.05)), 0.45);
    for (const t of list) blobs.push({ x: t.x, z: t.z, s: 5 * t.s, cr: 0.45 * t.s });

    // берёзы: белый ствол с чёрными пятнами (текстура), светлая крона
    const birchTex = canvasTex(32, (g, s) => {
      g.fillStyle = '#ecebe4'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 9; i++) { g.fillStyle = '#2a2a28'; g.fillRect(Math.random() * s, Math.random() * s, 4 + Math.random() * 8, 1.5); }
    }, true);
    birchTex.repeat.set(1, 4);
    const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 5, 7); trunkG.translate(0, 2.5, 0);
    const crownP = [];
    for (let i = 0; i < 4; i++) crownP.push({ geo: new THREE.IcosahedronGeometry(rnd(0.8, 1.1), 1), color: [0x8cc04a, 0x7ab040][i % 2], m: M(rnd(-0.5, 0.5), rnd(4.4, 5.8), rnd(-0.5, 0.5), 0, 0, 0, 1, 1.3, 1) });
    const crownG = merge(crownP);
    const bl = [];
    for (let i = 0; i < 30; i++) { const [x, z] = ring(78, 118); bl.push({ x, z, s: rnd(0.8, 1.2), ry: rnd(0, 6) }); }
    instanced(trunkG, new THREE.MeshLambertMaterial({ map: birchTex }), bl, scene);
    foliage.push(crownG);
    instanced(crownG, flat, bl, scene);
    for (const t of bl) blobs.push({ x: t.x, z: t.z, s: 3.2 * t.s });
  }

  // ---------- круглые тюки сена у забора ----------
  {
    const side = canvasTex(64, (g, s) => {
      g.fillStyle = '#c99a3a'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 260; i++) { g.strokeStyle = `hsl(${40 + Math.random() * 10},70%,${40 + Math.random() * 35}%)`; g.lineWidth = 1; const y = Math.random() * s; g.beginPath(); g.moveTo(Math.random() * s, y); g.lineTo(Math.random() * s, y + Math.random() * 3 - 1.5); g.stroke(); }
    }, true);
    const cap = canvasTex(64, (g, s) => {
      g.fillStyle = '#b8892e'; g.fillRect(0, 0, s, s);
      for (let r = 2; r < 32; r += 2.2) { g.strokeStyle = `hsl(40,65%,${38 + Math.random() * 30}%)`; g.lineWidth = 1.4; g.beginPath(); g.arc(32, 32, r, 0, 6.3); g.stroke(); }
    });
    const geo = new THREE.CylinderGeometry(0.75, 0.75, 1.2, 18);
    const list = [];
    for (let i = 0; i < 18; i++) {
      const [x, z] = ring(55, 68);
      const lying = Math.random() < 0.7;
      list.push({ x, z, y: lying ? 0.73 : 0.6, rx: lying ? Math.PI / 2 : 0, ry: rnd(0, 6), s: rnd(0.9, 1.1) });
      if (Math.random() < 0.3) list.push({ x: x + 1.6, z: z + 0.3, y: 0.73, rx: Math.PI / 2, ry: rnd(0, 6), s: 1 });
    }
    instanced(geo, [new THREE.MeshLambertMaterial({ map: side }), new THREE.MeshLambertMaterial({ map: cap }), new THREE.MeshLambertMaterial({ map: cap })], list, scene, null, 0.8);
    for (const t of list) blobs.push({ x: t.x, z: t.z, s: 2.2, cr: 0.8 * t.s });
  }

  // ---------- пруд с камышами ----------
  const pondAng = 2.3, pondR = 58;
  const pond = new THREE.Group();
  {
    const shore = new THREE.Mesh(new THREE.CircleGeometry(6.8, 32), new THREE.MeshLambertMaterial({ color: 0x8a7a50 }));
    shore.rotation.x = -Math.PI / 2; shore.position.y = 0.018; shore.scale.set(1.3, 1, 1);
    const waterMat = new THREE.MeshPhongMaterial({ color: 0x3f86b8, shininess: 120, specular: 0xbfe6ff, transparent: true, opacity: 0.88 });
    const water = new THREE.Mesh(new THREE.CircleGeometry(6, 32), waterMat);
    water.rotation.x = -Math.PI / 2; water.position.y = 0.03; water.scale.set(1.3, 1, 1);
    pond.add(shore, water);
    pond.userData.water = waterMat;
    // камыши и кувшинки
    const reedG = merge([{ geo: new THREE.CylinderGeometry(0.018, 0.024, 1.0, 4), color: 0x5d8a2e, m: M(0, 0.5, 0) }, { geo: new THREE.CylinderGeometry(0.045, 0.045, 0.22, 6), color: 0x6a4524, m: M(0, 0.98, 0) }]);
    const reeds = [];
    for (let i = 0; i < 110; i++) { const a = rnd(0, 6.28) * 0.45 + (i % 2 ? 0.4 : 3.6), r = rnd(5.4, 6.8); reeds.push({ x: Math.cos(a) * r * 1.3, z: Math.sin(a) * r, s: rnd(0.7, 1.2), rz: rnd(-0.15, 0.15), rx: rnd(-0.15, 0.15) }); }
    const reedMesh = new THREE.InstancedMesh(reedG, vcol, reeds.length);
    reeds.forEach((t, i) => { _q.setFromEuler(_e.set(t.rx, 0, t.rz)); _m.compose(_p.set(t.x, 0, t.z), _q, _s.setScalar(t.s)); reedMesh.setMatrixAt(i, _m); });
    pond.add(reedMesh);
    const pad = new THREE.CircleGeometry(0.35, 8); pad.rotateX(-Math.PI / 2);
    const pads = new THREE.InstancedMesh(pad, lambert(0x3d8a3a), 12);
    for (let i = 0; i < 12; i++) { const a = rnd(0, 6.28), r = rnd(1, 4.5); _m.makeTranslation(Math.cos(a) * r * 1.3, 0.04, Math.sin(a) * r); pads.setMatrixAt(i, _m); }
    pond.add(pads);
    pond.position.set(Math.cos(pondAng) * pondR, 0, Math.sin(pondAng) * pondR);
    scene.add(pond);
  }

  // ---------- мельница и домик за забором ----------
  const mill = new THREE.Group();
  let blades;
  {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 9, 8), lambert(0xe9e1cf));
    tower.position.y = 4.5;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 2.4, 8), lambert(0x7a3b22));
    cap.position.y = 10.2;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.8), lambert(0x5a3a1c)); door.position.set(0, 0.9, 2.5); door.rotation.x = -0.05;
    blades = new THREE.Group();
    const bladeG = merge([{ geo: new THREE.BoxGeometry(0.25, 6.4, 0.12), color: 0x6b4a2b, m: M(0, 3.2, 0) }, { geo: new THREE.BoxGeometry(1.3, 4.6, 0.05), color: 0xf2ece0, m: M(0.7, 3.9, 0) }]);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bladeG, vcol); b.rotation.z = i * Math.PI / 2; blades.add(b); }
    blades.position.set(0, 8.4, 2.2);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.6, 8), lambert(0x4a3020)); hub.rotation.x = Math.PI / 2; hub.position.set(0, 8.4, 2.0);
    mill.add(tower, cap, door, blades, hub);
    const ma = -0.6;
    mill.position.set(Math.cos(ma) * 92, 0, Math.sin(ma) * 92);
    mill.lookAt(0, 0, 0);
    scene.add(mill);
    blobs.push({ x: mill.position.x, z: mill.position.z, s: 7 });

    // домик с трубой и светящимися окнами
    const house = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 4.5), lambert(0xd9c7a0)); body.position.y = 1.6;
    const roofShape = new THREE.Shape(); roofShape.moveTo(-3.4, 0); roofShape.lineTo(0, 2.2); roofShape.lineTo(3.4, 0); roofShape.lineTo(-3.4, 0);
    const roofG = new THREE.ExtrudeGeometry(roofShape, { depth: 5.1, bevelEnabled: false }); roofG.translate(0, 0, -2.55);
    const roof = new THREE.Mesh(roofG, lambert(0x8a3a2a)); roof.position.y = 3.2;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), lambert(0x7a5a4a)); chimney.position.set(1.6, 4.9, 0.8);
    const winMat = new THREE.MeshBasicMaterial({ color: 0x2a3440 });
    house.userData.win = winMat;
    for (const x of [-1.8, 1.8]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), winMat); w.position.set(x, 1.9, 2.26); house.add(w); }
    const hdoor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.9), lambert(0x5a3a1c)); hdoor.position.set(0, 0.95, 2.26);
    house.add(body, roof, chimney, hdoor);
    const ha = -0.45;
    house.position.set(Math.cos(ha) * 100, 0, Math.sin(ha) * 100);
    house.lookAt(0, 0, 0);
    scene.add(house);
    mill.userData.house = house;
    blobs.push({ x: house.position.x, z: house.position.z, s: 9 });
  }

  // ---------- дальние горы (без тумана — дымка задана цветом) ----------
  const mountMat = new THREE.MeshBasicMaterial({ color: 0x8fa9c4, fog: false });
  {
    const geo = new THREE.ConeGeometry(1, 1, 6, 1);
    const list = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rnd(-0.1, 0.1); const r = rnd(290, 320); list.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0, sx: rnd(40, 75), sy: rnd(35, 75), sz: rnd(40, 75), ry: rnd(0, 6) }); }
    for (const t of list) t.y = t.sy / 2 - 8;
    const mesh = instanced(geo, mountMat, list, scene);
    mesh.renderOrder = -8;
    const snowGeo = new THREE.ConeGeometry(1, 1, 6, 1);
    const snow = instanced(snowGeo, new THREE.MeshBasicMaterial({ color: 0xf2f6ff, fog: false }), list.map(t => ({ ...t, y: t.y + t.sy * 0.36, sx: t.sx * 0.31, sy: t.sy * 0.28, sz: t.sz * 0.31 })), scene);
    snow.renderOrder = -8;
    mountMat.userData.snow = snow.material;
  }

  // ---------- мягкие пятна теней (одним инстанс-мешем) ----------
  {
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }), blobs.length);
    blobs.forEach((b, i) => { _m.compose(_p.set(b.x, 0.03, b.z), _q.identity(), _s.set(b.s, 1, b.s)); mesh.setMatrixAt(i, _m); });
    mesh.renderOrder = 1;
    scene.add(mesh);
    registerClearable(mesh, blobs.map(b => b.cr || 0));   // тень исчезает вместе со своим кустом/тюком
  }

  // ---------- птицы (днём) ----------
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.6, 0.15, 0, 0, 0, 0.1, 0, 0, -0.1, 0.6, 0.15, 0, 0, 0, -0.1, 0, 0, 0.1], 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a2a30, side: THREE.DoubleSide });
  const birds = [];
  const flock = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(birdGeo, birdMat);
    b.userData = { r: rnd(40, 90), h: rnd(28, 45), sp: rnd(0.04, 0.07), ph: rnd(0, 6.28), off: new THREE.Vector3(rnd(-4, 4), rnd(-1.5, 1.5), rnd(-4, 4)) };
    b.scale.setScalar(rnd(0.9, 1.3));
    flock.add(b); birds.push(b);
  }
  scene.add(flock);

  // ---------- светлячки (ночью) ----------
  const ffN = 220, ffPos = new Float32Array(ffN * 3), ffBase = [];
  for (let i = 0; i < ffN; i++) { const [x, z] = ring(22, 68); ffBase.push([x, rnd(0.4, 2.2), z, rnd(0, 6.28)]); }
  const ffGeo = new THREE.BufferGeometry();
  ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3).setUsage(THREE.DynamicDrawUsage));
  const ffTex = canvasTex(32, (g) => { const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, 'rgba(240,255,170,1)'); grd.addColorStop(0.4, 'rgba(200,255,90,0.6)'); grd.addColorStop(1, 'rgba(200,255,90,0)'); g.fillStyle = grd; g.fillRect(0, 0, 32, 32); });
  const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ map: ffTex, size: 0.45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  const dayMount = new THREE.Color(0x8fa9c4), nightMount = new THREE.Color(0x1a2438);
  return {
    flowers,
    setSeason(i) {
      for (const geo of foliage) tintLeaves(geo, i);
      flowers.visible = i < 2;
    },
    update(time, night, dt) {
      blades.rotation.z -= dt * 0.6;
      pond.userData.water.color.setHSL(0.57, 0.5, 0.42 + Math.sin(time * 0.7) * 0.02 - night * 0.25);
      mountMat.color.copy(dayMount).lerp(nightMount, night);
      mountMat.userData.snow.color.setRGB(0.95 - night * 0.65, 0.96 - night * 0.62, 1 - night * 0.55);
      mill.userData.house.userData.win.color.setRGB(0.16 + night * 0.84, 0.2 + night * 0.65, 0.25 + night * 0.15);
      // птицы кружат днём
      flock.visible = night < 0.6;
      if (flock.visible) {
        for (const b of birds) {
          const u = b.userData;
          const a = time * u.sp + u.ph * 0.15;
          b.position.set(Math.cos(a) * u.r + u.off.x, u.h + u.off.y + Math.sin(time * 0.5 + u.ph) * 1.5, Math.sin(a) * u.r + u.off.z);
          b.rotation.y = -a;
          b.scale.y = 0.6 + Math.abs(Math.sin(time * 6 + u.ph)) * 0.9; // взмахи
        }
      }
      // светлячки
      const ffOn = Math.max(0, night - 0.35) / 0.65;
      fireflies.visible = ffOn > 0.02;
      if (fireflies.visible) {
        fireflies.material.opacity = ffOn;
        for (let i = 0; i < ffN; i++) {
          const b = ffBase[i];
          ffPos[i * 3] = b[0] + Math.sin(time * 0.6 + b[3]) * 0.8;
          ffPos[i * 3 + 1] = b[1] + Math.sin(time * 1.3 + b[3] * 2) * 0.3;
          ffPos[i * 3 + 2] = b[2] + Math.cos(time * 0.5 + b[3]) * 0.8;
        }
        ffGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
