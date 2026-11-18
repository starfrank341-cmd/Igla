// Короткие события: «Золотой час» (сено x2 на 2 минуты) и заезжий торговец с одной выгодной сделкой.
import * as THREE from '../vendor/three.module.min.js';
import { runtime } from './state.js';
import { STACK } from './config.js';
import { textTexture } from './world.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Events {
  constructor(scene) {
    this.goldenT = rnd(240, 420);   // до следующего золотого часа (сек игрового времени)
    this.goldenLeft = 0;
    this.merchantT = rnd(200, 360);
    this.merchantLeft = 0;
    this.offers = null;
    this.bought = false;
    this.onToast = null;
    this.makeOffers = null;          // () => [{title, desc, price, apply}]

    // повозка торговца
    const g = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a30 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x3a2a1a });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.1), wood); cart.position.y = 0.75;
    const wheelG = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14); wheelG.rotateX(Math.PI / 2);
    for (const z of [0.6, -0.6]) { const w = new THREE.Mesh(wheelG, dark); w.position.set(0, 0.42, z); g.add(w); }
    // полосатый навес
    const c = document.createElement('canvas'); c.width = 64; c.height = 16;
    const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f4efe4' : '#d8433a'; x.fillRect(i * 8, 0, 8, 16); }
    const stripes = new THREE.CanvasTexture(c); stripes.colorSpace = THREE.SRGBColorSpace;
    const awning = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.9, 16, 1, true, 0, Math.PI), new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide }));
    awning.rotation.z = Math.PI / 2; awning.rotation.y = Math.PI / 2; awning.position.y = 1.35;
    awning.rotation.set(0, 0, Math.PI / 2);
    for (const [px, pz] of [[0.85, 0.5], [0.85, -0.5], [-0.85, 0.5], [-0.85, -0.5]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 5), wood); p.position.set(px, 1.35, pz); g.add(p); }
    // товары в повозке
    const goods = [0xe8c45a, 0x6aa84f, 0xc0392b, 0x9b59b6];
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), new THREE.MeshLambertMaterial({ color: goods[i % 4] })); b.position.set(-0.6 + (i % 3) * 0.6, 1.1, i < 3 ? 0.2 : -0.2); b.rotation.y = i; g.add(b); }
    // торговец
    const man = new THREE.Group();
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.9, 10), new THREE.MeshLambertMaterial({ color: 0x5b3a8a })); coat.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf1c19a })); head.position.y = 1.05;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.25, 10), new THREE.MeshLambertMaterial({ color: 0x2a1a3a })); hat.position.y = 1.28;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12), hat.material); brim.position.y = 1.17;
    man.add(coat, head, hat, brim);
    man.position.set(-1.3, 0, 0.2);
    this.man = man;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture('ТОРГОВЕЦ', 256, 64, '#5b3a8a', '#ffe9a8') }));
    sign.scale.set(1.6, 0.4, 1); sign.position.y = 2.6;
    g.add(cart, awning, man, sign);
    g.position.set(STACK.radius + 4, 0, -8);
    g.rotation.y = 0.4;
    g.visible = false;
    scene.add(g);
    this.cart = g;
  }

  get merchantHere() { return this.merchantLeft > 0; }
  get goldenActive() { return this.goldenLeft > 0; }

  update(dt, time, goldenRate = 1) {
    // золотой час
    if (this.goldenLeft > 0) {
      this.goldenLeft -= dt;
      if (this.goldenLeft <= 0) { this.goldenLeft = 0; this.onToast && this.onToast('✨ «Золотой час» закончился', 'info'); }
    } else {
      this.goldenT -= dt * goldenRate;
      if (this.goldenT <= 0) {
        this.goldenLeft = 120;
        this.goldenT = rnd(360, 600);
        this.onToast && this.onToast('✨ <b>«Золотой час»!</b> Сено продаётся вдвое дороже 2 минуты', 'good');
      }
    }
    runtime.golden = this.goldenLeft > 0;

    // торговец
    if (this.merchantLeft > 0) {
      this.merchantLeft -= dt;
      this.man.position.y = Math.abs(Math.sin(time * 2)) * 0.04;
      this.man.rotation.y = Math.sin(time * 0.7) * 0.6;
      if (this.merchantLeft <= 0) { this.merchantLeft = 0; this.cart.visible = false; this.onToast && this.onToast('🛒 Торговец уехал', 'info'); }
    } else {
      this.merchantT -= dt;
      if (this.merchantT <= 0) {
        this.merchantLeft = 180;
        this.merchantT = rnd(420, 720);
        this.offers = this.makeOffers ? this.makeOffers() : [];
        this.bought = false;
        this.cart.visible = true;
        this.onToast && this.onToast('🛒 <b>Приехал торговец!</b> У него есть выгодные предложения — подойди к повозке', 'good');
      }
    }
  }

  // попадание луча в повозку
  hit(ray) {
    if (!this.merchantHere) return null;
    const p = this.cart.position;
    const c = new THREE.Vector3(p.x, 1, p.z);
    return ray.distanceSqToPoint(c) < 1.6 ? ray.origin.distanceTo(c) : null;
  }

  fmtLeft(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
}
