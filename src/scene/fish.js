import * as THREE from 'three';
import { getWaterHeight } from './water.js';
import { getTerrainHeight } from './terrain.js';

const KINDS = [
  { name: 'reef', color: 0xff7a45, size: 0.225, speed: 0.9, shape: 'small' },
  { name: 'mackerel', color: 0x3fb0e0, size: 0.35, speed: 1.1, shape: 'torpedo' },
  { name: 'snapper', color: 0xe85d4c, size: 0.4, speed: 0.85, shape: 'oval' },
  { name: 'grouper', color: 0x7b5ea7, size: 0.625, speed: 0.6, shape: 'bulky' },
  { name: 'seabass', color: 0x5a6e3a, size: 0.425, speed: 0.95, shape: 'torpedo' },
  { name: 'tuna', color: 0x2a3a5a, size: 0.562, speed: 1.4, shape: 'torpedo' },
  { name: 'trevally', color: 0xc9a227, size: 0.5, speed: 1.2, shape: 'oval' },
  { name: 'mullet', color: 0x8a9aa0, size: 0.325, speed: 1.0, shape: 'small' },
  { name: 'milkfish', color: 0xd8e6f0, size: 0.525, speed: 0.9, shape: 'elongated' },
  { name: 'eel', color: 0x3a3a3a, size: 0.275, speed: 0.7, shape: 'eel' },
  { name: 'shrimp', color: 0xff9a7a, size: 0.175, speed: 0.8, shape: 'shrimp' },
  { name: 'crab', color: 0xb04020, size: 0.225, speed: 0.5, shape: 'crab' },
  { name: 'squid', color: 0xa0b0c8, size: 0.375, speed: 1.0, shape: 'squid' },
  { name: 'urchin', color: 0x4a2a1a, size: 0.2, speed: 0.2, shape: 'urchin' },
  { name: 'snail', color: 0x9a7a5a, size: 0.15, speed: 0.3, shape: 'snail' },
  { name: 'cucumber', color: 0x6a7a4a, size: 0.438, speed: 0.25, shape: 'cucumber' },
  { name: 'ghostcrab', color: 0xe8d8b0, size: 0.16, speed: 0.6, shape: 'crab', land: true },
];

function makeCreature(kind) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: kind.color, roughness: 0.5, metalness: 0.05, emissive: kind.color, emissiveIntensity: 0.15 });
  const s = kind.size;
  if (kind.shape === 'eel') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.08, s * 0.12, s * 4, 8), mat);
    body.rotation.z = Math.PI / 2;
    group.add(body);
  } else if (kind.shape === 'shrimp') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), mat);
    body.scale.set(1.6, 0.7, 0.6);
    group.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(s * 0.4, s * 1.2, 6), mat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -s * 1.2;
    group.add(tail);
  } else if (kind.shape === 'crab') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat);
    body.scale.set(1.3, 0.5, 1.1);
    group.add(body);
  } else if (kind.shape === 'squid') {
    const body = new THREE.Mesh(new THREE.ConeGeometry(s * 0.5, s * 2.2, 8), mat);
    body.rotation.z = -Math.PI / 2;
    group.add(body);
  } else if (kind.shape === 'urchin') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat);
    group.add(body);
  } else if (kind.shape === 'snail') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(s * 1.1, 10, 8), mat);
    shell.scale.set(1, 0.8, 1);
    group.add(shell);
  } else if (kind.shape === 'cucumber') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.3, s * 0.3, s * 2.6, 10), mat);
    body.rotation.z = Math.PI / 2;
    group.add(body);
  } else {
    const body = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), mat);
    const sx = kind.shape === 'torpedo' ? 1.6 : kind.shape === 'elongated' ? 1.9 : kind.shape === 'bulky' ? 1.2 : 1.3;
    const sy = kind.shape === 'bulky' ? 1.0 : 0.75;
    body.scale.set(sx, sy, 0.75);
    group.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(s * 0.45, s * 0.9, 6), mat);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -s * sx * 0.55;
    group.add(tail);
  }
  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(Math.max(s * 0.12, 0.02), 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3 })
  );
  eye.position.set(s * 1.1, s * 0.15, s * 0.25);
  group.add(eye);
  return group;
}

export function createFish() {
  const group = new THREE.Group();
  const agents = [];
  const countPer = 6;
  for (const kind of KINDS) {
    const n = kind.land ? 8 : countPer;
    for (let i = 0; i < n; i++) {
      const mesh = makeCreature(kind);
      let x, z, depth;
      if (kind.land) {
        // shoreline wanderers
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * 30;
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;
      } else {
        // cluster near center, visible water area
        x = (Math.random() - 0.5) * 80;
        z = (Math.random() - 0.5) * 80;
        // bias toward center
        if (Math.random() < 0.5) { x *= 0.4; z *= 0.4; }
        depth = 1 + Math.random() * 2;
      }
      if (kind.land) {
        const h = getTerrainHeight(x, z);
        mesh.position.set(x, h + 0.05, z);
      } else {
        mesh.position.set(x, -depth, z);
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = kind.speed * (0.7 + Math.random() * 0.6);
      mesh.userData = {
        kind,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        turnTimer: Math.random() * 3,
        depth: kind.land ? 0 : depth + (Math.random() - 0.5) * 0.5,
        phase: Math.random() * Math.PI * 2,
        land: !!kind.land,
      };
      group.add(mesh);
      agents.push(mesh);
    }
  }
  let lastTime = 0;
  function updateFish(time) {
    const dt = lastTime ? Math.min(time - lastTime, 0.1) : 0.016;
    lastTime = time;
    for (const a of agents) {
      const u = a.userData;
      const k = u.kind;
      u.turnTimer -= dt;
      if (u.turnTimer <= 0) {
        u.turnTimer = 1.5 + Math.random() * 3;
        const ang = Math.atan2(u.vz, u.vx) + (Math.random() - 0.5) * 1.2;
        const speed = k.speed * (0.7 + Math.random() * 0.6);
        u.vx = Math.cos(ang) * speed;
        u.vz = Math.sin(ang) * speed;
      }
      let x = a.position.x + u.vx * dt;
      let z = a.position.z + u.vz * dt;
      if (u.land) {
        if (x < -40 || x > 40) { u.vx *= -1; x = Math.max(-40, Math.min(40, x)); }
        if (z < -40 || z > 40) { u.vz *= -1; z = Math.max(-40, Math.min(40, z)); }
      } else {
        if (x < -40 || x > 40) { u.vx *= -1; x = Math.max(-40, Math.min(40, x)); }
        if (z < -40 || z > 40) { u.vz *= -1; z = Math.max(-40, Math.min(40, z)); }
      }
      a.position.x = x;
      a.position.z = z;
      if (u.land) {
        const h = getTerrainHeight(x, z);
        a.position.y = h + 0.05;
      } else {
        const wh = getWaterHeight(x, z, time);
        a.position.y = wh - Math.max(1.0, u.depth);
      }
      const ang = Math.atan2(u.vz, u.vx);
      a.rotation.y = -ang + Math.PI / 2;
      if (!u.land) a.rotation.z = Math.sin(time * 4 + u.phase) * 0.08;
    }
  }
  return { group, updateFish };
}
