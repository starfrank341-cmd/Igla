import * as THREE from '../vendor/three.module.min.js';
import { merge, M, registerClearable } from './environment.js';
import { state } from './state.js';

export const festivals = [
  { title: '🌷 Весенняя страда', task: 'Собери сено', goal: 100, prize: 'двойной хват на 60 с', rush: 60 },
  { title: '🌻 Солнечная охота', task: 'Собери золотое сено', goal: 5, prize: '+3 пепла', ash: 3 },
  { title: '🎃 Осенняя ярмарка', task: 'Продай сено', goal: 250, prize: '+$1000', money: 1000 },
  { title: '☃️ Зимний клад', task: 'Найди иглу или клад', goal: 1, prize: '+5 пепла', ash: 5 },
];

export function updateFestival(dt, notify) {
  let f = state.festival;
  if (!f || f.season !== state.season || f.left <= 0) {
    f = state.festival = { season: state.season, left: 180, progress: 0, rest: false };
    const d = festivals[f.season];
    notify(d.title + ' · ' + d.task + ' · ' + d.prize, 'info');
  }
  f.left -= dt;
  if (f.left <= 0 && !f.rest) {
    f.rest = true;
    f.left = 180;
    notify(festivals[f.season].title + ' — время вышло', 'info');
  }
}

export function advanceFestival(season, amount, notify) {
  const f = state.festival;
  if (!amount || !f || f.rest || state.season !== season || f.season !== season) return;
  const d = festivals[season];
  f.progress = Math.min(d.goal, f.progress + amount);
  if (f.progress < d.goal) return;
  f.rest = true;
  f.left = 180;
  if (d.money) { state.money += d.money; state.stats.earned += d.money; }
  if (d.rush) state.rush += d.rush;
  if (d.ash) state.ash += d.ash;
  notify(d.title + ' · Награда ' + d.prize, 'good');
}

function seasonalModel(season) {
  const parts = [];
  const ball = (color,x,y,z,w,h=w,d=w,angle=0) => parts.push({
    color, geo: new THREE.IcosahedronGeometry(1), m: M(x,y,z,0,0,angle,w,h,d)
  });
  const stem = (color,x,y,z,r,h,angle=0) => parts.push({
    color, geo: new THREE.CylinderGeometry(r,r,h,7), m: M(x,y,z,0,0,angle)
  });
  const green = 0x518536;
  if (season < 2) {
    for (const i of [-1,0,1]) {
      const x = i * (season ? 0.56 : 0.34), h = (season ? 1.65 : 0.88) - Math.abs(i)*0.25 + i*0.08;
      stem(green,x,h/2,0,0.036,h);
      for (const k of [-1,1]) ball(0x84b933,x+k*0.12,h*0.53+k*0.05,0,0.085,0.26,0.06,-k*0.65);
      if (season === 0) {
        const c = [0xff406c,0xff85bb,0xffde52][i+1];
        for (const k of [-1,0,1]) ball(c,x+k*0.09,h,k===0?0.05:0,0.11,0.19,0.12,-k*0.3);
      } else {
        for (let j=0;j<10;j++) {
          const a=j*Math.PI/5;
          ball(j%2?0xffb016:0xffdf21,x-0.24*Math.sin(a),h+0.24*Math.cos(a),0,0.082,0.15,0.065,a);
        }
        ball(0x713418,x,h,0,0.21,0.21,0.12);
      }
    }
  } else if (season === 2) {
    for (const [x,z,r] of [[0,0,0.48],[-0.63,0.27,0.27],[0.56,0.32,0.32]]) {
      for (let j=0;j<8;j++) {
        const a=j*Math.PI/4;
        ball(j%2?0xf57518:0xff921b,x+r*0.54*Math.sin(a),r*0.73,z+r*0.54*Math.cos(a),r*0.52,r*0.8,r*0.52);
      }
      stem(0x615126,x,r*1.6,z,r*0.13,r*0.48,0.3);
      ball(green,x+r*0.29,r*1.53,z,r*0.4,r*0.1,r*0.22,-0.25);
    }
  } else {
    const coal = 0x223049;
    ball(0xe4f6ff,0,0.52,0,0.65);
    ball(0xffffff,0,1.31,0,0.44);
    stem(0xe12d35,0,1,0,0.4,0.15);
    stem(coal,0,1.65,0,0.46,0.065);
    stem(coal,0,1.83,0,0.31,0.36);
    stem(0xe12d35,0,1.74,0,0.32,0.09);
    for (const k of [-1,1]) {
      ball(coal,0.14*k,1.39,0.36,0.051);
      stem(0x724123,0.69*k,0.83,0,0.04,0.76,-k*1.02);
    }
    for (const y of [0.45,0.7]) ball(coal,0,y,0.56,0.065);
    parts.push({color:0xff7714,geo:new THREE.ConeGeometry(0.09,0.33,7),m:M(0,1.28,0.49,Math.PI/2)});
  }
  return merge(parts);
}

// Только текущий сезон виден. Постройки скрывают декор по общей сетке.
export function seasonalDecor(scene) {
  const material = new THREE.MeshLambertMaterial({vertexColors:true});
  const meshes = festivals.map((_,season) => {
    const mesh = new THREE.InstancedMesh(seasonalModel(season),material,24);
    for (let i=0;i<24;i++) {
      const a = i*Math.PI/12 + 0.3, r = [24,31,26,38,28][i%5];
      const size = 0.85 + (i%4)*0.1;
      mesh.setMatrixAt(i,M(r*Math.cos(a),0,r*Math.sin(a),0,-a-Math.PI/2,0,size,size,size));
    }
    mesh.visible = false;
    scene.add(mesh);
    registerClearable(mesh,1.1);
    return mesh;
  });
  return season => meshes.forEach((mesh,i) => { mesh.visible = i === season; });
}
