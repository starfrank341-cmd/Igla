// Модель торговца, его повозки и ослика.
// Статичные части каждой фигуры слиты в одну геометрию с цветами вершин (мало draw call'ов),
// подвижные (голова, руки, уши, хвост, колёса) — отдельными группами для анимации.
import * as THREE from '../vendor/three.module.min.js';
import { textTexture } from './world.js';

function merge(parts) {
  const pos = [], nrm = [], col = [];
  const c = new THREE.Color();
  for (const { geo, color, m } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    c.set(color);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r, c.g, c.b); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);

const VC = new THREE.MeshLambertMaterial({ vertexColors: true });

// ---------- торговец ----------
function makeMan() {
  const SKIN = 0xeab38f, SHIRT = 0xf2ece0, VEST = 0x2f5a3a, PANTS = 0x5a4632, BOOT = 0x2a1c12, APRON = 0xc9b48a, BELT = 0x3a2614;
  const man = new THREE.Group();
  // тело (статика): ноги, сапоги, туловище, жилет, фартук, пояс, шея
  const body = new THREE.Mesh(merge([
    { geo: cap(0.075, 0.42), color: PANTS, m: M(0.1, 0.42, 0) },
    { geo: cap(0.075, 0.42), color: PANTS, m: M(-0.1, 0.42, 0) },
    { geo: box(0.16, 0.12, 0.26), color: BOOT, m: M(0.1, 0.06, 0.04) },
    { geo: box(0.16, 0.12, 0.26), color: BOOT, m: M(-0.1, 0.06, 0.04) },
    { geo: cyl(0.2, 0.22, 0.62, 16), color: SHIRT, m: M(0, 1.05, 0, 0, 0, 0, 1, 1, 0.75) },     // рубаха
    { geo: cyl(0.215, 0.235, 0.5, 16), color: VEST, m: M(0, 1.08, -0.01, 0, 0, 0, 1, 1, 0.76) }, // жилет
    { geo: box(0.08, 0.5, 0.02), color: SHIRT, m: M(0, 1.08, 0.17) },                           // распах жилета
    ...[0, 1, 2].map(i => ({ geo: sph(0.012, 6, 4), color: 0xc9a040, m: M(0.05, 1.22 - i * 0.12, 0.172) })), // пуговицы
    { geo: box(0.36, 0.06, 0.32), color: BELT, m: M(0, 0.78, 0) },                              // пояс
    { geo: box(0.07, 0.06, 0.02), color: 0xc9a040, m: M(0, 0.78, 0.165) },                      // пряжка
    { geo: box(0.34, 0.55, 0.02), color: APRON, m: M(0, 0.55, 0.165, 0.06) },                  // фартук
    { geo: box(0.14, 0.1, 0.03), color: 0xb09a70, m: M(0.07, 0.6, 0.18, 0.06) },               // карман фартука
    { geo: cyl(0.06, 0.07, 0.1, 10), color: SKIN, m: M(0, 1.41, 0) },                           // шея
    { geo: sph(0.21, 14, 8), color: SHIRT, m: M(0, 1.33, 0, 0, 0, 0, 1.05, 0.35, 0.8) },        // плечи
  ]), VC);
  man.add(body);

  // голова (поворачивается)
  const head = new THREE.Group();
  head.position.y = 1.58;
  head.add(new THREE.Mesh(merge([
    { geo: sph(0.15, 16, 12), color: SKIN, m: M(0, 0, 0, 0, 0, 0, 1, 1.08, 1) },
    { geo: sph(0.035, 8, 6), color: 0xdc9c7a, m: M(0, -0.01, 0.15, 0, 0, 0, 1, 1, 1.1) },        // нос
    { geo: sph(0.03, 8, 6), color: SKIN, m: M(0.15, 0, 0, 0, 0, 0, 0.5, 1, 1) },                 // уши
    { geo: sph(0.03, 8, 6), color: SKIN, m: M(-0.15, 0, 0, 0, 0, 0, 0.5, 1, 1) },
    { geo: sph(0.02, 8, 6), color: 0xffffff, m: M(0.055, 0.04, 0.13) },                          // глаза
    { geo: sph(0.02, 8, 6), color: 0xffffff, m: M(-0.055, 0.04, 0.13) },
    { geo: sph(0.011, 6, 4), color: 0x2a1a10, m: M(0.055, 0.04, 0.148) },
    { geo: sph(0.011, 6, 4), color: 0x2a1a10, m: M(-0.055, 0.04, 0.148) },
    { geo: box(0.05, 0.012, 0.012), color: 0x4a3020, m: M(0.055, 0.085, 0.138, 0, 0, -0.15) },   // брови
    { geo: box(0.05, 0.012, 0.012), color: 0x4a3020, m: M(-0.055, 0.085, 0.138, 0, 0, 0.15) },
    { geo: sph(0.022, 8, 6), color: 0xe89a8a, m: M(0.09, -0.03, 0.115, 0, 0, 0, 1, 0.7, 0.5) },   // румянец
    { geo: sph(0.022, 8, 6), color: 0xe89a8a, m: M(-0.09, -0.03, 0.115, 0, 0, 0, 1, 0.7, 0.5) },
    { geo: cap(0.017, 0.07), color: 0x5a3a22, m: M(0.04, -0.055, 0.14, 0, 0, 1.2) },             // усы
    { geo: cap(0.017, 0.07), color: 0x5a3a22, m: M(-0.04, -0.055, 0.14, 0, 0, -1.2) },
    { geo: sph(0.11, 12, 8), color: 0x5a3a22, m: M(0, -0.12, 0.05, 0, 0, 0, 1, 0.75, 0.75) },    // борода
    { geo: sph(0.155, 14, 8), color: 0x5a3a22, m: M(0, 0.04, -0.03, 0, 0, 0, 1.02, 0.9, 1) },    // волосы сзади
  ]), VC));
  // шляпа с лентой и пером
  head.add(new THREE.Mesh(merge([
    { geo: cyl(0.3, 0.3, 0.025, 20), color: 0x4a3626, m: M(0, 0.12, 0) },
    { geo: cyl(0.14, 0.16, 0.16, 16), color: 0x4a3626, m: M(0, 0.21, 0) },
    { geo: cyl(0.162, 0.162, 0.04, 16), color: 0x8a2a20, m: M(0, 0.15, 0) },
    { geo: box(0.025, 0.2, 0.01), color: 0xd8b040, m: M(0.13, 0.27, -0.05, 0, 0, -0.5) },
  ]), VC));
  man.add(head);

  // руки (машут)
  const arm = side => {
    const g = new THREE.Group();
    g.position.set(side * 0.24, 1.32, 0);
    g.add(new THREE.Mesh(merge([
      { geo: cap(0.055, 0.22), color: SHIRT, m: M(0, -0.15, 0) },
      { geo: cap(0.045, 0.18), color: SKIN, m: M(0, -0.4, 0.02) },                 // закатанный рукав → предплечье
      { geo: cyl(0.058, 0.058, 0.05, 10), color: 0xe0d8c8, m: M(0, -0.29, 0) },    // отворот
      { geo: sph(0.05, 10, 8), color: SKIN, m: M(0, -0.53, 0.03, 0, 0, 0, 1, 1.2, 0.8) },
    ]), VC));
    return g;
  };
  const armL = arm(1), armR = arm(-1);
  man.add(armL, armR);
  return { man, head, armL, armR };
}

// ---------- ослик ----------
function makeDonkey() {
  const G = 0x8a8a90, D = 0x5a5a60, W = 0xd8d8d8;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge([
    { geo: cap(0.24, 0.5), color: G, m: M(0, 0.78, 0, 0, 0, Math.PI / 2) },                // тело (вдоль x)
    ...[[0.28, 0.13], [0.28, -0.13], [-0.28, 0.13], [-0.28, -0.13]].map(([x, z]) => ({ geo: cap(0.055, 0.42), color: G, m: M(x, 0.33, z) })),
    ...[[0.28, 0.13], [0.28, -0.13], [-0.28, 0.13], [-0.28, -0.13]].map(([x, z]) => ({ geo: cyl(0.06, 0.065, 0.08, 8), color: 0x2a2a2a, m: M(x, 0.04, z) })),
    { geo: cap(0.11, 0.3), color: G, m: M(0.5, 1.05, 0, 0, 0, -0.7) },                   // шея
    { geo: box(0.4, 0.05, 0.42), color: 0x8a3a2a, m: M(0, 1.02, 0) },                   // попона
    { geo: box(0.42, 0.02, 0.44), color: 0xd8b040, m: M(0, 1.0, 0) },
    { geo: box(0.3, 0.06, 0.04), color: 0x3a2a1a, m: M(0.55, 1.2, 0, 0, 0, -0.7) },      // грива
  ]), VC));
  const head = new THREE.Group();
  head.position.set(0.68, 1.25, 0);
  head.add(new THREE.Mesh(merge([
    { geo: cap(0.11, 0.2), color: G, m: M(0.12, -0.04, 0, 0, 0, Math.PI / 2 + 0.5) },
    { geo: sph(0.1, 10, 8), color: W, m: M(0.27, -0.13, 0, 0, 0, 0, 1, 0.8, 1) },           // морда
    { geo: sph(0.018, 6, 4), color: 0x1a1a1a, m: M(0.36, -0.12, 0.05) },
    { geo: sph(0.018, 6, 4), color: 0x1a1a1a, m: M(0.36, -0.12, -0.05) },
    { geo: sph(0.022, 6, 4), color: 0x1a1a1a, m: M(0.13, 0.04, 0.09) },                     // глаза
    { geo: sph(0.022, 6, 4), color: 0x1a1a1a, m: M(0.13, 0.04, -0.09) },
  ]), VC));
  const ear = z => { const e = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), new THREE.MeshLambertMaterial({ color: D })); e.geometry.translate(0, 0.14, 0); e.position.set(0.02, 0.08, z); e.rotation.x = z > 0 ? 0.35 : -0.35; head.add(e); return e; };
  const earL = ear(0.06), earR = ear(-0.06);
  g.add(head);
  const tail = new THREE.Group();
  tail.position.set(-0.5, 0.95, 0);
  tail.add(new THREE.Mesh(merge([{ geo: cyl(0.02, 0.015, 0.35, 5), color: G, m: M(0, -0.17, 0) }, { geo: cap(0.04, 0.08), color: 0x3a2a1a, m: M(0, -0.38, 0) }]), VC));
  tail.rotation.z = -0.3;
  g.add(tail);
  return { g, head, earL, earR, tail };
}

// ---------- повозка ----------
function plankTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    x.fillStyle = `hsl(28, ${40 + Math.random() * 10}%, ${30 + Math.random() * 8}%)`; x.fillRect(0, i * 16, 64, 16);
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, i * 16 + 15, 64, 1);
    for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, i * 16 + Math.random() * 15, 64, 1); }
    x.fillStyle = '#2a2a2a'; x.fillRect(4, i * 16 + 7, 2, 2); x.fillRect(58, i * 16 + 7, 2, 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function makeMerchant() {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ map: plankTex() });
  const darkWood = new THREE.MeshLambertMaterial({ color: 0x4a3020 });

  // кузов повозки
  const bed = new THREE.Mesh(box(1.9, 0.12, 1.15), darkWood); bed.position.y = 0.62;
  const sideG = box(1.9, 0.35, 0.05);
  const s1 = new THREE.Mesh(sideG, wood); s1.position.set(0, 0.85, 0.55);
  const s2 = new THREE.Mesh(sideG, wood); s2.position.set(0, 0.85, -0.55);
  const back = new THREE.Mesh(box(0.05, 0.35, 1.15), wood); back.position.set(-0.93, 0.85, 0);
  group.add(bed, s1, s2, back);

  // колёса со спицами (крутятся при приезде)
  const wheels = [];
  for (const z of [0.66, -0.66]) {
    const w = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 6, 20), darkWood);
    const hub = new THREE.Mesh(cyl(0.07, 0.07, 0.1, 10), new THREE.MeshLambertMaterial({ color: 0x2a2a2a })); hub.rotation.x = Math.PI / 2;
    w.add(rim, hub);
    for (let i = 0; i < 8; i++) { const sp = new THREE.Mesh(box(0.035, 0.38, 0.03), darkWood); sp.rotation.z = i * Math.PI / 4; sp.position.set(Math.sin(i * Math.PI / 4) * -0.19, Math.cos(i * Math.PI / 4) * 0.19, 0); w.add(sp); }
    w.position.set(-0.25, 0.42, z);
    group.add(w); wheels.push(w);
  }

  // оглобли к ослику
  for (const z of [0.3, -0.3]) { const sh = new THREE.Mesh(box(1.4, 0.05, 0.05), darkWood); sh.position.set(1.55, 0.72, z); sh.rotation.z = 0.08; group.add(sh); }

  // полосатый навес на дугах
  const c = document.createElement('canvas'); c.width = 64; c.height = 16;
  const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4efe4' : '#d8433a'; x.fillRect(i * 8, 0, 8, 16); }
  const stripes = new THREE.CanvasTexture(c); stripes.colorSpace = THREE.SRGBColorSpace;
  const awning = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.0, 18, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide }));
  awning.rotation.z = Math.PI / 2; awning.position.y = 1.55;
  group.add(awning);
  for (const px of [0.9, -0.9]) for (const pz of [0.55, -0.55]) { const p = new THREE.Mesh(cyl(0.025, 0.025, 0.95, 6), darkWood); p.position.set(px, 1.1, pz); group.add(p); }

  // товары: бочка, ящики, мешки, корзина с яблоками, кувшины
  const goods = new THREE.Mesh(merge([
    { geo: cyl(0.2, 0.2, 0.42, 14), color: 0x8a5a2b, m: M(-0.6, 0.9, 0.25) },
    { geo: cyl(0.215, 0.215, 0.03, 14), color: 0x3a3a3a, m: M(-0.6, 1.02, 0.25) },
    { geo: cyl(0.215, 0.215, 0.03, 14), color: 0x3a3a3a, m: M(-0.6, 0.78, 0.25) },
    { geo: box(0.36, 0.3, 0.36), color: 0xa0723a, m: M(-0.55, 0.83, -0.25, 0, 0.3, 0) },
    { geo: box(0.3, 0.25, 0.3), color: 0x8a6030, m: M(-0.55, 1.1, -0.22, 0, -0.2, 0) },
    { geo: sph(0.2, 10, 8), color: 0xd9c8a0, m: M(0.05, 0.86, 0.25, 0, 0, 0, 1, 0.8, 1) },
    { geo: sph(0.18, 10, 8), color: 0xcdbb92, m: M(0.1, 0.84, -0.22, 0, 0, 0, 1, 0.75, 1) },
    { geo: cyl(0.16, 0.12, 0.14, 12), color: 0x7a4a22, m: M(0.55, 0.77, 0.2) },
    ...[[0.5, 0.25], [0.6, 0.15], [0.55, 0.27], [0.48, 0.14], [0.62, 0.24]].map(([px, pz], i) => ({ geo: sph(0.05, 8, 6), color: i % 2 ? 0xd8302a : 0x8ac040, m: M(px, 0.88, pz) })),
    { geo: cyl(0.07, 0.09, 0.22, 10), color: 0x5a7aa0, m: M(0.55, 0.8, -0.25) },
    { geo: cyl(0.06, 0.08, 0.18, 10), color: 0xc08040, m: M(0.7, 0.78, -0.12) },
  ]), VC);
  group.add(goods);

  // фонарь (светит ночью)
  const lamp = new THREE.Mesh(box(0.1, 0.14, 0.1), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
  lamp.position.set(0.95, 1.25, 0.55);
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64;
  const g2 = c2.getContext('2d'); const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,230,160,1)'); grd.addColorStop(0.4, 'rgba(255,190,80,0.5)'); grd.addColorStop(1, 'rgba(255,160,40,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(lamp.position); glow.scale.set(1.4, 1.4, 1);
  group.add(lamp, glow);

  // вывеска
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture('ТОРГОВЕЦ', 256, 64, '#5b3a8a', '#ffe9a8') }));
  sign.scale.set(1.6, 0.4, 1); sign.position.y = 2.55;
  group.add(sign);

  const man = makeMan();
  man.man.position.set(-1.35, 0, 0.3);
  man.man.rotation.y = -Math.PI / 2 + 0.4;
  group.add(man.man);

  const donkey = makeDonkey();
  donkey.g.position.set(2.45, 0, 0);
  group.add(donkey.g);

  // пятно тени
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64;
  const bg = blobC.getContext('2d'); const bgrd = bg.createRadialGradient(32, 32, 4, 32, 32, 32);
  bgrd.addColorStop(0, 'rgba(0,0,0,0.5)'); bgrd.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = bgrd; bg.fillRect(0, 0, 64, 64);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(0.5, 0.03, 0);
  group.add(blob);

  return {
    group, glow, wheels,
    update(time, night) {
      glow.material.opacity = night * 0.95;
      // торговец переминается, крутит головой и машет рукой
      man.head.rotation.y = Math.sin(time * 0.7) * 0.5;
      man.head.rotation.z = Math.sin(time * 1.3) * 0.05;
      man.armL.rotation.z = 2.4 + Math.sin(time * 6) * 0.35;   // машет
      man.armL.rotation.x = 0.2;
      man.armR.rotation.z = -0.15 + Math.sin(time * 1.1) * 0.05;
      man.man.position.y = Math.abs(Math.sin(time * 1.6)) * 0.015;
      // ослик: уши, хвост, кивает
      donkey.earL.rotation.z = Math.sin(time * 2.1) * 0.25;
      donkey.earR.rotation.z = Math.sin(time * 1.7 + 1) * 0.25;
      donkey.tail.rotation.x = Math.sin(time * 3) * 0.35;
      donkey.head.rotation.z = Math.sin(time * 0.9) * 0.08 - 0.05;
    },
  };
}
