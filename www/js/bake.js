// Склейка неподвижных деталей модели: все обычные меши внутри root с одинаковым материалом
// сливаются в одну геометрию (один вызов отрисовки вместо десятков). Внешний вид не меняется.
// dyn — объекты, которые двигаются/прячутся/меняются по отдельности: их не трогаем,
// но внутри каждого из них тоже склеиваем неподвижное (рекурсивно).
import * as THREE from '../vendor/three.module.min.js';

const _inv = new THREE.Matrix4(), _rel = new THREE.Matrix4(), _nm = new THREE.Matrix3();
const _v = new THREE.Vector3();

function mergeable(o) {
  return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && !Array.isArray(o.material) &&
    o.geometry && o.geometry.attributes.position && !o.userData.keep && o.children.length === 0 && !o.morphTargetInfluences;
}

export function bakeStatic(root, dyn = []) {
  const D = dyn instanceof Set ? dyn : new Set(dyn.filter(Boolean));
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const byMat = new Map();
  const sub = [];
  const visit = o => {
    for (const ch of o.children) {
      if (D.has(ch)) { sub.push(ch); continue; }
      if (!ch.visible) continue;
      if (mergeable(ch)) {
        const key = ch.material.uuid + '|' + ch.renderOrder;
        if (!byMat.has(key)) byMat.set(key, []);
        byMat.get(key).push(ch);
      } else visit(ch);
    }
  };
  visit(root);
  for (const list of byMat.values()) {
    if (list.length < 2) continue;
    const mat = list[0].material;
    const wantUv = list.some(m => m.geometry.attributes.uv);
    const wantColor = list.some(m => m.geometry.attributes.color);
    let nv = 0, ni = 0;
    for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3);
    const uv = wantUv ? new Float32Array(nv * 2) : null, col = wantColor ? new Float32Array(nv * 3).fill(1) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const m of list) {
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
      _rel.multiplyMatrices(_inv, m.matrixWorld);
      _nm.getNormalMatrix(_rel);
      const flip = _rel.determinant() < 0;
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(_rel); _v.toArray(pos, (vo + i) * 3);
        if (N) { _v.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); _v.toArray(nrm, (vo + i) * 3); }
        if (uv && U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
        if (col && C) { col[(vo + i) * 3] = C.getX(i); col[(vo + i) * 3 + 1] = C.getY(i); col[(vo + i) * 3 + 2] = C.getZ(i); }
      }
      const cnt = g.index ? g.index.count : P.count;
      for (let t = 0; t < cnt; t += 3) {
        const a = g.index ? g.index.getX(t) : t, b = g.index ? g.index.getX(t + 1) : t + 1, c = g.index ? g.index.getX(t + 2) : t + 2;
        idx[io++] = vo + a;
        idx[io++] = vo + (flip ? c : b);
        idx[io++] = vo + (flip ? b : c);
      }
      vo += P.count;
      m.parent.remove(m);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const merged = new THREE.Mesh(geo, mat);
    merged.renderOrder = list[0].renderOrder;
    merged.name = 'baked';
    merged.userData.own = true;
    root.add(merged);
  }
  for (const s of sub) bakeStatic(s, D);
  return root;
}

// все Object3D, на которые ссылаются поля объекта (в т.ч. в массивах) — их код меняет по отдельности
export function refsOf(obj, skip) {
  const out = [];
  for (const v of Object.values(obj)) {
    if (v && v.isObject3D && v !== skip) out.push(v);
    else if (Array.isArray(v)) { for (const x of v) if (x && x.isObject3D) out.push(x); }
    else if (v && typeof v === 'object' && !v.isMaterial && !v.isTexture && Object.getPrototypeOf(v) === Object.prototype) {
      // объект с массивами (например, запасы сырья по видам: { wheat: [...], egg: [...] })
      for (const arr of Object.values(v)) if (Array.isArray(arr)) for (const x of arr) if (x && x.isObject3D) out.push(x);
    }
  }
  return out;
}
