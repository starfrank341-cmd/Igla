// Сцена, рендерер, освещение и окружение: небо с облаками, трава с ветром, деревья, холмы, тени.
import * as THREE from '../vendor/three.module.min.js';

// Качество графики: high — тени + сглаживание, medium — без теней, low — пониженное разрешение
export const QUALITY = {
  high:   { name: 'Высокая', shadows: true,  aa: true,  maxDpr: 2,   grass: 9000, tufts: 2400 },
  medium: { name: 'Средняя', shadows: false, aa: true,  maxDpr: 1.5, grass: 5000, tufts: 1200 },
  low:    { name: 'Низкая',  shadows: false, aa: false, maxDpr: 1,   grass: 2000, tufts: 0 },
};

export function createWorld(canvas, qualityKey = 'high') {
  const Q = QUALITY[qualityKey] || QUALITY.high;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0xa9d8f5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4e2f2, 70, 230);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
  scene.add(camera);

  // свет
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a6840, 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.6);
  sun.position.set(30, 45, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -32; sc.right = 32; sc.top = 32; sc.bottom = -32; sc.near = 1; sc.far = 140;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(30, 45, 20);

  addSky(scene);
  const clouds = addClouds(scene);

  // земля с травяной текстурой
  const groundGeo = new THREE.CircleGeometry(260, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const groundTex = grassTexture();
  groundTex.repeat.set(90, 90);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: groundTex, color: 0xb8d890 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // утоптанная площадка под стогом
  const padGeo = new THREE.CircleGeometry(21.5, 64);
  padGeo.rotateX(-Math.PI / 2);
  const padTex = dirtTexture();
  padTex.repeat.set(10, 10);
  const pad = new THREE.Mesh(padGeo, new THREE.MeshLambertMaterial({ map: padTex, color: 0xd8c890, transparent: false }));
  pad.position.y = 0.012;
  pad.receiveShadow = true;
  scene.add(pad);

  const grass = addGrass(scene, Q.grass);
  addTrees(scene);
  addHills(scene);
  addFence(scene);
  addRocks(scene);

  const world = {
    renderer, scene, camera, sun, quality: qualityKey,
    setShadows(on) {
      sun.castShadow = on;
      renderer.shadowMap.needsUpdate = true;
    },
    update(time, focus) {
      // тень следует за игроком
      sun.position.copy(focus).add(sunOffset);
      sun.target.position.copy(focus);
      grass.material.userData.uTime && (grass.material.userData.uTime.value = time);
      clouds.rotation.y = time * 0.004;
    },
  };
  world.setShadows(Q.shadows);
  return world;
}

function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function grassTexture() {
  return canvasTex(256, (g, s) => {
    g.fillStyle = '#5f9a3a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * s, y = Math.random() * s;
      g.fillStyle = `hsl(${85 + Math.random() * 30}, ${40 + Math.random() * 25}%, ${26 + Math.random() * 22}%)`;
      g.fillRect(x, y, 1 + Math.random() * 2, 3 + Math.random() * 5);
    }
  });
}

function dirtTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#a8955a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `hsl(${38 + Math.random() * 12}, ${30 + Math.random() * 30}%, ${35 + Math.random() * 30}%)`;
      const x = Math.random() * s, y = Math.random() * s;
      if (Math.random() < 0.5) g.fillRect(x, y, 2, 2);
      else { g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14); g.stroke(); }
    }
  });
}

// небо: градиентный купол + солнце
function addSky(scene) {
  const geo = new THREE.SphereGeometry(350, 24, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x3d86d6) },
      mid: { value: new THREE.Color(0x9ccbf0) },
      bottom: { value: new THREE.Color(0xd9ecf5) },
      sunDir: { value: new THREE.Vector3(30, 45, 20).normalize() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : bottom;
        c = mix(bottom, c, smoothstep(-0.02, 0.12, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.9, 0.7) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
}

function addClouds(scene) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa8b8, flatShading: true, fog: false });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const n = 16;
  const mesh = new THREE.InstancedMesh(geo, mat, n * 6);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 130;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = 55 + Math.random() * 35;
    for (let j = 0; j < 6; j++) {
      const sz = 6 + Math.random() * 7;
      p.set(cx + (Math.random() - 0.5) * 26, cy + Math.random() * 4, cz + (Math.random() - 0.5) * 12);
      s.set(sz * 1.4, sz * 0.7, sz);
      m.compose(p, q, s);
      mesh.setMatrixAt(k++, m);
    }
  }
  group.add(mesh);
  scene.add(group);
  return group;
}

// трава: тысячи травинок одним вызовом, качаются на ветру (сдвиг в вершинном шейдере)
function addGrass(scene, count) {
  const geo = new THREE.ConeGeometry(0.05, 0.36, 3);
  geo.translate(0, 0.18, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uTime = { value: 0 };
  mat.userData.uTime = uTime;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float wph = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      transformed.x += sin(uTime * 1.8 + wph) * transformed.y * 0.22;
      transformed.z += cos(uTime * 1.3 + wph) * transformed.y * 0.12;`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 21.5 + Math.pow(Math.random(), 0.8) * 60;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    q.setFromAxisAngle(up, Math.random() * 6);
    const k = 0.6 + Math.random() * 0.7;
    s.set(k, k * (0.6 + Math.random() * 0.7), k);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    c.setHSL(0.22 + Math.random() * 0.08, 0.5 + Math.random() * 0.2, 0.25 + Math.random() * 0.15);
    mesh.setColorAt(i, c);
  }
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function addTrees(scene) {
  const n = 70;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2, 6); trunkGeo.translate(0, 1, 0);
  const crown = [
    new THREE.ConeGeometry(2.0, 3.2, 8).translate(0, 3.2, 0),
    new THREE.ConeGeometry(1.6, 2.8, 8).translate(0, 4.6, 0),
    new THREE.ConeGeometry(1.1, 2.2, 8).translate(0, 5.9, 0),
  ];
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), n);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const crowns = crown.map(g => new THREE.InstancedMesh(g, crownMat, n));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.08;
    const r = 76 + Math.random() * 40;
    p.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6);
    const k = 0.9 + Math.random() * 0.9;
    s.set(k, k * (0.9 + Math.random() * 0.4), k);
    m.compose(p, q, s);
    trunks.setMatrixAt(i, m);
    c.setHSL(0.3 + Math.random() * 0.06, 0.45 + Math.random() * 0.2, 0.22 + Math.random() * 0.1);
    for (const cr of crowns) { cr.setMatrixAt(i, m); cr.setColorAt(i, c); }
  }
  trunks.castShadow = true;
  scene.add(trunks, ...crowns);
}

function addHills(scene) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x5d8f45, flatShading: true }), 14);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
    const r = 175 + Math.random() * 50;
    p.set(Math.cos(a) * r, -6, Math.sin(a) * r);
    s.set(35 + Math.random() * 30, 14 + Math.random() * 14, 35 + Math.random() * 30);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  scene.add(mesh);
}

function addRocks(scene) {
  const geo = new THREE.DodecahedronGeometry(0.5, 0);
  const n = 40;
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x8a8a84, flatShading: true }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30;
    p.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
    q.setFromEuler(e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
    const k = 0.4 + Math.random() * 1.4;
    s.set(k * 1.3, k * 0.7, k);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
}

function addFence(scene) {
  const posts = 160, R = 70;
  const geo = new THREE.BoxGeometry(0.16, 1.1, 0.16); geo.translate(0, 0.55, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x8a6a45 }), posts);
  const m = new THREE.Matrix4();
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * R, 0, Math.sin(a) * R);
    mesh.setMatrixAt(i, m);
  }
  mesh.castShadow = true;
  scene.add(mesh);
  for (const y of [0.5, 0.9]) {
    const railGeo = new THREE.TorusGeometry(R, 0.05, 4, 200);
    railGeo.rotateX(Math.PI / 2);
    const rail = new THREE.Mesh(railGeo, new THREE.MeshLambertMaterial({ color: 0x8a6a45 }));
    rail.position.y = y;
    scene.add(rail);
  }
}

// Текстура с текстом (для вывесок)
export function textTexture(text, w = 256, h = 64, bg = '#7a2a1a', fg = '#ffe9b0') {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `900 ${Math.floor(h * 0.55)}px Rubik, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
