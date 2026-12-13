import * as THREE from '../vendor/three.module.min.js';
import { merge, M, tintLeaves } from './environment.js';

// Один общий меш на все экземпляры каждого вида, в том числе для длинных дорог.
export const HEIGHTS = { road: 0.06, fence: 1, maple: 3.2, lantern: 2.45, splitter: 0.55 };

function model(type) {
  const parts = [];
  const box = (color, x,y,z, w,h,d, angle=0) => parts.push({
    color, geo: new THREE.BoxGeometry(w,h,d), m: M(x,y,z,0,angle)
  });
  const wood = 0x915126, trim = 0xffe6b5, iron = 0x283844;
  switch (type) {
    case 'road':
      box(0x706459, 0,0.015,0, 1,0.03,1);
      for (let i=0; i<3; i++) for (let j=0; j<2; j++)
        box([0xc3ac91,0xbaa186,0xd4bea0][(i+j)%3], (i-1)/3,0.04,j/2-0.25, 0.315,0.04,0.48);
      break;
    case 'fence':
      for (const x of [-0.42,0.42]) {
        box(wood,x,0.45,0,0.13,0.9,0.14);
        box(trim,x,0.92,0,0.16,0.07,0.17);
      }
      for (const y of [0.36,0.7]) box(trim,0,y,0.09,1,0.14,0.08);
      break;
    case 'lantern':
      box(iron,0,0.14,0,0.34,0.28,0.34);
      box(iron,0,1,0,0.11,2,0.11);
      box(iron,0,1.8,0,0.48,0.08,0.48);
      box(0xffcb58,0,2.035,0,0.35,0.4,0.35);
      for (const x of [-0.18,0.18]) for (const z of [-0.18,0.18]) box(iron,x,2.03,z,0.03,0.43,0.03);
      parts.push({color:iron, geo:new THREE.ConeGeometry(0.42,0.3,4), m:M(0,2.38,0,0,Math.PI/4)});
      break;
    case 'maple':
      parts.push({color:wood, geo:new THREE.CylinderGeometry(0.09,0.18,2,7), m:M(0,1,0)});
      for (let i=0; i<5; i++) {
        const a = i * Math.PI / 2, r = i === 4 ? 0 : 0.42;
        parts.push({color:[0x639832,0x82b236,0x4b872a][i%3], geo:new THREE.IcosahedronGeometry(0.7),
          m:M(r*Math.cos(a), i === 4 ? 2.6 : 1.94,r*Math.sin(a),0,a)});
      }
      break;
    case 'splitter':
      box(iron,0,0.26,0,0.96,0.52,0.96);
      box(0x168484,0,0.46,0,1,0.08,1);
      for (const side of [-1,1]) {
        box(0xffc42c,0,0.53,side*0.19,0.09,0.02,0.38);
        for (const x of [-1,1]) box(0xffc42c,x*0.083,0.53,side*0.34,0.09,0.02,0.24,-x*side*0.8);
      }
      break;
  }
  return merge(parts);
}

export class Decor {
  constructor(scene) { this.scene = scene; this.batches = new Map(); }

  batch(type) {
    if (!this.batches.has(type)) {
      const material = new THREE.MeshLambertMaterial({vertexColors:true});
      const mesh = new THREE.InstancedMesh(model(type), material, 32);
      mesh.count = 0;
      this.batches.set(type, mesh);
      this.scene.add(mesh);
    }
    return this.batches.get(type);
  }

  rebuild(type, list) {
    let mesh = this.batch(type);
    const items = list.filter(b => b.type === type);
    if (items.length > mesh.instanceMatrix.count) {
      this.scene.remove(mesh);
      mesh.dispose();
      mesh = new THREE.InstancedMesh(mesh.geometry, mesh.material, items.length * 2);
      this.batches.set(type, mesh);
      this.scene.add(mesh);
    }
    mesh.count = items.length;
    items.forEach((b,i) => mesh.setMatrixAt(i, M(b.x,0,b.z,0,-b.dir*Math.PI/2)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
  }

  update(season, night) {
    const maple = this.batches.get('maple');
    if (maple && maple.userData.season !== season) {
      tintLeaves(maple.geometry, season);
      maple.userData.season = season;
    }
    const lamp = this.batches.get('lantern');
    if (lamp) {
      // Светятся только стёкла, без отдельных источников света.
      const k = Math.round(night * 20);
      if (lamp.userData.light === k) return;
      lamp.userData.light = k;
      const col = lamp.geometry.attributes.color;
      for (let i = 0; i < col.count; i++) if (col.getX(i) > 0.9) col.setXYZ(i,1+k*0.6,0.6+k*0.34,0.1+k*0.06);
      col.needsUpdate = true;
    }
  }
}
