// Сцена, рендерер, освещение и окружение (поле, деревья, трава, забор).
import * as THREE from '../vendor/three.module.min.js';

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: window.devicePixelRatio < 2, // на экранах с высокой плотностью AA не нужен
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setClearColor(0x9fd4f2);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9fd4f2, 28, 60);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);

  // Освещение без теней (дёшево для мобилок): небо + солнце
  scene.add(new THREE.HemisphereLight(0xdff2ff, 0x6a8a3a, 1.6));
  const sun = new THREE.DirectionalLight(0xfff2d6, 1.8);
  sun.position.set(8, 14, 6);
  scene.add(sun);

  // Земля
  const groundGeo = new THREE.CircleGeometry(60, 48);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ color: 0x6fae45 }));
  ground.name = 'ground';
  scene.add(ground);

  // Утоптанная площадка под стогом
  const padGeo = new THREE.CircleGeometry(4.6, 32);
  padGeo.rotateX(-Math.PI / 2);
  const pad = new THREE.Mesh(padGeo, new THREE.MeshLambertMaterial({ color: 0xa79a5a }));
  pad.position.y = 0.01;
  scene.add(pad);

  addGrass(scene);
  addTrees(scene);
  addFence(scene);

  return { renderer, scene, camera, ground };
}

function addGrass(scene) {
  const geo = new THREE.ConeGeometry(0.08, 0.35, 3);
  geo.translate(0, 0.17, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0x4f8f2f });
  const count = 260;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let i = 0;
  while (i < count) {
    const a = Math.random() * Math.PI * 2, r = 5.5 + Math.random() * 20;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    if (p.x > 4 && p.x < 14 && Math.abs(p.z) < 3) continue; // не на конвейере
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6);
    const k = 0.7 + Math.random() * 0.8;
    s.set(k, k, k);
    m.compose(p, q, s);
    mesh.setMatrixAt(i++, m);
  }
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

function addTrees(scene) {
  const n = 22;
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.22, 1.2, 6); trunkGeo.translate(0, 0.6, 0);
  const crownGeo = new THREE.ConeGeometry(1.1, 2.6, 7); crownGeo.translate(0, 2.4, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), n);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0x2f6b34, flatShading: true }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
    const r = 22 + Math.random() * 10;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const k = 0.8 + Math.random() * 0.8;
    s.set(k, k, k);
    m.compose(p, q, s);
    trunks.setMatrixAt(i, m); crowns.setMatrixAt(i, m);
  }
  scene.add(trunks, crowns);
}

function addFence(scene) {
  const posts = 40, R = 17;
  const geo = new THREE.BoxGeometry(0.15, 0.9, 0.15); geo.translate(0, 0.45, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x8a6a45 }), posts);
  const m = new THREE.Matrix4();
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * R, 0, Math.sin(a) * R);
    mesh.setMatrixAt(i, m);
  }
  scene.add(mesh);
  // перекладина — тонкое кольцо
  const railGeo = new THREE.TorusGeometry(R, 0.05, 4, 64);
  railGeo.rotateX(Math.PI / 2);
  const rail = new THREE.Mesh(railGeo, new THREE.MeshLambertMaterial({ color: 0x8a6a45 }));
  rail.position.y = 0.7;
  scene.add(rail);
}

// Текстура с текстом (для вывески)
export function textTexture(text, w = 256, h = 64, bg = '#7a2a1a', fg = '#ffe9b0') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `bold ${Math.floor(h * 0.55)}px sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
