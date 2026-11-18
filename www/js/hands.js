// Детальные руки фермера для вида от первого лица:
// рукав рубашки в клетку с манжетой, кисть с ладонью, пальцы из фаланг с ногтями, часы на левой руке,
// плетёная корзина с ручкой.
import * as THREE from '../vendor/three.module.min.js';

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

// фланелевая клетка
function plaidTexture() {
  return canvasTex(64, 64, (g, w) => {
    g.fillStyle = '#b8302a'; g.fillRect(0, 0, w, w);
    g.fillStyle = 'rgba(30,10,10,0.55)'; g.fillRect(0, 22, w, 12); g.fillRect(22, 0, 12, w);
    g.fillStyle = 'rgba(20,10,10,0.35)'; g.fillRect(0, 50, w, 4); g.fillRect(50, 0, 4, w);
    g.fillStyle = 'rgba(255,230,200,0.25)'; g.fillRect(0, 8, w, 2); g.fillRect(8, 0, 2, w);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * w, 1, 1); }
  }, 2, 3);
}

// плетёная лоза
function wickerTexture() {
  return canvasTex(64, 32, (g, w, h) => {
    g.fillStyle = '#6e4420'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) {
      for (let x = 0; x < w; x += 8) {
        const off = (y / 6) % 2 ? 4 : 0;
        const grd = g.createLinearGradient(0, y, 0, y + 5);
        grd.addColorStop(0, '#c9924e'); grd.addColorStop(1, '#8a5a2b');
        g.fillStyle = grd;
        g.beginPath(); g.ellipse(x + off + 4, y + 3, 4.2, 2.4, 0, 0, 6.3); g.fill();
      }
    }
  }, 4, 1);
}

export function makeHands(skinColor = 0xf0bf98) {
  const skin = new THREE.MeshLambertMaterial({ color: skinColor });
  const nail = new THREE.MeshLambertMaterial({ color: 0xf7d6cc });
  const shirt = new THREE.MeshLambertMaterial({ map: plaidTexture() });
  const cuff = new THREE.MeshLambertMaterial({ map: shirt.map, color: 0xdddddd });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2a30 });
  const metal = new THREE.MeshPhongMaterial({ color: 0xd0d6dc, shininess: 90, specular: 0xffffff });
  const glass = new THREE.MeshPhongMaterial({ color: 0xf2f6fa, shininess: 120, specular: 0xffffff });

  // фаланга-капсула вдоль -z, начало в (0,0,0)
  const capsule = (r, len) => { const g = new THREE.CapsuleGeometry(r, len, 3, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, -len / 2 - r * 0.5); return g; };
  const seg1 = capsule(0.0085, 0.026), seg2 = capsule(0.0078, 0.02), seg3 = capsule(0.0072, 0.012);
  const nailG = new THREE.BoxGeometry(0.011, 0.003, 0.009);

  // палец: три фаланги с изгибом curl (радианы на сустав)
  function finger(len, curl) {
    const root = new THREE.Group();
    const p1 = new THREE.Mesh(seg1, skin); p1.scale.z = len;
    const j2 = new THREE.Group(); j2.position.z = -0.032 * len; j2.rotation.x = -curl;
    const p2 = new THREE.Mesh(seg2, skin); p2.scale.z = len;
    const j3 = new THREE.Group(); j3.position.z = -0.025 * len; j3.rotation.x = -curl * 0.8;
    const p3 = new THREE.Mesh(seg3, skin);
    const n = new THREE.Mesh(nailG, nail); n.position.set(0, 0.0062, -0.013);
    j3.add(p3, n); j2.add(p2, j3); root.add(p1, j2);
    root.rotation.x = -curl * 0.6;
    return root;
  }

  // кисть: ладонь + 4 пальца + большой палец. side = 1 правая, -1 левая
  function hand(side, curl) {
    const h = new THREE.Group();
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.026, 0.075, 2, 1, 2), skin);
    // скруглим ладонь: подвинем вершины к эллипсоиду
    const P = palm.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, P.getY(i) * (1 - 0.35 * (x * x) / 0.0012)); P.setX(i, x * (1 - 0.12 * Math.abs(z) / 0.0375)); }
    palm.geometry.computeVertexNormals();
    palm.position.z = -0.04;
    h.add(palm);
    // костяшки
    const knuckleG = new THREE.SphereGeometry(0.0095, 8, 6);
    const lens = [0.95, 1.05, 1.0, 0.82]; // указательный → мизинец
    for (let i = 0; i < 4; i++) {
      const x = side * (-0.025 + i * 0.0167);
      const k = new THREE.Mesh(knuckleG, skin); k.position.set(x, 0.004, -0.077); h.add(k);
      const f = finger(lens[i], curl + i * 0.05);
      f.position.set(x, 0, -0.078);
      f.rotation.y = side * (0.06 - i * 0.04);
      h.add(f);
    }
    // большой палец
    const th = finger(0.85, curl * 0.6);
    th.position.set(side * -0.036, -0.008, -0.03);
    th.rotation.y = side * 0.75; th.rotation.z = side * -0.4;
    h.add(th);
    // запястье
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.04, 12), skin);
    wrist.rotation.x = Math.PI / 2; wrist.position.z = 0.005; wrist.scale.set(1.15, 1, 0.8);
    h.add(wrist);
    return h;
  }

  // предплечье с рукавом и манжетой
  function forearm(side, withWatch) {
    const a = new THREE.Group();
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.047, 0.3, 14, 1, true), shirt);
    sl.rotation.x = Math.PI / 2; sl.position.z = 0.17; sl.scale.set(1, 1, 0.85);
    const slEnd = new THREE.Mesh(new THREE.CircleGeometry(0.046, 14), shirt); slEnd.position.z = 0.32;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 14), cuff);
    c.rotation.x = Math.PI / 2; c.position.z = 0.03; c.scale.set(1, 1, 0.85);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), metal); btn.position.set(side * 0.03, 0.025, 0.03);
    // складки ткани
    for (let i = 0; i < 3; i++) {
      const fold = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.004, 4, 14), shirt);
      fold.position.z = 0.08 + i * 0.07; fold.scale.set(1, 0.85, 1);
      a.add(fold);
    }
    a.add(sl, slEnd, c, btn);
    if (withWatch) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.016, 14, 1, true), dark);
      band.rotation.x = Math.PI / 2; band.position.z = -0.004; band.scale.set(1.15, 1, 0.82);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16), metal); face.position.set(0, 0.028, -0.004);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.009, 16), glass); gl.position.set(0, 0.029, -0.004);
      a.add(band, face, gl);
    }
    return a;
  }

  // правая рука (держит инструмент)
  const right = new THREE.Group();
  const rf = forearm(1, false);
  const rh = hand(1, 0.95); rh.position.z = -0.01;
  right.add(rf, rh);
  const grip = new THREE.Group(); grip.position.set(0, -0.012, -0.075);
  right.add(grip);

  // левая рука с плетёной корзиной
  const left = new THREE.Group();
  const lf = forearm(-1, true);
  const lh = hand(-1, 1.15); lh.position.z = -0.01;
  left.add(lf, lh);
  const basket = new THREE.Group();
  const wick = new THREE.MeshLambertMaterial({ map: wickerTexture(), side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.08, 18, 1, true), wick);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.058, 18), wick); bottom.rotation.x = -Math.PI / 2; bottom.position.y = -0.04;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.007, 6, 24), new THREE.MeshLambertMaterial({ color: 0x8a5a2b }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.04;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.006, 6, 18, Math.PI), rim.material);
  handle.position.y = 0.04;
  basket.add(body, bottom, rim, handle);
  basket.position.set(0, -0.055, -0.11);
  left.add(basket);

  return { right, left, grip, basket };
}
