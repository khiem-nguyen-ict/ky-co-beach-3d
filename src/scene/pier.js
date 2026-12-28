import * as THREE from 'three';
import { getShorelineZ } from './terrain.js';

/**
 * Generates a tileable weathered wood plank CanvasTexture + bumpMap.
 */
export function createWoodTexture({
  baseColor = '#9b734e',
  grainColor = '#6e4c30',
  plankCount = 6,
  size = 512,
  repeatX = 1,
  repeatY = 1,
} = {}) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankH = size / plankCount;

  // Deterministic pseudo-random helper
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    // Slight per-plank tone shift
    const shade = (rand() - 0.5) * 26;
    ctx.fillStyle = shade > 0 ? `rgba(255,240,220,${shade / 255})` : `rgba(30,15,5,${-shade / 255})`;
    ctx.fillRect(0, y0, size, plankH);

    // Wood grain streaks
    for (let i = 0; i < 42; i++) {
      const gy = y0 + rand() * plankH;
      const gh = 1 + rand() * 2.5;
      const alpha = 0.08 + rand() * 0.16;
      ctx.fillStyle = grainColor;
      ctx.globalAlpha = alpha;
      ctx.fillRect(0, gy, size, gh);

      bCtx.fillStyle = rand() > 0.5 ? '#666666' : '#9a9a9a';
      bCtx.globalAlpha = alpha * 1.4;
      bCtx.fillRect(0, gy, size, gh);
    }
    ctx.globalAlpha = 1.0;
    bCtx.globalAlpha = 1.0;

    // Subtle knots
    if (rand() > 0.35) {
      const kx = 40 + rand() * (size - 80);
      const ky = y0 + plankH * (0.25 + rand() * 0.5);
      const kr = 5 + rand() * 7;
      ctx.fillStyle = 'rgba(55, 34, 18, 0.35)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, kr * 1.8, kr * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#404040';
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, kr * 1.8, kr * 0.7, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(35, 20, 10, 0.55)';
    ctx.fillRect(0, y0, size, 2.5);
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, y0, size, 3);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Generates a tileable woven palm thatch CanvasTexture + bumpMap.
 * Strands run vertically (top-to-bottom) to align with ConeGeometry UVs.
 */
export function createThatchTexture({ size = 512, repeatX = 4, repeatY = 2 } = {}) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#b99352';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const tones = ['#d7b778', '#c8a361', '#a68144', '#8f6b35', '#dfc388'];
  const layers = 8;
  const layerH = size / layers;

  for (let l = 0; l < layers; l++) {
    const yBase = l * layerH;
    // Shadow band under overlapping thatch tier
    ctx.fillStyle = 'rgba(48, 32, 14, 0.36)';
    ctx.fillRect(0, yBase, size, 8);
    bCtx.fillStyle = '#252525';
    bCtx.fillRect(0, yBase, size, 8);

    // Individual palm frond straws
    for (let i = 0; i < 190; i++) {
      const sx = rand() * size;
      const sy = yBase + rand() * (layerH * 0.4);
      const len = layerH * (0.75 + rand() * 0.55);
      const tilt = (rand() - 0.5) * 8;
      const tone = tones[Math.floor(rand() * tones.length)];

      ctx.strokeStyle = tone;
      ctx.lineWidth = 1.4 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + tilt, sy + len);
      ctx.stroke();

      bCtx.strokeStyle = rand() > 0.4 ? '#c4c4c4' : '#4a4a4a';
      bCtx.lineWidth = ctx.lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.lineTo(sx + tilt, sy + len);
      bCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);

  return { map, bumpMap };
}

/**
 * Generates piling texture with sun-bleached upper wood, wet waterline darkening,
 * algae tint, and calcified barnacles in the tidal zone.
 */
function createPilingTexture(size = 512) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Dry weathered wood above waterline
  ctx.fillStyle = '#75533a';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0'; // rough (0.88)
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Vertical wood grain
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const w = 1 + rand() * 3;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(42,26,14,0.28)' : 'rgba(155,120,88,0.18)';
    ctx.fillRect(x, 0, w, size);
    bCtx.fillStyle = rand() > 0.5 ? '#606060' : '#9c9c9c';
    bCtx.fillRect(x, 0, w, size);
  }

  // Piling is 6.5m tall centered at deckY - 2.6 (-0.95), so top=+2.3m, bottom=-4.2m.
  // Waterline y=0 is ~0.354 down from top; splash zone starts ~0.27.
  const wetGrad = ctx.createLinearGradient(0, size * 0.25, 0, size * 0.52);
  wetGrad.addColorStop(0, 'rgba(32, 24, 14, 0)');
  wetGrad.addColorStop(0.35, 'rgba(38, 44, 24, 0.72)');
  wetGrad.addColorStop(0.7, 'rgba(24, 34, 20, 0.88)');
  wetGrad.addColorStop(1, 'rgba(20, 22, 18, 0.92)');
  ctx.fillStyle = wetGrad;
  ctx.fillRect(0, size * 0.25, size, size * 0.75);

  // Glossy wet zone roughness
  const roughGrad = rCtx.createLinearGradient(0, size * 0.26, 0, size * 0.44);
  roughGrad.addColorStop(0, '#e0e0e0');
  roughGrad.addColorStop(1, '#343434');
  rCtx.fillStyle = roughGrad;
  rCtx.fillRect(0, size * 0.26, size, size * 0.74);

  // Barnacle clusters in tidal band (0.31..0.54)
  for (let i = 0; i < 160; i++) {
    const bx = rand() * size;
    const by = size * (0.31 + rand() * 0.23);
    const br = 2.2 + rand() * 4.5;

    ctx.fillStyle = rand() > 0.3 ? '#d8d4c8' : '#b8b2a2';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b372e';
    ctx.beginPath();
    ctx.arc(bx, by, br * 0.42, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = '#f0f0f0';
    bCtx.beginPath();
    bCtx.arc(bx, by, br, 0, Math.PI * 2);
    bCtx.fill();

    rCtx.fillStyle = '#d8d8d8';
    rCtx.beginPath();
    rCtx.arc(bx, by, br, 0, Math.PI * 2);
    rCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  return { map, roughnessMap, bumpMap };
}

/**
 * Builds a detailed hanging or post-mounted lantern with wrought-iron frame and warm glass.
 */
function createLantern(lanternMat, metalMat, { scale = 1, hanging = false } = {}) {
  const lantern = new THREE.Group();

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.085 * scale, 0.22 * scale, 8), lanternMat);
  lantern.add(glass);

  // Top & bottom metal caps
  const topCap = new THREE.Mesh(new THREE.ConeGeometry(0.145 * scale, 0.09 * scale, 8), metalMat);
  topCap.position.y = 0.14 * scale;
  lantern.add(topCap);

  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095 * scale, 0.055 * scale, 0.05 * scale, 8), metalMat);
  botCap.position.y = -0.125 * scale;
  lantern.add(botCap);

  // 4 vertical cage ribs
  const ribGeo = new THREE.CylinderGeometry(0.008 * scale, 0.008 * scale, 0.24 * scale, 5);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, metalMat);
    rib.position.set(Math.cos(a) * 0.11 * scale, 0, Math.sin(a) * 0.11 * scale);
    lantern.add(rib);
  }

  if (hanging) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012 * scale, 0.012 * scale, 0.55 * scale, 6), metalMat);
    rod.position.y = 0.44 * scale;
    lantern.add(rod);
  } else {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * scale, 0.075 * scale, 0.05 * scale, 8), metalMat);
    collar.position.y = -0.16 * scale;
    lantern.add(collar);
  }

  return lantern;
}

/**
 * Builds a cast-iron mooring cleat with coiled hemp rope.
 */
function createMooringCleat(metalMat, ropeMat) {
  const cleat = new THREE.Group();

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.22), metalMat);
  cleat.add(base);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.09, 6), metalMat);
  stem.position.y = 0.055;
  cleat.add(stem);

  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), metalMat);
  horn.rotation.x = Math.PI / 2;
  horn.position.y = 0.1;
  cleat.add(horn);

  // Coiled hemp rope around cleat and on deck
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11 + i * 0.035, 0.018, 6, 16), ropeMat);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(0.18, 0.015, 0.05);
    cleat.add(coil);
  }

  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.016, 6, 12), ropeMat);
  wrap.rotation.x = Math.PI / 2;
  wrap.position.y = 0.075;
  cleat.add(wrap);

  return cleat;
}

/**
 * Builds Kỳ Co's iconic Cầu Yến / Cầu Tình Yêu wooden pier extending
 * from the sandy shore out over the turquoise bay, ending in an octagonal gazebo.
 */
export function createPier() {
  const pierGroup = new THREE.Group();

  const pierX = -16;
  const startZ = getShorelineZ(pierX) - 6.0;
  const endZ = startZ + 38;
  const deckY = 1.65;
  const deckWidth = 3.1;

  const darkWoodTex = createWoodTexture({ baseColor: '#6b4932', grainColor: '#3f2818', plankCount: 4, repeatX: 1, repeatY: 2 });
  const deckWoodTex = createWoodTexture({ baseColor: '#ad825a', grainColor: '#7a5636', plankCount: 5, repeatX: 2, repeatY: 1 });
  const pilingTex = createPilingTexture();
  const thatchTex = createThatchTexture({ repeatX: 5, repeatY: 2 });

  const pilingMat = new THREE.MeshStandardMaterial({
    map: pilingTex.map,
    roughnessMap: pilingTex.roughnessMap,
    bumpMap: pilingTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    map: darkWoodTex.map,
    bumpMap: darkWoodTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
  });
  const woodDeckMat = new THREE.MeshStandardMaterial({
    map: deckWoodTex.map,
    bumpMap: deckWoodTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.82,
  });
  const railColors = ['#f27059', '#f7b267', '#38d3c4', '#f79d65', '#4ea8de'];
  const railMats = railColors.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        bumpMap: darkWoodTex.bumpMap,
        bumpScale: 0.012,
        roughness: 0.62,
      })
  );
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchTex.map,
    bumpMap: thatchTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#2b2d30',
    metalness: 0.72,
    roughness: 0.36,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: '#c2a673',
    roughness: 0.95,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a3',
    emissive: '#ffaa33',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  // 1. Support pilings, crossbeams & diagonal bracing every 3.2m
  const pilingGeo = new THREE.CylinderGeometry(0.165, 0.195, 6.5, 12);
  const beamGeo = new THREE.BoxGeometry(deckWidth + 0.45, 0.18, 0.22);
  const braceGeo = new THREE.BoxGeometry(0.1, 2.9, 0.1);

  let bentIdx = 0;
  for (let z = startZ; z <= endZ; z += 3.2) {
    for (const side of [-1, 1]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMat);
      piling.position.set(pierX + side * (deckWidth * 0.44), deckY - 2.6, z);
      piling.castShadow = true;
      piling.receiveShadow = true;
      pierGroup.add(piling);
    }
    const beam = new THREE.Mesh(beamGeo, woodDarkMat);
    beam.position.set(pierX, deckY - 0.14, z);
    beam.castShadow = true;
    pierGroup.add(beam);

    // Diagonal cross-brace on every other bent over water
    if (bentIdx > 2 && bentIdx % 2 === 0) {
      for (const dir of [-1, 1]) {
        const brace = new THREE.Mesh(braceGeo, woodDarkMat);
        brace.position.set(pierX, deckY - 1.05, z);
        brace.rotation.z = dir * 0.85;
        pierGroup.add(brace);
      }
    }
    bentIdx++;
  }

  // 2. Longitudinal stringers
  const length = endZ - startZ;
  const stringerGeo = new THREE.BoxGeometry(0.18, 0.2, length);
  for (const side of [-1, 1]) {
    const stringer = new THREE.Mesh(stringerGeo, woodDarkMat);
    stringer.position.set(pierX + side * (deckWidth * 0.4), deckY - 0.08, (startZ + endZ) * 0.5);
    pierGroup.add(stringer);
  }

  // 3. Individual weathered deck planks
  const plankGeo = new THREE.BoxGeometry(deckWidth, 0.08, 0.28);
  for (let z = startZ; z <= endZ; z += 0.33) {
    const plank = new THREE.Mesh(plankGeo, woodDeckMat);
    plank.position.set(pierX, deckY, z);
    plank.rotation.y = Math.sin(z * 1.7) * 0.012;
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);
  }

  // 4. Colorful Cầu Yến railings with joinery, mid-rails, and framed lanterns
  const postGeo = new THREE.BoxGeometry(0.13, 1.05, 0.13);
  const capGeo = new THREE.BoxGeometry(0.17, 0.045, 0.17);
  let postIdx = 0;

  for (let z = startZ + 1.0; z <= endZ - 2.5; z += 2.6) {
    for (const side of [-1, 1]) {
      const px = pierX + side * (deckWidth * 0.47);
      const mat = railMats[postIdx % railMats.length];

      const post = new THREE.Mesh(postGeo, mat);
      post.position.set(px, deckY + 0.52, z);
      post.castShadow = true;
      pierGroup.add(post);

      const postCap = new THREE.Mesh(capGeo, woodDarkMat);
      postCap.position.set(px, deckY + 1.06, z);
      pierGroup.add(postCap);

      // Framed lantern on every other post
      if (postIdx % 2 === 0) {
        const lantern = createLantern(lanternMat, metalMat, { scale: 1.0, hanging: false });
        lantern.position.set(px, deckY + 1.24, z);
        pierGroup.add(lantern);
      }
    }

    // Mooring cleat with coiled rope every ~7.8m
    if (postIdx > 2 && postIdx % 3 === 0) {
      const side = postIdx % 2 === 0 ? 1 : -1;
      const cleat = createMooringCleat(metalMat, ropeMat);
      cleat.position.set(pierX + side * (deckWidth * 0.42), deckY + 0.055, z + 0.6);
      cleat.rotation.y = side > 0 ? Math.PI : 0;
      pierGroup.add(cleat);
    }

    postIdx++;
  }

  // Upper handrails & lower mid-rails along both sides
  const railLength = length - 2.5;
  const railCenterZ = (startZ + endZ - 2.0) * 0.5;
  const handrailGeo = new THREE.BoxGeometry(0.11, 0.075, railLength);
  const midrailGeo = new THREE.BoxGeometry(0.07, 0.06, railLength);
  for (const side of [-1, 1]) {
    const rx = pierX + side * (deckWidth * 0.47);
    const rail = new THREE.Mesh(handrailGeo, woodDeckMat);
    rail.position.set(rx, deckY + 0.98, railCenterZ);
    rail.castShadow = true;
    pierGroup.add(rail);

    const midrail = new THREE.Mesh(midrailGeo, woodDarkMat);
    midrail.position.set(rx, deckY + 0.48, railCenterZ);
    midrail.castShadow = true;
    pierGroup.add(midrail);
  }

  // 5. Octagonal Gazebo / Pavilion at the end of the pier
  const gazeboCenterZ = endZ + 1.6;
  const gazeboRadius = 3.5;

  const platformGeo = new THREE.CylinderGeometry(gazeboRadius, gazeboRadius, 0.24, 8);
  const platform = new THREE.Mesh(platformGeo, woodDeckMat);
  platform.position.set(pierX, deckY, gazeboCenterZ);
  platform.rotation.y = Math.PI / 8; // Align flat edges with pier axis
  platform.castShadow = true;
  platform.receiveShadow = true;
  pierGroup.add(platform);

  // Gazebo 8 corner pilings, columns, and knee braces
  const colGeo = new THREE.CylinderGeometry(0.11, 0.125, 2.85, 8);
  const braceColGeo = new THREE.BoxGeometry(0.08, 0.72, 0.08);
  for (let i = 0; i < 8; i++) {
    const angle = (i + 0.5) * (Math.PI / 4);
    const gx = pierX + Math.cos(angle) * (gazeboRadius - 0.36);
    const gz = gazeboCenterZ + Math.sin(angle) * (gazeboRadius - 0.36);

    const subPile = new THREE.Mesh(pilingGeo, pilingMat);
    subPile.position.set(gx, deckY - 2.6, gz);
    pierGroup.add(subPile);

    const col = new THREE.Mesh(colGeo, woodDarkMat);
    col.position.set(gx, deckY + 1.42, gz);
    col.castShadow = true;
    pierGroup.add(col);

    // Decorative corner knee brace toward roof eave
    const knee = new THREE.Mesh(braceColGeo, woodDarkMat);
    knee.position.set(
      gx - Math.cos(angle) * 0.25,
      deckY + 2.55,
      gz - Math.sin(angle) * 0.25
    );
    knee.rotation.y = -angle;
    knee.rotation.z = 0.65;
    pierGroup.add(knee);
  }

  // Octagonal eave ring beam
  const eaveRing = new THREE.Mesh(
    new THREE.TorusGeometry(gazeboRadius - 0.34, 0.09, 6, 8),
    woodDarkMat
  );
  eaveRing.rotation.x = Math.PI / 2;
  eaveRing.rotation.z = Math.PI / 8;
  eaveRing.position.set(pierX, deckY + 2.82, gazeboCenterZ);
  pierGroup.add(eaveRing);

  // Wooden benches along 6 outer sides (leaving the pier entrance side open)
  for (let i = 0; i < 8; i++) {
    const midAngle = i * (Math.PI / 4);
    // Skip -Z side (sin(midAngle) ~ -1, i === 6) where pier enters
    if (Math.sin(midAngle) < -0.75) continue;

    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.07, 0.48), woodDeckMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    bench.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.36, 0.06), woodDeckMat);
    back.position.set(0, 0.72, -0.21);
    back.rotation.x = -0.15;
    back.castShadow = true;
    bench.add(back);

    for (const lx of [-0.68, 0.68]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.42), woodDarkMat);
      leg.position.set(lx, 0.23, 0);
      bench.add(leg);
    }

    const dist = gazeboRadius - 0.85;
    bench.position.set(
      pierX + Math.cos(midAngle) * dist,
      deckY + 0.12,
      gazeboCenterZ + Math.sin(midAngle) * dist
    );
    bench.rotation.y = -midAngle - Math.PI / 2;
    pierGroup.add(bench);
  }

  // Layered thatched octagonal roof
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(gazeboRadius + 0.65, 2.15, 8), thatchMat);
  mainRoof.position.set(pierX, deckY + 3.85, gazeboCenterZ);
  mainRoof.rotation.y = Math.PI / 8;
  mainRoof.castShadow = true;
  mainRoof.receiveShadow = true;
  pierGroup.add(mainRoof);

  const eaveSkirt = new THREE.Mesh(
    new THREE.ConeGeometry(gazeboRadius + 0.95, 0.65, 8, 1, true),
    thatchMat
  );
  eaveSkirt.position.set(pierX, deckY + 2.95, gazeboCenterZ);
  eaveSkirt.rotation.y = Math.PI / 8;
  eaveSkirt.castShadow = true;
  pierGroup.add(eaveSkirt);

  const apexCap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 8), woodDarkMat);
  apexCap.position.set(pierX, deckY + 4.98, gazeboCenterZ);
  apexCap.rotation.y = Math.PI / 8;
  pierGroup.add(apexCap);

  // Hanging central lantern inside gazebo
  const centerLantern = createLantern(lanternMat, metalMat, { scale: 1.55, hanging: true });
  centerLantern.position.set(pierX, deckY + 2.45, gazeboCenterZ);
  pierGroup.add(centerLantern);

  return { group: pierGroup, lanternMat };
}
