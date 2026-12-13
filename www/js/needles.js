// Иглы: спрятаны внутри пучков сена. Когда пучок разобран — игла выскакивает и лежит на сене.
import * as THREE from '../vendor/three.module.min.js';
import { RARITIES, STACK } from './config.js';

const _proj = new THREE.Vector3();

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(32, 2); g.lineTo(32, 62); g.moveTo(2, 32); g.lineTo(62, 32); g.stroke();
  return new THREE.CanvasTexture(c);
}

export function rollRarity(luck, level = 1) {
  const k = 1 + luck * 0.06 + (level - 1) * 0.04;
  let total = 0;
  const w = RARITIES.map((r, i) => { const x = r.weight * Math.pow(k, i); total += x; return x; });
  let t = Math.random() * total;
  for (let i = 0; i < w.length; i++) { t -= w[i]; if (t <= 0) return i; }
  return 0;
}

export function rollQuality(luck) {
  const a = Math.random(), b = Math.random();
  const base = Math.max(a, b * (0.5 + luck * 0.03));
  return Math.max(1, Math.min(100, Math.round(base * 100)));
}

export class Needles {
  constructor(scene, haystack) {
    this.stack = haystack;
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.xray = false;

    const body = new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6);
    const tip = new THREE.ConeGeometry(0.03, 0.18, 6); tip.translate(0, 0.39, 0);
    const eye = new THREE.TorusGeometry(0.05, 0.016, 4, 8); eye.translate(0, -0.33, 0);
    this.geos = [body, tip, eye];
    this.mats = RARITIES.map(r => new THREE.MeshPhongMaterial({ color: r.hex, emissive: r.hex, emissiveIntensity: 0.3, shininess: 90, specular: 0xffffff }));
    this.xrayMats = RARITIES.map(r => new THREE.MeshBasicMaterial({ color: r.hex, depthTest: false, transparent: true, opacity: 0.95 }));
    this.sparkTex = sparkleTexture();
    this.beaconGeo = new THREE.CylinderGeometry(0.12, 0.12, 14, 8, 1, true);
    this.beaconGeo.translate(0, 7, 0);
    this.beaconMats = RARITIES.map(r => new THREE.MeshBasicMaterial({
      color: r.hex, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.onExposed = null;
    this.onCollected = null;
    this.scannerOn = false;
    this.droneTarget = new THREE.Vector3();
  }

  makeMesh(r) {
    const g = new THREE.Group();
    for (const geo of this.geos) g.add(new THREE.Mesh(geo, this.mats[r]));
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.sparkTex, color: RARITIES[r].hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sp.scale.set(1.1, 1.1, 1.1);
    sp.visible = false;
    g.add(sp);
    g.userData.sprite = sp;
    return g;
  }

  clear() {
    for (const n of this.list) this.disposeNeedle(n);
    this.list.length = 0;
  }

  disposeNeedle(n) {
    this.group.remove(n.mesh);
    n.mesh.userData.sprite.material.dispose();
    if (n.beacon) this.group.remove(n.beacon);
  }

  add(r, q, chunk) {
    const n = {
      r, q, chunk, state: 'hidden',
      mesh: this.makeMesh(r),
      pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(),
      t: 0, spin: Math.random() * 6, beacon: null, droneT: 0,
    };
    n.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.group.add(n.mesh);
    this.list.push(n);
    if (chunk >= 0) this.stack.chunkPos(chunk, n.pos);
    n.mesh.position.copy(n.pos);
    this.applyVisibility(n);
    return n;
  }

  // разложить иглы по стогу (в основном внутри, а не на поверхности)
  // случайный пучок внутри стога (не на поверхности), в который ещё не спрятана игла
  pickHiddenChunk(used = new Set()) {
    const s = this.stack;
    for (const n of this.list) if (n.state === 'hidden') used.add(n.chunk);
    for (let tries = 0; tries < 20000; tries++) {
      const c = s.colList[(Math.random() * s.colList.length) | 0];
      if (c.cells.length < 2) continue;
      const id = c.cells[Math.floor(Math.random() * (c.cells.length - 1))];
      if (used.has(id) || (s.slot[id] >= 0 && Math.random() < 0.85)) continue; // избегаем видимых
      return id;
    }
    return -1;
  }

  // спрятать иглу в конкретный пучок
  hide(r, q, chunk) {
    if (chunk < 0 || !this.stack.alive[chunk]) return null;
    return this.add(r, q, chunk);
  }

  spawnForStack(count, luck, level) {
    const used = new Set();
    let n = 0;
    while (n < count) {
      const id = this.pickHiddenChunk(used);
      if (id < 0) break;
      used.add(id);
      this.add(rollRarity(luck, level), rollQuality(luck), id);
      n++;
    }
    return n;
  }

  applyVisibility(n) {
    const hidden = n.state === 'hidden';
    const useX = hidden && this.xray;
    n.mesh.visible = !hidden || this.xray;
    for (let i = 0; i < 3; i++) {
      n.mesh.children[i].material = useX ? this.xrayMats[n.r] : this.mats[n.r];
      n.mesh.children[i].renderOrder = useX ? 10 : 0;
    }
    n.mesh.userData.sprite.visible = !hidden || useX;
    n.mesh.userData.sprite.material.depthTest = !useX;
  }

  setXray(on) {
    if (this.xray === on) return;
    this.xray = on;
    for (const n of this.list) this.applyVisibility(n);
  }

  // Считаем глубину ДО разгрузки, чтобы новый слой не закопал иглы обратно.
  markDepths() {
    const s = this.stack;
    for (const n of this.list) {
      if (n.state !== 'hidden') continue;
      const c = s.colList[s.col[n.chunk]];
      n.depth = c.cells.length - 1 - c.cells.indexOf(n.chunk);
    }
  }

  pushOutward() {
    const s = this.stack;
    const used = new Set(this.list.filter(n => n.state === 'hidden').map(n => n.chunk));
    for (const n of this.list) {
      if (n.state !== 'hidden' || n.depth == null) continue;
      const depth = n.depth;
      delete n.depth;
      const c = s.colList[s.col[n.chunk]];
      const angle = c.d ? Math.atan2(c.cz, c.cx) : n.spin;
      const r = c.d + 1.5 + n.spin * 0.15;
      const ix = Math.round(Math.cos(angle) * r / STACK.cell);
      const iz = Math.round(Math.sin(angle) * r / STACK.cell);
      const dest = s.colAt(ix, iz);
      // У края оставляем иглу в её пучке. Внутри двигаем только в закрытые
      // пучки, чтобы разгрузка сама по себе не выбрасывала иглы наружу.
      if (dest && dest.firstVisible > 0) {
        let level = Math.min(dest.firstVisible - 1, Math.max(0, dest.cells.length - 1 - Math.max(1, depth - 3)));
        while (level >= 0 && used.has(dest.cells[level])) level--;
        if (level >= 0) {
          used.delete(n.chunk);
          n.chunk = dest.cells[level];
          used.add(n.chunk);
        }
      }
      s.chunkPos(n.chunk, n.pos);
      n.mesh.position.copy(n.pos);
    }
  }

  // игла выскакивает из сена
  expose(n) {
    if (n.state !== 'hidden') return;
    n.state = 'flying';
    n.chunk = -1;
    n.from.copy(n.pos);
    const a = Math.random() * Math.PI * 2;
    n.to.set(n.pos.x + Math.cos(a) * 0.4, 0, n.pos.z + Math.sin(a) * 0.4);
    n.t = 0;
    this.applyVisibility(n);
  }

  // игла подцеплена сеноедом: висит над машиной, пока игрок не заберёт
  catchBy(n, holder) {
    n.state = 'caught';
    n.chunk = -1;
    n.holder = holder;
    n.t = 0;
    this.applyVisibility(n);
  }

  pullInRadius(center, radius) {
    let c = 0;
    for (const n of this.list) if (n.state === 'hidden' && n.pos.distanceTo(center) <= radius) { this.expose(n); c++; }
    return c;
  }

  revealAll() { for (const n of this.list) if (n.state === 'hidden') this.expose(n); }
  hiddenCount() { let c = 0; for (const n of this.list) if (n.state === 'hidden') c++; return c; }

  nearestHidden(p) {
    let best = Infinity;
    for (const n of this.list) if (n.state === 'hidden') best = Math.min(best, n.pos.distanceTo(p));
    return best;
  }

  pickScreen(sx, sy, camera, w, h, radiusPx = 50, maxDistance = Infinity) {
    let best = null, bd = radiusPx * radiusPx;
    for (const n of this.list) {
      if (n.state !== 'ground' && n.state !== 'flying') continue;
      if (n.mesh.position.distanceToSquared(camera.position) > maxDistance * maxDistance) continue;
      _proj.copy(n.mesh.position).project(camera);
      if (_proj.z > 1) continue;
      const x = (_proj.x * 0.5 + 0.5) * w, y = (-_proj.y * 0.5 + 0.5) * h;
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  collect(n, targetObj) {
    if (n.state === 'collecting') return;
    n.state = 'collecting';
    n.from.copy(n.mesh.position);
    n.target = targetObj; // Object3D, за которым летит игла
    n.t = 0;
    if (n.beacon) { this.group.remove(n.beacon); n.beacon = null; }
  }

  update(dt, time, scannerLevel, droneObj) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i];
      if (n.state === 'hidden') {
        if (n.chunk >= 0 && this.stack.alive[n.chunk]) {
          this.stack.chunkPos(n.chunk, n.pos);
          n.mesh.position.copy(n.pos);
        } else this.expose(n);
      } else if (n.state === 'flying') {
        n.t += dt * 1.8;
        const k = Math.min(1, n.t);
        const ground = this.stack.heightAt(n.to.x, n.to.z) + 0.1;
        n.mesh.position.lerpVectors(n.from, n.to, k);
        n.mesh.position.y = n.from.y + (ground - n.from.y) * k + Math.sin(k * Math.PI) * 1.4;
        n.mesh.rotation.x += dt * 12; n.mesh.rotation.y += dt * 7;
        if (k >= 1) {
          n.state = 'ground';
          n.mesh.rotation.set(Math.PI / 2, 0, Math.random() * 6);
          this.onExposed && this.onExposed(n);
        }
      } else if (n.state === 'ground') {
        n.spin += dt;
        const ground = this.stack.heightAt(n.to.x, n.to.z) + 0.12;
        n.pos.set(n.to.x, ground, n.to.z);
        n.mesh.position.set(n.to.x, ground + Math.sin(time * 3 + n.spin) * 0.05, n.to.z);
        n.mesh.rotation.z += dt * 0.8;
        if (this.scannerOn && !n.beacon) {
          n.beacon = new THREE.Mesh(this.beaconGeo, this.beaconMats[n.r]);
          this.group.add(n.beacon);
        }
        if (n.beacon) {
          n.beacon.position.copy(n.pos);
          const s = 1 + Math.sin(time * 4) * 0.2;
          n.beacon.scale.set(s, 1, s);
        }
        if (scannerLevel > 0 && droneObj) {
          n.droneT += dt;
          if (n.droneT > 8 / scannerLevel) this.collect(n, droneObj);
        }
      } else if (n.state === 'caught') {
        n.holder.getWorldPosition(n.pos);
        n.to.set(n.pos.x, 0, n.pos.z);
        n.t += dt;
        n.mesh.position.set(n.pos.x, n.pos.y + 2.1 + Math.sin(n.t * 3) * 0.12, n.pos.z);
        n.mesh.rotation.set(0.3, n.t * 2.5, 0.2);
        if (this.scannerOn && n.beacon) { this.group.remove(n.beacon); n.beacon = null; }
      } else if (n.state === 'collecting') {
        n.t += dt * 2.2;
        const k = Math.min(1, n.t);
        n.target.getWorldPosition(_proj);
        n.mesh.position.lerpVectors(n.from, _proj, k * k);
        n.mesh.position.y += Math.sin(k * Math.PI) * 1.2;
        n.mesh.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.8);
        n.mesh.rotation.y += dt * 15;
        if (k >= 1) {
          this.disposeNeedle(n);
          this.list.splice(i, 1);
          this.onCollected && this.onCollected(n);
        }
      }
    }
  }

  setScanner(on) {
    this.scannerOn = on;
    if (!on) for (const n of this.list) if (n.beacon) { this.group.remove(n.beacon); n.beacon = null; }
  }

  snapshot() {
    return this.list.filter(n => n.state !== 'collecting').map(n => ({
      r: n.r, q: n.q, c: n.chunk, depth: n.depth, s: n.state === 'hidden' ? 'h' : 'g',
      x: +n.to.x.toFixed(2), z: +n.to.z.toFixed(2),
    }));
  }

  restore(arr) {
    this.clear();
    for (const d of arr || []) {
      if (d.s === 'h' && d.c >= 0 && this.stack.alive[d.c]) this.add(d.r, d.q, d.c).depth = d.depth;
      else {
        const n = this.add(d.r, d.q, -1);
        n.state = 'ground';
        n.to.set(d.x, 0, d.z);
        n.mesh.rotation.set(Math.PI / 2, 0, 0);
        this.applyVisibility(n);
      }
    }
  }
}
