import * as THREE from '../vendor/three.module.min.js';

// Экранные метки не меняют видимость моделей и не участвуют в подборе.
export class AdminMarkers {
  constructor() {
    this.pool = [];
    this.layer = document.createElement('div');
    this.layer.className = 'admin-markers';
    document.body.insertBefore(this.layer, document.getElementById('hud'));
    this.point = new THREE.Vector3();
    this.gold = [];
    this.cells = Array.from({length: 12}, () => ({}));
  }

  mark(icon, type, x, y) {
    let el = this.pool[this.count];
    if (!el) {
      el = document.createElement('span');
      this.layer.appendChild(el);
      this.pool.push(el);
    }
    this.count++;
    if (el.textContent !== icon) {
      el.className = 'admin-marker ' + type;
      el.textContent = icon;
    }
    if (el.hidden) el.hidden = false;
    el.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-50%)`;
  }

  update(camera, stack, finds, admin) {
    const { showChests, showFinds, showGold } = admin;
    if (!showChests && !showFinds && !showGold && !this.count) return;
    this.count = 0;
    const p = this.point, w = innerWidth, h = innerHeight;
    if (showGold) {
      // Для каждого участка экрана выбираем ближайший золотой пучок.
      if (this.seed !== stack.seed) {
        this.seed = stack.seed;
        this.gold.length = 0;
        for (let i = 0; i < stack.total; i++) if (stack.gold[i]) this.gold.push(i);
      }
      for (const cell of this.cells) cell.d = Infinity;
      for (const id of this.gold) {
        if (!stack.alive[id]) continue;
        stack.chunkPos(id, p);
        const d = p.distanceToSquared(camera.position);
        p.project(camera);
        if (Math.abs(p.z) > 1 || Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1) continue;
        const cell = this.cells[Math.floor((1 + p.x) * 2) + 4 * Math.floor((1 - p.y) * 1.5)];
        if (d >= cell.d) continue;
        cell.d = d;
        cell.x = (1 + p.x) * w / 2;
        cell.y = (1 - p.y) * h / 2;
      }
      for (const c of this.cells) if (c.d < Infinity) this.mark('×10', 'gold', c.x, c.y);
    }
    if (showChests || showFinds) for (const f of finds.list) {
      if (f.state === 'fly' || !(f.kind.id === 'chest' ? showChests : showFinds)) continue;
      if (f.state === 'hidden') stack.chunkPos(f.chunk, p);
      else p.copy(f.mesh.position);
      p.project(camera);
      if (Math.abs(p.z) <= 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1)
        this.mark(f.kind.icon, f.kind.id, (1 + p.x) * w / 2, (1 - p.y) * h / 2);
    }
    for (let i = this.count; i < this.pool.length; i++) this.pool[i].hidden = true;
  }
}
