// Иглы: спрятаны внутри пучков сена. Когда пучок убирают — игла выпадает на землю.
import * as THREE from '../vendor/three.module.min.js';
import { RARITIES, STACK } from './config.js';

const _v = new THREE.Vector3();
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

export function rollRarity(luck) {
  const k = 1 + luck * 0.06;
  let total = 0;
  const w = RARITIES.map((r, i) => { const x = r.weight * Math.pow(k, i); total += x; return x; });
  let t = Math.random() * total;
  for (let i = 0; i < w.length; i++) { t -= w[i]; if (t <= 0) return i; }
  return 0;
}

export function rollQuality(luck) {
  const a = Math.random(), b = Math.random();
  const base = Math.max(a, b * (0.5 + luck * 0.03)); // удача чуть смещает вверх
  return Math.max(1, Math.min(100, Math.round(base * 100)));
}

export class Needles {
  constructor(scene, haystack) {
    this.scene = scene;
    this.stack = haystack;
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.xray = false;

    // общая геометрия иглы: тело + остриё + ушко
    const body = new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6);
    const tip = new THREE.ConeGeometry(0.025, 0.16, 6); tip.translate(0, 0.355, 0);
    const eye = new THREE.TorusGeometry(0.045, 0.014, 4, 8); eye.translate(0, -0.3, 0);
    this.geos = [body, tip, eye];

    this.mats = RARITIES.map(r => new THREE.MeshPhongMaterial({
      color: r.hex, emissive: r.hex, emissiveIntensity: 0.25, shininess: 90, specular: 0xffffff,
    }));
    this.xrayMats = RARITIES.map(r => new THREE.MeshBasicMaterial({
      color: r.hex, depthTest: false, transparent: true, opacity: 0.95,
    }));
    this.sparkTex = sparkleTexture();
    this.beaconGeo = new THREE.CylinderGeometry(0.12, 0.12, 8, 8, 1, true);
    this.beaconGeo.translate(0, 4, 0);
    this.beaconMats = RARITIES.map(r => new THREE.MeshBasicMaterial({
      color: r.hex, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));

    this.onExposed = null;   // (needle) => {}
    this.onCollected = null; // (needle) => {}
    this.scannerOn = false;
  }

  makeMesh(r) {
    const g = new THREE.Group();
    for (const geo of this.geos) {
      const m = new THREE.Mesh(geo, this.mats[r]);
      m.renderOrder = 2;
      g.add(m);
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.sparkTex, color: RARITIES[r].hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sp.scale.set(0.9, 0.9, 0.9);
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
      t: 0, spin: Math.random() * 6, beacon: null, detected: false, droneT: 0,
    };
    n.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.group.add(n.mesh);
    this.list.push(n);
    if (chunk >= 0) this.stack.chunkPos(chunk, n.pos);
    n.mesh.position.copy(n.pos);
    this.applyVisibility(n);
    return n;
  }

  // Разложить иглы по стогу (предпочтительно глубже внутри)
  spawnForStack(count, luck) {
    const s = this.stack;
    const used = new Set();
    let tries = 0;
    while (used.size < count && tries < 5000) {
      tries++;
      const c = s.columns[(Math.random() * s.columns.length) | 0];
      if (!c.cells.length) continue;
      if (c.d > STACK.baseRadius * 0.85 && Math.random() < 0.7) continue;
      const l = Math.floor(Math.random() * Math.max(1, c.cells.length - 1));
      const id = c.cells[l];
      if (used.has(id)) continue;
      used.add(id);
      this.add(rollRarity(luck), rollQuality(luck), id);
    }
  }

  applyVisibility(n) {
    const hidden = n.state === 'hidden';
    const show = !hidden || this.xray;
    n.mesh.visible = show;
    const useX = hidden && this.xray;
    for (let i = 0; i < 3; i++) {
      n.mesh.children[i].material = useX ? this.xrayMats[n.r] : this.mats[n.r];
      n.mesh.children[i].renderOrder = useX ? 10 : 2;
    }
    n.mesh.userData.sprite.visible = !hidden || useX;
    n.mesh.userData.sprite.material.depthTest = !useX;
  }

  setXray(on) {
    if (this.xray === on) return;
    this.xray = on;
    for (const n of this.list) this.applyVisibility(n);
  }

  // выпасть из сена и отлететь на землю рядом со стогом
  expose(n) {
    if (n.state !== 'hidden') return;
    n.state = 'flying';
    n.chunk = -1;
    n.from.copy(n.pos);
    const a = Math.atan2(n.pos.z, n.pos.x) + (Math.random() - 0.5) * 0.6;
    const r = Math.max(Math.hypot(n.pos.x, n.pos.z) + 1.2, 1.5) + Math.random() * 1.2;
    let tx = Math.cos(a) * r, tz = Math.sin(a) * r;
    // не падать на конвейер
    if (tx > 4.6 && Math.abs(tz) < 1.2) tz = Math.sign(tz || 1) * 1.5;
    n.to.set(tx, 0.06, tz);
    n.t = 0;
    this.applyVisibility(n);
  }

  // Магнит: вытянуть спрятанные иглы в радиусе
  pullInRadius(center, radius) {
    let c = 0;
    for (const n of this.list) {
      if (n.state === 'hidden' && n.pos.distanceTo(center) <= radius) { this.expose(n); c++; }
    }
    return c;
  }

  revealAll() { for (const n of this.list) if (n.state === 'hidden') this.expose(n); }

  hiddenCount() { return this.list.filter(n => n.state === 'hidden').length; }
  activeCount() { return this.list.filter(n => n.state !== 'collecting').length; }

  // ближайшая спрятанная игла к точке (для металлоискателя)
  nearestHidden(p) {
    let best = Infinity;
    for (const n of this.list) if (n.state === 'hidden') best = Math.min(best, n.pos.distanceTo(p));
    return best;
  }

  // поиск иглы на экране возле точки нажатия (щедрый радиус для пальца)
  pickScreen(sx, sy, camera, w, h, radiusPx = 48) {
    let best = null, bd = radiusPx * radiusPx;
    for (const n of this.list) {
      if (n.state !== 'ground' && n.state !== 'flying') continue;
      _proj.copy(n.mesh.position).project(camera);
      if (_proj.z > 1) continue;
      const x = (_proj.x * 0.5 + 0.5) * w, y = (-_proj.y * 0.5 + 0.5) * h;
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  collect(n, target) {
    if (n.state === 'collecting') return;
    n.state = 'collecting';
    n.from.copy(n.mesh.position);
    n.to.copy(target);
    n.t = 0;
    if (n.beacon) { this.group.remove(n.beacon); n.beacon = null; }
  }

  update(dt, time, camera, scannerLevel) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i];
      if (n.state === 'hidden') {
        if (n.chunk >= 0 && this.stack.alive[n.chunk]) {
          this.stack.chunkPos(n.chunk, n.pos);
          n.mesh.position.copy(n.pos);
        } else {
          this.expose(n);
        }
      } else if (n.state === 'flying') {
        n.t += dt * 1.4;
        const k = Math.min(1, n.t);
        n.mesh.position.lerpVectors(n.from, n.to, k);
        n.mesh.position.y += Math.sin(k * Math.PI) * 1.6;
        n.mesh.rotation.x += dt * 12; n.mesh.rotation.y += dt * 7;
        if (k >= 1) {
          n.state = 'ground';
          n.pos.copy(n.to);
          n.mesh.rotation.set(Math.PI / 2, 0, Math.random() * 6);
          this.onExposed && this.onExposed(n);
        }
      } else if (n.state === 'ground') {
        n.spin += dt;
        n.mesh.position.y = 0.12 + Math.sin(time * 3 + n.spin) * 0.04;
        n.mesh.rotation.z += dt * 0.8;
        if (this.scannerOn && !n.beacon) {
          n.beacon = new THREE.Mesh(this.beaconGeo, this.beaconMats[n.r]);
          n.beacon.position.copy(n.to);
          this.group.add(n.beacon);
        }
        if (n.beacon) n.beacon.scale.set(1 + Math.sin(time * 4) * 0.2, 1, 1 + Math.sin(time * 4) * 0.2);
        // дрон-сборщик сканера
        if (scannerLevel > 0) {
          n.droneT += dt;
          if (n.droneT > 6 / scannerLevel) this.collect(n, _v.set(-6, 3, -5));
        }
      } else if (n.state === 'collecting') {
        n.t += dt * 2.2;
        const k = Math.min(1, n.t);
        n.mesh.position.lerpVectors(n.from, n.to, k * k);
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
      r: n.r, q: n.q, c: n.chunk,
      s: n.state === 'hidden' ? 'h' : 'g',
      x: +n.to.x.toFixed(2), z: +n.to.z.toFixed(2),
    }));
  }

  restore(arr) {
    this.clear();
    for (const d of arr || []) {
      if (d.s === 'h' && d.c >= 0 && this.stack.alive[d.c]) {
        this.add(d.r, d.q, d.c);
      } else {
        const n = this.add(d.r, d.q, -1);
        n.state = 'ground';
        n.to.set(d.x, 0.06, d.z);
        n.pos.copy(n.to);
        n.mesh.position.copy(n.to);
        n.mesh.rotation.set(Math.PI / 2, 0, 0);
        this.applyVisibility(n);
      }
    }
  }
}
