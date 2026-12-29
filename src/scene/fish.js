import * as THREE from 'three';
import { getWaterHeight } from './water.js';

const SCHOOLS = [
  { color: 0xf5a623, count: 14, radius: 6, speed: 0.35, center: [8, -12] },
  { color: 0x3fb0e0, count: 18, radius: 9, speed: 0.42, center: [-10, 18] },
  { color: 0x7b5ea7, count: 12, radius: 5, speed: 0.3, center: [22, 26] },
  { color: 0xe85d4c, count: 16, radius: 7, speed: 0.38, center: [-22, -6] },
];

function makeFish(color) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), mat);
  body.scale.set(1.3, 0.85, 0.7);
  group.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), mat);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.32;
  group.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), mat);
  fin.rotation.x = Math.PI / 2;
  fin.position.set(0, 0.18, 0);
  group.add(fin);
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 })
  );
  eye.position.set(0.22, 0.06, 0.12);
  group.add(eye);
  return group;
}

export function createFish() {
  const group = new THREE.Group();
  const fish = [];
  for (const school of SCHOOLS) {
    for (let i = 0; i < school.count; i++) {
      const f = makeFish(school.color);
      const phase = (i / school.count) * Math.PI * 2;
      f.userData = { school, phase, baseY: -0.35 };
      group.add(f);
      fish.push(f);
    }
  }
  function updateFish(time) {
    for (const f of fish) {
      const s = f.userData.school;
      const a = f.userData.phase + time * s.speed;
      const x = s.center[0] + Math.cos(a) * s.radius;
      const z = s.center[1] + Math.sin(a) * s.radius;
      const wh = getWaterHeight(x, z, time);
      f.position.set(x, wh + f.userData.baseY, z);
      f.rotation.y = a + Math.PI / 2;
      f.rotation.z = Math.sin(time * 4 + f.userData.phase) * 0.12;
    }
  }
  return { group, updateFish };
}
