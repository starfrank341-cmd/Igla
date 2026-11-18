// Торговец, его повозка и ослик.
// Персонажи собраны из сочленённых частей: плечо → локоть → кисть, шея → голова; одежда облегает тело
// (выточенные по профилю рубаха, жилет и фартук), ткани — с процедурными текстурами.
import * as THREE from '../vendor/three.module.min.js';
import { textTexture } from './world.js';
import { bakeStatic } from './bake.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---------- процедурные ткани ----------
function tex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4;
  return t;
}
const noise = (g, w, h, n, a, light = true) => { for (let i = 0; i < n; i++) { g.fillStyle = light ? `rgba(255,255,255,${Math.random() * a})` : `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); } };
// лён (рубаха): светлое полотно с мелким плетением
const linenTex = () => tex(64, 64, (g, w, h) => {
  g.fillStyle = '#ece4d2'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) { g.fillStyle = `rgba(120,100,70,${0.05 + Math.random() * 0.05})`; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 2) { g.fillStyle = 'rgba(120,100,70,0.04)'; g.fillRect(x, 0, 1, h); }
}, 3, 3);
// твид (жилет): тёмно-зелёная «ёлочка» с крапом
const tweedTex = () => tex(64, 64, (g, w, h) => {
  g.fillStyle = '#2f5a3a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.06)'; g.fillRect(x, y, 4, 2); }
  noise(g, w, h, 160, 0.15); noise(g, w, h, 160, 0.2, false);
}, 3, 3);
// вельвет (штаны): коричневые вертикальные рубчики
const cordTex = () => tex(64, 64, (g, w, h) => {
  g.fillStyle = '#5a4632'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 1, h); g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 2, 0, 1, h); }
}, 4, 2);
// холщовый фартук: плотная ткань, строчка по краю, карман с заклёпками
const apronTex = () => tex(128, 128, (g, w, h) => {
  g.fillStyle = '#c9b48a'; g.fillRect(0, 0, w, h);
  noise(g, w, h, 600, 0.08, false); noise(g, w, h, 400, 0.08);
  g.strokeStyle = 'rgba(90,60,30,0.7)'; g.setLineDash([3, 3]); g.lineWidth = 1.5;
  g.strokeRect(5, 5, w - 10, h - 10);
  g.strokeRect(38, 30, 52, 40);                   // карман
  g.setLineDash([]); g.fillStyle = 'rgba(80,55,30,0.35)'; g.fillRect(38, 30, 52, 3);
  g.fillStyle = '#b08a3a'; for (const [x, y] of [[40, 32], [88, 32]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 6.3); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, h - 8, w, 8); // подшитый низ
});
// мех ослика
const furTex = (base) => tex(64, 64, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { g.strokeStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.1)'; g.lineWidth = 1; const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y + 3 + Math.random() * 3); g.stroke(); }
}, 3, 3);
// попона: красное сукно с золотой каймой
const blanketTex = () => tex(64, 64, (g, w, h) => {
  g.fillStyle = '#9a2a22'; g.fillRect(0, 0, w, h);
  noise(g, w, h, 200, 0.15, false);
  g.fillStyle = '#d8b040'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5);
  g.fillStyle = '#3a1a10'; for (let x = 2; x < w; x += 8) { g.fillRect(x, 1, 3, 3); g.fillRect(x, h - 4, 3, 3); }
});
const plankTex = () => tex(64, 64, (x, w, h) => {
  for (let i = 0; i < 4; i++) {
    x.fillStyle = `hsl(28, ${40 + Math.random() * 10}%, ${30 + Math.random() * 8}%)`; x.fillRect(0, i * 16, 64, 16);
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, i * 16 + 15, 64, 1);
    for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, i * 16 + Math.random() * 15, 64, 1); }
    x.fillStyle = '#2a2a2a'; x.fillRect(4, i * 16 + 7, 2, 2); x.fillRect(58, i * 16 + 7, 2, 2);
  }
});

const L = c => new THREE.MeshLambertMaterial(typeof c === 'number' ? { color: c } : c);
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
// цилиндр/капсула между двумя точками
function limb(A, B, r, mat, capsule = true) {
  const d = new THREE.Vector3().subVectors(B, A);
  const len = d.length();
  const geo = capsule ? new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10) : new THREE.CylinderGeometry(r, r, len, 10);
  const m = new THREE.Mesh(geo, mat);
  m.position.addVectors(A, B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// тело вращения по профилю [[r, y], ...]
function lathe(profile, mat, phiStart = 0, phiLength = Math.PI * 2, segs = 20) {
  return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs, phiStart, phiLength), mat);
}

// ---------- торговец (смотрит по +Z) ----------
function makeMan() {
  const SKIN = L(0xeab38f);
  const shirt = L({ map: linenTex(), side: THREE.DoubleSide });
  const vest = L({ map: tweedTex(), side: THREE.DoubleSide });
  const pants = L({ map: cordTex() });
  const boot = L(0x2a1c12), sole = L(0x14100c);
  const apron = L({ map: apronTex(), side: THREE.DoubleSide });
  const leather = L(0x3a2614), brass = new THREE.MeshPhongMaterial({ color: 0xc9a040, shininess: 80, specular: 0xffffff });
  const hair = L(0x5a3a22);
  const man = new THREE.Group();
  const body = new THREE.Group();
  man.add(body);

  // ноги: бедро → колено → голень, сапоги с голенищем и подошвой
  for (const s of [1, -1]) {
    const hip = V(s * 0.095, 0.9, 0), knee = V(s * 0.1, 0.5, 0.02), ankle = V(s * 0.1, 0.14, 0);
    body.add(limb(hip, knee, 0.075, pants), limb(knee, ankle, 0.065, pants));
    body.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), pants, knee.x, knee.y, knee.z));
    const shaft = mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.24, 12), boot, s * 0.1, 0.17, 0);
    const foot = mesh(new THREE.SphereGeometry(0.075, 12, 8), boot, s * 0.1, 0.06, 0.05); foot.scale.set(1, 0.7, 1.75);
    const soleM = mesh(new THREE.BoxGeometry(0.13, 0.025, 0.27), sole, s * 0.1, 0.012, 0.04);
    const cuffB = mesh(new THREE.TorusGeometry(0.072, 0.012, 6, 14), boot, s * 0.1, 0.29, 0); cuffB.rotation.x = Math.PI / 2;
    body.add(shaft, foot, soleM, cuffB);
  }
  // таз и туловище — выточенный профиль рубахи (сплюснут спереди-назад)
  const torso = lathe([[0.001, 0.82], [0.17, 0.84], [0.19, 0.95], [0.17, 1.05], [0.19, 1.2], [0.205, 1.3], [0.19, 1.37], [0.12, 1.42], [0.06, 1.44], [0.001, 1.44]], shirt);
  torso.scale.z = 0.72;
  body.add(torso);
  // жилет: тот же профиль чуть шире, спереди разрез; пуговицы по краю
  const gap = 0.55;
  const vestM = lathe([[0.2, 0.92], [0.19, 1.05], [0.207, 1.2], [0.222, 1.3], [0.207, 1.37], [0.148, 1.418]], vest, gap / 2, Math.PI * 2 - gap, 24);
  vestM.scale.z = 0.73;
  body.add(vestM);
  for (let i = 0; i < 4; i++) {
    const y = 0.98 + i * 0.09, r = [0.195, 0.196, 0.212, 0.22][i];
    const b = mesh(new THREE.SphereGeometry(0.011, 6, 4), brass, Math.sin(gap / 2) * r, y, Math.cos(gap / 2) * r * 0.73 + 0.005);
    body.add(b);
  }
  // ремень с пряжкой
  const belt = mesh(new THREE.TorusGeometry(0.18, 0.022, 6, 24), leather, 0, 0.9, 0); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72;
  const buckle = mesh(new THREE.BoxGeometry(0.06, 0.05, 0.015), brass, 0, 0.9, 0.135);
  body.add(belt, buckle);
  // фартук: изогнутое полотно по форме бёдер, от пояса до колен, с завязками на поясе
  const apronG = new THREE.CylinderGeometry(0.195, 0.235, 0.46, 18, 3, true, -1.0, 2.0);
  const ap = mesh(apronG, apron, 0, 0.66, 0); ap.scale.z = 0.8;
  const tie = mesh(new THREE.TorusGeometry(0.183, 0.01, 4, 24), apron, 0, 0.885, 0); tie.rotation.x = Math.PI / 2; tie.scale.y = 0.73;
  const bow = mesh(new THREE.SphereGeometry(0.03, 8, 6), apron, 0, 0.88, -0.135); bow.scale.set(1.6, 0.8, 0.6);
  body.add(ap, tie, bow);
  // шея и воротник
  body.add(mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 12), SKIN, 0, 1.47, 0.005));
  const collar = mesh(new THREE.TorusGeometry(0.07, 0.02, 6, 16), shirt, 0, 1.43, 0.01); collar.rotation.x = Math.PI / 2;
  body.add(collar);

  // голова на шее
  const head = new THREE.Group();
  head.position.y = 1.6;
  const skull = mesh(new THREE.SphereGeometry(0.135, 18, 14), SKIN); skull.scale.set(1, 1.1, 1.02);
  const nose = mesh(new THREE.SphereGeometry(0.03, 10, 8), L(0xdc9c7a), 0, -0.01, 0.135); nose.scale.set(0.9, 1, 1.2);
  head.add(skull, nose);
  for (const s of [1, -1]) {
    const ear = mesh(new THREE.SphereGeometry(0.03, 8, 6), SKIN, s * 0.133, 0, -0.005); ear.scale.set(0.45, 1, 0.8);
    const eyeW = mesh(new THREE.SphereGeometry(0.021, 10, 8), L(0xffffff), s * 0.05, 0.03, 0.115);
    const eyeP = mesh(new THREE.SphereGeometry(0.011, 8, 6), L(0x2a1a10), s * 0.05, 0.03, 0.133);
    const brow = mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 6), hair, s * 0.05, 0.07, 0.122); brow.rotation.z = Math.PI / 2 + s * 0.15;
    const cheek = mesh(new THREE.SphereGeometry(0.02, 8, 6), L(0xe89a8a), s * 0.083, -0.03, 0.105); cheek.scale.set(1, 0.7, 0.4);
    const mous = mesh(new THREE.CapsuleGeometry(0.016, 0.055, 4, 8), hair, s * 0.038, -0.05, 0.125); mous.rotation.z = s * 1.2;
    head.add(ear, eyeW, eyeP, brow, cheek, mous);
  }
  // борода охватывает подбородок и щёки, волосы — затылок и виски
  const beard = mesh(new THREE.SphereGeometry(0.115, 14, 10, -Math.PI * 0.1, Math.PI * 1.2, Math.PI * 0.45, Math.PI * 0.55), hair, 0, -0.01, 0.025); beard.scale.set(1.08, 1.05, 1.02);
  const back = mesh(new THREE.SphereGeometry(0.142, 16, 12, Math.PI * 1.05, Math.PI * 0.9, 0.2, Math.PI * 0.55), hair, 0, 0.02, 0);
  head.add(beard, back);
  // шляпа сидит на голове: тулья охватывает макушку, поля, лента и перо
  const hatMat = L(0x4a3626);
  const brimM = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.018, 24), hatMat, 0, 0.1, 0);
  const crown = lathe([[0.142, 0.1], [0.14, 0.18], [0.125, 0.25], [0.001, 0.26]], hatMat, 0, Math.PI * 2, 20);
  const band = mesh(new THREE.CylinderGeometry(0.143, 0.143, 0.035, 20, 1, true), L({ color: 0x8a2a20, side: THREE.DoubleSide }), 0, 0.125, 0);
  const feather = mesh(new THREE.CapsuleGeometry(0.012, 0.16, 3, 6), L(0xd8b040), 0.12, 0.2, -0.05); feather.rotation.z = -0.55; feather.scale.x = 2.2;
  head.add(brimM, crown, band, feather);
  man.add(head);

  // руки: плечо → локоть → кисть, у каждого сустава своя группа
  const arm = s => {
    const sh = new THREE.Group(); sh.position.set(s * 0.215, 1.34, 0);
    sh.add(mesh(new THREE.SphereGeometry(0.062, 12, 10), shirt));
    sh.add(limb(V(0, 0, 0), V(0, -0.27, 0), 0.058, shirt));
    const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
    el.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), shirt));
    const roll = mesh(new THREE.TorusGeometry(0.052, 0.018, 6, 14), shirt, 0, -0.03, 0); roll.rotation.x = Math.PI / 2; el.add(roll); // закатанный рукав
    el.add(limb(V(0, -0.03, 0), V(0, -0.24, 0.01), 0.043, SKIN));
    const hand = new THREE.Group(); hand.position.set(0, -0.27, 0.01); el.add(hand);
    const palm = mesh(new THREE.SphereGeometry(0.045, 10, 8), SKIN, 0, -0.03, 0); palm.scale.set(0.75, 1.15, 1);
    const thumb = limb(V(0, -0.02, 0.025), V(s * -0.02, -0.06, 0.05), 0.013, SKIN);
    hand.add(palm, thumb);
    return { sh, el };
  };
  const armL = arm(1), armR = arm(-1);
  man.add(armL.sh, armR.sh);
  return { man, head, armL, armR };
}

// ---------- ослик (смотрит по +X) ----------
function makeDonkey() {
  const fur = L({ map: furTex('#8a8a90') }), dark = L(0x5a5a60), muzzleM = L(0xd8d6d0), hoof = L(0x2a2a2a), maneM = L(0x3a2a1a);
  const g = new THREE.Group();
  // туловище: капсула вдоль X + круп и грудь
  const torso = limb(V(-0.3, 0.8, 0), V(0.3, 0.82, 0), 0.24, fur);
  const rump = mesh(new THREE.SphereGeometry(0.245, 14, 12), fur, -0.3, 0.84, 0);
  const chest = mesh(new THREE.SphereGeometry(0.235, 14, 12), fur, 0.32, 0.84, 0);
  g.add(torso, rump, chest);
  // ноги начинаются внутри туловища: плечо/бедро → колено → бабка → копыто
  for (const [x, z] of [[0.3, 0.12], [0.3, -0.12], [-0.3, 0.12], [-0.3, -0.12]]) {
    const top = V(x, 0.72, z), knee = V(x + (x > 0 ? 0.02 : -0.03), 0.38, z), fet = V(x, 0.08, z);
    g.add(limb(top, knee, 0.065, fur), limb(knee, fet, 0.045, fur));
    g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), fur, knee.x, knee.y, knee.z));
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 10), hoof, x, 0.04, z));
  }
  // шея — от груди к голове, грива по верху шеи
  const neckA = V(0.38, 0.95, 0), neckB = V(0.6, 1.24, 0);
  g.add(limb(neckA, neckB, 0.11, fur));
  const maneDir = new THREE.Vector3().subVectors(neckB, neckA);
  const mane = mesh(new THREE.BoxGeometry(0.05, maneDir.length() + 0.05, 0.035), maneM, (neckA.x + neckB.x) / 2 - 0.06, (neckA.y + neckB.y) / 2 + 0.08, 0);
  mane.quaternion.setFromUnitVectors(UP, maneDir.normalize());
  g.add(mane);
  // голова: череп + вытянутая морда, ноздри, глаза; уши растут из макушки
  const head = new THREE.Group(); head.position.copy(neckB);
  head.add(mesh(new THREE.SphereGeometry(0.12, 14, 12), fur, 0.02, 0.02, 0));
  const snout = limb(V(0.06, 0, 0), V(0.24, -0.1, 0), 0.085, fur); head.add(snout);
  const muzzle = mesh(new THREE.SphereGeometry(0.09, 12, 10), muzzleM, 0.28, -0.12, 0); muzzle.scale.set(0.9, 0.85, 1.05); head.add(muzzle);
  for (const s of [1, -1]) {
    head.add(mesh(new THREE.SphereGeometry(0.014, 6, 4), L(0x1a1a1a), 0.355, -0.12, s * 0.035));
    head.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), L(0x1a1a1a), 0.08, 0.06, s * 0.095));
  }
  const ear = s => {
    const e = new THREE.Group(); e.position.set(-0.02, 0.1, s * 0.06);
    const cone = mesh(new THREE.ConeGeometry(0.045, 0.26, 8), dark, 0, 0.13, 0); cone.scale.z = 0.55;
    const inner = mesh(new THREE.ConeGeometry(0.028, 0.2, 8), L(0xc8a0a0), 0.012, 0.12, 0); inner.scale.z = 0.4;
    e.add(cone, inner); e.rotation.x = s * 0.35; head.add(e); return e;
  };
  const earL = ear(1), earR = ear(-1);
  // уздечка
  const bridle = mesh(new THREE.TorusGeometry(0.1, 0.01, 4, 16), L(0x4a2a14), 0.2, -0.07, 0); bridle.rotation.y = Math.PI / 2; bridle.rotation.x = 0.5; head.add(bridle);
  g.add(head);
  // хвост на крупе
  const tail = new THREE.Group(); tail.position.set(-0.52, 0.95, 0);
  tail.add(limb(V(0, 0, 0), V(-0.04, -0.32, 0), 0.02, fur), mesh(new THREE.SphereGeometry(0.04, 8, 6), maneM, -0.045, -0.37, 0));
  g.add(tail);
  // упряжь: хомут вокруг основания шеи, попона по спине, подпруга
  // хомут охватывает основание шеи: ось тора — вдоль шеи
  const nd = new THREE.Vector3().subVectors(V(0.6, 1.24, 0), V(0.38, 0.95, 0)).normalize();
  const collar = mesh(new THREE.TorusGeometry(0.135, 0.04, 8, 18), L(0x6a3a1a), 0.38 + nd.x * 0.08, 0.95 + nd.y * 0.08, 0);
  collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nd);
  const blG = new THREE.CylinderGeometry(0.262, 0.262, 0.42, 18, 1, true, Math.PI / 2 - Math.PI * 0.42, Math.PI * 0.84);
  blG.rotateZ(Math.PI / 2); // ось вдоль туловища, полотно — по спине
  const blanket = mesh(blG, L({ map: blanketTex(), side: THREE.DoubleSide }), 0, 0.82, 0);
  const girth = mesh(new THREE.TorusGeometry(0.25, 0.012, 4, 24), L(0x4a2a14), 0.05, 0.81, 0); girth.rotation.y = Math.PI / 2;
  g.add(collar, blanket, girth);
  return { g, head, earL, earR, tail };
}

export function makeMerchant() {
  const group = new THREE.Group();
  const wood = L({ map: plankTex() });
  const darkWood = L(0x4a3020), iron = L(0x2a2a2a);

  // кузов: днище, борта, задний борт, передний короб для сиденья
  const bed = mesh(new THREE.BoxGeometry(1.9, 0.1, 1.15), darkWood, 0, 0.62);
  const s1 = mesh(new THREE.BoxGeometry(1.9, 0.33, 0.05), wood, 0, 0.83, 0.55);
  const s2 = mesh(new THREE.BoxGeometry(1.9, 0.33, 0.05), wood, 0, 0.83, -0.55);
  const back = mesh(new THREE.BoxGeometry(0.05, 0.33, 1.15), wood, -0.93, 0.83);
  const front = mesh(new THREE.BoxGeometry(0.05, 0.33, 1.15), wood, 0.93, 0.83);
  group.add(bed, s1, s2, back, front);
  // ось под кузовом и колёса на ней; две балки рамы
  group.add(limb(V(-0.25, 0.42, -0.72), V(-0.25, 0.42, 0.72), 0.03, iron, false));
  for (const z of [0.35, -0.35]) group.add(mesh(new THREE.BoxGeometry(1.8, 0.08, 0.08), darkWood, 0, 0.53, z));
  group.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.8), darkWood, -0.25, 0.47, 0)); // крепление оси
  const wheels = [];
  for (const z of [0.66, -0.66]) {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 8, 24), darkWood));
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.015, 6, 24), iron)); // железный обод
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12), iron); hub.rotation.x = Math.PI / 2; w.add(hub);
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; w.add(limb(V(Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0), V(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0), 0.016, darkWood, false)); }
    w.position.set(-0.25, 0.43, z);
    group.add(w); wheels.push(w);
  }
  // упор сзади (повозка стоит ровно)
  group.add(limb(V(-0.85, 0.57, 0), V(-0.85, 0, 0), 0.03, darkWood, false));

  // навес на дугах: дуги-трубы и полосатое полотно ровно по ним
  const c = document.createElement('canvas'); c.width = 128; c.height = 16;
  const x = c.getContext('2d'); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#f4efe4' : '#d8433a'; x.fillRect(i * 8, 0, 8, 16); }
  const stripes = new THREE.CanvasTexture(c); stripes.colorSpace = THREE.SRGBColorSpace;
  const R = 0.58, AY = 1.1;
  // полуцилиндр навеса: ось вдоль X, дуга сверху (поворот геометрии: половина x≥0 → y≥0)
  const awG = new THREE.CylinderGeometry(R, R, 1.86, 24, 1, true, 0, Math.PI);
  awG.rotateZ(Math.PI / 2);
  const awning = mesh(awG, L({ map: stripes, side: THREE.DoubleSide }), 0, AY, 0);
  group.add(awning);
  for (const px of [0.9, 0, -0.9]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.018, 6, 24, Math.PI), darkWood);
    hoop.position.set(px, AY, 0); hoop.rotation.y = Math.PI / 2;
    group.add(hoop);
  }
  for (const px of [0.9, -0.9]) for (const pz of [R, -R]) group.add(limb(V(px, 0.68, pz * 0.95), V(px, AY, pz), 0.02, darkWood, false));

  // товары лежат на днище
  const bm = L(0x8a5a2b), ring = L(0x3a3a3a);
  const barrel = lathe([[0.17, 0], [0.2, 0.1], [0.21, 0.21], [0.2, 0.32], [0.17, 0.42]], bm, 0, Math.PI * 2, 16);
  barrel.position.set(-0.6, 0.67, 0.25); group.add(barrel);
  for (const y of [0.05, 0.37]) group.add(mesh(new THREE.TorusGeometry(0.19, 0.012, 4, 16), ring, -0.6, 0.67 + y, 0.25).rotateX(Math.PI / 2));
  group.add(mesh(new THREE.BoxGeometry(0.36, 0.3, 0.36), L(0xa0723a), -0.55, 0.82, -0.22));
  group.add(mesh(new THREE.BoxGeometry(0.3, 0.24, 0.3), L(0x8a6030), -0.55, 1.09, -0.2).rotateY(-0.25));
  for (const [px, pz, k] of [[0.05, 0.25, 1], [0.12, -0.22, 0.9]]) { const sack = mesh(new THREE.SphereGeometry(0.19 * k, 12, 10), L(0xd9c8a0), px, 0.67 + 0.13 * k, pz); sack.scale.set(1, 0.72, 0.9); group.add(sack); }
  const basket = lathe([[0.1, 0], [0.15, 0.14]], L({ color: 0x7a4a22, side: THREE.DoubleSide }), 0, Math.PI * 2, 14); basket.position.set(0.55, 0.67, 0.22); group.add(basket);
  [[0.5, 0.25], [0.6, 0.18], [0.56, 0.29], [0.5, 0.16], [0.62, 0.26]].forEach(([px, pz], i) => group.add(mesh(new THREE.SphereGeometry(0.045, 10, 8), L(i % 2 ? 0xd8302a : 0x8ac040), px, 0.82, pz)));
  group.add(lathe([[0.001, 0], [0.08, 0.02], [0.09, 0.12], [0.04, 0.2], [0.04, 0.24]], L(0x5a7aa0), 0, Math.PI * 2, 12).translateX(0.55).translateY(0.67).translateZ(-0.24));

  // фонарь на крюке у передней стойки
  group.add(limb(V(0.9, 1.0, 0.55), V(1.02, 1.0, 0.55), 0.008, iron, false));
  const lamp = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), 1.02, 0.92, 0.55);
  const lampCap = mesh(new THREE.ConeGeometry(0.065, 0.06, 8), iron, 1.02, 1.0, 0.55);
  const c2 = document.createElement('canvas'); c2.width = c2.height = 64;
  const g2 = c2.getContext('2d'); const grd = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,230,160,1)'); grd.addColorStop(0.4, 'rgba(255,190,80,0.5)'); grd.addColorStop(1, 'rgba(255,160,40,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(lamp.position); glow.scale.set(1.4, 1.4, 1);
  group.add(lamp, lampCap, glow);

  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture('ТОРГОВЕЦ', 256, 64, '#5b3a8a', '#ffe9a8') }));
  sign.scale.set(1.6, 0.4, 1); sign.position.y = AY + R + 0.45;
  group.add(sign);

  const man = makeMan();
  man.man.position.set(-1.35, 0, 0.3);
  man.man.rotation.y = -Math.PI / 2 + 0.4;
  group.add(man.man);

  const donkey = makeDonkey();
  donkey.g.position.set(2.2, 0, 0);
  group.add(donkey.g);
  // оглобли: от передней балки повозки вдоль боков ослика к хомуту
  for (const z of [0.3, -0.3]) {
    group.add(limb(V(0.9, 0.56, z * 1.15), V(2.2 + 0.46, 0.92, z), 0.025, darkWood, false));
    group.add(limb(V(2.2 + 0.46, 0.92, z), V(2.2 + 0.44, 1.0, z * 0.5), 0.015, L(0x4a2a14), false)); // ремень к хомуту
  }

  // пятно тени
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64;
  const bg = blobC.getContext('2d'); const bgrd = bg.createRadialGradient(32, 32, 4, 32, 32, 32);
  bgrd.addColorStop(0, 'rgba(0,0,0,0.5)'); bgrd.addColorStop(1, 'rgba(0,0,0,0)'); bg.fillStyle = bgrd; bg.fillRect(0, 0, 64, 64);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 2.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(blobC), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(0.4, 0.03, 0);
  group.add(blob);

  // неподвижное склеиваем: ~170 деталей → пара десятков вызовов отрисовки (анимированные части отдельно)
  bakeStatic(group, [man.man, man.head, man.armL.sh, man.armL.el, man.armR.sh, man.armR.el,
    donkey.head, donkey.earL, donkey.earR, donkey.tail, glow, ...wheels]);

  return {
    group, glow, wheels,
    update(time, night) {
      glow.material.opacity = night * 0.95;
      // торговец переминается, крутит головой и машет: поднято плечо, качается предплечье в локте
      man.head.rotation.y = Math.sin(time * 0.7) * 0.45;
      man.head.rotation.z = Math.sin(time * 1.3) * 0.04;
      man.armL.sh.rotation.set(0, 0, 2.5);
      man.armL.el.rotation.set(0, 0, -0.5 + Math.sin(time * 6) * 0.45);
      man.armR.sh.rotation.set(0.15, 0, -0.12 + Math.sin(time * 1.1) * 0.04);
      man.armR.el.rotation.set(-0.35, 0, 0);
      man.man.position.y = Math.abs(Math.sin(time * 1.6)) * 0.01;
      // ослик: уши, хвост, кивает
      donkey.earL.rotation.z = Math.sin(time * 2.1) * 0.25;
      donkey.earR.rotation.z = Math.sin(time * 1.7 + 1) * 0.25;
      donkey.tail.rotation.x = Math.sin(time * 3) * 0.35;
      donkey.head.rotation.z = Math.sin(time * 0.9) * 0.06 - 0.04;
    },
  };
}
