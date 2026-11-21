// Короткие события: «Золотой час» (сено x2 на 2 минуты) и заезжий торговец с одной выгодной сделкой.
import * as THREE from '../vendor/three.module.min.js';
import { runtime } from './state.js';
import { STACK } from './config.js';
import { makeMerchant } from './merchant.js';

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
    this.makeOrder = null;           // () => {items: [[вид, сколько]], reward, ash, done}
    this.order = null;

    // повозка торговца с осликом (модель — merchant.js)
    this.model = makeMerchant();
    const g = this.model.group;
    g.position.set(STACK.radius + 4, 0, -8);
    g.rotation.y = 0.4;
    g.visible = false;
    scene.add(g);
    this.cart = g;
  }

  get merchantHere() { return this.merchantLeft > 0; }
  get goldenActive() { return this.goldenLeft > 0; }

  update(dt, time, goldenRate = 1, night = 0) {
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
      this.model.update(time, night);
      if (this.merchantLeft <= 0) { this.merchantLeft = 0; this.cart.visible = false; this.onToast && this.onToast('🛒 Торговец уехал', 'info'); }
    } else {
      this.merchantT -= dt;
      if (this.merchantT <= 0) {
        this.merchantLeft = 180;
        this.merchantT = rnd(420, 720);
        this.offers = this.makeOffers ? this.makeOffers() : [];
        this.order = this.makeOrder ? this.makeOrder() : null;
        // встать на свободное от построек место
        const spot = this.pickSpot && this.pickSpot();
        if (spot) { this.cart.position.set(spot.x, 0, spot.z); this.cart.rotation.y = spot.ry; }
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
    return ray.distanceSqToPoint(c) < 2.6 ? ray.origin.distanceTo(c) : null;
  }

  fmtLeft(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
}
