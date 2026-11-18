// Руки и инструмент в кадре (вид от первого лица).
// Рисуются отдельной сценой поверх основной (после очистки глубины), поэтому не "проваливаются" в сено.
import * as THREE from '../vendor/three.module.min.js';
import { hayClumpGeometry, hayClumpMaterial } from './haystack.js';
import { makeHands } from './hands.js';

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _eb = new THREE.Euler();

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

    // руки с настоящим хватом (hands.js): инструмент всегда проходит через кулак
    const hands = makeHands();
    this.hands = hands;
    this.arm = hands.right;
    this.arm.position.set(0.27, -0.24, -0.6);
    this.arm.rotation.set(0.15, 0.25, 0);
    this.root.add(this.arm);
    this.grip = hands.grip;

    this.left = hands.left;
    this.left.position.set(-0.3, -0.2, -0.56);
    this.left.rotation.set(0.42, -0.3, 0.1);
    this.root.add(this.left);
    // сено в корзине
    this.hay = new THREE.Mesh(hayClumpGeometry(0.066, 34), hayClumpMaterial());
    this.hay.position.set(0, 0.02, 0);
    hands.basket.add(this.hay);

    this.tools = {};
    this.tool = null;
    this.swing = 0;
    this.bobT = 0;
  }

  // Инструменты строятся в системе точки хвата: РУКОЯТЬ ИДЁТ ВДОЛЬ ОСИ X через (0,0,0) — то есть внутри кулака.
  // «-X» — сторона большого пальца (в позе «большим пальцем вверх» это верх), «-Z» — вперёд.
  makeTool(id) {
    const g = new THREE.Group();
    const wood = M(0x9a6a3a), steel = new THREE.MeshPhongMaterial({ color: 0xc4ccd4, shininess: 80, specular: 0xffffff });
    const rod = (r, x0, x1, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.abs(x1 - x0), 10), mat); m.rotation.z = Math.PI / 2; m.position.x = (x0 + x1) / 2; return m; };
    if (id === 'shovel') { // вилы: черенок сквозь кулак, зубья сверху-впереди
      g.add(rod(0.0135, 0.2, -0.66, wood));
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), wood); cap.position.x = 0.2; g.add(cap);
      g.add(rod(0.017, -0.64, -0.7, steel));
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.13), steel); bar.position.x = -0.7; g.add(bar);
      for (let i = -1; i <= 1; i++) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0025, 0.22, 5), steel);
        t.rotation.z = Math.PI / 2; t.position.set(-0.81, 0, i * 0.055);
        g.add(t);
      }
    } else if (id === 'detector') { // металлоискатель: рукоять в кулаке, штанга к катушке, блок с лампочкой сверху
      g.add(rod(0.014, 0.05, -0.05, M(0x222222)));                 // обрезиненная рукоять
      g.add(rod(0.009, 0.05, 0.62, M(0x3a3a3a)));                  // штанга
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.045), M(0x2a2a2a)); box.position.x = -0.08; g.add(box);
      this.led = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), new THREE.MeshBasicMaterial({ color: 0x00ff55 }));
      this.led.position.set(-0.1, 0, -0.024); g.add(this.led);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.02), new THREE.MeshBasicMaterial({ color: 0x9fe0a0 }));
      screen.position.set(-0.07, 0, -0.0235); screen.rotation.y = Math.PI; g.add(screen);
      // катушка на конце, ориентируется горизонтально (см. update)
      const coil = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 24), M(0x2a6ad0)); ring.rotation.x = Math.PI / 2;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.008, 24), M(0x1d3f7a));
      coil.add(ring, disc);
      coil.position.x = 0.66;
      this.coil = coil;
      g.add(coil);
    } else if (id === 'magnet') { // магнит на рукояти: рукоять в кулаке, подкова сверху, полюса вперёд
      g.add(rod(0.015, 0.05, -0.06, M(0x2a2a2a)));
      const red = M(0xd02a2a), tip = new THREE.MeshPhongMaterial({ color: 0xe8e8e8, shininess: 80 });
      const u = new THREE.Group();
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.02, 8, 16, Math.PI), red);
      arc.rotation.set(-Math.PI / 2, 0, 0); // дуга в плоскости XZ, выпуклостью назад — открыта вперёд
      arc.position.z = 0.0;
      u.add(arc);
      for (const x of [-0.05, 0.05]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.06), red); leg.position.set(x, 0, -0.03); u.add(leg);
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.041, 0.025), tip); pole.position.set(x, 0, -0.072); u.add(pole);
      }
      u.position.x = -0.13;
      g.add(u);
    } else if (id === 'lighter') { // зажигалка в кулаке, колёсико и пламя сверху
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.045), M(0xcc2222)); body.position.x = -0.005; g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.046), new THREE.MeshPhongMaterial({ color: 0xcfd4d8, shininess: 90 })); top.position.x = -0.058; g.add(top);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.02, 10), M(0x777777)); wheel.rotation.x = Math.PI / 2; wheel.position.set(-0.07, 0, 0.012); g.add(wheel);
      this.flame = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 8), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.9 }));
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.03, 8), new THREE.MeshBasicMaterial({ color: 0xfff4b0 }));
      inner.position.y = -0.008;
      this.flame.add(outer, inner);
      this.flame.rotation.z = Math.PI / 2; // конус вдоль -X (вверх)
      this.flame.position.set(-0.095, 0, -0.008);
      g.add(this.flame);
    }
    return g;
  }

  setTool(id) {
    if (this.tool === id) return;
    this.tool = id;
    this.grip.clear();
    // поза кисти: [наклон вперёд/назад, поворот, вращение кисти]. -π/2 — «большим пальцем вверх»
    const POSES = {
      hand:     { pose: 'open', wrist: [0.05, 0, 0] },
      shovel:   { pose: 'grip', wrist: [-1.0, 0.15, -Math.PI / 2] },
      detector: { pose: 'grip', wrist: [0.8, 0.1, -Math.PI / 2] },
      magnet:   { pose: 'grip', wrist: [-0.55, 0.15, -Math.PI / 2] },
      lighter:  { pose: 'grip', wrist: [-0.4, 0.2, -Math.PI / 2] },
    };
    const p = POSES[id] || POSES.hand;
    this.hands.setRightPose(p.pose);
    this.hands.rWrist.rotation.set(p.wrist[0], p.wrist[1], p.wrist[2]);
    if (id === 'hand' || !POSES[id]) return;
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
    this.ay = aspect < 1 ? -0.4 : -0.215;
    this.left.position.y = aspect < 1 ? -0.38 : -0.2;
    // в портретной ориентации экран узкий — придвигаем руки к центру
    const hw = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * aspect * 0.6;
    this.ax = Math.min(0.37, hw * 0.72);
    this.lx = -Math.min(0.39, hw * 0.8);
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
    // корзина висит вертикально на ручке и слегка раскачивается при ходьбе
    this.root.updateMatrixWorld(true);
    this.hands.lWrist.getWorldQuaternion(_qa);
    _qb.setFromEuler(_eb.set(Math.sin(this.bobT * 0.5) * 0.1 * amp, 0, Math.cos(this.bobT * 0.5) * 0.08 * amp));
    this.hands.basketPivot.quaternion.copy(_qa.invert()).multiply(_qb);
    // катушка металлоискателя — параллельно земле
    if (this.coil && this.coil.parent && this.tool === 'detector') {
      this.coil.parent.getWorldQuaternion(_qa);
      this.coil.quaternion.copy(_qa.invert());
    }
    this.hay.visible = basketFill > 0;
    this.hay.scale.setScalar(0.3 + basketFill * 0.9);
    if (this.flame) this.flame.scale.set(1, 0.8 + Math.sin(time * 30) * 0.25, 1);
    if (this.led) this.led.material.color.setHSL(0.33 - detStrength * 0.33, 1, detStrength > 0 && Math.sin(time * (6 + detStrength * 30)) > 0 ? 0.55 : 0.15);
  }
}
