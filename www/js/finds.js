// Находки в стоге: монетки, яйца, подковы, ключи, перстни.
// Спрятаны в пучках как иглы; когда пучок разобран — выскакивают и лежат на сене.
// Подбираются сами, если подойти близко (удобно в коротких сессиях).
import * as THREE from '../vendor/three.module.min.js';
import { bakeStatic } from './bake.js';
import { FINDS } from './config.js';

const _v = new THREE.Vector3();

function pickKind() {
  let t = Math.random() * FINDS.reduce((a, f) => a + f.weight, 0);
  for (const f of FINDS) { t -= f.weight; if (t <= 0) return f; }
  return FINDS[0];
}

function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,250,210,1)'); grd.addColorStop(0.35, 'rgba(255,230,140,0.5)'); grd.addColorStop(1, 'rgba(255,230,140,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Finds {
  constructor(scene, stack) {
    this.stack = stack;
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    const gold = new THREE.MeshPhongMaterial({ color: 0xffc928, emissive: 0x5a3a00, shininess: 90, specular: 0xffffff });
    const iron = new THREE.MeshPhongMaterial({ color: 0x9aa2aa, emissive: 0x1a1a1a, shininess: 60, specular: 0xffffff });
    const brass = new THREE.MeshPhongMaterial({ color: 0xc9a040, emissive: 0x302000, shininess: 70, specular: 0xffffff });
    const shell = new THREE.MeshLambertMaterial({ color: 0xfff6e8, emissive: 0x302820 });
    const gem = new THREE.MeshPhongMaterial({ color: 0x40e0ff, emissive: 0x104050, shininess: 120, specular: 0xffffff });
    // модели (маленькие, но заметные благодаря свечению)
    const chest = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x98451e });
    const panel = (mat, x,y,z, w,h,d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
      m.position.set(x,y,z);
      chest.add(m);
    };
    panel(wood,0,0,0,0.54,0.34,0.36);
    panel(gold,0,0.06,0,0.56,0.034,0.38);
    for (const x of [-0.19,0.19]) panel(brass,x,0,0,0.055,0.37,0.4);
    panel(gold,0,0.03,0.21,0.1,0.13,0.05);
    panel(gem,0,0.04,0.24,0.05,0.065,0.02);
    bakeStatic(chest);
    this.models = {
      chest: () => chest.clone(),
      coin: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 16), gold); m.rotation.x = Math.PI / 2; return m; },
      egg: () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), shell); m.scale.set(1, 1.3, 1); return m; },
      horseshoe: () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 14, Math.PI * 1.3), iron); m.rotation.z = -Math.PI * 0.15; return m; },
      key: () => {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), brass); ring.position.y = 0.1;
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.18, 0.02), brass);
        const bit = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.02), brass); bit.position.set(0.025, -0.07, 0);
        g.add(ring, shaft, bit); return g;
      },
      ring: () => {
        const g = new THREE.Group();
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 8, 16), gold);
        const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), gem); stone.position.y = 0.08;
        g.add(band, stone); return g;
      },
    };
    this.glow = glowTex();
    this.onCollect = null; // (find) => {}
  }

  clear() { for (const f of this.list) this.group.remove(f.mesh); this.list.length = 0; }

  // спрятать count находок; pick — функция выбора скрытого пучка (берём у игл, чтобы не путаться)
  snapshot() {
    return this.list.map(f => ({ kind: f.kind.id, chunk: f.chunk,
      ground: f.state === 'hidden' ? null : f.from.toArray() }));
  }

  spawn(count, pick, saved = null) {
    if (saved) count = saved.length;
    const used = new Set();
    for (let i = 0; i < count; i++) {
      const rec = saved?.[i];
      const id = rec ? rec.chunk : pick(used);
      if (id < 0) break;
      used.add(id);
      const kind = rec ? FINDS.find(k => k.id === rec.kind) : i === 0 ? FINDS.find(k => k.id === 'chest') : pickKind();
      const mesh = new THREE.Group();
      mesh.add(this.models[kind.id]());
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(0.6);
      mesh.add(sp);
      mesh.visible = false;
      this.group.add(mesh);
      const from = new THREE.Vector3();
      if (rec?.ground) {
        from.fromArray(rec.ground);
        mesh.position.copy(from);
        mesh.visible = true;
      }
      this.list.push({ kind, chunk: id, state: rec?.ground ? 'ground' : 'hidden', mesh, pos: new THREE.Vector3(), from, t: 0, spin: Math.random() * 6 });
    }
  }

  hiddenCount() { return this.list.filter(f => f.state === 'hidden').length; }

  update(dt, time, playerPos, hand) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      if (f.state === 'hidden') {
        if (this.stack.alive[f.chunk]) continue;
        // пучок разобран — находка выпрыгивает
        this.stack.chunkPos(f.chunk, f.from);
        f.state = 'pop'; f.t = 0; f.mesh.visible = true;
        f.pos.copy(f.from);
      } else if (f.state === 'pop') {
        f.t += dt * 1.8;
        const k = Math.min(1, f.t);
        const gy = this.stack.heightAt(f.from.x, f.from.z) + 0.12;
        f.mesh.position.set(f.from.x, f.from.y + (gy - f.from.y) * k + Math.sin(k * Math.PI) * 0.9, f.from.z);
        f.mesh.rotation.y += dt * 10;
        if (k >= 1) f.state = 'ground';
      } else if (f.state === 'ground') {
        const gy = this.stack.heightAt(f.from.x, f.from.z) + 0.15;
        f.mesh.position.set(f.from.x, gy + Math.sin(time * 3 + f.spin) * 0.05, f.from.z);
        f.mesh.rotation.y += dt * 2;
        // подбирается сама, когда игрок рядом
        _v.set(playerPos.x, playerPos.y + 1, playerPos.z);
        if (_v.distanceTo(f.mesh.position) < 3.2) { f.state = 'fly'; f.t = 0; f.from.copy(f.mesh.position); }
      } else if (f.state === 'fly') {
        f.t += dt * 3;
        const k = Math.min(1, f.t);
        hand.getWorldPosition(_v);
        f.mesh.position.lerpVectors(f.from, _v, k * k);
        f.mesh.position.y += Math.sin(k * Math.PI) * 0.5;
        f.mesh.scale.setScalar(1 - k * 0.5);
        if (k >= 1) {
          this.group.remove(f.mesh);
          this.list.splice(i, 1);
          this.onCollect && this.onCollect(f);
        }
      }
    }
  }
}
