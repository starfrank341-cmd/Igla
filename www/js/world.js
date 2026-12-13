import { seasonalDecor } from './seasonal.js';
// Сцена, рендерер, освещение и окружение: небо с облаками, трава с ветром, деревья, холмы, тени.
import * as THREE from '../vendor/three.module.min.js';
import { addEnvironment, registerClearable, clearGround } from './environment.js';

// Качество графики (теневых карт нет ради производительности — вместо них мягкие пятна под объектами)
// dpr — пределы разрешения рендера (адаптивное качество двигается внутри них и ниже minDpr не опускается),
// lod — с какого расстояния пучки стога рисуются упрощённой моделью, shell — дальше этого только сплошная оболочка.
export const QUALITY = {
  high:   { name: 'Высокая', shadows: false, shadowMap: 2048, aa: true,  maxDpr: 2,    minDpr: 1.5,  grass: 9000, flowers: 2200, tufts: 1500, tuftR: 11, blades: 10, lod: 26, shell: 55 },
  medium: { name: 'Средняя', shadows: false, shadowMap: 1024, aa: true,  maxDpr: 1.6,  minDpr: 1.15, grass: 6500, flowers: 1600, tufts: 900,  tuftR: 9,  blades: 7,  lod: 18, shell: 42 },
  low:    { name: 'Низкая',  shadows: false, shadowMap: 512,  aa: false, maxDpr: 1.25, minDpr: 0.85, grass: 3000, flowers: 900,  tufts: 450,  tuftR: 6,  blades: 6,  lod: 14, shell: 32 },
};

// Палитры неба: ночь / закат / день
const SKY = {
  night: { top: new THREE.Color(0x0b1838), mid: new THREE.Color(0x1d3060), bot: new THREE.Color(0x30477a) },
  dusk:  { top: new THREE.Color(0x2c4f8f), mid: new THREE.Color(0xf09060), bot: new THREE.Color(0xffc890) },
  day:   { top: new THREE.Color(0x3d86d6), mid: new THREE.Color(0x9ccbf0), bot: new THREE.Color(0xd9ecf5) },
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createWorld(canvas, qualityKey = 'high') {
  const Q = QUALITY[qualityKey] || QUALITY.high;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance', stencil: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = false; // тени отключены ради производительности
  renderer.setClearColor(0xa9d8f5);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4e2f2, 70, 230);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
  scene.add(camera);

  // свет
  // рассеянный свет слабее, а солнце сильнее — так тени заметнее
  const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x7a6840, 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 3.0);
  sun.position.set(30, 45, 20);
  sun.castShadow = false;
  sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap);
  const sc = sun.shadow.camera;
  sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(30, 45, 20);

  const skyMat = addSky(scene);
  const clouds = addClouds(scene);
  const stars = addStars(scene);

  // земля с травяной текстурой
  const groundGeo = new THREE.CircleGeometry(260, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const groundTex = terrainTexture('grass', 256);
  groundTex.repeat.set(132, 132);
  const snowTex = terrainTexture('snow', 128);
  snowTex.repeat.copy(groundTex.repeat);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: groundTex, color: 0xb8d890 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // утоптанная площадка под стогом
  const padGeo = new THREE.CircleGeometry(21.5, 64);
  padGeo.rotateX(-Math.PI / 2);
  // Неровная кромка площадки без дополнительных вершин.
  const pos = padGeo.attributes.position, uv = padGeo.attributes.uv;
  for (let i = 1; i < pos.count; i++) {
    const a = 2 * Math.PI * (i - 1) / 64;
    const k = 1 + 0.019 * Math.sin(9*a) + 0.012 * Math.cos(17*a) + 0.009 * Math.sin(27*a);
    const x = pos.getX(i) * k, z = pos.getZ(i) * k;
    pos.setXYZ(i, x, 0, z);
    uv.setXY(i, 0.5 + x/43, 0.5 - z/43);
  }
  const padTex = terrainTexture('dirt', 128);
  padTex.repeat.set(19, 19);
  const pad = new THREE.Mesh(padGeo, new THREE.MeshLambertMaterial({ map: padTex, color: 0xefdcb8, transparent: false }));
  pad.position.y = 0.012;
  pad.receiveShadow = true;
  scene.add(pad);

  const grass = addGrass(scene, QUALITY.high.grass);
  registerClearable(grass, 0.12);   // с запасом на качание травы ветром
  grass.count = Q.grass;
  const env = addEnvironment(scene);
  addTrees(scene);
  addHills(scene);
  addFence(scene);
  addRocks(scene);

  const setDecor = seasonalDecor(scene);
  const world = {
    renderer, scene, camera, sun, quality: qualityKey,
    setSeason(i) {
      if (i === this.season) return;
      this.season = i;
      ground.material.map = i === 3 ? snowTex : groundTex;
      ground.material.color.setHex([0xd4ffa5,0xb8d890,0xffb169,0xffffff][i]);
      grass.visible = i !== 3;
      grass.material.color.setHex(i === 2 ? 0xff9430 : 0xffffff);
      env.setSeason(i);
      setDecor(i);
    },
    setShadows() { /* теневые карты отключены */ },
    // убрать траву/цветы/кусты/камни с клеток, занятых постройками: occ(ix, iz) → true, если клетка занята
    clearUnder(occ) { clearGround(occ); },
    setDetail(Q) { grass.count = Math.min(Q.grass, QUALITY.high.grass); if (env.flowers) env.flowers.count = Math.min(Q.flowers, env.flowers.instanceMatrix.count); },
    night: 0,   // 0 — день, 1 — ночь (для фонарей и фар)
    clock: 0.3, // время суток 0..1 (0 — полночь, 0.5 — полдень)

    // смена дня и ночи: солнце/луна, цвет неба, свет, туман, звёзды
    setTime(t) {
      this.clock = ((t % 1) + 1) % 1;
      const ang = (this.clock - 0.25) * Math.PI * 2;     // 0.25 — восход, 0.75 — закат
      const sunDir = _sd.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.42).normalize();
      const e = sunDir.y;
      const day = smooth(-0.12, 0.28, e);
      const dusk = Math.max(0, 1 - Math.abs(e - 0.04) / 0.22) * 0.85;
      for (const k of ['top', 'mid', 'bot']) {
        _c1.copy(SKY.night[k]).lerp(SKY.day[k], day).lerp(SKY.dusk[k], dusk);
        skyMat.uniforms[k === 'bot' ? 'bottom' : k].value.copy(_c1);
      }
      skyMat.uniforms.sunDir.value.copy(sunDir);
      skyMat.uniforms.night.value = 1 - day;
      // свет: солнце днём, луна ночью (луна — с противоположной стороны)
      const sunI = 3.0 * smooth(-0.18, 0.2, e);
      const moonI = 1.6 * smooth(0.06, -0.14, e);
      if (sunI >= moonI) {
        _ld.copy(sunDir);
        sun.color.set(0xffc890).lerp(_c2.set(0xfff3dc), smooth(0.02, 0.4, e));
        sun.intensity = sunI;
      } else {
        _ld.copy(sunDir).negate();
        sun.color.set(0xc4d2ff);
        sun.intensity = moonI;
      }
      // рассеянный свет в сумерках гаснет медленнее, чем солнце
      const hd = smooth(-0.3, 0.2, e);
      hemi.color.set(0x6478aa).lerp(_c2.set(0xcfe8ff), hd).lerp(_c2.set(0xffc8a0), dusk * 0.35);
      hemi.groundColor.set(0x34362e).lerp(_c2.set(0x7a6840), hd);
      hemi.intensity = 0.95 + 0.25 * (1 - hd); // ночью рассеянный «лунный» свет, чтобы всё было видно
      // источник теней не опускается ниже ~20° — иначе тень стога накрывает всё поле
      if (_ld.y < 0.36) { _ld.y = 0.36; _ld.normalize(); }
      // пасмурно/дождь: серее небо, слабее солнце, ближе туман
      const oc = this.overcast || 0;
      if (oc > 0.001) {
        _c2.set(0x8a96a4).multiplyScalar(0.3 + 0.7 * day);
        for (const k of ['top', 'mid', 'bottom']) skyMat.uniforms[k].value.lerp(_c2, oc * 0.75);
        sun.intensity *= 1 - 0.6 * oc;
        hemi.intensity *= 1 - 0.12 * oc;
      }
      scene.fog.near = 70 - 40 * oc; scene.fog.far = 230 - 110 * oc;
      const fogC = skyMat.uniforms.bottom.value;
      scene.fog.color.copy(fogC);
      renderer.setClearColor(fogC);
      renderer.toneMappingExposure = 1.3 - 0.25 * day; // ночью экспозиция выше — темно, но всё различимо
      stars.material.opacity = 1 - smooth(-0.2, 0.02, e);
      stars.visible = stars.material.opacity > 0.01;
      clouds.userData.mat.color.set(0x46557a).lerp(_c2.set(0xffffff), day).lerp(_c2.set(0xffb38a), dusk * 0.5);
      clouds.userData.mat.emissive.set(0x1c2438).lerp(_c2.set(0x9aa8b8), day);
      this.night = 1 - day;
      if (oc > 0.001) clouds.userData.mat.color.lerp(_c2.set(0x6a7480).multiplyScalar(0.35 + 0.65 * day), oc * 0.8);
      grass.material.userData.uWind.value = 1 + 1.6 * oc;
      this.lightDir = _ld;
    },

    update(time, focus) {
      const dt = Math.min(0.1, Math.max(0, time - (this._lastT ?? time)));
      this._lastT = time;
      env.update(time, this.night, dt);
      // тень (от солнца или луны) следует за игроком
      sun.position.copy(focus).addScaledVector(this.lightDir || _ld.set(0.5, 0.75, 0.33), 70);
      sun.target.position.copy(focus);
      grass.material.userData.uTime && (grass.material.userData.uTime.value = time);
      clouds.rotation.y = time * 0.004;
      stars.position.copy(focus).setY(0);
    },

    clockText() {
      const m = Math.floor(this.clock * 24 * 60);
      const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
      return `${this.night > 0.5 ? '🌙' : '☀️'} ${hh}:${mm}`;
    },
  };
  world.setShadows(Q.shadows);
  world.setTime(0.32);
  return world;
}

const _sd = new THREE.Vector3(), _ld = new THREE.Vector3(0.5, 0.75, 0.33), _c1 = new THREE.Color(), _c2 = new THREE.Color();

// звёзды: точки на небесной сфере, видны ночью
function addStars(scene) {
  const n = 1400, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2, v = Math.acos(Math.random() * 0.95);
    pos[i * 3] = Math.sin(v) * Math.cos(u) * 330;
    pos[i * 3 + 1] = Math.cos(v) * 330;
    pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 330;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  scene.add(stars);
  return stars;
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

// Бесшовные карты рисуются один раз. Шум зациклен по обеим осям,
// а мелкие детали на границе повторяются с противоположной стороны.
function terrainTexture(kind, size) {
  let seed = kind === 'grass' ? 937 : kind === 'snow' ? 726 : 572;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const grass = kind === 'grass', snow = kind === 'snow';
  return canvasTex(size, (g, s) => {
    const data = g.createImageData(s, s);
    const base = grass ? [101, 151, 70] : snow ? [217, 232, 247] : [164, 128, 93];
    const tone = new Float32Array(s * s);
    for (const [n, amplitude] of [[4, 33], [8, 24], [16, 16], [32, 11], [64, 8]]) {
      const grid = Float32Array.from({ length: n * n }, () => (rand() * 2 - 1) * amplitude);
      for (let y = 0; y < s; y++) {
        const v = y * n / s, row = Math.floor(v), fy = smooth(0, 1, v - row);
        const a = row * n, b = (row + 1) % n * n;
        for (let x = 0; x < s; x++) {
          const u = x * n / s, l = Math.floor(u), r = (l + 1) % n, fx = smooth(0, 1, u - l);
          const top = grid[a+l] * (1-fx) + grid[a+r] * fx;
          const bottom = grid[b+l] * (1-fx) + grid[b+r] * fx;
          tone[y*s+x] += top * (1-fy) + bottom * fy;
        }
      }
    }
    for (let i = 0; i < tone.length; i++) {
      const t = (tone[i] + 10 * rand() - 5) * (snow ? 0.56 : grass ? 0.66 : 0.62);
      data.data[4*i] = base[0] + t;
      data.data[4*i+1] = base[1] + t * (grass ? 0.85 : 1);
      data.data[4*i+2] = base[2] + t * (snow ? 0.45 : 0.6);
      data.data[4*i+3] = 255;
    }
    g.putImageData(data, 0, 0);
    const dot = (x, y, r, color) => {
      g.fillStyle = color;
      g.beginPath(); g.ellipse(x, y, r, r*0.68, 0, 0, Math.PI*2); g.fill();
    };
    for (let i = 0; i < (grass ? 1250 : snow ? 115 : 148); i++) {
      const x = rand()*s, y = rand()*s, length = 2 + rand()*5, angle = rand()*Math.PI*2;
      const stone = rand() < 0.48, shade = rand();
      for (let dx = -s; dx <= s; dx += s) for (let dy = -s; dy <= s; dy += s) {
        if (x+dx < -10 || x+dx > s+10 || y+dy < -10 || y+dy > s+10) continue;
        g.save(); g.translate(x+dx, y+dy);
        if (snow) {
          dot(0, 0, length*0.24, '#ffffffc0');
        } else if (grass) {
          g.rotate(angle);
          for (let k = -1; k <= 1; k++) {
            g.rotate(0.55);
            g.fillStyle = k === 0 ? '#3d662ca6' : shade < 0.6 ? '#b7d85b88' : '#47743299';
            g.beginPath(); g.moveTo(-1, 0); g.lineTo(k, -length); g.lineTo(1, 0); g.fill();
          }
        } else if (stone) {
          const r = length * 0.36;
          dot(0, r*0.4, r*1.1, '#57341e88');
          dot(0, 0, r, shade > 0.5 ? '#b59876' : '#927459');
          dot(-r*0.16, -r*0.3, r*0.68, '#ffdda577');
        } else {
          g.rotate(angle);
          g.fillStyle = '#64422566'; g.fillRect(0, 0.5, length, 1);
          g.fillStyle = shade > 0.5 ? '#f5cb6bbd' : '#e5b157aa';
          g.fillRect(0, 0, length, 0.85);
        }
        g.restore();
      }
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
      night: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform float night; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = h > 0.0 ? mix(mid, top, pow(h, 0.6)) : bottom;
        c = mix(bottom, c, smoothstep(-0.02, 0.12, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.9, 0.7) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25) * (1.0 - night * 0.9);
        float m = max(dot(normalize(vDir), -sunDir), 0.0);
        c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.9993, 0.9996, m) * 1.4 + pow(m, 40.0) * 0.12) * night;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  return mat;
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
  group.userData.mat = mat;
  scene.add(group);
  return group;
}

// трава: тысячи травинок одним вызовом, качаются на ветру (сдвиг в вершинном шейдере)
function addGrass(scene, count) {
  const geo = new THREE.ConeGeometry(0.05, 0.36, 3);
  geo.translate(0, 0.18, 0);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uTime = { value: 0 }, uWind = { value: 1 };
  mat.userData.uTime = uTime;
  mat.userData.uWind = uWind;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.uniforms.uWind = uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float wph = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
      transformed.x += (sin(uTime * 1.8 * uWind + wph) * 0.22 + (uWind - 1.0) * 0.12) * transformed.y * uWind;
      transformed.z += cos(uTime * 1.3 * uWind + wph) * transformed.y * 0.12 * uWind;`);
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
  for (const cr of crowns) cr.castShadow = true;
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
  const radii = [];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30;
    p.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
    q.setFromEuler(e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
    const k = 0.4 + Math.random() * 1.4;
    radii.push(k * 0.6);
    s.set(k * 1.3, k * 0.7, k);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  registerClearable(mesh, radii);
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
