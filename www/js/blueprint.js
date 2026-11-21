// «Чертёж» постройки при стройке (вместо зелёного куба):
//  • голограмма настоящей модели — полупрозрачная, со светящимися краями (френель), контурами рёбер и бегущей линией скана;
//    рисуется в два прохода: сначала только глубина (чтобы видно было лишь переднюю поверхность — чисто, без каши
//    из внутренних граней), потом цвет;
//  • сетка клеток на земле: каждая клетка — рамка с мелкой разметкой «как на чертеже»; занятые — красные;
//  • уголки по краям участка «дышат», у конвейера — бегущие стрелки направления.
// Цвет: синий чертёжный — можно строить, красный — нельзя (и подсветка постройки под прицелом при сносе).
import * as THREE from '../vendor/three.module.min.js';

export const BP_OK = new THREE.Color(0x3fa4ff), BP_BAD = new THREE.Color(0xff3b2a);
const BP_BAD_DIM = new THREE.Color(0xff9a8a);
const MAX_TILES = 64;

function holoMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: BP_OK.clone() }, uTime: { value: 0 }, uBase: { value: 0 }, uA: { value: 0.2 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 wp = modelMatrix * p;
        vY = wp.y;
        vec4 mv = viewMatrix * wp;
        vV = -mv.xyz;
        vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime; uniform float uBase; uniform float uA;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float h = vY - uBase;
        float scan = smoothstep(0.9, 1.0, fract(h * 6.0 - uTime * 0.9)) * 0.5;          // тонкие строки
        float sweep = smoothstep(0.07, 0.0, abs(h - mod(uTime * 0.9, 3.2) + 0.3));     // светлая полоса снизу вверх
        float a = uA + f * 0.6 + scan * 0.14 + sweep * 0.3;
        vec3 c = mix(uColor, vec3(1.0), clamp(f * 0.45 + scan * 0.3 + sweep * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(c, clamp(a, 0.0, 0.88));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
}
function depthMaterial() {
  return new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
}
function tileMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vCol;
      void main() {
        vUv = uv; vCol = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #endif
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv; varying vec3 vCol;
      void main() {
        vec2 d = min(vUv, 1.0 - vUv);
        float e = min(d.x, d.y);
        float frame = 1.0 - smoothstep(0.018, 0.045, e);                       // рамка клетки
        vec2 q = abs(fract(vUv * 4.0 + 0.5) - 0.5);
        float sub = 1.0 - smoothstep(0.012, 0.035, min(q.x, q.y));              // мелкая разметка 4×4
        float glow = 1.0 - smoothstep(0.0, 0.5, e);                             // к краям ярче
        float pulse = 0.82 + 0.18 * sin(uTime * 3.5);
        float a = (0.08 + glow * 0.16) * pulse + sub * 0.1 + frame * 0.8;
        gl_FragColor = vec4(mix(vCol, vec3(1.0), frame * 0.3), a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
  });
}
function chevronGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.09, 0.13); s.lineTo(0.06, 0); s.lineTo(-0.09, -0.13); s.lineTo(-0.03, -0.13); s.lineTo(0.12, 0); s.lineTo(-0.03, 0.13); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

export class Blueprint {
  // buildModel(type) → Object3D-исходник (центр — центр участка, без поворота) или null
  constructor(scene, buildModel) {
    this.scene = scene;
    this.buildModel = buildModel;
    this.cache = {};
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this.holo = holoMaterial();
    this.depth = depthMaterial();
    this.edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
    // модель (поворачивается вместе с постройкой)
    this.model = new THREE.Group();
    this.root.add(this.model);
    // сетка клеток — в мировых координатах (не вращается)
    this.tiles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), tileMaterial(), MAX_TILES);
    this.tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tiles.setColorAt(0, BP_OK);
    this.tiles.frustumCulled = false; this.tiles.renderOrder = 5; this.tiles.count = 0;
    scene.add(this.tiles);
    // уголки участка
    this.cornerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    this.corners = [];
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Group();
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.05), this.cornerMat); a.position.set(0.17, 0, 0);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.34), this.cornerMat); b.position.set(0, 0, 0.17);
      c.add(a, b); c.renderOrder = 6;
      scene.add(c); this.corners.push(c);
    }
    // стрелки направления (для конвейера)
    this.arrows = new THREE.Group();
    this.arrowMats = [];
    const cg = chevronGeometry();
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const ch = new THREE.Mesh(cg, m); ch.renderOrder = 23;
      this.arrows.add(ch); this.arrowMats.push(m);
    }
    this.root.add(this.arrows);
    // грядки участком — отдельный инстанс-меш голограммы (до 64 штук)
    this.bedHolo = null; this.bedDepth = null;
    this.key = '';
    this.visible = false;
  }

  // голограмма для типа: исходную модель «перекрашиваем» — каждый меш дважды (глубина + цвет) и контуры рёбер
  holoFor(type) {
    if (this.cache[type] !== undefined) return this.cache[type];
    const src = this.buildModel(type);
    if (!src) return (this.cache[type] = null);
    const g = new THREE.Group();
    src.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    let minY = Infinity;
    src.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.visible) return;
      for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const d = new THREE.Mesh(o.geometry, this.depth); d.matrixAutoUpdate = false; d.matrix.copy(m); d.renderOrder = 20;
      const h = new THREE.Mesh(o.geometry, this.holo); h.matrixAutoUpdate = false; h.matrix.copy(m); h.renderOrder = 21;
      g.add(d, h);
      const pos = o.geometry.attributes.position;
      const tris = (o.geometry.index ? o.geometry.index.count : pos.count) / 3;
      if (tris < 4000) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 32), this.edgeMat);
        e.matrixAutoUpdate = false; e.matrix.copy(m); e.renderOrder = 22;
        g.add(e);
      }
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(m);
      minY = Math.min(minY, bb.min.y);
    });
    g.userData.baseY = isFinite(minY) ? minY : 0;
    return (this.cache[type] = g);
  }

  hide() {
    if (!this.visible) return;
    this.visible = false; this.key = '';
    this.root.visible = false; this.tiles.count = 0;
    for (const c of this.corners) c.visible = false;
  }

  // type, клетка (x, z), направление, можно ли строить; w×d — участок грядок; cellOk(x, z) — свободна ли клетка;
  // mode: 'build' | 'demolish'
  set(type, x, z, dir, valid, size, w, d, cellOk, mode = 'build', rotate = false) {
    const key = `${type}|${x}|${z}|${dir}|${valid}|${w}|${d}|${mode}`;
    this.visible = true;
    if (key === this.key) return;
    this.key = key;
    const area = w > 0 && d > 0;
    const W = area ? w : size, D = area ? d : size;
    const color = valid ? BP_OK : BP_BAD;
    this.holo.uniforms.uColor.value.copy(color);
    this.holo.uniforms.uA.value = mode === 'demolish' ? 0.38 : valid ? 0.22 : 0.3;
    this.edgeMat.color.copy(valid ? new THREE.Color(0xe8f7ff) : new THREE.Color(0xffd6d0));
    // модель
    this.root.visible = true;
    this.model.clear();
    const cx = x + (W - 1) / 2, cz = z + (D - 1) / 2;
    if (area) {
      this.root.position.set(0, 0, 0); this.root.rotation.y = 0; this.root.scale.setScalar(1);
      this.ensureBedHolo();
      let n = 0;
      const m = new THREE.Matrix4();
      for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
        if (!cellOk(x + i, z + j)) continue;
        m.makeTranslation(x + i, 0, z + j);
        this.bedDepth.setMatrixAt(n, m); this.bedHoloMesh.setMatrixAt(n, m); n++;
      }
      this.bedDepth.count = this.bedHoloMesh.count = n;
      this.bedDepth.instanceMatrix.needsUpdate = this.bedHoloMesh.instanceMatrix.needsUpdate = true;
      this.model.add(this.bedDepth, this.bedHoloMesh);
      this.holo.uniforms.uBase.value = 0;
    } else {
      this.root.position.set(cx, 0, cz);
      this.root.rotation.y = -dir * Math.PI / 2;
      // при сносе голограмма чуть больше здания — иначе она совпадает с ним и прячется за его стенами
      this.root.scale.setScalar(mode === 'demolish' ? 1.035 : 1);
      const h = this.holoFor(type);
      if (h) { this.model.add(h); this.holo.uniforms.uBase.value = h.userData.baseY; }
    }
    // стрелки
    this.arrows.visible = !!rotate && !area;
    // клетки
    let n = 0;
    const m = new THREE.Matrix4();
    for (let i = 0; i < W && n < MAX_TILES; i++) for (let j = 0; j < D && n < MAX_TILES; j++) {
      const tx = x + i, tz = z + j;
      m.makeTranslation(tx, 0.05, tz);
      this.tiles.setMatrixAt(n, m);
      const free = cellOk(tx, tz);
      this.tiles.setColorAt(n, mode === 'demolish' ? BP_BAD : area ? (free ? BP_OK : BP_BAD) : valid ? BP_OK : (free ? BP_BAD_DIM : BP_BAD));
      n++;
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
    // уголки по внешним углам участка
    const x0 = x - 0.5, x1 = x + W - 0.5, z0 = z - 0.5, z1 = z + D - 0.5;
    const pts = [[x0, z0, 0], [x1, z0, -Math.PI / 2], [x1, z1, Math.PI], [x0, z1, Math.PI / 2]];
    this.corners.forEach((c, i) => { c.visible = true; c.position.set(pts[i][0], 0.07, pts[i][1]); c.rotation.y = pts[i][2]; c.userData.base = [pts[i][0], pts[i][1]]; c.userData.cx = (x0 + x1) / 2; c.userData.cz = (z0 + z1) / 2; });
    this.cornerMat.color.copy(valid && mode !== 'demolish' ? new THREE.Color(0xeaf8ff) : new THREE.Color(0xffd0c8));
  }

  ensureBedHolo() {
    if (this.bedHoloMesh) return;
    const src = this.buildModel('bed');
    const geos = [];
    src.updateMatrixWorld(true);
    src.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); geos.push(g); } });
    // склеиваем все части грядки в одну геометрию (позиции + нормали)
    let n = 0; for (const g of geos) n += (g.index ? g.index.count : g.attributes.position.count);
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    let o = 0;
    for (let g of geos) {
      if (g.index) g = g.toNonIndexed();
      if (!g.attributes.normal) g.computeVertexNormals();
      P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    this.bedDepth = new THREE.InstancedMesh(geo, this.depth, MAX_TILES);
    this.bedHoloMesh = new THREE.InstancedMesh(geo, this.holo, MAX_TILES);
    for (const m of [this.bedDepth, this.bedHoloMesh]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; }
    this.bedDepth.renderOrder = 20; this.bedHoloMesh.renderOrder = 21;
  }

  update(time) {
    if (!this.visible) return;
    this.holo.uniforms.uTime.value = time;
    this.tiles.material.uniforms.uTime.value = time;
    // уголки «дышат» наружу
    const k = 0.06 + Math.sin(time * 4) * 0.05;
    for (const c of this.corners) {
      if (!c.visible) continue;
      const [bx, bz] = c.userData.base, dx = Math.sign(bx - c.userData.cx), dz = Math.sign(bz - c.userData.cz);
      c.position.x = bx + dx * k; c.position.z = bz + dz * k;
    }
    // стрелки бегут вперёд по ленте
    if (this.arrows.visible) {
      this.arrows.children.forEach((ch, i) => {
        const t = (time * 0.7 + i / 3) % 1;
        ch.position.set(-0.42 + t * 0.84, 0.62, 0);
        this.arrowMats[i].opacity = Math.sin(t * Math.PI) * 0.95;
      });
    }
  }
}
