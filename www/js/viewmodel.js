// Руки и инструмент в кадре (вид от первого лица).
// Рисуются отдельной сценой поверх основной (после очистки глубины), поэтому не "проваливаются" в сено.
import * as THREE from '../vendor/three.module.min.js';
import { hayClumpGeometry, hayClumpMaterial } from './haystack.js';
import { makeHands } from './hands.js';

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _eb = new THREE.Euler();
const _d = new THREE.Vector3(), _v = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(), _sh = new THREE.Vector3();
const _hq = new THREE.Quaternion(), _eu = new THREE.Euler(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _poleR = new THREE.Vector3(1, -0.25, 0.2).normalize(), _poleL = new THREE.Vector3(-1, -0.25, 0.2).normalize();
const UPV = new THREE.Vector3(0, 1, 0);
const _qArm = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0.25, 0));

// поставить часть руки: начало в A, локальная +Z смотрит на B, «верх» — по возможности вверх
function placeAlong(obj, A, B) {
  _z.subVectors(B, A).normalize();
  _x.crossVectors(UPV, _z);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  obj.position.copy(A);
  obj.quaternion.setFromRotationMatrix(_m);
}

const S = x => Math.sin(Math.min(1, Math.max(0, x)) * Math.PI);  // горб 0→1→0
const NONE = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0, grip: 0 };
// Позы правой кисти: w — запястье в пространстве камеры, r — поворот кисти (Euler YXZ),
// anim(k, time) — смещение во время действия (k: 0→1). -π/2 по Z — «большим пальцем вверх».
const POSES = {
  hand: { w: [0.33, -0.21, -0.58], r: [0.05, 0, 0], dur: 0.45,
    anim: k => k >= 1 ? NONE : { dx: -0.03 * S(k), dy: 0.06 * S(k), dz: -0.16 * S(k), rx: -0.35 * S(k), ry: 0, rz: 0, grip: S(k * 1.3) } },
  shovel: { w: [0.33, -0.21, -0.56], r: [-1.0, 0.15, -Math.PI / 2], dur: 0.75,
    // тычок вилами вперёд-вниз, затем подъём с сеном
    anim: k => {
      if (k >= 1) return NONE;
      const thrust = S(k / 0.55), lift = S((k - 0.35) / 0.65);
      return { dx: -0.04 * thrust, dy: -0.06 * thrust + 0.06 * lift, dz: -0.18 * thrust - 0.03 * lift, rx: -1.0 * thrust + 0.3 * lift, ry: 0.1 * thrust, rz: 0, grip: 0 };
    } },
  detector: { w: [0.32, -0.23, -0.56], r: [0.8, 0.1, -Math.PI / 2], dur: 0.4,
    // постоянно водит катушкой из стороны в сторону
    anim: (k, t) => ({ dx: Math.sin(t * 1.7) * 0.03, dy: k < 1 ? -0.03 * S(k) : 0, dz: k < 1 ? -0.06 * S(k) : 0, rx: 0, ry: Math.sin(t * 1.7) * 0.22, rz: 0, grip: 0 }) },
  magnet: { w: [0.32, -0.2, -0.56], r: [-0.55, 0.15, -Math.PI / 2], dur: 0.5,
    anim: k => k >= 1 ? NONE : { dx: -0.03 * S(k), dy: 0.04 * S(k), dz: -0.17 * S(k), rx: -0.3 * S(k), ry: 0, rz: 0, grip: 0 } },
  lighter: { w: [0.31, -0.2, -0.55], r: [-0.4, 0.2, -Math.PI / 2], dur: 0.5,
    anim: k => k >= 1 ? NONE : { dx: -0.04 * S(k), dy: 0.05 * S(k), dz: -0.15 * S(k), rx: -0.25 * S(k), ry: 0, rz: 0, grip: 0 } },
};

export class ViewModel {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
    this.hemi = new THREE.HemisphereLight(0xeef6ff, 0x4a5a30, 1.6);
    this.scene.add(this.hemi);
    const d = new THREE.DirectionalLight(0xfff0d0, 2.2);
    this.dir = d;
    d.position.set(1, 2, 1.5);
    this.scene.add(d);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    // руки с суставами (hands.js): плечо → локоть → запястье, положение локтя считает IK
    const hands = makeHands();
    this.hands = hands;
    for (const part of [hands.R.upper, hands.R.fore, hands.R.hand, hands.L.upper, hands.L.fore, hands.L.hand]) this.root.add(part);
    this.grip = hands.R.grip;
    // сено в корзине
    this.hay = new THREE.Mesh(hayClumpGeometry(0.066, 34), hayClumpMaterial());
    this.hay.position.set(0, 0.02, 0);
    hands.basket.add(this.hay);
    this.sx = 1;              // масштаб по ширине экрана
    this.act = null;          // текущее действие инструментом {t, dur}
    this.poseK = 0.2;         // сжатие пальцев правой руки
    this.POSES = POSES;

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
    this.act = null;
    if (!POSES[id] || id === 'hand') return;
    if (!this.tools[id]) this.tools[id] = this.makeTool(id);
    this.grip.add(this.tools[id]);
  }

  // действие инструментом (тап): у каждого инструмента своё движение
  grab() { this.act = { t: 0, dur: (POSES[this.tool] || POSES.hand).dur }; }

  // руки освещены так же, как мир: ночью темнее и с голубым оттенком
  setDaylight(k) {
    this.hemi.intensity = 0.45 + 1.15 * k;
    this.dir.intensity = 0.35 + 1.85 * k;
    this.hemi.color.setRGB(0.55 + 0.38 * k, 0.62 + 0.34 * k, 0.85 + 0.15 * k);
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 90 : 70;
    this.camera.updateProjectionMatrix();
    // на узком экране сдвигаем руки к центру
    const hw = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * aspect * 0.6;
    this.sx = Math.min(1, hw / 0.5);
  }

  // двухзвенный IK: плечо S, запястье W → локоть E (сгибается в сторону pole)
  solveArm(arm, S, W, pole, handQ) {
    const L1 = this.hands.UPPER, L2 = this.hands.FORE;
    _d.subVectors(W, S);
    let d = _d.length();
    const dMax = L1 + L2 - 0.005, dMin = Math.abs(L1 - L2) + 0.02;
    if (d > dMax) { _d.multiplyScalar(dMax / d); W.copy(S).add(_d); d = dMax; }
    if (d < dMin) { _d.multiplyScalar(dMin / d); W.copy(S).add(_d); d = dMin; }
    const u = _d.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    _v.copy(pole).addScaledVector(u, -pole.dot(u)).normalize();
    _e.copy(S).addScaledVector(u, a).addScaledVector(_v, h);
    // плечевая часть: начало в локте, +Z смотрит на плечо
    placeAlong(arm.upper, _e, S);
    placeAlong(arm.fore, W, _e);
    arm.hand.position.copy(W);
    arm.hand.quaternion.copy(handQ);
  }

  update(dt, time, moving, basketFill, detStrength = 0) {
    this.bobT += dt * (moving ? 9 : 2);
    const amp = moving ? 1 : 0.25;
    const bx = Math.cos(this.bobT * 0.5) * 0.012 * amp, by = Math.abs(Math.sin(this.bobT * 0.5)) * 0.014 * amp;
    const P = POSES[this.tool] || POSES.hand;
    // ход действия 0..1
    let k = 1;
    if (this.act) { if (!this.act.freeze) this.act.t += dt; k = Math.min(1, this.act.t / this.act.dur); if (k >= 1) this.act = null; }
    const anim = this.act ? P.anim(k, time) : P.anim(1, time);
    // правая рука
    _w.set(P.w[0] * this.sx + anim.dx, P.w[1] + anim.dy, P.w[2] + anim.dz);
    _w.x += bx; _w.y += by;
    // поворот кисти = (сдвиг действия, в осях камеры) × (базовый наклон руки) × (поза под инструмент)
    _qa.setFromEuler(_eu.set(anim.rx, anim.ry, anim.rz, 'XYZ'));
    _hq.copy(_qa).multiply(_qArm).multiply(_qb.setFromEuler(_eu.set(P.r[0], P.r[1], P.r[2], 'XYZ')));
    _sh.set(0.4 * this.sx, -0.38, -0.12);
    this.solveArm(this.hands.R, _sh, _w, _poleR, _hq);
    // пальцы: инструмент — кулак; рука — расслаблена, сжимается при хвате
    const wantK = this.tool === 'hand' || !this.tools[this.tool] ? 0.15 + 0.8 * (anim.grip || 0) : 1;
    this.poseK += (wantK - this.poseK) * Math.min(1, dt * 18);
    this.hands.R.setPose(this.poseK);
    // левая рука с корзиной: чуть покачивается при ходьбе
    _w.set(-0.33 * this.sx + bx * 0.6, -0.2 + by * 0.8, -0.56);
    _hq.setFromEuler(_eu.set(0.42, -0.3, 0.1, 'XYZ'));
    _sh.set(-0.4 * this.sx, -0.38, -0.12);
    this.solveArm(this.hands.L, _sh, _w, _poleL, _hq);
    // корзина висит вертикально на ручке и раскачивается
    this.root.updateMatrixWorld(true);
    this.hands.L.hand.getWorldQuaternion(_qa);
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
