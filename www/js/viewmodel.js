// Руки и инструмент в кадре (вид от первого лица).
// Рисуются отдельной сценой поверх основной (после очистки глубины), поэтому не "проваливаются" в сено.
import * as THREE from '../vendor/three.module.min.js';
import { hayClumpGeometry, hayClumpMaterial } from './haystack.js';

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
    this.ax = 0.27; this.lx = -0.3; this.ay = -0.24;
    this.hemi = new THREE.HemisphereLight(0xeef6ff, 0x4a5a30, 1.6);
    this.scene.add(this.hemi);
    const d = new THREE.DirectionalLight(0xfff0d0, 2.2);
    this.dir = d;
    d.position.set(1, 2, 1.5);
    this.scene.add(d);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    const skin = M(0xf1c19a), sleeve = M(0xd94b3a);
    // правая рука
    this.arm = new THREE.Group();
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), sleeve); fore.position.z = 0.13;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, 0.09), skin); hand.position.z = -0.08;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.06), skin); thumb.position.set(-0.05, 0.02, -0.07);
    this.arm.add(fore, hand, thumb);
    this.arm.position.set(0.27, -0.24, -0.6);
    this.arm.rotation.set(0.15, 0.25, 0);
    this.root.add(this.arm);
    this.grip = new THREE.Group();
    this.grip.position.z = -0.09;
    this.arm.add(this.grip);

    // левая рука с корзиной
    this.left = new THREE.Group();
    const lfore = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), sleeve); lfore.position.z = 0.13;
    this.left.add(lfore);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.085, 10, 1, true), M(0x8a5a2b, { side: THREE.DoubleSide }));
    basket.position.set(0, 0.0, -0.1);
    this.hay = new THREE.Mesh(hayClumpGeometry(0.07, 34), hayClumpMaterial());
    this.hay.position.set(0, 0.04, -0.1);
    this.left.add(basket, this.hay);
    this.left.position.set(-0.3, -0.27, -0.62);
    this.left.rotation.set(0.25, -0.2, 0);
    this.root.add(this.left);

    this.tools = {};
    this.tool = null;
    this.swing = 0;
    this.bobT = 0;
  }

  makeTool(id) {
    const g = new THREE.Group();
    const wood = M(0x9a6a3a), steel = M(0xb8c0c8);
    if (id === 'shovel') { // вилы
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), wood); h.rotation.x = Math.PI / 2; h.position.z = -0.15;
      g.add(h);
      for (let i = -1; i <= 1; i++) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.2, 4), steel);
        p.rotation.x = Math.PI / 2; p.position.set(i * 0.04, 0, -0.58); g.add(p);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.012, 0.012), steel); bar.position.z = -0.49; g.add(bar);
      g.rotation.x = 0.35;
    } else if (id === 'detector') {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6, 6), M(0x333333)); h.rotation.x = Math.PI / 2 - 0.5; h.position.set(0, -0.1, -0.25);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 16), M(0x2a6ad0)); disc.position.set(0, -0.26, -0.5);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.07), M(0x222222)); box.position.set(0, 0.02, -0.03);
      this.led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: 0x00ff55 })); this.led.position.set(0, 0.045, -0.03);
      g.add(h, disc, box, this.led);
    } else if (id === 'magnet') {
      const mat = M(0xd02a2a), tip = M(0xdddddd);
      const a = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 12, Math.PI), mat); a.rotation.set(0, 0, Math.PI); a.position.z = -0.08;
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.08), tip); l1.position.set(-0.06, 0, -0.08);
      const l2 = l1.clone(); l2.position.x = 0.06;
      const grp = new THREE.Group(); grp.add(a, l1, l2); grp.rotation.x = -Math.PI / 2; grp.position.z = -0.02;
      g.add(grp);
    } else if (id === 'lighter') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.03), M(0xcc2222)); body.position.set(0, 0.05, -0.02);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.03), M(0xcccccc)); top.position.set(0, 0.105, -0.02);
      this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.06, 6), new THREE.MeshBasicMaterial({ color: 0xffaa22 })); this.flame.position.set(0, 0.145, -0.02);
      g.add(body, top, this.flame);
    }
    return g;
  }

  setTool(id) {
    if (this.tool === id) return;
    this.tool = id;
    this.grip.clear();
    if (id === 'hand') return;
    if (!this.tools[id]) this.tools[id] = this.makeTool(id);
    this.grip.add(this.tools[id]);
  }

  grab() { this.swing = 1; }

  // руки освещены так же, как мир: ночью темнее и с голубым оттенком
  setDaylight(k) {
    this.hemi.intensity = 0.45 + 1.15 * k;
    this.dir.intensity = 0.35 + 1.85 * k;
    this.hemi.color.setRGB(0.55 + 0.38 * k, 0.62 + 0.34 * k, 0.85 + 0.15 * k);
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 90 : 70; // на узком экране руки меньше
    this.camera.updateProjectionMatrix();
    this.ay = aspect < 1 ? -0.4 : -0.26;
    this.left.position.y = aspect < 1 ? -0.42 : -0.29;
    // в портретной ориентации экран узкий — придвигаем руки к центру
    const hw = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * aspect * 0.6;
    this.ax = Math.min(0.27, hw * 0.72);
    this.lx = -Math.min(0.3, hw * 0.8);
    this.left.position.x = this.lx;
  }

  update(dt, time, moving, basketFill, detStrength = 0) {
    this.bobT += dt * (moving ? 9 : 2);
    const amp = moving ? 1 : 0.25;
    this.root.position.set(Math.cos(this.bobT * 0.5) * 0.012 * amp, Math.abs(Math.sin(this.bobT * 0.5)) * 0.014 * amp, 0);
    this.swing = Math.max(0, this.swing - dt * 4);
    const s = Math.sin(this.swing * Math.PI);
    this.arm.position.set(this.ax - s * 0.08, this.ay + s * 0.06, -0.6 - s * 0.18);
    this.arm.rotation.x = 0.15 - s * 0.6;
    this.hay.visible = basketFill > 0;
    this.hay.scale.setScalar(0.3 + basketFill * 0.9);
    if (this.flame) this.flame.scale.set(1, 0.8 + Math.sin(time * 30) * 0.25, 1);
    if (this.led) this.led.material.color.setHSL(0.33 - detStrength * 0.33, 1, detStrength > 0 && Math.sin(time * (6 + detStrength * 30)) > 0 ? 0.55 : 0.15);
  }
}
