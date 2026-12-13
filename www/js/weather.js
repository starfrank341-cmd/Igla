// Погода: ясно → дождь с ветром → радуга → ясно. В дождь сеноеды медленнее (runtime.rain).
import * as THREE from '../vendor/three.module.min.js';
import { runtime } from './state.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const N = 900;            // капель
const BOX = { x: 28, y: 16, z: 28 };

export class Weather {
  constructor(scene) {
    this.state = 'clear';
    this.timer = rnd(300, 540);  // до первого дождя
    this.k = 0;                  // сила дождя 0..1 (плавно)
    this.rainbow = 0;            // видимость радуги
    this.onToast = null;
    this.onRainSound = null;     // (k) => {}

    // капли — отрезки
    this.drops = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      this.drops[i * 3] = rnd(-BOX.x, BOX.x);
      this.drops[i * 3 + 1] = rnd(0, BOX.y);
      this.drops[i * 3 + 2] = rnd(-BOX.z, BOX.z);
    }
    this.pos = new Float32Array(N * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaac4dd, transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    // радуга: плоское кольцо, цвета полос считаются в шейдере по радиусу
    const ringGeo = new THREE.RingGeometry(100, 116, 64, 1, 0, Math.PI);
    this.rbMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { alpha: { value: 0 } },
      vertexShader: 'varying float r; void main(){ r = (length(position.xy) - 100.0) / 16.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float alpha; varying float r;
        vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }
        void main(){ float edge = smoothstep(0.0,0.12,r)*smoothstep(1.0,0.88,r); gl_FragColor = vec4(hue(0.78 - r*0.78), alpha*edge*0.45);
        #include <colorspace_fragment>
        }`,
    });
    this.rainbowMesh = new THREE.Mesh(ringGeo, this.rbMat);
    this.rainbowMesh.visible = false;
    this.rainbowMesh.renderOrder = -7;
    scene.add(this.rainbowMesh);
  }

  update(dt, cam, lightDir, night, winter = false) {
    // смена состояний
    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.state === 'clear') { this.state = 'rain'; this.timer = rnd(90, 170); this.onToast && this.onToast(winter ? '❄️ Пошёл снег' : '🌧️ Сено намокает. Сбор замедлится до высыхания.', 'info'); }
      else if (this.state === 'rain') { this.state = 'rainbow'; this.timer = rnd(50, 80); if (!winter && night < 0.5) this.onToast && this.onToast('🌈 Дождь закончился — смотри, радуга!', 'good'); }
      else { this.state = 'clear'; this.timer = rnd(360, 720); }
    }
    const want = this.state === 'rain' ? 1 : winter ? 0.45 : 0;
    this.rain.material.color.setHex(winter ? 0xffffff : 0xaac4dd);
    this.k += (want - this.k) * Math.min(1, dt * 0.35);
    if (Math.abs(this.k - want) < 0.001) this.k = want;
    runtime.rain = winter ? 0 : this.k;
    this.onRainSound && this.onRainSound(runtime.rain);

    // капли вокруг камеры
    this.rain.visible = this.k > 0.02;
    if (this.rain.visible) {
      this.rain.material.opacity = 0.55 * this.k;
      const fall = (winter ? 2.6 : 22) * dt, wind = (winter ? 1 : 4) * dt;
      const n = Math.floor(N * this.k);
      for (let i = 0; i < N; i++) {
        let x = this.drops[i * 3], y = this.drops[i * 3 + 1], z = this.drops[i * 3 + 2];
        y -= fall; x += wind;
        if (y < 0) { y += BOX.y; x = rnd(-BOX.x, BOX.x); z = rnd(-BOX.z, BOX.z); }
        if (x > BOX.x) x -= BOX.x * 2;
        this.drops[i * 3] = x; this.drops[i * 3 + 1] = y; this.drops[i * 3 + 2] = z;
        const o = i * 6;
        if (i < n) {
          const wx = cam.x + x, wy = cam.y - 4 + y, wz = cam.z + z;
          this.pos[o] = wx; this.pos[o + 1] = wy; this.pos[o + 2] = wz;
          this.pos[o + 3] = wx - (winter ? 0.04 : 0.12); this.pos[o + 4] = wy + (winter ? 0.075 : 0.7); this.pos[o + 5] = wz;
        } else this.pos.fill(0, o, o + 6);
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }

    // радуга — с противоположной солнцу стороны, только днём
    const wantRb = !winter && this.state === 'rainbow' && night < 0.4 ? 1 : 0;
    this.rainbow += (wantRb - this.rainbow) * Math.min(1, dt * 0.5);
    this.rainbowMesh.visible = this.rainbow > 0.01;
    if (this.rainbowMesh.visible) {
      this.rbMat.uniforms.alpha.value = this.rainbow;
      const ax = -lightDir.x, az = -lightDir.z, l = Math.hypot(ax, az) || 1;
      this.rainbowMesh.position.set(cam.x + ax / l * 180, -20, cam.z + az / l * 180);
      this.rainbowMesh.lookAt(cam.x, -20, cam.z);
    }
  }
}
